import type {
  AgriVehicleSpec,
  LanguageCode,
  MarketAlert,
  MarketCompareResult,
  MarketFavorite,
  MarketHistoryAnalytics,
  MarketObservation,
  QuantityUnit,
  SmartSellAnalysisResult,
  SmartSellDecisionAction,
  SmartSellInput,
  SmartSellMarketRow,
  VehicleCostEstimate,
} from './types.ts';
import { convertQuantity } from './domain.ts';
import { findDistrictAcrossIndia } from './indiaGeo.ts';

// Realistic Maharashtra inter-district road curvature multiplier (Haversine straight-line -> est. highway km)
// Cross-checked: Nashik–Pune (166 * 1.24 = 206 vs ~210), Nashik–Mumbai (141 * 1.24 = 175 vs ~168), Pune–Nagpur (580 * 1.24 = 719 vs ~710)
export const ROAD_TORTUOSITY_FACTOR = 1.24;
export const SAME_DISTRICT_ONE_WAY_KM = 15;
export const DEFAULT_DIESEL_PRICE_INR = 94;

// Indicative retail diesel reference prices by state/UT (approx. baseline only — editable by farmer)
export const STATE_DIESEL_REF_INR: Record<string, number> = {
  'Andhra Pradesh': 97,
  'Arunachal Pradesh': 82,
  Assam: 90,
  Bihar: 92,
  Chhattisgarh: 93,
  Delhi: 88,
  Goa: 88,
  Gujarat: 91,
  Haryana: 89,
  'Himachal Pradesh': 86,
  'Jammu and Kashmir': 87,
  Jharkhand: 93,
  Karnataka: 90,
  Kerala: 96,
  Ladakh: 87,
  'Madhya Pradesh': 93,
  Maharashtra: 94,
  Manipur: 86,
  Meghalaya: 88,
  Mizoram: 88,
  Nagaland: 89,
  Odisha: 93,
  Puducherry: 86,
  Punjab: 89,
  Rajasthan: 91,
  Sikkim: 90,
  'Tamil Nadu': 94,
  Telangana: 96,
  Tripura: 88,
  'Uttar Pradesh': 89,
  Uttarakhand: 90,
  'West Bengal': 92,
};

export function getEstimatedDieselPriceInr(state?: string | null): number {
  if (!state) return DEFAULT_DIESEL_PRICE_INR;
  const trimmed = state.trim();
  if (STATE_DIESEL_REF_INR[trimmed] != null) return STATE_DIESEL_REF_INR[trimmed];
  const lower = trimmed.toLowerCase();
  const match = Object.entries(STATE_DIESEL_REF_INR).find(([k]) => k.toLowerCase() === lower);
  return match ? match[1] : DEFAULT_DIESEL_PRICE_INR;
}

export const AGRI_VEHICLES: AgriVehicleSpec[] = [
  {
    id: 'tempo_3w',
    labelEn: '3-Wheeler Goods Auto (Ape / Piaggio)',
    labelMr: 'तीन चाकी टेम्पो (अपे / मालवाहू रिक्षा)',
    labelHi: 'तीन पहिया मालवाहक ऑटो (अपे)',
    shortLabelEn: '3W Auto (5 qtl)',
    shortLabelMr: '३-चाकी टेम्पो (5 क्विं)',
    shortLabelHi: '3-पहिया ऑटो (5 क्विं)',
    axleClass: '3W Auto',
    maxPayloadQuintals: 5,
    maxPracticalKm: 60,
    loadedMileageKmPerL: 22,
    emptyMileageKmPerL: 27,
    baseChargeInr: 250,
    maintenancePerKmInr: 2.5,
    tollPerKmInr: 0,
    driverBataInr: 250,
    driverBataThresholdKm: 45,
  },
  {
    id: 'tractor_trolley',
    labelEn: 'Tractor + Trolley (Agri Local)',
    labelMr: 'ट्रॅक्टर + ट्रॉली (स्थानिक)',
    labelHi: 'ट्रैक्टर + ट्रॉली (स्थानीय)',
    shortLabelEn: 'Tractor (35 qtl)',
    shortLabelMr: 'ट्रॅक्टर ट्रॉली (35 क्विं)',
    shortLabelHi: 'ट्रैक्टर ट्रॉली (35 क्विं)',
    axleClass: 'Tractor',
    maxPayloadQuintals: 35,
    maxPracticalKm: 70,
    loadedMileageKmPerL: 4.5,
    emptyMileageKmPerL: 6.0,
    baseChargeInr: 400,
    maintenancePerKmInr: 4.5,
    tollPerKmInr: 0,
    driverBataInr: 300,
    driverBataThresholdKm: 40,
  },
  {
    id: 'mini_pickup',
    labelEn: 'Pickup / Bolero Maxi Truck / Dost',
    labelMr: 'पिकअप / बोलेरो / अशोक लेलँड दोस्त',
    labelHi: 'पिकअप / बोलेरो / दोस्त',
    shortLabelEn: 'Pickup (17 qtl)',
    shortLabelMr: 'पिकअप (17 क्विं)',
    shortLabelHi: 'पिकअप (17 क्विं)',
    axleClass: 'LCV',
    maxPayloadQuintals: 17,
    maxPracticalKm: 380,
    loadedMileageKmPerL: 12.5,
    emptyMileageKmPerL: 15.5,
    baseChargeInr: 500,
    maintenancePerKmInr: 3.5,
    tollPerKmInr: 1.45,
    driverBataInr: 350,
    driverBataThresholdKm: 100,
  },
  {
    id: 'tata_407',
    labelEn: 'Light Commercial Truck (Tata 407)',
    labelMr: 'छोटा ट्रक (टाटा 407)',
    labelHi: 'छोटा ट्रक (टाटा 407)',
    shortLabelEn: 'Tata 407 (35 qtl)',
    shortLabelMr: 'टाटा 407 (35 क्विं)',
    shortLabelHi: 'टाटा 407 (35 क्विं)',
    axleClass: 'LCV 2-Axle',
    maxPayloadQuintals: 35,
    maxPracticalKm: 550,
    loadedMileageKmPerL: 8.5,
    emptyMileageKmPerL: 11.0,
    baseChargeInr: 800,
    maintenancePerKmInr: 5.0,
    tollPerKmInr: 2.1,
    driverBataInr: 450,
    driverBataThresholdKm: 100,
  },
  {
    id: 'eicher_14ft',
    labelEn: 'Eicher 14ft Tempo (Medium LCV)',
    labelMr: 'आयशर 14 फूट टेम्पो',
    labelHi: 'आयशर 14 फुट टेम्पो',
    shortLabelEn: 'Eicher 14ft (55 qtl)',
    shortLabelMr: 'आयशर 14फूट (55 क्विं)',
    shortLabelHi: 'आयशर 14फुट (55 क्विं)',
    axleClass: 'MCV 2-Axle',
    maxPayloadQuintals: 55,
    maxPracticalKm: 900,
    loadedMileageKmPerL: 6.8,
    emptyMileageKmPerL: 8.8,
    baseChargeInr: 1100,
    maintenancePerKmInr: 6.0,
    tollPerKmInr: 3.1,
    driverBataInr: 550,
    driverBataThresholdKm: 120,
  },
  {
    id: 'truck_6w',
    labelEn: '6-Wheeler Truck (17–19ft)',
    labelMr: '६ चाकी ट्रक (17–19 फूट)',
    labelHi: '6 पहिया ट्रक (17–19 फुट)',
    shortLabelEn: '6W Truck (90 qtl)',
    shortLabelMr: '६ चाकी ट्रक (90 क्विं)',
    shortLabelHi: '6 पहिया ट्रक (90 क्विं)',
    axleClass: 'HCV 2-Axle',
    maxPayloadQuintals: 90,
    maxPracticalKm: 2500,
    loadedMileageKmPerL: 4.8,
    emptyMileageKmPerL: 6.4,
    baseChargeInr: 1600,
    maintenancePerKmInr: 8.0,
    tollPerKmInr: 3.8,
    driverBataInr: 700,
    driverBataThresholdKm: 120,
  },
  {
    id: 'truck_10w',
    labelEn: '10-Wheeler Truck (Heavy Cargo)',
    labelMr: '१० चाकी ट्रक (मोठा माल)',
    labelHi: '10 पहिया ट्रक (भारी माल)',
    shortLabelEn: '10W Truck (160 qtl)',
    shortLabelMr: '१० चाकी ट्रक (160 क्विं)',
    shortLabelHi: '10 पहिया ट्रक (160 क्विं)',
    axleClass: 'HCV 3-Axle',
    maxPayloadQuintals: 160,
    maxPracticalKm: 2500,
    loadedMileageKmPerL: 3.6,
    emptyMileageKmPerL: 4.8,
    baseChargeInr: 2400,
    maintenancePerKmInr: 10.5,
    tollPerKmInr: 4.6,
    driverBataInr: 900,
    driverBataThresholdKm: 120,
  },
  {
    id: 'truck_12w',
    labelEn: '12-Wheeler Multi-Axle (Bulk)',
    labelMr: '१२ चाकी मल्टी-अॅक्सल ट्रक',
    labelHi: '12 पहिया मल्टी-एक्सल ट्रक',
    shortLabelEn: '12W Truck (210 qtl)',
    shortLabelMr: '१२ चाकी ट्रक (210 क्विं)',
    shortLabelHi: '12 पहिया ट्रक (210 क्विं)',
    axleClass: 'HCV 4-Axle',
    maxPayloadQuintals: 210,
    maxPracticalKm: 2500,
    loadedMileageKmPerL: 3.1,
    emptyMileageKmPerL: 4.2,
    baseChargeInr: 3000,
    maintenancePerKmInr: 12.5,
    tollPerKmInr: 5.8,
    driverBataInr: 1000,
    driverBataThresholdKm: 120,
  },
];

