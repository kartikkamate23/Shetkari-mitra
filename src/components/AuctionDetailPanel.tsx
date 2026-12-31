import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Truck } from 'lucide-react';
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
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase.ts';
import {
  compareOffersByNetProceeds,
  deliveryModeLabel,
  estimateCommercialTransport,
  formatInr,
  formatIstTime,
  generatePickupCode,
  verificationLabel,
} from '../lib/domain.ts';
import type { Bid, BidDeliveryMode, ConnectionHealth, CropListing, PaymentSchedule, UserProfile } from '../lib/types.ts';

interface AuctionDetailPanelProps {
  listing: CropListing;
  user: UserProfile;
  serverOffsetMs: number;
  isOnline?: boolean;
  connectionHealth?: ConnectionHealth;
  onBack: () => void;
  onDealCreated: (dealId: string) => void;
}

export function AuctionDetailPanel({
  listing,
  user,
  serverOffsetMs,
  isOnline = true,
  connectionHealth,
  onBack,
  onDealCreated,
}: AuctionDetailPanelProps) {
  const effectiveHealth: ConnectionHealth = connectionHealth ?? (isOnline ? 'live' : 'offline');
  const [bids, setBids] = useState<Bid[]>([]);
  const [loadingBids, setLoadingBids] = useState(true);
  const [nowMs, setNowMs] = useState(() => Date.now() + serverOffsetMs);

  // Bid form state
  const suggestedMin =
    listing.highestBidAmountInr > 0
      ? listing.highestBidAmountInr + listing.minBidIncrementInr
      : Math.max(listing.minimumAcceptableInr || 0, Math.round(listing.expectedTotalInr * 0.9));
  const [bidAmount, setBidAmount] = useState(String(suggestedMin));
  const [bidDeliveryMode, setBidDeliveryMode] = useState<BidDeliveryMode>('buyer_pickup');
  const [sellerTransportCost, setSellerTransportCost] = useState('4000');
  const [sellerHandlingCost, setSellerHandlingCost] = useState('0');
  const [paymentSchedule, setPaymentSchedule] = useState<PaymentSchedule>('immediate');
  const [qualityTerms, setQualityTerms] = useState('Standard farm crate weighment check');
  const [proxyMax, setProxyMax] = useState('');
  const [bidNote, setBidNote] = useState('');
  const [submittingBid, setSubmittingBid] = useState(false);
  const [acceptingBidId, setAcceptingBidId] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState('');
  const [actionError, setActionError] = useState('');

  // Transport calculator
  const [distanceKm, setDistanceKm] = useState('45');
  const [roundTrip, setRoundTrip] = useState(true);

  const isSeller = listing.sellerId === user.uid;
  const closesAtMs = new Date(listing.closesAtIso).getTime();
  const remainingSec = Math.max(0, Math.floor((closesAtMs - nowMs) / 1000));
  const mm = String(Math.floor(remainingSec / 60)).padStart(2, '0');
  const ss = String(remainingSec % 60).padStart(2, '0');
  const hh = Math.floor(remainingSec / 3600);
  const countdownText = hh > 0 ? `${hh}h ${String(Math.floor((remainingSec % 3600) / 60)).padStart(2, '0')}m ${ss}s` : `${mm}:${ss}`;

  useEffect(() => {
    const id = setInterval(() => {
      setNowMs(Date.now() + serverOffsetMs);
    }, 1000);
    return () => clearInterval(id);
  }, [serverOffsetMs]);

  useEffect(() => {
    setLoadingBids(true);
    const q = query(
      collection(db, 'listings', listing.id, 'bids'),
      orderBy('amountInr', 'desc'),
      limit(50)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as Bid);
        setBids(list);
        setLoadingBids(false);
      },
      (err) => {
        setLoadingBids(false);
        handleFirestoreError(err, OperationType.LIST, `listings/${listing.id}/bids`);
      }
    );
    return unsub;
  }, [listing.id]);

  const rankedOffers = useMemo(
    () => compareOffersByNetProceeds(bids, listing.quantityQuintals),
    [bids, listing.quantityQuintals]
  );

  const uniqueBiddersCount = useMemo(
    () => new Set(bids.map((b) => b.bidderId)).size,
    [bids]
  );

  const priceImprovementPct = useMemo(() => {
    if (!listing.highestBidAmountInr || !listing.expectedTotalInr) return null;
    return Number(
      (((listing.highestBidAmountInr - listing.expectedTotalInr) / listing.expectedTotalInr) * 100).toFixed(1)
    );
  }, [listing.highestBidAmountInr, listing.expectedTotalInr]);

  const transportPreview = useMemo(
    () => estimateCommercialTransport(listing.quantityQuintals, Number(distanceKm) || 0, roundTrip),
    [listing.quantityQuintals, distanceKm, roundTrip]
  );

  const handlePlaceBid = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError('');
    setActionMsg('');

    if (!isOnline) {
      return setActionError('Internet connection lost. Live bidding is paused and bids are never queued while offline.');
    }
    const amount = Math.round(Number(bidAmount) || 0);
    const transportCost = bidDeliveryMode === 'seller_delivery' ? Math.max(0, Number(sellerTransportCost) || 0) : 0;
    const handlingCost = Math.max(0, Number(sellerHandlingCost) || 0);
    const idempotencyKey = `${user.uid}-${listing.id}-${amount}-${Date.now()}`;
    const bidId = `bid-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    if (isSeller) {
      return setActionError('Self-bidding is blocked. Sellers cannot bid on their own lot.');
    }
    if (listing.auctionStatus !== 'OPEN') {
      return setActionError('This auction is not currently open for bids.');
    }
    if (remainingSec <= 0) {
      return setActionError('Authoritative auction window has closed.');
    }

    setSubmittingBid(true);
    try {
      const idToken = await auth.currentUser?.getIdToken();
      if (!idToken) {
        throw new Error('Please sign in again before placing a bid.');
      }

      const valRes = await fetch('/api/auctions/validate-bid', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          idempotencyKey,
          listingId: listing.id,
          sellerId: listing.sellerId,
          auctionStatus: listing.auctionStatus,
          opensAtIso: listing.opensAtIso,
          closesAtIso: listing.closesAtIso,
          highestBidAmountInr: listing.highestBidAmountInr || 0,
          minBidIncrementInr: listing.minBidIncrementInr || 100,
          antiSnipingExtensions: listing.antiSnipingExtensions || 0,
          bidAmountInr: amount,
        }),
      });
      const valData = (await valRes.json()) as {
        valid?: boolean;
        error?: string;
        nextClosesAtIso?: string;
        nextExtensions?: number;
      };
      if (!valRes.ok || !valData.valid) {
        throw new Error(valData.error || 'Server rejected this bid.');
      }

      await runTransaction(db, async (tx) => {
        const listingRef = doc(db, 'listings', listing.id);
        const snap = await tx.get(listingRef);
        if (!snap.exists()) throw new Error('Listing no longer exists.');
        const current = snap.data() as CropListing;

        if (current.auctionStatus !== 'OPEN') {
          throw new Error('Auction closed before your bid arrived.');
        }
        const minRequired =
          current.highestBidAmountInr > 0
            ? current.highestBidAmountInr + current.minBidIncrementInr
            : 1;
        if (amount < minRequired) {
          throw new Error(`Bid must be at least ${formatInr(minRequired)}.`);
        }

        const nextClosesIso = valData.nextClosesAtIso || current.closesAtIso;
        const nextExt =
          typeof valData.nextExtensions === 'number'
            ? valData.nextExtensions
            : current.antiSnipingExtensions || 0;

        const bidRef = doc(db, 'listings', listing.id, 'bids', bidId);
        tx.set(bidRef, {
          id: bidId,
          listingId: listing.id,
          bidderId: user.uid,
          bidderName: user.businessName || user.displayName || 'Buyer',
          bidderDistrict: user.district || 'Maharashtra',
          bidderRole: user.activeRole,
          bidderVerificationStatus: user.verificationStatus,
          amountInr: amount,
          pricePerQuintalInr: Number((amount / Math.max(current.quantityQuintals, 0.01)).toFixed(2)),
          deliveryMode: bidDeliveryMode,
          estimatedSellerTransportCostInr: transportCost,
          estimatedSellerHandlingCostInr: handlingCost,
          paymentSchedule,
          qualityTerms: qualityTerms.trim().slice(0, 300),
          note: bidNote.trim().slice(0, 300),
          idempotencyKey,
          ...(proxyMax ? { proxyMaxInr: Math.max(amount, Number(proxyMax) || amount) } : {}),
          createdAt: serverTimestamp(),
        });

        tx.update(listingRef, {
          highestBidAmountInr: amount,
          highestBidId: bidId,
          highestBidderId: user.uid,
          highestBidderName: user.businessName || user.displayName || 'Buyer',
          bidCount: (current.bidCount || 0) + 1,
          closesAtIso: nextClosesIso,
          antiSnipingExtensions: nextExt,
          updatedAt: serverTimestamp(),
        });
      });

      // Notify seller (best-effort)
      const notifId = `ntf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      await setDoc(doc(db, 'notifications', notifId), {
        id: notifId,
        senderId: user.uid,
        recipientId: listing.sellerId,
        type: 'NEW_HIGH_BID',
        title: `New bid on ${listing.commodity}: ${formatInr(amount)}`,
        body: `${user.businessName || user.displayName} placed a ${bidDeliveryMode === 'buyer_pickup' ? 'farm-pickup' : 'seller-delivery'} bid.`,
        targetView: 'auctions',
        targetId: listing.id,
        read: false,
        dedupKey: `bid-${bidId}`,
        createdAt: serverTimestamp(),
      });

      setActionMsg(`Bid of ${formatInr(amount)} recorded.`);
      setBidAmount(String(amount + listing.minBidIncrementInr));
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to submit bid.');
    } finally {
      setSubmittingBid(false);
    }
  };

  const handleAcceptOffer = async (offer: ReturnType<typeof compareOffersByNetProceeds>[number]) => {
    setActionError('');
    setActionMsg('');
    if (!isSeller) return;
    if (listing.auctionStatus === 'ACCEPTED') {
      return setActionError('This crop lot has already been sold.');
    }

    setAcceptingBidId(offer.bid.id);
    const dealId = `deal-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const pickupCode = generatePickupCode();
    const expiresIso = new Date(Date.now() + 72 * 3600 * 1000).toISOString();

    try {
      await runTransaction(db, async (tx) => {
        const listingRef = doc(db, 'listings', listing.id);
        const snap = await tx.get(listingRef);
        if (!snap.exists()) throw new Error('Listing not found.');
        const current = snap.data() as CropListing;
        if (current.auctionStatus === 'ACCEPTED' || current.acceptedDealId) {
          throw new Error('This lot has already been sold to another offer.');
        }

        const dealRef = doc(db, 'deals', dealId);
        tx.set(dealRef, {
          id: dealId,
          listingId: current.id,
          acceptedBidId: offer.bid.id,
          sellerId: current.sellerId,
          sellerName: current.sellerName,
          buyerId: offer.bid.bidderId,
          buyerName: offer.bid.bidderName,
          commodity: current.commodity,
          variety: current.variety,
          grade: current.grade,
          quantityValue: current.quantityValue,
          quantityUnit: current.quantityUnit,
          quantityQuintals: current.quantityQuintals,
          agreedTotalInr: offer.grossAmountInr,
          pricePerQuintalInr: offer.bid.pricePerQuintalInr,
          deliveryMode: offer.bid.deliveryMode,
          sellerTransportCostInr: offer.sellerTransportCostInr,
          handlingCostInr: offer.sellerHandlingCostInr,
          estimatedNetProceedsInr: offer.estimatedNetProceedsInr,
          paymentTerms: offer.bid.paymentSchedule,
          qualityTerms: offer.bid.qualityTerms,
          status: 'ACCEPTED',
          sellerAcknowledged: true,
          buyerAcknowledged: false,
          agreementVersion: 1,
          pickupCodeDisplay: pickupCode,
          pickupExpiresAtIso: expiresIso,
          paymentStatus: 'PENDING',
          agreementSource: 'platform_confirmation_not_govt_cert',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        tx.update(listingRef, {
          auctionStatus: 'ACCEPTED',
          acceptedDealId: dealId,
          updatedAt: serverTimestamp(),
        });
      });

      const notifId = `ntf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      await setDoc(doc(db, 'notifications', notifId), {
        id: notifId,
        senderId: user.uid,
        recipientId: offer.bid.bidderId,
        type: 'OFFER_ACCEPTED',
        title: `Offer accepted for ${listing.commodity}`,
        body: `Deal confirmed at ${formatInr(offer.grossAmountInr)}. Pickup pass is ready in Deals & Pickup.`,
        targetView: 'deals',
        targetId: dealId,
        read: false,
        dedupKey: `deal-${dealId}`,
        createdAt: serverTimestamp(),
      });

      onDealCreated(dealId);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to accept offer.');
    } finally {
      setAcceptingBidId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-forest-800 hover:text-forest-950 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Auctions
        </button>
        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${
            effectiveHealth === 'live'
              ? 'bg-forest-50 border-forest-200 text-forest-800'
              : effectiveHealth === 'reconnecting'
              ? 'bg-gold-50 border-gold-200 text-gold-700'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              effectiveHealth === 'live'
                ? 'bg-forest-600'
                : effectiveHealth === 'reconnecting'
                ? 'bg-gold-600 animate-pulse'
                : 'bg-red-600'
            }`}
          />
          {effectiveHealth === 'live' ? 'Live' : effectiveHealth === 'reconnecting' ? 'Reconnecting' : 'Offline'}
        </span>
      </div>

      {/* Lot Header */}
      <div className="bg-white border border-cream-200 rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-5 relative min-h-[240px] bg-cream-100">
          <img
            src={listing.imageUrl}
            alt={`${listing.commodity} ${listing.variety}`}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent flex items-end p-5">
            <div className="text-cream-50">
              <div className="text-xs opacity-90">
                {listing.sellerState ? `${listing.sellerState} · ` : ''}{listing.sellerDistrict} · {listing.sellerVillage} · Grade {listing.grade}
              </div>
              <h2 className="text-2xl font-semibold mt-0.5">
                {listing.commodity} — {listing.variety || 'Farm Lot'}
              </h2>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 p-6 flex flex-col justify-between gap-5">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pb-4 border-b border-cream-200">
            <div>
              <div className="text-xs text-ink-500">Status</div>
              <div className="text-sm font-semibold text-forest-900 mt-0.5">{listing.auctionStatus}</div>
            </div>
            <div>
              <div className="text-xs text-ink-500">Time Remaining</div>
              <div className="text-sm font-mono font-semibold text-gold-700 tabular-nums mt-0.5">
                {listing.auctionStatus === 'OPEN' ? countdownText : formatIstTime(listing.opensAtIso)}
              </div>
            </div>
            <div>
              <div className="text-xs text-ink-500">Lot Quantity</div>
              <div className="text-sm font-mono font-semibold text-forest-950 tabular-nums mt-0.5">
                {listing.quantityQuintals} qtl
              </div>
            </div>
            <div>
              <div className="text-xs text-ink-500">Current Best Bid</div>
              <div className="text-sm font-mono font-semibold text-forest-900 tabular-nums mt-0.5">
                {listing.highestBidAmountInr > 0 ? formatInr(listing.highestBidAmountInr) : 'No bids yet'}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
            <div>
              <span className="text-xs text-ink-500 block">Seller Asking Price</span>
              <span className="font-mono font-semibold text-ink-900 tabular-nums">
                {formatInr(listing.expectedTotalInr)} ({formatInr(listing.expectedPerQuintalInr)}/qtl)
              </span>
            </div>
            <div>
              <span className="text-xs text-ink-500 block">External AGMARKNET Modal</span>
              <span className="font-mono font-medium text-gold-700 tabular-nums">
                {listing.mandiModalPerQuintalInr > 0
                  ? `${formatInr(listing.mandiModalPerQuintalInr)}/qtl`
                  : 'Unavailable'}
              </span>
            </div>
            <div>
              <span className="text-xs text-ink-500 block">Delivery Preference</span>
              <span className="text-ink-900 font-medium">{deliveryModeLabel(listing.deliveryMode)}</span>
            </div>
          </div>

          <p className="text-sm text-ink-500 leading-relaxed">
            {listing.qualityNotes} Packaging: {listing.packagingDetails}. Seller: {listing.sellerName} ({verificationLabel(listing.sellerVerificationStatus)}).
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Live Bid Stream & Net Proceeds Offer Comparison */}
        <div className="lg:col-span-7 bg-white border border-cream-200 rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-cream-200 pb-3">
            <div>
              <h3 className="text-base font-semibold text-forest-950">
                Offers Ranked by Estimated Net Proceeds
              </h3>
              <p className="text-xs text-ink-500">
                Estimated net = Gross bid − seller transport − handling. Highest gross bid is not always highest net return.
              </p>
            </div>
            <span className="text-xs font-mono text-ink-500 tabular-nums">{bids.length} total offers</span>
          </div>

          {loadingBids ? (
            <div className="space-y-3">
              <div className="h-16 bg-cream-100 rounded-lg animate-pulse" />
              <div className="h-16 bg-cream-100 rounded-lg animate-pulse" />
            </div>
          ) : rankedOffers.length === 0 ? (
            <div className="py-10 text-center text-sm text-ink-500">
              No offers submitted yet for this lot. Minimum starting increment is {formatInr(listing.minBidIncrementInr)}.
            </div>
          ) : (
            <div className="divide-y divide-cream-200">
              {rankedOffers.map((item, idx) => (
                <div key={item.bid.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="font-semibold text-forest-950">
                        {idx + 1}. {item.bid.bidderName}
                      </span>
                      <span className="text-xs text-ink-500">
                        {item.bid.bidderDistrict} · {verificationLabel(item.bid.bidderVerificationStatus)}
                      </span>
                      {item.isBestNet && (
                        <span className="text-xs font-semibold text-forest-700">
                          Highest Net Return
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-ink-500">
                      Gross <span className="font-mono tabular-nums text-ink-900">{formatInr(item.grossAmountInr)}</span>
                      {' · '}
                      Transport <span className="font-mono tabular-nums text-ink-900">−{formatInr(item.sellerTransportCostInr)}</span>
                      {item.sellerHandlingCostInr > 0 && (
                        <>
                          {' · '}
                          Handling <span className="font-mono tabular-nums text-ink-900">−{formatInr(item.sellerHandlingCostInr)}</span>
                        </>
                      )}
                      {' · '}
                      {item.bid.paymentSchedule === 'immediate' ? 'Immediate payment' : item.bid.paymentSchedule === 'within_48h' ? '48h settlement' : '7d settlement'}
                    </div>
                    <div className="text-xs text-forest-800">{item.explanation.join(' · ')}</div>
                  </div>

                  <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                    <div className="text-right">
                      <div className="text-xs text-ink-500">Est. Net Proceeds</div>
                      <div className="text-lg font-mono font-semibold text-forest-950 tabular-nums">
                        {formatInr(item.estimatedNetProceedsInr)}
                      </div>
                    </div>

                    {isSeller && listing.auctionStatus !== 'ACCEPTED' && (
                      <button
                        type="button"
                        disabled={acceptingBidId !== null}
                        onClick={() => handleAcceptOffer(item)}
                        className="px-4 py-2 text-xs font-medium bg-forest-800 text-cream-50 rounded-lg hover:bg-forest-900 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                      >
                        {acceptingBidId === item.bid.id ? 'Confirming…' : 'Accept This Offer'}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {actionError && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{actionError}</div>}
          {actionMsg && <div className="text-sm text-forest-900 bg-forest-50 border border-forest-200 rounded-lg px-3 py-2">{actionMsg}</div>}
        </div>

        {/* Right: Place Bid OR Vehicle Transport Calculator */}
        <div className="lg:col-span-5 space-y-6">
          {!isSeller ? (
            <form onSubmit={handlePlaceBid} className="bg-white border border-cream-200 rounded-xl p-6 space-y-4">
              <h3 className="text-base font-semibold text-forest-950">Submit Live Bid</h3>
              <p className="text-xs text-ink-500">
                Server-validated bid increment: <span className="font-mono tabular-nums">{formatInr(listing.minBidIncrementInr)}</span>. Historical bids cannot be altered.
              </p>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-ink-700">Bid Total Amount (₹)</span>
                <input
                  type="number"
                  min={1}
                  value={bidAmount}
                  onChange={(e) => setBidAmount(e.target.value)}
                  className="w-full min-h-[42px] px-3 border border-cream-300 rounded-lg text-sm font-mono tabular-nums"
                  required
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-ink-700">Pickup / Delivery</span>
                  <select
                    value={bidDeliveryMode}
                    onChange={(e) => setBidDeliveryMode(e.target.value as BidDeliveryMode)}
                    className="w-full min-h-[42px] px-3 border border-cream-300 rounded-lg text-sm bg-white"
                  >
                    <option value="buyer_pickup">Buyer Farm Pickup (₹0)</option>
                    <option value="seller_delivery">Seller Must Deliver</option>
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-ink-700">Payment Schedule</span>
                  <select
                    value={paymentSchedule}
                    onChange={(e) => setPaymentSchedule(e.target.value as PaymentSchedule)}
                    className="w-full min-h-[42px] px-3 border border-cream-300 rounded-lg text-sm bg-white"
                  >
                    <option value="immediate">Immediate</option>
                    <option value="within_48h">Within 48h</option>
                    <option value="within_7d">Within 7 days</option>
                  </select>
                </label>
              </div>

              {bidDeliveryMode === 'seller_delivery' && (
                <div className="grid grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-ink-700">Est. Seller Transport (₹)</span>
                    <input
                      type="number"
                      min="0"
                      value={sellerTransportCost}
                      onChange={(e) => setSellerTransportCost(e.target.value)}
                      className="w-full min-h-[42px] px-3 border border-cream-300 rounded-lg text-sm font-mono tabular-nums"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-ink-700">Handling Charges (₹)</span>
                    <input
                      type="number"
                      min="0"
                      value={sellerHandlingCost}
                      onChange={(e) => setSellerHandlingCost(e.target.value)}
                      className="w-full min-h-[42px] px-3 border border-cream-300 rounded-lg text-sm font-mono tabular-nums"
                    />
                  </label>
                </div>
              )}

              <label className="block space-y-1">
                <span className="text-xs font-medium text-ink-700">Quality Inspection Terms</span>
                <input
                  type="text"
                  value={qualityTerms}
                  onChange={(e) => setQualityTerms(e.target.value)}
                  className="w-full min-h-[42px] px-3 border border-cream-300 rounded-lg text-sm"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-ink-700">Approved Proxy Max (Opt.)</span>
                  <input
                    type="number"
                    min="0"
                    value={proxyMax}
                    onChange={(e) => setProxyMax(e.target.value)}
                    placeholder="Private ceiling"
                    className="w-full min-h-[42px] px-3 border border-cream-300 rounded-lg text-sm font-mono tabular-nums"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-ink-700">Note (Opt.)</span>
                  <input
                    type="text"
                    value={bidNote}
                    onChange={(e) => setBidNote(e.target.value)}
                    placeholder="Truck ready tomorrow"
                    className="w-full min-h-[42px] px-3 border border-cream-300 rounded-lg text-sm"
                  />
                </label>
              </div>

              <button
                type="submit"
                disabled={submittingBid || !isOnline || listing.auctionStatus !== 'OPEN' || remainingSec <= 0}
                className="w-full min-h-[44px] bg-forest-800 text-cream-50 text-sm font-medium rounded-lg hover:bg-forest-900 disabled:opacity-50 cursor-pointer"
              >
                {!isOnline ? 'Offline — Bidding Paused' : submittingBid ? 'Submitting Bid…' : 'Confirm & Place Bid'}
              </button>
            </form>
          ) : (
            <div className="bg-cream-50 border border-cream-200 rounded-xl p-5 text-sm text-ink-700 space-y-2">
              <div className="font-semibold text-forest-950">You own this crop lot</div>
              <p className="text-xs text-ink-500 leading-relaxed">
                Self-bidding is prevented server-side. Review competing offers ranked by estimated net proceeds on the left and explicitly select your preferred buyer when ready.
              </p>
            </div>
          )}

          {/* Commercial Vehicle Transport Intelligence */}
          <div className="bg-white border border-cream-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-2 text-forest-950">
              <Truck className="w-4 h-4 text-forest-700" />
              <h3 className="text-sm font-semibold">Commercial Vehicle Transport Estimate</h3>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs text-ink-500">One-way Road km</span>
                <input
                  type="number"
                  min="1"
                  max="2000"
                  value={distanceKm}
                  onChange={(e) => setDistanceKm(e.target.value)}
                  className="w-full min-h-[40px] px-3 border border-cream-300 rounded-lg text-sm font-mono tabular-nums"
                />
              </label>
              <label className="flex items-center gap-2 text-xs text-ink-700 pt-5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={roundTrip}
                  onChange={(e) => setRoundTrip(e.target.checked)}
                  className="accent-forest-800"
                />
                Round-trip distance
              </label>
            </div>

            <div className="text-xs space-y-1.5 border-t border-cream-200 pt-3">
              <div className="flex justify-between gap-2">
                <span className="text-ink-500">Suitable Vehicle</span>
                <span className="font-medium text-ink-900 text-right">{transportPreview.recommendedVehicle.label}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-ink-500">Estimated Total Cost</span>
                <span className="font-mono font-semibold text-forest-950 tabular-nums">
                  {formatInr(transportPreview.estimatedCostInr)} ({transportPreview.tripsRequired} trip)
                </span>
              </div>
              <div className="text-[11px] text-ink-400">{transportPreview.distanceSourceNote}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
