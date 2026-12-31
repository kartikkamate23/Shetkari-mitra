import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase.ts';
import {
  calculateUnitPrices,
  convertQuantity,
  DEFAULT_AUCTION_WINDOWS,
  evaluateFairPrice,
  formatInr,
  formatWindowSchedule,
  getCropImage,
} from '../lib/domain.ts';
import { ALL_STATE_NAMES, getDistrictsForState } from '../lib/indiaGeo.ts';
import type {
  AuctionType,
  AuctionWindow,
  CommodityCategory,
  CropGrade,
  DeliveryMode,
  MarketObservation,
  PaymentSchedule,
  QuantityUnit,
  UserProfile,
} from '../lib/types.ts';

export interface ListingDraftPrefill {
  commodity?: string;
  variety?: string;
  grade?: CropGrade;
  quantityValue?: number;
  quantityUnit?: QuantityUnit;
  expectedTotalInr?: number;
  district?: string;
  deliveryMode?: DeliveryMode;
}

interface ListingFormModalProps {
  open: boolean;
  onClose: () => void;
  user: UserProfile;
  windows: AuctionWindow[];
  observations?: MarketObservation[];
  prefill?: ListingDraftPrefill | null;
  onCreated?: (listingId: string) => void;
}

export function ListingFormModal({
  open,
  onClose,
  user,
  windows,
  observations = [],
  prefill,
  onCreated,
}: ListingFormModalProps) {
  const availableWindows = windows.length ? windows : DEFAULT_AUCTION_WINDOWS;
  const [step, setStep] = useState<'edit' | 'review'>('edit');
  const [commodity, setCommodity] = useState('Onion');
  const [category, setCategory] = useState<CommodityCategory>('vegetables');
  const [variety, setVariety] = useState('Nashik Red');
  const [grade, setGrade] = useState<CropGrade>('A');
  const [quantityValue, setQuantityValue] = useState('100');
  const [quantityUnit, setQuantityUnit] = useState<QuantityUnit>('quintal');
  const [expectedTotalInr, setExpectedTotalInr] = useState('185000');
  const [minimumAcceptableInr, setMinimumAcceptableInr] = useState('170000');
  const [sellerState, setSellerState] = useState(user.state || 'Maharashtra');
  const [district, setDistrict] = useState(user.district || 'Nashik');
  const [taluka, setTaluka] = useState(user.taluka || '');
  const [pincode, setPincode] = useState(user.pincode || '');
  const [village, setVillage] = useState(user.village || '');
  const [partialAllowed, setPartialAllowed] = useState(false);
  const [deliveryMode, setDeliveryMode] = useState<DeliveryMode>('farm_pickup');
  const [paymentPreference, setPaymentPreference] = useState<PaymentSchedule>('immediate');
  const [auctionWindowId, setAuctionWindowId] = useState(availableWindows[0].id);
  const [auctionType, setAuctionType] = useState<AuctionType>('forward');
  const [openImmediatelyForTesting, setOpenImmediatelyForTesting] = useState(true);
  const [harvestDate, setHarvestDate] = useState(new Date().toISOString().slice(0, 10));
  const [availabilityDate, setAvailabilityDate] = useState(new Date().toISOString().slice(0, 10));
  const [packagingDetails, setPackagingDetails] = useState('50kg mesh jute bags');
  const [qualityNotes, setQualityNotes] = useState('Sorted farm lot, uniform grading, clean dry surface.');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!prefill) return;
    if (prefill.commodity) setCommodity(prefill.commodity);
    if (prefill.variety) setVariety(prefill.variety);
    if (prefill.grade) setGrade(prefill.grade);
    if (prefill.quantityValue && prefill.quantityValue > 0) setQuantityValue(String(prefill.quantityValue));
    if (prefill.quantityUnit) setQuantityUnit(prefill.quantityUnit);
    if (prefill.expectedTotalInr && prefill.expectedTotalInr > 0) {
      setExpectedTotalInr(String(prefill.expectedTotalInr));
      setMinimumAcceptableInr(String(Math.round(prefill.expectedTotalInr * 0.92)));
    }
    if (prefill.district) setDistrict(prefill.district);
    if (prefill.deliveryMode) setDeliveryMode(prefill.deliveryMode);
    setStep('edit');
  }, [prefill, open]);

  if (!open) return null;

  const qtyNum = Number(quantityValue) || 0;
  const totalNum = Number(expectedTotalInr) || 0;
  const minNum = Number(minimumAcceptableInr) || 0;
  const conv = convertQuantity(qtyNum, quantityUnit);
  const unitPrices = calculateUnitPrices(totalNum, qtyNum, quantityUnit);
  const fairPrice = evaluateFairPrice({
    commodity,
    district,
    quantityValue: qtyNum,
    quantityUnit,
    expectedTotalInr: totalNum,
    observations,
  });
  const bench = {
    modal: fairPrice.comparableModalPerQuintalInr ?? 0,
    market: fairPrice.comparableMarket ?? 'No live AGMARKNET benchmark cached',
  };
  const selectedWindow = availableWindows.find((w) => w.id === auctionWindowId) ?? availableWindows[0];

  const handleReview = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!commodity.trim()) return setError('Enter commodity name.');
    if (qtyNum <= 0) return setError('Quantity must be greater than zero.');
    if (totalNum <= 0) return setError('Expected total price must be greater than zero.');
    if (minNum > totalNum) return setError('Minimum acceptable price cannot exceed expected total price.');
    setStep('review');
  };

  const handlePublish = async () => {
    setSubmitting(true);
    setError('');
    const listingId = `lot-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const now = Date.now();
    const opensAtIso = openImmediatelyForTesting
      ? new Date(now - 60 * 1000).toISOString()
      : new Date(now + 2 * 3600 * 1000).toISOString();
    const closesAtIso = openImmediatelyForTesting
      ? new Date(now + 60 * 60 * 1000).toISOString()
      : new Date(now + 3 * 3600 * 1000).toISOString();

    try {
      await setDoc(doc(db, 'listings', listingId), {
        id: listingId,
        sellerId: user.uid,
        sellerName: user.displayName || 'Seller',
        sellerState,
        sellerDistrict: district,
        sellerTaluka: taluka.trim().slice(0, 60),
        sellerPincode: pincode.trim().slice(0, 10),
        sellerVillage: village.trim() || `${district} Region`,
        sellerVerificationStatus: user.verificationStatus,
        partialAllowed,
        listingType: user.activeRole === 'trader' || user.activeRole === 'fpo' ? 'bulk_lot' : 'farm_lot',
        commodity: commodity.trim().slice(0, 80),
        category,
        variety: variety.trim().slice(0, 80),
        grade,
        quantityValue: qtyNum,
        quantityUnit,
        quantityKg: conv.kg,
        quantityQuintals: conv.quintals,
        expectedTotalInr: totalNum,
        expectedPerQuintalInr: unitPrices.perQuintal,
        minimumAcceptableInr: minNum,
        harvestDate,
        availabilityDate,
        deliveryMode,
        qualityNotes: qualityNotes.trim().slice(0, 400),
        packagingDetails: packagingDetails.trim().slice(0, 200),
        paymentPreference,
        imageUrl: getCropImage(commodity),
        auctionWindowId: selectedWindow.id,
        auctionStatus: openImmediatelyForTesting ? 'OPEN' : 'SCHEDULED',
        auctionType,
        opensAtIso,
        closesAtIso,
        antiSnipingExtensions: 0,
        minBidIncrementInr: selectedWindow.minBidIncrementInr || 500,
        highestBidAmountInr: 0,
        bidCount: 0,
        interestedCount: 0,
        mandiModalPerQuintalInr: bench.modal,
        mandiMarketName: bench.market,
        mandiObservationDate: new Date().toISOString().slice(0, 10),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const auditId = `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      await setDoc(doc(db, 'auditLogs', auditId), {
        id: auditId,
        actorId: user.uid,
        actorRole: user.activeRole,
        action: 'LISTING_PUBLISHED',
        entityType: 'listing',
        entityId: listingId,
        summary: `Published ${qtyNum} ${quantityUnit} ${commodity} lot at ${formatInr(totalNum)}`,
        createdAt: serverTimestamp(),
      });

      onCreated?.(listingId);
      setStep('edit');
      onClose();
    } catch (err) {
      setError('Failed to publish listing. Please check inputs and try again.');
      handleFirestoreError(err, OperationType.CREATE, `listings/${listingId}`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-forest-950/50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white border border-cream-200 rounded-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-cream-200 sticky top-0 bg-white">
          <div>
            <h2 className="text-lg font-semibold text-forest-950">
              {step === 'edit' ? 'List Crop Lot for Auction' : 'Review Listing Before Publishing'}
            </h2>
            <p className="text-xs text-ink-500">
              Exact address and personal phone number are never shown publicly.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 text-ink-500 hover:text-forest-950 rounded-lg hover:bg-cream-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {step === 'edit' ? (
          <form onSubmit={handleReview} className="p-6 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-ink-700">Commodity</span>
                <input
                  type="text"
                  value={commodity}
                  onChange={(e) => setCommodity(e.target.value)}
                  className="w-full min-h-[42px] px-3 border border-cream-300 rounded-lg text-sm"
                  placeholder="Onion"
                  required
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-ink-700">Variety</span>
                <input
                  type="text"
                  value={variety}
                  onChange={(e) => setVariety(e.target.value)}
                  className="w-full min-h-[42px] px-3 border border-cream-300 rounded-lg text-sm"
                  placeholder="Nashik Red"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-ink-700">Grade</span>
                <select
                  value={grade}
                  onChange={(e) => setGrade(e.target.value as CropGrade)}
                  className="w-full min-h-[42px] px-3 border border-cream-300 rounded-lg text-sm bg-white"
                >
                  <option value="A+">A+ (Export)</option>
                  <option value="A">A (Premium)</option>
                  <option value="B">B (Standard)</option>
                  <option value="FAQ">FAQ (Fair Avg)</option>
                </select>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-ink-700">Quantity</span>
                <input
                  type="number"
                  step="0.01"
                  min="0.1"
                  value={quantityValue}
                  onChange={(e) => setQuantityValue(e.target.value)}
                  className="w-full min-h-[42px] px-3 border border-cream-300 rounded-lg text-sm tabular-nums"
                  required
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-ink-700">Unit</span>
                <select
                  value={quantityUnit}
                  onChange={(e) => setQuantityUnit(e.target.value as QuantityUnit)}
                  className="w-full min-h-[42px] px-3 border border-cream-300 rounded-lg text-sm bg-white"
                >
                  <option value="kg">Kilograms (kg)</option>
                  <option value="quintal">Quintals (100 kg)</option>
                  <option value="tonne">Tonnes (1,000 kg)</option>
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-ink-700">Category</span>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as CommodityCategory)}
                  className="w-full min-h-[42px] px-3 border border-cream-300 rounded-lg text-sm bg-white"
                >
                  <option value="vegetables">Vegetables</option>
                  <option value="fruits">Fruits</option>
                  <option value="grains">Grains & Pulses</option>
                  <option value="institutional">Institutional Bulk</option>
                </select>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-ink-700">Expected Total Price (₹)</span>
                <input
                  type="number"
                  min="1"
                  value={expectedTotalInr}
                  onChange={(e) => setExpectedTotalInr(e.target.value)}
                  className="w-full min-h-[42px] px-3 border border-cream-300 rounded-lg text-sm tabular-nums"
                  required
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-ink-700">Minimum Acceptable Reserve (₹)</span>
                <input
                  type="number"
                  min="0"
                  value={minimumAcceptableInr}
                  onChange={(e) => setMinimumAcceptableInr(e.target.value)}
                  className="w-full min-h-[42px] px-3 border border-cream-300 rounded-lg text-sm tabular-nums"
                />
              </label>
            </div>

            <div className="bg-cream-50 border border-cream-200 rounded-lg p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div>
                <div className="text-ink-500">Weight Equiv.</div>
                <div className="font-mono font-semibold text-forest-950 tabular-nums mt-0.5">
                  {conv.quintals} qtl / {conv.kg.toLocaleString('en-IN')} kg
                </div>
              </div>
              <div>
                <div className="text-ink-500">Rate / kg</div>
                <div className="font-mono font-semibold text-forest-950 tabular-nums mt-0.5">
                  ₹{unitPrices.perKg.toFixed(2)}
                </div>
              </div>
              <div>
                <div className="text-ink-500">Rate / Quintal</div>
                <div className="font-mono font-semibold text-forest-950 tabular-nums mt-0.5">
                  {formatInr(unitPrices.perQuintal)}
                </div>
              </div>
              <div>
                <div className="text-ink-500">{bench.market}</div>
                <div className="font-mono font-semibold text-gold-700 tabular-nums mt-0.5">
                  {bench.modal > 0 ? `${formatInr(bench.modal)} / qtl` : 'No cached rate'}
                </div>
              </div>
              <div className="col-span-2 sm:col-span-4 border-t border-cream-200 pt-2.5 text-ink-700 leading-relaxed">
                <strong className="text-forest-950">Fair Price Check:</strong> {fairPrice.explanation}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-ink-700">State / Union Territory</span>
                <select
                  value={sellerState}
                  onChange={(e) => {
                    const nextState = e.target.value;
                    setSellerState(nextState);
                    const nextDistricts = getDistrictsForState(nextState);
                    if (nextDistricts[0]) setDistrict(nextDistricts[0].name);
                  }}
                  className="w-full min-h-[42px] px-3 border border-cream-300 rounded-lg text-sm bg-white"
                >
                  {ALL_STATE_NAMES.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-ink-700">District</span>
                <select
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  className="w-full min-h-[42px] px-3 border border-cream-300 rounded-lg text-sm bg-white"
                >
                  {getDistrictsForState(sellerState).map((d) => (
                    <option key={d.code} value={d.name}>{d.name}</option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-ink-700">Taluka / Tehsil / Block (Opt.)</span>
                <input
                  type="text"
                  value={taluka}
                  onChange={(e) => setTaluka(e.target.value)}
                  placeholder="e.g. Niphad"
                  className="w-full min-h-[42px] px-3 border border-cream-300 rounded-lg text-sm"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-ink-700">PIN Code & Village Area</span>
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    maxLength={6}
                    value={pincode}
                    onChange={(e) => setPincode(e.target.value.replace(/\D/g, ''))}
                    placeholder="PIN"
                    className="col-span-1 min-h-[42px] px-2.5 border border-cream-300 rounded-lg text-sm font-mono tabular-nums"
                  />
                  <input
                    type="text"
                    value={village}
                    onChange={(e) => setVillage(e.target.value)}
                    placeholder="Lasalgaon Area"
                    className="col-span-2 min-h-[42px] px-3 border border-cream-300 rounded-lg text-sm"
                  />
                </div>
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-ink-700">Pickup / Delivery Preference</span>
                <select
                  value={deliveryMode}
                  onChange={(e) => setDeliveryMode(e.target.value as DeliveryMode)}
                  className="w-full min-h-[42px] px-3 border border-cream-300 rounded-lg text-sm bg-white"
                >
                  <option value="farm_pickup">Buyer Farm Pickup</option>
                  <option value="seller_delivery">Seller Delivery</option>
                  <option value="negotiable">Negotiable</option>
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-ink-700">Payment Preference</span>
                <select
                  value={paymentPreference}
                  onChange={(e) => setPaymentPreference(e.target.value as PaymentSchedule)}
                  className="w-full min-h-[42px] px-3 border border-cream-300 rounded-lg text-sm bg-white"
                >
                  <option value="immediate">Immediate on Pickup</option>
                  <option value="within_48h">Within 48 Hours</option>
                  <option value="within_7d">Within 7 Days</option>
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-ink-700">Auction Window (IST)</span>
                <select
                  value={auctionWindowId}
                  onChange={(e) => setAuctionWindowId(e.target.value)}
                  className="w-full min-h-[42px] px-3 border border-cream-300 rounded-lg text-sm bg-white"
                >
                  {availableWindows.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} ({formatWindowSchedule(w)})
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-ink-700">Auction Format</span>
                <select
                  value={auctionType}
                  onChange={(e) => setAuctionType(e.target.value as AuctionType)}
                  className="w-full min-h-[42px] px-3 border border-cream-300 rounded-lg text-sm bg-white"
                >
                  <option value="forward">Forward Live Auction</option>
                  <option value="fixed_price">Fixed-Price Offer Request</option>
                  <option value="sealed_quotation">Sealed Quotation</option>
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-ink-700">Harvest Date</span>
                <input
                  type="date"
                  value={harvestDate}
                  onChange={(e) => setHarvestDate(e.target.value)}
                  className="w-full min-h-[42px] px-3 border border-cream-300 rounded-lg text-sm"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-ink-700">Available From</span>
                <input
                  type="date"
                  value={availabilityDate}
                  onChange={(e) => setAvailabilityDate(e.target.value)}
                  className="w-full min-h-[42px] px-3 border border-cream-300 rounded-lg text-sm"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-ink-700">Packaging Details</span>
                <input
                  type="text"
                  value={packagingDetails}
                  onChange={(e) => setPackagingDetails(e.target.value)}
                  className="w-full min-h-[42px] px-3 border border-cream-300 rounded-lg text-sm"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-ink-700">Quality Description</span>
                <input
                  type="text"
                  value={qualityNotes}
                  onChange={(e) => setQualityNotes(e.target.value)}
                  className="w-full min-h-[42px] px-3 border border-cream-300 rounded-lg text-sm"
                />
              </label>
            </div>

            <div className="space-y-2">
              <label className="flex items-center gap-2 text-sm text-ink-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={openImmediatelyForTesting}
                  onChange={(e) => setOpenImmediatelyForTesting(e.target.checked)}
                  className="accent-forest-800"
                />
                <span>Open auction immediately for 60 minutes (uncheck to schedule for next window)</span>
              </label>
              <label className="flex items-center gap-2 text-sm text-ink-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={partialAllowed}
                  onChange={(e) => setPartialAllowed(e.target.checked)}
                  className="accent-forest-800"
                />
                <span>Allow partial-quantity bids from verified buyers</span>
              </label>
            </div>

            {error && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</div>}

            <div className="flex justify-end gap-3 pt-2 border-t border-cream-200">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium text-ink-700 hover:bg-cream-100 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 text-sm font-medium bg-forest-800 text-cream-50 rounded-lg hover:bg-forest-900 cursor-pointer"
              >
                Review Listing
              </button>
            </div>
          </form>
        ) : (
          <div className="p-6 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-cream-50 border border-cream-200 rounded-xl p-5 text-sm">
              <div>
                <div className="text-xs text-ink-500">Commodity & Grade</div>
                <div className="font-semibold text-forest-950 mt-0.5">
                  {commodity} · {variety || 'Standard'} · Grade {grade}
                </div>
              </div>
              <div>
                <div className="text-xs text-ink-500">Converted Quantity</div>
                <div className="font-mono font-semibold text-forest-950 tabular-nums mt-0.5">
                  {conv.quintals} qtl ({conv.tonnes} T)
                </div>
              </div>
              <div>
                <div className="text-xs text-ink-500">Asking Total / Unit Rate</div>
                <div className="font-mono font-semibold text-forest-950 tabular-nums mt-0.5">
                  {formatInr(totalNum)} ({formatInr(unitPrices.perQuintal)}/qtl)
                </div>
              </div>
              <div>
                <div className="text-xs text-ink-500">Reserve Minimum</div>
                <div className="font-mono font-semibold text-forest-950 tabular-nums mt-0.5">
                  {formatInr(minNum)}
                </div>
              </div>
              <div>
                <div className="text-xs text-ink-500">Location (Public Approximate)</div>
                <div className="text-ink-900 mt-0.5">
                  {village || district}, {district}
                </div>
              </div>
              <div>
                <div className="text-xs text-ink-500">Auction Window</div>
                <div className="text-ink-900 mt-0.5">
                  {selectedWindow.name} · {formatWindowSchedule(selectedWindow)}
                </div>
              </div>
            </div>

            {bench.modal > 0 && (
              <p className="text-xs text-ink-500">
                Reference comparison: Your asking rate of <span className="font-mono tabular-nums text-ink-900">{formatInr(unitPrices.perQuintal)}/qtl</span> vs external {bench.market} modal rate <span className="font-mono tabular-nums text-ink-900">{formatInr(bench.modal)}/qtl</span>. External market data is kept distinct from live bids.
              </p>
            )}

            {error && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</div>}

            <div className="flex justify-end gap-3 pt-2 border-t border-cream-200">
              <button
                type="button"
                onClick={() => setStep('edit')}
                className="px-4 py-2 text-sm font-medium text-ink-700 hover:bg-cream-100 rounded-lg cursor-pointer"
              >
                Back to Edit
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handlePublish}
                className="px-5 py-2 text-sm font-medium bg-forest-800 text-cream-50 rounded-lg hover:bg-forest-900 disabled:opacity-50 cursor-pointer"
              >
                {submitting ? 'Publishing…' : 'Confirm & Publish Lot'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
