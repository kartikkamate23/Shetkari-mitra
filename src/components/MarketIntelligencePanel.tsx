import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Award,
  BellPlus,
  Calculator,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  LayoutGrid,
  MapPin,
  RefreshCw,
  Scale,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Star,
  Table2,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { collection, deleteDoc, doc, limit, onSnapshot, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase.ts';
import { formatInr, formatIstTime, getCropImage } from '../lib/domain.ts';
import { evaluateAlertsAgainstObservations } from '../lib/marketEngine.ts';
import { ALL_STATE_NAMES, getDistrictsForState } from '../lib/indiaGeo.ts';
import {
  canSpeak,
  getQuickCropCards,
  localizeCropName,
  MARKET_UI_COPY,
  speakFarmerText,
  stopSpeaking,
} from '../lib/farmerCopy.ts';
import { SmartSellTab } from './market/SmartSellTab.tsx';
import { AnalyticsTab, CompareTab } from './market/CompareAndAnalyticsTabs.tsx';
import type {
  CropListing,
  Deal,
  LanguageCode,
  MarketAlert,
  MarketFavorite,
  MarketObservation,
  MarketSyncMeta,
  SmartSellDecisionRecord,
  UserProfile,
} from '../lib/types.ts';

interface MarketProviderStatus {
  name: string;
  status: string;
  note: string;
}

type MarketSubTab = 'prices' | 'smart_sell' | 'comparison' | 'analytics' | 'alerts' | 'admin';

interface MarketIntelligencePanelProps {
  observations: MarketObservation[];
  syncMeta: MarketSyncMeta | null;
  providers: MarketProviderStatus[];
  listings: CropListing[];
  deals: Deal[];
  alerts: MarketAlert[];
  user: UserProfile | null;
  onSignIn?: () => void;
  isAdmin?: boolean;
  language?: LanguageCode;
  onLanguageChange?: (lang: LanguageCode) => void;
  onSyncComplete: (obs: MarketObservation[], meta: MarketSyncMeta) => void;
}

const STATES = ALL_STATE_NAMES;

const LANG_OPTIONS: Array<{ code: LanguageCode; label: string }> = [
  { code: 'en', label: 'English' },
  { code: 'mr', label: 'मराठी' },
  { code: 'hi', label: 'हिन्दी' },
  { code: 'kn', label: 'ಕನ್ನಡ' },
];

function formatPerKg(perQuintalInr: number): string {
  const perKg = perQuintalInr / 100;
  return perKg >= 100 ? `₹${Math.round(perKg).toLocaleString('en-IN')}` : `₹${perKg.toFixed(perKg % 1 === 0 ? 0 : 1)}`;
}

export function MarketIntelligencePanel({
  observations,
  syncMeta,
  providers,
  listings,
  deals,
  alerts,
  user,
  onSignIn,
  isAdmin = false,
  language = 'en',
  onLanguageChange,
  onSyncComplete,
}: MarketIntelligencePanelProps) {
  const copy = MARKET_UI_COPY[language];
  const [subTab, setSubTab] = useState<MarketSubTab>('prices');
  const [focusCommodity, setFocusCommodity] = useState<string>('');
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');
  const [showMoreFilters, setShowMoreFilters] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);

  // Server-paginated Prices state
  const [rows, setRows] = useState<MarketObservation[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [sortBy, setSortBy] = useState('observation_date');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [search, setSearch] = useState('');
  const [commodityFilter, setCommodityFilter] = useState('all');
  const [priceStateFilter, setPriceStateFilter] = useState<string>(user?.state || 'all');
  const [districtFilter, setDistrictFilter] = useState('all');
  const [talukaFilter, setTalukaFilter] = useState('');
  const [varietyFilter, setVarietyFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [districtOptions, setDistrictOptions] = useState<string[]>([]);
  const [varietyOptions, setVarietyOptions] = useState<string[]>([]);
  const [loadingPrices, setLoadingPrices] = useState(false);

  // Sync & Admin state — SINGLE SOURCE OF TRUTH carried across Prices, Smart Sell, Compare, Analytics & Alerts
  const initialState = user?.state || syncMeta?.stateFilter || 'Maharashtra';
  const [stateFilter, setStateFilter] = useState(initialState);
  const [sharedDistrict, setSharedDistrict] = useState<string>(() => {
    const valid = getDistrictsForState(initialState).map((d) => d.name);
    if (user?.district && valid.includes(user.district)) return user.district;
    return valid[0] || 'Nashik';
  });
  const [sharedTaluka, setSharedTaluka] = useState<string>(user?.taluka || '');
  const [loadingStateName, setLoadingStateName] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState('');
  const [syncErr, setSyncErr] = useState('');

  // Firestore user-scoped Market v2 collections
  const [favorites, setFavorites] = useState<MarketFavorite[]>([]);
  const [decisions, setDecisions] = useState<SmartSellDecisionRecord[]>([]);

  // Alert creation form
  const [alertCrop, setAlertCrop] = useState('Onion');
  const [alertDistrict, setAlertDistrict] = useState(user?.district || '');
  const [alertCondition, setAlertCondition] = useState<'above' | 'below'>('above');
  const [alertTarget, setAlertTarget] = useState('2000');

  // Admin overview stats
  const [adminOverview, setAdminOverview] = useState<{
    coverage?: { totalObservations: number; districtsCount: number; marketsCount: number; commoditiesCount: number; reportingDaysCount: number };
  } | null>(null);

  useEffect(() => () => stopSpeaking(), []);

  const availableStates = useMemo(
    () => Array.from(new Set(observations.map((o) => o.state))).sort((a, b) => a.localeCompare(b)),
    [observations]
  );

  // Scope crop list & quick crop photo cards to the currently selected state when live data exists
  const activeStateObservations = useMemo(() => {
    if (!stateFilter || stateFilter === 'all' || stateFilter === 'All India') return observations;
    const filtered = observations.filter((o) => o.state.toLowerCase() === stateFilter.toLowerCase());
    return filtered;
  }, [observations, stateFilter]);

  const commodityOptions = useMemo(() => {
    const pool = activeStateObservations.length > 0 ? activeStateObservations : observations;
    return Array.from(new Set(pool.map((o) => o.commodity))).sort((a, b) => a.localeCompare(b));
  }, [activeStateObservations, observations]);

  const activeStateDistricts = useMemo(() => {
    const geo = getDistrictsForState(stateFilter).map((d) => d.name);
    const live = activeStateObservations.map((o) => o.district);
    return Array.from(new Set([...geo, ...live])).sort((a, b) => a.localeCompare(b));
  }, [stateFilter, activeStateObservations]);

  const quickCrops = useMemo(() => getQuickCropCards(commodityOptions), [commodityOptions]);

  // Average modal price per selected alert crop for one-tap presets
  const alertCropAvgModal = useMemo(() => {
    const matches = observations.filter(
      (o) =>
        o.commodity.toLowerCase() === alertCrop.trim().toLowerCase() &&
        (!alertDistrict || o.district.toLowerCase() === alertDistrict.toLowerCase())
    );
    const pool = matches.length > 0
      ? matches
      : observations.filter((o) => o.commodity.toLowerCase() === alertCrop.trim().toLowerCase());
    if (pool.length === 0) return null;
    const sum = pool.reduce((acc, o) => acc + o.modalPriceInr, 0);
    return Math.round(sum / pool.length);
  }, [observations, alertCrop, alertDistrict]);

  // Live Firestore listeners for Favorites & Saved Smart Sell Decisions
  useEffect(() => {
    if (!user) {
      setFavorites([]);
      setDecisions([]);
      return;
    }
    const uid = user.uid;
    const unsubs = [
      onSnapshot(
        query(collection(db, 'marketFavorites'), where('userId', '==', uid), limit(60)),
        (snap) => setFavorites(snap.docs.map((d) => d.data() as MarketFavorite)),
        (err) => console.warn('marketFavorites:', err.message)
      ),
      onSnapshot(
        query(collection(db, 'smartSellDecisions'), where('userId', '==', uid), limit(40)),
        (snap) => setDecisions(snap.docs.map((d) => d.data() as SmartSellDecisionRecord)),
        (err) => console.warn('smartSellDecisions:', err.message)
      ),
    ];
    return () => unsubs.forEach((fn) => fn());
  }, [user]);

  const fetchPrices = useCallback(async () => {
    setLoadingPrices(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        pageSize: viewMode === 'cards' ? '18' : '20',
        sortBy,
        sortDir,
      });
      if (search.trim()) qs.set('search', search.trim());
      if (priceStateFilter !== 'all') qs.set('state', priceStateFilter);
      if (commodityFilter !== 'all') qs.set('commodity', commodityFilter);
      if (districtFilter !== 'all') qs.set('district', districtFilter);
      if (talukaFilter.trim()) qs.set('taluka', talukaFilter.trim());
      if (varietyFilter !== 'all') qs.set('variety', varietyFilter);
      if (dateFrom) qs.set('dateFrom', dateFrom);
      if (dateTo) qs.set('dateTo', dateTo);

      const res = await fetch(`/api/market/v2/prices?${qs}`);
      const data = await res.json();
      if (res.ok && data.success) {
        setRows(data.prices || []);
        setTotal(Number(data.total || 0));
        setTotalPages(Math.max(1, Number(data.totalPages || 1)));
        if (Array.isArray(data.filters?.districts)) setDistrictOptions(data.filters.districts);
        if (Array.isArray(data.filters?.varieties)) setVarietyOptions(data.filters.varieties);
      }
    } catch {
      /* retain existing rows */
    } finally {
      setLoadingPrices(false);
    }
  }, [page, viewMode, sortBy, sortDir, search, priceStateFilter, commodityFilter, districtFilter, talukaFilter, varietyFilter, dateFrom, dateTo]);

  const ensureStateLoaded = useCallback(
    async (
      targetState: string,
      force = false
    ): Promise<{ ok: boolean; count: number; state: string; observations?: MarketObservation[]; error?: string }> => {
      if (!targetState || targetState === 'all' || targetState === 'All India') {
        return { ok: true, count: observations.length, state: 'All India', observations };
      }
      setLoadingStateName(targetState);
      setSyncErr('');
      try {
        const res = await fetch('/api/market/v2/ensure-state', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ state: targetState, force }),
        });
        const data = (await res.json()) as {
          success?: boolean;
          state?: string;
          stateRecordCount?: number;
          observations?: MarketObservation[];
          syncMeta?: MarketSyncMeta;
          error?: string;
        };
        if (!res.ok || !data.success) {
          return { ok: false, count: 0, state: targetState, error: data.error || 'Could not load state rates.' };
        }
        if (Array.isArray(data.observations) && data.syncMeta) {
          onSyncComplete(data.observations, data.syncMeta);
        }
        return {
          ok: true,
          count: Number(data.stateRecordCount || 0),
          state: data.state || targetState,
          observations: data.observations,
        };
      } catch {
        return { ok: false, count: 0, state: targetState, error: 'Network error fetching state rates.' };
      } finally {
        setLoadingStateName((cur) => (cur === targetState ? null : cur));
      }
    },
    [observations, onSyncComplete]
  );

  // Unified global state switch — carries forward to Prices, Smart Sell, Compare, Analytics & Alerts
  const handleSelectGlobalState = useCallback(
    async (nextState: string, force = false): Promise<{ ok: boolean; count: number; state: string; error?: string }> => {
      setStateFilter(nextState);
      setPriceStateFilter(nextState);
      setDistrictFilter('all');
      setTalukaFilter('');
      setSharedTaluka('');
      setVarietyFilter('all');
      setPage(1);
      setSyncMsg('');
      const geoDistricts = getDistrictsForState(nextState).map((d) => d.name);
      const nextDefaultDist = geoDistricts[0] || '';
      setSharedDistrict(nextDefaultDist);
      setAlertDistrict(nextDefaultDist);

      if (nextState === 'all') {
        return { ok: true, count: observations.length, state: 'All India' };
      }
      const check = await ensureStateLoaded(nextState, force);
      const pool = (check.observations || observations).filter(
        (o) => o.state.toLowerCase() === nextState.toLowerCase()
      );
      if (pool.length > 0) {
        // Ensure shared district exists in either state master or live rows
        const liveDists = Array.from(new Set(pool.map((o) => o.district))).sort((a, b) => a.localeCompare(b));
        if (!nextDefaultDist && liveDists[0]) {
          setSharedDistrict(liveDists[0]);
          setAlertDistrict(liveDists[0]);
        }
        // Smart crop carry-forward: keep current crop if available in the new state, otherwise switch to closest/top live crop
        const counts = new Map<string, number>();
        for (const o of pool) counts.set(o.commodity, (counts.get(o.commodity) || 0) + 1);
        const currentCrop = focusCommodity || (commodityFilter !== 'all' ? commodityFilter : '');
        if (currentCrop && !counts.has(currentCrop)) {
          const firstWord = currentCrop.toLowerCase().split(/[\s(]/)[0];
          const closest = Array.from(counts.keys()).find(
            (c) => c.toLowerCase().includes(firstWord) || firstWord.includes(c.toLowerCase())
          );
          const topCrop =
            closest || Array.from(counts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] || '';
          if (topCrop) {
            setFocusCommodity(topCrop);
            if (commodityFilter !== 'all') setCommodityFilter(topCrop);
            setAlertCrop(topCrop);
            setSyncMsg(
              `${nextState}: ${check.count} live records loaded. "${currentCrop}" has no ${nextState} rates today — switched to ${topCrop}.`
            );
          }
        } else if (check.ok && check.count > 0) {
          setSyncMsg(`${nextState}: ${check.count} live AGMARKNET records loaded.`);
        }
      }
      return { ok: check.ok, count: check.count, state: check.state, error: check.error };
    },
    [observations, ensureStateLoaded, focusCommodity, commodityFilter]
  );

  useEffect(() => {
    void fetchPrices();
  }, [fetchPrices, observations.length]);

  useEffect(() => {
    if (subTab !== 'admin' || !isAdmin) return;
    auth.currentUser
      ?.getIdToken()
      .then((token) =>
        fetch('/api/market/v2/admin/overview', {
          headers: { Authorization: `Bearer ${token}` },
        })
      )
      .then((r) => r.json())
      .then((d) => d.success && setAdminOverview(d))
      .catch(() => undefined);
  }, [subTab, isAdmin, syncMeta?.lastSyncIso]);

  const handleSelectQuickCrop = (cropName: string) => {
    if (cropName === 'all') {
      setCommodityFilter('all');
      setVarietyFilter('all');
      setPage(1);
      return;
    }
    setCommodityFilter(cropName);
    setFocusCommodity(cropName);
    setAlertCrop(cropName);
    setVarietyFilter('all');
    setSortBy('modal_price');
    setSortDir('desc');
    setPage(1);
  };

  const handleClearFilters = () => {
    setSearch('');
    setCommodityFilter('all');
    setPriceStateFilter('all');
    setDistrictFilter('all');
    setTalukaFilter('');
    setVarietyFilter('all');
    setDateFrom('');
    setDateTo('');
    setSortBy('observation_date');
    setSortDir('desc');
    setPage(1);
  };

  const handleSort = (col: string) => {
    if (sortBy === col) {
      setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortBy(col);
      setSortDir(col === 'market_name' || col === 'commodity_name' ? 'asc' : 'desc');
    }
    setPage(1);
  };

  const handleSync = async () => {
    setSyncing(true);
    setSyncErr('');
    setSyncMsg('');
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) {
        setSyncErr(
          language === 'mr'
            ? 'ताजे भाव आणण्यासाठी कृपया प्रथम साइन इन करा.'
            : language === 'hi'
              ? 'ताज़ा भाव लाने के लिए कृपया पहले साइन इन करें।'
              : 'Sign in required to trigger market synchronization.'
        );
        return;
      }
      const res = await fetch('/api/market-rates/sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          state: stateFilter,
          district: districtFilter !== 'all' ? districtFilter : undefined,
          commodity: commodityFilter !== 'all' ? commodityFilter : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSyncErr(data.error || 'Sync failed.');
        return;
      }
      onSyncComplete(data.observations || [], data.syncMeta);
      setSyncMsg(data.syncMeta?.note || 'Sync finished.');
      void fetchPrices();
    } catch {
      setSyncErr('Network error while contacting market sync endpoint.');
    } finally {
      setSyncing(false);
    }
  };

  const handleToggleFavorite = async (row: MarketObservation) => {
    if (!user) {
      onSignIn?.();
      return;
    }
    const existing = favorites.find((f) => f.commodity === row.commodity && f.market === row.market);
    try {
      if (existing) {
        await deleteDoc(doc(db, 'marketFavorites', existing.id));
      } else {
        const favId = `fav-${user.uid.slice(0, 6)}-${Date.now().toString(36)}`;
        await setDoc(doc(db, 'marketFavorites', favId), {
          id: favId,
          userId: user.uid,
          commodity: row.commodity.slice(0, 80),
          market: row.market.slice(0, 120),
          district: row.district.slice(0, 80),
          label: `${row.commodity} · ${row.market}`.slice(0, 180),
          createdAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'marketFavorites');
    }
  };

  const handleSpeakRow = (row: MarketObservation) => {
    if (speakingId === row.id) {
      stopSpeaking();
      setSpeakingId(null);
      return;
    }
    const localName = localizeCropName(row.commodity, language);
    const kg = formatPerKg(row.modalPriceInr);
    const text =
      language === 'mr'
        ? `${row.market} मंडीत ${localName} चा साधारण भाव ${row.modalPriceInr} रुपये प्रति क्विंटल म्हणजेच ${kg} प्रति किलो आहे. कमीत कमी ${row.minPriceInr} आणि जास्तीत जास्त ${row.maxPriceInr} रुपये.`
        : language === 'hi'
          ? `${row.market} मंडी में ${localName} का साधारण भाव ${row.modalPriceInr} रुपये प्रति क्विंटल यानी ${kg} प्रति किलो है। न्यूनतम ${row.minPriceInr} और अधिकतम ${row.maxPriceInr} रुपये।`
          : `${localName} at ${row.market}, ${row.district}. Usual rate is ${row.modalPriceInr} rupees per quintal, or ${kg} per kilogram. Low ${row.minPriceInr}, high ${row.maxPriceInr}.`;
    setSpeakingId(row.id);
    speakFarmerText(text, language);
  };

  const handleSpeakTriggeredAlerts = () => {
    if (speakingId === 'alerts') {
      stopSpeaking();
      setSpeakingId(null);
      return;
    }
    const summary = triggeredAlerts
      .map(({ alert, matchedObservation }) => {
        const name = localizeCropName(alert.commodity, language);
        return language === 'mr'
          ? `${name} ला ${matchedObservation.market} मध्ये ${matchedObservation.modalPriceInr} रुपये भाव मिळाला आहे.`
          : language === 'hi'
            ? `${name} को ${matchedObservation.market} में ${matchedObservation.modalPriceInr} रुपये भाव मिला है।`
            : `${name} reached ${matchedObservation.modalPriceInr} rupees per quintal at ${matchedObservation.market}.`;
      })
      .join(' ');
    setSpeakingId('alerts');
    speakFarmerText(summary, language);
  };

  const handleCreateAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onSignIn?.();
      return;
    }
    const target = Number(alertTarget);
    if (!alertCrop.trim() || !target || target <= 0) return;
    const alertId = `alt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    try {
      await setDoc(doc(db, 'marketAlerts', alertId), {
        id: alertId,
        userId: user.uid,
        commodity: alertCrop.trim().slice(0, 80),
        district: alertDistrict.trim().slice(0, 80),
        condition: alertCondition,
        targetModalPerQuintalInr: Math.round(target),
        active: true,
        createdAt: serverTimestamp(),
      });
      setSyncMsg(
        language === 'mr'
          ? `${localizeCropName(alertCrop, 'mr')} साठी ${formatInr(target)}/क्विंटल अलर्ट जतन केला.`
          : language === 'hi'
            ? `${localizeCropName(alertCrop, 'hi')} के लिए ${formatInr(target)}/क्विंटल अलर्ट सेव किया।`
            : `Price alert saved for ${alertCrop} (${alertCondition} ${formatInr(target)}/qtl).`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `marketAlerts/${alertId}`);
    }
  };

  const handleDeleteAlert = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'marketAlerts', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `marketAlerts/${id}`);
    }
  };

  const triggeredAlerts = useMemo(
    () => evaluateAlertsAgainstObservations(alerts, observations),
    [alerts, observations]
  );

  const liveAuctionRows = listings.filter((l) => l.auctionStatus === 'OPEN');
  const maxSpread = useMemo(() => Math.max(1, ...rows.map((o) => o.maxPriceInr)), [rows]);

  // Highlight highest modal rate per page when a specific crop is chosen
  const topModalForSelectedCrop = useMemo(() => {
    if (commodityFilter === 'all' || rows.length < 2) return null;
    return Math.max(...rows.map((r) => r.modalPriceInr));
  }, [commodityFilter, rows]);

  const activeFilterCount =
    (districtFilter !== 'all' ? 1 : 0) +
    (varietyFilter !== 'all' ? 1 : 0) +
    (dateFrom ? 1 : 0) +
    (dateTo ? 1 : 0);

  const tabs: Array<{ id: MarketSubTab; label: string }> = [
    { id: 'prices', label: copy.tabs.prices },
    { id: 'smart_sell', label: copy.tabs.smart_sell },
    { id: 'comparison', label: copy.tabs.comparison },
    { id: 'analytics', label: copy.tabs.analytics },
    { id: 'alerts', label: `${copy.tabs.alerts}${triggeredAlerts.length ? ` (${triggeredAlerts.length})` : ''}` },
    ...(isAdmin ? [{ id: 'admin' as MarketSubTab, label: copy.tabs.admin }] : []),
  ];

  const allDistrictChoices = activeStateDistricts;

  return (
    <div className="space-y-6">
      {/* Header with Inline One-Tap Language Switcher */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold text-forest-950 tracking-tight">{copy.pageTitle}</h1>
          <p className="text-sm text-ink-600 max-w-2xl">{copy.pageSubtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onLanguageChange && (
            <div className="inline-flex items-center p-1 bg-cream-100 border border-cream-200 rounded-xl" role="group" aria-label="Choose language">
              {LANG_OPTIONS.map((opt) => (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => {
                    stopSpeaking();
                    setSpeakingId(null);
                    onLanguageChange(opt.code);
                  }}
                  className={`min-h-[38px] px-3.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                    language === opt.code
                      ? 'bg-forest-900 text-cream-50 shadow-sm'
                      : 'text-ink-700 hover:bg-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}

          <select
            aria-label="State filter"
            value={stateFilter}
            onChange={(e) => void handleSelectGlobalState(e.target.value)}
            className="min-h-[44px] px-3 bg-white border border-cream-300 rounded-xl text-sm text-ink-900 font-medium"
          >
            {STATES.map((s) => (
              <option key={s} value={s}>
                {s}{availableStates.includes(s) ? ' ●' : ''}
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={syncing}
            onClick={handleSync}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 bg-forest-800 text-cream-50 text-sm font-medium rounded-xl hover:bg-forest-900 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
            {syncing ? copy.syncing : copy.syncBtn}
          </button>
        </div>
      </div>

      {/* Simple Honest Source Notice */}
      <div className="bg-white border border-cream-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm text-ink-600">
        <span>{copy.disclaimerShort}</span>
        <span className="font-mono text-xs tabular-nums text-ink-500">
          {providers.filter((p) => p.status === 'live').length}/{providers.length} live · {observations.length} records
        </span>
      </div>

      {/* Visual Crop Photo Quick-Picker (always easy to tap across tabs) */}
      {quickCrops.length > 0 && subTab !== 'admin' && (
        <section className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-forest-950">{copy.pickCropHeading}</h2>
            {commodityFilter !== 'all' && (
              <button
                type="button"
                onClick={() => handleSelectQuickCrop('all')}
                className="text-xs font-medium text-forest-800 hover:underline cursor-pointer"
              >
                {copy.allCrops}
              </button>
            )}
          </div>
          <div className="flex items-stretch gap-2.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => handleSelectQuickCrop('all')}
              className={`shrink-0 w-[92px] min-h-[96px] rounded-xl border p-2 flex flex-col items-center justify-center gap-1.5 text-center transition-colors cursor-pointer ${
                commodityFilter === 'all' && subTab === 'prices'
                  ? 'bg-forest-900 border-forest-900 text-cream-50 shadow-sm'
                  : 'bg-white border-cream-200 text-forest-950 hover:border-forest-700/50'
              }`}
            >
              <LayoutGrid className="w-6 h-6" />
              <span className="text-xs font-semibold leading-tight">{copy.allCrops}</span>
            </button>

            {quickCrops.map((crop) => {
              const isSelected =
                subTab === 'prices'
                  ? commodityFilter === crop.name
                  : focusCommodity === crop.name;
              const localLabel = localizeCropName(crop.name, language);
              return (
                <button
                  key={crop.name}
                  type="button"
                  onClick={() => handleSelectQuickCrop(crop.name)}
                  className={`shrink-0 w-[108px] rounded-xl border overflow-hidden text-left transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-forest-900 border-forest-900 text-cream-50 shadow-sm'
                      : 'bg-white border-cream-200 text-forest-950 hover:border-forest-700/50'
                  }`}
                >
                  <div className="h-14 w-full bg-cream-100 overflow-hidden">
                    <img
                      src={crop.image}
                      alt={localLabel}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="px-2 py-1.5">
                    <div className="text-xs font-semibold leading-tight truncate">{localLabel}</div>
                    {language !== 'en' && (
                      <div className={`text-[10px] truncate ${isSelected ? 'text-forest-200' : 'text-ink-400'}`}>
                        {crop.name}
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* 6-Tab Navigation */}
      <div className="flex items-center gap-1 p-1.5 bg-cream-100 rounded-xl overflow-x-auto">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSubTab(tab.id)}
            className={`flex-1 min-w-[100px] min-h-[44px] px-3 rounded-lg text-sm font-medium whitespace-nowrap cursor-pointer transition-colors ${
              subTab === tab.id ? 'bg-white text-forest-950 shadow-sm' : 'text-ink-600 hover:text-ink-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {syncErr && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-3">{syncErr}</div>}
      {syncMsg && <div className="text-sm text-forest-900 bg-forest-50 border border-forest-200 rounded-xl px-4 py-3">{syncMsg}</div>}

      {/* TAB 1: PRICES */}
      {subTab === 'prices' && (
        <div className="space-y-8">
          {/* Pinned Favorites Strip */}
          {favorites.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm">
              <span className="text-ink-500 font-medium">{copy.savedCrop}:</span>
              {favorites.slice(0, 6).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => {
                    setFocusCommodity(f.commodity);
                    setSubTab('smart_sell');
                  }}
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-3 bg-gold-50 border border-gold-500/40 text-gold-900 rounded-xl cursor-pointer hover:bg-gold-100"
                >
                  <Star className="w-3.5 h-3.5 fill-gold-500 text-gold-600" />
                  {localizeCropName(f.commodity, language)} · {f.market}
                </button>
              ))}
            </div>
          )}

          {/* Clean Search Bar + Easy Cards / Full Table Switch + Collapsible Filters */}
          <section className="space-y-4">
            <div className="bg-white border border-cream-200 rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative flex-1 min-w-[220px]">
                  <Search className="w-4 h-4 text-ink-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPage(1);
                    }}
                    placeholder={copy.searchPlaceholder}
                    className="w-full min-h-[48px] pl-10 pr-4 border border-cream-300 rounded-xl text-sm sm:text-base bg-white"
                  />
                </div>

                <select
                  aria-label="Commodity filter"
                  value={commodityFilter}
                  onChange={(e) => {
                    const val = e.target.value;
                    setCommodityFilter(val);
                    if (val !== 'all') {
                      setFocusCommodity(val);
                      setAlertCrop(val);
                    }
                    setVarietyFilter('all');
                    setPage(1);
                  }}
                  className="min-h-[48px] px-3.5 bg-white border border-cream-300 rounded-xl text-sm min-w-[160px]"
                >
                  <option value="all">{copy.allCrops}</option>
                  {commodityOptions.map((c) => (
                    <option key={c} value={c}>
                      {localizeCropName(c, language)}
                      {language !== 'en' ? ` (${c})` : ''}
                    </option>
                  ))}
                </select>

                <div className="inline-flex items-center p-1 bg-cream-100 rounded-xl shrink-0">
                  <button
                    type="button"
                    onClick={() => setViewMode('cards')}
                    className={`inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
                      viewMode === 'cards' ? 'bg-white text-forest-950 shadow-sm' : 'text-ink-600'
                    }`}
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                    {copy.easyView}
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('table')}
                    className={`inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
                      viewMode === 'table' ? 'bg-white text-forest-950 shadow-sm' : 'text-ink-600'
                    }`}
                  >
                    <Table2 className="w-3.5 h-3.5" />
                    {copy.tableView}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setShowMoreFilters((v) => !v)}
                  className="inline-flex items-center gap-1.5 min-h-[48px] px-4 bg-cream-50 border border-cream-300 rounded-xl text-sm font-medium text-forest-950 hover:bg-cream-100 cursor-pointer whitespace-nowrap"
                >
                  <SlidersHorizontal className="w-4 h-4 text-forest-700" />
                  {showMoreFilters ? copy.hideFilters : copy.moreFilters}
                  {activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
                  {showMoreFilters ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>
              </div>

              {showMoreFilters && (
                <div className="pt-3 border-t border-cream-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 text-sm">
                  <select
                    aria-label="State filter"
                    value={priceStateFilter}
                    onChange={(e) => {
                      const nextState = e.target.value;
                      if (nextState === 'all') {
                        setPriceStateFilter('all');
                        setDistrictFilter('all');
                        setTalukaFilter('');
                        setPage(1);
                      } else {
                        void handleSelectGlobalState(nextState);
                      }
                    }}
                    className="min-h-[44px] px-3 bg-white border border-cream-300 rounded-xl"
                  >
                    <option value="all">All Loaded States ({availableStates.length})</option>
                    {STATES.map((st) => (
                      <option key={st} value={st}>
                        {st}{availableStates.includes(st) ? ' ●' : ''}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="District filter"
                    value={districtFilter}
                    onChange={(e) => {
                      setDistrictFilter(e.target.value);
                      setPage(1);
                    }}
                    className="min-h-[44px] px-3 bg-white border border-cream-300 rounded-xl"
                  >
                    <option value="all">All Districts</option>
                    {districtOptions.map((d) => <option key={d} value={d}>{d}</option>)}
                  </select>
                  <input
                    type="text"
                    aria-label="Taluka or market filter"
                    value={talukaFilter}
                    onChange={(e) => {
                      setTalukaFilter(e.target.value);
                      setPage(1);
                    }}
                    placeholder="Taluka / Market…"
                    className="min-h-[44px] px-3 bg-white border border-cream-300 rounded-xl"
                  />
                  <select
                    aria-label="Variety filter"
                    value={varietyFilter}
                    onChange={(e) => {
                      setVarietyFilter(e.target.value);
                      setPage(1);
                    }}
                    className="min-h-[44px] px-3 bg-white border border-cream-300 rounded-xl"
                  >
                    <option value="all">All Varieties</option>
                    {varietyOptions.map((v) => <option key={v} value={v}>{v}</option>)}
                  </select>
                  <input
                    type="date"
                    aria-label="Date from"
                    value={dateFrom}
                    onChange={(e) => {
                      setDateFrom(e.target.value);
                      setPage(1);
                    }}
                    className="min-h-[44px] px-3 border border-cream-300 rounded-xl"
                  />
                  <input
                    type="date"
                    aria-label="Date to"
                    value={dateTo}
                    onChange={(e) => {
                      setDateTo(e.target.value);
                      setPage(1);
                    }}
                    className="min-h-[44px] px-3 border border-cream-300 rounded-xl"
                  />
                  <button
                    type="button"
                    onClick={handleClearFilters}
                    className="min-h-[44px] px-4 bg-white border border-cream-300 text-ink-700 font-medium rounded-xl hover:bg-cream-50 cursor-pointer"
                  >
                    {copy.clearFilters}
                  </button>
                </div>
              )}
            </div>

            {rows.length === 0 ? (
              <div className="bg-white border border-cream-200 rounded-2xl p-10 text-center space-y-2">
                <div className="text-base font-semibold text-forest-950">
                  {loadingPrices ? 'Loading verified APMC rates…' : copy.noPricesTitle}
                </div>
                <p className="text-sm text-ink-500 max-w-lg mx-auto">
                  {syncMeta?.status === 'api_key_missing'
                    ? 'Market data feed is not configured on the server runtime. No fabricated prices are displayed.'
                    : 'Tap "All Crops" or clear filters to see available real mandi rates.'}
                </p>
                {(commodityFilter !== 'all' || districtFilter !== 'all' || search.trim()) && (
                  <button
                    type="button"
                    onClick={handleClearFilters}
                    className="mt-2 inline-flex items-center min-h-[44px] px-5 bg-forest-800 text-cream-50 text-sm font-medium rounded-xl cursor-pointer"
                  >
                    {copy.clearFilters}
                  </button>
                )}
              </div>
            ) : viewMode === 'cards' ? (
              /* EASY CARDS VIEW (Default for Farmers) */
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {rows.map((row) => {
                  const isFav = favorites.some((f) => f.commodity === row.commodity && f.market === row.market);
                  const isTopForCrop = topModalForSelectedCrop !== null && row.modalPriceInr === topModalForSelectedCrop;
                  const localName = localizeCropName(row.commodity, language);
                  const span = Math.max(1, row.maxPriceInr - row.minPriceInr);
                  const modalPosPct = Math.min(100, Math.max(0, ((row.modalPriceInr - row.minPriceInr) / span) * 100));
                  const isSpeaking = speakingId === row.id;

                  return (
                    <article
                      key={row.id}
                      className={`bg-white rounded-2xl border p-4 flex flex-col justify-between gap-4 transition-colors ${
                        isTopForCrop ? 'border-forest-700 ring-1 ring-forest-700/20' : 'border-cream-200 hover:border-forest-700/40'
                      }`}
                    >
                      <div className="space-y-3.5">
                        {/* Crop photo + Title + Star */}
                        <div className="flex items-start gap-3">
                          <img
                            src={getCropImage(row.commodity)}
                            alt={localName}
                            referrerPolicy="no-referrer"
                            className="w-16 h-16 rounded-xl object-cover shrink-0 bg-cream-100"
                          />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <h3 className="text-base font-bold text-forest-950 leading-tight truncate">
                                  {localName}
                                </h3>
                                <div className="text-xs text-ink-500 mt-0.5 truncate">
                                  {language !== 'en' ? `${row.commodity} · ` : ''}
                                  {row.variety || 'Local'} · {row.grade || 'FAQ'}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => void handleToggleFavorite(row)}
                                aria-label={isFav ? copy.savedCrop : copy.saveCrop}
                                className={`shrink-0 inline-flex items-center gap-1 min-h-[36px] px-2.5 rounded-lg border text-xs font-medium cursor-pointer ${
                                  isFav
                                    ? 'bg-gold-50 border-gold-500/60 text-gold-900'
                                    : 'bg-cream-50 border-cream-200 text-ink-600 hover:border-gold-500/50'
                                }`}
                              >
                                <Star className={`w-3.5 h-3.5 ${isFav ? 'fill-gold-500 text-gold-600' : ''}`} />
                                <span className="hidden sm:inline">{isFav ? copy.savedCrop : copy.saveCrop}</span>
                              </button>
                            </div>

                            <div className="flex items-center gap-1.5 text-xs text-ink-700 mt-1.5">
                              <MapPin className="w-3.5 h-3.5 text-forest-700 shrink-0" />
                              <span className="font-medium truncate">{row.market}, {row.district}</span>
                            </div>
                          </div>
                        </div>

                        {isTopForCrop && (
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-gold-100 border border-gold-500/40 rounded-lg text-xs font-semibold text-forest-950">
                            <Award className="w-3.5 h-3.5 text-gold-700" />
                            {copy.highestModalBadge}
                          </div>
                        )}

                        {/* Big Readable Rate Box */}
                        <div className="bg-cream-50 border border-cream-200 rounded-xl p-3.5 flex flex-wrap items-baseline justify-between gap-2">
                          <div>
                            <div className="text-xs font-medium text-ink-500">{copy.usualLabel}</div>
                            <div className="text-2xl font-mono font-bold text-forest-950 tabular-nums leading-tight mt-0.5">
                              {formatInr(row.modalPriceInr)}
                              <span className="text-xs font-sans font-normal text-ink-500 ml-1">{copy.perQtl}</span>
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="text-xs font-medium text-ink-500">{copy.perKg}</div>
                            <div className="text-lg font-mono font-bold text-forest-800 tabular-nums mt-0.5">
                              {formatPerKg(row.modalPriceInr)}
                              <span className="text-xs font-sans font-normal text-ink-500 ml-0.5">{copy.perKg}</span>
                            </div>
                          </div>
                        </div>

                        {/* Visual Low → Usual → High Range Bar */}
                        <div className="space-y-1.5">
                          <div className="relative h-2.5 bg-cream-200 rounded-full">
                            <div className="absolute inset-y-0 left-0 right-0 bg-forest-700/20 rounded-full" />
                            <div
                              className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-4 h-4 rounded-full bg-forest-900 border-2 border-white shadow-sm"
                              style={{ left: `${modalPosPct}%` }}
                            />
                          </div>
                          <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-ink-600">
                            <span>{copy.lowLabel}: {formatInr(row.minPriceInr)}</span>
                            <span>{copy.highLabel}: {formatInr(row.maxPriceInr)}</span>
                          </div>
                        </div>

                        <div className="text-[11px] text-ink-500 flex items-center justify-between gap-2">
                          <span>{row.observationDate} · {row.freshness}</span>
                          {row.validationStatus === 'anomaly_flagged' && (
                            <span className="text-gold-700 font-medium">Wide price gap</span>
                          )}
                        </div>
                      </div>

                      {/* Large Farmer Touch Actions */}
                      <div className="flex items-center gap-2 pt-2 border-t border-cream-200">
                        <button
                          type="button"
                          onClick={() => {
                            setFocusCommodity(row.commodity);
                            setSubTab('smart_sell');
                          }}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 bg-forest-800 text-cream-50 text-xs sm:text-sm font-semibold rounded-xl hover:bg-forest-900 cursor-pointer whitespace-nowrap"
                        >
                          <Calculator className="w-4 h-4" />
                          {copy.bestPlaceBtn}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setFocusCommodity(row.commodity);
                            setSubTab('comparison');
                          }}
                          className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 bg-white border border-cream-300 text-forest-950 text-xs sm:text-sm font-medium rounded-xl hover:bg-cream-50 cursor-pointer whitespace-nowrap"
                        >
                          <Scale className="w-4 h-4 text-forest-700" />
                          {copy.compareBtn}
                        </button>
                        {canSpeak() && (
                          <button
                            type="button"
                            onClick={() => handleSpeakRow(row)}
                            aria-label={isSpeaking ? copy.stopBtn : copy.listenBtn}
                            className={`inline-flex items-center justify-center min-h-[44px] w-[44px] shrink-0 rounded-xl border cursor-pointer ${
                              isSpeaking
                                ? 'bg-forest-900 border-forest-900 text-cream-50'
                                : 'bg-white border-cream-300 text-forest-800 hover:bg-cream-50'
                            }`}
                          >
                            {isSpeaking ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              /* FULL TABLE VIEW */
              <div className="bg-white border border-cream-200 rounded-2xl overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm min-w-[840px]">
                  <thead className="bg-cream-50 border-b border-cream-200 text-ink-500 text-xs">
                    <tr>
                      <th className="px-3 py-3 w-8" />
                      <th className="px-3 py-3 font-medium">
                        <button type="button" onClick={() => handleSort('commodity_name')} className="inline-flex items-center gap-1 cursor-pointer">
                          Commodity <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="px-3 py-3 font-medium">
                        <button type="button" onClick={() => handleSort('market_name')} className="inline-flex items-center gap-1 cursor-pointer">
                          Market / District <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="px-3 py-3 font-medium">
                        <button type="button" onClick={() => handleSort('observation_date')} className="inline-flex items-center gap-1 cursor-pointer">
                          Observed <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="px-3 py-3 font-medium text-right">{copy.lowLabel}</th>
                      <th className="px-3 py-3 font-medium text-right">
                        <button type="button" onClick={() => handleSort('modal_price')} className="inline-flex items-center gap-1 cursor-pointer">
                          {copy.usualLabel} <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="px-3 py-3 font-medium text-right">{copy.highLabel}</th>
                      <th className="px-3 py-3 font-medium w-28">Range</th>
                      <th className="px-3 py-3 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-cream-200">
                    {rows.map((row) => {
                      const isFav = favorites.some((f) => f.commodity === row.commodity && f.market === row.market);
                      const isTopForCrop = topModalForSelectedCrop !== null && row.modalPriceInr === topModalForSelectedCrop;
                      const minPct = (row.minPriceInr / maxSpread) * 100;
                      const widthPct = Math.max(2, ((row.maxPriceInr - row.minPriceInr) / maxSpread) * 100);
                      const modalPct = (row.modalPriceInr / maxSpread) * 100;
                      return (
                        <tr key={row.id} className={isTopForCrop ? 'bg-forest-50/60' : 'hover:bg-cream-50/60'}>
                          <td className="px-3 py-3">
                            <button
                              type="button"
                              onClick={() => void handleToggleFavorite(row)}
                              aria-label={isFav ? 'Remove favorite' : 'Pin favorite'}
                              className="cursor-pointer"
                            >
                              <Star className={`w-4 h-4 ${isFav ? 'fill-gold-500 text-gold-600' : 'text-ink-300 hover:text-gold-600'}`} />
                            </button>
                          </td>
                          <td className="px-3 py-3">
                            <div className="font-semibold text-forest-950 flex items-center gap-1.5">
                              <span>{localizeCropName(row.commodity, language)}</span>
                              {isTopForCrop && (
                                <span className="text-[10px] font-semibold bg-gold-100 border border-gold-500/40 text-forest-950 px-1.5 py-0.5 rounded">
                                  {copy.highestModalBadge}
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-ink-400">
                              {language !== 'en' ? `${row.commodity} · ` : ''}
                              {row.variety} · {row.grade || 'FAQ'}
                              {row.validationStatus === 'anomaly_flagged' ? ' · Spread flagged' : ''}
                            </div>
                          </td>
                          <td className="px-3 py-3 text-ink-700">{row.market}, {row.district}</td>
                          <td className="px-3 py-3 text-ink-500 text-xs">{row.observationDate} · {row.freshness}</td>
                          <td className="px-3 py-3 text-right font-mono tabular-nums">{formatInr(row.minPriceInr)}</td>
                          <td className="px-3 py-3 text-right">
                            <div className="font-mono tabular-nums font-bold text-forest-950">{formatInr(row.modalPriceInr)}</div>
                            <div className="text-[11px] font-mono text-forest-700">{formatPerKg(row.modalPriceInr)}{copy.perKg}</div>
                          </td>
                          <td className="px-3 py-3 text-right font-mono tabular-nums">{formatInr(row.maxPriceInr)}</td>
                          <td className="px-3 py-3">
                            <div className="relative h-2 bg-cream-200 rounded-full">
                              <div className="absolute h-2 bg-forest-700/35 rounded-full" style={{ left: `${minPct}%`, width: `${widthPct}%` }} />
                              <div className="absolute w-2.5 h-2.5 bg-forest-900 rounded-full top-1/2 -translate-y-1/2 -translate-x-1/2" style={{ left: `${modalPct}%` }} />
                            </div>
                          </td>
                          <td className="px-3 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                setFocusCommodity(row.commodity);
                                setSubTab('smart_sell');
                              }}
                              className="inline-flex items-center gap-1 min-h-[36px] px-3 bg-forest-800 text-cream-50 text-xs font-medium rounded-lg hover:bg-forest-900 cursor-pointer whitespace-nowrap"
                            >
                              <Calculator className="w-3.5 h-3.5" />
                              {copy.bestPlaceBtn}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* Farmer-friendly Large Pagination */}
            <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-ink-600">
              <span className="tabular-nums text-xs sm:text-sm">
                Showing {rows.length} of {total} observations (Page {page} of {totalPages})
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 min-h-[42px] px-4 bg-white border border-cream-300 rounded-xl font-medium disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" /> Prev
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex items-center gap-1 min-h-[42px] px-4 bg-white border border-cream-300 rounded-xl font-medium disabled:opacity-40 cursor-pointer"
                >
                  Next <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </section>

          {/* Clearly Separated First-Party Sections */}
          <section className="space-y-3">
            <h2 className="text-base font-semibold text-forest-950">2. Live Platform Auction Prices (First-Party)</h2>
            <div className="bg-white border border-cream-200 rounded-2xl overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm min-w-[600px]">
                <thead className="bg-cream-50 border-b border-cream-200 text-ink-500 text-xs">
                  <tr>
                    <th className="px-4 py-3 font-medium">Commodity</th>
                    <th className="px-4 py-3 font-medium">District</th>
                    <th className="px-4 py-3 font-medium text-right">Qty (qtl)</th>
                    <th className="px-4 py-3 font-medium text-right">Seller Ask / qtl</th>
                    <th className="px-4 py-3 font-medium text-right">Current Bid / qtl</th>
                    <th className="px-4 py-3 font-medium text-right">Bids</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-cream-200">
                  {liveAuctionRows.length === 0 ? (
                    <tr><td colSpan={6} className="px-4 py-6 text-center text-ink-500">No live open auctions right now.</td></tr>
                  ) : (
                    liveAuctionRows.map((l) => (
                      <tr key={l.id}>
                        <td className="px-4 py-3 font-medium text-forest-950">{localizeCropName(l.commodity, language)} · Grade {l.grade}</td>
                        <td className="px-4 py-3 text-ink-700">{l.sellerDistrict}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">{l.quantityQuintals}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">{formatInr(l.expectedPerQuintalInr)}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-forest-900">
                          {l.highestBidAmountInr > 0 ? formatInr(Math.round(l.highestBidAmountInr / l.quantityQuintals)) : 'No bids'}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">{l.bidCount}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="space-y-3">
            <h2 className="text-base font-semibold text-forest-950">3. Actual Completed Deal Prices (Your Account)</h2>
            <div className="bg-white border border-cream-200 rounded-2xl overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm min-w-[600px]">
                <thead className="bg-cream-50 border-b border-cream-200 text-ink-500 text-xs">
                  <tr>
                    <th className="px-4 py-3 font-medium">Commodity</th>
                    <th className="px-4 py-3 font-medium text-right">Quantity (qtl)</th>
                    <th className="px-4 py-3 font-medium text-right">Agreed Rate / qtl</th>
                    <th className="px-4 py-3 font-medium text-right">Est. Net Proceeds</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-cream-200">
                  {deals.length === 0 ? (
                    <tr><td colSpan={5} className="px-4 py-6 text-center text-ink-500">No completed deals recorded on your account yet.</td></tr>
                  ) : (
                    deals.map((d) => (
                      <tr key={d.id}>
                        <td className="px-4 py-3 font-medium text-forest-950">{localizeCropName(d.commodity, language)} · Grade {d.grade}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">{d.quantityQuintals}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">{formatInr(d.pricePerQuintalInr)}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-forest-900">{formatInr(d.estimatedNetProceedsInr)}</td>
                        <td className="px-4 py-3 text-ink-700">{d.status} · {d.paymentStatus}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: SMART SELL */}
      {subTab === 'smart_sell' && (
        <SmartSellTab
          commodities={commodityOptions}
          observations={observations}
          availableStates={availableStates}
          loadingStateName={loadingStateName}
          onEnsureState={handleSelectGlobalState}
          sharedState={stateFilter}
          sharedDistrict={sharedDistrict}
          sharedTaluka={sharedTaluka}
          onSharedDistrictChange={(d) => {
            setSharedDistrict(d);
            setAlertDistrict(d);
          }}
          onSharedTalukaChange={setSharedTaluka}
          onSharedCropChange={(c) => {
            setFocusCommodity(c);
            setAlertCrop(c);
          }}
          defaultCommodity={focusCommodity}
          user={user}
          onSignIn={onSignIn}
          language={language}
          decisions={decisions}
          onCreateAlert={(crop, dist, target) => {
            setAlertCrop(crop);
            setAlertDistrict(dist);
            setAlertCondition('above');
            setAlertTarget(String(target));
            setSubTab('alerts');
          }}
        />
      )}

      {/* TAB 3: COMPARE */}
      {subTab === 'comparison' && (
        <CompareTab
          commodities={commodityOptions}
          observations={observations}
          availableStates={availableStates}
          sharedState={stateFilter}
          sharedDistrict={sharedDistrict}
          onSharedStateChange={(st) => void handleSelectGlobalState(st)}
          onSharedDistrictChange={(d) => {
            setSharedDistrict(d);
            setAlertDistrict(d);
          }}
          onSharedCropChange={(c) => {
            setFocusCommodity(c);
            setAlertCrop(c);
          }}
          defaultCommodity={focusCommodity}
          defaultDistrict={sharedDistrict}
          language={language}
        />
      )}

      {/* TAB 4: ANALYTICS */}
      {subTab === 'analytics' && (
        <AnalyticsTab
          commodities={commodityOptions}
          districts={activeStateDistricts}
          defaultCommodity={focusCommodity}
          language={language}
        />
      )}

      {/* TAB 5: ALERTS & FAVORITES */}
      {subTab === 'alerts' && (
        <div className="space-y-5">
          {triggeredAlerts.length > 0 && (
            <div className="bg-forest-900 text-cream-50 rounded-2xl p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-base font-semibold">
                  {language === 'mr'
                    ? 'तुमच्या पिकाचे दर लक्ष्य गाठले आहे!'
                    : language === 'hi'
                      ? 'आपकी फसल का लक्ष्य भाव आ गया है!'
                      : 'Good news — Your price alert triggered!'}
                </div>
                {canSpeak() && (
                  <button
                    type="button"
                    onClick={handleSpeakTriggeredAlerts}
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-4 bg-white/15 hover:bg-white/25 text-cream-50 text-sm font-medium rounded-xl cursor-pointer"
                  >
                    {speakingId === 'alerts' ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                    {speakingId === 'alerts' ? copy.stopBtn : copy.listenBtn}
                  </button>
                )}
              </div>
              <div className="space-y-1.5 text-sm">
                {triggeredAlerts.map(({ alert, matchedObservation }) => (
                  <div key={alert.id} className="text-forest-50">
                    <strong>{localizeCropName(alert.commodity, language)}</strong> hit{' '}
                    <span className="font-mono font-bold text-gold-300">{formatInr(matchedObservation.modalPriceInr)}/qtl</span>{' '}
                    ({formatPerKg(matchedObservation.modalPriceInr)}{copy.perKg}) at {matchedObservation.market} ({matchedObservation.observationDate}) — matching your {alert.condition} {formatInr(alert.targetModalPerQuintalInr)}/qtl rule.
                  </div>
                ))}
              </div>
            </div>
          )}

          {!user && (
            <div className="bg-gold-50 border border-gold-500/40 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-ink-900">
                {language === 'mr'
                  ? 'भाव अलर्ट आणि आवडती मंडी जतन करण्यासाठी कृपया Google ने साइन इन करा.'
                  : language === 'hi'
                    ? 'भाव अलर्ट और पसंदीदा मंडी सेव करने के लिए कृपया Google से साइन इन करें।'
                    : 'Sign in with Google to save price alerts and pin your favorite mandis.'}
              </p>
              {onSignIn && (
                <button
                  type="button"
                  onClick={onSignIn}
                  className="min-h-[44px] px-5 bg-forest-800 text-cream-50 text-sm font-semibold rounded-xl hover:bg-forest-900 cursor-pointer"
                >
                  Sign in with Google
                </button>
              )}
            </div>
          )}

          <section className="bg-white border border-cream-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-2 text-forest-950">
              <BellPlus className="w-5 h-5 text-forest-700" />
              <h3 className="text-base font-semibold">
                {language === 'mr'
                  ? 'नवीन भाव अलर्ट लावा'
                  : language === 'hi'
                    ? 'नया भाव अलर्ट लगाएँ'
                    : 'Create Commodity Price Alert'}
              </h3>
            </div>

            {alertCropAvgModal !== null && (
              <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm bg-cream-50 border border-cream-200 rounded-xl p-3">
                <span className="text-ink-600">
                  {localizeCropName(alertCrop, language)} {copy.usualLabel}:{' '}
                  <strong className="font-mono text-forest-950">{formatInr(alertCropAvgModal)}{copy.perQtl}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setAlertCondition('above');
                    setAlertTarget(String(alertCropAvgModal + 200));
                  }}
                  className="min-h-[38px] px-3 bg-white border border-forest-700/40 text-forest-900 font-semibold rounded-lg hover:bg-forest-50 cursor-pointer"
                >
                  {copy.alertQuick200} ({formatInr(alertCropAvgModal + 200)})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAlertCondition('above');
                    setAlertTarget(String(alertCropAvgModal + 500));
                  }}
                  className="min-h-[38px] px-3 bg-white border border-forest-700/40 text-forest-900 font-semibold rounded-lg hover:bg-forest-50 cursor-pointer"
                >
                  {copy.alertQuick500} ({formatInr(alertCropAvgModal + 500)})
                </button>
              </div>
            )}

            <form onSubmit={handleCreateAlert} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <select
                aria-label="Alert crop"
                value={alertCrop}
                onChange={(e) => setAlertCrop(e.target.value)}
                className="min-h-[48px] px-3 border border-cream-300 rounded-xl text-sm bg-white"
              >
                {(commodityOptions.length > 0 ? commodityOptions : ['Onion', 'Tomato', 'Wheat', 'Soyabean']).map((c) => (
                  <option key={c} value={c}>
                    {localizeCropName(c, language)}
                    {language !== 'en' ? ` (${c})` : ''}
                  </option>
                ))}
              </select>

              <select
                aria-label="Alert district"
                value={alertDistrict}
                onChange={(e) => setAlertDistrict(e.target.value)}
                className="min-h-[48px] px-3 border border-cream-300 rounded-xl text-sm bg-white"
              >
                <option value="">All Districts</option>
                {allDistrictChoices.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>

              <select
                aria-label="Alert condition"
                value={alertCondition}
                onChange={(e) => setAlertCondition(e.target.value as 'above' | 'below')}
                className="min-h-[48px] px-3 border border-cream-300 rounded-xl text-sm bg-white"
              >
                <option value="above">Modal Above</option>
                <option value="below">Modal Below</option>
              </select>

              <div className="relative">
                <input
                  type="number"
                  min="1"
                  value={alertTarget}
                  onChange={(e) => setAlertTarget(e.target.value)}
                  placeholder="₹ / quintal"
                  className="w-full min-h-[48px] px-3 border border-cream-300 rounded-xl text-sm font-mono tabular-nums"
                  required
                />
                {Number(alertTarget) > 0 && (
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-mono text-ink-500 pointer-events-none">
                    {formatPerKg(Number(alertTarget))}{copy.perKg}
                  </span>
                )}
              </div>

              <button
                type="submit"
                className="min-h-[48px] px-4 bg-forest-800 text-cream-50 text-sm font-semibold rounded-xl hover:bg-forest-900 cursor-pointer"
              >
                Save Alert
              </button>
            </form>

            {alerts.length > 0 && (
              <div className="divide-y divide-cream-200 text-sm pt-2">
                {alerts.map((a) => (
                  <div key={a.id} className="py-3 flex items-center justify-between gap-2">
                    <span className="text-ink-900">
                      <strong>{localizeCropName(a.commodity, language)}</strong> ({a.district || 'All districts'}) · Alert when modal is <strong>{a.condition}</strong>{' '}
                      <span className="font-mono tabular-nums font-semibold text-forest-950">{formatInr(a.targetModalPerQuintalInr)}/qtl</span>{' '}
                      <span className="text-xs text-ink-500">({formatPerKg(a.targetModalPerQuintalInr)}{copy.perKg})</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDeleteAlert(a.id)}
                      aria-label="Remove alert"
                      className="min-h-[38px] px-2.5 text-ink-400 hover:text-red-700 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="bg-white border border-cream-200 rounded-2xl p-6 space-y-3">
            <h3 className="text-base font-semibold text-forest-950">
              {language === 'mr'
                ? 'जतन केलेल्या आवडत्या मंड्या'
                : language === 'hi'
                  ? 'सेव की गई पसंदीदा मंडियाँ'
                  : 'Pinned Market Favorites'}
            </h3>
            {favorites.length === 0 ? (
              <p className="text-sm text-ink-500">
                {language === 'mr'
                  ? 'बाजारभाव टॅबमध्ये कोणत्याही पिकावर स्टार दाबून येथे जतन करा.'
                  : language === 'hi'
                    ? 'मंडी भाव टैब में किसी भी फसल पर स्टार दबाकर यहाँ सेव करें।'
                    : 'Tap the star on any crop card in Prices to pin it here for quick Where to Sell access.'}
              </p>
            ) : (
              <div className="divide-y divide-cream-200 text-sm">
                {favorites.map((f) => (
                  <div key={f.id} className="py-3 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setFocusCommodity(f.commodity);
                        setSubTab('smart_sell');
                      }}
                      className="inline-flex items-center gap-2 text-forest-950 font-semibold hover:underline cursor-pointer"
                    >
                      <Star className="w-4 h-4 fill-gold-500 text-gold-600" />
                      {localizeCropName(f.commodity, language)} · {f.market} ({f.district})
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteDoc(doc(db, 'marketFavorites', f.id))}
                      aria-label="Remove favorite"
                      className="min-h-[38px] px-2.5 text-ink-400 hover:text-red-700 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 6: ADMIN */}
      {subTab === 'admin' && isAdmin && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {providers.map((p) => (
              <div key={p.name} className="bg-white border border-cream-200 rounded-xl p-4 space-y-1">
                <div className="flex items-center justify-between gap-2 text-sm font-semibold text-forest-950">
                  <span className="inline-flex items-center gap-1.5"><ShieldCheck className="w-4 h-4 text-forest-700" />{p.name}</span>
                  <span className="text-xs font-mono font-normal text-gold-700">{p.status}</span>
                </div>
                <p className="text-xs text-ink-500 leading-relaxed">{p.note}</p>
              </div>
            ))}
          </div>

          {syncMeta && (
            <div className="bg-white border border-cream-200 rounded-xl p-5 grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
              <div><div className="text-ink-500">Last Sync</div><div className="font-mono text-forest-950 mt-0.5">{syncMeta.lastSyncIso ? formatIstTime(syncMeta.lastSyncIso) : 'Never'}</div></div>
              <div><div className="text-ink-500">Next Scheduled Sync</div><div className="font-mono text-forest-950 mt-0.5">{syncMeta.nextSyncIso ? formatIstTime(syncMeta.nextSyncIso) : '—'}</div></div>
              <div><div className="text-ink-500">Stored / Rejected</div><div className="font-mono text-forest-950 tabular-nums mt-0.5">{syncMeta.storedCount} / {syncMeta.rejectedCount}</div></div>
              <div><div className="text-ink-500">Anomaly Flags</div><div className="font-mono text-gold-700 tabular-nums mt-0.5">{syncMeta.flaggedAnomalyCount}</div></div>
              {adminOverview?.coverage && (
                <>
                  <div><div className="text-ink-500">Districts Covered</div><div className="font-mono text-forest-950 tabular-nums mt-0.5">{adminOverview.coverage.districtsCount}</div></div>
                  <div><div className="text-ink-500">APMC Markets</div><div className="font-mono text-forest-950 tabular-nums mt-0.5">{adminOverview.coverage.marketsCount}</div></div>
                  <div><div className="text-ink-500">Commodities</div><div className="font-mono text-forest-950 tabular-nums mt-0.5">{adminOverview.coverage.commoditiesCount}</div></div>
                  <div><div className="text-ink-500">Reporting Days</div><div className="font-mono text-forest-950 tabular-nums mt-0.5">{adminOverview.coverage.reportingDaysCount}</div></div>
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