export function localizeVehicleLabel(v: AgriVehicleSpec, lang: LanguageCode, short = false): string {
  if (lang === 'mr') return short ? v.shortLabelMr : v.labelMr;
  if (lang === 'hi') return short ? v.shortLabelHi : v.labelHi;
  return short ? v.shortLabelEn : v.labelEn;
}

export function evaluateVehicleForTrip(
  vehicle: AgriVehicleSpec,
  qtyQuintals: number,
  oneWayRoadKm: number,
  dieselPricePerL: number,
  activeTripType: 'one_way' | 'round_trip'
): VehicleCostEstimate {
  const safeQty = Math.max(0.01, qtyQuintals);
  const safeKm = Math.max(0, oneWayRoadKm);
  const safeDiesel = Math.max(40, Math.min(200, dieselPricePerL || DEFAULT_DIESEL_PRICE_INR));

  const tripsRequired = Math.max(1, Math.ceil(safeQty / vehicle.maxPayloadQuintals));
  const totalCapacity = tripsRequired * vehicle.maxPayloadQuintals;
  const loadFactorPct = Math.min(100, Math.round((safeQty / totalCapacity) * 100));

  // Going leg (loaded)
  const goFuelLitres = Number(((safeKm / vehicle.loadedMileageKmPerL) * tripsRequired).toFixed(2));
  const goFuelCost = Math.round(goFuelLitres * safeDiesel);
  const goTollCost = Math.round(safeKm * vehicle.tollPerKmInr * tripsRequired);
  const goMaintCost = Math.round(safeKm * vehicle.maintenancePerKmInr * tripsRequired);
  const goBaseCharge = Math.round(vehicle.baseChargeInr * tripsRequired);
  const goDriverBata = safeKm > vehicle.driverBataThresholdKm ? Math.round(vehicle.driverBataInr * tripsRequired) : 0;
  const oneWayCost = goFuelCost + goTollCost + goMaintCost + goBaseCharge + goDriverBata;

  // Return leg (empty backhaul — higher mileage, slightly lower tyre/wear, NHAI 24h return toll pass 50% if <= 250 km)
  const returnTollDiscountPct = safeKm <= 250 && vehicle.tollPerKmInr > 0 ? 50 : 0;
  const returnTollFactor = returnTollDiscountPct === 50 ? 0.5 : 1;
  const returnFuelLitres = Number(((safeKm / vehicle.emptyMileageKmPerL) * tripsRequired).toFixed(2));
  const returnFuelCost = Math.round(returnFuelLitres * safeDiesel);
  const returnTollCost = Math.round(safeKm * vehicle.tollPerKmInr * returnTollFactor * tripsRequired);
  const returnMaintCost = Math.round(safeKm * vehicle.maintenancePerKmInr * 0.9 * tripsRequired);
  const returnCost = returnFuelCost + returnTollCost + returnMaintCost;

  // Strict exact identity: roundTripCost === oneWayCost + returnCost
  const roundTripCost = oneWayCost + returnCost;
  const activeCost = activeTripType === 'round_trip' ? roundTripCost : oneWayCost;
  const activeKm = Math.max(1, activeTripType === 'round_trip' ? safeKm * 2 : safeKm);

  const feasible = safeKm <= vehicle.maxPracticalKm;
  const infeasibleReason = feasible
    ? undefined
    : `Not practical beyond ${vehicle.maxPracticalKm} km one-way`;

  return {
    vehicle,
    tripsRequired,
    loadFactorPct,
    feasible,
    infeasibleReason,
    isRecommended: false,
    goFuelLitres,
    goFuelCost,
    goTollCost,
    goMaintCost,
    goBaseCharge,
    goDriverBata,
    oneWayCost,
    returnFuelLitres,
    returnFuelCost,
    returnTollCost,
    returnTollDiscountPct,
    returnMaintCost,
    returnCost,
    roundTripCost,
    activeCost,
    activeCostPerQuintal: Math.round(activeCost / safeQty),
    activeCostPerKm: Number((activeCost / activeKm).toFixed(1)),
  };
}

