import { useEffect, useMemo, useState } from 'react';
import { Users, CheckSquare } from 'lucide-react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase.ts';
import { ALL_STATE_NAMES, getDistrictsForState } from '../lib/indiaGeo.ts';
import { formatInr, getCropImage } from '../lib/domain.ts';
import type { CollectivePool, CropGrade, PoolContribution, UserProfile } from '../lib/types.ts';

interface CollectiveSellingPanelProps {
  user: UserProfile;
  pools: CollectivePool[];
  onListingCreated: (listingId: string) => void;
}

export function CollectiveSellingPanel({ user, pools, onListingCreated }: CollectiveSellingPanelProps) {
  const [selectedId, setSelectedId] = useState<string | null>(pools[0]?.id ?? null);
  const [contributions, setContributions] = useState<PoolContribution[]>([]);
  const [showCreate, setShowCreate] = useState(false);

  // Create pool form
  const [title, setTitle] = useState('Lasalgaon Smallholder Onion Pool');
  const [commodity, setCommodity] = useState('Onion');
  const [variety, setVariety] = useState('Red Nashik');
  const [grade, setGrade] = useState<CropGrade>('A');
  const [stateName, setStateName] = useState(user.state || 'Maharashtra');
  const [district, setDistrict] = useState(user.district || 'Nashik');
  const [collectionPoint, setCollectionPoint] = useState('Village FPO Weighing Shed');
  const [targetQty, setTargetQty] = useState('150');
  const [expectedRate, setExpectedRate] = useState('2100');

  // Contribute form
  const [contribQty, setContribQty] = useState('15');
  const [contribVillage, setContribVillage] = useState(user.village || '');
  const [consentChecked, setConsentChecked] = useState(false);

  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const districts = useMemo(() => getDistrictsForState(stateName), [stateName]);
  const activePool = pools.find((p) => p.id === selectedId) ?? pools[0] ?? null;
  const isOrganizer = activePool ? activePool.organizerId === user.uid : false;

  useEffect(() => {
    if (!activePool) {
      setContributions([]);
      return;
    }
    const q = query(collection(db, 'collectivePools', activePool.id, 'contributions'), limit(50));
    const unsub = onSnapshot(
      q,
      (snap) => setContributions(snap.docs.map((d) => d.data() as PoolContribution)),
      (err) => console.warn('pool contributions:', err.message)
    );
    return unsub;
  }, [activePool?.id]);

  const handleCreatePool = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMsg('');
    const target = Number(targetQty);
    if (!target || target <= 0) return setError('Target quantity must be positive.');
    const poolId = `cpl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setBusy(true);
    try {
      await setDoc(doc(db, 'collectivePools', poolId), {
        id: poolId,
        organizerId: user.uid,
        organizerName: user.businessName || user.displayName,
        title: title.trim().slice(0, 120),
        commodity: commodity.trim().slice(0, 80),
        variety: variety.trim().slice(0, 80),
        grade,
        state: stateName,
        district,
        collectionPoint: collectionPoint.trim().slice(0, 140),
        targetQuintals: target,
        committedQuintals: 0,
        memberCount: 0,
        expectedPerQuintalInr: Math.max(0, Number(expectedRate) || 0),
        status: 'FORMING',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setSelectedId(poolId);
      setShowCreate(false);
      setMsg('Farmer collective pool created. Farmers can now join with explicit consent.');
    } catch (err) {
      setError('Could not create collective pool.');
      handleFirestoreError(err, OperationType.CREATE, `collectivePools/${poolId}`);
    } finally {
      setBusy(false);
    }
  };

  const handleContribute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePool) return;
    setError('');
    setMsg('');
    if (!consentChecked) return setError('You must give explicit consent before committing your crop quantity.');
    const qty = Number(contribQty);
    if (!qty || qty <= 0) return setError('Enter valid quantity in quintals.');
    const contribId = `cnt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setBusy(true);
    try {
      await runTransaction(db, async (tx) => {
        const ref = doc(db, 'collectivePools', activePool.id);
        const snap = await tx.get(ref);
        if (!snap.exists()) throw new Error('Pool not found.');
        const cur = snap.data() as CollectivePool;
        if (!['FORMING', 'READY'].includes(cur.status)) {
          throw new Error('This pool is already listed or closed.');
        }
        const nextCommitted = Number((cur.committedQuintals + qty).toFixed(2));
        const sharePct = Number(((qty / nextCommitted) * 100).toFixed(2));
        tx.set(doc(db, 'collectivePools', activePool.id, 'contributions', contribId), {
          id: contribId,
          poolId: activePool.id,
          farmerId: user.uid,
          farmerName: user.displayName,
          quantityQuintals: qty,
          village: contribVillage.trim().slice(0, 80) || cur.district,
          consentGiven: true,
          sharePct,
          createdAt: serverTimestamp(),
        });
        tx.update(ref, {
          committedQuintals: nextCommitted,
          memberCount: (cur.memberCount || 0) + 1,
          status: nextCommitted >= cur.targetQuintals ? 'READY' : 'FORMING',
          updatedAt: serverTimestamp(),
        });
      });
      setConsentChecked(false);
      setMsg(`Committed ${qty} qtl to ${activePool.title} with recorded consent.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to commit quantity.');
    } finally {
      setBusy(false);
    }
  };

  const handlePublishCollectiveAuction = async () => {
    if (!activePool || !isOrganizer || activePool.committedQuintals <= 0) return;
    setError('');
    setMsg('');
    const listingId = `col-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const totalVal = Math.round(activePool.committedQuintals * Math.max(100, activePool.expectedPerQuintalInr));
    setBusy(true);
    try {
      await runTransaction(db, async (tx) => {
        const ref = doc(db, 'collectivePools', activePool.id);
        const snap = await tx.get(ref);
        if (!snap.exists()) throw new Error('Pool missing.');
        const cur = snap.data() as CollectivePool;
        if (cur.publishedListingId) throw new Error('Pool already published to auction.');

        tx.set(doc(db, 'listings', listingId), {
          id: listingId,
          sellerId: user.uid,
          sellerName: `${cur.organizerName} (Collective: ${cur.memberCount} farmers)`,
          sellerState: cur.state,
          sellerDistrict: cur.district,
          sellerVillage: cur.collectionPoint,
          sellerVerificationStatus: user.verificationStatus,
          listingType: 'collective_lot',
          sourceCollectivePoolId: cur.id,
          commodity: cur.commodity,
          category: 'vegetables',
          variety: cur.variety,
          grade: cur.grade,
          quantityValue: cur.committedQuintals,
          quantityUnit: 'quintal',
          quantityKg: cur.committedQuintals * 100,
          quantityQuintals: cur.committedQuintals,
          expectedTotalInr: totalVal,
          expectedPerQuintalInr: Math.round(totalVal / cur.committedQuintals),
          minimumAcceptableInr: Math.round(totalVal * 0.92),
          harvestDate: new Date().toISOString().slice(0, 10),
          availabilityDate: new Date().toISOString().slice(0, 10),
          deliveryMode: 'farm_pickup',
          qualityNotes: `Consent-gated collective pool (${cur.memberCount} members) at ${cur.collectionPoint}. Individual proceeds split proportionally by weight.`,
          packagingDetails: 'Graded 50kg sacks at common collection shed',
          paymentPreference: 'within_48h',
          imageUrl: getCropImage(cur.commodity),
          auctionWindowId: 'win-institutional',
          auctionStatus: 'OPEN',
          auctionType: 'forward',
          opensAtIso: new Date(Date.now() - 60000).toISOString(),
          closesAtIso: new Date(Date.now() + 2 * 3600000).toISOString(),
          antiSnipingExtensions: 0,
          minBidIncrementInr: 1000,
          highestBidAmountInr: 0,
          bidCount: 0,
          interestedCount: 0,
          mandiModalPerQuintalInr: 0,
          mandiMarketName: 'Collective Farm Pool',
          mandiObservationDate: new Date().toISOString().slice(0, 10),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        tx.update(ref, {
          status: 'LISTED',
          publishedListingId: listingId,
          updatedAt: serverTimestamp(),
        });
      });
      onListingCreated(listingId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to publish collective lot.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-forest-950 flex items-center gap-2">
            <Users className="w-5 h-5 text-forest-700" />
            Farmer Collective & FPO Group Selling
          </h1>
          <p className="text-xs text-ink-500 mt-0.5">
            Combine compatible smallholder lots into larger commercial offers with explicit member consent and transparent weight-share proceeds split.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate((v) => !v)}
          className="px-4 py-2 bg-forest-800 text-cream-50 text-xs font-medium rounded-lg hover:bg-forest-900 cursor-pointer whitespace-nowrap"
        >
          {showCreate ? 'Close Form' : 'Start Collective Pool'}
        </button>
      </div>

      {showCreate && (
        <form onSubmit={handleCreatePool} className="bg-white border border-cream-200 rounded-xl p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-sm">
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Pool title" className="min-h-[40px] px-3 border border-cream-300 rounded-lg sm:col-span-2" required />
            <input value={commodity} onChange={(e) => setCommodity(e.target.value)} placeholder="Commodity" className="min-h-[40px] px-3 border border-cream-300 rounded-lg" required />
            <input value={variety} onChange={(e) => setVariety(e.target.value)} placeholder="Variety" className="min-h-[40px] px-3 border border-cream-300 rounded-lg" />
            <select value={grade} onChange={(e) => setGrade(e.target.value as CropGrade)} className="min-h-[40px] px-3 border border-cream-300 rounded-lg bg-white">
              <option value="A+">Grade A+</option>
              <option value="A">Grade A</option>
              <option value="B">Grade B</option>
              <option value="FAQ">FAQ</option>
            </select>
            <select
              value={stateName}
              onChange={(e) => {
                setStateName(e.target.value);
                const d = getDistrictsForState(e.target.value);
                if (d[0]) setDistrict(d[0].name);
              }}
              className="min-h-[40px] px-3 border border-cream-300 rounded-lg bg-white"
            >
              {ALL_STATE_NAMES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
            <select value={district} onChange={(e) => setDistrict(e.target.value)} className="min-h-[40px] px-3 border border-cream-300 rounded-lg bg-white">
              {districts.map((d) => <option key={d.code} value={d.name}>{d.name}</option>)}
            </select>
            <input type="number" min="1" value={targetQty} onChange={(e) => setTargetQty(e.target.value)} placeholder="Target qtl" className="min-h-[40px] px-3 border border-cream-300 rounded-lg font-mono tabular-nums" required />
            <input type="number" min="1" value={expectedRate} onChange={(e) => setExpectedRate(e.target.value)} placeholder="Target ₹/qtl" className="min-h-[40px] px-3 border border-cream-300 rounded-lg font-mono tabular-nums" />
            <input value={collectionPoint} onChange={(e) => setCollectionPoint(e.target.value)} placeholder="Common collection shed" className="min-h-[40px] px-3 border border-cream-300 rounded-lg sm:col-span-2" required />
          </div>
          <div className="flex justify-end">
            <button type="submit" disabled={busy} className="px-5 py-2 bg-forest-800 text-cream-50 text-xs font-medium rounded-lg cursor-pointer">
              Create Pool
            </button>
          </div>
        </form>
      )}

      {error && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-2.5">{error}</div>}
      {msg && <div className="text-sm text-forest-900 bg-forest-50 border border-forest-200 rounded-lg px-4 py-2.5">{msg}</div>}

      {pools.length === 0 ? (
        <div className="bg-white border border-cream-200 rounded-xl p-10 text-center text-sm text-ink-500">
          No collective selling pools yet. Start one above so nearby farmers growing the same crop can aggregate their volume.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 space-y-2.5">
            {pools.map((p) => {
              const pct = Math.min(100, Math.round((p.committedQuintals / Math.max(1, p.targetQuintals)) * 100));
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedId(p.id)}
                  className={`w-full text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                    activePool?.id === p.id ? 'bg-forest-50 border-forest-700' : 'bg-white border-cream-200 hover:bg-cream-50'
                  }`}
                >
                  <div className="flex justify-between gap-2 text-sm font-semibold text-forest-950">
                    <span>{p.title}</span>
                    <span className="font-mono text-xs text-gold-700">{p.status}</span>
                  </div>
                  <div className="text-xs text-ink-500 mt-1">
                    {p.commodity} Grade {p.grade} · {p.district}, {p.state}
                  </div>
                  <div className="mt-2 h-1.5 bg-cream-200 rounded-full overflow-hidden">
                    <div className="h-full bg-forest-700" style={{ width: `${pct}%` }} />
                  </div>
                  <div className="text-xs font-mono text-ink-600 mt-1 tabular-nums">
                    {p.committedQuintals} / {p.targetQuintals} qtl ({pct}%) · {p.memberCount} farmers
                  </div>
                </button>
              );
            })}
          </div>

          {activePool && (
            <div className="lg:col-span-7 bg-white border border-cream-200 rounded-xl p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-cream-200 pb-4">
                <div>
                  <h3 className="text-base font-semibold text-forest-950">{activePool.title}</h3>
                  <p className="text-xs text-ink-500 mt-0.5">
                    {activePool.commodity} ({activePool.variety}) · Grade {activePool.grade} · Collection: {activePool.collectionPoint}
                  </p>
                </div>
                {isOrganizer && ['FORMING', 'READY'].includes(activePool.status) && activePool.committedQuintals > 0 && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handlePublishCollectiveAuction}
                    className="px-4 py-2 bg-forest-800 text-cream-50 text-xs font-medium rounded-lg hover:bg-forest-900 cursor-pointer whitespace-nowrap"
                  >
                    Publish Collective Auction
                  </button>
                )}
              </div>

              {['FORMING', 'READY'].includes(activePool.status) && (
                <form onSubmit={handleContribute} className="bg-cream-50 border border-cream-200 rounded-lg p-4 space-y-3">
                  <div className="text-xs font-semibold text-forest-950">Contribute Your Lot (Explicit Consent Required)</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input type="number" step="0.5" min="0.5" value={contribQty} onChange={(e) => setContribQty(e.target.value)} placeholder="Your quantity (qtl)" className="min-h-[38px] px-3 border border-cream-300 rounded-lg text-sm font-mono tabular-nums bg-white" required />
                    <input value={contribVillage} onChange={(e) => setContribVillage(e.target.value)} placeholder="Your village" className="min-h-[38px] px-3 border border-cream-300 rounded-lg text-sm bg-white" />
                  </div>
                  <label className="flex items-start gap-2 text-xs text-ink-700 cursor-pointer">
                    <input type="checkbox" checked={consentChecked} onChange={(e) => setConsentChecked(e.target.checked)} className="mt-0.5 accent-forest-800" />
                    <span>I explicitly consent to commit this unallocated quantity to this collective pool for joint sale and proportional proceeds split.</span>
                  </label>
                  <button type="submit" disabled={busy || !consentChecked} className="inline-flex items-center gap-1.5 px-4 py-2 bg-forest-800 text-cream-50 text-xs font-medium rounded-lg disabled:opacity-50 cursor-pointer">
                    <CheckSquare className="w-3.5 h-3.5" />
                    Commit with Consent
                  </button>
                </form>
              )}

              <div className="space-y-2">
                <div className="text-xs font-semibold text-ink-700">Member Ownership & Transparent Proceeds Share</div>
                {contributions.length === 0 ? (
                  <p className="text-xs text-ink-500 py-3">No farmers have contributed yet.</p>
                ) : (
                  <div className="divide-y divide-cream-200 text-xs">
                    {contributions.map((c) => {
                      const sharePct =
                        activePool.committedQuintals > 0
                          ? (c.quantityQuintals / activePool.committedQuintals) * 100
                          : c.sharePct;
                      const estShare = Math.round(c.quantityQuintals * (activePool.expectedPerQuintalInr || 0));
                      return (
                        <div key={c.id} className="py-2.5 flex justify-between items-center gap-2">
                          <div>
                            <div className="font-semibold text-forest-950">{c.farmerName} ({c.village})</div>
                            <div className="text-ink-500">Consent recorded · {c.quantityQuintals} qtl ({sharePct.toFixed(1)}% share)</div>
                          </div>
                          <div className="font-mono font-semibold text-forest-900 tabular-nums">
                            Est. {formatInr(estShare)}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
