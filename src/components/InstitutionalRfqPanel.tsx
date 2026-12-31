import { useEffect, useState } from 'react';
import { collection, doc, limit, onSnapshot, orderBy, query, runTransaction, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase.ts';
import { formatInr, formatIstTime, verificationLabel } from '../lib/domain.ts';
import { ALL_STATE_NAMES } from '../lib/indiaGeo.ts';
import type { CropGrade, InstitutionalRfq, PaymentSchedule, RfqQuote, UserProfile } from '../lib/types.ts';

interface InstitutionalRfqPanelProps {
  rfqs: InstitutionalRfq[];
  user: UserProfile;
}

export function InstitutionalRfqPanel({ rfqs, user }: InstitutionalRfqPanelProps) {
  const [selectedRfqId, setSelectedRfqId] = useState<string | null>(rfqs[0]?.id ?? null);
  const [quotes, setQuotes] = useState<RfqQuote[]>([]);
  const [showCreate, setShowCreate] = useState(false);

  // Create RFQ form
  const [commodity, setCommodity] = useState('Onion');
  const [variety, setVariety] = useState('Nashik Red');
  const [grade, setGrade] = useState<CropGrade>('A');
  const [reqQty, setReqQty] = useState('200');
  const [maxBudget, setMaxBudget] = useState('2100');
  const [deliveryLocation, setDeliveryLocation] = useState('Chakan Processing Park, Pune');
  const [deliveryState, setDeliveryState] = useState(user.state || 'Maharashtra');
  const [partialFulfillmentAllowed, setPartialFulfillmentAllowed] = useState(true);
  const [packagingSpec, setPackagingSpec] = useState('50kg jute mesh sacks');
  const [qualityEvidenceReq, setQualityEvidenceReq] = useState('Moisture <12.5% + batch crate photo');
  const [paymentTerms, setPaymentTerms] = useState<PaymentSchedule>('within_48h');

  // Quote form
  const [qQty, setQQty] = useState('200');
  const [qRate, setQRate] = useState('1900');
  const [qTransport, setQTransport] = useState('8000');
  const [qDays, setQDays] = useState('3');
  const [qNotes, setQNotes] = useState('Verified dry stock ready for dispatch');

  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  const activeRfq = rfqs.find((r) => r.id === selectedRfqId) ?? rfqs[0] ?? null;
  const isOwner = activeRfq ? activeRfq.buyerId === user.uid : false;

  useEffect(() => {
    if (!activeRfq) {
      setQuotes([]);
      return;
    }
    const q = query(
      collection(db, 'rfqs', activeRfq.id, 'quotes'),
      orderBy('totalLandedCostInr', 'asc'),
      limit(30)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setQuotes(snap.docs.map((d) => d.data() as RfqQuote));
      },
      (err) => {
        // Non-owner suppliers only see their own quotes per security rules
        console.warn('Quotes listener scoped:', err.message);
      }
    );
    return unsub;
  }, [activeRfq?.id]);

  const handleCreateRfq = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMsg('');
    const qtyNum = Number(reqQty);
    if (!qtyNum || qtyNum <= 0) return setError('Required quantity must be positive.');

    const rfqId = `rfq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    try {
      await setDoc(doc(db, 'rfqs', rfqId), {
        id: rfqId,
        buyerId: user.uid,
        buyerName: user.businessName || user.displayName,
        buyerVerificationStatus: user.verificationStatus,
        commodity: commodity.trim().slice(0, 80),
        variety: variety.trim().slice(0, 80),
        grade,
        requiredQuintals: qtyNum,
        deliveryLocation: deliveryLocation.trim().slice(0, 140),
        deliveryState,
        partialFulfillmentAllowed,
        allocatedQuintals: 0,
        awardedQuoteIds: [],
        deadlineIso: new Date(Date.now() + 7 * 86400000).toISOString(),
        maxBudgetPerQuintalInr: Math.max(0, Number(maxBudget) || 0),
        packagingSpec: packagingSpec.trim().slice(0, 160),
        qualityEvidenceReq: qualityEvidenceReq.trim().slice(0, 200),
        deliverySchedule: 'Within 4–7 days of award',
        paymentTerms,
        status: 'OPEN',
        quoteCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setSelectedRfqId(rfqId);
      setShowCreate(false);
      setMsg('Institutional RFQ published.');
    } catch (err) {
      setError('Could not publish RFQ.');
      handleFirestoreError(err, OperationType.CREATE, `rfqs/${rfqId}`);
    }
  };

  const handleSubmitQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRfq) return;
    setError('');
    setMsg('');
    const qtyNum = Number(qQty);
    const rateNum = Number(qRate);
    const transNum = Math.max(0, Number(qTransport) || 0);
    if (qtyNum <= 0 || rateNum <= 0) return setError('Enter positive quantity and unit price.');
    const totalLanded = Math.round(qtyNum * rateNum + transNum);
    const quoteId = `qte-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    try {
      await runTransaction(db, async (tx) => {
        const rRef = doc(db, 'rfqs', activeRfq.id);
        const snap = await tx.get(rRef);
        if (!snap.exists()) throw new Error('RFQ not found.');
        const cur = snap.data() as InstitutionalRfq;
        if (cur.status !== 'OPEN') throw new Error('RFQ is no longer open for quotes.');

        tx.set(doc(db, 'rfqs', activeRfq.id, 'quotes', quoteId), {
          id: quoteId,
          rfqId: activeRfq.id,
          supplierId: user.uid,
          supplierName: user.businessName || user.displayName,
          supplierRole: user.activeRole,
          supplierVerificationStatus: user.verificationStatus,
          quantityQuintals: qtyNum,
          pricePerQuintalInr: rateNum,
          transportCostInr: transNum,
          totalLandedCostInr: totalLanded,
          deliveryDays: Math.max(1, Number(qDays) || 3),
          qualityNotes: qNotes.trim().slice(0, 260),
          status: 'SUBMITTED',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        tx.update(rRef, {
          quoteCount: (cur.quoteCount || 0) + 1,
          updatedAt: serverTimestamp(),
        });
      });

      setMsg(`Supply quote submitted (Total landed cost ${formatInr(totalLanded)}).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit quote.');
    }
  };

  const handleAwardQuote = async (quote: RfqQuote) => {
    if (!activeRfq || !isOwner) return;
    if (quote.status === 'AWARDED') return;
    setError('');
    setMsg('');
    try {
      let nextAllocated = 0;
      let keptOpen = false;
      await runTransaction(db, async (tx) => {
        const rRef = doc(db, 'rfqs', activeRfq.id);
        const qRef = doc(db, 'rfqs', activeRfq.id, 'quotes', quote.id);
        const rSnap = await tx.get(rRef);
        if (!rSnap.exists()) throw new Error('RFQ not found.');
        const cur = rSnap.data() as InstitutionalRfq;
        if (cur.status !== 'OPEN') throw new Error('RFQ is already closed or fully awarded.');

        const prevAllocated = cur.allocatedQuintals || 0;
        const prevIds = Array.isArray(cur.awardedQuoteIds) ? cur.awardedQuoteIds : [];
        if (prevIds.includes(quote.id)) throw new Error('This quote is already awarded.');

        nextAllocated = prevAllocated + quote.quantityQuintals;
        const allowsPartial = Boolean(cur.partialFulfillmentAllowed);
        keptOpen = allowsPartial && nextAllocated < cur.requiredQuintals;
        const nextStatus: InstitutionalRfq['status'] = keptOpen ? 'OPEN' : 'AWARDED';

        tx.update(qRef, {
          status: 'AWARDED',
          updatedAt: serverTimestamp(),
        });
        tx.update(rRef, {
          status: nextStatus,
          awardedQuoteId: quote.id,
          awardedQuoteIds: [...prevIds, quote.id],
          allocatedQuintals: nextAllocated,
          updatedAt: serverTimestamp(),
        });
      });

      setMsg(
        keptOpen
          ? `Allocated ${quote.quantityQuintals} qtl to ${quote.supplierName} (${nextAllocated}/${activeRfq.requiredQuintals} qtl filled — RFQ remains open for remaining volume).`
          : `Awarded procurement to ${quote.supplierName}. Total allocated: ${nextAllocated} qtl.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not award quotation.');
      handleFirestoreError(err, OperationType.UPDATE, `rfqs/${activeRfq.id}`);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-forest-950">Institutional Reverse Procurement (RFQs)</h2>
          <p className="text-sm text-ink-500">
            Processors, exporters, and supermarkets request supply; traders, FPOs, and farmers submit competing landed-cost quotes.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate((v) => !v)}
          className="px-4 py-2 bg-forest-800 text-cream-50 text-sm font-medium rounded-lg hover:bg-forest-900 cursor-pointer whitespace-nowrap"
        >
          {showCreate ? 'Close Form' : 'Publish RFQ'}
        </button>
      </div>

      {showCreate && (
        <form onSubmit={handleCreateRfq} className="bg-white border border-cream-200 rounded-xl p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <input type="text" value={commodity} onChange={(e) => setCommodity(e.target.value)} placeholder="Commodity" className="min-h-[40px] px-3 border border-cream-300 rounded-lg text-sm" required />
            <input type="text" value={variety} onChange={(e) => setVariety(e.target.value)} placeholder="Variety" className="min-h-[40px] px-3 border border-cream-300 rounded-lg text-sm" />
            <select value={grade} onChange={(e) => setGrade(e.target.value as CropGrade)} className="min-h-[40px] px-3 border border-cream-300 rounded-lg text-sm bg-white">
              <option value="A+">Grade A+</option>
              <option value="A">Grade A</option>
              <option value="B">Grade B</option>
              <option value="FAQ">FAQ</option>
            </select>
            <input type="number" min="1" value={reqQty} onChange={(e) => setReqQty(e.target.value)} placeholder="Required qtl" className="min-h-[40px] px-3 border border-cream-300 rounded-lg text-sm font-mono tabular-nums" required />
            <input type="number" min="0" value={maxBudget} onChange={(e) => setMaxBudget(e.target.value)} placeholder="Max budget (₹/qtl)" className="min-h-[40px] px-3 border border-cream-300 rounded-lg text-sm font-mono tabular-nums" />
            <select value={deliveryState} onChange={(e) => setDeliveryState(e.target.value)} className="min-h-[40px] px-3 border border-cream-300 rounded-lg text-sm bg-white">
              {ALL_STATE_NAMES.map((st) => (
                <option key={st} value={st}>{st}</option>
              ))}
            </select>
            <input type="text" value={deliveryLocation} onChange={(e) => setDeliveryLocation(e.target.value)} placeholder="Delivery hub" className="min-h-[40px] px-3 border border-cream-300 rounded-lg text-sm" />
            <input type="text" value={packagingSpec} onChange={(e) => setPackagingSpec(e.target.value)} placeholder="Packaging spec" className="min-h-[40px] px-3 border border-cream-300 rounded-lg text-sm" />
            <select value={paymentTerms} onChange={(e) => setPaymentTerms(e.target.value as PaymentSchedule)} className="min-h-[40px] px-3 border border-cream-300 rounded-lg text-sm bg-white">
              <option value="immediate">Immediate</option>
              <option value="within_48h">Within 48h</option>
              <option value="within_7d">Within 7 days</option>
            </select>
          </div>
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <input type="text" value={qualityEvidenceReq} onChange={(e) => setQualityEvidenceReq(e.target.value)} placeholder="Required quality evidence" className="flex-1 min-h-[40px] px-3 border border-cream-300 rounded-lg text-sm" />
            <label className="inline-flex items-center gap-2 text-xs text-ink-700 cursor-pointer whitespace-nowrap">
              <input
                type="checkbox"
                checked={partialFulfillmentAllowed}
                onChange={(e) => setPartialFulfillmentAllowed(e.target.checked)}
                className="accent-forest-800"
              />
              Allow multi-supplier partial allocation
            </label>
          </div>
          <div className="flex justify-end">
            <button type="submit" className="px-5 py-2 bg-forest-800 text-cream-50 text-sm font-medium rounded-lg cursor-pointer">
              Confirm & Post RFQ
            </button>
          </div>
        </form>
      )}

      {error && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-2.5">{error}</div>}
      {msg && <div className="text-sm text-forest-900 bg-forest-50 border border-forest-200 rounded-lg px-4 py-2.5">{msg}</div>}

      {rfqs.length === 0 ? (
        <div className="bg-white border border-cream-200 rounded-xl p-10 text-center text-sm text-ink-500">
          No open institutional procurement requests yet. Publish an RFQ above to invite supplier quotations.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 space-y-2.5">
            {rfqs.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setSelectedRfqId(r.id)}
                className={`w-full text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                  activeRfq?.id === r.id ? 'bg-forest-50 border-forest-700' : 'bg-white border-cream-200 hover:bg-cream-50'
                }`}
              >
                <div className="flex justify-between gap-2 text-sm font-semibold text-forest-950">
                  <span>{r.commodity} · {r.requiredQuintals} qtl</span>
                  <span className="font-mono tabular-nums text-gold-700">{r.status}</span>
                </div>
                <div className="text-xs text-ink-500 mt-1">
                  {r.buyerName} · {r.deliveryState ? `${r.deliveryState} · ` : ''}{r.deliveryLocation} · Max {formatInr(r.maxBudgetPerQuintalInr)}/qtl
                </div>
                <div className="text-xs text-ink-400 mt-0.5">
                  Allocated {r.allocatedQuintals || 0}/{r.requiredQuintals} qtl · Deadline {formatIstTime(r.deadlineIso)} · {r.quoteCount} quotes
                </div>
              </button>
            ))}
          </div>

          {activeRfq && (
            <div className="lg:col-span-7 bg-white border border-cream-200 rounded-xl p-6 space-y-5">
              <div className="border-b border-cream-200 pb-4">
                <h3 className="text-lg font-semibold text-forest-950">
                  {activeRfq.commodity} ({activeRfq.variety}) · Grade {activeRfq.grade}
                </h3>
                <p className="text-xs text-ink-500 mt-1">
                  {activeRfq.deliveryState ? `${activeRfq.deliveryState} · ` : ''}{activeRfq.deliveryLocation} · {activeRfq.packagingSpec} · Quality: {activeRfq.qualityEvidenceReq} · {activeRfq.buyerName} ({verificationLabel(activeRfq.buyerVerificationStatus)})
                </p>
                {activeRfq.partialFulfillmentAllowed && (
                  <p className="text-xs text-forest-800 mt-1 font-medium">
                    Multi-supplier allocation enabled: {activeRfq.allocatedQuintals || 0} of {activeRfq.requiredQuintals} qtl awarded so far.
                  </p>
                )}
              </div>

              {!isOwner && activeRfq.status === 'OPEN' && (
                <form onSubmit={handleSubmitQuote} className="space-y-3 bg-cream-50 border border-cream-200 rounded-lg p-4">
                  <div className="text-xs font-semibold text-forest-950">Submit Supply Quotation</div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <input type="number" min="1" value={qQty} onChange={(e) => setQQty(e.target.value)} placeholder="Qty (qtl)" className="min-h-[38px] px-2.5 border border-cream-300 rounded-lg text-sm font-mono tabular-nums bg-white" required />
                    <input type="number" min="1" value={qRate} onChange={(e) => setQRate(e.target.value)} placeholder="₹ / qtl" className="min-h-[38px] px-2.5 border border-cream-300 rounded-lg text-sm font-mono tabular-nums bg-white" required />
                    <input type="number" min="0" value={qTransport} onChange={(e) => setQTransport(e.target.value)} placeholder="Transport (₹)" className="min-h-[38px] px-2.5 border border-cream-300 rounded-lg text-sm font-mono tabular-nums bg-white" />
                    <input type="number" min="1" value={qDays} onChange={(e) => setQDays(e.target.value)} placeholder="Days" className="min-h-[38px] px-2.5 border border-cream-300 rounded-lg text-sm font-mono tabular-nums bg-white" />
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <input type="text" value={qNotes} onChange={(e) => setQNotes(e.target.value)} placeholder="Quality assurance notes" className="flex-1 min-h-[38px] px-3 border border-cream-300 rounded-lg text-sm bg-white" />
                    <button type="submit" className="px-4 py-2 bg-forest-800 text-cream-50 text-xs font-medium rounded-lg cursor-pointer whitespace-nowrap">
                      Submit Quote
                    </button>
                  </div>
                </form>
              )}

              <div className="space-y-2">
                <div className="text-xs font-semibold text-ink-700">Received Quotations (Ranked by Lowest Landed Cost)</div>
                {quotes.length === 0 ? (
                  <p className="text-sm text-ink-500 py-4">No quotations visible yet for this RFQ.</p>
                ) : (
                  <div className="divide-y divide-cream-200">
                    {quotes.map((q) => (
                      <div key={q.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-sm">
                        <div>
                          <div className="font-semibold text-forest-950">
                            {q.supplierName} · {q.quantityQuintals} qtl
                          </div>
                          <div className="text-xs text-ink-500">
                            {formatInr(q.pricePerQuintalInr)}/qtl + {formatInr(q.transportCostInr)} freight · {q.deliveryDays} days · {q.status}
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          <div className="text-right font-mono font-semibold text-forest-950 tabular-nums">
                            {formatInr(q.totalLandedCostInr)}
                          </div>
                          {isOwner && activeRfq.status === 'OPEN' && q.status !== 'AWARDED' && (
                            <button
                              type="button"
                              onClick={() => handleAwardQuote(q)}
                              className="px-3 py-1.5 bg-forest-800 text-cream-50 text-xs font-medium rounded-md cursor-pointer"
                            >
                              {activeRfq.partialFulfillmentAllowed ? 'Allocate' : 'Award'}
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
