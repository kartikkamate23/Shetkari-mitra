import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase.ts';
import { CROP_IMAGES, DEFAULT_AUCTION_WINDOWS } from './domain.ts';
import type { CropListing, InstitutionalRfq, UserProfile } from './types.ts';

/**
 * Explicitly user-triggered test data seeder (never invoked automatically on mount).
 * Seeds realistic agricultural trading lots and default IST auction windows
 * so users can immediately test live auctions, offer comparisons, and RFQ workflows.
 */
export async function seedSampleMarketplaceData(user: UserProfile): Promise<void> {
  const batch = writeBatch(db);
  const now = Date.now();
  const opensAt = new Date(now - 10 * 60 * 1000).toISOString();
  const closesSoon = new Date(now + 45 * 60 * 1000).toISOString();
  const closesLater = new Date(now + 3 * 60 * 60 * 1000).toISOString();

  // Default configurable IST auction windows
  for (const win of DEFAULT_AUCTION_WINDOWS) {
    batch.set(doc(db, 'auctionWindows', win.id), {
      ...win,
      updatedAt: serverTimestamp(),
    });
  }

  // Platform config with monetization and external paid providers DISABLED by default
  batch.set(doc(db, 'platformConfig', 'default'), {
    id: 'default',
    monetizationEnabled: false,
    commissionPercent: 0,
    realPaymentsEnabled: false,
    enamAdapterEnabled: false,
    msambAdapterEnabled: false,
    whatsappAdapterEnabled: false,
    smsAdapterEnabled: false,
    updatedAt: serverTimestamp(),
  });

  const sampleListings: Omit<CropListing, 'createdAt' | 'updatedAt'>[] = [
    {
      id: 'lot-nashik-onion-01',
      sellerId: user.uid,
      sellerName: user.displayName || 'Demo Seller',
      sellerDistrict: 'Nashik',
      sellerVillage: 'Lasalgaon Area',
      sellerVerificationStatus: user.verificationStatus,
      listingType: 'farm_lot',
      commodity: 'Onion',
      category: 'vegetables',
      variety: 'Nashik Red (Rabi)',
      grade: 'A',
      quantityValue: 100,
      quantityUnit: 'quintal',
      quantityKg: 10000,
      quantityQuintals: 100,
      expectedTotalInr: 185000,
      expectedPerQuintalInr: 1850,
      minimumAcceptableInr: 170000,
      harvestDate: new Date(now - 4 * 86400000).toISOString().slice(0, 10),
      availabilityDate: new Date(now).toISOString().slice(0, 10),
      deliveryMode: 'farm_pickup',
      qualityNotes: 'Dry papery skins, uniform 50–65mm bulbs, moisture below 12%, sorted into 50kg mesh jute bags.',
      packagingDetails: '200 ventilated jute sacks (50kg each)',
      paymentPreference: 'immediate',
      imageUrl: CROP_IMAGES.onion,
      auctionWindowId: 'win-vegetables',
      auctionStatus: 'OPEN',
      auctionType: 'forward',
      opensAtIso: opensAt,
      closesAtIso: closesSoon,
      antiSnipingExtensions: 0,
      minBidIncrementInr: 500,
      highestBidAmountInr: 0,
      bidCount: 0,
      interestedCount: 0,
      mandiModalPerQuintalInr: 1820,
      mandiMarketName: 'Lasalgaon APMC (Reference)',
      mandiObservationDate: new Date(now - 86400000).toISOString().slice(0, 10),
    },
    {
      id: 'lot-solapur-pomegranate-02',
      sellerId: user.uid,
      sellerName: user.displayName || 'Demo Seller',
      sellerDistrict: 'Solapur',
      sellerVillage: 'Sangola Area',
      sellerVerificationStatus: user.verificationStatus,
      listingType: 'farm_lot',
      commodity: 'Pomegranate',
      category: 'fruits',
      variety: 'Bhagwa Export',
      grade: 'A+',
      quantityValue: 3.5,
      quantityUnit: 'tonne',
      quantityKg: 3500,
      quantityQuintals: 35,
      expectedTotalInr: 315000,
      expectedPerQuintalInr: 9000,
      minimumAcceptableInr: 285000,
      harvestDate: new Date(now - 2 * 86400000).toISOString().slice(0, 10),
      availabilityDate: new Date(now).toISOString().slice(0, 10),
      deliveryMode: 'negotiable',
      qualityNotes: 'Deep crimson skin, average fruit weight 280–350g, zero bacterial blight spots, export crate packed.',
      packagingDetails: '350 ventilated orchard crates (10kg each)',
      paymentPreference: 'within_48h',
      imageUrl: CROP_IMAGES.pomegranate,
      auctionWindowId: 'win-fruits',
      auctionStatus: 'OPEN',
      auctionType: 'forward',
      opensAtIso: opensAt,
      closesAtIso: closesLater,
      antiSnipingExtensions: 0,
      minBidIncrementInr: 1000,
      highestBidAmountInr: 0,
      bidCount: 0,
      interestedCount: 0,
      mandiModalPerQuintalInr: 8650,
      mandiMarketName: 'Solapur APMC (Reference)',
      mandiObservationDate: new Date(now - 86400000).toISOString().slice(0, 10),
    },
    {
      id: 'lot-pune-tomato-03',
      sellerId: user.uid,
      sellerName: user.displayName || 'Demo Seller',
      sellerDistrict: 'Pune',
      sellerVillage: 'Narayangaon Area',
      sellerVerificationStatus: user.verificationStatus,
      listingType: 'farm_lot',
      commodity: 'Tomato',
      category: 'vegetables',
      variety: 'Hybrid Firm Red',
      grade: 'A',
      quantityValue: 60,
      quantityUnit: 'quintal',
      quantityKg: 6000,
      quantityQuintals: 60,
      expectedTotalInr: 96000,
      expectedPerQuintalInr: 1600,
      minimumAcceptableInr: 84000,
      harvestDate: new Date(now).toISOString().slice(0, 10),
      availabilityDate: new Date(now).toISOString().slice(0, 10),
      deliveryMode: 'farm_pickup',
      qualityNotes: 'Firm breaker-to-red stage suitable for 48-hour inter-city transport.',
      packagingDetails: '240 plastic farm crates (25kg each)',
      paymentPreference: 'immediate',
      imageUrl: CROP_IMAGES.tomato,
      auctionWindowId: 'win-vegetables',
      auctionStatus: 'OPEN',
      auctionType: 'forward',
      opensAtIso: opensAt,
      closesAtIso: closesLater,
      antiSnipingExtensions: 0,
      minBidIncrementInr: 500,
      highestBidAmountInr: 0,
      bidCount: 0,
      interestedCount: 0,
      mandiModalPerQuintalInr: 1540,
      mandiMarketName: 'Junnar-Narayangaon APMC (Reference)',
      mandiObservationDate: new Date(now - 86400000).toISOString().slice(0, 10),
    },
    {
      id: 'lot-latur-wheat-04',
      sellerId: user.uid,
      sellerName: user.displayName || 'Demo Seller',
      sellerDistrict: 'Latur',
      sellerVillage: 'Ausa Area',
      sellerVerificationStatus: user.verificationStatus,
      listingType: 'bulk_lot',
      commodity: 'Wheat',
      category: 'grains',
      variety: 'Sharbati Premium',
      grade: 'A',
      quantityValue: 12,
      quantityUnit: 'tonne',
      quantityKg: 12000,
      quantityQuintals: 120,
      expectedTotalInr: 348000,
      expectedPerQuintalInr: 2900,
      minimumAcceptableInr: 324000,
      harvestDate: new Date(now - 14 * 86400000).toISOString().slice(0, 10),
      availabilityDate: new Date(now + 86400000).toISOString().slice(0, 10),
      deliveryMode: 'seller_delivery',
      qualityNotes: 'Machine-cleaned, 10.5% moisture, lustrous bold amber grain ready for flour mills.',
      packagingDetails: '240 stitched PP bags (50kg each)',
      paymentPreference: 'within_48h',
      imageUrl: CROP_IMAGES.wheat,
      auctionWindowId: 'win-institutional',
      auctionStatus: 'SCHEDULED',
      auctionType: 'forward',
      opensAtIso: new Date(now + 4 * 3600000).toISOString(),
      closesAtIso: new Date(now + 5 * 3600000).toISOString(),
      antiSnipingExtensions: 0,
      minBidIncrementInr: 2000,
      highestBidAmountInr: 0,
      bidCount: 0,
      interestedCount: 0,
      mandiModalPerQuintalInr: 2810,
      mandiMarketName: 'Latur APMC (Reference)',
      mandiObservationDate: new Date(now - 86400000).toISOString().slice(0, 10),
    },
  ];

  for (const lot of sampleListings) {
    batch.set(doc(db, 'listings', lot.id), {
      ...lot,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  const sampleRfq: Omit<InstitutionalRfq, 'createdAt' | 'updatedAt'> = {
    id: 'rfq-foodproc-onion-01',
    buyerId: user.uid,
    buyerName: user.businessName || user.displayName || 'Institutional Buyer',
    buyerVerificationStatus: user.verificationStatus,
    commodity: 'Onion',
    variety: 'Nashik Red / Garwa',
    grade: 'A',
    requiredQuintals: 250,
    deliveryLocation: 'Chakan Industrial Area, Pune',
    deadlineIso: new Date(now + 5 * 86400000).toISOString(),
    maxBudgetPerQuintalInr: 2000,
    packagingSpec: '50kg breathable jute mesh sacks',
    qualityEvidenceReq: 'Batch moisture reading under 12.5% + crate sample photo at dispatch',
    deliverySchedule: 'Single or 2-truck staggered delivery within 4 days of award',
    paymentTerms: 'within_48h',
    status: 'OPEN',
    quoteCount: 0,
  };

  batch.set(doc(db, 'rfqs', sampleRfq.id), {
    ...sampleRfq,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'sample_seed');
  }
}
