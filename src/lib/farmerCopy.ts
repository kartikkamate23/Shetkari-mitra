import type { LanguageCode } from './types.ts';
import { getCropImage } from './domain.ts';

export const CROP_LOCAL_NAMES: Array<{ match: string; mr: string; hi: string }> = [
  { match: 'onion', mr: 'कांदा', hi: 'प्याज' },
  { match: 'tomato', mr: 'टोमॅटो', hi: 'टमाटर' },
  { match: 'potato', mr: 'बटाटा', hi: 'आलू' },
  { match: 'wheat', mr: 'गहू', hi: 'गेहूँ' },
  { match: 'soyabean', mr: 'सोयाबीन', hi: 'सोयाबीन' },
  { match: 'soybean', mr: 'सोयाबीन', hi: 'सोयाबीन' },
  { match: 'pomegranate', mr: 'डाळिंब', hi: 'अनार' },
  { match: 'cotton', mr: 'कापूस', hi: 'कपास' },
  { match: 'banana', mr: 'केळी', hi: 'केला' },
  { match: 'green chilli', mr: 'हिरवी मिरची', hi: 'हरी मिर्च' },
  { match: 'chilli', mr: 'मिरची', hi: 'मिर्च' },
  { match: 'brinjal', mr: 'वांगी', hi: 'बैंगन' },
  { match: 'bajra', mr: 'बाजरी', hi: 'बाजरा' },
  { match: 'jowar', mr: 'ज्वारी', hi: 'ज्वार' },
  { match: 'maize', mr: 'मका', hi: 'मक्का' },
  { match: 'tur', mr: 'तूर', hi: 'तूर' },
  { match: 'arhar', mr: 'तूर', hi: 'अरहर' },
  { match: 'bengal gram', mr: 'हरभरा', hi: 'चना' },
  { match: 'black gram', mr: 'उडीद', hi: 'उड़द' },
  { match: 'green gram', mr: 'मूग', hi: 'मूंग' },
  { match: 'garlic', mr: 'लसूण', hi: 'लहसुन' },
  { match: 'ginger', mr: 'आले', hi: 'अदरक' },
  { match: 'grapes', mr: 'द्राक्षे', hi: 'अंगूर' },
  { match: 'orange', mr: 'संत्री', hi: 'संतरा' },
  { match: 'groundnut', mr: 'भुईमूग', hi: 'मूंगफली' },
  { match: 'cabbage', mr: 'कोबी', hi: 'पत्तागोभी' },
  { match: 'cauliflower', mr: 'फ्लॉवर', hi: 'फूलगोभी' },
  { match: 'bhindi', mr: 'भेंडी', hi: 'भिंडी' },
  { match: 'ladies finger', mr: 'भेंडी', hi: 'भिंडी' },
  { match: 'lime', mr: 'लिंबू', hi: 'नींबू' },
  { match: 'lemon', mr: 'लिंबू', hi: 'नींबू' },
  { match: 'guava', mr: 'पेरू', hi: 'अमरूद' },
  { match: 'papaya', mr: 'पपई', hi: 'पपीता' },
  { match: 'bottle gourd', mr: 'दुधी भोपळा', hi: 'लौकी' },
  { match: 'cucumber', mr: 'काकडी', hi: 'खीरा' },
  { match: 'carrot', mr: 'गाजर', hi: 'गाजर' },
  { match: 'capsicum', mr: 'शिमला मिरची', hi: 'शिमला मिर्च' },
  { match: 'beetroot', mr: 'बीट', hi: 'चुकंदर' },
  { match: 'methi', mr: 'मेथी', hi: 'मेथी' },
  { match: 'coriander', mr: 'कोथिंबीर', hi: 'धनिया' },
  { match: 'rice', mr: 'तांदूळ', hi: 'चावल' },
  { match: 'paddy', mr: 'धान', hi: 'धान' },
  { match: 'turmeric', mr: 'हळद', hi: 'हल्दी' },
];

export function localizeCropName(englishName: string, lang: LanguageCode): string {
  if (lang === 'en') return englishName;
  const lower = englishName.toLowerCase();
  const hit = CROP_LOCAL_NAMES.find((item) => lower.includes(item.match));
  if (!hit) return englishName;
  return lang === 'mr' ? hit.mr : hit.hi;
}

export function getQuickCropCards(availableCommodities: string[]) {
  const priority = ['Onion', 'Tomato', 'Pomegranate', 'Wheat', 'Soyabean', 'Potato', 'Banana', 'Green Chilli'];
  const picked: string[] = [];
  for (const target of priority) {
    const found = availableCommodities.find((c) => c.toLowerCase().includes(target.toLowerCase()));
    if (found && !picked.includes(found)) picked.push(found);
  }
  for (const c of availableCommodities) {
    if (picked.length >= 8) break;
    if (!picked.includes(c)) picked.push(c);
  }
  return picked.map((name) => ({
    name,
    image: getCropImage(name),
  }));
}

