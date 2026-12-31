import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BellPlus,
  BookmarkCheck,
  Calculator,
  CheckCircle2,
  Fuel,
  Trash2,
  Truck,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase.ts';
import { formatInr } from '../../lib/domain.ts';
import {
  AGRI_VEHICLES,
  DEFAULT_DIESEL_PRICE_INR,
  getEstimatedDieselPriceInr,
  localizeDecision,
  localizeVehicleLabel,
} from '../../lib/marketEngine.ts';
import { ALL_STATE_NAMES, getDistrictsForState } from '../../lib/indiaGeo.ts';
import { getTalukasForDistrict } from '../../lib/indiaTalukas.ts';
import { canSpeak, localizeCropName, MARKET_UI_COPY, speakFarmerText, stopSpeaking } from '../../lib/farmerCopy.ts';
import type {
  LanguageCode,
  MarketObservation,
  QuantityUnit,
  SmartSellAnalysisResult,
  SmartSellDecisionRecord,
  UserProfile,
} from '../../lib/types.ts';

interface SmartSellTabProps {
  commodities: string[];
  observations?: MarketObservation[];
  availableStates?: string[];
  loadingStateName?: string | null;
  onEnsureState?: (state: string, force?: boolean) => Promise<{ ok: boolean; count: number; state: string; error?: string }>;
  sharedState?: string;
  sharedDistrict?: string;
  sharedTaluka?: string;
  onSharedDistrictChange?: (district: string) => void;
  onSharedTalukaChange?: (taluka: string) => void;
  onSharedCropChange?: (commodity: string) => void;
  defaultCommodity?: string;
  user: UserProfile | null;
  onSignIn?: () => void;
  language: LanguageCode;
  decisions: SmartSellDecisionRecord[];
  onCreateAlert: (commodity: string, district: string, targetModalInr: number) => void;
}

const ACTION_STYLES: Record<string, string> = {
  SELL_NOW: 'bg-forest-50 border-forest-600/45 text-forest-950',
  HOLD: 'bg-gold-50 border-gold-500/50 text-ink-900',
  COMPARE_LOCALLY: 'bg-cream-100 border-cream-300 text-ink-900',
  INSUFFICIENT_DATA: 'bg-red-50 border-red-200 text-red-900',
};

const QUICK_QUANTITIES = [10, 25, 50, 100];

