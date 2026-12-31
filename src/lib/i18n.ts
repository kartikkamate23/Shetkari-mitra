import type { LanguageCode } from './types.ts';

export interface Translations {
  brand: string;
  tagline: string;
  nav: {
    overview: string;
    auctions: string;
    bulk: string;
    rfq: string;
    deals: string;
    inventory: string;
    market: string;
    admin: string;
    profile: string;
  };
  actions: {
    signIn: string;
    signOut: string;
    createListing: string;
    placeBid: string;
    acceptOffer: string;
    compareOffers: string;
    openCropTalk: string;
    seedTestLots: string;
    verifyPickup: string;
    publishBulk: string;
    createRfq: string;
    submitQuote: string;
    save: string;
    cancel: string;
  };
  hero: {
    title: string;
    subtitle: string;
  };
  cropTalk: {
    title: string;
    placeholder: string;
    samplePrompt: string;
    confirmAction: string;
  };
  labels: {
    recommended: string;
    liveNow: string;
    scheduled: string;
    highestBid: string;
    askingPrice: string;
    mandiBenchmark: string;
    netProceeds: string;
    pickupCode: string;
    paymentNote: string;
    noListings: string;
  };
}

export const I18N: Record<LanguageCode, Translations> = {
  en: {
    brand: 'Shetkari Mitra',
    tagline: 'Pan-India agricultural auctions, net-proceeds offer comparison, and institutional procurement.',
    nav: {
      overview: 'Overview',
      auctions: 'Live Auctions',
      bulk: 'Bulk Market',
      rfq: 'Institutional RFQ',
      deals: 'Deals & Pickup',
      inventory: 'Inventory',
      market: 'Market',
      admin: 'Admin',
      profile: 'Account',
    },
    actions: {
      signIn: 'Sign in',
      signOut: 'Sign out',
      createListing: 'List Crop Lot',
      placeBid: 'Place Bid',
      acceptOffer: 'Accept Offer',
      compareOffers: 'Compare Net Proceeds',
      openCropTalk: 'Crop Talk',
      seedTestLots: 'Load Sample Lots',
      verifyPickup: 'Verify Pickup',
      publishBulk: 'Publish Bulk Lot',
      createRfq: 'Post RFQ',
      submitQuote: 'Submit Quote',
      save: 'Save',
      cancel: 'Cancel',
    },
    hero: {
      title: 'Sell every harvest for its true net value.',
      subtitle: 'Connect farmers, traders, FPOs, and institutional buyers across all 28 Indian states & 8 UTs inside scheduled IST auction windows with transparent transport deductions and verified pickup passes.',
    },
    cropTalk: {
      title: 'Crop Talk Assistant',
      placeholder: 'Ask in English, Hindi, Marathi, or Kannada…',
      samplePrompt: 'I have 100 quintals of onion to sell for 50,000 rupees.',
      confirmAction: 'Confirm & Proceed',
    },
    labels: {
      recommended: 'Recommended Deals',
      liveNow: 'Open for Bidding',
      scheduled: 'Upcoming Schedule',
      highestBid: 'Highest Bid',
      askingPrice: 'Asking Price',
      mandiBenchmark: 'AGMARKNET Modal',
      netProceeds: 'Est. Net Proceeds',
      pickupCode: 'Pickup Pass Code',
      paymentNote: 'Payment confirmation requires verified provider webhooks.',
      noListings: 'No crop lots published yet. Create your first listing or load sample test lots.',
    },
  },
  mr: {
    brand: 'शेतकरी मित्र',
    tagline: 'अखिल भारतीय शेतमाल लिलाव, निव्वळ उत्पन्न तुलना आणि संस्थात्मक खरेदी नेटवर्क.',
    nav: {
      overview: 'आढावा',
      auctions: 'थेट लिलाव',
      bulk: 'मोठ्या लॉट बाजार',
      rfq: 'संस्थात्मक RFQ',
      deals: 'व्यवहार आणि पिकअप',
      inventory: 'साठा नोंदवही',
      market: 'बाजारभाव',
      admin: 'प्रशासन',
      profile: 'खाते',
    },
    actions: {
      signIn: 'साइन इन',
      signOut: 'साइन आउट',
      createListing: 'पीक नोंदवा',
      placeBid: 'बोली लावा',
      acceptOffer: 'ऑफर स्वीकारा',
      compareOffers: 'निव्वळ रक्कम तुलना',
      openCropTalk: 'क्रॉप टॉक',
      seedTestLots: 'नमुना लॉट जोडा',
      verifyPickup: 'पिकअप पडताळा',
      publishBulk: 'बल्क लॉट प्रकाशित करा',
      createRfq: 'RFQ पोस्ट करा',
      submitQuote: 'दरपत्रक पाठवा',
      save: 'जतन करा',
      cancel: 'रद्द करा',
    },
    hero: {
      title: 'तुमच्या प्रत्येक पिकाला खरा निव्वळ दर मिळवा.',
      subtitle: 'संपूर्ण भारतातील २८ राज्ये व ८ केंद्रशासित प्रदेशांमधील शेतकरी, व्यापारी, FPO आणि खरेदीदारांना IST लिलाव विंडो आणि पारदर्शक वाहतूक खर्चासह थेट जोडा.',
    },
    cropTalk: {
      title: 'क्रॉप टॉक सहाय्यक',
      placeholder: 'मराठी, हिंदी, कन्नड किंवा इंग्रजीत विचारा…',
      samplePrompt: 'माझ्याकडे १०० क्विंटल कांदा आहे. मला तो ५० हजार रुपयांना विकायचा आहे.',
      confirmAction: 'पुष्टी करा आणि पुढे जा',
    },
    labels: {
      recommended: 'सुचवलेले व्यवहार',
      liveNow: 'बोलीसाठी खुले',
      scheduled: 'आगामी लिलाव वेळापत्रक',
      highestBid: 'सर्वोच्च बोली',
      askingPrice: 'अपेक्षित किंमत',
      mandiBenchmark: 'AGMARKNET सरासरी',
      netProceeds: 'अंदाजे निव्वळ रक्कम',
      pickupCode: 'पिकअप पास कोड',
      paymentNote: 'पेमेंट पुष्टीकरणासाठी अधिकृत वेबहूक आवश्यक आहे.',
      noListings: 'अद्याप कोणताही लॉट नोंदवलेला नाही. पहिली नोंद करा किंवा नमुना लॉट जोडा.',
    },
  },
  hi: {
    brand: 'शेतकरी मित्र',
    tagline: 'अखिल भारतीय कृषि नीलामी, शुद्ध आय तुलना और संस्थागत खरीद नेटवर्क।',
    nav: {
      overview: 'अवलोकन',
      auctions: 'लाइव नीलामी',
      bulk: 'थोक बाजार',
      rfq: 'संस्थागत RFQ',
      deals: 'सौदे और पिकअप',
      inventory: 'इन्वेंट्री',
      market: 'मंडी भाव',
      admin: 'प्रशासन',
      profile: 'खाता',
    },
    actions: {
      signIn: 'साइन इन',
      signOut: 'साइन आउट',
      createListing: 'फसल सूचीबद्ध करें',
      placeBid: 'बोली लगाएं',
      acceptOffer: 'प्रस्ताव स्वीकार करें',
      compareOffers: 'शुद्ध आय तुलना',
      openCropTalk: 'क्रॉप टॉक',
      seedTestLots: 'नमूना लॉट जोड़ें',
      verifyPickup: 'पिकअप सत्यापित करें',
      publishBulk: 'थोक लॉट प्रकाशित करें',
      createRfq: 'RFQ पोस्ट करें',
      submitQuote: 'कोटेशन भेजें',
      save: 'सहेजें',
      cancel: 'रद्द करें',
    },
    hero: {
      title: 'हर फसल का वास्तविक शुद्ध मूल्य प्राप्त करें।',
      subtitle: 'भारत के सभी 28 राज्यों और 8 केंद्रशासित प्रदेशों में निर्धारित IST नीलामी विंडो, परिवहन कटौती और सुरक्षित पिकअप पास के साथ सीधे खरीदारों से जुड़ें।',
    },
    cropTalk: {
      title: 'क्रॉप टॉक सहायक',
      placeholder: 'हिंदी, मराठी, कन्नड़ या अंग्रेजी में पूछें…',
      samplePrompt: 'मेरे पास 100 क्विंटल प्याज है। मैं इसे 50 हजार रुपये में बेचना चाहता हूं।',
      confirmAction: 'पुष्टि करें और आगे बढ़ें',
    },
    labels: {
      recommended: 'अनुशंसित सौदे',
      liveNow: 'बोली के लिए खुला',
      scheduled: 'आगामी नीलामी समय',
      highestBid: 'उच्चतम बोली',
      askingPrice: 'अपेक्षित कीमत',
      mandiBenchmark: 'AGMARKNET मॉडल दर',
      netProceeds: 'अनुमानित शुद्ध आय',
      pickupCode: 'पिकअप पास कोड',
      paymentNote: 'भुगतान पुष्टि के लिए सत्यापित वेबहुक आवश्यक है।',
      noListings: 'अभी कोई लॉट सूचीबद्ध नहीं है। पहला लॉट जोड़ें या नमूना लॉट लोड करें।',
    },
  },
  kn: {
    brand: 'ಶೇತ್ಕರಿ ಮಿತ್ರ',
    tagline: 'ಅಖಿಲ ಭಾರತ ಕೃಷಿ ಹರಾಜು, ನಿವ್ವಳ ಆದಾಯ ಹೋಲಿಕೆ ಮತ್ತು ಸಾಂಸ್ಥಿಕ ಖರೀದಿ ಜಾಲ.',
    nav: {
      overview: 'ಅವಲೋಕನ',
      auctions: 'ಲೈವ್ ಹರಾಜು',
      bulk: 'ಬೃಹತ್ ಮಾರುಕಟ್ಟೆ',
      rfq: 'ಸಾಂಸ್ಥಿಕ RFQ',
      deals: 'ವ್ಯವಹಾರ ಮತ್ತು ಪಿಕಪ್',
      inventory: 'ದಾಸ್ತಾನು',
      market: 'ಮಾರುಕಟ್ಟೆ ದರ',
      admin: 'ಆಡಳಿತ',
      profile: 'ಖಾತೆ',
    },
    actions: {
      signIn: 'ಸೈನ್ ಇನ್',
      signOut: 'ಸೈನ್ ಔಟ್',
      createListing: 'ಬೆಳೆ ಪಟ್ಟಿ ಮಾಡಿ',
      placeBid: 'ಬಿಡ್ ಮಾಡಿ',
      acceptOffer: 'ಆಫರ್ ಸ್ವೀಕರಿಸಿ',
      compareOffers: 'ನಿವ್ವಳ ಮೊತ್ತ ಹೋಲಿಸಿ',
      openCropTalk: 'ಕ್ರಾಪ್ ಟಾಕ್',
      seedTestLots: 'ಮಾದರಿ ಲಾಟ್ ಸೇರಿಸಿ',
      verifyPickup: 'ಪಿಕಪ್ ಪರಿಶೀಲಿಸಿ',
      publishBulk: 'ಬೃಹತ್ ಲಾಟ್ ಪ್ರಕಟಿಸಿ',
      createRfq: 'RFQ ಪೋಸ್ಟ್ ಮಾಡಿ',
      submitQuote: 'ಕೊಟೇಶನ್ ಕಳುಹಿಸಿ',
      save: 'ಉಳಿಸಿ',
      cancel: 'ರದ್ದುಮಾಡಿ',
    },
    hero: {
      title: 'ಪ್ರತಿ ಬೆಳೆಗೂ ನಿಜವಾದ ನಿವ್ವಳ ಮೌಲ್ಯ ಪಡೆಯಿರಿ.',
      subtitle: 'ಭಾರತದ 28 ರಾಜ್ಯಗಳು ಮತ್ತು 8 ಕೇಂದ್ರಾಡಳಿತ ಪ್ರದೇಶಗಳಲ್ಲಿ IST ಹರಾಜು ವಿಂಡೋ, ಸಾರಿಗೆ ವೆಚ್ಚ ಕಡಿತ ಮತ್ತು ಸುರಕ್ಷಿತ ಪಿಕಪ್ ಪಾಸ್ ಮೂಲಕ ನೇರ ಖರೀದಿದಾರರನ್ನು ಸಂಪರ್ಕಿಸಿ.',
    },
    cropTalk: {
      title: 'ಕ್ರಾಪ್ ಟಾಕ್ ಸಹಾಯಕ',
      placeholder: 'ಕನ್ನಡ, ಮರಾಠಿ, ಹಿಂದಿ ಅಥವಾ ಇಂಗ್ಲಿಷ್‌ನಲ್ಲಿ ಕೇಳಿ…',
      samplePrompt: 'ನನ್ನ ಬಳಿ 100 ಕ್ವಿಂಟಾಲ್ ಈರುಳ್ಳಿ ಇದೆ. 50,000 ರೂಪಾಯಿಗೆ ಮಾರಲು ಬಯಸುತ್ತೇನೆ.',
      confirmAction: 'ದೃಢೀಕರಿಸಿ ಮುಂದುವರಿಯಿರಿ',
    },
    labels: {
      recommended: 'ಶಿಫಾರಸು ಮಾಡಿದ ವ್ಯವಹಾರಗಳು',
      liveNow: 'ಬಿಡ್‌ಗೆ ತೆರೆದಿದೆ',
      scheduled: 'ಮುಂಬರುವ ಹರಾಜು ವೇಳಾಪಟ್ಟಿ',
      highestBid: 'ಗರಿಷ್ಠ ಬಿಡ್',
      askingPrice: 'ನಿರೀಕ್ಷಿತ ಬೆಲೆ',
      mandiBenchmark: 'AGMARKNET ಮಾದರಿ ದರ',
      netProceeds: 'ಅಂದಾಜು ನಿವ್ವಳ ಆದಾಯ',
      pickupCode: 'ಪಿಕಪ್ ಪಾಸ್ ಕೋಡ್',
      paymentNote: 'ಪಾವತಿ ದೃಢೀಕರಣಕ್ಕೆ ಅಧಿಕೃತ ವೆಬ್‌ಹುಕ್ ಅಗತ್ಯವಿದೆ.',
      noListings: 'ಇನ್ನೂ ಯಾವುದೇ ಲಾಟ್ ಪ್ರಕಟಿಸಿಲ್ಲ. ನಿಮ್ಮ ಮೊದಲ ಬೆಳೆ ಪಟ್ಟಿ ಮಾಡಿ.',
    },
  },
};