export function canSpeak(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function stopSpeaking() {
  if (canSpeak()) {
    window.speechSynthesis.cancel();
  }
}

export function speakFarmerText(text: string, lang: LanguageCode) {
  if (!canSpeak() || !text.trim()) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = lang === 'mr' ? 'mr-IN' : lang === 'hi' ? 'hi-IN' : lang === 'kn' ? 'kn-IN' : 'en-IN';
    utter.rate = 0.92;
    const voices = window.speechSynthesis.getVoices();
    const prefix = lang === 'mr' ? 'mr' : lang === 'hi' ? 'hi' : lang === 'kn' ? 'kn' : 'en-in';
    const matched = voices.find((v) => v.lang.toLowerCase().startsWith(prefix));
    if (matched) utter.voice = matched;
    window.speechSynthesis.speak(utter);
  } catch {
    /* ignore speech synthesis errors */
  }
}

export const MARKET_UI_COPY: Record<
  LanguageCode,
  {
    pageTitle: string;
    pageSubtitle: string;
    disclaimerShort: string;
    syncBtn: string;
    syncing: string;
    pickCropHeading: string;
    allCrops: string;
    listenBtn: string;
    stopBtn: string;
    tabs: {
      prices: string;
      smart_sell: string;
      comparison: string;
      analytics: string;
      alerts: string;
      admin: string;
    };
    easyView: string;
    tableView: string;
    lowLabel: string;
    usualLabel: string;
    highLabel: string;
    perQtl: string;
    perKg: string;
    bestPlaceBtn: string;
    compareBtn: string;
    saveCrop: string;
    savedCrop: string;
    searchPlaceholder: string;
    clearFilters: string;
    moreFilters: string;
    hideFilters: string;
    stepGuide: [string, string, string];
    quickQtyLabel: string;
    changeCosts: string;
    hideCosts: string;
    youKeep: string;
    travelFees: string;
    bestNetBadge: string;
    highestModalBadge: string;
    extraVsSecond: string;
    noPricesTitle: string;
    alertQuick200: string;
    alertQuick500: string;
  }