export function SmartSellTab({
  commodities,
  observations = [],
  availableStates = [],
  loadingStateName = null,
  onEnsureState,
  sharedState,
  sharedDistrict,
  sharedTaluka,
  onSharedDistrictChange,
  onSharedTalukaChange,
  onSharedCropChange,
  defaultCommodity,
  user,
  onSignIn,
  language,
  decisions,
  onCreateAlert,
}: SmartSellTabProps) {
  const copy = MARKET_UI_COPY[language];
  const initialFarmState = sharedState || user?.state || 'Maharashtra';
  const [commodity, setCommodity] = useState(defaultCommodity || commodities[0] || 'Onion');
  const [variety, setVariety] = useState('');
  const [grade, setGrade] = useState('');
  const [quantity, setQuantity] = useState('25');
  const [quantityUnit, setQuantityUnit] = useState<QuantityUnit>('quintal');
  const [farmState, setFarmState] = useState<string>(initialFarmState);
  const [farmDistrict, setFarmDistrict] = useState<string>(
    sharedDistrict || user?.district || getDistrictsForState(initialFarmState)[0]?.name || 'Nashik'
  );
  const [farmTaluka, setFarmTaluka] = useState<string>(sharedTaluka || user?.taluka || '');
  const [marketScope, setMarketScope] = useState<'same_state' | 'same_district' | 'custom_state' | 'all_loaded'>('same_state');
  const [marketState, setMarketState] = useState<string>(initialFarmState);
  const [marketDistrict, setMarketDistrict] = useState<string>('all');
  const [marketTaluka, setMarketTaluka] = useState<string>('');
  const [maxDistanceKm, setMaxDistanceKm] = useState<string>('');
  const [stateNotice, setStateNotice] = useState<string>('');
  const [expectedPrice, setExpectedPrice] = useState('');
  const [maxWaitDays, setMaxWaitDays] = useState('7');
  const [showCosts, setShowCosts] = useState(false);

  const effectiveTargetState =
    marketScope === 'same_state'
      ? farmState
      : marketScope === 'custom_state'
        ? marketState
        : marketScope === 'same_district'
          ? farmState
          : 'All Loaded';

  const farmDistrictOptions = useMemo(() => {
    const geo = getDistrictsForState(farmState).map((d) => d.name);
    const live = observations
      .filter((o) => o.state.toLowerCase() === farmState.toLowerCase())
      .map((o) => o.district);
    return Array.from(new Set([...geo, ...live])).sort((a, b) => a.localeCompare(b));
  }, [farmState, observations]);

  const targetDistrictOptions = useMemo(() => {
    const baseState = marketScope === 'custom_state' ? marketState : farmState;
    const pool =
      marketScope === 'all_loaded'
        ? observations
        : observations.filter((o) => o.state.toLowerCase() === baseState.toLowerCase());
    const live = pool.map((o) => o.district);
    const geo = marketScope === 'all_loaded' ? [] : getDistrictsForState(baseState).map((d) => d.name);
    return Array.from(new Set([...live, ...geo])).sort((a, b) => a.localeCompare(b));
  }, [marketScope, marketState, farmState, observations]);

  const farmTalukaOptions = useMemo(() => {
    const official = getTalukasForDistrict(farmState, farmDistrict);
    const geoDistrict = getDistrictsForState(farmState).find(
      (d) => d.name.toLowerCase() === farmDistrict.toLowerCase()
    );
    const live = observations
      .filter(
        (o) =>
          o.state.toLowerCase() === farmState.toLowerCase() &&
          (o.district.toLowerCase() === farmDistrict.toLowerCase() ||
            (geoDistrict?.aliases || []).some((a) => a.toLowerCase() === o.district.toLowerCase()))
      )
      .map((o) => o.market);
    return Array.from(new Set([...official, ...(geoDistrict?.majorMandis ?? []), ...live])).sort((a, b) =>
      a.localeCompare(b)
    );
  }, [farmState, farmDistrict, observations]);

  const talukaSuggestions = useMemo(() => {
    const baseState = marketScope === 'custom_state' ? marketState : farmState;
    const baseDist =
      marketScope === 'same_district'
        ? farmDistrict
        : marketDistrict !== 'all'
          ? marketDistrict
          : '';
    const official = baseDist ? getTalukasForDistrict(baseState, baseDist) : [];
    const geoDistrict = baseDist
      ? getDistrictsForState(baseState).find((d) => d.name.toLowerCase() === baseDist.toLowerCase())
      : undefined;
    const mandisFromGeo = geoDistrict?.majorMandis ?? [];
    const mandisFromLive = observations
      .filter(
        (o) =>
          (marketScope === 'all_loaded' || o.state.toLowerCase() === baseState.toLowerCase()) &&
          (!baseDist ||
            o.district.toLowerCase() === baseDist.toLowerCase() ||
            (geoDistrict?.aliases || []).some((a) => a.toLowerCase() === o.district.toLowerCase()))
      )
      .map((o) => o.market);
    return Array.from(new Set([...official, ...mandisFromGeo, ...mandisFromLive])).sort((a, b) =>
      a.localeCompare(b)
    );
  }, [marketScope, marketState, farmState, farmDistrict, marketDistrict, observations]);

  const commodityCountsForState = useMemo(() => {
    const statePool =
      marketScope === 'all_loaded'
        ? observations
        : observations.filter((o) => o.state.toLowerCase() === effectiveTargetState.toLowerCase());
    const counts = new Map<string, number>();
    for (const o of statePool) {
      counts.set(o.commodity, (counts.get(o.commodity) || 0) + 1);
    }
    return counts;
  }, [marketScope, effectiveTargetState, observations]);

  const commodityListForState = useMemo(() => {
    const stateCrops = Array.from(commodityCountsForState.keys()).sort((a, b) => a.localeCompare(b));
    if (stateCrops.length > 0) return stateCrops;
    return commodities.length > 0 ? commodities : ['Onion', 'Tomato', 'Wheat', 'Soyabean'];
  }, [commodityCountsForState, commodities]);

  const topAvailableCrops = useMemo(() => {
    return Array.from(commodityCountsForState.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 8)
      .map(([name, count]) => ({ name, count }));
  }, [commodityCountsForState]);

  const stateCachedCount = useMemo(() => {
    if (marketScope === 'all_loaded') return observations.length;
    return observations.filter((o) => o.state.toLowerCase() === effectiveTargetState.toLowerCase()).length;
  }, [marketScope, effectiveTargetState, observations]);

  // Strict Trip Mode & Auto-Recommended Vehicle / State Diesel Estimate (editable inside optional panel)
  const [tripType, setTripType] = useState<'one_way' | 'round_trip'>('round_trip');
  const [vehicleId, setVehicleId] = useState<string>('auto');
  const [dieselPrice, setDieselPrice] = useState<string>(String(getEstimatedDieselPriceInr(initialFarmState)));
  const [dieselCustomized, setDieselCustomized] = useState(false);
  const [transportMode, setTransportMode] = useState<'vehicle' | 'custom_per_km'>('vehicle');
  const [transportPerKm, setTransportPerKm] = useState('18');
  const [flatTransport, setFlatTransport] = useState('');

  // Mandi / handling costs
  const [loadingCost, setLoadingCost] = useState('25');
  const [unloadingCost, setUnloadingCost] = useState('25');
  const [commissionPct, setCommissionPct] = useState('2');
  const [otherCosts, setOtherCosts] = useState('0');
  const [storagePerDay, setStoragePerDay] = useState('2');
  const [wastagePct, setWastagePct] = useState('1');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [result, setResult] = useState<SmartSellAnalysisResult | null>(null);
  const [saving, setSaving] = useState(false);
  const [speaking, setSpeaking] = useState(false);

  // Outcome recording state
  const [editingDecisionId, setEditingDecisionId] = useState<string | null>(null);
  const [actualTotal, setActualTotal] = useState('');
  const [actualMarket, setActualMarket] = useState('');
  const [outcomeNotes, setOutcomeNotes] = useState('');

  useEffect(() => {
    if (defaultCommodity) setCommodity(defaultCommodity);
  }, [defaultCommodity]);

  // Carry forward state / district / taluka whenever header or another Market tab changes them
  useEffect(() => {
    if (!sharedState || sharedState === farmState) return;
    const nextDistricts = getDistrictsForState(sharedState);
    const nextDist =
      sharedDistrict && nextDistricts.some((d) => d.name === sharedDistrict)
        ? sharedDistrict
        : nextDistricts[0]?.name || 'Bengaluru Urban';
    setFarmState(sharedState);
    setFarmDistrict(nextDist);
    setFarmTaluka(sharedTaluka || '');
    setMarketState(sharedState);
    setMarketDistrict('all');
    setMarketTaluka('');
    if (!dieselCustomized) setDieselPrice(String(getEstimatedDieselPriceInr(sharedState)));
  }, [sharedState, farmState, sharedDistrict, sharedTaluka, dieselCustomized]);

  useEffect(() => () => stopSpeaking(), []);

  const runAnalysis = useCallback(async (overrides?: {
    qty?: string;
    trip?: 'one_way' | 'round_trip';
    veh?: string;
    diesel?: string;
    farmState?: string;
    farmDistrict?: string;
    marketScope?: 'same_state' | 'same_district' | 'custom_state' | 'all_loaded';
    marketState?: string;
    marketDistrict?: string;
    marketTaluka?: string;
    maxDistanceKm?: string;
    commodity?: string;
  }) => {
    const activeCrop = overrides?.commodity ?? commodity;
    if (!activeCrop.trim()) return;
    const activeQty = overrides?.qty ?? quantity;
    const activeTrip = overrides?.trip ?? tripType;
    const activeVeh = overrides?.veh ?? vehicleId;
    const activeDiesel = overrides?.diesel ?? dieselPrice;
    const activeFarmState = overrides?.farmState ?? farmState;
    const activeFarmDistrict = overrides?.farmDistrict ?? farmDistrict;
    const activeScope = overrides?.marketScope ?? marketScope;
    const activeMarketState = overrides?.marketState ?? (activeScope === 'same_state' ? activeFarmState : marketState);
    const activeMarketDistrict = overrides?.marketDistrict ?? marketDistrict;
    const activeMarketTaluka = overrides?.marketTaluka ?? marketTaluka;
    const activeMaxDist = overrides?.maxDistanceKm ?? maxDistanceKm;
    setLoading(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch('/api/market/v2/smart-sell/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          commodity: activeCrop.trim(),
          variety: variety.trim() || undefined,
          grade: grade.trim() || undefined,
          quantity: Math.max(0.1, Number(activeQty) || 10),
          quantityUnit,
          farmState: activeFarmState,
          farmDistrict: activeFarmDistrict,
          farmTaluka: farmTaluka.trim() || undefined,
          marketScope: activeScope,
          marketState: activeScope === 'all_loaded' ? undefined : activeMarketState,
          marketDistrict: activeScope === 'same_district' ? activeFarmDistrict : activeMarketDistrict !== 'all' ? activeMarketDistrict : undefined,
          marketTaluka: activeMarketTaluka.trim() || undefined,
          maxDistanceKm: activeMaxDist.trim() ? Math.max(5, Number(activeMaxDist)) : null,
          expectedSellingPrice: expectedPrice.trim() ? Number(expectedPrice) : null,
          maxWaitDays: Math.max(0, Number(maxWaitDays) || 7),
          tripType: activeTrip,
          vehicleId: activeVeh,
          dieselPricePerL: Math.max(40, Math.min(200, Number(activeDiesel) || DEFAULT_DIESEL_PRICE_INR)),
          transportMode: flatTransport.trim() ? 'flat' : transportMode,
          transportPerKmTotal: Math.max(0, Number(transportPerKm) || 0),
          flatTransportCost: flatTransport.trim() ? Math.max(0, Number(flatTransport)) : null,
          loadingCostPerUnit: Math.max(0, Number(loadingCost) || 0),
          unloadingCostPerUnit: Math.max(0, Number(unloadingCost) || 0),
          commissionPercent: Math.max(0, Number(commissionPct) || 0),
          otherSellingCosts: Math.max(0, Number(otherCosts) || 0),
          storageCostPerUnitPerDay: Math.max(0, Number(storagePerDay) || 0),
          wastagePercent: Math.max(0, Number(wastagePct) || 0),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setError(data.error || 'Unable to analyze markets.');
        return;
      }
      setResult(data as SmartSellAnalysisResult);
    } catch {
      setError('Network error running Smart Sell analysis.');
    } finally {
      setLoading(false);
    }
  }, [
    commodity,
    variety,
    grade,
    quantity,
    quantityUnit,
    farmState,
    farmDistrict,
    farmTaluka,
    marketScope,
    marketState,
    marketDistrict,
    marketTaluka,
    maxDistanceKm,
    expectedPrice,
    maxWaitDays,
    tripType,
    vehicleId,
    dieselPrice,
    transportMode,
    transportPerKm,
    flatTransport,
    loadingCost,
    unloadingCost,
    commissionPct,
    otherCosts,
    storagePerDay,
    wastagePct,
  ]);

  const handleStateChange = async (nextState: string) => {
    const districts = getDistrictsForState(nextState);
    const nextDist = districts[0]?.name || 'Bengaluru Urban';
    const nextDiesel = dieselCustomized ? dieselPrice : String(getEstimatedDieselPriceInr(nextState));
    setFarmState(nextState);
    setFarmDistrict(nextDist);
    setFarmTaluka('');
    setMarketDistrict('all');
    setMarketTaluka('');
    if (!dieselCustomized) setDieselPrice(nextDiesel);
    if (marketScope === 'same_state' || marketScope === 'same_district') {
      setMarketState(nextState);
    }
    setStateNotice('');

    if (onEnsureState) {
      const check = await onEnsureState(nextState);
      if (check.ok) {
        if (check.count === 0) {
          setStateNotice(
            language === 'kn'
              ? `${nextState} ಗೆ ಪ್ರಸ್ತುತ AGMARKNET ಡೇಟಾ ಲಭ್ಯವಿಲ್ಲ.`
              : language === 'mr'
                ? `${nextState} साठी सध्या AGMARKNET नोंदी उपलब्ध नाहीत.`
                : language === 'hi'
                  ? `${nextState} के लिए अभी AGMARKNET रिकॉर्ड उपलब्ध नहीं हैं।`
                  : `No live AGMARKNET records returned for ${nextState} right now.`
          );
        } else {
          setStateNotice(
            language === 'kn'
              ? `${nextState} ನ ${check.count} ಲೈವ್ AGMARKNET ಮಾರುಕಟ್ಟೆ ದಾಖಲೆಗಳು ಲೋಡ್ ಆಗಿವೆ.`
              : `${check.count} live AGMARKNET market records loaded for ${nextState}.`
          );
        }
      } else if (check.error) {
        setStateNotice(check.error);
      }
    }
    void runAnalysis({
      farmState: nextState,
      farmDistrict: nextDist,
      diesel: nextDiesel,
      marketState: marketScope === 'custom_state' ? marketState : nextState,
      marketDistrict: 'all',
      marketTaluka: '',
    });
  };

  const handleTargetStateChange = async (nextTarget: string) => {
    setMarketState(nextTarget);
    setMarketDistrict('all');
    setMarketTaluka('');
    setStateNotice('');
    if (onEnsureState) {
      const check = await onEnsureState(nextTarget);
      if (check.ok) {
        setStateNotice(
          check.count > 0
            ? `${check.count} live AGMARKNET market records loaded for ${nextTarget}.`
            : `No live AGMARKNET records returned for ${nextTarget} right now.`
        );
      }
    }
    void runAnalysis({ marketState: nextTarget, marketDistrict: 'all', marketTaluka: '' });
  };

  useEffect(() => {
    void runAnalysis();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [commodity, farmDistrict, marketScope, marketDistrict]);

  const chartData = useMemo(() => {
    if (!result) return [];
    return result.rankedMarkets.slice(0, 7).map((m) => ({
      name: m.market.replace(/^APMC\s+/i, '').slice(0, 14),
      oneWayNet: m.oneWayNetRevenue,
      roundTripNet: m.roundTripNetRevenue,
      goCost: m.oneWayTransportCost ?? 0,
      returnCost: m.returnTransportCost ?? 0,
      isBest: m.isBestNetRevenue,
    }));
  }, [result]);

  const handleSaveDecision = async () => {
    if (!result?.recommendedMarket) return;
    if (!user) {
      onSignIn?.();
      return;
    }
    setSaving(true);
    setNotice('');
    const id = `ssd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    try {
      await setDoc(doc(db, 'smartSellDecisions', id), {
        id,
        userId: user.uid,
        commodity: result.recommendedMarket.commodity,
        variety: result.recommendedMarket.variety,
        farmDistrict,
        quantityQuintals: result.quantityQuintals,
        recommendedMarket: result.recommendedMarket.market,
        recommendedDistrict: result.recommendedMarket.district,
        action: result.decision.action,
        estimatedNetRevenueInr: result.recommendedMarket.netRevenue,
        estimatedNetPerQuintalInr: result.recommendedMarket.netPricePerQuintal,
        actualSaleTotalInr: null,
        actualMarketName: '',
        outcomeNotes: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setNotice(language === 'mr' ? 'निर्णय तुमच्या इतिहासात जतन केला.' : language === 'hi' ? 'निर्णय आपके इतिहास में सेव हो गया।' : 'Decision saved to your history.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `smartSellDecisions/${id}`);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveOutcome = async (decisionId: string) => {
    const val = Number(actualTotal);
    if (!val || val <= 0) return;
    try {
      await updateDoc(doc(db, 'smartSellDecisions', decisionId), {
        actualSaleTotalInr: Math.round(val),
        actualMarketName: actualMarket.trim().slice(0, 120),
        outcomeNotes: outcomeNotes.trim().slice(0, 300),
        updatedAt: serverTimestamp(),
      });
      setEditingDecisionId(null);
      setActualTotal('');
      setActualMarket('');
      setOutcomeNotes('');
      setNotice(language === 'mr' ? 'प्रत्यक्ष विक्रीची नोंद झाली.' : language === 'hi' ? 'असली बिक्री दर्ज हो गई।' : 'Actual sale outcome recorded.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `smartSellDecisions/${decisionId}`);
    }
  };

  const handleDeleteDecision = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'smartSellDecisions', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `smartSellDecisions/${id}`);
    }
  };

  const localized = result ? localizeDecision(result.decision, language) : null;
  const best = result?.recommendedMarket ?? null;
  const activeVeh = best?.selectedVehicle ?? null;
  const keepPct = best && best.grossRevenue > 0 ? Math.max(5, Math.min(100, Math.round((best.netRevenue / best.grossRevenue) * 100))) : 80;

  const oneWayLabel = language === 'mr' ? 'जाणे फक्त' : language === 'hi' ? 'सिर्फ जाना' : 'Go Only (1-Way)';
  const returnLabel = language === 'mr' ? 'येणे (रिकामी गाडी)' : language === 'hi' ? 'वापसी (खाली)' : 'Return (Empty)';
  const roundTripLabel = language === 'mr' ? 'जाणे + येणे' : language === 'hi' ? 'आना + जाना' : 'Go + Return (Round-Trip)';

  const handleSpeakBest = () => {
    if (!best || !localized) return;
    if (speaking) {
      stopSpeaking();
      setSpeaking(false);
      return;
    }
    const cropLabel = localizeCropName(best.commodity, language);
    const vehLabel = activeVeh ? localizeVehicleLabel(activeVeh.vehicle, language, true) : '';
    const goL = activeVeh?.goFuelLitres ?? 0;
    const retL = activeVeh?.returnFuelLitres ?? 0;
    const totalL = Number((goL + retL).toFixed(1));
    const text =
      language === 'mr'
        ? `${cropLabel} साठी सर्वोत्तम बाजार ${best.market}, जिल्हा ${best.district}. ${vehLabel ? `सर्वोत्तम वाहन ${vehLabel}. डिझेल लागणार: जाताना ${goL} लिटर, येताना ${retL} लिटर, एकूण ${totalL} लिटर. ` : ''}फक्त जाण्याचा खर्च ${best.oneWayTransportCost ?? 0} रुपये आणि हातात येणारे पैसे ${best.oneWayNetRevenue} रुपये. जाऊन येण्याचा एकूण खर्च ${best.roundTripTransportCost ?? 0} रुपये आणि हातात येणारे पैसे ${best.roundTripNetRevenue} रुपये.`
        : language === 'hi'
          ? `${cropLabel} के लिए सबसे अच्छी मंडी ${best.market}, जिला ${best.district} है। ${vehLabel ? `सबसे अच्छा वाहन ${vehLabel}। डीज़ल लगेगा: जाने में ${goL} लीटर, वापसी में ${retL} लीटर, कुल ${totalL} लीटर। ` : ''}सिर्फ जाने का खर्च ${best.oneWayTransportCost ?? 0} रुपये और हाथ में ${best.oneWayNetRevenue} रुपये। आने-जाने का खर्च ${best.roundTripTransportCost ?? 0} रुपये और हाथ में ${best.roundTripNetRevenue} रुपये।`
          : language === 'kn'
            ? `${cropLabel} ಗೆ ಉತ್ತಮ ಮಾರುಕಟ್ಟೆ ${best.market}, ಜಿಲ್ಲೆ ${best.district}. ${vehLabel ? `ಉತ್ತಮ ವಾಹನ ${vehLabel}. ಡೀಸೆಲ್ ಅಗತ್ಯ: ಹೋಗಲು ${goL} ಲೀಟರ್, ಹಿಂತಿರುಗಲು ${retL} ಲೀಟರ್, ಒಟ್ಟು ${totalL} ಲೀಟರ್. ` : ''}ಒಟ್ಟು ಹೋಗಿ-ಬರುವ ನಿವ್ವಳ ಆದಾಯ ${best.roundTripNetRevenue} ರೂಪಾಯಿ.`
            : `Best market for ${cropLabel} is ${best.market} in ${best.district}. ${vehLabel ? `Recommended vehicle is ${vehLabel}. Diesel needed: ${goL} litres going and ${retL} litres return, ${totalL} litres total. ` : ''}Going only net proceeds are ${best.oneWayNetRevenue} rupees. Round-trip net proceeds are ${best.roundTripNetRevenue} rupees.`;
    setSpeaking(true);
    speakFarmerText(text, language);
    setTimeout(() => setSpeaking(false), 12000);
  };

  return (
    <div className="space-y-6">
      {/* Simple 3-Step Visual Guide */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        {copy.stepGuide.map((step, i) => (
          <div key={step} className="bg-white border border-cream-200 rounded-xl px-4 py-3 flex items-center gap-3">
            <span className="w-7 h-7 rounded-full bg-forest-800 text-cream-50 font-mono font-semibold flex items-center justify-center shrink-0">
              {i + 1}
            </span>
            <span className="font-medium text-forest-950">{step.replace(/^[0-9१-९]+\.\s*/, '')}</span>
          </div>
        ))}
      </div>

      {/* Friendly Input Form with Trip Mode + Vehicle Selector */}
      <div className="bg-white border border-cream-200 rounded-xl p-5 sm:p-6 space-y-5">
        <div>
          <h2 className="text-lg font-semibold text-forest-950 flex items-center gap-2">
            <Calculator className="w-5 h-5 text-forest-700" />
            {language === 'mr' ? 'तुमचा माल कुठे विकावा?' : language === 'hi' ? 'अपनी फसल कहाँ बेचें?' : 'Where Should I Sell?'}
          </h2>
          <p className="text-xs text-ink-500 mt-0.5">
            {language === 'mr'
              ? 'जाणे फक्त व जाणे+येणे दोन्हीचे अचूक अंतर, सर्वोत्तम गाडी आणि खर्च वजा जाता हातात येणारे पैसे वेगवेगळे पहा.'
              : language === 'hi'
                ? 'सिर्फ जाना और आना-जाना दोनों का सटीक खर्च, सबसे अच्छी गाड़ी और शुद्ध कमाई अलग-अलग देखें।'
                : 'Exact separate Going vs Return road distance, fuel, toll, best vehicle match, and net money you keep.'}
          </p>
        </div>

        {/* Row 1: Hierarchical Farm Location (State → District → Taluka / Area) */}
        <div className="bg-cream-50/70 border border-cream-200 rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-forest-950">
              {language === 'mr'
                ? '१. तुमचे ठिकाण (राज्य → जिल्हा → तालुका / परिसर)'
                : language === 'hi'
                  ? '१. आपका स्थान (राज्य → जिला → तहसील / क्षेत्र)'
                  : language === 'kn'
                    ? '೧. ನಿಮ್ಮ ಸ್ಥಳ (ರಾಜ್ಯ → ಜಿಲ್ಲೆ → ತಾಲ್ಲೂಕು / ಪ್ರದೇಶ)'
                    : '1. Your Farm Location (State → District → Taluka / Area)'}
            </span>
            {loadingStateName ? (
              <span className="text-xs font-medium text-gold-700">
                Fetching live AGMARKNET rates for {loadingStateName}…
              </span>
            ) : (
              <span className="text-[11px] font-mono text-forest-800">
                {marketScope === 'all_loaded'
                  ? `${availableStates.length} state(s) cached · ${stateCachedCount} rows`
                  : `${effectiveTargetState}: ${stateCachedCount} live records`}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
            <label className="space-y-1">
              <span className="text-xs text-ink-700 font-semibold">
                {language === 'mr' ? 'राज्य / केंद्रशासित प्रदेश' : language === 'hi' ? 'राज्य / केंद्र शासित प्रदेश' : language === 'kn' ? 'ರಾಜ್ಯ / ಕೇಂದ್ರಾಡಳಿತ ಪ್ರದೇಶ' : 'State / UT'}
              </span>
              <select
                aria-label="Farm State"
                value={farmState}
                onChange={(e) => void handleStateChange(e.target.value)}
                className="w-full min-h-[46px] px-3 bg-white border border-cream-300 rounded-xl text-sm font-medium"
              >
                {ALL_STATE_NAMES.map((st) => (
                  <option key={st} value={st}>
                    {st}{availableStates.includes(st) ? ' ●' : ''}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-xs text-ink-700 font-semibold">
                {language === 'mr' ? 'तुमचा जिल्हा' : language === 'hi' ? 'आपका जिला' : language === 'kn' ? 'ನಿಮ್ಮ ಜಿಲ್ಲೆ' : 'District'}
              </span>
              <select
                aria-label="Farm District"
                value={farmDistrict}
                onChange={(e) => {
                  const nextDist = e.target.value;
                  setFarmDistrict(nextDist);
                  setFarmTaluka('');
                  onSharedDistrictChange?.(nextDist);
                  onSharedTalukaChange?.('');
                  if (marketScope === 'same_district') {
                    setMarketDistrict(nextDist);
                    setMarketTaluka('');
                  }
                }}
                className="w-full min-h-[46px] px-3 bg-white border border-cream-300 rounded-xl text-sm font-medium"
              >
                {farmDistrictOptions.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-xs text-ink-700 font-semibold">
                {language === 'mr' ? 'तालुका / मंडी परिसर (ऐच्छिक)' : language === 'hi' ? 'तहसील / मंडी क्षेत्र (वैकल्पिक)' : language === 'kn' ? 'ತಾಲ್ಲೂಕು / ಮಾರುಕಟ್ಟೆ ಪ್ರದೇಶ (ಐಚ್ಛಿಕ)' : 'Taluka / Town / Area (Optional)'}
              </span>
              <select
                aria-label="Farm Taluka"
                value={farmTaluka}
                onChange={(e) => {
                  setFarmTaluka(e.target.value);
                  onSharedTalukaChange?.(e.target.value);
                }}
                className="w-full min-h-[46px] px-3 bg-white border border-cream-300 rounded-xl text-sm font-medium"
              >
                <option value="">
                  {language === 'mr' ? 'सर्व तालुके' : language === 'hi' ? 'सभी तहसील' : language === 'kn' ? 'ಎಲ್ಲಾ ತಾಲ್ಲೂಕುಗಳು' : `All Talukas (${farmTalukaOptions.length})`}
                </option>
                {farmTalukaOptions.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </label>
          </div>

          {stateNotice && (
            <div className="text-xs text-forest-900 bg-white border border-cream-200 rounded-lg px-3 py-1.5">
              {stateNotice}
            </div>
          )}
        </div>

        {/* Row 2: Where to List Markets (Scope → Target State → Target District → Taluka/Market Filter → Max km) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
          <label className="space-y-1">
            <span className="text-ink-700 font-semibold">
              {language === 'mr' ? 'कोणते बाजार दाखवायचे?' : language === 'hi' ? 'कौन सी मंडियाँ दिखाएँ?' : language === 'kn' ? 'ಯಾವ ಮಾರುಕಟ್ಟೆಗಳನ್ನು ತೋರಿಸಬೇಕು?' : 'Show Markets From'}
            </span>
            <select
              aria-label="Market Scope"
              value={marketScope}
              onChange={(e) => {
                const next = e.target.value as 'same_state' | 'same_district' | 'custom_state' | 'all_loaded';
                setMarketScope(next);
                setMarketDistrict('all');
                if (next === 'same_state') setMarketState(farmState);
                if (next === 'same_district') setMarketDistrict(farmDistrict);
              }}
              className="w-full min-h-[42px] px-3 bg-white border border-cream-300 rounded-xl text-sm font-medium"
            >
              <option value="same_state">{language === 'mr' ? `फक्त ${farmState}` : language === 'kn' ? `${farmState} ಮಾತ್ರ` : `Same State (${farmState})`}</option>
              <option value="same_district">{language === 'mr' ? `फक्त ${farmDistrict} जिल्हा` : language === 'kn' ? `${farmDistrict} ಜಿಲ್ಲೆ ಮಾತ್ರ` : `Same District (${farmDistrict})`}</option>
              <option value="custom_state">{language === 'mr' ? 'दुसरे राज्य निवडा' : language === 'hi' ? 'अन्य राज्य चुनें' : language === 'kn' ? 'ಇತರೆ ರಾಜ್ಯ ಆಯ್ಕೆಮಾಡಿ' : 'Specific Target State'}</option>
              <option value="all_loaded">{language === 'mr' ? `सर्व लोड राज्ये (${availableStates.length})` : language === 'kn' ? `ಎಲ್ಲಾ ಲೋಡ್ ಆದ ರಾಜ್ಯಗಳು (${availableStates.length})` : `All Loaded States (${availableStates.length})`}</option>
            </select>
          </label>

          {marketScope === 'custom_state' && (
            <label className="space-y-1">
              <span className="text-ink-700 font-semibold">
                {language === 'kn' ? 'ಗುರಿ ರಾಜ್ಯ' : language === 'mr' ? 'बाजार राज्य' : 'Target State'}
              </span>
              <select
                value={marketState}
                onChange={(e) => void handleTargetStateChange(e.target.value)}
                className="w-full min-h-[42px] px-3 bg-white border border-cream-300 rounded-xl text-sm font-medium"
              >
                {ALL_STATE_NAMES.map((st) => (
                  <option key={st} value={st}>
                    {st}{availableStates.includes(st) ? ' ●' : ''}
                  </option>
                ))}
              </select>
            </label>
          )}

          <label className="space-y-1">
            <span className="text-ink-700 font-semibold">
              {language === 'mr' ? 'बाजार जिल्हा फिल्टर' : language === 'hi' ? 'मंडी जिला फ़िल्टर' : language === 'kn' ? 'ಮಾರುಕಟ್ಟೆ ಜಿಲ್ಲೆ' : 'Market District'}
            </span>
            <select
              aria-label="Target Market District"
              value={marketScope === 'same_district' ? farmDistrict : marketDistrict}
              disabled={marketScope === 'same_district'}
              onChange={(e) => {
                setMarketDistrict(e.target.value);
                setMarketTaluka('');
              }}
              className="w-full min-h-[42px] px-3 bg-white border border-cream-300 rounded-xl text-sm disabled:opacity-60"
            >
              <option value="all">{language === 'mr' ? 'सर्व जिल्हे' : language === 'hi' ? 'सभी जिले' : language === 'kn' ? 'ಎಲ್ಲಾ ಜಿಲ್ಲೆಗಳು' : 'All Districts'}</option>
              {targetDistrictOptions.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-ink-700 font-semibold">
              {language === 'mr' ? 'तालुका / मंडी शोधा' : language === 'hi' ? 'तहसील / मंडी खोजें' : language === 'kn' ? 'ತಾಲ್ಲೂಕು / ಮಾರುಕಟ್ಟೆ' : 'Filter Taluka / APMC'}
            </span>
            <select
              aria-label="Filter Taluka or APMC"
              value={marketTaluka}
              onChange={(e) => {
                setMarketTaluka(e.target.value);
                void runAnalysis({ marketTaluka: e.target.value });
              }}
              className="w-full min-h-[42px] px-3 bg-white border border-cream-300 rounded-xl text-sm"
            >
              <option value="">
                {language === 'mr' ? 'सर्व बाजार' : language === 'kn' ? 'ಎಲ್ಲಾ ಮಾರುಕಟ್ಟೆಗಳು' : `All Talukas / APMCs (${talukaSuggestions.length})`}
              </option>
              {talukaSuggestions.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-ink-700 font-semibold">
              {language === 'mr' ? 'जास्तीत जास्त अंतर' : language === 'hi' ? 'अधिकतम दूरी' : language === 'kn' ? 'ಗರಿಷ್ಠ ದೂರ (km)' : 'Max Distance'}
            </span>
            <select
              aria-label="Max Distance"
              value={maxDistanceKm}
              onChange={(e) => {
                setMaxDistanceKm(e.target.value);
                void runAnalysis({ maxDistanceKm: e.target.value });
              }}
              className="w-full min-h-[42px] px-3 bg-white border border-cream-300 rounded-xl text-sm"
            >
              <option value="">{language === 'mr' ? 'कोणतेही अंतर' : language === 'kn' ? 'ಯಾವುದೇ ದೂರ' : 'Any Distance'}</option>
              <option value="50">≤ 50 km</option>
              <option value="100">≤ 100 km</option>
              <option value="200">≤ 200 km</option>
              <option value="500">≤ 500 km</option>
              <option value="1000">≤ 1000 km</option>
            </select>
          </label>
        </div>

        {/* Row 3: Crop + Quantity + CTA */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
          <label className="space-y-1.5">
            <span className="text-xs text-ink-700 font-semibold">
              {language === 'mr' ? 'पीक निवडा' : language === 'hi' ? 'फसल चुनें' : language === 'kn' ? 'ಬೆಳೆ ಆಯ್ಕೆಮಾಡಿ' : 'Your Crop'}
            </span>
            <select
              value={commodity}
              onChange={(e) => {
                setCommodity(e.target.value);
                onSharedCropChange?.(e.target.value);
              }}
              className="w-full min-h-[48px] px-3 bg-white border border-cream-300 rounded-xl text-sm font-medium"
            >
              {commodityListForState.map((c) => {
                const cnt = commodityCountsForState.get(c);
                return (
                  <option key={c} value={c}>
                    {localizeCropName(c, language)} {language !== 'en' ? `(${c})` : ''}
                    {cnt ? ` · ${cnt} ${cnt === 1 ? 'mkt' : 'mkts'}` : ''}
                  </option>
                );
              })}
              {!commodityListForState.includes(commodity) && (
                <option value={commodity}>
                  {localizeCropName(commodity, language)} ({commodity}) · 0 today
                </option>
              )}
            </select>
          </label>

          <label className="space-y-1.5">
            <span className="text-xs text-ink-700 font-semibold">
              {language === 'mr' ? 'किती माल आहे?' : language === 'hi' ? 'कितनी उपज है?' : language === 'kn' ? 'ಎಷ್ಟು ಬೆಳೆ ಇದೆ?' : 'How Much Crop?'}
            </span>
            <div className="flex gap-2">
              <input
                type="number"
                min="0.1"
                step="any"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full min-h-[48px] px-3 border border-cream-300 rounded-xl font-mono tabular-nums text-base font-semibold"
              />
              <select
                value={quantityUnit}
                onChange={(e) => setQuantityUnit(e.target.value as QuantityUnit)}
                className="min-h-[48px] px-2.5 bg-white border border-cream-300 rounded-xl text-sm font-medium"
              >
                <option value="quintal">{language === 'mr' ? 'क्विंटल' : language === 'hi' ? 'क्विंटल' : language === 'kn' ? 'ಕ್ವಿಂಟಾಲ್' : 'qtl'}</option>
                <option value="kg">{language === 'mr' ? 'किलो' : language === 'hi' ? 'किलो' : language === 'kn' ? 'ಕೆಜಿ' : 'kg'}</option>
                <option value="tonne">{language === 'mr' ? 'टन' : language === 'hi' ? 'टन' : language === 'kn' ? 'ಟನ್' : 't'}</option>
              </select>
            </div>
          </label>

          <div className="flex items-end">
            <button
              type="button"
              disabled={loading || Boolean(loadingStateName)}
              onClick={() => void runAnalysis()}
              className="w-full min-h-[48px] px-5 bg-forest-800 text-cream-50 font-semibold rounded-xl hover:bg-forest-900 disabled:opacity-50 cursor-pointer text-sm"
            >
              {loading || loadingStateName
                ? language === 'mr' ? 'हिशोब सुरू…' : language === 'hi' ? 'गणना जारी…' : language === 'kn' ? 'ಲೆಕ್ಕಾಚಾರ ನಡೆಯುತ್ತಿದೆ…' : 'Calculating…'
                : language === 'mr' ? 'सर्वोत्तम बाजार पहा' : language === 'hi' ? 'सबसे अच्छी मंडी देखें' : language === 'kn' ? 'ಉತ್ತಮ ಮಾರುಕಟ್ಟೆ ನೋಡಿ' : 'Find Best Mandi'}
            </button>
          </div>
        </div>

        {/* Simple Trip Mode + Quick Weights + Optional Override Toggle (No upfront vehicle/diesel guesswork!) */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-cream-200">
          <div className="flex flex-wrap items-center gap-3">
            <div className="grid grid-cols-2 gap-1 p-1 bg-cream-100 rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setTripType('one_way');
                  void runAnalysis({ trip: 'one_way' });
                }}
                className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                  tripType === 'one_way' ? 'bg-forest-900 text-cream-50 shadow-sm' : 'text-ink-700 hover:bg-white'
                }`}
              >
                {oneWayLabel}
              </button>
              <button
                type="button"
                onClick={() => {
                  setTripType('round_trip');
                  void runAnalysis({ trip: 'round_trip' });
                }}
                className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                  tripType === 'round_trip' ? 'bg-forest-900 text-cream-50 shadow-sm' : 'text-ink-700 hover:bg-white'
                }`}
              >
                {roundTripLabel}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-ink-500 font-medium">{copy.quickQtyLabel}</span>
              {QUICK_QUANTITIES.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => {
                    const val = String(q);
                    setQuantity(val);
                    setQuantityUnit('quintal');
                    void runAnalysis({ qty: val });
                  }}
                  className={`min-h-[34px] px-3 rounded-lg border font-mono font-medium cursor-pointer transition-colors ${
                    quantity === String(q) && quantityUnit === 'quintal'
                      ? 'bg-forest-800 text-cream-50 border-forest-800'
                      : 'bg-cream-50 text-ink-800 border-cream-300 hover:bg-cream-100'
                  }`}
                >
                  {q} qtl
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="inline-flex items-center gap-1.5 text-ink-600 bg-cream-50 border border-cream-200 rounded-lg px-2.5 py-1.5">
              <Truck className="w-3.5 h-3.5 text-forest-700" />
              {vehicleId === 'auto'
                ? language === 'mr'
                  ? `ऑटो वाहन · डिझेल ~₹${dieselPrice}/लि`
                  : language === 'hi'
                    ? `ऑटो वाहन · डीज़ल ~₹${dieselPrice}/ली`
                    : language === 'kn'
                      ? `ಆಟೋ ವಾಹನ · ಡೀಸೆಲ್ ~₹${dieselPrice}/ಲೀ`
                      : `Auto best vehicle · ~₹${dieselPrice}/L diesel (est.)`
                : `Custom vehicle · ₹${dieselPrice}/L`}
            </span>
            <button
              type="button"
              onClick={() => setShowCosts((v) => !v)}
              className="font-semibold text-forest-800 hover:underline cursor-pointer"
            >
              {showCosts
                ? copy.hideCosts
                : language === 'mr'
                  ? 'वाहन, डिझेल व मंडी खर्च बदला (ऐच्छिक)'
                  : language === 'hi'
                    ? 'वाहन, डीज़ल व मंडी खर्च बदलें (वैकल्पिक)'
                    : language === 'kn'
                      ? 'ವಾಹನ, ಡೀಸೆಲ್ ಮತ್ತು ಮಂಡಿ ವೆಚ್ಚ ಬದಲಾಯಿಸಿ (ಐಚ್ಛಿಕ)'
                      : 'Change vehicle, diesel & mandi costs (optional)'}
            </button>
          </div>
        </div>

        {showCosts && (
          <div className="space-y-4 pt-4 border-t border-cream-200 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="sm:col-span-2 space-y-1">
                <span className="text-ink-700 font-semibold flex items-center gap-1.5">
                  <Truck className="w-3.5 h-3.5 text-forest-700" />
                  {language === 'mr' ? 'वाहन निवडा (डिफॉल्ट: ऑटो सर्वोत्तम)' : language === 'hi' ? 'वाहन चुनें (डिफ़ॉल्ट: ऑटो सबसे अच्छा)' : language === 'kn' ? 'ವಾಹನ ಆಯ್ಕೆಮಾಡಿ (ಡೀಫಾಲ್ಟ್: ಆಟೋ ಉತ್ತಮ)' : 'Override Transport Vehicle (default: Auto Best)'}
                </span>
                <select
                  value={vehicleId}
                  onChange={(e) => {
                    const nextVeh = e.target.value;
                    setVehicleId(nextVeh);
                    setTransportMode('vehicle');
                    setFlatTransport('');
                    void runAnalysis({ veh: nextVeh });
                  }}
                  className="w-full min-h-[42px] px-3 bg-white border border-cream-300 rounded-xl text-sm font-medium"
                >
                  <option value="auto">
                    {language === 'mr'
                      ? 'ऑटो — सर्वात स्वस्त व योग्य वाहन निवडा'
                      : language === 'hi'
                        ? 'ऑटो — सबसे सस्ता व सही वाहन चुनें'
                        : language === 'kn'
                          ? 'ಆಟೋ — ಅಗ್ಗದ ಮತ್ತು ಉತ್ತಮ ವಾಹನ ಆಯ್ಕೆಮಾಡಿ'
                          : 'Auto — Recommend Best & Cheapest Vehicle for Load'}
                  </option>
                  {AGRI_VEHICLES.map((v) => (
                    <option key={v.id} value={v.id}>
                      {localizeVehicleLabel(v, language)} · {v.maxPayloadQuintals} qtl
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-ink-700 font-semibold flex items-center justify-between gap-1">
                  <span className="inline-flex items-center gap-1">
                    <Fuel className="w-3.5 h-3.5 text-forest-700" />
                    {language === 'mr' ? 'डिझेल ₹/लि' : language === 'hi' ? 'डीज़ल ₹/ली' : language === 'kn' ? 'ಡೀಸೆಲ್ ₹/ಲೀ' : 'Diesel ₹/L'}
                  </span>
                  {dieselCustomized && (
                    <button
                      type="button"
                      onClick={() => {
                        const est = String(getEstimatedDieselPriceInr(farmState));
                        setDieselCustomized(false);
                        setDieselPrice(est);
                        void runAnalysis({ diesel: est });
                      }}
                      className="text-[11px] font-medium text-forest-800 hover:underline cursor-pointer"
                    >
                      Reset ({farmState})
                    </button>
                  )}
                </span>
                <input
                  type="number"
                  min="40"
                  max="200"
                  step="0.5"
                  value={dieselPrice}
                  onChange={(e) => {
                    setDieselCustomized(true);
                    setDieselPrice(e.target.value);
                  }}
                  className="w-full min-h-[42px] px-3 border border-cream-300 rounded-xl font-mono tabular-nums text-sm font-semibold"
                />
                <span className="text-[10px] text-ink-500 block">
                  Approx. state ref. ₹{getEstimatedDieselPriceInr(farmState)}/L — change if your pump rate differs.
                </span>
              </label>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
              <label className="space-y-1">
                <span className="text-ink-500">{language === 'mr' ? 'अपेक्षित ₹/क्विं' : 'Target ₹/qtl'}</span>
                <input type="number" min="0" value={expectedPrice} onChange={(e) => setExpectedPrice(e.target.value)} placeholder="Optional" className="w-full min-h-[38px] px-2 border border-cream-300 rounded-lg font-mono" />
              </label>
              <label className="space-y-1">
                <span className="text-ink-500">{language === 'mr' ? 'जात' : 'Variety'}</span>
                <input value={variety} onChange={(e) => setVariety(e.target.value)} placeholder="Any" className="w-full min-h-[38px] px-2 border border-cream-300 rounded-lg" />
              </label>
              <label className="space-y-1">
                <span className="text-ink-500">{language === 'mr' ? 'प्रत' : 'Grade'}</span>
                <input value={grade} onChange={(e) => setGrade(e.target.value)} placeholder="Any" className="w-full min-h-[38px] px-2 border border-cream-300 rounded-lg" />
              </label>
              <label className="space-y-1">
                <span className="text-ink-500">{language === 'mr' ? 'हमाली (लोड/अनलोड)' : 'Load / Unload ₹/qtl'}</span>
                <div className="flex gap-1">
                  <input type="number" min="0" value={loadingCost} onChange={(e) => setLoadingCost(e.target.value)} className="w-1/2 min-h-[38px] px-1.5 border border-cream-300 rounded-lg font-mono" />
                  <input type="number" min="0" value={unloadingCost} onChange={(e) => setUnloadingCost(e.target.value)} className="w-1/2 min-h-[38px] px-1.5 border border-cream-300 rounded-lg font-mono" />
                </div>
              </label>
              <label className="space-y-1">
                <span className="text-ink-500">{language === 'mr' ? 'आडत % / घट %' : 'Fee % / Waste %'}</span>
                <div className="flex gap-1">
                  <input type="number" min="0" step="0.5" value={commissionPct} onChange={(e) => setCommissionPct(e.target.value)} className="w-1/2 min-h-[38px] px-1.5 border border-cream-300 rounded-lg font-mono" />
                  <input type="number" min="0" step="0.5" value={wastagePct} onChange={(e) => setWastagePct(e.target.value)} className="w-1/2 min-h-[38px] px-1.5 border border-cream-300 rounded-lg font-mono" />
                </div>
              </label>
              <label className="space-y-1">
                <span className="text-ink-500">Custom ₹/km</span>
                <input
                  type="number"
                  min="0"
                  value={transportPerKm}
                  onChange={(e) => {
                    setTransportPerKm(e.target.value);
                    setTransportMode('custom_per_km');
                  }}
                  className="w-full min-h-[38px] px-2 border border-cream-300 rounded-lg font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="text-ink-500">Flat Fare Override</span>
                <input
                  type="number"
                  min="0"
                  value={flatTransport}
                  onChange={(e) => setFlatTransport(e.target.value)}
                  placeholder="Auto"
                  className="w-full min-h-[38px] px-2 border border-cream-300 rounded-lg font-mono"
                />
              </label>
              <input type="hidden" value={otherCosts} onChange={(e) => setOtherCosts(e.target.value)} />
              <input type="hidden" value={storagePerDay} onChange={(e) => setStoragePerDay(e.target.value)} />
              <input type="hidden" value={maxWaitDays} onChange={(e) => setMaxWaitDays(e.target.value)} />
            </div>
          </div>
        )}
      </div>

      {error && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-3">{error}</div>}
      {notice && <div className="text-sm text-forest-900 bg-forest-50 border border-forest-200 rounded-lg px-4 py-3">{notice}</div>}

      {result && localized && (
        <>
          {/* Winner Hero Card showing BOTH One-Way AND Round-Trip Net Separately + Best Vehicle */}
          {best && (
            <div className="bg-forest-900 text-cream-50 rounded-2xl p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="inline-flex flex-wrap items-center gap-2 text-xs font-semibold text-gold-300">
                    <span className="inline-flex items-center gap-1">
                      <Award className="w-4 h-4" />
                      #1 {copy.bestNetBadge} · {result.quantityQuintals} qtl {localizeCropName(best.commodity, language)}
                    </span>
                    {activeVeh && (
                      <span className="inline-flex items-center gap-1 bg-white/15 text-cream-50 px-2 py-0.5 rounded-lg">
                        <Truck className="w-3.5 h-3.5 text-gold-300" />
                        {activeVeh.tripsRequired}× {localizeVehicleLabel(activeVeh.vehicle, language, true)} ({activeVeh.loadFactorPct}%)
                      </span>
                    )}
                  </div>
                  <h3 className="text-2xl sm:text-3xl font-semibold tracking-tight">{best.market}</h3>
                  <div className="text-sm text-cream-200">
                    {best.state ? `${best.state} · ` : ''}{best.district} · {best.variety} · {best.observationDate}
                    {best.distanceKm !== null && (
                      <span>
                        {' '}· {oneWayLabel}: {best.distanceKm} km | {returnLabel}: {best.returnDistanceKm} km
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {canSpeak() && (
                    <button
                      type="button"
                      onClick={handleSpeakBest}
                      className="inline-flex items-center gap-2 min-h-[44px] px-4 bg-gold-500 text-forest-950 text-sm font-semibold rounded-xl hover:bg-gold-300 cursor-pointer"
                    >
                      {speaking ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                      {speaking ? copy.stopBtn : copy.listenBtn}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleSaveDecision}
                    className="inline-flex items-center gap-1.5 min-h-[44px] px-4 bg-white/10 border border-white/25 text-cream-50 text-xs font-medium rounded-xl hover:bg-white/20 cursor-pointer"
                  >
                    <BookmarkCheck className="w-4 h-4" />
                    {saving ? 'Saving…' : language === 'mr' ? 'निर्णय जतन करा' : language === 'hi' ? 'निर्णय सेव करें' : 'Save Decision'}
                  </button>
                </div>
              </div>

              {/* RECOMMENDED VEHICLE & DIESEL NEEDED (Auto-Computed — No Guesswork!) */}
              {activeVeh && transportMode === 'vehicle' && !flatTransport.trim() && (
                <div className="bg-white/10 border border-white/20 rounded-xl p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="text-[11px] font-semibold uppercase tracking-wide text-gold-300 flex items-center gap-1.5">
                        <Truck className="w-3.5 h-3.5" />
                        {vehicleId === 'auto'
                          ? language === 'mr'
                            ? 'तुमच्या मालासाठी सर्वोत्तम वाहन (ऑटो शिफारस)'
                            : language === 'hi'
                              ? 'आपकी फसल के लिए सबसे अच्छा वाहन (ऑटो सुझाव)'
                              : language === 'kn'
                                ? 'ನಿಮ್ಮ ಬೆಳೆಗೆ ಉತ್ತಮ ವಾಹನ (ಆಟೋ ಶಿಫಾರಸು)'
                                : 'Recommended Best Vehicle (Auto-Matched)'
                          : language === 'mr'
                            ? 'निवडलेले वाहन'
                            : 'Selected Vehicle'}
                      </div>
                      <div className="text-base sm:text-lg font-semibold text-cream-50">
                        {activeVeh.tripsRequired}× {localizeVehicleLabel(activeVeh.vehicle, language)}
                      </div>
                      <div className="text-xs text-cream-200">
                        {language === 'mr'
                          ? `क्षमता ${activeVeh.vehicle.maxPayloadQuintals} क्विं · लोड ${activeVeh.loadFactorPct}% · एव्हरेज ${activeVeh.vehicle.loadedMileageKmPerL} / ${activeVeh.vehicle.emptyMileageKmPerL} km/L`
                          : language === 'hi'
                            ? `क्षमता ${activeVeh.vehicle.maxPayloadQuintals} क्विं · लोड ${activeVeh.loadFactorPct}% · माइलेज ${activeVeh.vehicle.loadedMileageKmPerL} / ${activeVeh.vehicle.emptyMileageKmPerL} km/L`
                            : `Max ${activeVeh.vehicle.maxPayloadQuintals} qtl · ${activeVeh.loadFactorPct}% load · ${activeVeh.vehicle.loadedMileageKmPerL} loaded / ${activeVeh.vehicle.emptyMileageKmPerL} empty km/L`}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        document.getElementById('smart-sell-vehicle-table')?.scrollIntoView({ behavior: 'smooth' });
                      }}
                      className="min-h-[34px] px-3 rounded-lg bg-white/15 border border-white/25 text-xs font-semibold text-cream-50 hover:bg-white/25 cursor-pointer"
                    >
                      {language === 'mr' ? 'इतर गाड्यांची तुलना पहा' : language === 'hi' ? 'अन्य गाड़ियों की तुलना करें' : language === 'kn' ? 'ಇತರೆ ವಾಹನಗಳ ಹೋಲಿಕೆ' : 'Compare / Change Vehicle'}
                    </button>
                  </div>

                  {/* Exact Diesel Needed (Liters & Approx Cost) */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div className={`rounded-lg p-3 border ${tripType === 'one_way' ? 'bg-forest-800/80 border-gold-300/70' : 'bg-white/5 border-white/15'}`}>
                      <div className="text-[11px] text-cream-200 flex items-center gap-1">
                        <Fuel className="w-3.5 h-3.5 text-gold-300" />
                        {language === 'mr' ? 'जाण्यासाठी डिझेल (भरलेली गाडी)' : language === 'hi' ? 'जाने में डीज़ल (भरी गाड़ी)' : language === 'kn' ? 'ಹೋಗಲು ಡೀಸೆಲ್ (ಲೋಡ್)' : 'Diesel Going (Loaded)'}
                      </div>
                      <div className="text-xl font-mono font-bold text-cream-50 tabular-nums mt-0.5">
                        {activeVeh.goFuelLitres.toFixed(1)} L
                      </div>
                      <div className="text-[11px] font-mono text-gold-300 tabular-nums">
                        ~{formatInr(activeVeh.goFuelCost)} · {best.distanceKm ?? '—'} km
                      </div>
                    </div>

                    <div className="rounded-lg p-3 border bg-white/5 border-white/15">
                      <div className="text-[11px] text-cream-200 flex items-center gap-1">
                        <Fuel className="w-3.5 h-3.5 text-cream-200" />
                        {language === 'mr' ? 'येण्यासाठी डिझेल (रिकामी गाडी)' : language === 'hi' ? 'वापसी में डीज़ल (खाली गाड़ी)' : language === 'kn' ? 'ಹಿಂತಿರುಗಲು ಡೀಸೆಲ್ (ಖಾಲಿ)' : 'Diesel Return (Empty)'}
                      </div>
                      <div className="text-xl font-mono font-bold text-cream-50 tabular-nums mt-0.5">
                        {activeVeh.returnFuelLitres.toFixed(1)} L
                      </div>
                      <div className="text-[11px] font-mono text-cream-200 tabular-nums">
                        ~{formatInr(activeVeh.returnFuelCost)} · {best.returnDistanceKm ?? '—'} km
                      </div>
                    </div>

                    <div className={`rounded-lg p-3 border ${tripType === 'round_trip' ? 'bg-forest-800/80 border-gold-300/70' : 'bg-white/5 border-white/15'}`}>
                      <div className="text-[11px] text-cream-200 flex items-center gap-1">
                        <Fuel className="w-3.5 h-3.5 text-gold-300" />
                        {language === 'mr' ? 'एकूण डिझेल (जाणे + येणे)' : language === 'hi' ? 'कुल डीज़ल (आना + जाना)' : language === 'kn' ? 'ಒಟ್ಟು ಡೀಸೆಲ್ (ಹೋಗಿ + ಬರಲು)' : 'Total Diesel (Round-Trip)'}
                      </div>
                      <div className="text-xl font-mono font-bold text-gold-300 tabular-nums mt-0.5">
                        {(activeVeh.goFuelLitres + activeVeh.returnFuelLitres).toFixed(1)} L
                      </div>
                      <div className="text-[11px] font-mono text-cream-200 tabular-nums">
                        ~{formatInr(activeVeh.goFuelCost + activeVeh.returnFuelCost)} @ ₹{best.dieselPricePerL}/L est.
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TWO SEPARATE तुमच्या हातात येणारे पैसे CARDS: One-Way vs Round-Trip */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 border-t border-white/15 pt-4">
                <button
                  type="button"
                  onClick={() => {
                    setTripType('one_way');
                    void runAnalysis({ trip: 'one_way' });
                  }}
                  className={`text-left rounded-xl p-4 border transition-colors cursor-pointer ${
                    tripType === 'one_way'
                      ? 'bg-white/15 border-gold-300'
                      : 'bg-white/5 border-white/15 hover:bg-white/10'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-cream-200">
                    <span className="font-semibold text-cream-50">{oneWayLabel} · {best.distanceKm ?? '—'} km</span>
                    {tripType === 'one_way' && (
                      <span className="text-[10px] font-semibold uppercase text-forest-950 bg-gold-300 px-2 py-0.5 rounded">
                        {language === 'mr' ? 'निवडलेले' : language === 'hi' ? 'चुना हुआ' : 'Active'}
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-cream-200 mt-1">{copy.youKeep}</div>
                  <div className="text-3xl font-mono font-bold text-gold-300 tabular-nums mt-0.5">
                    {formatInr(best.oneWayNetRevenue)}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-cream-200 mt-2 font-mono tabular-nums">
                    <span>₹{(best.oneWayNetPricePerQuintal / 100).toFixed(1)}{copy.perKg} ({formatInr(best.oneWayNetPricePerQuintal)}/qtl)</span>
                    <span className="text-gold-300">
                      Go: −{formatInr(best.oneWayTransportCost ?? 0)}
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setTripType('round_trip');
                    void runAnalysis({ trip: 'round_trip' });
                  }}
                  className={`text-left rounded-xl p-4 border transition-colors cursor-pointer ${
                    tripType === 'round_trip'
                      ? 'bg-white/15 border-gold-300'
                      : 'bg-white/5 border-white/15 hover:bg-white/10'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-cream-200">
                    <span className="font-semibold text-cream-50">{roundTripLabel} · {best.roundTripDistanceKm ?? '—'} km</span>
                    {tripType === 'round_trip' && (
                      <span className="text-[10px] font-semibold uppercase text-forest-950 bg-gold-300 px-2 py-0.5 rounded">
                        {language === 'mr' ? 'निवडलेले' : language === 'hi' ? 'चुना हुआ' : 'Active'}
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-cream-200 mt-1">{copy.youKeep}</div>
                  <div className="text-3xl font-mono font-bold text-gold-300 tabular-nums mt-0.5">
                    {formatInr(best.roundTripNetRevenue)}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-cream-200 mt-2 font-mono tabular-nums">
                    <span>₹{(best.roundTripNetPricePerQuintal / 100).toFixed(1)}{copy.perKg} ({formatInr(best.roundTripNetPricePerQuintal)}/qtl)</span>
                    <span className="text-gold-300">
                      Go −{formatInr(best.oneWayTransportCost ?? 0)} + Ret −{formatInr(best.returnTransportCost ?? 0)}
                    </span>
                  </div>
                </button>
              </div>

              {/* Visual Split Bar */}
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs text-cream-200">
                  <span>{copy.youKeep} ({tripType === 'one_way' ? oneWayLabel : roundTripLabel}): <strong className="font-mono text-cream-50">{formatInr(best.netRevenue)}</strong> ({keepPct}%)</span>
                  <span>{copy.travelFees}: <strong className="font-mono text-gold-300">−{formatInr(best.totalExpenses)}</strong> ({100 - keepPct}%)</span>
                </div>
                <div className="h-3 w-full rounded-full bg-white/15 overflow-hidden flex">
                  <div className="h-full bg-forest-200" style={{ width: `${keepPct}%` }} />
                  <div className="h-full bg-gold-500" style={{ width: `${100 - keepPct}%` }} />
                </div>
              </div>
            </div>
          )}

          {/* Decision Banner */}
          <div className={`border rounded-xl p-5 space-y-3 ${ACTION_STYLES[result.decision.action] || ACTION_STYLES.COMPARE_LOCALLY}`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="text-xs font-mono uppercase tracking-wide opacity-80">
                  {language === 'mr' ? 'सोपा सल्ला' : language === 'hi' ? 'आसान सलाह' : 'Simple Advice'} · {result.decision.confidence}
                </div>
                <h3 className="text-lg font-semibold flex items-center gap-2">
                  {result.decision.action === 'SELL_NOW' ? <CheckCircle2 className="w-5 h-5" /> : <AlertTriangle className="w-5 h-5" />}
                  {localized.label}
                </h3>
              </div>
              {best && (
                <button
                  type="button"
                  onClick={() => onCreateAlert(best.commodity, best.district, Math.round(best.modalPriceInr * 1.05))}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 bg-white border border-cream-300 text-ink-900 text-xs font-medium rounded-lg hover:bg-cream-50 cursor-pointer"
                >
                  <BellPlus className="w-4 h-4" />
                  {language === 'mr' ? 'भाव वाढल्यास सांगा (+5%)' : language === 'hi' ? 'भाव बढ़ने पर बताएँ (+5%)' : 'Alert if +5% higher'}
                </button>
              )}
            </div>

            <ul className="text-sm space-y-1.5 list-disc list-inside">
              {localized.reasons.map((r) => <li key={r}>{r}</li>)}
              {localized.actions.map((a) => <li key={a} className="font-medium">{a}</li>)}
            </ul>
            {!best && (
              <div className="space-y-3 pt-1">
                {topAvailableCrops.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-xs font-semibold text-ink-800">
                      {language === 'mr'
                        ? `${effectiveTargetState} मध्ये आज उपलब्ध पिके (क्लिक करा):`
                        : language === 'hi'
                          ? `${effectiveTargetState} में आज उपलब्ध फसलें (टैप करें):`
                          : language === 'kn'
                            ? `${effectiveTargetState} ನಲ್ಲಿ ಇಂದು ಲಭ್ಯವಿರುವ ಬೆಳೆಗಳು:`
                            : `Crops available in ${effectiveTargetState} today (tap to switch):`}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {topAvailableCrops.map((c) => (
                        <button
                          key={c.name}
                          type="button"
                          onClick={() => {
                            setCommodity(c.name);
                            setMarketDistrict('all');
                            setMarketTaluka('');
                            void runAnalysis({ commodity: c.name, marketDistrict: 'all', marketTaluka: '' });
                          }}
                          className="px-3 py-1.5 bg-white border border-cream-300 text-forest-900 text-xs font-medium rounded-lg hover:bg-forest-50 cursor-pointer"
                        >
                          {localizeCropName(c.name, language)} ({c.count})
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap gap-2">
                  {(marketDistrict !== 'all' || marketTaluka.trim() || maxDistanceKm.trim()) && (
                    <button
                      type="button"
                      onClick={() => {
                        setMarketDistrict('all');
                        setMarketTaluka('');
                        setMaxDistanceKm('');
                        if (marketScope === 'same_district') setMarketScope('same_state');
                        void runAnalysis({
                          marketScope: marketScope === 'same_district' ? 'same_state' : marketScope,
                          marketDistrict: 'all',
                          marketTaluka: '',
                          maxDistanceKm: '',
                        });
                      }}
                      className="px-3.5 py-2 bg-forest-800 text-cream-50 text-xs font-semibold rounded-lg hover:bg-forest-900 cursor-pointer"
                    >
                      {language === 'mr' ? 'जिल्हा / APMC फिल्टर काढा' : language === 'hi' ? 'जिला / APMC फ़िल्टर हटाएँ' : language === 'kn' ? 'ಜಿಲ್ಲೆ / APMC ಫಿಲ್ಟರ್ ತೆರವುಗೊಳಿಸಿ' : 'Clear District / APMC Filter'}
                    </button>
                  )}
                  {onEnsureState && marketScope !== 'all_loaded' && (
                    <button
                      type="button"
                      disabled={Boolean(loadingStateName)}
                      onClick={() => void handleStateChange(effectiveTargetState)}
                      className="px-3.5 py-2 bg-white border border-cream-300 text-ink-900 text-xs font-semibold rounded-lg hover:bg-cream-50 cursor-pointer disabled:opacity-50"
                    >
                      {loadingStateName ? `Fetching ${loadingStateName}…` : `Refresh Live ${effectiveTargetState} Data`}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setMarketDistrict('all');
                      setMarketTaluka('');
                      setMaxDistanceKm('');
                      setMarketScope('all_loaded');
                      void runAnalysis({ marketScope: 'all_loaded', marketDistrict: 'all', marketTaluka: '', maxDistanceKm: '' });
                    }}
                    className="px-3.5 py-2 bg-white border border-cream-300 text-ink-900 text-xs font-semibold rounded-lg hover:bg-cream-50 cursor-pointer"
                  >
                    Show All Loaded States ({availableStates.length})
                  </button>
                </div>
              </div>
            )}
            <p className="text-xs opacity-80 border-t border-current/15 pt-2">{localized.disclaimer}</p>
          </div>

          {/* Exact Auditable Leg-by-Leg Money Breakdown + Chart */}
          {best && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-6 bg-forest-50/75 border border-forest-600/40 rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-sm font-semibold text-forest-950">
                    {language === 'mr' ? 'पैशाचा पूर्ण व अचूक हिशोब' : language === 'hi' ? 'पैसे का पूरा व सटीक हिसाब' : 'Exact Auditable Money Breakdown'}
                  </h4>
                  <span className="text-[11px] font-mono text-forest-800">
                    ₹{best.dieselPricePerL}/L · ×{best.roadFactorUsed} road
                  </span>
                </div>

                <dl className="text-xs sm:text-sm space-y-2">
                  <div className="flex justify-between font-semibold text-forest-950">
                    <dt>{language === 'mr' ? `एकूण विक्री किंमत (${result.quantityQuintals} qtl × ₹${best.modalPriceInr})` : `Gross Crop Value (${result.quantityQuintals} qtl × ${formatInr(best.modalPriceInr)})`}</dt>
                    <dd className="font-mono tabular-nums">{formatInr(best.grossRevenue)}</dd>
                  </div>

                  {/* Going Leg (Loaded) */}
                  <div className="bg-white border border-cream-200 rounded-lg p-3 space-y-1.5 text-xs">
                    <div className="flex justify-between font-semibold text-forest-950">
                      <span>{oneWayLabel} ({best.distanceKm ?? '—'} km)</span>
                      <span className="font-mono text-red-700">−{formatInr(best.oneWayTransportCost ?? 0)}</span>
                    </div>
                    {activeVeh && transportMode === 'vehicle' && !flatTransport.trim() && (
                      <div className="grid grid-cols-2 gap-x-4 gap-y-0.5 text-[11px] text-ink-600 font-mono tabular-nums">
                        <span>Diesel ({activeVeh.goFuelLitres}L): {formatInr(activeVeh.goFuelCost)}</span>
                        <span>Toll: {formatInr(activeVeh.goTollCost)}</span>
                        <span>Maint/Tyre: {formatInr(activeVeh.goMaintCost)}</span>
                        <span>Base/Dispatch: {formatInr(activeVeh.goBaseCharge)}</span>
                        {activeVeh.goDriverBata > 0 && <span>Driver Bata: {formatInr(activeVeh.goDriverBata)}</span>}
                        <span>Trips: {activeVeh.tripsRequired}× ({activeVeh.loadFactorPct}%)</span>
                      </div>
                    )}
                  </div>

                  {/* Return Leg (Empty Backhaul) */}
                  <div className="bg-white border border-cream-200 rounded-lg p-3 space-y-1.5 text-xs">
                    <div className="flex justify-between font-semibold text-forest-950">
                      <span>{returnLabel} ({best.returnDistanceKm ?? '—'} km)</span>
                      <span className="font-mono text-red-700">−{formatInr(best.returnTransportCost ?? 0)}</span>
                    </div>
                    {activeVeh && transportMode === 'vehicle' && !flatTransport.trim() && (
                      <div className="grid grid-cols-2 gap-x-4 gap-y-0.5 text-[11px] text-ink-600 font-mono tabular-nums">
                        <span>Empty Diesel ({activeVeh.returnFuelLitres}L): {formatInr(activeVeh.returnFuelCost)}</span>
                        <span>
                          Toll{activeVeh.returnTollDiscountPct > 0 ? ` (${activeVeh.returnTollDiscountPct}% 24h off)` : ''}: {formatInr(activeVeh.returnTollCost)}
                        </span>
                        <span>Empty Wear: {formatInr(activeVeh.returnMaintCost)}</span>
                      </div>
                    )}
                  </div>

                  {/* Mandi & Handling */}
                  <div className="space-y-1 pt-1 text-xs">
                    <div className="flex justify-between"><dt className="text-ink-600">{language === 'mr' ? 'हमाली (लोड + अनलोड)' : 'Loading & Unloading'}</dt><dd className="font-mono tabular-nums text-red-700">−{formatInr(best.loadingCost + best.unloadingCost)}</dd></div>
                    <div className="flex justify-between"><dt className="text-ink-600">{language === 'mr' ? `आडत / फी (${commissionPct}%)` : `Mandi Fee (${commissionPct}%)`}</dt><dd className="font-mono tabular-nums text-red-700">−{formatInr(best.commissionCost)}</dd></div>
                    <div className="flex justify-between"><dt className="text-ink-600">{language === 'mr' ? `घट (${wastagePct}%) व इतर` : `Wastage (${wastagePct}%) & Other`}</dt><dd className="font-mono tabular-nums text-red-700">−{formatInr(best.wastageCost + best.otherCosts)}</dd></div>
                  </div>

                  {/* BOTH Final Net Lines */}
                  <div className="border-t border-forest-200 pt-2.5 space-y-1.5">
                    <div className={`flex justify-between text-sm ${tripType === 'one_way' ? 'font-bold text-forest-950' : 'text-ink-700'}`}>
                      <dt>{copy.youKeep} ({oneWayLabel})</dt>
                      <dd className="font-mono tabular-nums">{formatInr(best.oneWayNetRevenue)}</dd>
                    </div>
                    <div className={`flex justify-between text-sm ${tripType === 'round_trip' ? 'font-bold text-forest-950' : 'text-ink-700'}`}>
                      <dt>{copy.youKeep} ({roundTripLabel})</dt>
                      <dd className="font-mono tabular-nums">{formatInr(best.roundTripNetRevenue)}</dd>
                    </div>
                  </div>
                </dl>
                <p className="text-[11px] text-ink-500">{result.distanceNotice}</p>
              </div>

              <div className="lg:col-span-6 bg-white border border-cream-200 rounded-xl p-5 flex flex-col">
                <h4 className="text-sm font-semibold text-forest-950 mb-1">
                  {language === 'mr' ? 'जाणे फक्त विरुद्ध जाणे+येणे — हातात येणारे पैसे' : language === 'hi' ? 'सिर्फ जाना बनाम आना-जाना — शुद्ध आय' : 'One-Way Net vs Round-Trip Net (Top Markets)'}
                </h4>
                <p className="text-xs text-ink-500 mb-3">
                  {language === 'mr'
                    ? 'गडद हिरवा = जाणे फक्त | सोनेरी = जाणे + येणे (दोन्हीचे अचूक अंतर व डिझेल खर्च वजा).'
                    : language === 'hi'
                      ? 'गहरा हरा = सिर्फ जाना | सुनहरा = आना + जाना।'
                      : 'Compare net take-home cash directly for Go-Only vs Round-Trip.'}
                </p>
                <div className="flex-1 min-h-[280px]">
                  <ResponsiveContainer width="100%" height={280}>
                    <BarChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 16 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5DEC9" />
                      <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#4A554A' }} interval={0} angle={-18} textAnchor="end" height={48} />
                      <YAxis tick={{ fontSize: 11, fill: '#4A554A' }} tickFormatter={(v) => `₹${Math.round(v / 1000)}k`} />
                      <Tooltip formatter={(val) => formatInr(Number(val))} />
                      <Bar dataKey="oneWayNet" name={oneWayLabel} fill="#1E4D2B" radius={[4, 4, 0, 0]}>
                        {chartData.map((entry, idx) => (
                          <Cell key={`ow-cell-${idx}`} fill={entry.isBest ? '#14532D' : '#6A8E76'} />
                        ))}
                      </Bar>
                      <Bar dataKey="roundTripNet" name={roundTripLabel} fill="#C48F2D" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          )}

          {/* BEST VEHICLE COMPARISON PANEL (All 8 Real Indian Vehicles!) */}
          {best && best.vehicleOptions.length > 0 && (
            <section id="smart-sell-vehicle-table" className="bg-white border border-cream-200 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-semibold text-forest-950 flex items-center gap-2">
                    <Truck className="w-5 h-5 text-forest-700" />
                    {language === 'mr'
                      ? `${best.market} साठी कोणती गाडी सर्वोत्तम? (${result.quantityQuintals} qtl)`
                      : language === 'hi'
                        ? `${best.market} के लिए कौन सी गाड़ी सबसे अच्छी है? (${result.quantityQuintals} qtl)`
                        : `Best Vehicle & Diesel Needed for ${best.market} (${result.quantityQuintals} qtl · ${best.distanceKm} km each way)`}
                  </h3>
                  <p className="text-xs text-ink-500 mt-0.5">
                    {language === 'mr'
                      ? 'गाडीची क्षमता, भरलेला जातानाचा व रिकामा येतानाचा डिझेल (लिटर), टोल व ड्रायव्हर भत्त्यासह अचूक तुलना.'
                      : 'Ranked by exact diesel liters (loaded go vs empty return), toll class, tyre wear, base fare, driver bata, and strict payload limits (no overloading).'}
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs min-w-[880px]">
                  <thead className="bg-cream-50 border-b border-cream-200 text-ink-500">
                    <tr>
                      <th className="px-3 py-3 font-medium">Vehicle</th>
                      <th className="px-3 py-3 font-medium text-right">Trips / Load</th>
                      <th className="px-3 py-3 font-medium text-right">Diesel Needed<br /><span className="text-[10px] font-normal">Go + Ret = Total</span></th>
                      <th className="px-3 py-3 font-medium text-right">{oneWayLabel}</th>
                      <th className="px-3 py-3 font-medium text-right">{returnLabel}</th>
                      <th className="px-3 py-3 font-medium text-right">{roundTripLabel}</th>
                      <th className="px-3 py-3 font-medium text-right">₹ / qtl</th>
                      <th className="px-3 py-3 font-medium text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-cream-200">
                    {best.vehicleOptions.map((opt) => {
                      const isChosen = activeVeh?.vehicle.id === opt.vehicle.id;
                      return (
                        <tr
                          key={opt.vehicle.id}
                          className={`${
                            opt.isRecommended
                              ? 'bg-forest-50'
                              : !opt.feasible
                                ? 'opacity-55'
                                : 'hover:bg-cream-50'
                          }`}
                        >
                          <td className="px-3 py-2.5">
                            <div className="font-semibold text-forest-950 flex flex-wrap items-center gap-1.5">
                              <span>{localizeVehicleLabel(opt.vehicle, language)}</span>
                              {opt.isRecommended && (
                                <span className="text-[10px] font-semibold uppercase text-forest-950 bg-gold-100 border border-gold-500/40 px-1.5 py-0.5 rounded">
                                  {language === 'mr' ? 'सर्वोत्तम वाहन' : language === 'hi' ? 'सबसे अच्छी' : 'Best Vehicle'}
                                </span>
                              )}
                              {isChosen && !opt.isRecommended && (
                                <span className="text-[10px] font-semibold text-forest-800 border border-forest-600/40 px-1.5 py-0.5 rounded">
                                  Selected
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-ink-500">
                              Max {opt.vehicle.maxPayloadQuintals} qtl · {opt.vehicle.loadedMileageKmPerL}/{opt.vehicle.emptyMileageKmPerL} km/L · {opt.vehicle.axleClass}
                              {opt.infeasibleReason ? ` · ${opt.infeasibleReason}` : ''}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                            {opt.tripsRequired}× · {opt.loadFactorPct}%
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                            <div className="font-semibold text-forest-950">
                              {(opt.goFuelLitres + opt.returnFuelLitres).toFixed(1)} L
                            </div>
                            <div className="text-[10px] text-ink-500">
                              {opt.goFuelLitres.toFixed(1)} + {opt.returnFuelLitres.toFixed(1)}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums">{formatInr(opt.oneWayCost)}</td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-ink-600">{formatInr(opt.returnCost)}</td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums font-semibold text-forest-950">{formatInr(opt.roundTripCost)}</td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-forest-800">{formatInr(opt.activeCostPerQuintal)}</td>
                          <td className="px-3 py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                setVehicleId(opt.vehicle.id);
                                setTransportMode('vehicle');
                                setFlatTransport('');
                                void runAnalysis({ veh: opt.vehicle.id });
                              }}
                              className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                                isChosen
                                  ? 'bg-forest-900 text-cream-50'
                                  : 'bg-white border border-cream-300 text-forest-900 hover:bg-forest-50'
                              }`}
                            >
                              {isChosen ? 'Active' : language === 'mr' ? 'ही गाडी निवडा' : 'Use'}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Ranked Markets Table with SEPARATE Go Dist, Return Dist, Go Cost, Return Cost & BOTH Net Proceeds */}
          {result.rankedMarkets.length > 0 && (
            <div className="bg-white border border-cream-200 rounded-xl overflow-x-auto">
              <table className="w-full text-left text-xs min-w-[980px]">
                <thead className="bg-cream-50 border-b border-cream-200 text-ink-500">
                  <tr>
                    <th className="px-3 py-3 font-medium">Rank</th>
                    <th className="px-3 py-3 font-medium">Market / Best Vehicle</th>
                    <th className="px-3 py-3 font-medium text-right">Modal / qtl</th>
                    <th className="px-3 py-3 font-medium text-right">{oneWayLabel}<br /><span className="text-[10px] font-normal">Dist · Cost</span></th>
                    <th className="px-3 py-3 font-medium text-right">{returnLabel}<br /><span className="text-[10px] font-normal">Dist · Cost</span></th>
                    <th className={`px-3 py-3 font-medium text-right ${tripType === 'one_way' ? 'text-forest-950 font-semibold' : ''}`}>
                      {copy.youKeep}<br /><span className="text-[10px] font-normal">{oneWayLabel}</span>
                    </th>
                    <th className={`px-3 py-3 font-medium text-right ${tripType === 'round_trip' ? 'text-forest-950 font-semibold' : ''}`}>
                      {copy.youKeep}<br /><span className="text-[10px] font-normal">{roundTripLabel}</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-cream-200">
                  {result.rankedMarkets.slice(0, 20).map((m) => (
                    <tr key={m.observationId} className={m.isBestNetRevenue ? 'bg-forest-50' : 'hover:bg-cream-50/50'}>
                      <td className="px-3 py-3 font-mono font-semibold text-forest-950">
                        <span className="inline-flex items-center gap-1">
                          {m.isBestNetRevenue && <Award className="w-4 h-4 text-gold-600" />}
                          #{m.rank}
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        <div className="font-semibold text-forest-950 flex flex-wrap items-center gap-1.5">
                          <span>{m.market}</span>
                          <span className="font-normal text-ink-500">({m.district}{m.state ? `, ${m.state}` : ''})</span>
                          {m.isBestNetRevenue && (
                            <span className="text-[10px] font-semibold uppercase tracking-wide text-forest-900 bg-gold-100 border border-gold-500/40 px-1.5 py-0.5 rounded">
                              {copy.bestNetBadge}
                            </span>
                          )}
                          {!m.isBestNetRevenue && m.isHighestPrice && (
                            <span className="text-[10px] font-medium text-ink-600 border border-cream-300 px-1.5 py-0.5 rounded">
                              {copy.highestModalBadge}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-ink-500 mt-0.5">
                          {m.observationDate}
                          {m.selectedVehicle && (
                            <span className="ml-1.5 text-forest-800 font-medium">
                              · {m.selectedVehicle.tripsRequired}× {localizeVehicleLabel(m.selectedVehicle.vehicle, language, true)}
                              {' '}· {(m.selectedVehicle.goFuelLitres + m.selectedVehicle.returnFuelLitres).toFixed(1)} L diesel
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums">{formatInr(m.modalPriceInr)}</td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums">
                        <div className="text-ink-700">{m.distanceKm !== null ? `${m.distanceKm} km` : '—'}</div>
                        <div className="text-[11px] text-red-700">−{formatInr(m.oneWayTransportCost ?? 0)}</div>
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums">
                        <div className="text-ink-700">{m.returnDistanceKm !== null ? `${m.returnDistanceKm} km` : '—'}</div>
                        <div className="text-[11px] text-red-700">−{formatInr(m.returnTransportCost ?? 0)}</div>
                      </td>
                      <td className={`px-3 py-3 text-right font-mono tabular-nums ${tripType === 'one_way' ? 'font-bold text-forest-950 text-sm bg-forest-50/70' : 'text-ink-700'}`}>
                        <div>{formatInr(m.oneWayNetRevenue)}</div>
                        <div className="text-[10px] font-normal text-ink-500">₹{(m.oneWayNetPricePerQuintal / 100).toFixed(1)}/kg</div>
                      </td>
                      <td className={`px-3 py-3 text-right font-mono tabular-nums ${tripType === 'round_trip' ? 'font-bold text-forest-950 text-sm bg-forest-50/70' : 'text-ink-700'}`}>
                        <div>{formatInr(m.roundTripNetRevenue)}</div>
                        <div className="text-[10px] font-normal text-ink-500">₹{(m.roundTripNetPricePerQuintal / 100).toFixed(1)}/kg</div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Retained Anomalies */}
          {result.anomaliesRetained.length > 0 && (
            <div className="bg-gold-50/70 border border-gold-500/30 rounded-xl p-4 space-y-2 text-xs">
              <div className="font-semibold text-ink-900">
                {language === 'mr'
                  ? `वेगळे ठेवलेले असामान्य दर (${result.anomaliesRetained.length})`
                  : language === 'hi'
                    ? `अलग रखे गए असामान्य भाव (${result.anomaliesRetained.length})`
                    : `Flagged / Unusual Rates Kept Separate (${result.anomaliesRetained.length})`}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {result.anomaliesRetained.slice(0, 6).map((a) => (
                  <div key={a.observationId} className="bg-white border border-cream-200 rounded-lg p-2.5">
                    <div className="font-medium text-forest-950">{a.market} ({a.district})</div>
                    <div className="font-mono tabular-nums text-ink-700 mt-0.5">
                      Min {formatInr(a.minPriceInr)} · Modal {formatInr(a.modalPriceInr)} · Max {formatInr(a.maxPriceInr)}
                    </div>
                    <div className="text-[11px] text-ink-500 mt-0.5">{a.warnings[a.warnings.length - 1]}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {/* Saved Decisions & Actual Sale Outcome Tracker */}
      <section className="bg-white border border-cream-200 rounded-xl p-5 space-y-4">
        <h3 className="text-sm font-semibold text-forest-950">
          {language === 'mr' ? 'जतन केलेले निर्णय व प्रत्यक्ष विक्री' : language === 'hi' ? 'सेव किए गए निर्णय और असली बिक्री' : 'Saved Decisions & Actual Sales'}
        </h3>
        {!user ? (
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-ink-600">
            <span>{language === 'mr' ? 'निर्णय जतन करण्यासाठी साइन इन करा.' : language === 'hi' ? 'निर्णय सेव करने के लिए साइन इन करें।' : 'Sign in to save recommendations and track your actual sale earnings.'}</span>
            <button type="button" onClick={onSignIn} className="px-4 py-2 bg-forest-800 text-cream-50 rounded-lg font-medium cursor-pointer">
              {language === 'mr' ? 'साइन इन करा' : language === 'hi' ? 'साइन इन करें' : 'Sign in'}
            </button>
          </div>
        ) : decisions.length === 0 ? (
          <p className="text-xs text-ink-500">No saved decisions yet. Tap Save Decision above to track your real outcome.</p>
        ) : (
          <div className="divide-y divide-cream-200 text-xs">
            {decisions.map((d) => {
              const variance =
                typeof d.actualSaleTotalInr === 'number' && d.actualSaleTotalInr > 0
                  ? d.actualSaleTotalInr - d.estimatedNetRevenueInr
                  : null;
              return (
                <div key={d.id} className="py-3 space-y-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="font-medium text-forest-950">
                        {localizeCropName(d.commodity, language)} ({d.quantityQuintals} qtl) → {d.recommendedMarket}, {d.recommendedDistrict}
                      </div>
                      <div className="text-ink-500 mt-0.5">
                        Est. Net: <span className="font-mono tabular-nums">{formatInr(d.estimatedNetRevenueInr)}</span>
                        {variance !== null && (
                          <span className={`ml-2 font-mono tabular-nums font-medium ${variance >= 0 ? 'text-forest-800' : 'text-red-700'}`}>
                            Actual: {formatInr(d.actualSaleTotalInr!)} ({variance >= 0 ? '+' : ''}{formatInr(variance)})
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingDecisionId(editingDecisionId === d.id ? null : d.id);
                          setActualTotal(d.actualSaleTotalInr ? String(d.actualSaleTotalInr) : '');
                          setActualMarket(d.actualMarketName || d.recommendedMarket);
                          setOutcomeNotes(d.outcomeNotes || '');
                        }}
                        className="px-3 py-1.5 border border-cream-300 rounded-lg text-ink-800 hover:bg-cream-50 cursor-pointer"
                      >
                        {d.actualSaleTotalInr ? 'Edit Outcome' : 'Record Sale'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteDecision(d.id)}
                        aria-label="Delete saved decision"
                        className="p-1.5 text-ink-400 hover:text-red-700 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  {editingDecisionId === d.id && (
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-1">
                      <input type="number" min="1" placeholder="Actual Net ₹" value={actualTotal} onChange={(e) => setActualTotal(e.target.value)} className="min-h-[38px] px-2.5 border border-cream-300 rounded-lg font-mono" />
                      <input type="text" placeholder="Actual Market Name" value={actualMarket} onChange={(e) => setActualMarket(e.target.value)} className="min-h-[38px] px-2.5 border border-cream-300 rounded-lg" />
                      <input type="text" placeholder="Notes (optional)" value={outcomeNotes} onChange={(e) => setOutcomeNotes(e.target.value)} className="min-h-[38px] px-2.5 border border-cream-300 rounded-lg" />
                      <button type="button" onClick={() => void handleSaveOutcome(d.id)} className="min-h-[38px] px-3 bg-forest-800 text-cream-50 rounded-lg font-medium cursor-pointer">
                        Save Outcome
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
