// Official Taluka / Tehsil lookup master for district-level dropdowns in Smart Sell & Market Filters.
// Covers all 31 Karnataka districts completely and major agricultural districts across Maharashtra.
// Merged dynamically with live AGMARKNET APMC market names at runtime.

const KARNATAKA_TALUKAS: Record<string, string[]> = {
  Bagalkote: ['Badami', 'Bagalkote', 'Bilagi', 'Guledgudda', 'Hungund', 'Ilkal', 'Jamkhandi', 'Mudhol', 'Rabkavi Banhatti'],
  Ballari: ['Ballari', 'Kampli', 'Kurugodu', 'Sandur', 'Siruguppa'],
  Belagavi: [
    'Athani',
    'Bailhongal',
    'Belagavi',
    'Chikkodi',
    'Gokak',
    'Hukkeri',
    'Kagwad',
    'Khanapur',
    'Kittur',
    'Mudalagi',
    'Nippani',
    'Raibag',
    'Ramdurg',
    'Saundatti',
    'Yaragatti',
  ],
  'Bengaluru Rural': ['Devanahalli', 'Doddaballapura', 'Hosakote', 'Nelamangala'],
  'Bengaluru Urban': ['Anekal', 'Bengaluru East', 'Bengaluru North', 'Bengaluru South', 'Yelahanka'],
  Bidar: ['Aurad', 'Basavakalyan', 'Bhalki', 'Bidar', 'Chitguppa', 'Hulsoor', 'Humnabad', 'Kamalnagar'],
  Chamarajanagar: ['Chamarajanagar', 'Gundlupet', 'Hanur', 'Kollegal', 'Yelandur'],
  Chikkaballapura: ['Bagepalli', 'Chelur', 'Chikkaballapura', 'Chintamani', 'Gauribidanur', 'Gudibanda', 'Manchenahalli', 'Sidlaghatta'],
  Chikkamagaluru: ['Ajjampura', 'Chikkamagaluru', 'Kadur', 'Kalasa', 'Koppa', 'Mudigere', 'Narasimharajapura', 'Sringeri', 'Tarikere'],
  Chitradurga: ['Challakere', 'Chitradurga', 'Hiriyur', 'Holalkere', 'Hosadurga', 'Molakalmuru'],
  'Dakshina Kannada': ['Bantwal', 'Belthangady', 'Kadaba', 'Mangaluru', 'Moodabidri', 'Mulki', 'Puttur', 'Sullia', 'Ullal'],
  Davanagere: ['Channagiri', 'Davanagere', 'Harihara', 'Honnali', 'Jagalur', 'Nyamathi'],
  Dharwad: ['Alnavar', 'Annigeri', 'Dharwad', 'Hubballi', 'Hubballi Urban', 'Kalghatgi', 'Kundgol', 'Navalgund'],
  Gadag: ['Gadag', 'Gajendragad', 'Laxmeshwar', 'Mundargi', 'Nargund', 'Ron', 'Shirahatti'],
  Hassan: ['Alur', 'Arkalgud', 'Arsikere', 'Belur', 'Channarayapatna', 'Hassan', 'Holenarasipura', 'Sakleshpura'],
  Haveri: ['Byadgi', 'Hanagal', 'Haveri', 'Hirekerur', 'Ranebennuru', 'Rattihalli', 'Savanur', 'Shiggaon'],
  Kalaburagi: ['Afzalpur', 'Aland', 'Chincholi', 'Chittapur', 'Jewargi', 'Kalaburagi', 'Kalagi', 'Kamalapur', 'Sedam', 'Shahabad', 'Yadrami'],
  Kodagu: ['Kushalnagar', 'Madikeri', 'Ponnampet', 'Somwarpet', 'Virajpet'],
  Kolar: ['Bangarapet', 'KGF (Robertsonpet)', 'Kolar', 'Malur', 'Mulbagal', 'Srinivaspur'],
  Koppal: ['Gangavathi', 'Kanakagiri', 'Karatagi', 'Koppal', 'Kukanoor', 'Kushtagi', 'Yelburga'],
  Mandya: ['Krishnarajapet', 'Maddur', 'Malavalli', 'Mandya', 'Nagamangala', 'Pandavapura', 'Srirangapatna'],
  Mysuru: ['Heggadadevankote', 'Hunsur', 'Krishnarajanagara', 'Mysuru', 'Nanjangud', 'Periyapatna', 'Saligrama', 'Saragur', 'T. Narasipura'],
  Raichur: ['Devadurga', 'Lingasugur', 'Manvi', 'Maski', 'Raichur', 'Sindhanur', 'Sirwar'],
  Ramanagara: ['Channapatna', 'Harohalli', 'Kanakapura', 'Magadi', 'Ramanagara'],
  Shivamogga: ['Bhadravathi', 'Hosanagara', 'Sagar', 'Shikaripura', 'Shivamogga', 'Soraba', 'Thirthahalli'],
  Tumakuru: ['Chikkanayakanahalli', 'Gubbi', 'Koratagere', 'Kunigal', 'Madhugiri', 'Pavagada', 'Sira', 'Tiptur', 'Tumakuru', 'Turuvekere'],
  Udupi: ['Brahmavar', 'Byndoor', 'Hebri', 'Kapu', 'Karkala', 'Kundapura', 'Udupi'],
  'Uttara Kannada': ['Ankola', 'Bhatkal', 'Dandeli', 'Haliyal', 'Honnavar', 'Joida', 'Karwar', 'Kumta', 'Mundgod', 'Siddapur', 'Sirsi', 'Yellapur'],
  Vijayanagara: ['Hagaribommanahalli', 'Harapanahalli', 'Hoovina Hadagali', 'Hosapete', 'Kotturu', 'Kudligi'],
  Vijayapura: ['Almel', 'Babaleshwar', 'Basavana Bagewadi', 'Chadchan', 'Devara Hippargi', 'Indi', 'Kolhar', 'Muddebihal', 'Nidagundi', 'Sindagi', 'Tikota', 'Vijayapura'],
  Yadgir: ['Gurumitkal', 'Hunasagi', 'Shahapur', 'Shorapur', 'Wadgera', 'Yadgir'],
};

