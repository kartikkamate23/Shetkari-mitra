import { useEffect, useMemo, useState } from 'react';
import { Truck, CheckCircle2, MapPin, ShieldCheck } from 'lucide-react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase.ts';
import { ALL_STATE_NAMES, estimateInterDistrictDistanceKm, getDistrictsForState } from '../lib/indiaGeo.ts';
import { DEFAULT_DIESEL_PRICE_INR, evaluateAllVehicles, localizeVehicleLabel } from '../lib/marketEngine.ts';
import { formatInr } from '../lib/domain.ts';
import type { LanguageCode, TransportQuote, TransportRequest, UserProfile } from '../lib/types.ts';

interface TransportPanelProps {
  user: UserProfile;
  language: LanguageCode;
  requests: TransportRequest[];
}

export function TransportPanel({ user, language, requests }: TransportPanelProps) {
  const [selectedId, setSelectedId] = useState<string | null>(requests[0]?.id ?? null);
  const [quotes, setQuotes] = useState<TransportQuote[]>([]);
  const [showCreate, setShowCreate] = useState(false);

  // Create form state
  const [commodity, setCommodity] = useState('Onion');
  const [qtyQuintals, setQtyQuintals] = useState('35');
  const [originState, setOriginState] = useState(user.state || 'Maharashtra');
  const [originDistrict, setOriginDistrict] = useState(user.district || 'Nashik');
  const [destState, setDestState] = useState('Maharashtra');
  const [destDistrict, setDestDistrict] = useState('Pune');
  const [pickupDate, setPickupDate] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('Farm-gate crate loading required');

  // Quote form state
  const [quoteCost, setQuoteCost] = useState('');
  const [quoteVehicle, setQuoteVehicle] = useState('Tata 407 / LCV');
  const [quoteHours, setQuoteHours] = useState('8');
  const [quoteNotes, setQuoteNotes] = useState('Confirmed commercial permit, GPS only with driver consent');

  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const originDistricts = useMemo(() => getDistrictsForState(originState), [originState]);
  const destDistricts = useMemo(() => getDistrictsForState(destState), [destState]);

  const routeEst = useMemo(
    () => estimateInterDistrictDistanceKm(originDistrict, originState, destDistrict, destState),
    [originDistrict, originState, destDistrict, destState]
  );

  const vehicleEval = useMemo(() => {
    const km = routeEst.km ?? 100;
    const qty = Math.max(0.5, Number(qtyQuintals) || 10);
    return evaluateAllVehicles(qty, km, DEFAULT_DIESEL_PRICE_INR, 'round_trip');
  }, [qtyQuintals, routeEst.km]);

  const activeReq = requests.find((r) => r.id === selectedId) ?? requests[0] ?? null;
  const isOwner = activeReq ? activeReq.requesterId === user.uid : false;

  useEffect(() => {
    if (!activeReq) {
      setQuotes([]);
      return;
    }
    const q = query(
      collection(db, 'transportRequests', activeReq.id, 'quotes'),
      orderBy('quotedCostInr', 'asc'),
      limit(20)
    );
    const unsub = onSnapshot(
      q,
      (snap) => setQuotes(snap.docs.map((d) => d.data() as TransportQuote)),
      (err) => console.warn('transport quotes scoped:', err.message)
    );
    return unsub;
  }, [activeReq?.id]);

  const handleCreateRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMsg('');
    const qty = Number(qtyQuintals);
    if (!qty || qty <= 0) return setError('Enter valid cargo weight in quintals.');
    const reqId = `trq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const best = vehicleEval.recommended;
    setBusy(true);
    try {
      await setDoc(doc(db, 'transportRequests', reqId), {
        id: reqId,
        requesterId: user.uid,
        requesterName: user.businessName || user.displayName,
        commodity: commodity.trim().slice(0, 80),
        quantityQuintals: qty,
        originState,
        originDistrict,
        destinationState: destState,
        destinationDistrict: destDistrict,
        estimatedDistanceKm: routeEst.km ?? 0,
        recommendedVehicleId: best.vehicle.id,
        recommendedVehicleLabel: localizeVehicleLabel(best.vehicle, 'en'),
        estimatedCostInr: best.roundTripCost,
        preferredPickupDate: pickupDate,
        notes: notes.trim().slice(0, 260),
        status: 'REQUESTED',
        quoteCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setSelectedId(reqId);
      setShowCreate(false);
      setMsg('Transport request published. Logistics providers can now submit quotes.');
    } catch (err) {
      setError('Could not publish transport request.');
      handleFirestoreError(err, OperationType.CREATE, `transportRequests/${reqId}`);
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeReq) return;
    setError('');
    setMsg('');
    const cost = Math.round(Number(quoteCost) || 0);
    if (cost <= 0) return setError('Enter a valid freight quote amount.');
    const quoteId = `tqt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setBusy(true);
    try {
      await runTransaction(db, async (tx) => {
        const ref = doc(db, 'transportRequests', activeReq.id);
        const snap = await tx.get(ref);
        if (!snap.exists()) throw new Error('Request not found.');
        const cur = snap.data() as TransportRequest;
        if (!['REQUESTED', 'QUOTED'].includes(cur.status)) {
          throw new Error('Request is already booked.');
        }
        tx.set(doc(db, 'transportRequests', activeReq.id, 'quotes', quoteId), {
          id: quoteId,
          requestId: activeReq.id,
          providerId: user.uid,
          providerName: user.businessName || user.displayName,
          vehicleLabel: quoteVehicle.trim().slice(0, 100),
          quotedCostInr: cost,
          estimatedHours: Math.max(1, Number(quoteHours) || 6),
          notes: quoteNotes.trim().slice(0, 220),
          status: 'SUBMITTED',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        tx.update(ref, {
          status: 'QUOTED',
          quoteCount: (cur.quoteCount || 0) + 1,
          updatedAt: serverTimestamp(),
        });
      });
      setQuoteCost('');
      setMsg('Transport quote submitted.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit quote.');
    } finally {
      setBusy(false);
    }
  };

  const handleAcceptQuote = async (quote: TransportQuote) => {
    if (!activeReq || !isOwner) return;
    setError('');
    setMsg('');
    setBusy(true);
    try {
      await updateDoc(doc(db, 'transportRequests', activeReq.id, 'quotes', quote.id), {
        status: 'ACCEPTED',
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'transportRequests', activeReq.id), {
        status: 'BOOKED',
        acceptedQuoteId: quote.id,
        acceptedProviderId: quote.providerId,
        acceptedProviderName: quote.providerName,
        updatedAt: serverTimestamp(),
      });
      setMsg(`Booked ${quote.providerName} at ${formatInr(quote.quotedCostInr)}.`);
    } catch (err) {
      setError('Could not accept quote.');
      handleFirestoreError(err, OperationType.UPDATE, `transportRequests/${activeReq.id}`);
    } finally {
      setBusy(false);
    }
  };

  const handleAdvanceStatus = async (next: 'IN_TRANSIT' | 'DELIVERED') => {
    if (!activeReq) return;
    setBusy(true);
    try {
      await updateDoc(doc(db, 'transportRequests', activeReq.id), {
        status: next,
        updatedAt: serverTimestamp(),
      });
      setMsg(`Shipment milestone updated to ${next}.`);
    } catch (err) {
      setError('Could not update milestone.');
      handleFirestoreError(err, OperationType.UPDATE, `transportRequests/${activeReq.id}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-forest-950 flex items-center gap-2">
            <Truck className="w-5 h-5 text-forest-700" />
            Pan-India Smart Transport & Logistics
          </h1>
          <p className="text-xs text-ink-500 mt-0.5">
            Exact split-leg (Going vs Return) vehicle sizing with no overloading. Live GPS is strictly consent-based and never simulated.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate((v) => !v)}
          className="px-4 py-2 bg-forest-800 text-cream-50 text-xs font-medium rounded-lg hover:bg-forest-900 cursor-pointer whitespace-nowrap"
        >
          {showCreate ? 'Close Form' : 'Request Transport'}
        </button>
      </div>

      {showCreate && (
        <form onSubmit={handleCreateRequest} className="bg-white border border-cream-200 rounded-xl p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-sm">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-ink-700">Commodity</span>
              <input value={commodity} onChange={(e) => setCommodity(e.target.value)} className="w-full min-h-[40px] px-3 border border-cream-300 rounded-lg" required />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-ink-700">Cargo Weight (Quintals)</span>
              <input type="number" step="0.5" min="0.5" value={qtyQuintals} onChange={(e) => setQtyQuintals(e.target.value)} className="w-full min-h-[40px] px-3 border border-cream-300 rounded-lg font-mono tabular-nums" required />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-ink-700">Origin State</span>
              <select
                value={originState}
                onChange={(e) => {
                  const s = e.target.value;
                  setOriginState(s);
                  const d = getDistrictsForState(s);
                  if (d[0]) setOriginDistrict(d[0].name);
                }}
                className="w-full min-h-[40px] px-3 border border-cream-300 rounded-lg bg-white"
              >
                {ALL_STATE_NAMES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-ink-700">Origin District</span>
              <select value={originDistrict} onChange={(e) => setOriginDistrict(e.target.value)} className="w-full min-h-[40px] px-3 border border-cream-300 rounded-lg bg-white">
                {originDistricts.map((d) => <option key={d.code} value={d.name}>{d.name}</option>)}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-ink-700">Destination State</span>
              <select
                value={destState}
                onChange={(e) => {
                  const s = e.target.value;
                  setDestState(s);
                  const d = getDistrictsForState(s);
                  if (d[0]) setDestDistrict(d[0].name);
                }}
                className="w-full min-h-[40px] px-3 border border-cream-300 rounded-lg bg-white"
              >
                {ALL_STATE_NAMES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-ink-700">Destination District</span>
              <select value={destDistrict} onChange={(e) => setDestDistrict(e.target.value)} className="w-full min-h-[40px] px-3 border border-cream-300 rounded-lg bg-white">
                {destDistricts.map((d) => <option key={d.code} value={d.name}>{d.name}</option>)}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-ink-700">Pickup Date</span>
              <input type="date" value={pickupDate} onChange={(e) => setPickupDate(e.target.value)} className="w-full min-h-[40px] px-3 border border-cream-300 rounded-lg" />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-ink-700">Handling Notes</span>
              <input value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full min-h-[40px] px-3 border border-cream-300 rounded-lg" />
            </label>
          </div>

          <div className="bg-cream-50 border border-cream-200 rounded-lg p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
            <div>
              <div className="text-ink-500">Est. One-Way Distance</div>
              <div className="font-mono font-semibold text-forest-950 tabular-nums mt-0.5">
                {routeEst.km !== null ? `${routeEst.km} km` : 'Manual route'} {routeEst.isInterstate ? '(Interstate)' : ''}
              </div>
            </div>
            <div>
              <div className="text-ink-500">Recommended Vehicle</div>
              <div className="font-semibold text-forest-950 mt-0.5">
                {vehicleEval.recommended.tripsRequired}× {localizeVehicleLabel(vehicleEval.recommended.vehicle, language, true)}
              </div>
            </div>
            <div>
              <div className="text-ink-500">Going Leg (Loaded)</div>
              <div className="font-mono font-semibold text-ink-900 tabular-nums mt-0.5">
                {formatInr(vehicleEval.recommended.oneWayCost)}
              </div>
            </div>
            <div>
              <div className="text-ink-500">Return Leg (Empty) / Total</div>
              <div className="font-mono font-semibold text-gold-700 tabular-nums mt-0.5">
                {formatInr(vehicleEval.recommended.returnCost)} / {formatInr(vehicleEval.recommended.roundTripCost)}
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <button type="submit" disabled={busy} className="px-5 py-2 bg-forest-800 text-cream-50 text-xs font-medium rounded-lg hover:bg-forest-900 cursor-pointer">
              {busy ? 'Publishing…' : 'Publish Transport Request'}
            </button>
          </div>
        </form>
      )}

      {error && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-2.5">{error}</div>}
      {msg && <div className="text-sm text-forest-900 bg-forest-50 border border-forest-200 rounded-lg px-4 py-2.5">{msg}</div>}

      {requests.length === 0 ? (
        <div className="bg-white border border-cream-200 rounded-xl p-10 text-center text-sm text-ink-500">
          No active transport requests yet. Create one above to calculate exact vehicle load sizing and invite carrier quotes.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 space-y-2.5">
            {requests.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setSelectedId(r.id)}
                className={`w-full text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                  activeReq?.id === r.id ? 'bg-forest-50 border-forest-700' : 'bg-white border-cream-200 hover:bg-cream-50'
                }`}
              >
                <div className="flex justify-between gap-2 text-sm font-semibold text-forest-950">
                  <span>{r.commodity} · {r.quantityQuintals} qtl</span>
                  <span className="font-mono text-xs text-gold-700">{r.status}</span>
                </div>
                <div className="text-xs text-ink-500 mt-1 flex items-center gap-1">
                  <MapPin className="w-3 h-3" />
                  {r.originDistrict}, {r.originState} → {r.destinationDistrict}, {r.destinationState}
                </div>
                <div className="text-xs text-ink-400 mt-0.5">
                  Est. {formatInr(r.estimatedCostInr)} ({r.estimatedDistanceKm} km) · {r.quoteCount} quotes
                </div>
              </button>
            ))}
          </div>

          {activeReq && (
            <div className="lg:col-span-7 bg-white border border-cream-200 rounded-xl p-6 space-y-5">
              <div className="border-b border-cream-200 pb-4 flex flex-wrap justify-between gap-3">
                <div>
                  <h3 className="text-base font-semibold text-forest-950">
                    {activeReq.commodity} · {activeReq.quantityQuintals} qtl ({activeReq.recommendedVehicleLabel})
                  </h3>
                  <p className="text-xs text-ink-500 mt-0.5">
                    {activeReq.originDistrict}, {activeReq.originState} → {activeReq.destinationDistrict}, {activeReq.destinationState} · Est. round-trip {formatInr(activeReq.estimatedCostInr)}
                  </p>
                </div>
                <span className="text-xs font-mono font-semibold text-forest-800">{activeReq.status}</span>
              </div>

              {activeReq.acceptedProviderId === user.uid && activeReq.status === 'BOOKED' && (
                <button type="button" disabled={busy} onClick={() => handleAdvanceStatus('IN_TRANSIT')} className="px-4 py-2 bg-forest-800 text-cream-50 text-xs font-medium rounded-lg cursor-pointer">
                  Mark In Transit
                </button>
              )}
              {(activeReq.acceptedProviderId === user.uid || isOwner) && activeReq.status === 'IN_TRANSIT' && (
                <button type="button" disabled={busy} onClick={() => handleAdvanceStatus('DELIVERED')} className="inline-flex items-center gap-1.5 px-4 py-2 bg-forest-800 text-cream-50 text-xs font-medium rounded-lg cursor-pointer">
                  <CheckCircle2 className="w-4 h-4" />
                  Confirm Delivery
                </button>
              )}

              {!isOwner && ['REQUESTED', 'QUOTED'].includes(activeReq.status) && (
                <form onSubmit={handleSubmitQuote} className="bg-cream-50 border border-cream-200 rounded-lg p-4 space-y-3">
                  <div className="text-xs font-semibold text-forest-950">Submit Logistics Quotation</div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <input type="number" min="1" value={quoteCost} onChange={(e) => setQuoteCost(e.target.value)} placeholder="Total quote (₹)" className="min-h-[38px] px-3 border border-cream-300 rounded-lg text-sm font-mono tabular-nums bg-white" required />
                    <input type="text" value={quoteVehicle} onChange={(e) => setQuoteVehicle(e.target.value)} placeholder="Vehicle make/model" className="min-h-[38px] px-3 border border-cream-300 rounded-lg text-sm bg-white" />
                    <input type="number" min="1" value={quoteHours} onChange={(e) => setQuoteHours(e.target.value)} placeholder="ETA hours" className="min-h-[38px] px-3 border border-cream-300 rounded-lg text-sm font-mono tabular-nums bg-white" />
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <input value={quoteNotes} onChange={(e) => setQuoteNotes(e.target.value)} className="flex-1 min-h-[38px] px-3 border border-cream-300 rounded-lg text-sm bg-white" />
                    <button type="submit" disabled={busy} className="px-4 py-2 bg-forest-800 text-cream-50 text-xs font-medium rounded-lg cursor-pointer whitespace-nowrap">
                      Send Quote
                    </button>
                  </div>
                </form>
              )}

              <div className="space-y-2">
                <div className="text-xs font-semibold text-ink-700 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-forest-700" />
                  Carrier Quotes (Lowest First)
                </div>
                {quotes.length === 0 ? (
                  <p className="text-xs text-ink-500 py-3">No carrier quotes submitted yet.</p>
                ) : (
                  <div className="divide-y divide-cream-200">
                    {quotes.map((q) => (
                      <div key={q.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-sm">
                        <div>
                          <div className="font-semibold text-forest-950">{q.providerName} · {q.vehicleLabel}</div>
                          <div className="text-xs text-ink-500">ETA ~{q.estimatedHours}h · {q.notes} · {q.status}</div>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="font-mono font-semibold text-forest-950 tabular-nums">{formatInr(q.quotedCostInr)}</span>
                          {isOwner && ['REQUESTED', 'QUOTED'].includes(activeReq.status) && (
                            <button type="button" disabled={busy} onClick={() => handleAcceptQuote(q)} className="px-3 py-1.5 bg-forest-800 text-cream-50 text-xs font-medium rounded-md cursor-pointer">
                              Select Carrier
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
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
