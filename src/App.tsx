import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  deleteDoc,
} from 'firebase/firestore';
import { Bell, Bookmark, LogOut, Menu, Plus, X } from 'lucide-react';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from './lib/firebase.ts';
import {
  CROP_IMAGES,
  DEFAULT_AUCTION_WINDOWS,
  formatInr,
  formatWindowSchedule,
  matchListingToBuyer,
  verificationLabel,
} from './lib/domain.ts';
import { I18N } from './lib/i18n.ts';
import { matchesDiscoveryScope, type DiscoveryScope } from './lib/indiaGeo.ts';
import { seedSampleMarketplaceData } from './lib/sampleData.ts';
import type {
  AppView,
  AuctionWindow,
  AuditLog,
  CollectivePool,
  ConnectionHealth,
  CropListing,
  Deal,
  DirectoryEntry,
  DisputeRecord,
  InstitutionalRfq,
  InventoryBatch,
  LanguageCode,
  MarketAlert,
  MarketObservation,
  MarketSyncMeta,
  NotificationItem,
  PlatformConfig,
  TransportRequest,
  UserProfile,
  UserRole,
  WatchlistItem,
} from './lib/types.ts';
import { ProfileEditor } from './components/AuthOnboarding.tsx';
import { ListingFormModal, type ListingDraftPrefill } from './components/ListingFormModal.tsx';
import { AuctionDetailPanel } from './components/AuctionDetailPanel.tsx';
import { DealsPanel } from './components/DealsPanel.tsx';
import { InventoryAndBulkPanel } from './components/InventoryAndBulkPanel.tsx';
import { InstitutionalRfqPanel } from './components/InstitutionalRfqPanel.tsx';
import { TransportPanel } from './components/TransportPanel.tsx';
import { CollectiveSellingPanel } from './components/CollectiveSellingPanel.tsx';
import { AdminDashboard } from './components/AdminDashboard.tsx';
import { CropTalkAssistant } from './components/CropTalkAssistant.tsx';
import { MarketIntelligencePanel } from './components/MarketIntelligencePanel.tsx';
import { AnalyticsPanel } from './components/AnalyticsPanel.tsx';
import { NotificationCenter } from './components/NotificationCenter.tsx';

