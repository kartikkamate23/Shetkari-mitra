import { useState } from 'react';
import { Download, QrCode, ShieldAlert } from 'lucide-react';
import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase.ts';
import { deliveryModeLabel, formatInr, formatIstTime } from '../lib/domain.ts';
import type { Deal, UserProfile } from '../lib/types.ts';

interface DealsPanelProps {
  deals: Deal[];
  user: UserProfile;
  onAddToInventory?: (deal: Deal) => void;
}

function deterministicQrPattern(seed: string): boolean[][] {
  const size = 9;
  const grid: boolean[][] = [];
  for (let r = 0; r < size; r++) {
    const row: boolean[] = [];
    for (let c = 0; c < size; c++) {
      const isCorner = (r < 3 && c < 3) || (r < 3 && c >= size - 3) || (r >= size - 3 && c < 3);
      if (isCorner) {
        row.push(r === 0 || r === 2 || r === size - 1 || r === size - 3 || c === 0 || c === 2 || c === size - 1 || c === size - 3);
      } else {
        const idx = (r * size + c) % seed.length;
        row.push((seed.charCodeAt(idx) + r * 7 + c * 13) % 2 === 0);
      }
    }
    grid.push(row);
  }
  return grid;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function downloadDealConfirmation(deal: Deal) {
  const qr = deterministicQrPattern(deal.pickupCodeDisplay || deal.id);
  const qrRects = qr
    .map((row, r) =>
      row
        .map((on, c) => (on ? `<rect x="${c}" y="${r}" width="1" height="1" fill="#133122"/>` : ''))
        .join('')
    )
    .join('');

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Deal Confirmation — ${escapeHtml(deal.id)}</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; color: #1c2520; background: #f8f6f1; margin: 0; padding: 32px; }
  .sheet { max-width: 720px; margin: 0 auto; background: #fff; border: 1px solid #dfd8ca; border-radius: 12px; padding: 32px; }
  h1 { font-size: 20px; color: #133122; margin: 0 0 6px; }
  .disclaimer { font-size: 11px; color: #7c5b10; background: #fdf6e3; border: 1px solid #ecd9a4; padding: 8px 12px; border-radius: 6px; margin: 12px 0 20px; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  td { padding: 8px 6px; border-bottom: 1px solid #eee8dc; vertical-align: top; }
  td.label { color: #5b6660; width: 38%; }
  td.val { font-weight: 600; color: #133122; }
  .pass { display: flex; align-items: center; gap: 20px; margin-top: 22px; padding: 16px; border: 1px dashed #b9c5be; border-radius: 8px; background: #f5f9f6; }
  .code { font-family: ui-monospace, monospace; font-size: 22px; letter-spacing: 0.14em; font-weight: 700; color: #133122; }
  @media print { body { background: #fff; padding: 0; } .sheet { border: none; } }
</style>
</head>
<body>
  <div class="sheet">
    <h1>Shetkari Mitra Live Trade Network — Digital Deal Passport</h1>
    <div style="font-size:12px;color:#5b6660;">Deal ID: ${escapeHtml(deal.id)} · Version v${deal.agreementVersion} · Listing ${escapeHtml(deal.listingId)}</div>
    <div class="disclaimer"><strong>Notice:</strong> Platform-generated private commercial confirmation record. This is <strong>NOT</strong> a government tax invoice, APMC receipt, or official certificate.</div>
    <table>
      <tr><td class="label">Commodity</td><td class="val">${escapeHtml(deal.commodity)} (${escapeHtml(deal.variety || 'Standard')}) · Grade ${escapeHtml(deal.grade)}</td></tr>
      <tr><td class="label">Quantity</td><td class="val">${deal.quantityQuintals} quintals (${deal.quantityValue} ${escapeHtml(deal.quantityUnit)})</td></tr>
      <tr><td class="label">Seller</td><td class="val">${escapeHtml(deal.sellerName)}</td></tr>
      <tr><td class="label">Buyer</td><td class="val">${escapeHtml(deal.buyerName)}</td></tr>
      <tr><td class="label">Agreed Total Price</td><td class="val">${escapeHtml(formatInr(deal.agreedTotalInr))} (${escapeHtml(formatInr(deal.pricePerQuintalInr))}/qtl)</td></tr>
      <tr><td class="label">Delivery Terms</td><td class="val">${escapeHtml(deliveryModeLabel(deal.deliveryMode))}</td></tr>
      <tr><td class="label">Seller Transport Deduction</td><td class="val">${escapeHtml(formatInr(deal.sellerTransportCostInr))}</td></tr>
      <tr><td class="label">Handling Deduction</td><td class="val">${escapeHtml(formatInr(deal.handlingCostInr))}</td></tr>
      <tr><td class="label">Estimated Net Proceeds</td><td class="val">${escapeHtml(formatInr(deal.estimatedNetProceedsInr))}</td></tr>
      <tr><td class="label">Payment Terms</td><td class="val">${escapeHtml(deal.paymentTerms)}</td></tr>
      <tr><td class="label">Quality Inspection Terms</td><td class="val">${escapeHtml(deal.qualityTerms)}</td></tr>
      <tr><td class="label">Deal Status</td><td class="val">${escapeHtml(deal.status)}</td></tr>
      <tr><td class="label">Payment Status</td><td class="val">${escapeHtml(deal.paymentStatus)} (Verified provider webhook required for final confirmation)</td></tr>
    </table>
    <div class="pass">
      <svg viewBox="0 0 9 9" width="76" height="76" style="background:#fff;padding:4px;border:1px solid #dfd8ca;border-radius:6px;">${qrRects}</svg>
      <div>
        <div style="font-size:11px;color:#3d5447;font-weight:600;">Short-Lived Pickup Pass Code</div>
        <div class="code">${escapeHtml(deal.pickupCodeDisplay)}</div>
        <div style="font-size:11px;color:#5b6660;margin-top:4px;">Expires: ${escapeHtml(formatIstTime(deal.pickupExpiresAtIso))} · Scanning does not confirm payment.</div>
      </div>
    </div>
  </div>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `shetkari-deal-passport-${deal.id}.html`;
  a.click();
  URL.revokeObjectURL(url);
}

export function DealsPanel({ deals, user, onAddToInventory }: DealsPanelProps) {
  const [selectedDealId, setSelectedDealId] = useState<string | null>(deals[0]?.id ?? null);
  const [codeInput, setCodeInput] = useState('');
  const [actualWeight, setActualWeight] = useState('');
  const [weighNotes, setWeighNotes] = useState('');
  const [adjTotal, setAdjTotal] = useState('');
  const [adjReason, setAdjReason] = useState('');
  const [disputeReason, setDisputeReason] = useState('');
  const [disputeDesc, setDisputeDesc] = useState('');
  const [paymentRef, setPaymentRef] = useState('');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (deals.length === 0) {
    return (
      <div className="bg-white border border-cream-200 rounded-xl p-10 text-center space-y-2">
        <h3 className="text-base font-semibold text-forest-950">No confirmed deals yet</h3>
        <p className="text-sm text-ink-500">
          When a seller accepts an offer in a live auction, an immutable deal confirmation and short-lived pickup pass appear here.
        </p>
      </div>
    );
  }

  const activeDeal = deals.find((d) => d.id === selectedDealId) ?? deals[0];
  const isSeller = activeDeal.sellerId === user.uid;
  const isBuyer = activeDeal.buyerId === user.uid;
  const qr = deterministicQrPattern(activeDeal.pickupCodeDisplay || activeDeal.id);

  const handleAcknowledge = async () => {
    setBusy(true);
    setError('');
    setMsg('');
    try {
      await updateDoc(doc(db, 'deals', activeDeal.id), {
        buyerAcknowledged: isBuyer ? true : activeDeal.buyerAcknowledged,
        sellerAcknowledged: isSeller ? true : activeDeal.sellerAcknowledged,
        updatedAt: serverTimestamp(),
      });
      setMsg('Agreement terms acknowledged.');
    } catch (err) {
      setError('Could not acknowledge agreement.');
      handleFirestoreError(err, OperationType.UPDATE, `deals/${activeDeal.id}`);
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyPickup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMsg('');
    if (!isSeller) return setError('Only the seller verifies pickup at collection.');
    if (Date.now() > new Date(activeDeal.pickupExpiresAtIso).getTime()) {
      return setError('This pickup pass has expired.');
    }
    if (codeInput.trim().toUpperCase() !== activeDeal.pickupCodeDisplay.toUpperCase()) {
      return setError('Invalid pickup verification code. Please check the buyer pass.');
    }

    const weightNum = Number(actualWeight) || activeDeal.quantityQuintals;
    if (weightNum <= 0) return setError('Enter a valid collected weight.');

    setBusy(true);
    try {
      const idToken = await auth.currentUser?.getIdToken();
      if (!idToken) {
        setError('Please sign in again to verify pickup.');
        return;
      }

      const verRes = await fetch('/api/deals/verify-pickup', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          dealId: activeDeal.id,
          expectedCode: activeDeal.pickupCodeDisplay,
          submittedCode: codeInput.trim(),
          expiresAtIso: activeDeal.pickupExpiresAtIso,
        }),
      });
      const verData = (await verRes.json()) as { verified?: boolean; verifiedAtIso?: string; error?: string };
      if (!verRes.ok || !verData.verified) {
        setError(verData.error || 'Pickup verification failed on server.');
        return;
      }

      await updateDoc(doc(db, 'deals', activeDeal.id), {
        status: 'PICKED_UP',
        pickupVerifiedAtIso: verData.verifiedAtIso || new Date().toISOString(),
        actualWeightQuintals: weightNum,
        weighmentNotes: weighNotes.trim().slice(0, 300) || 'Verified at farm collection',
        updatedAt: serverTimestamp(),
      });
      setMsg('Pickup verified with replay protection and recorded. Payment status remains unchanged until provider confirmation.');
      setCodeInput('');
    } catch (err) {
      setError('Pickup verification failed.');
      handleFirestoreError(err, OperationType.UPDATE, `deals/${activeDeal.id}`);
    } finally {
      setBusy(false);
    }
  };

  const handleProposeAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMsg('');
    const proposed = Number(adjTotal);
    if (!proposed || proposed <= 0) return setError('Enter a valid proposed total amount.');
    setBusy(true);
    try {
      await updateDoc(doc(db, 'deals', activeDeal.id), {
        status: 'ADJUSTMENT_PROPOSED',
        adjustmentProposedTotalInr: Math.round(proposed),
        adjustmentReason: adjReason.trim().slice(0, 300) || 'Weight or grade variance observed',
        adjustmentApprovedBySeller: isSeller,
        adjustmentApprovedByBuyer: isBuyer,
        agreementVersion: (activeDeal.agreementVersion || 1) + 1,
        updatedAt: serverTimestamp(),
      });
      setMsg('Adjustment proposal recorded. Both parties must approve before settlement.');
    } catch (err) {
      setError('Could not propose adjustment.');
      handleFirestoreError(err, OperationType.UPDATE, `deals/${activeDeal.id}`);
    } finally {
      setBusy(false);
    }
  };

  const handleApproveAdjustment = async () => {
    setBusy(true);
    setError('');
    try {
      await updateDoc(doc(db, 'deals', activeDeal.id), {
        adjustmentApprovedBySeller: isSeller ? true : activeDeal.adjustmentApprovedBySeller,
        adjustmentApprovedByBuyer: isBuyer ? true : activeDeal.adjustmentApprovedByBuyer,
        updatedAt: serverTimestamp(),
      });
      setMsg('Your adjustment approval has been logged.');
    } catch (err) {
      setError('Could not save approval.');
      handleFirestoreError(err, OperationType.UPDATE, `deals/${activeDeal.id}`);
    } finally {
      setBusy(false);
    }
  };

  const handleLogPaymentInitiation = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMsg('');
    setBusy(true);
    try {
      await updateDoc(doc(db, 'deals', activeDeal.id), {
        paymentStatus: 'AWAITING_PROVIDER_CONFIRMATION',
        paymentReferenceNote: paymentRef.trim().slice(0, 120) || 'Initiated externally (awaiting webhook)',
        updatedAt: serverTimestamp(),
      });
      setMsg('Payment initiation logged as Awaiting Provider Confirmation. Client requests cannot self-confirm payment.');
      setPaymentRef('');
    } catch (err) {
      setError('Could not update payment tracking.');
      handleFirestoreError(err, OperationType.UPDATE, `deals/${activeDeal.id}`);
    } finally {
      setBusy(false);
    }
  };

  const handleOpenDispute = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMsg('');
    if (!disputeReason.trim()) return setError('Enter a dispute reason.');
    const disputeId = `dsp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setBusy(true);
    try {
      await setDoc(doc(db, 'disputes', disputeId), {
        id: disputeId,
        dealId: activeDeal.id,
        reporterId: user.uid,
        reporterName: user.displayName,
        respondentId: isSeller ? activeDeal.buyerId : activeDeal.sellerId,
        reason: disputeReason.trim().slice(0, 120),
        description: disputeDesc.trim().slice(0, 1000),
        status: 'OPEN',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'deals', activeDeal.id), {
        status: 'DISPUTED',
        updatedAt: serverTimestamp(),
      });
      setMsg('Dispute submitted for administrator review.');
      setDisputeReason('');
      setDisputeDesc('');
    } catch (err) {
      setError('Could not submit dispute.');
      handleFirestoreError(err, OperationType.CREATE, `disputes/${disputeId}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-4 space-y-2">
        {deals.map((deal) => (
          <button
            key={deal.id}
            type="button"
            onClick={() => setSelectedDealId(deal.id)}
            className={`w-full text-left p-4 rounded-xl border transition-colors cursor-pointer ${
              activeDeal.id === deal.id
                ? 'bg-forest-50 border-forest-700'
                : 'bg-white border-cream-200 hover:bg-cream-50'
            }`}
          >
            <div className="flex justify-between gap-2 text-sm font-semibold text-forest-950">
              <span>{deal.commodity} · {deal.quantityQuintals} qtl</span>
              <span className="font-mono tabular-nums">{formatInr(deal.agreedTotalInr)}</span>
            </div>
            <div className="text-xs text-ink-500 mt-1">
              {deal.status} · Payment: {deal.paymentStatus}
            </div>
            <div className="text-xs text-ink-400 mt-0.5 truncate">
              {deal.sellerName} → {deal.buyerName}
            </div>
          </button>
        ))}
      </div>

      <div className="lg:col-span-8 space-y-5">
        <div className="bg-white border border-cream-200 rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-cream-200 pb-4">
            <div>
              <h3 className="text-lg font-semibold text-forest-950">
                {activeDeal.commodity} ({activeDeal.variety || 'Standard'}) · Grade {activeDeal.grade}
              </h3>
              <p className="text-xs text-ink-500 mt-0.5">
                Deal ID: <span className="font-mono">{activeDeal.id}</span> · v{activeDeal.agreementVersion} · Platform confirmation (not a government certificate)
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => downloadDealConfirmation(activeDeal)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-cream-300 rounded-lg text-ink-900 hover:bg-cream-50 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Download Receipt
              </button>
              {isBuyer && onAddToInventory && (activeDeal.status === 'PICKED_UP' || activeDeal.status === 'DELIVERED') && (
                <button
                  type="button"
                  onClick={() => onAddToInventory(activeDeal)}
                  className="px-3 py-2 text-xs font-medium bg-forest-800 text-cream-50 rounded-lg hover:bg-forest-900 cursor-pointer whitespace-nowrap"
                >
                  Move to Inventory
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
            <div>
              <div className="text-xs text-ink-500">Agreed Value</div>
              <div className="font-mono font-semibold text-forest-950 tabular-nums mt-0.5">{formatInr(activeDeal.agreedTotalInr)}</div>
            </div>
            <div>
              <div className="text-xs text-ink-500">Est. Net Proceeds</div>
              <div className="font-mono font-semibold text-forest-800 tabular-nums mt-0.5">{formatInr(activeDeal.estimatedNetProceedsInr)}</div>
            </div>
            <div>
              <div className="text-xs text-ink-500">Deal Lifecycle</div>
              <div className="font-semibold text-ink-900 mt-0.5">{activeDeal.status}</div>
            </div>
            <div>
              <div className="text-xs text-ink-500">Payment State</div>
              <div className="font-semibold text-gold-700 mt-0.5">{activeDeal.paymentStatus}</div>
            </div>
          </div>

          {/* Digital Pickup Pass */}
          <div className="bg-cream-50 border border-cream-200 rounded-xl p-5 flex flex-col sm:flex-row items-start sm:items-center gap-5">
            <div className="bg-white border border-cream-200 p-2 rounded-lg shrink-0">
              <svg viewBox="0 0 9 9" className="w-20 h-20" aria-label="Pickup verification QR pattern">
                {qr.map((row, r) =>
                  row.map((on, c) =>
                    on ? <rect key={`${r}-${c}`} x={c} y={r} width="1" height="1" fill="#133122" /> : null
                  )
                )}
              </svg>
            </div>
            <div className="space-y-1 flex-1">
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-forest-800">
                <QrCode className="w-3.5 h-3.5" />
                Digital Pickup Pass (Short-Lived Verification)
              </div>
              <div className="text-2xl font-mono font-bold tracking-widest text-forest-950 tabular-nums">
                {activeDeal.pickupCodeDisplay}
              </div>
              <div className="text-xs text-ink-500">
                Expires {formatIstTime(activeDeal.pickupExpiresAtIso)} · Seller verifies code at collection. Scanning does NOT mark payment successful.
              </div>
              {activeDeal.pickupVerifiedAtIso && (
                <div className="text-xs font-medium text-forest-700 pt-1">
                  Verified {formatIstTime(activeDeal.pickupVerifiedAtIso)} · Collected weight: {activeDeal.actualWeightQuintals} qtl
                </div>
              )}
            </div>
          </div>

          {/* Terms Acknowledgement */}
          {((isBuyer && !activeDeal.buyerAcknowledged) || (isSeller && !activeDeal.sellerAcknowledged)) && (
            <div className="flex flex-wrap items-center justify-between gap-3 bg-gold-50 border border-gold-100 rounded-lg px-4 py-3 text-xs text-ink-700">
              <span>Please acknowledge deal terms and quality conditions before dispatch.</span>
              <button
                type="button"
                disabled={busy}
                onClick={handleAcknowledge}
                className="px-3 py-1.5 bg-forest-800 text-cream-50 font-medium rounded-md cursor-pointer"
              >
                Acknowledge Terms
              </button>
            </div>
          )}

          {/* Seller Pickup Verification Form */}
          {isSeller && activeDeal.status === 'ACCEPTED' && (
            <form onSubmit={handleVerifyPickup} className="border-t border-cream-200 pt-4 space-y-3">
              <h4 className="text-sm font-semibold text-forest-950">Verify Pickup Code & Record Weight</h4>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value)}
                  placeholder="Enter 6-char code"
                  className="min-h-[40px] px-3 border border-cream-300 rounded-lg text-sm font-mono uppercase"
                  required
                />
                <input
                  type="number"
                  step="0.01"
                  value={actualWeight}
                  onChange={(e) => setActualWeight(e.target.value)}
                  placeholder={`Actual qtl (${activeDeal.quantityQuintals})`}
                  className="min-h-[40px] px-3 border border-cream-300 rounded-lg text-sm font-mono tabular-nums"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[40px] px-4 bg-forest-800 text-cream-50 text-sm font-medium rounded-lg hover:bg-forest-900 cursor-pointer"
                >
                  Verify Pickup
                </button>
              </div>
              <input
                type="text"
                value={weighNotes}
                onChange={(e) => setWeighNotes(e.target.value)}
                placeholder="Weighment slip / inspection notes (optional)"
                className="w-full min-h-[40px] px-3 border border-cream-300 rounded-lg text-sm"
              />
            </form>
          )}

          {/* Adjustment Approval Status */}
          {activeDeal.status === 'ADJUSTMENT_PROPOSED' && activeDeal.adjustmentProposedTotalInr && (
            <div className="bg-gold-50 border border-gold-100 rounded-lg p-4 text-sm space-y-2">
              <div className="font-semibold text-forest-950">
                Proposed Adjustment: {formatInr(activeDeal.adjustmentProposedTotalInr)}
              </div>
              <p className="text-xs text-ink-700">{activeDeal.adjustmentReason}</p>
              <div className="text-xs text-ink-500">
                Seller approved: {activeDeal.adjustmentApprovedBySeller ? 'Yes' : 'Pending'} · Buyer approved: {activeDeal.adjustmentApprovedByBuyer ? 'Yes' : 'Pending'}
              </div>
              {((isSeller && !activeDeal.adjustmentApprovedBySeller) || (isBuyer && !activeDeal.adjustmentApprovedByBuyer)) && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleApproveAdjustment}
                  className="px-3 py-1.5 bg-forest-800 text-cream-50 text-xs font-medium rounded-md cursor-pointer"
                >
                  Approve Adjusted Terms
                </button>
              )}
            </div>
          )}

          {/* Payment Tracking (No Fake Self-Confirmations) */}
          <form onSubmit={handleLogPaymentInitiation} className="border-t border-cream-200 pt-4 space-y-2.5">
            <h4 className="text-sm font-semibold text-forest-950">Payment Reconciliation Tracking</h4>
            <p className="text-xs text-ink-500">
              Logging a transfer marks it strictly as Awaiting Provider Confirmation. Final settlement confirmation requires a verified gateway webhook or authorized admin audit.
            </p>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={paymentRef}
                onChange={(e) => setPaymentRef(e.target.value)}
                placeholder="External bank / UTR reference note (optional)"
                className="flex-1 min-h-[40px] px-3 border border-cream-300 rounded-lg text-sm"
              />
              <button
                type="submit"
                disabled={busy}
                className="min-h-[40px] px-4 border border-forest-800 text-forest-900 text-xs font-medium rounded-lg hover:bg-forest-50 cursor-pointer whitespace-nowrap"
              >
                Mark Payment Initiated
              </button>
            </div>
          </form>

          {/* Propose Weight/Grade Adjustment */}
          <form onSubmit={handleProposeAdjustment} className="border-t border-cream-200 pt-4 space-y-2.5">
            <h4 className="text-sm font-semibold text-forest-950">Propose Quantity or Quality Adjustment</h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="number"
                min="1"
                value={adjTotal}
                onChange={(e) => setAdjTotal(e.target.value)}
                placeholder="Revised total (₹)"
                className="min-h-[40px] px-3 border border-cream-300 rounded-lg text-sm font-mono tabular-nums"
              />
              <input
                type="text"
                value={adjReason}
                onChange={(e) => setAdjReason(e.target.value)}
                placeholder="Reason (e.g. moisture variance)"
                className="min-h-[40px] px-3 border border-cream-300 rounded-lg text-sm"
              />
              <button
                type="submit"
                disabled={busy}
                className="min-h-[40px] px-4 border border-cream-300 text-ink-900 text-xs font-medium rounded-lg hover:bg-cream-50 cursor-pointer"
              >
                Propose Adjustment
              </button>
            </div>
          </form>

          {/* Open Dispute */}
          <form onSubmit={handleOpenDispute} className="border-t border-cream-200 pt-4 space-y-2.5">
            <div className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-900">
              <ShieldAlert className="w-4 h-4 text-gold-700" />
              Report Issue or Open Dispute
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                value={disputeReason}
                onChange={(e) => setDisputeReason(e.target.value)}
                placeholder="Issue summary"
                className="min-h-[40px] px-3 border border-cream-300 rounded-lg text-sm"
              />
              <input
                type="text"
                value={disputeDesc}
                onChange={(e) => setDisputeDesc(e.target.value)}
                placeholder="Details for admin review"
                className="min-h-[40px] px-3 border border-cream-300 rounded-lg text-sm"
              />
              <button
                type="submit"
                disabled={busy}
                className="min-h-[40px] px-4 border border-red-200 text-red-700 text-xs font-medium rounded-lg hover:bg-red-50 cursor-pointer"
              >
                Submit Dispute
              </button>
            </div>
          </form>

          {error && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</div>}
          {msg && <div className="text-sm text-forest-900 bg-forest-50 border border-forest-200 rounded-lg px-3 py-2">{msg}</div>}
        </div>
      </div>
    </div>
  );
}