export function evaluateAllVehicles(
  qtyQuintals: number,
  oneWayRoadKm: number,
  dieselPricePerL: number,
  activeTripType: 'one_way' | 'round_trip'
): { recommended: VehicleCostEstimate; options: VehicleCostEstimate[] } {
  const options = AGRI_VEHICLES.map((v) =>
    evaluateVehicleForTrip(v, qtyQuintals, oneWayRoadKm, dieselPricePerL, activeTripType)
  );
  // Sort: feasible vehicles first by lowest active cost, tie-break by fewer trips then higher load utilization
  const sorted = [...options].sort((a, b) => {
    if (a.feasible !== b.feasible) return a.feasible ? -1 : 1;
    if (a.activeCost !== b.activeCost) return a.activeCost - b.activeCost;
    if (a.tripsRequired !== b.tripsRequired) return a.tripsRequired - b.tripsRequired;
    return b.loadFactorPct - a.loadFactorPct;
  });
  sorted[0].isRecommended = true;
  return { recommended: sorted[0], options: sorted };
}

export interface DistrictCoord {
  name: string;
  latitude: number;
  longitude: number;
}

// Verified Maharashtra district headquarters coordinates (35 districts)
export const MAHARASHTRA_DISTRICT_COORDS: DistrictCoord[] = [
  { name: 'Ahilyanagar', latitude: 19.0948, longitude: 74.748 },
  { name: 'Ahmednagar', latitude: 19.0948, longitude: 74.748 },
  { name: 'Akola', latitude: 20.7002, longitude: 77.0082 },
  { name: 'Amravati', latitude: 20.932, longitude: 77.7523 },
  { name: 'Amarawati', latitude: 20.932, longitude: 77.7523 },
  { name: 'Beed', latitude: 18.9891, longitude: 75.7601 },
  { name: 'Bhandara', latitude: 21.1702, longitude: 79.6489 },
  { name: 'Buldhana', latitude: 20.5292, longitude: 76.1842 },
  { name: 'Chandrapur', latitude: 19.9615, longitude: 79.2961 },
  { name: 'Chhatrapati Sambhajinagar', latitude: 19.8762, longitude: 75.3433 },
  { name: 'Chattrapati Sambhajinagar', latitude: 19.8762, longitude: 75.3433 },
  { name: 'Aurangabad', latitude: 19.8762, longitude: 75.3433 },
  { name: 'Dharashiv', latitude: 18.1853, longitude: 76.041 },
  { name: 'Dhule', latitude: 20.9042, longitude: 74.7749 },
  { name: 'Gadchiroli', latitude: 20.1809, longitude: 80.003 },
  { name: 'Gondia', latitude: 21.4624, longitude: 80.221 },
  { name: 'Hingoli', latitude: 19.7173, longitude: 77.1494 },
  { name: 'Jalgaon', latitude: 21.0077, longitude: 75.5626 },
  { name: 'Jalna', latitude: 19.8347, longitude: 75.88 },
  { name: 'Kolhapur', latitude: 16.705, longitude: 74.2433 },
  { name: 'Latur', latitude: 18.4088, longitude: 76.5604 },
  { name: 'Mumbai', latitude: 19.076, longitude: 72.8777 },
  { name: 'Nagpur', latitude: 21.1458, longitude: 79.0882 },
  { name: 'Nanded', latitude: 19.1383, longitude: 77.321 },
  { name: 'Nandurbar', latitude: 21.3709, longitude: 74.2409 },
  { name: 'Nashik', latitude: 19.9975, longitude: 73.7898 },
  { name: 'Palghar', latitude: 19.6967, longitude: 72.7699 },
  { name: 'Parbhani', latitude: 19.2608, longitude: 76.7748 },
  { name: 'Pune', latitude: 18.5204, longitude: 73.8567 },
  { name: 'Raigad', latitude: 18.5158, longitude: 73.1822 },
  { name: 'Ratnagiri', latitude: 16.9902, longitude: 73.312 },
  { name: 'Sangli', latitude: 16.8524, longitude: 74.5815 },
  { name: 'Satara', latitude: 17.6805, longitude: 73.9997 },
  { name: 'Sindhudurg', latitude: 16.3492, longitude: 73.5594 },
  { name: 'Solapur', latitude: 17.6599, longitude: 75.9064 },
  { name: 'Thane', latitude: 19.2183, longitude: 72.9781 },
  { name: 'Wardha', latitude: 20.7453, longitude: 78.6022 },
  { name: 'Washim', latitude: 20.1119, longitude: 77.1333 },
  { name: 'Yavatmal', latitude: 20.3888, longitude: 78.1204 },
];

export const DISTRICT_PICKER_LIST: DistrictCoord[] = Array.from(
  new Map(
    MAHARASHTRA_DISTRICT_COORDS.filter(
      (d) => !['Ahmednagar', 'Amarawati', 'Chattrapati Sambhajinagar', 'Aurangabad'].includes(d.name)
    ).map((d) => [d.name, d])
  ).values()
).sort((a, b) => a.name.localeCompare(b.name));

export function findDistrictCoord(name?: string | null, stateHint?: string | null): DistrictCoord | null {
  if (!name) return null;
  const q = name.trim().toLowerCase();
  if (!q) return null;
  const exact = MAHARASHTRA_DISTRICT_COORDS.find((d) => d.name.toLowerCase() === q);
  if (exact) return exact;
  const panIndia = findDistrictAcrossIndia(name, stateHint);
  if (panIndia) {
    return {
      name: panIndia.district.name,
      latitude: panIndia.district.latitude,
      longitude: panIndia.district.longitude,
    };
  }
  return MAHARASHTRA_DISTRICT_COORDS.find((d) => d.name.toLowerCase().includes(q) || q.includes(d.name.toLowerCase())) ?? null;
}

export function haversineDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((R * c).toFixed(1));
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function ageHoursFromDate(obsDate: string): number {
  const parsed = Date.parse(`${obsDate}T00:00:00+05:30`);
  if (Number.isNaN(parsed)) return 999;
  return Math.max(0, Math.round((Date.now() - parsed) / (1000 * 60 * 60)));
}

function freshnessBucket(obsDate: string): 'FRESH' | 'RECENT' | 'STALE' | 'EXPIRED' {
  const hours = ageHoursFromDate(obsDate);
  if (hours <= 36) return 'FRESH';
  if (hours <= 72) return 'RECENT';
  if (hours <= 168) return 'STALE';
  return 'EXPIRED';
}

export function normalizeCommodityKey(commodity: string): string {
  return commodity.trim().toLowerCase();
}

export function formatMarketDate(iso: string): string {
  if (!iso) return '—';
  const d = new Date(`${iso}T00:00:00+05:30`);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }).format(d);
}

export function getCommodityDirectory(observations: MarketObservation[]): string[] {
  return Array.from(new Set(observations.map((o) => o.commodity))).sort((a, b) => a.localeCompare(b));
}