> = {
  en: {
    pageTitle: 'Official Market Intelligence',
    pageSubtitle: 'Today’s real mandi rates, simple selling advice, and where you take home the most money.',
    disclaimerShort: 'Official daily government APMC mandi rates — not live guaranteed buyer offers.',
    syncBtn: 'Update Rates',
    syncing: 'Updating…',
    pickCropHeading: 'Tap your crop to see rates',
    allCrops: 'All Crops',
    listenBtn: 'Listen',
    stopBtn: 'Stop',
    tabs: {
      prices: 'Prices',
      smart_sell: 'Smart Sell',
      comparison: 'Compare',
      analytics: 'Analytics',
      alerts: 'Alerts',
      admin: 'Admin',
    },
    easyView: 'Easy Cards',
    tableView: 'Full Table',
    lowLabel: 'Lowest',
    usualLabel: 'Usual Rate',
    highLabel: 'Highest',
    perQtl: '/ quintal',
    perKg: '/ kg',
    bestPlaceBtn: 'Where to Sell',
    compareBtn: 'Compare',
    saveCrop: 'Save',
    savedCrop: 'Saved',
    searchPlaceholder: 'Search crop or mandi name…',
    clearFilters: 'Clear Filters',
    moreFilters: 'More Filters',
    hideFilters: 'Hide Filters',
    stepGuide: ['1. Pick your crop', '2. Choose district & weight', '3. See best mandi money'],
    quickQtyLabel: 'Quick weight:',
    changeCosts: 'Change travel & mandi costs (optional)',
    hideCosts: 'Hide cost settings',
    youKeep: 'Money You Keep',
    travelFees: 'Travel & Market Costs',
    bestNetBadge: 'Best Money',
    highestModalBadge: 'Highest Rate',
    extraVsSecond: 'more than #2',
    noPricesTitle: 'No mandi reports match your selection',
    alertQuick200: '+ ₹200 higher',
    alertQuick500: '+ ₹500 higher',
  },
  mr: {
    pageTitle: 'अधिकृत बाजारभाव (APMC)',
    pageSubtitle: 'आजचे खरे मंडी भाव, सोपा विक्री सल्ला आणि खर्च वजा जाता कुठे जास्त पैसे मिळतील ते पहा.',
    disclaimerShort: 'सरकारी APMC बाजार समितीचे अधिकृत दैनंदिन भाव — हे खरेदीची हमी नसलेले संदर्भ दर आहेत.',
    syncBtn: 'नवीन भाव आणा',
    syncing: 'आणत आहे…',
    pickCropHeading: 'भाव पाहण्यासाठी तुमच्या पिकावर क्लिक करा',
    allCrops: 'सर्व पिके',
    listenBtn: 'ऐका',
    stopBtn: 'थांबा',
    tabs: {
      prices: 'बाजारभाव',
      smart_sell: 'स्मार्ट विक्री',
      comparison: 'तुलना व नकाशा',
      analytics: 'ऐतिहासिक आलेख',
      alerts: 'स्मार्ट अलर्ट',
      admin: 'प्रशासन',
    },
    easyView: 'सोपी कार्ड्स',
    tableView: 'संपूर्ण तक्ता',
    lowLabel: 'कमी',
    usualLabel: 'साधारण भाव',
    highLabel: 'जास्त',
    perQtl: '/ क्विंटल',
    perKg: '/ किलो',
    bestPlaceBtn: 'कुठे विकू?',
    compareBtn: 'तुलना करा',
    saveCrop: 'जतन करा',
    savedCrop: 'जतन केले',
    searchPlaceholder: 'पीक किंवा बाजार समिती शोधा…',
    clearFilters: 'फिल्टर काढा',
    moreFilters: 'अधिक फिल्टर',
    hideFilters: 'फिल्टर लपवा',
    stepGuide: ['१. तुमचे पीक निवडा', '२. जिल्हा व वजन टाका', '३. सर्वाधिक निव्वळ पैसे पहा'],
    quickQtyLabel: 'झटपट वजन:',
    changeCosts: 'वाहतूक व मंडी खर्च बदला (ऐच्छिक)',
    hideCosts: 'खर्च लपवा',
    youKeep: 'तुमच्या हातात येणारे पैसे',
    travelFees: 'वाहतूक व मंडी खर्च',
    bestNetBadge: 'सर्वोत्तम नफा',
    highestModalBadge: 'सर्वाधिक दर',
    extraVsSecond: 'दुसऱ्यापेक्षा जास्त',
    noPricesTitle: 'या निवडीसाठी बाजारभाव उपलब्ध नाहीत',
    alertQuick200: '+ ₹200 वाढल्यावर',
    alertQuick500: '+ ₹500 वाढल्यावर',
  },
  hi: {
    pageTitle: 'आधिकारिक मंडी भाव (APMC)',
    pageSubtitle: 'आज के असली मंडी भाव, आसान बिक्री सलाह और खर्च घटाकर कहाँ सबसे ज़्यादा पैसा मिलेगा।',
    disclaimerShort: 'सरकारी APMC मंडियों के आधिकारिक दैनिक भाव — यह गारंटीड खरीद ऑफर नहीं है।',
    syncBtn: 'ताज़ा भाव लाएँ',
    syncing: 'ला रहे हैं…',
    pickCropHeading: 'भाव देखने के लिए अपनी फसल चुनें',
    allCrops: 'सभी फसलें',
    listenBtn: 'सुनें',
    stopBtn: 'रोकें',
    tabs: {
      prices: 'मंडी भाव',
      smart_sell: 'स्मार्ट बिक्री',
      comparison: 'तुलना करें',
      analytics: 'भाव ग्राफ़',
      alerts: 'भाव अलर्ट',
      admin: 'प्रशासन',
    },
    easyView: 'आसान कार्ड',
    tableView: 'पूरी तालिका',
    lowLabel: 'न्यूनतम',
    usualLabel: 'साधारण भाव',
    highLabel: 'अधिकतम',
    perQtl: '/ क्विंटल',
    perKg: '/ किलो',
    bestPlaceBtn: 'कहाँ बेचें?',
    compareBtn: 'तुलना करें',
    saveCrop: 'सेव करें',
    savedCrop: 'सेव किया',
    searchPlaceholder: 'फसल या मंडी का नाम खोजें…',
    clearFilters: 'फ़िल्टर हटाएँ',
    moreFilters: 'और फ़िल्टर',
    hideFilters: 'फ़िल्टर छिपाएँ',
    stepGuide: ['1. अपनी फसल चुनें', '2. जिला और वज़न डालें', '3. सबसे ज़्यादा शुद्ध पैसा देखें'],
    quickQtyLabel: 'जल्दी वज़न चुनें:',
    changeCosts: 'किराया और मंडी खर्च बदलें (वैकल्पिक)',
    hideCosts: 'खर्च छिपाएँ',
    youKeep: 'आपके हाथ में आने वाला पैसा',
    travelFees: 'किराया व मंडी खर्च',
    bestNetBadge: 'सर्वोत्तम आय',
    highestModalBadge: 'सबसे ऊँचा भाव',
    extraVsSecond: 'नंबर 2 से ज़्यादा',
    noPricesTitle: 'इस चुनाव के लिए मंडी भाव उपलब्ध नहीं हैं',
    alertQuick200: '+ ₹200 बढ़ने पर',
    alertQuick500: '+ ₹500 बढ़ने पर',
  },
  kn: {
    pageTitle: 'ಅಧಿಕೃತ ಮಾರುಕಟ್ಟೆ ದರಗಳು (APMC)',
    pageSubtitle: 'ಇಂದಿನ ನಿಜವಾದ ಮಂಡಿ ದರಗಳು, ಸಾರಿಗೆ ವೆಚ್ಚ ಕಡಿತದೊಂದಿಗೆ ಎಲ್ಲಿ ಹೆಚ್ಚು ಲಾಭ ಎಂದು ಹೋಲಿಸಿ.',
    disclaimerShort: 'ಸರ್ಕಾರಿ APMC ಮಂಡಿಗಳ ಅಧಿಕೃತ ದೈನಂದಿನ ದರಗಳು — ಖಚಿತ ಖರೀದಿ ಆಫರ್ ಅಲ್ಲ.',
    syncBtn: 'ತಾಜಾ ದರ ತರಿ',
    syncing: 'ತರುತ್ತಿದೆ…',
    pickCropHeading: 'ದರ ನೋಡಲು ನಿಮ್ಮ ಬೆಳೆ ಆಯ್ಕೆ ಮಾಡಿ',
    allCrops: 'ಎಲ್ಲಾ ಬೆಳೆಗಳು',
    listenBtn: 'ಕೇಳಿ',
    stopBtn: 'ನಿಲ್ಲಿಸಿ',
    tabs: {
      prices: 'ದರಗಳು',
      smart_sell: 'ಸ್ಮಾರ್ಟ್ ಮಾರಾಟ',
      comparison: 'ಹೋಲಿಕೆ',
      analytics: 'ಗ್ರಾಫ್',
      alerts: 'ಅಲರ್ಟ್',
      admin: 'ಆಡಳಿತ',
    },
    easyView: 'ಸುಲಭ ಕಾರ್ಡ್',
    tableView: 'ಪೂರ್ಣ ಪಟ್ಟಿ',
    lowLabel: 'ಕನಿಷ್ಠ',
    usualLabel: 'ಸಾಮಾನ್ಯ ದರ',
    highLabel: 'ಗರಿಷ್ಠ',
    perQtl: '/ ಕ್ವಿಂಟಾಲ್',
    perKg: '/ ಕೆಜಿ',
    bestPlaceBtn: 'ಎಲ್ಲಿ ಮಾರಬೇಕು?',
    compareBtn: 'ಹೋಲಿಕೆ ಮಾಡಿ',
    saveCrop: 'ಉಳಿಸಿ',
    savedCrop: 'ಉಳಿಸಲಾಗಿದೆ',
    searchPlaceholder: 'ಬೆಳೆ ಅಥವಾ ಮಂಡಿ ಹೆಸರು ಹುಡುಕಿ…',
    clearFilters: 'ಫಿಲ್ಟರ್ ತೆಗೆಯಿರಿ',
    moreFilters: 'ಇನ್ನಷ್ಟು ಫಿಲ್ಟರ್',
    hideFilters: 'ಫಿಲ್ಟರ್ ಮರೆಮಾಡಿ',
    stepGuide: ['1. ಬೆಳೆ ಆಯ್ಕೆ ಮಾಡಿ', '2. ಜಿಲ್ಲೆ ಮತ್ತು ತೂಕ ನಮೂದಿಸಿ', '3. ಹೆಚ್ಚು ನಿವ್ವಳ ಆದಾಯ ನೋಡಿ'],
    quickQtyLabel: 'ತ್ವರಿತ ತೂಕ:',
    changeCosts: 'ಸಾರಿಗೆ ಮತ್ತು ಮಂಡಿ ವೆಚ್ಚ ಬದಲಾಯಿಸಿ',
    hideCosts: 'ವೆಚ್ಚ ಮರೆಮಾಡಿ',
    youKeep: 'ನಿಮ್ಮ ಕೈಗೆ ಬರುವ ನಿವ್ವಳ ಹಣ',
    travelFees: 'ಸಾರಿಗೆ ಮತ್ತು ಮಂಡಿ ವೆಚ್ಚ',
    bestNetBadge: 'ಉತ್ತಮ ಆದಾಯ',
    highestModalBadge: 'ಗರಿಷ್ಠ ದರ',
    extraVsSecond: '2ನೇ ಆಯ್ಕೆಗಿಂತ ಹೆಚ್ಚು',
    noPricesTitle: 'ಈ ಆಯ್ಕೆಗೆ ಮಂಡಿ ದರಗಳು ಲಭ್ಯವಿಲ್ಲ',
    alertQuick200: '+ ₹200 ಹೆಚ್ಚಾದಾಗ',
    alertQuick500: '+ ₹500 ಹೆಚ್ಚಾದಾಗ',
  },
};
