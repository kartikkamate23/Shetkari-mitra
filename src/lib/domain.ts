import type {
  AuctionStatus,
  AuctionWindow,
  Bid,
  BuyerPreferences,
  CropListing,
  DeliveryMode,
  QuantityUnit,
  VerificationStatus,
} from './types.ts';

export const CROP_IMAGES: Record<string, string> = {
  onion: '/src/assets/images/crop_onion_nashik_1798546645429.jpg',
  pomegranate: '/src/assets/images/crop_pomegranate_bhagwa_1798546646984.jpg',
  wheat: '/src/assets/images/crop_wheat_sharbati_1798546645564.jpg',
  tomato: '/src/assets/images/crop_tomato_fresh_1798546647490.jpg',
  hero: '/src/assets/images/hero_agri_market_1798546645282.jpg',
};

export function getCropImage(commodity: string): string {
  const lower = commodity.toLowerCase();
  if (lower.includes('onion') || lower.includes('कांदा') || lower.includes('प्याज')) {
    return CROP_IMAGES.onion;
  }
  if (lower.includes('pomegranate') || lower.includes('डाळिंब') || lower.includes('अनार')) {
    return CROP_IMAGES.pomegranate;
  }
  if (
    lower.includes('wheat') ||
    lower.includes('soybean') ||
    lower.includes('grain') ||
    lower.includes('गहू') ||
    lower.includes('गेहूं')
  ) {
    return CROP_IMAGES.wheat;
  }
  if (lower.includes('tomato') || lower.includes('टोमॅटो') || lower.includes('टमाटर')) {
    return CROP_IMAGES.tomato;
  }
  return CROP_IMAGES.hero;
}

export const MAHARASHTRA_DISTRICTS = [
  'Nashik',
  'Pune',
  'Ahmednagar',
  'Solapur',
  'Sangli',
  'Satara',
  'Kolhapur',
  'Jalgaon',
  'Nagpur',
  'Latur',
  'Aurangabad',
  'Amravati',
] as const;

export const DEFAULT_AUCTION_WINDOWS: AuctionWindow[] = [
  {
    id: 'win-vegetables',
    name: 'Morning Vegetables Auction',
    category: 'vegetables',
    commodities: ['Onion', 'Tomato', 'Potato', 'Capsicum', 'Cabbage'],
    regions: ['Nashik', 'Pune', 'Ahmednagar', 'Satara'],
    startHourIst: 8,
    startMinuteIst: 0,
    endHourIst: 9,
    endMinuteIst: 0,
    minBidIncrementInr: 500,
    antiSnipingMinutes: 3,
    maxConcurrentAuctions: 40,
    cutoffMinutesBefore: 15,
    active: true,
  },
  {
    id: 'win-fruits',
    name: 'Mid-Morning Fruits Session',
    category: 'fruits',
    commodities: ['Pomegranate', 'Grapes', 'Banana', 'Orange', 'Mango'],
    regions: ['Nashik', 'Solapur', 'Sangli', 'Jalgaon', 'Nagpur'],
    startHourIst: 10,
    startMinuteIst: 0,
    endHourIst: 11,
    endMinuteIst: 0,
    minBidIncrementInr: 1000,
    antiSnipingMinutes: 3,
    maxConcurrentAuctions: 30,
    cutoffMinutesBefore: 15,
    active: true,
  },
  {
    id: 'win-grains',
    name: 'Midday Grains & Pulses Block',
    category: 'grains',
    commodities: ['Wheat', 'Soybean', 'Jowar', 'Bajra', 'Tur', 'Gram'],
    regions: ['Latur', 'Nagpur', 'Amravati', 'Jalgaon', 'Aurangabad'],
    startHourIst: 12,
    startMinuteIst: 0,
    endHourIst: 13,
    endMinuteIst: 0,
    minBidIncrementInr: 500,
    antiSnipingMinutes: 3,
    maxConcurrentAuctions: 35,
    cutoffMinutesBefore: 20,
    active: true,
  },
  {
    id: 'win-institutional',
    name: 'Institutional Bulk Trading',
    category: 'institutional',
    commodities: ['Onion', 'Tomato', 'Pomegranate', 'Wheat', 'Soybean'],
    regions: ['All Districts'],
    startHourIst: 16,
    startMinuteIst: 0,
    endHourIst: 17,
    endMinuteIst: 0,
    minBidIncrementInr: 2000,
    antiSnipingMinutes: 5,
    maxConcurrentAuctions: 20,
    cutoffMinutesBefore: 30,
    active: true,
  },
];

