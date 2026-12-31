export type UserRole =
  | 'farmer'
  | 'trader'
  | 'commission_agent'
  | 'fpo'
  | 'institutional_buyer'
  | 'logistics_provider'
  | 'admin';

export type VerificationStatus =
  | 'self_declared'
  | 'pending'
  | 'document_reviewed'
  | 'verified';

export type LanguageCode = 'en' | 'mr' | 'hi' | 'kn';

export type CommodityCategory = 'vegetables' | 'fruits' | 'grains' | 'institutional';

export type QuantityUnit = 'kg' | 'quintal' | 'tonne';

export type CropGrade = 'A+' | 'A' | 'B' | 'FAQ';

export type ConnectionHealth = 'live' | 'reconnecting' | 'offline';

export type AuctionStatus =
  | 'DRAFT'
  | 'SCHEDULED'
  | 'OPEN'
  | 'CLOSED'
  | 'UNDER_REVIEW'
  | 'ACCEPTED'
  | 'EXPIRED'
  | 'RESCHEDULED'
  | 'CANCELLED';

export type AuctionType = 'forward' | 'fixed_price' | 'sealed_quotation';

export type DeliveryMode = 'farm_pickup' | 'seller_delivery' | 'negotiable';

export type BidDeliveryMode = 'buyer_pickup' | 'seller_delivery';

export type PaymentSchedule = 'immediate' | 'within_48h' | 'within_7d';

export type DealStatus =
  | 'ACCEPTED'
  | 'PICKUP_SCHEDULED'
  | 'PICKED_UP'
  | 'DELIVERED'
  | 'ADJUSTMENT_PROPOSED'
  | 'SETTLED'
  | 'DISPUTED'
  | 'CANCELLED';

export type PaymentStatus =
  | 'PENDING'
  | 'INITIATED'
  | 'AWAITING_PROVIDER_CONFIRMATION'
  | 'CONFIRMED'
  | 'FAILED'
  | 'REFUNDED';