export function buildMarketCompareRows(
  observations: MarketObservation[],
  params: {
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
    tripType: 'one_way' | 'round_trip';
    transportPerKmTotal: number;
    flatTransportCost?: number | null;
    vehicleId?: string;
    dieselPricePerL?: number;
    transportMode?: 'vehicle' | 'custom_per_km' | 'flat';
    loadingCostPerUnit: number;
    unloadingCostPerUnit: number;
    commissionPercent: number;
    otherSellingCosts: number;
    storageCostPerUnitPerDay?: number;
    storageDays?: number;
    wastagePercent?: number;
  }
): {
  rows: SmartSellMarketRow[];
  anomaliesRetained: SmartSellMarketRow[];
  peerMedianModal: number | null;
  latestDate: string | null;
  distanceNotice: string;
} {
  const targetCrop = params.commodity.trim().toLowerCase();
  const targetVar = params.variety?.trim().toLowerCase() || '';
  const targetGrade = params.grade?.trim().toLowerCase() || '';
  const farmStateClean = (params.farmState || '').trim().toLowerCase();
  const scope = params.marketScope || 'all_loaded';
  const targetStateRaw =
    scope === 'same_state'
      ? params.farmState || ''
      : scope === 'custom_state'
        ? params.marketState || ''
        : params.marketState || '';
  const targetState =
    scope === 'all_loaded' || !targetStateRaw || targetStateRaw.toLowerCase() === 'all' || targetStateRaw.toLowerCase() === 'all india'
      ? ''
      : targetStateRaw.trim().toLowerCase();
  const targetDistRaw = scope === 'same_district' ? params.farmDistrict : params.marketDistrict || '';
  const targetDist =
    !targetDistRaw || targetDistRaw.toLowerCase() === 'all'
      ? ''
      : targetDistRaw.trim().toLowerCase();
  const targetTaluka = (params.marketTaluka || '').trim().toLowerCase();
  const maxDistKm = typeof params.maxDistanceKm === 'number' && params.maxDistanceKm > 0 ? params.maxDistanceKm : null;

  const matching = observations.filter((o) => {
    if (o.modalPriceInr <= 0 || o.validationStatus === 'disabled_pending_credentials') return false;
    if (targetState) {
      const obsState = (o.state || '').trim().toLowerCase();
      if (!(obsState === targetState || obsState.includes(targetState) || targetState.includes(obsState))) return false;
    }
    if (targetDist) {
      const obsDist = (o.district || '').trim().toLowerCase();
      if (!(obsDist === targetDist || obsDist.includes(targetDist) || targetDist.includes(obsDist))) return false;
    }
    if (targetTaluka) {
      const obsMkt = (o.market || '').toLowerCase();
      const obsDist = (o.district || '').toLowerCase();
      if (!obsMkt.includes(targetTaluka) && !obsDist.includes(targetTaluka)) return false;
    }
    const c = o.commodity.toLowerCase();
    if (!(c === targetCrop || c.includes(targetCrop) || targetCrop.includes(c))) return false;
    if (targetVar && targetVar !== 'all' && !o.variety.toLowerCase().includes(targetVar)) return false;
    if (targetGrade && targetGrade !== 'all' && !(o.grade || '').toLowerCase().includes(targetGrade)) return false;
    return true;
  });

  if (matching.length === 0) {
    const scopeDesc = [
      targetStateRaw && targetState ? targetStateRaw : '',
      targetDistRaw && targetDist ? targetDistRaw : '',
      targetTaluka ? `"${params.marketTaluka}"` : '',
    ]
      .filter(Boolean)
      .join(' · ');
    return {
      rows: [],
      anomaliesRetained: [],
      peerMedianModal: null,
      latestDate: null,
      distanceNotice: scopeDesc
        ? `No verified AGMARKNET observations matched ${params.commodity} in ${scopeDesc}.`
        : 'No verified AGMARKNET observations matched the selected crop filters.',
    };
  }

  const latestDate = matching.reduce((max, o) => (o.observationDate > max ? o.observationDate : max), matching[0].observationDate);
  const peerMedianModal = median(matching.map((o) => o.modalPriceInr));
  const originCoord = findDistrictCoord(params.farmDistrict, params.farmState || undefined);
  const qtyConv = convertQuantity(Math.max(0.01, params.quantity), params.quantityUnit);
  const qtyQuintals = Math.max(0.01, qtyConv.quintals);
  const flatOverride = typeof params.flatTransportCost === 'number' && params.flatTransportCost >= 0 ? params.flatTransportCost : null;
  const effectiveMode: 'vehicle' | 'custom_per_km' | 'flat' =
    flatOverride !== null
      ? 'flat'
      : params.transportMode === 'custom_per_km'
        ? 'custom_per_km'
        : 'vehicle';
  const dieselPricePerL = Math.max(40, Math.min(200, Number(params.dieselPricePerL) || DEFAULT_DIESEL_PRICE_INR));
  const requestedVehicleId = params.vehicleId && params.vehicleId !== 'auto' ? params.vehicleId : 'auto';
  const wastagePct = Math.min(40, Math.max(0, params.wastagePercent || 0));
  const storageDays = Math.min(90, Math.max(0, params.storageDays || 0));
  const storagePerQtlDay = Math.max(0, params.storageCostPerUnitPerDay || 0);

  const built: SmartSellMarketRow[] = matching.map((o) => {
    const destCoord = findDistrictCoord(o.district, o.state);
    const sameState = !farmStateClean || !o.state || o.state.trim().toLowerCase() === farmStateClean;
    const sameDistrict = Boolean(
      sameState &&
        ((originCoord && destCoord && originCoord.name.toLowerCase() === destCoord.name.toLowerCase()) ||
          o.district.trim().toLowerCase() === params.farmDistrict.trim().toLowerCase())
    );
    const straightLineKm =
      originCoord && destCoord
        ? sameDistrict
          ? 12
          : haversineDistanceKm(originCoord.latitude, originCoord.longitude, destCoord.latitude, destCoord.longitude)
        : null;

    // Strict road estimate: Indian highway curvature ×1.24 for inter-district, 15 km local haul for same district
    const oneWayRoadKm =
      straightLineKm !== null
        ? sameDistrict
          ? SAME_DISTRICT_ONE_WAY_KM
          : Number((straightLineKm * ROAD_TORTUOSITY_FACTOR).toFixed(1))
        : null;
    const returnRoadKm = oneWayRoadKm;
    const roundTripRoadKm = oneWayRoadKm !== null ? Number((oneWayRoadKm * 2).toFixed(1)) : null;
    const billableKm =
      oneWayRoadKm !== null
        ? params.tripType === 'round_trip'
          ? roundTripRoadKm
          : oneWayRoadKm
        : null;

    // Always evaluate all real vehicles whenever distance is known so farmer can inspect & switch vehicles
    const vehicleEval =
      oneWayRoadKm !== null
        ? evaluateAllVehicles(qtyQuintals, oneWayRoadKm, dieselPricePerL, params.tripType)
        : null;
    const selectedVehicle =
      vehicleEval
        ? requestedVehicleId === 'auto'
          ? vehicleEval.recommended
          : vehicleEval.options.find((opt) => opt.vehicle.id === requestedVehicleId) ?? vehicleEval.recommended
        : null;

    // Separate Going (one-way) vs Return vs Round-Trip transport costs
    let oneWayTransportCost: number | null = null;
    let returnTransportCost: number | null = null;
    let roundTripTransportCost: number | null = null;

    if (effectiveMode === 'flat' && flatOverride !== null) {
      if (params.tripType === 'one_way') {
        oneWayTransportCost = Math.round(flatOverride);
        returnTransportCost = 0;
        roundTripTransportCost = oneWayTransportCost;
      } else {
        // When user gives a single flat round-trip quote, attribute 55% going (loaded) & 45% return (empty)
        oneWayTransportCost = Math.round(flatOverride * 0.55);
        returnTransportCost = Math.round(flatOverride) - oneWayTransportCost;
        roundTripTransportCost = oneWayTransportCost + returnTransportCost;
      }
    } else if (effectiveMode === 'custom_per_km' && oneWayRoadKm !== null) {
      const rate = Math.max(0, params.transportPerKmTotal);
      oneWayTransportCost = Math.round(oneWayRoadKm * rate);
      returnTransportCost = Math.round(oneWayRoadKm * rate);
      roundTripTransportCost = oneWayTransportCost + returnTransportCost;
    } else if (selectedVehicle) {
      oneWayTransportCost = selectedVehicle.oneWayCost;
      returnTransportCost = selectedVehicle.returnCost;
      roundTripTransportCost = selectedVehicle.roundTripCost;
    }

    const activeTransportCost =
      params.tripType === 'round_trip' ? roundTripTransportCost : oneWayTransportCost;

    const grossRevenue = Math.round(o.modalPriceInr * qtyQuintals);
    const loadingCost = Math.round(qtyQuintals * Math.max(0, params.loadingCostPerUnit));
    const unloadingCost = Math.round(qtyQuintals * Math.max(0, params.unloadingCostPerUnit));
    const commissionCost = Math.round((grossRevenue * Math.max(0, params.commissionPercent)) / 100);
    const otherCosts = Math.round(Math.max(0, params.otherSellingCosts));
    const storageCost = Math.round(qtyQuintals * storagePerQtlDay * storageDays);
    const wastageCost = Math.round((grossRevenue * wastagePct) / 100);

    const nonTransportExpenses = loadingCost + unloadingCost + commissionCost + otherCosts + storageCost + wastageCost;

    const oneWayTotalExpenses = nonTransportExpenses + (oneWayTransportCost ?? 0);
    const oneWayNetRevenue = grossRevenue - oneWayTotalExpenses;
    const oneWayNetPricePerQuintal = Math.round(oneWayNetRevenue / qtyQuintals);

    const roundTripTotalExpenses = nonTransportExpenses + (roundTripTransportCost ?? 0);
    const roundTripNetRevenue = grossRevenue - roundTripTotalExpenses;
    const roundTripNetPricePerQuintal = Math.round(roundTripNetRevenue / qtyQuintals);

    const totalExpenses = params.tripType === 'round_trip' ? roundTripTotalExpenses : oneWayTotalExpenses;
    const netRevenue = params.tripType === 'round_trip' ? roundTripNetRevenue : oneWayNetRevenue;
    const netPricePerQuintal = params.tripType === 'round_trip' ? roundTripNetPricePerQuintal : oneWayNetPricePerQuintal;

    const ageHours = ageHoursFromDate(o.observationDate);
    const freshness = freshnessBucket(o.observationDate);
    const outlierRatio = peerMedianModal && peerMedianModal > 0 ? Number((o.modalPriceInr / peerMedianModal).toFixed(2)) : null;
    const isPeerOutlier = outlierRatio !== null && (outlierRatio > 2.2 || outlierRatio < 0.45) && matching.length >= 4;
    const isAnomaly = o.validationStatus === 'anomaly_flagged' || isPeerOutlier;

    const warnings: string[] = [];
    if (o.observationDate < latestDate) {
      warnings.push(`Older observation (${o.observationDate} vs latest ${latestDate})`);
    }
    if (freshness === 'STALE' || freshness === 'EXPIRED') {
      warnings.push(`Stale price (${freshness}, ~${ageHours}h old)`);
    }
    if (effectiveMode === 'vehicle' && oneWayRoadKm !== null && selectedVehicle) {
      warnings.push(
        `Est. road dist: ${oneWayRoadKm} km go + ${returnRoadKm} km return (Haversine × ${ROAD_TORTUOSITY_FACTOR}); vehicle: ${selectedVehicle.tripsRequired}× ${selectedVehicle.vehicle.shortLabelEn} @ ₹${dieselPricePerL}/L diesel`
      );
    } else if (effectiveMode === 'custom_per_km' && oneWayRoadKm !== null) {
      warnings.push(`Custom ₹${params.transportPerKmTotal}/km applied to ${oneWayRoadKm} km each way`);
    } else if (activeTransportCost === null) {
      warnings.push('Distance unavailable — transport cost excluded');
    }
    if (o.validationStatus === 'anomaly_flagged') {
      warnings.push(o.anomalyNote || 'Wide min/max spread flagged during ingestion');
    }
    if (isPeerOutlier) {
      warnings.push(`Outlier vs peer median (${outlierRatio}x of ₹${Math.round(peerMedianModal || 0)}/qtl)`);
    }

    return {
      observationId: o.id,
      market: o.market,
      district: o.district,
      state: o.state,
      commodity: o.commodity,
      variety: o.variety,
      grade: o.grade || 'FAQ',
      observationDate: o.observationDate,
      modalPriceInr: o.modalPriceInr,
      minPriceInr: o.minPriceInr,
      maxPriceInr: o.maxPriceInr,
      freshness,
      ageHours,
      isAnomaly,
      isPeerOutlier,
      outlierRatio,
      straightLineKm,
      distanceKm: oneWayRoadKm,
      returnDistanceKm: returnRoadKm,
      roundTripDistanceKm: roundTripRoadKm,
      billableDistanceKm: billableKm,
      roadFactorUsed: sameDistrict ? 1 : ROAD_TORTUOSITY_FACTOR,
      distanceSource: effectiveMode === 'flat' ? 'flat_override' : oneWayRoadKm !== null ? 'haversine_district_estimate' : 'unavailable',
      grossRevenue,
      nonTransportExpenses,
      loadingCost,
      unloadingCost,
      commissionCost,
      otherCosts,
      storageCost,
      wastageCost,
      oneWayTransportCost,
      returnTransportCost,
      roundTripTransportCost,
      transportCost: activeTransportCost,
      oneWayTotalExpenses,
      oneWayNetRevenue,
      oneWayNetPricePerQuintal,
      roundTripTotalExpenses,
      roundTripNetRevenue,
      roundTripNetPricePerQuintal,
      totalExpenses,
      netRevenue,
      netPricePerQuintal,
      tripTypeUsed: params.tripType,
      dieselPricePerL,
      selectedVehicle,
      recommendedVehicle: vehicleEval?.recommended ?? null,
      vehicleOptions: vehicleEval?.options ?? [],
      isCompleteComparison: activeTransportCost !== null && !isAnomaly && freshness !== 'EXPIRED',
      warnings,
      rank: 0,
      isBestNetRevenue: false,
      isHighestPrice: false,
    };
  });

  const distanceFiltered = maxDistKm
    ? built.filter((r) => r.distanceKm !== null && r.distanceKm <= maxDistKm)
    : built;

  if (distanceFiltered.length === 0) {
    return {
      rows: [],
      anomaliesRetained: [],
      peerMedianModal: peerMedianModal !== null ? Math.round(peerMedianModal) : null,
      latestDate,
      distanceNotice: `No ${params.commodity} markets found within ${maxDistKm} km of ${params.farmDistrict}. Try increasing max distance.`,
    };
  }

  const anomaliesRetained = distanceFiltered.filter((r) => r.isAnomaly);
  const rankPool = distanceFiltered.filter((r) => !r.isAnomaly);
  const activeRanked = (rankPool.length > 0 ? rankPool : distanceFiltered).sort((a, b) => b.netRevenue - a.netRevenue);

  const maxModal = Math.max(...activeRanked.map((r) => r.modalPriceInr));
  activeRanked.forEach((r, idx) => {
    r.rank = idx + 1;
    r.isBestNetRevenue = idx === 0;
    r.isHighestPrice = r.modalPriceInr === maxModal;
  });

  return {
    rows: activeRanked,
    anomaliesRetained,
    peerMedianModal: peerMedianModal !== null ? Math.round(peerMedianModal) : null,
    latestDate,
    distanceNotice:
      effectiveMode === 'flat'
        ? 'Using your flat transport cost override (going 55% / return 45% split when round-trip).'
        : effectiveMode === 'custom_per_km'
          ? `Using your custom ₹${params.transportPerKmTotal}/km rate on est. road distance (Haversine × ${ROAD_TORTUOSITY_FACTOR}).`
          : originCoord
            ? `Exact vehicle model @ ₹${dieselPricePerL}/L diesel with est. road distance (Haversine × ${ROAD_TORTUOSITY_FACTOR}), separate loaded going & empty return mileage, and 50% NHAI 24h return toll pass ≤ 250 km.`
            : 'Origin district coordinates unavailable; transport cost is excluded from totals.',
  };
}