export const VALID_AUCTION_TRANSITIONS: Record<AuctionStatus, AuctionStatus[]> = {
  DRAFT: ['SCHEDULED', 'OPEN', 'CANCELLED'],
  SCHEDULED: ['OPEN', 'RESCHEDULED', 'CANCELLED'],
  OPEN: ['CLOSED', 'UNDER_REVIEW', 'CANCELLED'],
  CLOSED: ['UNDER_REVIEW', 'ACCEPTED', 'EXPIRED', 'RESCHEDULED'],
  UNDER_REVIEW: ['ACCEPTED', 'EXPIRED', 'RESCHEDULED', 'CANCELLED'],
  ACCEPTED: [],
  EXPIRED: ['RESCHEDULED'],
  RESCHEDULED: ['SCHEDULED', 'OPEN', 'CANCELLED'],
  CANCELLED: [],
};

export function convertQuantity(value: number, unit: QuantityUnit) {
  const safeVal = Number.isFinite(value) && value > 0 ? value : 0;
  let kg = safeVal;
  if (unit === 'quintal') kg = safeVal * 100;
  if (unit === 'tonne') kg = safeVal * 1000;
  return {
    kg: Number(kg.toFixed(2)),
    quintals: Number((kg / 100).toFixed(3)),
    tonnes: Number((kg / 1000).toFixed(4)),
  };
}

export function calculateUnitPrices(totalInr: number, quantityValue: number, unit: QuantityUnit) {
  const conv = convertQuantity(quantityValue, unit);
  if (conv.kg <= 0 || totalInr <= 0) {
    return { perKg: 0, perQuintal: 0, perTonne: 0 };
  }
  return {
    perKg: Number((totalInr / conv.kg).toFixed(2)),
    perQuintal: Number((totalInr / conv.quintals).toFixed(2)),
    perTonne: Number((totalInr / conv.tonnes).toFixed(2)),
  };
}

export function formatInr(amount: number): string {
  if (!Number.isFinite(amount)) return '₹0';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Math.round(amount));
}

export function formatIstTime(isoOrMs: string | number): string {
  const date = typeof isoOrMs === 'number' ? new Date(isoOrMs) : new Date(isoOrMs);
  if (Number.isNaN(date.getTime())) return 'TBD';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    day: '2-digit',
    month: 'short',
  }).format(date);
}

export function formatWindowSchedule(win: AuctionWindow): string {
  const fmt = (h: number, m: number) => {
    const period = h >= 12 ? 'PM' : 'AM';
    const hour12 = h % 12 === 0 ? 12 : h % 12;
    return `${hour12}:${String(m).padStart(2, '0')} ${period}`;
  };
  return `${fmt(win.startHourIst, win.startMinuteIst)} – ${fmt(win.endHourIst, win.endMinuteIst)} IST`;
}

export interface NetProceedsBreakdown {
  bid: Bid;
  grossAmountInr: number;
  sellerTransportCostInr: number;
  sellerHandlingCostInr: number;
  estimatedNetProceedsInr: number;
  netPerQuintalInr: number;
  paymentBonusScore: number;
  trustScore: number;
  explanation: string[];
  isBestNet: boolean;
}

const VERIFICATION_WEIGHT: Record<VerificationStatus, number> = {
  verified: 100,
  document_reviewed: 75,
  pending: 45,
  self_declared: 25,
};