interface MarketProviderStatus {
  name: string;
  status: string;
  note: string;
}

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authError, setAuthError] = useState('');
  const [signingIn, setSigningIn] = useState(false);

  const [view, setView] = useState<AppView>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [language, setLanguage] = useState<LanguageCode>('en');
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [serverIstNow, setServerIstNow] = useState('');
  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [connectionHealth, setConnectionHealth] = useState<ConnectionHealth>(
    typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'live'
  );

  // Live synced collections
  const [windows, setWindows] = useState<AuctionWindow[]>(DEFAULT_AUCTION_WINDOWS);
  const [listings, setListings] = useState<CropListing[]>([]);
  const [rfqs, setRfqs] = useState<InstitutionalRfq[]>([]);
  const [deals, setDeals] = useState<Deal[]>([]);
  const [batches, setBatches] = useState<InventoryBatch[]>([]);
  const [transportRequests, setTransportRequests] = useState<TransportRequest[]>([]);
  const [collectivePools, setCollectivePools] = useState<CollectivePool[]>([]);
  const [watchlists, setWatchlists] = useState<WatchlistItem[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [directory, setDirectory] = useState<DirectoryEntry[]>([]);
  const [disputes, setDisputes] = useState<DisputeRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [platformConfig, setPlatformConfig] = useState<PlatformConfig | null>(null);

  // Market reference data (external government sources)
  const [marketObs, setMarketObs] = useState<MarketObservation[]>([]);
  const [marketSyncMeta, setMarketSyncMeta] = useState<MarketSyncMeta | null>(null);
  const [marketAlerts, setMarketAlerts] = useState<MarketAlert[]>([]);
  const [marketProviders, setMarketProviders] = useState<MarketProviderStatus[]>([]);

  // Active modals & detail selections
  const [selectedListingId, setSelectedListingId] = useState<string | null>(null);
  const [listingModalOpen, setListingModalOpen] = useState(false);
  const [listingPrefill, setListingPrefill] = useState<ListingDraftPrefill | null>(null);
  const [notifDrawerOpen, setNotifDrawerOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [discoveryScope, setDiscoveryScope] = useState<DiscoveryScope>('all_india');
  const [seeding, setSeeding] = useState(false);
  const [toast, setToast] = useState('');

  const t = I18N[language];
  const isAdmin = Boolean(
    firebaseUser?.emailVerified && firebaseUser.email === 'brihatlabs@gmail.com'
  ) || Boolean(profile?.roles?.includes('admin'));
  const canSeedSamples = import.meta.env.DEV && isAdmin;

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? '' : cur)), 3500);
  };

  // Online/offline & heartbeat connection health status
  useEffect(() => {
    const syncClock = () => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setConnectionHealth('offline');
        return;
      }
      fetch('/api/server-time')
        .then((r) => {
          if (!r.ok) throw new Error('Server unreachable');
          return r.json();
        })
        .then((d) => {
          if (typeof d.epochMs === 'number') {
            setServerOffsetMs(d.epochMs - Date.now());
          }
          if (typeof d.istFormatted === 'string') setServerIstNow(d.istFormatted);
          setConnectionHealth('live');
        })
        .catch(() => {
          setConnectionHealth(navigator.onLine ? 'reconnecting' : 'offline');
        });
    };

    const onUp = () => {
      setIsOnline(true);
      setConnectionHealth('reconnecting');
      syncClock();
    };
    const onDown = () => {
      setIsOnline(false);
      setConnectionHealth('offline');
    };
    window.addEventListener('online', onUp);
    window.addEventListener('offline', onDown);
    syncClock();
    const hb = window.setInterval(syncClock, 45_000);
    return () => {
      window.removeEventListener('online', onUp);
      window.removeEventListener('offline', onDown);
      window.clearInterval(hb);
    };
  }, []);

  // Load initial market reference rates
  useEffect(() => {
    fetch('/api/market-rates')
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.observations)) setMarketObs(d.observations);
        if (Array.isArray(d.providers)) setMarketProviders(d.providers);
        if (d.syncMeta) setMarketSyncMeta(d.syncMeta as MarketSyncMeta);
      })
      .catch(() => {
        /* handled gracefully in UI */
      });
  }, []);

  // Firebase Auth listener + atomic profile bootstrap
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setFirebaseUser(u);
      if (!u) {
        setProfile(null);
        setAuthReady(true);
        return;
      }

      try {
        const ref = doc(db, 'users', u.uid);
        const snap = await getDoc(ref);
        if (snap.exists()) {
          const data = snap.data() as UserProfile;
          setProfile(data);
          setLanguage(data.language || 'en');
        } else {
          const newProfile: UserProfile = {
            uid: u.uid,
            email: u.email || '',
            displayName: u.displayName || (u.email?.split('@')[0] ?? 'Member'),
            roles: ['farmer', 'trader'],
            activeRole: 'farmer',
            verificationStatus: 'self_declared',
            language: 'en',
            state: 'Maharashtra',
            district: 'Nashik',
            village: '',
            businessName: '',
            licenseRef: '',
            representativeName: '',
            buyerPreferences: {
              commodities: [],
              grades: ['A+', 'A'],
              preferredDistricts: [],
              maxDistanceKm: 250,
              minQtyQuintals: 10,
              maxQtyQuintals: 500,
              maxBudgetPerQuintalInr: 10000,
              deliveryPref: 'negotiable',
              paymentTerms: 'within_48h',
            },
            completedDealsCount: 0,
          };
          await setDoc(ref, {
            ...newProfile,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          await setDoc(
            doc(db, 'directory', u.uid),
            {
              uid: u.uid,
              displayName: newProfile.displayName,
              organizationName: '',
              state: newProfile.state,
              district: newProfile.district,
              roles: newProfile.roles,
              verificationStatus: 'self_declared',
              completedDealsCount: 0,
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          );
          setProfile(newProfile);
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, `users/${u.uid}`);
      } finally {
        setAuthReady(true);
      }
    });
    return unsub;
  }, []);

  // Scoped Firestore listeners once signed in
  useEffect(() => {
    if (!authReady || !firebaseUser) return;
    const uid = firebaseUser.uid;
    const unsubs: (() => void)[] = [];

    unsubs.push(
      onSnapshot(
        query(collection(db, 'auctionWindows'), limit(20)),
        (snap) => {
          if (!snap.empty) {
            setWindows(snap.docs.map((d) => d.data() as AuctionWindow));
          }
        },
        (err) => console.warn('auctionWindows:', err.message)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'listings'), orderBy('createdAt', 'desc'), limit(60)),
        (snap) => {
          setListings(snap.docs.map((d) => d.data() as CropListing));
          if (navigator.onLine) setConnectionHealth('live');
        },
        (err) => {
          if (navigator.onLine) setConnectionHealth('reconnecting');
          handleFirestoreError(err, OperationType.LIST, 'listings');
        }
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'rfqs'), orderBy('createdAt', 'desc'), limit(30)),
        (snap) => setRfqs(snap.docs.map((d) => d.data() as InstitutionalRfq)),
        (err) => console.warn('rfqs:', err.message)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'transportRequests'), orderBy('createdAt', 'desc'), limit(40)),
        (snap) => setTransportRequests(snap.docs.map((d) => d.data() as TransportRequest)),
        (err) => console.warn('transportRequests:', err.message)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'collectivePools'), orderBy('createdAt', 'desc'), limit(40)),
        (snap) => setCollectivePools(snap.docs.map((d) => d.data() as CollectivePool)),
        (err) => console.warn('collectivePools:', err.message)
      )
    );

    // Deals scoped separately to sellerId and buyerId to obey strict Firestore rules
    const dealMap = new Map<string, Deal>();
    const syncDeals = () => {
      setDeals(Array.from(dealMap.values()));
    };
    unsubs.push(
      onSnapshot(
        query(collection(db, 'deals'), where('sellerId', '==', uid), limit(30)),
        (snap) => {
          snap.docs.forEach((d) => dealMap.set(d.id, d.data() as Deal));
          syncDeals();
        },
        (err) => console.warn('deals seller:', err.message)
      )
    );
    unsubs.push(
      onSnapshot(
        query(collection(db, 'deals'), where('buyerId', '==', uid), limit(30)),
        (snap) => {
          snap.docs.forEach((d) => dealMap.set(d.id, d.data() as Deal));
          syncDeals();
        },
        (err) => console.warn('deals buyer:', err.message)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'inventoryBatches'), where('ownerId', '==', uid), limit(50)),
        (snap) => setBatches(snap.docs.map((d) => d.data() as InventoryBatch)),
        (err) => console.warn('inventoryBatches:', err.message)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'watchlists'), where('userId', '==', uid), limit(50)),
        (snap) => setWatchlists(snap.docs.map((d) => d.data() as WatchlistItem)),
        (err) => console.warn('watchlists:', err.message)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'notifications'), where('recipientId', '==', uid), limit(40)),
        (snap) => setNotifications(snap.docs.map((d) => d.data() as NotificationItem)),
        (err) => console.warn('notifications:', err.message)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'marketAlerts'), where('userId', '==', uid), limit(40)),
        (snap) => setMarketAlerts(snap.docs.map((d) => d.data() as MarketAlert)),
        (err) => console.warn('marketAlerts:', err.message)
      )
    );

    unsubs.push(
      onSnapshot(
        doc(db, 'platformConfig', 'default'),
        (snap) => {
          if (snap.exists()) setPlatformConfig(snap.data() as PlatformConfig);
        },
        (err) => console.warn('platformConfig:', err.message)
      )
    );

    if (isAdmin) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'directory'), limit(60)),
          (snap) => setDirectory(snap.docs.map((d) => d.data() as DirectoryEntry)),
          (err) => console.warn('directory:', err.message)
        )
      );
      unsubs.push(
        onSnapshot(
          query(collection(db, 'disputes'), limit(40)),
          (snap) => setDisputes(snap.docs.map((d) => d.data() as DisputeRecord)),
          (err) => console.warn('disputes:', err.message)
        )
      );
      unsubs.push(
        onSnapshot(
          query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc'), limit(40)),
          (snap) => setAuditLogs(snap.docs.map((d) => d.data() as AuditLog)),
          (err) => console.warn('auditLogs:', err.message)
        )
      );
    }

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [authReady, firebaseUser, isAdmin]);

  const handleSignIn = async () => {
    setAuthError('');
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in cancelled or blocked.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setSelectedListingId(null);
    setView('dashboard');
  };

  const handleSwitchRole = async (role: UserRole) => {
    if (!profile) return;
    try {
      await updateDoc(doc(db, 'users', profile.uid), {
        activeRole: role,
        updatedAt: serverTimestamp(),
      });
      setProfile({ ...profile, activeRole: role });
      showToast(`Switched workspace view to ${role.replace('_', ' ')}`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${profile.uid}`);
    }
  };

  const handleSeedSamples = async () => {
    if (!profile || !canSeedSamples) return;
    setSeeding(true);
    try {
      await seedSampleMarketplaceData(profile);
      showToast('Sample auction lots, IST windows, and institutional RFQ loaded.');
    } catch {
      showToast('Could not load sample lots. Check connection.');
    } finally {
      setSeeding(false);
    }
  };

  const handleToggleWatch = async (listing: CropListing) => {
    if (!firebaseUser) return;
    const existing = watchlists.find((w) => w.listingId === listing.id);
    try {
      if (existing) {
        await deleteDoc(doc(db, 'watchlists', existing.id));
        await updateDoc(doc(db, 'listings', listing.id), {
          interestedCount: Math.max(0, (listing.interestedCount || 0) - 1),
          updatedAt: serverTimestamp(),
        });
      } else {
        const wId = `wat-${firebaseUser.uid.slice(0, 8)}-${listing.id.slice(-10)}`;
        await setDoc(doc(db, 'watchlists', wId), {
          id: wId,
          userId: firebaseUser.uid,
          listingId: listing.id,
          commodity: listing.commodity,
          district: listing.sellerDistrict,
          createdAt: serverTimestamp(),
        });
        await updateDoc(doc(db, 'listings', listing.id), {
          interestedCount: (listing.interestedCount || 0) + 1,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      console.warn('Watchlist update error:', err);
    }
  };

  const handleAddDealToInventory = async (deal: Deal) => {
    if (!profile) return;
    const batchId = `inv-${deal.id.slice(-12)}`;
    try {
      await setDoc(doc(db, 'inventoryBatches', batchId), {
        id: batchId,
        ownerId: profile.uid,
        ownerName: profile.businessName || profile.displayName,
        sourceDealId: deal.id,
        sourceLotSummary: `Verified Deal ${deal.id} (${deal.commodity} Grade ${deal.grade})`,
        commodity: deal.commodity,
        category: 'vegetables',
        variety: deal.variety,
        grade: deal.grade,
        warehouseLocation: `${profile.district} Warehouse`,
        purchasedQuintals: deal.actualWeightQuintals || deal.quantityQuintals,
        availableQuintals: deal.actualWeightQuintals || deal.quantityQuintals,
        reservedQuintals: 0,
        soldQuintals: 0,
        wastageQuintals: 0,
        purchasePriceTotalInr: deal.agreedTotalInr,
        handlingAndStorageCostInr: 0,
        status: 'ACTIVE',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setView('inventory');
      showToast('Confirmed stock added to your inventory ledger.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `inventoryBatches/${batchId}`);
    }
  };

  const markAllRead = async () => {
    const unread = notifications.filter((n) => !n.read);
    if (unread.length === 0) return;
    const batch = writeBatch(db);
    unread.forEach((n) => batch.update(doc(db, 'notifications', n.id), { read: true }));
    await batch.commit();
  };

  const unreadCount = notifications.filter((n) => !n.read).length;
  const openAuctions = listings.filter((l) => l.auctionStatus === 'OPEN');
  const bulkLots = listings.filter((l) => l.listingType === 'bulk_lot');

  const filteredListings = useMemo(() => {
    const userState = profile?.state || 'Maharashtra';
    const userDistrict = profile?.district || 'Nashik';
    return listings.filter((l) => {
      if (view === 'bulk' && l.listingType !== 'bulk_lot') return false;
      if (categoryFilter !== 'all' && l.category !== categoryFilter) return false;
      if (
        !matchesDiscoveryScope({
          scope: discoveryScope,
          userState,
          userDistrict,
          itemState: l.sellerState || 'Maharashtra',
          itemDistrict: l.sellerDistrict,
        })
      ) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          l.commodity.toLowerCase().includes(q) ||
          l.variety.toLowerCase().includes(q) ||
          l.sellerDistrict.toLowerCase().includes(q) ||
          (l.sellerState || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [listings, view, categoryFilter, searchQuery, discoveryScope, profile?.state, profile?.district]);

  const recommendedDeals = useMemo(() => {
    if (!profile) return [];
    return listings
      .filter((l) => l.auctionStatus === 'OPEN' || l.auctionStatus === 'SCHEDULED')
      .map((listing) => ({
        listing,
        match: matchListingToBuyer(listing, profile.buyerPreferences),
      }))
      .filter((item) => item.match.eligible)
      .sort((a, b) => b.match.score - a.match.score)
      .slice(0, 4);
  }, [listings, profile]);

  const activeListing = selectedListingId
    ? listings.find((l) => l.id === selectedListingId) ?? null
    : null;

  const navItems: { id: AppView; label: string }[] = [
    { id: 'dashboard', label: t.nav.overview },
    { id: 'auctions', label: t.nav.auctions },
    { id: 'market', label: t.nav.market },
    { id: 'bulk', label: t.nav.bulk },
    { id: 'rfq', label: t.nav.rfq },
    { id: 'deals', label: t.nav.deals },
  ];

  const renderListingCard = (lot: CropListing, matchReasons?: string[]) => {
    const isWatched = watchlists.some((w) => w.listingId === lot.id);
    return (
      <article
        key={lot.id}
        className="bg-white border border-cream-200 rounded-xl overflow-hidden flex flex-col justify-between transition-colors hover:border-forest-700/40"
      >
        <div>
          <div className="relative h-44 bg-cream-100">
            <img
              src={lot.imageUrl}
              alt={`${lot.commodity} ${lot.variety}`}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/10 to-transparent" />
            <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between gap-2 text-cream-50">
              <div>
                <div className="text-xs opacity-90">
                  {lot.sellerState ? `${lot.sellerState} · ` : ''}{lot.sellerDistrict} · Grade {lot.grade}
                </div>
                <h3 className="text-base font-semibold leading-tight">
                  {lot.commodity} {lot.variety ? `— ${lot.variety}` : ''}
                </h3>
              </div>
              <span className="text-xs font-mono font-semibold bg-forest-950/80 px-2 py-1 rounded">
                {lot.auctionStatus}
              </span>
            </div>
          </div>

          <div className="p-4 space-y-3">
            <div className="flex items-baseline justify-between gap-2 text-xs text-ink-500">
              <span>
                {lot.quantityQuintals} qtl · {lot.listingType === 'bulk_lot' ? 'Bulk Lot' : 'Farm Lot'}
              </span>
              <span className="tabular-nums">{lot.bidCount} bids · {lot.interestedCount} watching</span>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-cream-200 text-xs">
              <div>
                <div className="text-ink-500">{lot.highestBidAmountInr > 0 ? t.labels.highestBid : t.labels.askingPrice}</div>
                <div className="text-base font-mono font-semibold text-forest-950 tabular-nums mt-0.5">
                  {formatInr(lot.highestBidAmountInr > 0 ? lot.highestBidAmountInr : lot.expectedTotalInr)}
                </div>
              </div>
              <div className="text-right">
                <div className="text-ink-500">{t.labels.mandiBenchmark}</div>
                <div className="text-sm font-mono font-medium text-gold-700 tabular-nums mt-0.5">
                  {lot.mandiModalPerQuintalInr > 0 ? `${formatInr(lot.mandiModalPerQuintalInr)}/qtl` : 'N/A'}
                </div>
              </div>
            </div>

            {matchReasons && matchReasons.length > 0 && (
              <p className="text-xs text-forest-800 border-t border-cream-200 pt-2">
                {matchReasons.slice(0, 2).join(' · ')}
              </p>
            )}
          </div>
        </div>

        <div className="px-4 pb-4 flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setSelectedListingId(lot.id);
              setView('auctions');
            }}
            className="flex-1 min-h-[40px] bg-forest-800 text-cream-50 text-xs font-medium rounded-lg hover:bg-forest-900 transition-colors cursor-pointer"
          >
            {lot.sellerId === profile?.uid ? 'Review Offers' : 'Open Auction & Bid'}
          </button>
          <button
            type="button"
            onClick={() => handleToggleWatch(lot)}
            aria-label={isWatched ? 'Unfollow lot' : 'Follow lot'}
            className={`min-h-[40px] px-3 rounded-lg border cursor-pointer ${
              isWatched
                ? 'bg-gold-50 border-gold-500 text-gold-700'
                : 'bg-white border-cream-300 text-ink-500 hover:bg-cream-50'
            }`}
          >
            <Bookmark className="w-4 h-4" />
          </button>
        </div>
      </article>
    );
  };

  // Loading auth gate
  if (!authReady) {
    return (
      <div className="min-h-screen bg-cream-50 flex items-center justify-center p-6">
        <div className="text-sm font-medium text-forest-900">Loading Shetkari Mitra Live Trade Network…</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-cream-50 text-ink-900 flex flex-col">
      {/* Strict 3-Zone Top Header */}
      <header className="bg-white border-b border-cream-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => {
              setSelectedListingId(null);
              setView('dashboard');
            }}
            className="text-lg font-display font-bold tracking-tight text-forest-950 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t.brand}
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-ink-700">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSelectedListingId(null);
                  setView(item.id);
                }}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                  view === item.id && !selectedListingId
                    ? 'border-forest-800 text-forest-950'
                    : 'border-transparent hover:text-forest-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            {firebaseUser ? (
              <button
                type="button"
                onClick={() => {
                  setListingPrefill(null);
                  setListingModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-forest-800 text-cream-50 text-xs font-medium rounded-lg hover:bg-forest-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                {t.actions.createListing}
              </button>
            ) : (
              <button
                type="button"
                disabled={signingIn}
                onClick={handleSignIn}
                className="px-4 py-2 bg-forest-800 text-cream-50 text-xs font-medium rounded-lg hover:bg-forest-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {signingIn ? 'Signing in…' : t.actions.signIn}
              </button>
            )}
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle menu"
              className="md:hidden p-2 text-ink-700 rounded-lg hover:bg-cream-100 cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile navigation sheet */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-cream-200 bg-white px-4 py-3 space-y-1">
            {[
              ...navItems,
              { id: 'transport' as AppView, label: 'Transport' },
              { id: 'collectives' as AppView, label: 'Collectives' },
              { id: 'inventory' as AppView, label: t.nav.inventory },
              { id: 'analytics' as AppView, label: 'Analytics' },
              { id: 'profile' as AppView, label: t.nav.profile },
              ...(isAdmin ? [{ id: 'admin' as AppView, label: t.nav.admin }] : []),
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSelectedListingId(null);
                  setView(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`block w-full text-left px-3 py-2.5 text-sm font-medium rounded-lg cursor-pointer ${
                  view === item.id ? 'bg-forest-50 text-forest-950' : 'text-ink-700'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}
      </header>

      {/* Secondary Workspace Bar (Only when signed in, below header) */}
      {firebaseUser && profile && (
        <div className="bg-cream-100 border-b border-cream-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-3 text-ink-700">
              <button type="button" onClick={() => { setSelectedListingId(null); setView('transport'); }} className={`hover:text-forest-950 cursor-pointer whitespace-nowrap ${view === 'transport' ? 'font-semibold text-forest-950' : ''}`}>
                Transport
              </button>
              <span aria-hidden="true" className="text-cream-300">·</span>
              <button type="button" onClick={() => { setSelectedListingId(null); setView('collectives'); }} className={`hover:text-forest-950 cursor-pointer whitespace-nowrap ${view === 'collectives' ? 'font-semibold text-forest-950' : ''}`}>
                Collectives
              </button>
              <span aria-hidden="true" className="text-cream-300">·</span>
              <button type="button" onClick={() => { setSelectedListingId(null); setView('inventory'); }} className={`hover:text-forest-950 cursor-pointer whitespace-nowrap ${view === 'inventory' ? 'font-semibold text-forest-950' : ''}`}>
                {t.nav.inventory}
              </button>
              <span aria-hidden="true" className="text-cream-300">·</span>
              <button type="button" onClick={() => { setSelectedListingId(null); setView('analytics'); }} className={`hover:text-forest-950 cursor-pointer whitespace-nowrap ${view === 'analytics' ? 'font-semibold text-forest-950' : ''}`}>
                Analytics
              </button>
              <span aria-hidden="true" className="text-cream-300">·</span>
              <button type="button" onClick={() => { setSelectedListingId(null); setView('profile'); }} className={`hover:text-forest-950 cursor-pointer whitespace-nowrap ${view === 'profile' ? 'font-semibold text-forest-950' : ''}`}>
                {t.nav.profile} ({verificationLabel(profile.verificationStatus)})
              </button>
              {isAdmin && (
                <>
                  <span aria-hidden="true" className="text-cream-300">·</span>
                  <button type="button" onClick={() => { setSelectedListingId(null); setView('admin'); }} className={`hover:text-forest-950 cursor-pointer whitespace-nowrap ${view === 'admin' ? 'font-semibold text-forest-950' : ''}`}>
                    {t.nav.admin}
                  </button>
                </>
              )}
              <span
                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                  connectionHealth === 'live'
                    ? 'bg-forest-50 border-forest-200 text-forest-800'
                    : connectionHealth === 'reconnecting'
                    ? 'bg-gold-50 border-gold-200 text-gold-700'
                    : 'bg-red-50 border-red-200 text-red-700'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    connectionHealth === 'live'
                      ? 'bg-forest-600'
                      : connectionHealth === 'reconnecting'
                      ? 'bg-gold-600 animate-pulse'
                      : 'bg-red-600'
                  }`}
                />
                {connectionHealth === 'live' ? 'Live' : connectionHealth === 'reconnecting' ? 'Reconnecting' : 'Offline'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-1.5 text-ink-500">
                <span>Role:</span>
                <select
                  value={profile.activeRole}
                  onChange={(e) => handleSwitchRole(e.target.value as UserRole)}
                  className="bg-white border border-cream-300 rounded px-2 py-1 text-xs text-ink-900"
                >
                  {(profile.roles.length ? profile.roles : ['farmer']).map((r) => (
                    <option key={r} value={r}>
                      {r.replace('_', ' ')}
                    </option>
                  ))}
                </select>
              </label>

              <select
                aria-label="Language"
                value={language}
                onChange={(e) => setLanguage(e.target.value as LanguageCode)}
                className="bg-white border border-cream-300 rounded px-2 py-1 text-xs text-ink-900"
              >
                <option value="en">EN</option>
                <option value="mr">मराठी</option>
                <option value="hi">हिन्दी</option>
                <option value="kn">ಕನ್ನಡ</option>
              </select>

              <button
                type="button"
                onClick={() => setNotifDrawerOpen(true)}
                className="inline-flex items-center gap-1 text-ink-700 hover:text-forest-950 cursor-pointer whitespace-nowrap"
              >
                <Bell className="w-3.5 h-3.5" />
                <span className="font-mono tabular-nums">{unreadCount}</span>
              </button>

              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-1 text-ink-500 hover:text-red-700 cursor-pointer whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" />
                {t.actions.signOut}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8 pb-24 space-y-10">
        {view === 'market' ? (
          <MarketIntelligencePanel
            observations={marketObs}
            syncMeta={marketSyncMeta}
            providers={marketProviders}
            listings={listings}
            deals={deals}
            alerts={marketAlerts}
            user={profile}
            onSignIn={() => void handleSignIn()}
            isAdmin={isAdmin}
            language={language}
            onLanguageChange={setLanguage}
            onSyncComplete={(obs, meta) => {
              setMarketObs(obs);
              setMarketSyncMeta(meta);
            }}
          />
        ) : !firebaseUser ? (
          /* Signed-Out Public Experience */
          <div className="space-y-12">
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
              <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
                <p className="text-xs font-medium text-forest-700 tracking-wide">
                  Shetkari Mitra Live Trade Network · Pan-India · 28 States &amp; 8 UTs
                </p>
                <h1 className="text-4xl sm:text-5xl font-semibold text-forest-950 leading-[1.12] tracking-tight">
                  {t.hero.title}
                </h1>
                <p className="text-base text-ink-500 leading-relaxed max-w-xl">
                  {t.hero.subtitle}
                </p>

                {authError && (
                  <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-2.5">
                    {authError}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    disabled={signingIn}
                    onClick={handleSignIn}
                    className="px-6 py-3 bg-forest-800 text-cream-50 text-sm font-medium rounded-lg hover:bg-forest-900 transition-colors cursor-pointer"
                  >
                    {signingIn ? 'Opening Google Sign-In…' : 'Sign in with Google'}
                  </button>
                  <select
                    aria-label="Language"
                    value={language}
                    onChange={(e) => setLanguage(e.target.value as LanguageCode)}
                    className="min-h-[44px] px-3 bg-white border border-cream-300 rounded-lg text-sm text-ink-900"
                  >
                    <option value="en">English</option>
                    <option value="mr">मराठी (Marathi)</option>
                    <option value="hi">हिन्दी (Hindi)</option>
                    <option value="kn">ಕನ್ನಡ (Kannada)</option>
                  </select>
                </div>
              </div>

              <div className="lg:col-span-6 relative rounded-2xl overflow-hidden min-h-[320px] bg-forest-950">
                <img
                  src={CROP_IMAGES.hero}
                  alt="Agricultural trading yard with golden grain sacks and red Nashik onions"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent flex items-end p-6">
                  <div className="text-cream-50 text-sm">
                    Farmer → Live IST Auction → Trader Inventory → Bulk RFQ → Verified Pickup
                  </div>
                </div>
              </div>
            </section>

            {/* Full-width 4-column IST Schedule Strip */}
            <section className="border-t border-b border-cream-200 py-8">
              <div className="flex flex-wrap items-baseline justify-between gap-2 mb-5">
                <h2 className="text-lg font-semibold text-forest-950">Configurable Auction Schedule (IST)</h2>
                <span className="text-xs text-ink-500">
                  {serverIstNow ? `Server clock: ${serverIstNow} IST` : 'Server-authoritative UTC/IST windows'}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                {DEFAULT_AUCTION_WINDOWS.map((win) => (
                  <div key={win.id} className="space-y-1">
                    <div className="text-sm font-semibold text-forest-950">{win.name}</div>
                    <div className="text-sm font-mono text-gold-700 tabular-nums">
                      {formatWindowSchedule(win)}
                    </div>
                    <div className="text-xs text-ink-500">
                      {win.commodities.slice(0, 4).join(', ')}
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Editorial Visual Showcase */}
            <section className="space-y-5">
              <h2 className="text-xl font-semibold text-forest-950">Core Agricultural Commodities</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {[
                  { img: CROP_IMAGES.onion, title: 'Nashik Red Onion', desc: 'Lasalgaon & Pune mandi benchmarked lots' },
                  { img: CROP_IMAGES.pomegranate, title: 'Bhagwa Pomegranate', desc: 'Export-grade ventilated crate auctions' },
                  { img: CROP_IMAGES.tomato, title: 'Firm Hybrid Tomato', desc: 'Farm pickup windows with rapid dispatch' },
                  { img: CROP_IMAGES.wheat, title: 'Sharbati Wheat', desc: 'Consolidated institutional bulk lots & RFQs' },
                ].map((c) => (
                  <div key={c.title} className="bg-white border border-cream-200 rounded-xl overflow-hidden">
                    <img src={c.img} alt={c.title} referrerPolicy="no-referrer" className="w-full h-40 object-cover" />
                    <div className="p-4 space-y-1">
                      <h3 className="text-sm font-semibold text-forest-950">{c.title}</h3>
                      <p className="text-xs text-ink-500">{c.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        ) : activeListing ? (
          <AuctionDetailPanel
            listing={activeListing}
            user={profile!}
            serverOffsetMs={serverOffsetMs}
            isOnline={isOnline}
            connectionHealth={connectionHealth}
            onBack={() => setSelectedListingId(null)}
            onDealCreated={() => {
              setSelectedListingId(null);
              setView('deals');
              showToast('Offer accepted. Digital deal confirmation and pickup pass created.');
            }}
          />
        ) : view === 'dashboard' ? (
          <div className="space-y-8">
            {/* Compact Workspace Summary */}
            <div className="bg-white border border-cream-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <h1 className="text-2xl font-semibold text-forest-950">
                  Live Trade Network — {profile?.displayName}
                </h1>
                <p className="text-sm text-ink-500">
                  Active role: {profile?.activeRole.replace('_', ' ')} · District: {profile?.district} · Server IST: {serverIstNow || 'Syncing'}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {canSeedSamples && listings.length === 0 && (
                  <button
                    type="button"
                    disabled={seeding}
                    onClick={handleSeedSamples}
                    className="px-4 py-2 text-xs font-medium border border-gold-500 text-gold-700 bg-gold-50 rounded-lg hover:bg-gold-100 cursor-pointer whitespace-nowrap"
                  >
                    {seeding ? 'Loading…' : t.actions.seedTestLots}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setListingPrefill(null);
                    setListingModalOpen(true);
                  }}
                  className="px-4 py-2 text-xs font-medium bg-forest-800 text-cream-50 rounded-lg hover:bg-forest-900 cursor-pointer whitespace-nowrap"
                >
                  {t.actions.createListing}
                </button>
              </div>
            </div>

            {/* 4-column genuine metrics row */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 border-t border-b border-cream-200 py-5">
              <div>
                <div className="text-xs text-ink-500">Open Live Auctions</div>
                <div className="text-2xl font-mono font-semibold text-forest-950 tabular-nums mt-1">{openAuctions.length}</div>
              </div>
              <div>
                <div className="text-xs text-ink-500">Institutional Bulk Lots</div>
                <div className="text-2xl font-mono font-semibold text-forest-950 tabular-nums mt-1">{bulkLots.length}</div>
              </div>
              <div>
                <div className="text-xs text-ink-500">Open RFQs</div>
                <div className="text-2xl font-mono font-semibold text-forest-950 tabular-nums mt-1">
                  {rfqs.filter((r) => r.status === 'OPEN').length}
                </div>
              </div>
              <div>
                <div className="text-xs text-ink-500">Your Active Deals</div>
                <div className="text-2xl font-mono font-semibold text-forest-950 tabular-nums mt-1">{deals.length}</div>
              </div>
            </div>

            {/* Recommended Deals (Deterministic Matching Engine) */}
            {recommendedDeals.length > 0 && (
              <section className="space-y-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-semibold text-forest-950">{t.labels.recommended}</h2>
                    <p className="text-xs text-ink-500">
                      Matched deterministically against your district, crop, grade, quantity, and budget preferences.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setView('profile')}
                    className="text-xs font-medium text-forest-800 hover:underline cursor-pointer"
                  >
                    Edit Preferences
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                  {recommendedDeals.map((item) => renderListingCard(item.listing, item.match.reasons))}
                </div>
              </section>
            )}

            {/* Live Lots Board */}
            <section className="space-y-4">
              <h2 className="text-lg font-semibold text-forest-950">All Active & Scheduled Lots</h2>
              {listings.length === 0 ? (
                <div className="bg-white border border-cream-200 rounded-xl p-10 text-center space-y-4">
                  <p className="text-sm text-ink-500 max-w-md mx-auto">{t.labels.noListings}</p>
                  <div className="flex justify-center gap-3">
                    {canSeedSamples && (
                      <button
                        type="button"
                        disabled={seeding}
                        onClick={handleSeedSamples}
                        className="px-4 py-2 text-xs font-medium border border-gold-500 text-gold-700 bg-gold-50 rounded-lg hover:bg-gold-100 cursor-pointer"
                      >
                        {t.actions.seedTestLots}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setListingModalOpen(true)}
                      className="px-4 py-2 text-xs font-medium bg-forest-800 text-cream-50 rounded-lg hover:bg-forest-900 cursor-pointer"
                    >
                      {t.actions.createListing}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                  {listings.slice(0, 8).map((lot) => renderListingCard(lot))}
                </div>
              )}
            </section>
          </div>
        ) : view === 'auctions' || view === 'bulk' ? (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="text-xl font-semibold text-forest-950">
                  {view === 'bulk' ? 'Institutional Bulk Lot Marketplace' : 'Live & Scheduled Crop Auctions'}
                </h1>
                <p className="text-xs text-ink-500">
                  Server-controlled trading windows · External mandi benchmarks separated from live bids.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search crop, district, or state…"
                  className="min-h-[38px] px-3 bg-white border border-cream-300 rounded-lg text-sm"
                />
                <div className="flex items-center gap-1 p-1 bg-cream-100 rounded-lg">
                  {(['all', 'vegetables', 'fruits', 'grains'] as const).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategoryFilter(cat)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize cursor-pointer whitespace-nowrap ${
                        categoryFilter === cat ? 'bg-white text-forest-950 shadow-sm' : 'text-ink-500 hover:text-ink-900'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Pan-India Discovery Scope Filter Bar */}
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all_india', label: 'All India' },
                  { id: 'state', label: `My State (${profile?.state || 'Maharashtra'})` },
                  { id: 'district', label: `My District (${profile?.district || 'Nashik'})` },
                  { id: 'nearby', label: 'Nearby ≤200 km' },
                  { id: 'interstate', label: 'Interstate' },
                ] as { id: DiscoveryScope; label: string }[]
              ).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setDiscoveryScope(s.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer whitespace-nowrap transition-colors ${
                    discoveryScope === s.id
                      ? 'bg-forest-800 border-forest-800 text-cream-50'
                      : 'bg-white border-cream-200 text-ink-700 hover:bg-cream-50'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>

            {filteredListings.length === 0 ? (
              <div className="bg-white border border-cream-200 rounded-xl p-10 text-center space-y-3">
                <p className="text-sm text-ink-500">No matching crop lots found.</p>
                {canSeedSamples && listings.length === 0 && (
                  <button
                    type="button"
                    disabled={seeding}
                    onClick={handleSeedSamples}
                    className="px-4 py-2 text-xs font-medium border border-gold-500 text-gold-700 bg-gold-50 rounded-lg cursor-pointer"
                  >
                    {t.actions.seedTestLots}
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                {filteredListings.map((lot) => renderListingCard(lot))}
              </div>
            )}
          </div>
        ) : view === 'rfq' ? (
          <InstitutionalRfqPanel rfqs={rfqs} user={profile!} />
        ) : view === 'deals' ? (
          <DealsPanel deals={deals} user={profile!} onAddToInventory={handleAddDealToInventory} />
        ) : view === 'transport' ? (
          <TransportPanel user={profile!} language={language} requests={transportRequests} />
        ) : view === 'collectives' ? (
          <CollectiveSellingPanel
            user={profile!}
            pools={collectivePools}
            onListingCreated={(id) => {
              showToast('Collective farmer pool published as a live auction lot.');
              setSelectedListingId(id);
              setView('auctions');
            }}
          />
        ) : view === 'inventory' ? (
          <InventoryAndBulkPanel
            batches={batches}
            user={profile!}
            onBulkLotPublished={(id) => {
              showToast('Bulk lot published atomically from unreserved inventory.');
              setSelectedListingId(id);
              setView('auctions');
            }}
          />
        ) : view === 'analytics' ? (
          <AnalyticsPanel
            user={profile!}
            isAdmin={isAdmin}
            listings={listings}
            deals={deals}
            batches={batches}
            rfqs={rfqs}
            disputes={disputes}
            marketSyncMeta={marketSyncMeta}
          />
        ) : view === 'admin' ? (
          <AdminDashboard
            isAdmin={isAdmin}
            windows={windows}
            directory={directory}
            disputes={disputes}
            auditLogs={auditLogs}
            config={platformConfig}
          />
        ) : (
          profile && (
            <ProfileEditor
              profile={profile}
              onSaved={(updated) => {
                setProfile(updated);
                setLanguage(updated.language);
              }}
            />
          )
        )}
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-cream-200 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 flex flex-wrap items-center justify-between gap-3 text-xs text-ink-500">
          <span>
            Shetkari Mitra Live Trade Network · Environment: {import.meta.env.DEV ? 'Development' : 'Production'}
          </span>
          <span>All monetization, live payments, and third-party SMS/WhatsApp adapters remain off by default.</span>
        </div>
      </footer>

      {/* Notifications Drawer */}
      <NotificationCenter
        open={notifDrawerOpen}
        onClose={() => setNotifDrawerOpen(false)}
        notifications={notifications}
        unreadCount={unreadCount}
        user={profile}
        onMarkAllRead={markAllRead}
        onSelectNotification={(n) => {
          setNotifDrawerOpen(false);
          if (n.targetView === 'auctions' && n.targetId) {
            setSelectedListingId(n.targetId);
          }
          setView(n.targetView);
          if (!n.read) {
            void updateDoc(doc(db, 'notifications', n.id), { read: true });
          }
        }}
      />

      {/* Listing Modal */}
      {profile && (
        <ListingFormModal
          open={listingModalOpen}
          onClose={() => setListingModalOpen(false)}
          user={profile}
          windows={windows}
          observations={marketObs}
          prefill={listingPrefill}
          onCreated={(id) => {
            showToast('Crop lot published to the Live Trade Network.');
            setSelectedListingId(id);
            setView('auctions');
          }}
        />
      )}

      {/* Floating Crop Talk Assistant */}
      <CropTalkAssistant
        language={language}
        user={profile}
        openAuctionCount={openAuctions.length}
        unreadNotifications={unreadCount}
        dealsCount={deals.length}
        inventoryCount={batches.length}
        onNavigate={(target) => {
          setSelectedListingId(null);
          setView(target);
        }}
        onPrefillListing={(draft) => {
          if (!firebaseUser) {
            void handleSignIn();
            return;
          }
          setListingPrefill(draft);
          setListingModalOpen(true);
        }}
      />

      {/* Toast Feedback */}
      {toast && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 bg-forest-950 text-cream-50 text-xs font-medium px-4 py-2.5 rounded-lg shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}