export function computeHistoricalAnalytics(
  observations: MarketObservation[],
  commodity: string,
  district: string,
  window: '7d' | '30d' | '90d' | 'all'
): MarketHistoryAnalytics {
  const targetCrop = commodity.trim().toLowerCase();
  const targetDist = district.trim().toLowerCase();

  const windowDays = window === '7d' ? 7 : window === '30d' ? 30 : window === '90d' ? 90 : null;
  const cutoffMs = windowDays !== null ? Date.now() - windowDays * 24 * 60 * 60 * 1000 : null;

  const filtered = observations.filter((o) => {
    if (o.modalPriceInr <= 0) return false;
    const c = o.commodity.toLowerCase();
    if (!(c === targetCrop || c.includes(targetCrop) || targetCrop.includes(c))) return false;
    if (targetDist && targetDist !== 'all' && o.district.toLowerCase() !== targetDist) return false;
    if (cutoffMs !== null) {
      const t = Date.parse(`${o.observationDate}T00:00:00+05:30`);
      if (!Number.isNaN(t) && t < cutoffMs) return false;
    }
    return true;
  });

  if (filtered.length === 0) {
    return {
      commodity,
      district: district || 'All Districts',
      window,
      hasSufficientData: false,
      dataPointsCount: 0,
      totalObservations: 0,
      latestDate: null,
      earliestDate: null,
      latestModalAvg: null,
      periodStartPrice: null,
      priceChange: null,
      priceChangePercent: null,
      periodHigh: null,
      periodLow: null,
      averageModalPrice: null,
      volatilityStdDev: null,
      volatilityPercent: null,
      totalArrivals: null,
      hasArrivalData: false,
      series: [],
      seasonalPatterns: [],
      gapsNote: 'No actual AGMARKNET reporting days matched this filter. Missing data is never fabricated.',
    };
  }

  const byDate = new Map<string, MarketObservation[]>();
  for (const row of filtered) {
    const arr = byDate.get(row.observationDate) ?? [];
    arr.push(row);
    byDate.set(row.observationDate, arr);
  }

  const sortedDates = Array.from(byDate.keys()).sort();
  const series = sortedDates.map((date, idx) => {
    const rows = byDate.get(date)!;
    const modalAvg = Math.round(rows.reduce((s, r) => s + r.modalPriceInr, 0) / rows.length);
    const minLow = Math.min(...rows.map((r) => r.minPriceInr));
    const maxHigh = Math.max(...rows.map((r) => r.maxPriceInr));
    const sma7Slice = sortedDates.slice(Math.max(0, idx - 6), idx + 1);
    const sma7 =
      sma7Slice.length >= 3
        ? Math.round(
            sma7Slice.reduce((sum, d) => {
              const rs = byDate.get(d)!;
              return sum + rs.reduce((a, b) => a + b.modalPriceInr, 0) / rs.length;
            }, 0) / sma7Slice.length
          )
        : null;
    return {
      date,
      modalAvg,
      minLow,
      maxHigh,
      observationCount: rows.length,
      sma7,
    };
  });

  const modals = filtered.map((o) => o.modalPriceInr);
  const avg = Math.round(modals.reduce((a, b) => a + b, 0) / modals.length);
  const variance = modals.reduce((sum, x) => sum + (x - avg) ** 2, 0) / modals.length;
  const stdDev = Math.round(Math.sqrt(variance));
  const latestModalAvg = series[series.length - 1].modalAvg;
  const periodStartPrice = series[0].modalAvg;
  const priceChange = series.length >= 2 ? latestModalAvg - periodStartPrice : 0;
  const priceChangePercent =
    series.length >= 2 && periodStartPrice > 0 ? Number(((priceChange / periodStartPrice) * 100).toFixed(1)) : 0;

  // Monthly grouping
  const byMonth = new Map<string, MarketObservation[]>();
  for (const row of filtered) {
    const m = row.observationDate.slice(0, 7);
    const arr = byMonth.get(m) ?? [];
    arr.push(row);
    byMonth.set(m, arr);
  }
  const seasonalPatterns = Array.from(byMonth.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, rows]) => {
      const dt = new Date(`${month}-01T00:00:00+05:30`);
      const monthLabel = Number.isNaN(dt.getTime())
        ? month
        : new Intl.DateTimeFormat('en-IN', { month: 'short', year: 'numeric' }).format(dt);
      return {
        month,
        monthLabel,
        avgModalPrice: Math.round(rows.reduce((s, r) => s + r.modalPriceInr, 0) / rows.length),
        observationCount: rows.length,
      };
    });

  return {
    commodity,
    district: district || 'All Districts',
    window,
    hasSufficientData: series.length >= 1,
    dataPointsCount: series.length,
    totalObservations: filtered.length,
    latestDate: sortedDates[sortedDates.length - 1],
    earliestDate: sortedDates[0],
    latestModalAvg,
    periodStartPrice,
    priceChange,
    priceChangePercent,
    periodHigh: Math.max(...filtered.map((o) => o.maxPriceInr)),
    periodLow: Math.min(...filtered.map((o) => o.minPriceInr)),
    averageModalPrice: avg,
    volatilityStdDev: stdDev,
    volatilityPercent: avg > 0 ? Number(((stdDev / avg) * 100).toFixed(1)) : 0,
    totalArrivals: null,
    hasArrivalData: false,
    series,
    seasonalPatterns,
    gapsNote: `Showing ${series.length} actual reporting day(s) across ${filtered.length} observation(s) in ${window}. Missing market-closed days are never interpolated.`,
  };
}

