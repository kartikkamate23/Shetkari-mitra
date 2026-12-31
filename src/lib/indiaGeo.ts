// Centralized Pan-India Geographic Master
// Covers all 28 Indian States and 8 Union Territories (36 total jurisdictions)
// Coordinates represent verified headquarters approximations for distance estimation only.
// Never claimed as exact farm-gate GPS coordinates.

export type DiscoveryScope = 'nearby' | 'district' | 'state' | 'interstate' | 'all_india';

export interface GeoDistrict {
  code: string;
  name: string;
  latitude: number;
  longitude: number;
  coordSource: 'hq_verified' | 'estimated';
  majorMandis?: string[];
  aliases?: string[];
}

export interface IndiaStateMeta {
  code: string; // ISO-like 2-letter vehicle/state code
  name: string;
  type: 'state' | 'ut';
  region: 'North' | 'West' | 'South' | 'East' | 'Central' | 'North-East' | 'Islands';
  defaultLanguage: 'en' | 'mr' | 'hi' | 'kn';
  capital: string;
  apmcNote: string;
  districts: GeoDistrict[];
}

export const INDIA_STATES_AND_UTS: IndiaStateMeta[] = [
  {
    code: 'MH',
    name: 'Maharashtra',
    type: 'state',
    region: 'West',
    defaultLanguage: 'mr',
    capital: 'Mumbai',
    apmcNote: 'Verify MSAMB / local APMC rules before commercial interstate dispatch.',
    districts: [
      { code: 'MH-AHI', name: 'Ahilyanagar', latitude: 19.0948, longitude: 74.748, coordSource: 'hq_verified', aliases: ['Ahmednagar'] },
      { code: 'MH-AKO', name: 'Akola', latitude: 20.7002, longitude: 77.0082, coordSource: 'hq_verified' },
      { code: 'MH-AMR', name: 'Amravati', latitude: 20.932, longitude: 77.7523, coordSource: 'hq_verified', aliases: ['Amarawati'] },
      { code: 'MH-BEE', name: 'Beed', latitude: 18.9891, longitude: 75.7601, coordSource: 'hq_verified' },
      { code: 'MH-BHA', name: 'Bhandara', latitude: 21.1702, longitude: 79.6489, coordSource: 'hq_verified' },
      { code: 'MH-BUL', name: 'Buldhana', latitude: 20.5292, longitude: 76.1842, coordSource: 'hq_verified' },
      { code: 'MH-CHA', name: 'Chandrapur', latitude: 19.9615, longitude: 79.2961, coordSource: 'hq_verified' },
      { code: 'MH-CSN', name: 'Chhatrapati Sambhajinagar', latitude: 19.8762, longitude: 75.3433, coordSource: 'hq_verified', aliases: ['Aurangabad', 'Chattrapati Sambhajinagar'] },
      { code: 'MH-DHA', name: 'Dharashiv', latitude: 18.1853, longitude: 76.041, coordSource: 'hq_verified', aliases: ['Osmanabad'] },
      { code: 'MH-DHU', name: 'Dhule', latitude: 20.9042, longitude: 74.7749, coordSource: 'hq_verified' },
      { code: 'MH-GAD', name: 'Gadchiroli', latitude: 20.1809, longitude: 80.003, coordSource: 'hq_verified' },
      { code: 'MH-GON', name: 'Gondia', latitude: 21.4624, longitude: 80.221, coordSource: 'hq_verified' },
      { code: 'MH-HIN', name: 'Hingoli', latitude: 19.7173, longitude: 77.1494, coordSource: 'hq_verified' },
      { code: 'MH-JAL', name: 'Jalgaon', latitude: 21.0077, longitude: 75.5626, coordSource: 'hq_verified' },
      { code: 'MH-JLN', name: 'Jalna', latitude: 19.8347, longitude: 75.88, coordSource: 'hq_verified' },
      { code: 'MH-KOL', name: 'Kolhapur', latitude: 16.705, longitude: 74.2433, coordSource: 'hq_verified' },
      { code: 'MH-LAT', name: 'Latur', latitude: 18.4088, longitude: 76.5604, coordSource: 'hq_verified' },
      { code: 'MH-MUM', name: 'Mumbai', latitude: 19.076, longitude: 72.8777, coordSource: 'hq_verified' },
      { code: 'MH-NAG', name: 'Nagpur', latitude: 21.1458, longitude: 79.0882, coordSource: 'hq_verified' },
      { code: 'MH-NAN', name: 'Nanded', latitude: 19.1383, longitude: 77.321, coordSource: 'hq_verified' },
      { code: 'MH-NDB', name: 'Nandurbar', latitude: 21.3709, longitude: 74.2409, coordSource: 'hq_verified' },
      { code: 'MH-NAS', name: 'Nashik', latitude: 19.9975, longitude: 73.7898, coordSource: 'hq_verified', majorMandis: ['Lasalgaon', 'Pimpalgaon', 'Nashik'] },
      { code: 'MH-PAL', name: 'Palghar', latitude: 19.6967, longitude: 72.7699, coordSource: 'hq_verified' },
      { code: 'MH-PAR', name: 'Parbhani', latitude: 19.2608, longitude: 76.7748, coordSource: 'hq_verified' },
      { code: 'MH-PUN', name: 'Pune', latitude: 18.5204, longitude: 73.8567, coordSource: 'hq_verified', majorMandis: ['Pune (Gultekdi)', 'Junnar', 'Baramati'] },
      { code: 'MH-RAI', name: 'Raigad', latitude: 18.5158, longitude: 73.1822, coordSource: 'hq_verified' },
      { code: 'MH-RAT', name: 'Ratnagiri', latitude: 16.9902, longitude: 73.312, coordSource: 'hq_verified' },
      { code: 'MH-SNG', name: 'Sangli', latitude: 16.8524, longitude: 74.5815, coordSource: 'hq_verified' },
      { code: 'MH-SAT', name: 'Satara', latitude: 17.6805, longitude: 73.9997, coordSource: 'hq_verified' },
      { code: 'MH-SIN', name: 'Sindhudurg', latitude: 16.3492, longitude: 73.5594, coordSource: 'hq_verified' },
      { code: 'MH-SOL', name: 'Solapur', latitude: 17.6599, longitude: 75.9064, coordSource: 'hq_verified' },
      { code: 'MH-THA', name: 'Thane', latitude: 19.2183, longitude: 72.9781, coordSource: 'hq_verified' },
      { code: 'MH-WAR', name: 'Wardha', latitude: 20.7453, longitude: 78.6022, coordSource: 'hq_verified' },
      { code: 'MH-WAS', name: 'Washim', latitude: 20.1119, longitude: 77.1333, coordSource: 'hq_verified' },
      { code: 'MH-YAV', name: 'Yavatmal', latitude: 20.3888, longitude: 78.1204, coordSource: 'hq_verified' },
    ],
  },
  {
    code: 'KA',
    name: 'Karnataka',
    type: 'state',
    region: 'South',
    defaultLanguage: 'kn',
    capital: 'Bengaluru',
    apmcNote: 'Verify Karnataka APMC / ReMS compliance prior to commercial trade.',
    districts: [
      { code: 'KA-BGK', name: 'Bagalkote', latitude: 16.1691, longitude: 75.6615, coordSource: 'hq_verified', aliases: ['Bagalkot'] },
      { code: 'KA-BLY', name: 'Ballari', latitude: 15.1394, longitude: 76.9214, coordSource: 'hq_verified', aliases: ['Bellary'] },
      { code: 'KA-BEL', name: 'Belagavi', latitude: 15.8497, longitude: 74.4977, coordSource: 'hq_verified', aliases: ['Belgaum'] },
      { code: 'KA-BLR-R', name: 'Bengaluru Rural', latitude: 13.2846, longitude: 77.6078, coordSource: 'hq_verified', aliases: ['Bangalore Rural'] },
      { code: 'KA-BLR', name: 'Bengaluru Urban', latitude: 12.9716, longitude: 77.5946, coordSource: 'hq_verified', aliases: ['Bengaluru', 'Bangalore', 'Bangalore Urban'] },
      { code: 'KA-BID', name: 'Bidar', latitude: 17.9104, longitude: 77.5199, coordSource: 'hq_verified' },
      { code: 'KA-CHN', name: 'Chamarajanagar', latitude: 11.9261, longitude: 76.9437, coordSource: 'hq_verified', aliases: ['Chamrajnagar', 'Chamarajanagara'] },
      { code: 'KA-CKB', name: 'Chikkaballapura', latitude: 13.4355, longitude: 77.7315, coordSource: 'hq_verified', aliases: ['Chikkaballapur', 'Chikballapur'] },
      { code: 'KA-CKM', name: 'Chikkamagaluru', latitude: 13.3161, longitude: 75.772, coordSource: 'hq_verified', aliases: ['Chikmagalur', 'Chickmagalur'] },
      { code: 'KA-CTD', name: 'Chitradurga', latitude: 14.2251, longitude: 76.398, coordSource: 'hq_verified' },
      { code: 'KA-DKD', name: 'Dakshina Kannada', latitude: 12.9141, longitude: 74.856, coordSource: 'hq_verified', aliases: ['Mangaluru', 'Mangalore', 'South Kanara'] },
      { code: 'KA-DAV', name: 'Davanagere', latitude: 14.4644, longitude: 75.9218, coordSource: 'hq_verified', aliases: ['Davangere'] },
      { code: 'KA-DHW', name: 'Dharwad', latitude: 15.4589, longitude: 75.0078, coordSource: 'hq_verified', aliases: ['Hubballi', 'Hubli'] },
      { code: 'KA-GDG', name: 'Gadag', latitude: 15.4315, longitude: 75.6355, coordSource: 'hq_verified' },
      { code: 'KA-HAS', name: 'Hassan', latitude: 13.0033, longitude: 76.1004, coordSource: 'hq_verified' },
      { code: 'KA-HVR', name: 'Haveri', latitude: 14.7951, longitude: 75.3991, coordSource: 'hq_verified' },
      { code: 'KA-KAL', name: 'Kalaburagi', latitude: 17.3297, longitude: 76.8343, coordSource: 'hq_verified', aliases: ['Gulbarga'] },
      { code: 'KA-KDG', name: 'Kodagu', latitude: 12.4244, longitude: 75.7382, coordSource: 'hq_verified', aliases: ['Madikeri', 'Coorg'] },
      { code: 'KA-KOL', name: 'Kolar', latitude: 13.136, longitude: 78.1292, coordSource: 'hq_verified' },
      { code: 'KA-KPL', name: 'Koppal', latitude: 15.3547, longitude: 76.1548, coordSource: 'hq_verified', aliases: ['Koppala'] },
      { code: 'KA-MND', name: 'Mandya', latitude: 12.5218, longitude: 76.8951, coordSource: 'hq_verified' },
      { code: 'KA-MYS', name: 'Mysuru', latitude: 12.2958, longitude: 76.6394, coordSource: 'hq_verified', aliases: ['Mysore'] },
      { code: 'KA-RCH', name: 'Raichur', latitude: 16.212, longitude: 77.3439, coordSource: 'hq_verified' },
      { code: 'KA-RMN', name: 'Ramanagara', latitude: 12.715, longitude: 77.2813, coordSource: 'hq_verified', aliases: ['Bengaluru South', 'Bangalore South'] },
      { code: 'KA-SHM', name: 'Shivamogga', latitude: 13.9299, longitude: 75.5681, coordSource: 'hq_verified', aliases: ['Shimoga'] },
      { code: 'KA-TMK', name: 'Tumakuru', latitude: 13.3379, longitude: 77.1173, coordSource: 'hq_verified', aliases: ['Tumkur'] },
      { code: 'KA-UDP', name: 'Udupi', latitude: 13.3409, longitude: 74.7421, coordSource: 'hq_verified' },
      { code: 'KA-UKD', name: 'Uttara Kannada', latitude: 14.818, longitude: 74.1297, coordSource: 'hq_verified', aliases: ['Karwar', 'North Kanara'] },
      { code: 'KA-VJN', name: 'Vijayanagara', latitude: 15.2689, longitude: 76.3909, coordSource: 'hq_verified', aliases: ['Hosapete', 'Hospet'] },
      { code: 'KA-BIJ', name: 'Vijayapura', latitude: 16.8302, longitude: 75.71, coordSource: 'hq_verified', aliases: ['Bijapur'] },
      { code: 'KA-YDG', name: 'Yadgir', latitude: 16.7701, longitude: 77.1376, coordSource: 'hq_verified', aliases: ['Yadgiri'] },
    ],
  },
  {
    code: 'GJ',
    name: 'Gujarat',
    type: 'state',
    region: 'West',
    defaultLanguage: 'hi',
    capital: 'Gandhinagar',
    apmcNote: 'Verify Gujarat APMC unified license and mandi cess applicability.',
    districts: [
      { code: 'GJ-AHD', name: 'Ahmedabad', latitude: 23.0225, longitude: 72.5714, coordSource: 'hq_verified' },
      { code: 'GJ-SUR', name: 'Surat', latitude: 21.1702, longitude: 72.8311, coordSource: 'hq_verified' },
      { code: 'GJ-RAJ', name: 'Rajkot', latitude: 22.3039, longitude: 70.8022, coordSource: 'hq_verified' },
      { code: 'GJ-VAD', name: 'Vadodara', latitude: 22.3072, longitude: 73.1812, coordSource: 'hq_verified' },
      { code: 'GJ-BHA', name: 'Bhavnagar', latitude: 21.7645, longitude: 72.1519, coordSource: 'hq_verified', majorMandis: ['Mahuva'] },
      { code: 'GJ-MEH', name: 'Mehsana', latitude: 23.588, longitude: 72.3693, coordSource: 'hq_verified', majorMandis: ['Unjha'] },
      { code: 'GJ-JUN', name: 'Junagadh', latitude: 21.5222, longitude: 70.4579, coordSource: 'hq_verified' },
      { code: 'GJ-BAN', name: 'Banaskantha', latitude: 24.1725, longitude: 72.4383, coordSource: 'hq_verified', majorMandis: ['Deesa'] },
    ],
  },
  {
    code: 'MP',
    name: 'Madhya Pradesh',
    type: 'state',
    region: 'Central',
    defaultLanguage: 'hi',
    capital: 'Bhopal',
    apmcNote: 'Verify MP Mandi Board rules and e-Anugya permits where required.',
    districts: [
      { code: 'MP-IND', name: 'Indore', latitude: 22.7196, longitude: 75.8577, coordSource: 'hq_verified' },
      { code: 'MP-BHO', name: 'Bhopal', latitude: 23.2599, longitude: 77.4126, coordSource: 'hq_verified' },
      { code: 'MP-UJJ', name: 'Ujjain', latitude: 23.1765, longitude: 75.7885, coordSource: 'hq_verified' },
      { code: 'MP-JAB', name: 'Jabalpur', latitude: 23.1815, longitude: 79.9864, coordSource: 'hq_verified' },
      { code: 'MP-NEE', name: 'Neemuch', latitude: 24.4764, longitude: 74.8726, coordSource: 'hq_verified' },
      { code: 'MP-MAN', name: 'Mandsaur', latitude: 24.0768, longitude: 75.0693, coordSource: 'hq_verified' },
      { code: 'MP-GWA', name: 'Gwalior', latitude: 26.2183, longitude: 78.1828, coordSource: 'hq_verified' },
      { code: 'MP-SEH', name: 'Sehore', latitude: 23.2032, longitude: 77.0844, coordSource: 'hq_verified' },
    ],
  },
  {
    code: 'RJ',
    name: 'Rajasthan',
    type: 'state',
    region: 'North',
    defaultLanguage: 'hi',
    capital: 'Jaipur',
    apmcNote: 'Verify Rajasthan Krishi Upaj Mandi Samiti requirements.',
    districts: [
      { code: 'RJ-JAI', name: 'Jaipur', latitude: 26.9124, longitude: 75.7873, coordSource: 'hq_verified' },
      { code: 'RJ-JOD', name: 'Jodhpur', latitude: 26.2389, longitude: 73.0243, coordSource: 'hq_verified' },
      { code: 'RJ-KOT', name: 'Kota', latitude: 25.2138, longitude: 75.8648, coordSource: 'hq_verified' },
      { code: 'RJ-UDA', name: 'Udaipur', latitude: 24.5854, longitude: 73.7125, coordSource: 'hq_verified' },
      { code: 'RJ-BIK', name: 'Bikaner', latitude: 28.0229, longitude: 73.3119, coordSource: 'hq_verified' },
      { code: 'RJ-SGN', name: 'Sri Ganganagar', latitude: 29.9038, longitude: 73.8772, coordSource: 'hq_verified' },
      { code: 'RJ-ALW', name: 'Alwar', latitude: 27.553, longitude: 76.6346, coordSource: 'hq_verified' },
    ],
  },
  {
    code: 'UP',
    name: 'Uttar Pradesh',
    type: 'state',
    region: 'North',
    defaultLanguage: 'hi',
    capital: 'Lucknow',
    apmcNote: 'Verify UP Mandi Parishad licensing and gate-pass documentation.',
    districts: [
      { code: 'UP-LKO', name: 'Lucknow', latitude: 26.8467, longitude: 80.9462, coordSource: 'hq_verified' },
      { code: 'UP-AGR', name: 'Agra', latitude: 27.1767, longitude: 78.0081, coordSource: 'hq_verified' },
      { code: 'UP-KNW', name: 'Kanpur Nagar', latitude: 26.4499, longitude: 80.3319, coordSource: 'hq_verified' },
      { code: 'UP-VAR', name: 'Varanasi', latitude: 25.3176, longitude: 82.9739, coordSource: 'hq_verified' },
      { code: 'UP-MEE', name: 'Meerut', latitude: 28.9845, longitude: 77.7064, coordSource: 'hq_verified' },
      { code: 'UP-PRY', name: 'Prayagraj', latitude: 25.4358, longitude: 81.8463, coordSource: 'hq_verified' },
    ],
  },
  {
    code: 'PB',
    name: 'Punjab',
    type: 'state',
    region: 'North',
    defaultLanguage: 'hi',
    capital: 'Chandigarh',
    apmcNote: 'Verify Punjab Mandi Board rules and arthiya/J-form procedures.',
    districts: [
      { code: 'PB-LDH', name: 'Ludhiana', latitude: 30.901, longitude: 75.8573, coordSource: 'hq_verified' },
      { code: 'PB-ASR', name: 'Amritsar', latitude: 31.634, longitude: 74.8723, coordSource: 'hq_verified' },
      { code: 'PB-JAL', name: 'Jalandhar', latitude: 31.326, longitude: 75.5762, coordSource: 'hq_verified' },
      { code: 'PB-PAT', name: 'Patiala', latitude: 30.3398, longitude: 76.3869, coordSource: 'hq_verified' },
      { code: 'PB-BTH', name: 'Bathinda', latitude: 30.211, longitude: 74.9455, coordSource: 'hq_verified' },
    ],
  },
  {
    code: 'HR',
    name: 'Haryana',
    type: 'state',
    region: 'North',
    defaultLanguage: 'hi',
    capital: 'Chandigarh',
    apmcNote: 'Verify HSAMB rules and market fee exemptions.',
    districts: [
      { code: 'HR-KRN', name: 'Karnal', latitude: 29.6857, longitude: 76.9905, coordSource: 'hq_verified' },
      { code: 'HR-HIS', name: 'Hisar', latitude: 29.1492, longitude: 75.7217, coordSource: 'hq_verified' },
      { code: 'HR-GGN', name: 'Gurugram', latitude: 28.4595, longitude: 77.0266, coordSource: 'hq_verified' },
      { code: 'HR-SON', name: 'Sonipat', latitude: 28.9931, longitude: 77.0151, coordSource: 'hq_verified' },
      { code: 'HR-AMB', name: 'Ambala', latitude: 30.3782, longitude: 76.7767, coordSource: 'hq_verified' },
    ],
  },
  {
    code: 'AP',
    name: 'Andhra Pradesh',
    type: 'state',
    region: 'South',
    defaultLanguage: 'en',
    capital: 'Amaravati',
    apmcNote: 'Verify AP Marketing Department rules before commercial settlement.',
    districts: [
      { code: 'AP-GNT', name: 'Guntur', latitude: 16.3067, longitude: 80.4365, coordSource: 'hq_verified' },
      { code: 'AP-VJA', name: 'NTR (Vijayawada)', latitude: 16.5062, longitude: 80.648, coordSource: 'hq_verified' },
      { code: 'AP-KRN', name: 'Kurnool', latitude: 15.8281, longitude: 78.0373, coordSource: 'hq_verified' },
      { code: 'AP-ANA', name: 'Anantapur', latitude: 14.6819, longitude: 77.6006, coordSource: 'hq_verified' },
      { code: 'AP-VIZ', name: 'Visakhapatnam', latitude: 17.6868, longitude: 83.2185, coordSource: 'hq_verified' },
    ],
  },
  {
    code: 'TS',
    name: 'Telangana',
    type: 'state',
    region: 'South',
    defaultLanguage: 'en',
    capital: 'Hyderabad',
    apmcNote: 'Verify Telangana Agricultural Marketing Department requirements.',
    districts: [
      { code: 'TS-HYD', name: 'Hyderabad', latitude: 17.385, longitude: 78.4867, coordSource: 'hq_verified' },
      { code: 'TS-WAR', name: 'Warangal', latitude: 17.9689, longitude: 79.5941, coordSource: 'hq_verified' },
      { code: 'TS-KHM', name: 'Khammam', latitude: 17.2473, longitude: 80.1514, coordSource: 'hq_verified' },
      { code: 'TS-NIZ', name: 'Nizamabad', latitude: 18.6725, longitude: 78.0941, coordSource: 'hq_verified' },
    ],
  },
  {
    code: 'TN',
    name: 'Tamil Nadu',
    type: 'state',
    region: 'South',
    defaultLanguage: 'en',
    capital: 'Chennai',
    apmcNote: 'Verify TN Agricultural Marketing & Regulated Market guidelines.',
    districts: [
      { code: 'TN-CHN', name: 'Chennai', latitude: 13.0827, longitude: 80.2707, coordSource: 'hq_verified' },
      { code: 'TN-CBE', name: 'Coimbatore', latitude: 11.0168, longitude: 76.9558, coordSource: 'hq_verified' },
      { code: 'TN-MDU', name: 'Madurai', latitude: 9.9252, longitude: 78.1198, coordSource: 'hq_verified' },
      { code: 'TN-ERO', name: 'Erode', latitude: 11.341, longitude: 77.7172, coordSource: 'hq_verified' },
      { code: 'TN-SLM', name: 'Salem', latitude: 11.6643, longitude: 78.146, coordSource: 'hq_verified' },
    ],
  },
  {
    code: 'KL',
    name: 'Kerala',
    type: 'state',
    region: 'South',
    defaultLanguage: 'en',
    capital: 'Thiruvananthapuram',
    apmcNote: 'Kerala operates outside standard APMC; verify VFPCK / state trade norms.',
    districts: [
      { code: 'KL-EKM', name: 'Ernakulam', latitude: 9.9816, longitude: 76.2999, coordSource: 'hq_verified' },
      { code: 'KL-TVM', name: 'Thiruvananthapuram', latitude: 8.5241, longitude: 76.9366, coordSource: 'hq_verified' },
      { code: 'KL-IDK', name: 'Idukki', latitude: 9.9189, longitude: 77.1025, coordSource: 'hq_verified' },
      { code: 'KL-WYD', name: 'Wayanad', latitude: 11.6854, longitude: 76.132, coordSource: 'hq_verified' },
    ],
  },
  {
    code: 'WB',
    name: 'West Bengal',
    type: 'state',
    region: 'East',
    defaultLanguage: 'hi',
    capital: 'Kolkata',
    apmcNote: 'Verify West Bengal State Agricultural Marketing Board norms.',
    districts: [
      { code: 'WB-KOL', name: 'Kolkata', latitude: 22.5726, longitude: 88.3639, coordSource: 'hq_verified' },
      { code: 'WB-HOO', name: 'Hooghly', latitude: 22.8963, longitude: 88.2461, coordSource: 'hq_verified' },
      { code: 'WB-BUR', name: 'Purba Bardhaman', latitude: 23.2324, longitude: 87.8615, coordSource: 'hq_verified' },
      { code: 'WB-DAR', name: 'Darjeeling', latitude: 27.041, longitude: 88.2663, coordSource: 'hq_verified' },
    ],
  },
  {
    code: 'BR',
    name: 'Bihar',
    type: 'state',
    region: 'East',
    defaultLanguage: 'hi',
    capital: 'Patna',
    apmcNote: 'Verify Bihar direct farm trade & PACS aggregation guidelines.',
    districts: [
      { code: 'BR-PAT', name: 'Patna', latitude: 25.5941, longitude: 85.1376, coordSource: 'hq_verified' },
      { code: 'BR-MUZ', name: 'Muzaffarpur', latitude: 26.1209, longitude: 85.3647, coordSource: 'hq_verified' },
      { code: 'BR-BHG', name: 'Bhagalpur', latitude: 25.2425, longitude: 86.9842, coordSource: 'hq_verified' },
      { code: 'BR-PUR', name: 'Purnia', latitude: 25.7771, longitude: 87.4753, coordSource: 'hq_verified' },
    ],
  },
  {
    code: 'OD',
    name: 'Odisha',
    type: 'state',
    region: 'East',
    defaultLanguage: 'en',
    capital: 'Bhubaneswar',
    apmcNote: 'Verify Odisha OSAM Board / RMC trade requirements.',
    districts: [
      { code: 'OD-BHU', name: 'Khordha (Bhubaneswar)', latitude: 20.2961, longitude: 85.8245, coordSource: 'hq_verified' },
      { code: 'OD-CUT', name: 'Cuttack', latitude: 20.4625, longitude: 85.883, coordSource: 'hq_verified' },
      { code: 'OD-SBP', name: 'Sambalpur', latitude: 21.4669, longitude: 83.9812, coordSource: 'hq_verified' },
    ],
  },
  {
    code: 'CT',
    name: 'Chhattisgarh',
    type: 'state',
    region: 'Central',
    defaultLanguage: 'hi',
    capital: 'Raipur',
    apmcNote: 'Verify Chhattisgarh State Agricultural Marketing Board norms.',
    districts: [
      { code: 'CT-RPR', name: 'Raipur', latitude: 21.2514, longitude: 81.6296, coordSource: 'hq_verified' },
      { code: 'CT-BSP', name: 'Bilaspur', latitude: 22.0797, longitude: 82.1409, coordSource: 'hq_verified' },
      { code: 'CT-DRG', name: 'Durg', latitude: 21.1904, longitude: 81.2849, coordSource: 'hq_verified' },
    ],
  },
  {
    code: 'JH',
    name: 'Jharkhand',
    type: 'state',
    region: 'East',
    defaultLanguage: 'hi',
    capital: 'Ranchi',
    apmcNote: 'Verify Jharkhand State Agricultural Marketing Board rules.',
    districts: [
      { code: 'JH-RAN', name: 'Ranchi', latitude: 23.3441, longitude: 85.3096, coordSource: 'hq_verified' },
      { code: 'JH-JSR', name: 'East Singhbhum', latitude: 22.8046, longitude: 86.2029, coordSource: 'hq_verified' },
    ],
  },
  {
    code: 'UK',
    name: 'Uttarakhand',
    type: 'state',
    region: 'North',
    defaultLanguage: 'hi',
    capital: 'Dehradun',
    apmcNote: 'Verify Uttarakhand Mandi Parishad guidelines.',
    districts: [
      { code: 'UK-DDN', name: 'Dehradun', latitude: 30.3165, longitude: 78.0322, coordSource: 'hq_verified' },
      { code: 'UK-USN', name: 'Udham Singh Nagar', latitude: 28.9845, longitude: 79.404, coordSource: 'hq_verified' },
      { code: 'UK-NTL', name: 'Nainital', latitude: 29.3803, longitude: 79.4636, coordSource: 'hq_verified' },
    ],
  },
  {
    code: 'HP',
    name: 'Himachal Pradesh',
    type: 'state',
    region: 'North',
    defaultLanguage: 'hi',
    capital: 'Shimla',
    apmcNote: 'Verify HP State Agricultural Marketing Board rules for horticulture.',
    districts: [
      { code: 'HP-SML', name: 'Shimla', latitude: 31.1048, longitude: 77.1734, coordSource: 'hq_verified' },
      { code: 'HP-KUL', name: 'Kullu', latitude: 31.9579, longitude: 77.1095, coordSource: 'hq_verified' },
      { code: 'HP-SOL', name: 'Solan', latitude: 30.9045, longitude: 77.0967, coordSource: 'hq_verified' },
    ],
  },
  {
    code: 'GA',
    name: 'Goa',
    type: 'state',
    region: 'West',
    defaultLanguage: 'en',
    capital: 'Panaji',
    apmcNote: 'Verify Goa Agricultural Produce Marketing Board norms.',
    districts: [
      { code: 'GA-NGO', name: 'North Goa', latitude: 15.55, longitude: 73.85, coordSource: 'hq_verified' },
      { code: 'GA-SGO', name: 'South Goa', latitude: 15.27, longitude: 73.96, coordSource: 'hq_verified' },
    ],
  },
  {
    code: 'AS',
    name: 'Assam',
    type: 'state',
    region: 'North-East',
    defaultLanguage: 'en',
    capital: 'Dispur',
    apmcNote: 'Verify ASAMB trade requirements.',
    districts: [
      { code: 'AS-KAM', name: 'Kamrup Metropolitan', latitude: 26.1445, longitude: 91.7362, coordSource: 'hq_verified', aliases: ['Guwahati'] },
      { code: 'AS-DIB', name: 'Dibrugarh', latitude: 27.4728, longitude: 94.912, coordSource: 'hq_verified' },
    ],
  },
  {
    code: 'AR',
    name: 'Arunachal Pradesh',
    type: 'state',
    region: 'North-East',
    defaultLanguage: 'en',
    capital: 'Itanagar',
    apmcNote: 'Verify state agricultural marketing regulations prior to live commercial trade.',
    districts: [{ code: 'AR-PAP', name: 'Papum Pare', latitude: 27.0844, longitude: 93.6053, coordSource: 'hq_verified' }],
  },
  {
    code: 'MN',
    name: 'Manipur',
    type: 'state',
    region: 'North-East',
    defaultLanguage: 'en',
    capital: 'Imphal',
    apmcNote: 'Verify state agricultural trade compliance before activation.',
    districts: [{ code: 'MN-IMP', name: 'Imphal West', latitude: 24.817, longitude: 93.9368, coordSource: 'hq_verified' }],
  },
  {
    code: 'ML',
    name: 'Meghalaya',
    type: 'state',
    region: 'North-East',
    defaultLanguage: 'en',
    capital: 'Shillong',
    apmcNote: 'Verify Meghalaya State Agricultural Marketing Board norms.',
    districts: [{ code: 'ML-EKH', name: 'East Khasi Hills', latitude: 25.5788, longitude: 91.8933, coordSource: 'hq_verified' }],
  },
  {
    code: 'MZ',
    name: 'Mizoram',
    type: 'state',
    region: 'North-East',
    defaultLanguage: 'en',
    capital: 'Aizawl',
    apmcNote: 'Verify Mizoram state trade regulations before activation.',
    districts: [{ code: 'MZ-AIZ', name: 'Aizawl', latitude: 23.7271, longitude: 92.7176, coordSource: 'hq_verified' }],
  },
  {
    code: 'NL',
    name: 'Nagaland',
    type: 'state',
    region: 'North-East',
    defaultLanguage: 'en',
    capital: 'Kohima',
    apmcNote: 'Verify Nagaland state trade compliance prior to commercial trading.',
    districts: [{ code: 'NL-DIM', name: 'Dimapur', latitude: 25.9091, longitude: 93.7266, coordSource: 'hq_verified' }],
  },
  {
    code: 'SK',
    name: 'Sikkim',
    type: 'state',
    region: 'North-East',
    defaultLanguage: 'en',
    capital: 'Gangtok',
    apmcNote: 'Verify Sikkim organic & state marketing compliance rules.',
    districts: [{ code: 'SK-GAN', name: 'Gangtok', latitude: 27.3389, longitude: 88.6065, coordSource: 'hq_verified' }],
  },
  {
    code: 'TR',
    name: 'Tripura',
    type: 'state',
    region: 'North-East',
    defaultLanguage: 'en',
    capital: 'Agartala',
    apmcNote: 'Verify Tripura state agricultural market regulations.',
    districts: [{ code: 'TR-WTR', name: 'West Tripura', latitude: 23.8315, longitude: 91.2868, coordSource: 'hq_verified' }],
  },
  // 8 Union Territories
  {
    code: 'DL',
    name: 'Delhi',
    type: 'ut',
    region: 'North',
    defaultLanguage: 'hi',
    capital: 'New Delhi',
    apmcNote: 'Verify DAMB / Azadpur Mandi rules for wholesale produce.',
    districts: [{ code: 'DL-NWD', name: 'New Delhi', latitude: 28.6139, longitude: 77.209, coordSource: 'hq_verified', majorMandis: ['Azadpur', 'Ghazipur'] }],
  },
  {
    code: 'CH',
    name: 'Chandigarh',
    type: 'ut',
    region: 'North',
    defaultLanguage: 'hi',
    capital: 'Chandigarh',
    apmcNote: 'Verify UT Market Committee license rules.',
    districts: [{ code: 'CH-CHD', name: 'Chandigarh', latitude: 30.7333, longitude: 76.7794, coordSource: 'hq_verified' }],
  },
  {
    code: 'JK',
    name: 'Jammu and Kashmir',
    type: 'ut',
    region: 'North',
    defaultLanguage: 'hi',
    capital: 'Srinagar / Jammu',
    apmcNote: 'Verify JK Horticulture/APMC regulations for apple & saffron lots.',
    districts: [
      { code: 'JK-SXR', name: 'Srinagar', latitude: 34.0837, longitude: 74.7973, coordSource: 'hq_verified' },
      { code: 'JK-JAM', name: 'Jammu', latitude: 32.7266, longitude: 74.857, coordSource: 'hq_verified' },
      { code: 'JK-SHO', name: 'Shopian', latitude: 33.7176, longitude: 74.8323, coordSource: 'hq_verified' },
    ],
  },
  {
    code: 'LA',
    name: 'Ladakh',
    type: 'ut',
    region: 'North',
    defaultLanguage: 'en',
    capital: 'Leh',
    apmcNote: 'Verify UT Ladakh transport & seasonal trade compliance.',
    districts: [{ code: 'LA-LEH', name: 'Leh', latitude: 34.1526, longitude: 77.5771, coordSource: 'hq_verified' }],
  },
  {
    code: 'PY',
    name: 'Puducherry',
    type: 'ut',
    region: 'South',
    defaultLanguage: 'en',
    capital: 'Puducherry',
    apmcNote: 'Verify Puducherry Regulated Market Committee rules.',
    districts: [{ code: 'PY-PUD', name: 'Puducherry', latitude: 11.9416, longitude: 79.8083, coordSource: 'hq_verified' }],
  },
  {
    code: 'DN',
    name: 'Dadra and Nagar Haveli and Daman and Diu',
    type: 'ut',
    region: 'West',
    defaultLanguage: 'hi',
    capital: 'Daman',
    apmcNote: 'Verify UT trade compliance before commercial activation.',
    districts: [{ code: 'DN-SIL', name: 'Dadra and Nagar Haveli', latitude: 20.2737, longitude: 73.0135, coordSource: 'hq_verified' }],
  },
  {
    code: 'AN',
    name: 'Andaman and Nicobar Islands',
    type: 'ut',
    region: 'Islands',
    defaultLanguage: 'en',
    capital: 'Sri Vijaya Puram',
    apmcNote: 'Verify island freight and UT trade documentation.',
    districts: [{ code: 'AN-SAR', name: 'South Andaman', latitude: 11.6234, longitude: 92.7265, coordSource: 'hq_verified' }],
  },
  {
    code: 'LD',
    name: 'Lakshadweep',
    type: 'ut',
    region: 'Islands',
    defaultLanguage: 'en',
    capital: 'Kavaratti',
    apmcNote: 'Verify maritime cargo and UT compliance norms.',
    districts: [{ code: 'LD-KAV', name: 'Kavaratti', latitude: 10.5593, longitude: 72.6358, coordSource: 'hq_verified' }],
  },
];