const MAHARASHTRA_TALUKAS: Record<string, string[]> = {
  Ahilyanagar: ['Akole', 'Jamkhed', 'Karjat', 'Kopargaon', 'Nagar', 'Nevasa', 'Parner', 'Pathardi', 'Rahata', 'Rahuri', 'Sangamner', 'Shevgaon', 'Shrigonda', 'Shrirampur'],
  Akola: ['Akola', 'Akot', 'Balapur', 'Barshitakli', 'Murtijapur', 'Patur', 'Telhara'],
  Amravati: ['Achalpur', 'Amravati', 'Anjangaon Surji', 'Chandur Bazar', 'Chandur Railway', 'Daryapur', 'Dhamangaon', 'Morshi', 'Nandgaon Khandeshwar', 'Warud'],
  'Chhatrapati Sambhajinagar': ['Chhatrapati Sambhajinagar', 'Gangapur', 'Kannad', 'Khuldabad', 'Paithan', 'Phulambri', 'Sillod', 'Soegaon', 'Vaijapur'],
  Dhule: ['Dhule', 'Sakri', 'Shirpur', 'Sindkheda'],
  Jalgaon: ['Amalner', 'Bhusawal', 'Bodwad', 'Chalisgaon', 'Chopda', 'Dharangaon', 'Erandol', 'Jalgaon', 'Jamner', 'Muktainagar', 'Pachora', 'Parola', 'Raver', 'Yawal'],
  Kolhapur: ['Ajara', 'Bhudargad', 'Chandgad', 'Gadhinglaj', 'Gaganbavada', 'Hatkanangle', 'Kagal', 'Karveer', 'Panhala', 'Radhanagari', 'Shahuwadi', 'Shirol'],
  Latur: ['Ahmadpur', 'Ausa', 'Chakur', 'Deoni', 'Jalkot', 'Latur', 'Nilanga', 'Renapur', 'Shirur Anantpal', 'Udgir'],
  Nagpur: ['Bhiwapur', 'Hingna', 'Kalameshwar', 'Kamptee', 'Katol', 'Kuhi', 'Mauda', 'Nagpur', 'Narkhed', 'Parseoni', 'Ramtek', 'Savner', 'Umred'],
  Nashik: ['Baglan', 'Chandwad', 'Deola', 'Dindori', 'Igatpuri', 'Kalwan', 'Malegaon', 'Nandgaon', 'Nashik', 'Niphad (Lasalgaon / Pimpalgaon)', 'Peint', 'Sinnar', 'Surgana', 'Trimbakeshwar', 'Yeola'],
  Pune: ['Ambegaon', 'Baramati', 'Bhor', 'Daund', 'Haveli', 'Indapur', 'Junnar', 'Khed', 'Maval', 'Mulshi', 'Pune City', 'Purandar', 'Shirur', 'Velhe'],
  Sangli: ['Atpadi', 'Jat', 'Kadegaon', 'Kavathe Mahankal', 'Khanapur', 'Miraj', 'Palus', 'Shirala', 'Tasgaon', 'Walwa'],
  Satara: ['Jaoli', 'Karad', 'Khandala', 'Khatav', 'Koregaon', 'Mahabaleshwar', 'Man', 'Patan', 'Phaltan', 'Satara', 'Wai'],
  Solapur: ['Akkalkot', 'Barshi', 'Karmala', 'Madha', 'Malshiras', 'Mangalwedha', 'Mohol', 'Pandharpur', 'Sangola', 'Solapur North', 'Solapur South'],
};