export function runSmartSellAnalysis(
  observations: MarketObservation[],
  input: SmartSellInput
): SmartSellAnalysisResult {
  const compare = buildMarketCompareRows(observations, {
    commodity: input.commodity,
    variety: input.variety,
    grade: input.grade,
    quantity: input.quantity,
    quantityUnit: input.quantityUnit,
    farmState: input.farmState,
    farmDistrict: input.farmDistrict,
    farmTaluka: input.farmTaluka,
    marketScope: input.marketScope,
    marketState: input.marketState,
    marketDistrict: input.marketDistrict,
    marketTaluka: input.marketTaluka,
    maxDistanceKm: input.maxDistanceKm,
    tripType: input.tripType,
    transportPerKmTotal: input.transportPerKmTotal,
    flatTransportCost: input.flatTransportCost,
    vehicleId: input.vehicleId,
    dieselPricePerL: input.dieselPricePerL,
    transportMode: input.transportMode,
    loadingCostPerUnit: input.loadingCostPerUnit,
    unloadingCostPerUnit: input.unloadingCostPerUnit,
    commissionPercent: input.commissionPercent,
    otherSellingCosts: input.otherSellingCosts,
    storageCostPerUnitPerDay: input.storageCostPerUnitPerDay,
    storageDays: 0,
    wastagePercent: input.wastagePercent,
  });

  const scopedTrendObs =
    input.marketScope === 'same_state' && input.farmState
      ? observations.filter((o) => o.state.toLowerCase() === input.farmState!.trim().toLowerCase())
      : input.marketScope === 'custom_state' && input.marketState && input.marketState !== 'All India'
        ? observations.filter((o) => o.state.toLowerCase() === input.marketState!.trim().toLowerCase())
        : observations;
  const best = compare.rows[0] ?? null;
  const trends = computeHistoricalAnalytics(
    scopedTrendObs,
    input.commodity,
    input.marketScope === 'same_district' ? input.farmDistrict : input.marketDistrict || 'all',
    '30d'
  );
  const qtyConv = convertQuantity(Math.max(0.01, input.quantity), input.quantityUnit);

  let action: SmartSellDecisionAction = 'INSUFFICIENT_DATA';
  let confidence: 'LOW' | 'MEDIUM' | 'HIGH' = 'LOW';
  const reasonsEn: string[] = [];
  const reasonsMr: string[] = [];
  const reasonsHi: string[] = [];
  const actionsEn: string[] = [];
  const actionsMr: string[] = [];
  const actionsHi: string[] = [];

  if (!best) {
    const locLabel =
      input.marketScope === 'same_district'
        ? `${input.farmDistrict}${input.farmState ? `, ${input.farmState}` : ''}`
        : input.marketScope === 'same_state' && input.farmState
          ? input.farmState
          : input.marketState || 'selected location';
    reasonsEn.push(`No verified AGMARKNET observations matched ${input.commodity} for ${locLabel}.`);
    reasonsMr.push(`${locLabel} मध्ये ${input.commodity} साठी पडताळलेले AGMARKNET दर सध्या उपलब्ध नाहीत.`);
    reasonsHi.push(`${locLabel} में ${input.commodity} के लिए सत्यापित AGMARKNET भाव अभी उपलब्ध नहीं हैं।`);
    actionsEn.push('Sync that state’s live data, clear the taluka/district filter, or switch to All Loaded States.');
    actionsMr.push('त्या राज्याचा डेटा सिंक करा, तालुका/जिल्हा फिल्टर काढा किंवा सर्व राज्ये निवडा.');
    actionsHi.push('उस राज्य का डेटा सिंक करें, तहसील/जिला फ़िल्टर हटाएँ या सभी राज्य चुनें।');
  } else {
    const isFresh = best.freshness === 'FRESH' || best.freshness === 'RECENT';
    const hasExpected = typeof input.expectedSellingPrice === 'number' && input.expectedSellingPrice > 0;
    const expectedGapPct = hasExpected
      ? Number((((best.netPricePerQuintal - input.expectedSellingPrice!) / input.expectedSellingPrice!) * 100).toFixed(1))
      : null;

    if (!isFresh) {
      action = 'INSUFFICIENT_DATA';
      confidence = 'LOW';
      reasonsEn.push(`Latest available price at ${best.market} is stale (${best.observationDate}).`);
      reasonsMr.push(`${best.market} येथील उपलब्ध दर जुना (${best.observationDate}) आहे.`);
      reasonsHi.push(`${best.market} का उपलब्ध भाव पुराना (${best.observationDate}) है।`);
      actionsEn.push('Verify today’s local APMC rate before committing to dispatch.');
      actionsMr.push('विक्रीचा अंतिम निर्णय घेण्यापूर्वी आजचा स्थानिक बाजारभाव तपासा.');
      actionsHi.push('अंतिम निर्णय से पहले आज का स्थानीय मंडी भाव जाँच लें।');
    } else if (hasExpected && expectedGapPct !== null && expectedGapPct >= 0) {
      action = 'SELL_NOW';
      confidence = compare.rows.length >= 4 ? 'HIGH' : 'MEDIUM';
      reasonsEn.push(`${best.market} (${best.district}) yields ₹${best.netPricePerQuintal.toLocaleString('en-IN')}/qtl net — meeting/exceeding your target by ${expectedGapPct}%.`);
      reasonsMr.push(`${best.market} (${best.district}) येथे खर्च वजा जाता ₹${best.netPricePerQuintal.toLocaleString('en-IN')}/क्विंटल निव्वळ दर मिळतो — तुमच्या अपेक्षेपेक्षा ${expectedGapPct}% जास्त.`);
      reasonsHi.push(`${best.market} (${best.district}) में खर्च घटाकर ₹${best.netPricePerQuintal.toLocaleString('en-IN')}/क्विंटल शुद्ध भाव मिल रहा है।`);
      actionsEn.push(`Prioritize dispatch to ${best.market} or create an auction starting near ₹${best.modalPriceInr.toLocaleString('en-IN')}/qtl.`);
      actionsMr.push(`${best.market} ला प्राधान्य द्या किंवा ₹${best.modalPriceInr.toLocaleString('en-IN')}/क्विंटल जवळ लिलाव सुरू करा.`);
      actionsHi.push(`${best.market} को प्राथमिकता दें या ₹${best.modalPriceInr.toLocaleString('en-IN')}/क्विंटल के आसपास नीलामी शुरू करें।`);
    } else if (hasExpected && expectedGapPct !== null && expectedGapPct < -10 && input.maxWaitDays >= 3) {
      action = 'HOLD';
      confidence = 'MEDIUM';
      reasonsEn.push(`Best net rate (₹${best.netPricePerQuintal.toLocaleString('en-IN')}/qtl at ${best.market}) is ${Math.abs(expectedGapPct)}% below your target.`);
      reasonsMr.push(`सर्वोत्तम निव्वळ दर (₹${best.netPricePerQuintal.toLocaleString('en-IN')}/क्विंटल) तुमच्या अपेक्षेपेक्षा ${Math.abs(expectedGapPct)}% कमी आहे.`);
      reasonsHi.push(`सर्वोत्तम शुद्ध भाव (₹${best.netPricePerQuintal.toLocaleString('en-IN')}/क्विंटल) आपके लक्ष्य से ${Math.abs(expectedGapPct)}% कम है।`);
      actionsEn.push('Set a target price alert and weigh daily storage + wastage cost before holding.');
      actionsMr.push('लक्ष्य भावाचा अलर्ट लावा आणि साठवणूक व घट खर्च विचारात घ्या.');
      actionsHi.push('लक्ष्य भाव अलर्ट सेट करें और भंडारण व नुकसान खर्च जोड़कर निर्णय लें।');
    } else {
      action = 'COMPARE_LOCALLY';
      confidence = compare.rows.length >= 3 ? 'MEDIUM' : 'LOW';
      reasonsEn.push(`${best.market} leads ${compare.rows.length} ranked markets at ₹${best.netRevenue.toLocaleString('en-IN')} est. net revenue.`);
      reasonsMr.push(`${compare.rows.length} बाजारांमध्ये ${best.market} येथे सर्वाधिक अंदाजे निव्वळ उत्पन्न (₹${best.netRevenue.toLocaleString('en-IN')}) दिसते.`);
      reasonsHi.push(`${compare.rows.length} मंडियों में ${best.market} सर्वाधिक अनुमानित शुद्ध आय (₹${best.netRevenue.toLocaleString('en-IN')}) दे रही है।`);
      actionsEn.push('Compare net proceeds with local buyer farm-pickup offers in Live Auctions.');
      actionsMr.push('स्थानिक खरेदीदारांच्या थेट शेतातून उचलण्याच्या ऑफरशी तुलना करा.');
      actionsHi.push('लाइव नीलामी में स्थानीय खरीदार की फ़ार्म-पिकअप बोली से तुलना करें।');
    }

    if (compare.anomaliesRetained.length > 0) {
      reasonsEn.push(`${compare.anomaliesRetained.length} unusual observation(s) were flagged and kept separate from ranking.`);
      reasonsMr.push(`${compare.anomaliesRetained.length} असामान्य नोंदी रँकिंगमधून वेगळ्या ठेवल्या आहेत.`);
      reasonsHi.push(`${compare.anomaliesRetained.length} असामान्य मंडी रिकॉर्ड रैंकिंग से अलग रखे गए हैं।`);
    }
  }

  return {
    generatedAt: new Date().toISOString(),
    quantityQuintals: qtyConv.quintals,
    distanceNotice: compare.distanceNotice,
    peerMedianModal: compare.peerMedianModal,
    latestDate: compare.latestDate,
    recommendedMarket: best,
    rankedMarkets: compare.rows,
    anomaliesRetained: compare.anomaliesRetained,
    trends,
    decision: {
      action,
      confidence,
      labelEn: action.replace(/_/g, ' '),
      labelMr:
        action === 'SELL_NOW'
          ? 'आत्ता विका'
          : action === 'HOLD'
            ? 'थांबवा (होल्ड)'
            : action === 'COMPARE_LOCALLY'
              ? 'स्थानिक तुलना करा'
              : 'अपुरा डेटा',
      labelHi:
        action === 'SELL_NOW'
          ? 'अभी बेचें'
          : action === 'HOLD'
            ? 'रुकें (होल्ड)'
            : action === 'COMPARE_LOCALLY'
              ? 'स्थानीय तुलना करें'
              : 'अधूरा डेटा',
      reasonsEn,
      reasonsMr,
      reasonsHi,
      actionsEn,
      actionsMr,
      actionsHi,
      disclaimerEn: 'Decision-support estimate based on official reported APMC prices and your entered costs. Future prices and profits are never guaranteed.',
      disclaimerMr: 'अधिकृत APMC दर आणि तुम्ही भरलेल्या खर्चावर आधारित हा अंदाज आहे. भविष्यातील भाव किंवा नफ्याची खात्री नाही.',
      disclaimerHi: 'यह अनुमान आधिकारिक मंडी भाव और आपके खर्चों पर आधारित है। भविष्य के भाव या लाभ की कोई गारंटी नहीं है।',
    },
  };
}