export function compareOffersByNetProceeds(
  bids: Bid[],
  quantityQuintals: number,
  defaultDeliveryCostPerBid = 0
): NetProceedsBreakdown[] {
  if (bids.length === 0) return [];
  const qty = Math.max(quantityQuintals, 0.01);

  const items = bids.map((bid) => {
    const transport =
      bid.deliveryMode === 'buyer_pickup'
        ? 0
        : Math.max(0, bid.estimatedSellerTransportCostInr || defaultDeliveryCostPerBid);
    const handling = Math.max(0, bid.estimatedSellerHandlingCostInr || 0);
    const net = Math.max(0, bid.amountInr - transport - handling);
    const paymentBonusScore =
      bid.paymentSchedule === 'immediate' ? 100 : bid.paymentSchedule === 'within_48h' ? 80 : 60;
    const trustScore = VERIFICATION_WEIGHT[bid.bidderVerificationStatus] ?? 25;

    const explanation: string[] = [];
    if (bid.deliveryMode === 'buyer_pickup') {
      explanation.push('Farm pickup included — ₹0 seller transport cost');
    } else {
      explanation.push(`Seller-paid transport deducts ${formatInr(transport)}`);
    }
    if (handling > 0) {
      explanation.push(`Handling/packaging deducts ${formatInr(handling)}`);
    }
    if (bid.paymentSchedule === 'immediate') {
      explanation.push('Immediate settlement term preferred');
    }
    if (bid.bidderVerificationStatus === 'verified') {
      explanation.push('Verified business buyer');
    }

    return {
      bid,
      grossAmountInr: bid.amountInr,
      sellerTransportCostInr: transport,
      sellerHandlingCostInr: handling,
      estimatedNetProceedsInr: net,
      netPerQuintalInr: Math.round(net / qty),
      paymentBonusScore,
      trustScore,
      explanation,
      isBestNet: false,
    };
  });

  items.sort((a, b) => {
    if (b.estimatedNetProceedsInr !== a.estimatedNetProceedsInr) {
      return b.estimatedNetProceedsInr - a.estimatedNetProceedsInr;
    }
    if (b.paymentBonusScore !== a.paymentBonusScore) {
      return b.paymentBonusScore - a.paymentBonusScore;
    }
    return b.trustScore - a.trustScore;
  });

  items[0].isBestNet = true;
  return items;
}

export interface MatchResult {
  score: number;
  reasons: string[];
  eligible: boolean;
}

export function matchListingToBuyer(listing: CropListing, prefs: BuyerPreferences): MatchResult {
  const reasons: string[] = [];
  let score = 0;

  // 1. Crop compatibility (35 pts)
  const cropMatch =
    prefs.commodities.length === 0 ||
    prefs.commodities.some((c) => listing.commodity.toLowerCase().includes(c.toLowerCase()));
  if (cropMatch) {
    score += 35;
    reasons.push(
      prefs.commodities.length === 0
        ? 'Open to all commodities'
        : `Matches target crop: ${listing.commodity}`
    );
  }

  // 2. Grade compatibility (20 pts)
  const gradeMatch = prefs.grades.length === 0 || prefs.grades.includes(listing.grade);
  if (gradeMatch) {
    score += 20;
    reasons.push(`Grade ${listing.grade} meets quality criteria`);
  }

  // 3. Quantity compatibility (20 pts)
  if (
    listing.quantityQuintals >= (prefs.minQtyQuintals || 0) &&
    listing.quantityQuintals <= (prefs.maxQtyQuintals || 100000)
  ) {
    score += 20;
    reasons.push(`Lot size ${listing.quantityQuintals} qtl fits order range`);
  }

  // 4. District compatibility (15 pts)
  const districtMatch =
    prefs.preferredDistricts.length === 0 ||
    prefs.preferredDistricts.some((d) => d.toLowerCase() === listing.sellerDistrict.toLowerCase());
  if (districtMatch) {
    score += 15;
    reasons.push(`Located in preferred district (${listing.sellerDistrict})`);
  }

  // 5. Budget compatibility (10 pts)
  if (
    !prefs.maxBudgetPerQuintalInr ||
    listing.expectedPerQuintalInr <= prefs.maxBudgetPerQuintalInr * 1.15
  ) {
    score += 10;
    reasons.push(`Asking rate within procurement budget range`);
  }

  return {
    score,
    reasons,
    eligible: cropMatch && gradeMatch && score >= 45,
  };
}

export interface VehicleOption {
  id: string;
  label: string;
  maxCapacityTonnes: number;
  typicalMileageKmPerL: number;
  suitableForCommercialCrop: boolean;
  ratePerKmInr: number;
}