export interface BuyerPreferences {
  commodities: string[];
  grades: CropGrade[];
  preferredDistricts: string[];
  maxDistanceKm: number;
  minQtyQuintals: number;
  maxQtyQuintals: number;
  maxBudgetPerQuintalInr: number;
  deliveryPref: DeliveryMode;
  paymentTerms: PaymentSchedule;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  roles: UserRole[];
  activeRole: UserRole;
  verificationStatus: VerificationStatus;
  language: LanguageCode;
  state?: string;
  district: string;
  taluka?: string;
  pincode?: string;
  village: string;
  businessName: string;
  licenseRef: string;
  representativeName: string;
  buyerPreferences: BuyerPreferences;
  completedDealsCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DirectoryEntry {
  uid: string;
  displayName: string;
  organizationName: string;
  state?: string;
  district: string;
  roles: UserRole[];
  verificationStatus: VerificationStatus;
  completedDealsCount: number;
  updatedAt?: unknown;
}

export interface AuctionWindow {
  id: string;
  name: string;
  category: CommodityCategory;
  commodities: string[];
  regions: string[];
  startHourIst: number;
  startMinuteIst: number;
  endHourIst: number;
  endMinuteIst: number;
  minBidIncrementInr: number;
  antiSnipingMinutes: number;
  maxConcurrentAuctions: number;
  cutoffMinutesBefore: number;
  active: boolean;
  updatedAt?: unknown;
}

export interface CropListing {
  id: string;
  sellerId: string;
  sellerName: string;
  sellerState?: string;
  sellerDistrict: string;
  sellerTaluka?: string;
  sellerPincode?: string;
  sellerVillage: string;
  sellerVerificationStatus: VerificationStatus;
  listingType: 'farm_lot' | 'bulk_lot' | 'collective_lot';
  sourceInventoryBatchId?: string;
  sourceCollectivePoolId?: string;
  partialAllowed?: boolean;
  commodity: string;
  category: CommodityCategory;
  variety: string;
  grade: CropGrade;
  quantityValue: number;
  quantityUnit: QuantityUnit;
  quantityKg: number;
  quantityQuintals: number;
  expectedTotalInr: number;
  expectedPerQuintalInr: number;
  minimumAcceptableInr: number;
  harvestDate: string;
  availabilityDate: string;
  deliveryMode: DeliveryMode;
  qualityNotes: string;
  packagingDetails: string;
  paymentPreference: PaymentSchedule;
  imageUrl: string;
  auctionWindowId: string;
  auctionStatus: AuctionStatus;
  auctionType: AuctionType;
  opensAtIso: string;
  closesAtIso: string;
  antiSnipingExtensions: number;
  minBidIncrementInr: number;
  highestBidAmountInr: number;
  highestBidId?: string;
  highestBidderId?: string;
  highestBidderName?: string;
  bidCount: number;
  acceptedDealId?: string;
  interestedCount: number;
  mandiModalPerQuintalInr: number;
  mandiMarketName: string;
  mandiObservationDate: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Bid {
  id: string;
  listingId: string;
  bidderId: string;
  bidderName: string;
  bidderDistrict: string;
  bidderRole: UserRole;
  bidderVerificationStatus: VerificationStatus;
  amountInr: number;
  pricePerQuintalInr: number;
  deliveryMode: BidDeliveryMode;
  estimatedSellerTransportCostInr: number;
  estimatedSellerHandlingCostInr: number;
  paymentSchedule: PaymentSchedule;
  qualityTerms: string;
  note: string;
  idempotencyKey: string;
  proxyMaxInr?: number;
  createdAt?: unknown;
}

export interface Deal {
  id: string;
  listingId: string;
  acceptedBidId: string;
  sellerId: string;
  sellerName: string;
  buyerId: string;
  buyerName: string;
  commodity: string;
  variety: string;
  grade: CropGrade;
  quantityValue: number;
  quantityUnit: QuantityUnit;
  quantityQuintals: number;
  agreedTotalInr: number;
  pricePerQuintalInr: number;
  deliveryMode: BidDeliveryMode;
  sellerTransportCostInr: number;
  handlingCostInr: number;
  estimatedNetProceedsInr: number;
  paymentTerms: PaymentSchedule;
  qualityTerms: string;
  status: DealStatus;
  sellerAcknowledged: boolean;
  buyerAcknowledged: boolean;
  agreementVersion: number;
  pickupCodeDisplay: string;
  pickupExpiresAtIso: string;
  pickupVerifiedAtIso?: string;
  actualWeightQuintals?: number;
  weighmentNotes?: string;
  adjustmentProposedTotalInr?: number;
  adjustmentReason?: string;
  adjustmentApprovedBySeller?: boolean;
  adjustmentApprovedByBuyer?: boolean;
  paymentStatus: PaymentStatus;
  paymentReferenceNote?: string;
  agreementSource: 'platform_confirmation_not_govt_cert';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface InventoryBatch {
  id: string;
  ownerId: string;
  ownerName: string;
  sourceDealId?: string;
  sourceLotSummary: string;
  commodity: string;
  category: CommodityCategory;
  variety: string;
  grade: CropGrade;
  warehouseLocation: string;
  purchasedQuintals: number;
  availableQuintals: number;
  reservedQuintals: number;
  soldQuintals: number;
  wastageQuintals: number;
  purchasePriceTotalInr: number;
  handlingAndStorageCostInr: number;
  status: 'ACTIVE' | 'RESERVED' | 'EXHAUSTED';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface InstitutionalRfq {
  id: string;
  buyerId: string;
  buyerName: string;
  buyerVerificationStatus: VerificationStatus;
  commodity: string;
  variety: string;
  grade: CropGrade;
  requiredQuintals: number;
  deliveryLocation: string;
  deliveryState?: string;
  partialFulfillmentAllowed?: boolean;
  allocatedQuintals?: number;
  deadlineIso: string;
  maxBudgetPerQuintalInr: number;
  packagingSpec: string;
  qualityEvidenceReq: string;
  deliverySchedule: string;
  paymentTerms: PaymentSchedule;
  status: 'OPEN' | 'UNDER_REVIEW' | 'AWARDED' | 'CLOSED' | 'CANCELLED';
  awardedQuoteId?: string;
  awardedQuoteIds?: string[];
  quoteCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RfqQuote {
  id: string;
  rfqId: string;
  supplierId: string;
  supplierName: string;
  supplierRole: UserRole;
  supplierVerificationStatus: VerificationStatus;
  sourceBatchId?: string;
  quantityQuintals: number;
  pricePerQuintalInr: number;
  transportCostInr: number;
  totalLandedCostInr: number;
  deliveryDays: number;
  qualityNotes: string;
  status: 'SUBMITTED' | 'SHORTLISTED' | 'AWARDED' | 'REJECTED';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface NotificationItem {
  id: string;
  recipientId: string;
  type: string;
  title: string;
  body: string;
  targetView: AppView;
  targetId: string;
  read: boolean;
  dedupKey: string;
  createdAt?: unknown;
}

export interface WatchlistItem {
  id: string;
  userId: string;
  listingId: string;
  commodity: string;
  district: string;
  createdAt?: unknown;
}

export interface DisputeRecord {
  id: string;
  dealId: string;
  reporterId: string;
  reporterName: string;
  respondentId: string;
  reason: string;
  description: string;
  status: 'OPEN' | 'UNDER_REVIEW' | 'RESOLVED' | 'DISMISSED';
  resolutionNote?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AuditLog {
  id: string;
  actorId: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  createdAt?: unknown;
}

export interface PlatformConfig {
  id: string;
  monetizationEnabled: boolean;
  commissionPercent: number;
  realPaymentsEnabled: boolean;
  enamAdapterEnabled: boolean;
  msambAdapterEnabled: boolean;
  whatsappAdapterEnabled: boolean;
  smsAdapterEnabled: boolean;
  updatedAt?: unknown;
}

export interface MarketObservation {
  id: string;
  source: 'AGMARKNET' | 'ENAM_ADAPTER' | 'MSAMB_ADAPTER';
  commodity: string;
  variety: string;
  grade?: string;
  market: string;
  district: string;
  state: string;
  unit: string;
  minPriceInr: number;
  maxPriceInr: number;
  modalPriceInr: number;
  arrivalTonnes: number | null;
  observationDate: string;
  retrievedAtIso: string;
  freshness: 'live' | 'cached' | 'stale' | 'unavailable';
  validationStatus: 'verified' | 'anomaly_flagged' | 'disabled_pending_credentials';
  anomalyNote?: string;
}

export interface MarketSyncMeta {
  provider: string;
  status: 'live' | 'cached' | 'stale' | 'api_key_missing' | 'upstream_error' | 'disabled_pending_credentials';
  note: string;
  lastSyncIso: string | null;
  lastObservationDate: string | null;
  fetchedCount: number;
  storedCount: number;
  rejectedCount: number;
  flaggedAnomalyCount: number;
  stateFilter: string;
  nextSyncIso: string | null;
}

export interface MarketAlert {
  id: string;
  userId: string;
  commodity: string;
  district: string;
  condition: 'above' | 'below';
  targetModalPerQuintalInr: number;
  active: boolean;
  createdAt?: unknown;
}

export interface FcmDeviceToken {
  id: string;
  userId: string;
  token: string;
  platform: string;
  userAgent: string;
  enabled: boolean;
  updatedAt?: unknown;
}

export interface NotificationOutboxItem {
  id: string;
  recipientId: string;
  eventType: string;
  title: string;
  body: string;
  dedupKey: string;
  status: 'queued' | 'delivered_in_app' | 'push_pending_vapid' | 'failed';
  attempts: number;
  createdAt?: unknown;
}

export interface MarketFavorite {
  id: string;
  userId: string;
  commodity: string;
  market: string;
  district: string;
  label: string;
  createdAt?: unknown;
}

export type SmartSellDecisionAction = 'SELL_NOW' | 'HOLD' | 'COMPARE_LOCALLY' | 'INSUFFICIENT_DATA';

export interface AgriVehicleSpec {
  id: string;
  labelEn: string;
  labelMr: string;
  labelHi: string;
  shortLabelEn: string;
  shortLabelMr: string;
  shortLabelHi: string;
  axleClass: string;
  maxPayloadQuintals: number;
  maxPracticalKm: number;
  loadedMileageKmPerL: number;
  emptyMileageKmPerL: number;
  baseChargeInr: number;
  maintenancePerKmInr: number;
  tollPerKmInr: number;
  driverBataInr: number;
  driverBataThresholdKm: number;
}

export interface VehicleCostEstimate {
  vehicle: AgriVehicleSpec;
  tripsRequired: number;
  loadFactorPct: number;
  feasible: boolean;
  infeasibleReason?: string;
  isRecommended: boolean;
  // Going leg (loaded)
  goFuelLitres: number;
  goFuelCost: number;
  goTollCost: number;
  goMaintCost: number;
  goBaseCharge: number;
  goDriverBata: number;
  oneWayCost: number;
  // Return leg (empty backhaul)
  returnFuelLitres: number;
  returnFuelCost: number;
  returnTollCost: number;
  returnTollDiscountPct: number;
  returnMaintCost: number;
  returnCost: number;
  // Round-trip total (exact sum: oneWayCost + returnCost)
  roundTripCost: number;
  // Cost for active tripType
  activeCost: number;
  activeCostPerQuintal: number;
  activeCostPerKm: number;
}

export interface SmartSellInput {
  commodity: string;
  variety?: string;
  grade?: string;
  quantity: number;
  quantityUnit: QuantityUnit;
  farmState?: string;
  farmDistrict: string;
  farmTaluka?: string;
  marketScope?: 'same_state' | 'same_district' | 'custom_state' | 'all_loaded';
  marketState?: string;
  marketDistrict?: string;
  marketTaluka?: string;
  maxDistanceKm?: number | null;
  expectedSellingPrice?: number | null;
  maxWaitDays: number;
  tripType: 'one_way' | 'round_trip';
  transportPerKmTotal: number;
  flatTransportCost?: number | null;
  vehicleId?: string; // 'auto' or specific AgriVehicleSpec.id
  dieselPricePerL?: number;
  transportMode?: 'vehicle' | 'custom_per_km' | 'flat';
  loadingCostPerUnit: number;
  unloadingCostPerUnit: number;
  commissionPercent: number;
  otherSellingCosts: number;
  storageCostPerUnitPerDay: number;
  wastagePercent: number;
}

export interface SmartSellMarketRow {
  observationId: string;
  market: string;
  district: string;
  state: string;
  commodity: string;
  variety: string;
  grade: string;
  observationDate: string;
  modalPriceInr: number;
  minPriceInr: number;
  maxPriceInr: number;
  freshness: 'FRESH' | 'RECENT' | 'STALE' | 'EXPIRED';
  ageHours: number;
  isAnomaly: boolean;
  isPeerOutlier: boolean;
  outlierRatio: number | null;
  // Distance breakdown (strict road estimate: Haversine × 1.24 for inter-district)
  straightLineKm: number | null;
  distanceKm: number | null; // One-way road estimate (Going / जाणे फक्त)
  returnDistanceKm: number | null; // Return road estimate (येणे)
  roundTripDistanceKm: number | null; // Total road estimate (जाणे + येणे)
  billableDistanceKm: number | null; // Active leg distance based on tripType
  roadFactorUsed: number;
  distanceSource: 'haversine_district_estimate' | 'flat_override' | 'unavailable';
  // Revenue & separate non-transport APMC expenses
  grossRevenue: number;
  nonTransportExpenses: number;
  loadingCost: number;
  unloadingCost: number;
  commissionCost: number;
  otherCosts: number;
  storageCost: number;
  wastageCost: number;
  // Separate transport costs (Going vs Return vs Round-Trip)
  oneWayTransportCost: number | null;
  returnTransportCost: number | null;
  roundTripTransportCost: number | null;
  transportCost: number | null; // Active transport cost matching tripType
  // Separate totals & Net Revenue (तुमच्या हातात येणारे पैसे) for BOTH options
  oneWayTotalExpenses: number;
  oneWayNetRevenue: number;
  oneWayNetPricePerQuintal: number;
  roundTripTotalExpenses: number;
  roundTripNetRevenue: number;
  roundTripNetPricePerQuintal: number;
  totalExpenses: number; // Active total matching tripType
  netRevenue: number; // Active net matching tripType
  netPricePerQuintal: number; // Active net/qtl matching tripType
  tripTypeUsed: 'one_way' | 'round_trip';
  dieselPricePerL: number;
  // Vehicle recommendation & full comparison
  selectedVehicle: VehicleCostEstimate | null;
  recommendedVehicle: VehicleCostEstimate | null;
  vehicleOptions: VehicleCostEstimate[];
  isCompleteComparison: boolean;
  warnings: string[];
  rank: number;
  isBestNetRevenue: boolean;
  isHighestPrice: boolean;
}

export interface MarketCompareResult {
  commodity: string;
  quantityQuintals: number;
  tripType: 'one_way' | 'round_trip';
  vehicleId: string;
  dieselPricePerL: number;
  distanceNotice: string;
  latestDate: string | null;
  comparisons: SmartSellMarketRow[];
  anomaliesRetained: SmartSellMarketRow[];
}

export interface MarketHistoryAnalytics {
  commodity: string;
  district: string;
  window: '7d' | '30d' | '90d' | 'all';
  hasSufficientData: boolean;
  dataPointsCount: number;
  totalObservations: number;
  latestDate: string | null;
  earliestDate: string | null;
  latestModalAvg: number | null;
  periodStartPrice: number | null;
  priceChange: number | null;
  priceChangePercent: number | null;
  periodHigh: number | null;
  periodLow: number | null;
  averageModalPrice: number | null;
  volatilityStdDev: number | null;
  volatilityPercent: number | null;
  totalArrivals: number | null;
  hasArrivalData: boolean;
  series: Array<{
    date: string;
    modalAvg: number;
    minLow: number;
    maxHigh: number;
    observationCount: number;
    sma7: number | null;
  }>;
  seasonalPatterns: Array<{
    month: string;
    monthLabel: string;
    avgModalPrice: number;
    observationCount: number;
  }>;
  gapsNote: string;
}

export interface SmartSellAnalysisResult {
  generatedAt: string;
  quantityQuintals: number;
  distanceNotice: string;
  peerMedianModal: number | null;
  latestDate: string | null;
  recommendedMarket: SmartSellMarketRow | null;
  rankedMarkets: SmartSellMarketRow[];
  anomaliesRetained: SmartSellMarketRow[];
  trends: MarketHistoryAnalytics;
  decision: {
    action: SmartSellDecisionAction;
    confidence: 'LOW' | 'MEDIUM' | 'HIGH';
    labelEn: string;
    labelMr: string;
    labelHi: string;
    reasonsEn: string[];
    reasonsMr: string[];
    reasonsHi: string[];
    actionsEn: string[];
    actionsMr: string[];
    actionsHi: string[];
    disclaimerEn: string;
    disclaimerMr: string;
    disclaimerHi: string;
  };
}

export interface SmartSellDecisionRecord {
  id: string;
  userId: string;
  commodity: string;
  variety: string;
  farmDistrict: string;
  quantityQuintals: number;
  recommendedMarket: string;
  recommendedDistrict: string;
  action: SmartSellDecisionAction;
  estimatedNetRevenueInr: number;
  estimatedNetPerQuintalInr: number;
  actualSaleTotalInr?: number | null;
  actualMarketName?: string;
  outcomeNotes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TransportRequest {
  id: string;
  requesterId: string;
  requesterName: string;
  dealId?: string;
  commodity: string;
  quantityQuintals: number;
  originState: string;
  originDistrict: string;
  destinationState: string;
  destinationDistrict: string;
  estimatedDistanceKm: number;
  recommendedVehicleId: string;
  recommendedVehicleLabel: string;
  estimatedCostInr: number;
  preferredPickupDate: string;
  notes: string;
  status: 'REQUESTED' | 'QUOTED' | 'BOOKED' | 'IN_TRANSIT' | 'DELIVERED' | 'CANCELLED';
  acceptedQuoteId?: string;
  acceptedProviderId?: string;
  acceptedProviderName?: string;
  quoteCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TransportQuote {
  id: string;
  requestId: string;
  providerId: string;
  providerName: string;
  vehicleLabel: string;
  quotedCostInr: number;
  estimatedHours: number;
  notes: string;
  status: 'SUBMITTED' | 'ACCEPTED' | 'REJECTED';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CollectivePool {
  id: string;
  organizerId: string;
  organizerName: string;
  title: string;
  commodity: string;
  variety: string;
  grade: CropGrade;
  state: string;
  district: string;
  collectionPoint: string;
  targetQuintals: number;
  committedQuintals: number;
  memberCount: number;
  expectedPerQuintalInr: number;
  status: 'FORMING' | 'READY' | 'LISTED' | 'SETTLED' | 'CANCELLED';
  publishedListingId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PoolContribution {
  id: string;
  poolId: string;
  farmerId: string;
  farmerName: string;
  quantityQuintals: number;
  village: string;
  consentGiven: boolean;
  sharePct: number;
  createdAt?: unknown;
}

export interface StateComplianceConfig {
  id: string;
  stateCode: string;
  stateName: string;
  commercialTradingEnabled: boolean;
  apmcLicenseRequired: boolean;
  interstatePermitRequired: boolean;
  mandiCessPercent: number;
  documentationNote: string;
  updatedAt?: unknown;
}

export type AppView =
  | 'dashboard'
  | 'auctions'
  | 'bulk'
  | 'rfq'
  | 'deals'
  | 'inventory'
  | 'transport'
  | 'collectives'
  | 'market'
  | 'analytics'
  | 'admin'
  | 'profile';