export function evaluateAlertsAgainstObservations(
  alerts: MarketAlert[],
  observations: MarketObservation[]
): Array<{ alert: MarketAlert; matchedObservation: MarketObservation }> {
  const triggered: Array<{ alert: MarketAlert; matchedObservation: MarketObservation }> = [];
  for (const alert of alerts) {
    if (!alert.active) continue;
    const crop = alert.commodity.trim().toLowerCase();
    const dist = (alert.district || '').trim().toLowerCase();
    const candidates = observations.filter((o) => {
      if (o.modalPriceInr <= 0) return false;
      const cMatch = o.commodity.toLowerCase().includes(crop) || crop.includes(o.commodity.toLowerCase());
      const dMatch = !dist || dist === 'all' || o.district.toLowerCase() === dist;
      return cMatch && dMatch;
    });
    const hit = candidates.find((o) =>
      alert.condition === 'above'
        ? o.modalPriceInr >= alert.targetModalPerQuintalInr
        : o.modalPriceInr <= alert.targetModalPerQuintalInr
    );
    if (hit) {
      triggered.push({ alert, matchedObservation: hit });
    }
  }
  return triggered;
}

export function localizeDecision(result: SmartSellAnalysisResult['decision'], lang: LanguageCode) {
  return {
    label: lang === 'mr' ? result.labelMr : lang === 'hi' ? result.labelHi : result.labelEn,
    reasons: lang === 'mr' ? result.reasonsMr : lang === 'hi' ? result.reasonsHi : result.reasonsEn,
    actions: lang === 'mr' ? result.actionsMr : lang === 'hi' ? result.actionsHi : result.actionsEn,
    disclaimer: lang === 'mr' ? result.disclaimerMr : lang === 'hi' ? result.disclaimerHi : result.disclaimerEn,
  };
}

export function toCompareResult(observations: MarketObservation[], input: Parameters<typeof buildMarketCompareRows>[1]): MarketCompareResult {
  const res = buildMarketCompareRows(observations, input);
  return {
    commodity: input.commodity,
    quantityQuintals: convertQuantity(Math.max(0.01, input.quantity), input.quantityUnit).quintals,
    tripType: input.tripType,
    vehicleId: input.vehicleId || 'auto',
    dieselPricePerL: input.dieselPricePerL || DEFAULT_DIESEL_PRICE_INR,
    distanceNotice: res.distanceNotice,
    latestDate: res.latestDate,
    comparisons: res.rows,
    anomaliesRetained: res.anomaliesRetained,
  };
}

export type { MarketFavorite };