export const COMMERCIAL_VEHICLES: VehicleOption[] = [
  {
    id: 'pickup-mini',
    label: 'Mini Pickup Truck (Bolero / Dost)',
    maxCapacityTonnes: 1.5,
    typicalMileageKmPerL: 13,
    suitableForCommercialCrop: true,
    ratePerKmInr: 22,
  },
  {
    id: 'lcv-3t',
    label: 'Light Commercial Truck (Tata 407)',
    maxCapacityTonnes: 3.5,
    typicalMileageKmPerL: 9,
    suitableForCommercialCrop: true,
    ratePerKmInr: 32,
  },
  {
    id: 'mcv-10t',
    label: 'Medium Cargo Truck (Eicher 10T)',
    maxCapacityTonnes: 10,
    typicalMileageKmPerL: 6,
    suitableForCommercialCrop: true,
    ratePerKmInr: 52,
  },
  {
    id: 'hcv-20t',
    label: 'Heavy Multi-Axle Truck (20T Bulk)',
    maxCapacityTonnes: 20,
    typicalMileageKmPerL: 4,
    suitableForCommercialCrop: true,
    ratePerKmInr: 78,
  },
];

export function estimateCommercialTransport(
  quantityQuintals: number,
  distanceKm: number,
  roundTrip: boolean,
  fuelPricePerL = 94,
  tollCostInr = 0
) {
  const tonnes = Math.max(0.1, quantityQuintals / 10);
  const suitable = COMMERCIAL_VEHICLES.find((v) => v.maxCapacityTonnes >= tonnes) ?? COMMERCIAL_VEHICLES[COMMERCIAL_VEHICLES.length - 1];
  const tripFactor = roundTrip ? 2 : 1;
  const totalKm = Math.max(0, distanceKm) * tripFactor;
  const fuelLitres = totalKm / suitable.typicalMileageKmPerL;
  const fuelCost = Math.round(fuelLitres * fuelPricePerL);
  const tripsRequired = Math.ceil(tonnes / suitable.maxCapacityTonnes);
  const estimatedCostInr = Math.round((fuelCost + Math.round(totalKm * 9) + tollCostInr) * tripsRequired);

  return {
    recommendedVehicle: suitable,
    tonnes,
    tripsRequired,
    totalKm,
    fuelCostInr: fuelCost * tripsRequired,
    estimatedCostInr,
    distanceSourceNote: 'User-entered road distance estimate (not routing-provider verified)',
  };
}

export function generatePickupCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export function deliveryModeLabel(mode: DeliveryMode | string): string {
  if (mode === 'farm_pickup' || mode === 'buyer_pickup') return 'Buyer Farm Pickup';
  if (mode === 'seller_delivery') return 'Seller Delivery';
  return 'Negotiable';
}

export function verificationLabel(status: VerificationStatus): string {
  switch (status) {
    case 'verified':
      return 'Verified Business';
    case 'document_reviewed':
      return 'Document Reviewed';
    case 'pending':
      return 'Verification Pending';
    default:
      return 'Self-Declared';
  }
}

export function canTransitionAuction(from: AuctionStatus, to: AuctionStatus): boolean {
  return VALID_AUCTION_TRANSITIONS[from]?.includes(to) ?? false;
}

export interface FairPriceEvaluation {
  commodity: string;
  quantityQuintals: number;
  expectedTotalInr: number;
  expectedPerKgInr: number;
  expectedPerQuintalInr: number;
  estimatedTransportCostInr: number;
  estimatedHandlingCostInr: number;
  estimatedNetProceedsInr: number;
  comparableModalPerQuintalInr: number | null;
  comparableMinPerQuintalInr: number | null;
  comparableMaxPerQuintalInr: number | null;
  comparableMarket: string | null;
  comparableDate: string | null;
  differencePerQuintalInr: number | null;
  differencePercent: number | null;
  positioning: 'no_benchmark' | 'below_market' | 'within_market' | 'above_market';
  explanation: string;
}