const DISTRICT_ALIAS_MAP: Record<string, string> = {
  belgaum: 'Belagavi',
  bangalore: 'Bengaluru Urban',
  bengaluru: 'Bengaluru Urban',
  'bangalore urban': 'Bengaluru Urban',
  'bangalore rural': 'Bengaluru Rural',
  'bengaluru south': 'Ramanagara',
  'bangalore south': 'Ramanagara',
  chamrajnagar: 'Chamarajanagar',
  chamarajanagara: 'Chamarajanagar',
  chikmagalur: 'Chikkamagaluru',
  chickmagalur: 'Chikkamagaluru',
  chikballapur: 'Chikkaballapura',
  chikkaballapur: 'Chikkaballapura',
  davangere: 'Davanagere',
  gulbarga: 'Kalaburagi',
  bijapur: 'Vijayapura',
  bellary: 'Ballari',
  bagalkot: 'Bagalkote',
  mysore: 'Mysuru',
  shimoga: 'Shivamogga',
  tumkur: 'Tumakuru',
  hubballi: 'Dharwad',
  hubli: 'Dharwad',
  karwar: 'Uttara Kannada',
  'north kanara': 'Uttara Kannada',
  'south kanara': 'Dakshina Kannada',
  mangalore: 'Dakshina Kannada',
  hospet: 'Vijayanagara',
  hosapete: 'Vijayanagara',
  koppala: 'Koppal',
  yadgiri: 'Yadgir',
  madikeri: 'Kodagu',
  ahmednagar: 'Ahilyanagar',
  aurangabad: 'Chhatrapati Sambhajinagar',
  'chattrapati sambhajinagar': 'Chhatrapati Sambhajinagar',
  amarawati: 'Amravati',
};

const STATE_TALUKAS_MAP: Record<string, Record<string, string[]>> = {
  Karnataka: KARNATAKA_TALUKAS,
  Maharashtra: MAHARASHTRA_TALUKAS,
};

function resolveCanonicalDistrictKey(table: Record<string, string[]>, district?: string | null): string | null {
  if (!district) return null;
  const trimmed = district.trim();
  if (!trimmed || trimmed.toLowerCase() === 'all') return null;
  if (table[trimmed]) return trimmed;
  const lower = trimmed.toLowerCase();
  const alias = DISTRICT_ALIAS_MAP[lower];
  if (alias && table[alias]) return alias;
  const exact = Object.keys(table).find((k) => k.toLowerCase() === lower);
  if (exact) return exact;
  return Object.keys(table).find((k) => k.toLowerCase().includes(lower) || lower.includes(k.toLowerCase())) ?? null;
}

export function getTalukasForDistrict(state?: string | null, district?: string | null): string[] {
  if (!state) return [];
  const stateTable = STATE_TALUKAS_MAP[state.trim()];
  if (!stateTable) return [];
  const key = resolveCanonicalDistrictKey(stateTable, district);
  if (!key) return [];
  return stateTable[key] ?? [];
}

export function getAllTalukasForState(state?: string | null): string[] {
  if (!state) return [];
  const stateTable = STATE_TALUKAS_MAP[state.trim()];
  if (!stateTable) return [];
  return Array.from(new Set(Object.values(stateTable).flat())).sort((a, b) => a.localeCompare(b));
}