export const ALL_STATE_NAMES: string[] = INDIA_STATES_AND_UTS.map((s) => s.name);

export function getStateMeta(stateName?: string | null): IndiaStateMeta | null {
  if (!stateName) return null;
  const q = stateName.trim().toLowerCase();
  return (
    INDIA_STATES_AND_UTS.find(
      (s) => s.name.toLowerCase() === q || s.code.toLowerCase() === q
    ) ?? null
  );
}

export function getDistrictsForState(stateName?: string | null): GeoDistrict[] {
  const meta = getStateMeta(stateName);
  return meta ? [...meta.districts].sort((a, b) => a.name.localeCompare(b.name)) : [];
}

export interface PanIndiaDistrictMatch {
  state: IndiaStateMeta;
  district: GeoDistrict;
}

export function findDistrictAcrossIndia(
  districtName?: string | null,
  stateHint?: string | null
): PanIndiaDistrictMatch | null {
  if (!districtName) return null;
  const q = districtName.trim().toLowerCase();
  if (!q) return null;

  const statesToSearch = stateHint
    ? [getStateMeta(stateHint), ...INDIA_STATES_AND_UTS].filter(Boolean) as IndiaStateMeta[]
    : INDIA_STATES_AND_UTS;

  // Exact name or alias first
  for (const st of statesToSearch) {
    const exact = st.districts.find(
      (d) =>
        d.name.toLowerCase() === q ||
        (d.aliases && d.aliases.some((a) => a.toLowerCase() === q))
    );
    if (exact) return { state: st, district: exact };
  }

  // Substring fallback
  for (const st of statesToSearch) {
    const partial = st.districts.find(
      (d) => d.name.toLowerCase().includes(q) || q.includes(d.name.toLowerCase())
    );
    if (partial) return { state: st, district: partial };
  }

  return null;
}