export function evaluateFairPrice(params: {
  commodity: string;
  district?: string;
  quantityValue: number;
  quantityUnit: QuantityUnit;
  expectedTotalInr: number;
  estimatedTransportCostInr?: number;
  estimatedHandlingCostInr?: number;
  observations: Array<{
    commodity: string;
    district: string;
    market: string;
    minPriceInr: number;
    maxPriceInr: number;
    modalPriceInr: number;
    observationDate: string;
    validationStatus?: string;
  }>;
}): FairPriceEvaluation {
  const conv = convertQuantity(params.quantityValue, params.quantityUnit);
  const unitPrices = calculateUnitPrices(params.expectedTotalInr, params.quantityValue, params.quantityUnit);
  const transport = Math.max(0, Math.round(params.estimatedTransportCostInr || 0));
  const handling = Math.max(0, Math.round(params.estimatedHandlingCostInr || 0));
  const netProceeds = Math.max(0, Math.round(params.expectedTotalInr - transport - handling));

  const targetCrop = params.commodity.trim().toLowerCase();
  const validMatches = params.observations.filter(
    (o) =>
      o.modalPriceInr > 0 &&
      o.validationStatus !== 'disabled_pending_credentials' &&
      (o.commodity.toLowerCase().includes(targetCrop) || targetCrop.includes(o.commodity.toLowerCase()))
  );

  // Prefer same district first
  const districtMatches = params.district
    ? validMatches.filter((o) => o.district.toLowerCase() === params.district!.trim().toLowerCase())
    : [];
  const chosenPool = districtMatches.length > 0 ? districtMatches : validMatches;

  if (chosenPool.length === 0) {
    return {
      commodity: params.commodity,
      quantityQuintals: conv.quintals,
      expectedTotalInr: Math.round(params.expectedTotalInr),
      expectedPerKgInr: unitPrices.perKg,
      expectedPerQuintalInr: unitPrices.perQuintal,
      estimatedTransportCostInr: transport,
      estimatedHandlingCostInr: handling,
      estimatedNetProceedsInr: netProceeds,
      comparableModalPerQuintalInr: null,
      comparableMinPerQuintalInr: null,
      comparableMaxPerQuintalInr: null,
      comparableMarket: null,
      comparableDate: null,
      differencePerQuintalInr: null,
      differencePercent: null,
      positioning: 'no_benchmark',
      explanation:
        'No verified AGMARKNET observation is currently cached for this commodity. Your asking price remains unchanged; verify against local mandi rates before publishing.',
    };
  }

  const ref = chosenPool.reduce((latest, cur) =>
    cur.observationDate > latest.observationDate ? cur : latest
  );
  const diffPerQtl = Math.round(unitPrices.perQuintal - ref.modalPriceInr);
  const diffPct = Number(((diffPerQtl / ref.modalPriceInr) * 100).toFixed(1));

  let positioning: FairPriceEvaluation['positioning'] = 'within_market';
  let explanation = `Your asking rate of ${formatInr(unitPrices.perQuintal)}/qtl is closely aligned with ${ref.market} (${formatInr(ref.modalPriceInr)}/qtl on ${ref.observationDate}).`;

  if (diffPct <= -12) {
    positioning = 'below_market';
    explanation = `Your asking rate (${formatInr(unitPrices.perQuintal)}/qtl) is ${Math.abs(diffPct)}% below the ${ref.market} modal rate (${formatInr(ref.modalPriceInr)}/qtl, ${ref.observationDate}). Consider grade, variety, and pickup terms before finalizing your reserve price.`;
  } else if (diffPct >= 12) {
    positioning = 'above_market';
    explanation = `Your asking rate (${formatInr(unitPrices.perQuintal)}/qtl) is ${diffPct}% above the ${ref.market} modal rate (${formatInr(ref.modalPriceInr)}/qtl, ${ref.observationDate}). Export quality or doorstep delivery may justify a higher ask, though fewer buyers may bid.`;
  }

  return {
    commodity: params.commodity,
    quantityQuintals: conv.quintals,
    expectedTotalInr: Math.round(params.expectedTotalInr),
    expectedPerKgInr: unitPrices.perKg,
    expectedPerQuintalInr: unitPrices.perQuintal,
    estimatedTransportCostInr: transport,
    estimatedHandlingCostInr: handling,
    estimatedNetProceedsInr: netProceeds,
    comparableModalPerQuintalInr: ref.modalPriceInr,
    comparableMinPerQuintalInr: ref.minPriceInr,
    comparableMaxPerQuintalInr: ref.maxPriceInr,
    comparableMarket: `${ref.market} (${ref.district})`,
    comparableDate: ref.observationDate,
    differencePerQuintalInr: diffPerQtl,
    differencePercent: diffPct,
    positioning,
    explanation,
  };
}