export function searchDistrictsPanIndia(query: string, limit = 15): PanIndiaDistrictMatch[] {
  const q = query.trim().toLowerCase();
  const out: PanIndiaDistrictMatch[] = [];
  for (const st of INDIA_STATES_AND_UTS) {
    for (const d of st.districts) {
      if (
        !q ||
        d.name.toLowerCase().includes(q) ||
        st.name.toLowerCase().includes(q) ||
        (d.aliases && d.aliases.some((a) => a.toLowerCase().includes(q)))
      ) {
        out.push({ state: st, district: d });
        if (out.length >= limit) return out;
      }
    }
  }
  return out;
}

export function computeHaversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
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

export function estimateInterDistrictDistanceKm(
  fromDistrict: string,
  fromState: string | undefined,
  toDistrict: string,
  toState: string | undefined,
  tortuosityFactor = 1.24
): { km: number | null; source: 'same_district_estimate' | 'hq_haversine_estimate' | 'unavailable'; isInterstate: boolean } {
  const a = findDistrictAcrossIndia(fromDistrict, fromState);
  const b = findDistrictAcrossIndia(toDistrict, toState);
  if (!a || !b) {
    return { km: null, source: 'unavailable', isInterstate: Boolean(fromState && toState && fromState !== toState) };
  }
  const isInterstate = a.state.code !== b.state.code;
  if (a.district.code === b.district.code) {
    return { km: 15, source: 'same_district_estimate', isInterstate: false };
  }
  const straight = computeHaversineKm(
    a.district.latitude,
    a.district.longitude,
    b.district.latitude,
    b.district.longitude
  );
  return { km: Number((straight * tortuosityFactor).toFixed(1)), source: 'hq_haversine_estimate', isInterstate };
}

export function matchesDiscoveryScope(params: {
  scope: DiscoveryScope;
  userState?: string;
  userDistrict?: string;
  itemState?: string;
  itemDistrict?: string;
  nearbyKm?: number;
}): boolean {
  const { scope, userState, userDistrict, itemState, itemDistrict, nearbyKm = 200 } = params;
  if (scope === 'all_india') return true;
  const uSt = (userState || '').trim().toLowerCase();
  const iSt = (itemState || 'Maharashtra').trim().toLowerCase();
  const uDt = (userDistrict || '').trim().toLowerCase();
  const iDt = (itemDistrict || '').trim().toLowerCase();

  if (scope === 'district') return Boolean(uDt && iDt === uDt);
  if (scope === 'state') return Boolean(uSt && iSt === uSt);
  if (scope === 'interstate') return Boolean(uSt && iSt && iSt !== uSt);
  if (scope === 'nearby') {
    if (!uDt || !iDt) return true;
    const est = estimateInterDistrictDistanceKm(uDt, userState, iDt, itemState);
    if (est.km === null) return iDt === uDt;
    return est.km <= nearbyKm;
  }
  return true;
}