export function computeRoleAnalytics(input: {
  uid: string;
  listings: CropListing[];
  deals: import('./types.ts').Deal[];
  batches: import('./types.ts').InventoryBatch[];
  rfqs: import('./types.ts').InstitutionalRfq[];
  disputes: import('./types.ts').DisputeRecord[];
}) {
  const myListings = input.listings.filter((l) => l.sellerId === input.uid);
  const mySellerDeals = input.deals.filter((d) => d.sellerId === input.uid);
  const myBuyerDeals = input.deals.filter((d) => d.buyerId === input.uid);
  const myRfqs = input.rfqs.filter((r) => r.buyerId === input.uid);

  const farmer = {
    publishedListings: myListings.length,
    completedAuctions: myListings.filter((l) => l.auctionStatus === 'ACCEPTED' || l.auctionStatus === 'CLOSED').length,
    acceptedDealValueInr: mySellerDeals.reduce((sum, d) => sum + d.agreedTotalInr, 0),
    estimatedNetProceedsInr: mySellerDeals.reduce((sum, d) => sum + d.estimatedNetProceedsInr, 0),
    pendingPickups: mySellerDeals.filter((d) => d.status === 'ACCEPTED' || d.status === 'PICKUP_SCHEDULED').length,
    pendingPayments: mySellerDeals.filter((d) => d.paymentStatus !== 'CONFIRMED').length,
    avgPriceImprovementPct: (() => {
      const matched = mySellerDeals
        .map((d) => {
          const lot = myListings.find((l) => l.id === d.listingId);
          if (!lot || lot.expectedTotalInr <= 0) return null;
          return ((d.agreedTotalInr - lot.expectedTotalInr) / lot.expectedTotalInr) * 100;
        })
        .filter((x): x is number => x !== null);
      if (matched.length === 0) return null;
      return Number((matched.reduce((a, b) => a + b, 0) / matched.length).toFixed(1));
    })(),
  };

  const bulkSoldDeals = mySellerDeals.filter((d) =>
    myListings.some((l) => l.id === d.listingId && l.listingType === 'bulk_lot')
  );
  const totalProcurementCostInr = input.batches.reduce(
    (sum, b) => sum + b.purchasePriceTotalInr + b.handlingAndStorageCostInr,
    0
  );
  const bulkRevenueInr = bulkSoldDeals.reduce((sum, d) => sum + d.agreedTotalInr, 0);

  const trader = {
    purchasedQuintals: Number(input.batches.reduce((s, b) => s + b.purchasedQuintals, 0).toFixed(2)),
    availableQuintals: Number(input.batches.reduce((s, b) => s + b.availableQuintals, 0).toFixed(2)),
    reservedQuintals: Number(input.batches.reduce((s, b) => s + b.reservedQuintals, 0).toFixed(2)),
    bulkSalesCount: bulkSoldDeals.length,
    bulkRevenueInr,
    recordedProcurementCostInr: totalProcurementCostInr,
    recordedGrossSpreadInr: bulkRevenueInr > 0 ? bulkRevenueInr - totalProcurementCostInr : null,
  };

  const institutional = {
    rfqsPosted: myRfqs.length,
    totalQuotesReceived: myRfqs.reduce((s, r) => s + (r.quoteCount || 0), 0),
    awardedRfqs: myRfqs.filter((r) => r.status === 'AWARDED').length,
    actualProcurementValueInr: myBuyerDeals.reduce((s, d) => s + d.agreedTotalInr, 0),
    deliveredOrders: myBuyerDeals.filter((d) => d.status === 'DELIVERED' || d.status === 'SETTLED').length,
  };

  const admin = {
    liveAuctions: input.listings.filter((l) => l.auctionStatus === 'OPEN').length,
    totalListings: input.listings.length,
    completedDeals: input.deals.length,
    cancelledOrDisputed: input.deals.filter((d) => d.status === 'CANCELLED' || d.status === 'DISPUTED').length,
    openDisputes: input.disputes.filter((d) => d.status === 'OPEN').length,
  };

  return { farmer, trader, institutional, admin };
}
