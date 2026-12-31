import { useState } from 'react';
import { doc, runTransaction, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase.ts';
import { formatInr, getCropImage } from '../lib/domain.ts';
import type { CommodityCategory, CropGrade, InventoryBatch, UserProfile } from '../lib/types.ts';

interface InventoryAndBulkPanelProps {
  batches: InventoryBatch[];
  user: UserProfile;
  onBulkLotPublished: (listingId: string) => void;
}

export function InventoryAndBulkPanel({ batches, user, onBulkLotPublished }: InventoryAndBulkPanelProps) {
  const [commodity, setCommodity] = useState('Onion');
  const [variety, setVariety] = useState('Nashik Red');
  const [category, setCategory] = useState<CommodityCategory>('vegetables');
  const [grade, setGrade] = useState<CropGrade>('A');
  const [warehouse, setWarehouse] = useState('Lasalgaon Cold Shed');
  const [qty, setQty] = useState('100');
  const [purchaseCost, setPurchaseCost] = useState('175000');
  const [storageCost, setStorageCost] = useState('4500');
  const [sourceSummary, setSourceSummary] = useState('Consolidated verified farm purchase');
  const [bulkAskTotal, setBulkAskTotal] = useState('');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const handleAddBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMsg('');
    const qtyNum = Number(qty);
    if (!qtyNum || qtyNum <= 0) return setError('Quantity must be greater than zero.');

    const batchId = `inv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    try {
      await setDoc(doc(db, 'inventoryBatches', batchId), {
        id: batchId,
        ownerId: user.uid,
        ownerName: user.businessName || user.displayName,
        sourceLotSummary: sourceSummary.trim().slice(0, 140),
        commodity: commodity.trim().slice(0, 80),
        category,
        variety: variety.trim().slice(0, 80),
        grade,
        warehouseLocation: warehouse.trim().slice(0, 120),
        purchasedQuintals: qtyNum,
        availableQuintals: qtyNum,
        reservedQuintals: 0,
        soldQuintals: 0,
        wastageQuintals: 0,
        purchasePriceTotalInr: Math.max(0, Number(purchaseCost) || 0),
        handlingAndStorageCostInr: Math.max(0, Number(storageCost) || 0),
        status: 'ACTIVE',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setMsg('Inventory batch recorded in ledger.');
    } catch (err) {
      setError('Could not add inventory batch.');
      handleFirestoreError(err, OperationType.CREATE, `inventoryBatches/${batchId}`);
    }
  };

  const handleRecordWastage = async (batch: InventoryBatch) => {
    if (batch.availableQuintals <= 1) return setError('Insufficient unreserved quantity to deduct wastage.');
    setBusyId(batch.id);
    setError('');
    try {
      await updateDoc(doc(db, 'inventoryBatches', batch.id), {
        availableQuintals: Number((batch.availableQuintals - 1).toFixed(2)),
        wastageQuintals: Number((batch.wastageQuintals + 1).toFixed(2)),
        updatedAt: serverTimestamp(),
      });
      setMsg(`Deducted 1 qtl wastage from ${batch.commodity} batch.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `inventoryBatches/${batch.id}`);
    } finally {
      setBusyId(null);
    }
  };

  const handlePublishBulkLot = async (batch: InventoryBatch) => {
    setError('');
    setMsg('');
    if (batch.availableQuintals <= 0) {
      return setError('No unreserved inventory available. Cannot double-sell reserved stock.');
    }
    const askTotal =
      Number(bulkAskTotal) > 0
        ? Math.round(Number(bulkAskTotal))
        : Math.round((batch.purchasePriceTotalInr + batch.handlingAndStorageCostInr) * 1.12);

    const listingId = `bulk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setBusyId(batch.id);
    try {
      await runTransaction(db, async (tx) => {
        const bRef = doc(db, 'inventoryBatches', batch.id);
        const snap = await tx.get(bRef);
        if (!snap.exists()) throw new Error('Inventory batch missing.');
        const cur = snap.data() as InventoryBatch;
        if (cur.availableQuintals <= 0) {
          throw new Error('Stock already reserved or sold.');
        }

        const reserveQty = cur.availableQuintals;
        tx.update(bRef, {
          availableQuintals: 0,
          reservedQuintals: Number((cur.reservedQuintals + reserveQty).toFixed(2)),
          status: 'RESERVED',
          updatedAt: serverTimestamp(),
        });

        tx.set(doc(db, 'listings', listingId), {
          id: listingId,
          sellerId: user.uid,
          sellerName: user.businessName || user.displayName,
          sellerDistrict: user.district || 'Nashik',
          sellerVillage: cur.warehouseLocation,
          sellerVerificationStatus: user.verificationStatus,
          listingType: 'bulk_lot',
          sourceInventoryBatchId: cur.id,
          commodity: cur.commodity,
          category: cur.category,
          variety: cur.variety,
          grade: cur.grade,
          quantityValue: reserveQty,
          quantityUnit: 'quintal',
          quantityKg: reserveQty * 100,
          quantityQuintals: reserveQty,
          expectedTotalInr: askTotal,
          expectedPerQuintalInr: Math.round(askTotal / reserveQty),
          minimumAcceptableInr: Math.round(askTotal * 0.94),
          harvestDate: new Date().toISOString().slice(0, 10),
          availabilityDate: new Date().toISOString().slice(0, 10),
          deliveryMode: 'negotiable',
          qualityNotes: `Institutional bulk lot from traced inventory (${cur.sourceLotSummary}). No farmer PII exposed.`,
          packagingDetails: 'Standard bulk 50kg bags',
          paymentPreference: 'within_48h',
          imageUrl: getCropImage(cur.commodity),
          auctionWindowId: 'win-institutional',
          auctionStatus: 'OPEN',
          auctionType: 'forward',
          opensAtIso: new Date(Date.now() - 60000).toISOString(),
          closesAtIso: new Date(Date.now() + 2 * 3600000).toISOString(),
          antiSnipingExtensions: 0,
          minBidIncrementInr: 2000,
          highestBidAmountInr: 0,
          bidCount: 0,
          interestedCount: 0,
          mandiModalPerQuintalInr: 0,
          mandiMarketName: 'First-Party Bulk Lot',
          mandiObservationDate: new Date().toISOString().slice(0, 10),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });

      setBulkAskTotal('');
      onBulkLotPublished(listingId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to publish bulk lot.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <form onSubmit={handleAddBatch} className="bg-white border border-cream-200 rounded-xl p-6 space-y-4">
        <div className="border-b border-cream-200 pb-3">
          <h3 className="text-base font-semibold text-forest-950">Add Confirmed Stock to Inventory Ledger</h3>
          <p className="text-xs text-ink-500">
            Track purchased stock, warehouse costs, wastage, and lot traceability without exposing original farmer contact details downstream.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <input type="text" value={commodity} onChange={(e) => setCommodity(e.target.value)} placeholder="Commodity" className="min-h-[40px] px-3 border border-cream-300 rounded-lg text-sm" required />
          <input type="text" value={variety} onChange={(e) => setVariety(e.target.value)} placeholder="Variety" className="min-h-[40px] px-3 border border-cream-300 rounded-lg text-sm" />
          <select value={category} onChange={(e) => setCategory(e.target.value as CommodityCategory)} className="min-h-[40px] px-3 border border-cream-300 rounded-lg text-sm bg-white">
            <option value="vegetables">Vegetables</option>
            <option value="fruits">Fruits</option>
            <option value="grains">Grains</option>
            <option value="institutional">Institutional</option>
          </select>
          <select value={grade} onChange={(e) => setGrade(e.target.value as CropGrade)} className="min-h-[40px] px-3 border border-cream-300 rounded-lg text-sm bg-white">
            <option value="A+">Grade A+</option>
            <option value="A">Grade A</option>
            <option value="B">Grade B</option>
            <option value="FAQ">FAQ</option>
          </select>
          <input type="number" step="0.1" min="0.1" value={qty} onChange={(e) => setQty(e.target.value)} placeholder="Quantity (qtl)" className="min-h-[40px] px-3 border border-cream-300 rounded-lg text-sm font-mono tabular-nums" required />
          <input type="number" min="0" value={purchaseCost} onChange={(e) => setPurchaseCost(e.target.value)} placeholder="Purchase cost (₹)" className="min-h-[40px] px-3 border border-cream-300 rounded-lg text-sm font-mono tabular-nums" />
          <input type="number" min="0" value={storageCost} onChange={(e) => setStorageCost(e.target.value)} placeholder="Handling & storage (₹)" className="min-h-[40px] px-3 border border-cream-300 rounded-lg text-sm font-mono tabular-nums" />
          <input type="text" value={warehouse} onChange={(e) => setWarehouse(e.target.value)} placeholder="Warehouse location" className="min-h-[40px] px-3 border border-cream-300 rounded-lg text-sm" />
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={sourceSummary}
            onChange={(e) => setSourceSummary(e.target.value)}
            placeholder="Source lot traceability reference (no phone/address)"
            className="flex-1 min-h-[40px] px-3 border border-cream-300 rounded-lg text-sm"
          />
          <button
            type="submit"
            className="min-h-[40px] px-5 bg-forest-800 text-cream-50 text-sm font-medium rounded-lg hover:bg-forest-900 cursor-pointer whitespace-nowrap"
          >
            Add Inventory Batch
          </button>
        </div>
      </form>

      {error && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-2.5">{error}</div>}
      {msg && <div className="text-sm text-forest-900 bg-forest-50 border border-forest-200 rounded-lg px-4 py-2.5">{msg}</div>}

      <div className="bg-white border border-cream-200 rounded-xl overflow-x-auto">
        <table className="w-full text-left text-sm min-w-[780px]">
          <thead className="border-b border-cream-200 bg-cream-50 text-xs text-ink-500">
            <tr>
              <th className="px-4 py-3 font-medium">Commodity & Traceability</th>
              <th className="px-4 py-3 font-medium">Warehouse</th>
              <th className="px-4 py-3 font-medium text-right">Available (qtl)</th>
              <th className="px-4 py-3 font-medium text-right">Reserved (qtl)</th>
              <th className="px-4 py-3 font-medium text-right">Wastage</th>
              <th className="px-4 py-3 font-medium text-right">Total Cost Basis</th>
              <th className="px-4 py-3 font-medium text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-cream-200">
            {batches.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-ink-500">
                  No inventory batches logged yet. Add confirmed purchases above or move a picked-up deal into inventory.
                </td>
              </tr>
            ) : (
              batches.map((b) => (
                <tr key={b.id} className="hover:bg-cream-50/60">
                  <td className="px-4 py-3">
                    <div className="font-medium text-forest-950">{b.commodity} · {b.variety} · Grade {b.grade}</div>
                    <div className="text-xs text-ink-500">{b.sourceLotSummary}</div>
                  </td>
                  <td className="px-4 py-3 text-xs text-ink-700">{b.warehouseLocation}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-forest-900">{b.availableQuintals}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-gold-700">{b.reservedQuintals}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-ink-500">{b.wastageQuintals}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-ink-900">
                    {formatInr(b.purchasePriceTotalInr + b.handlingAndStorageCostInr)}
                  </td>
                  <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                    <button
                      type="button"
                      disabled={busyId === b.id || b.availableQuintals <= 1}
                      onClick={() => handleRecordWastage(b)}
                      className="px-2.5 py-1.5 text-xs border border-cream-300 rounded-md hover:bg-cream-100 disabled:opacity-40 cursor-pointer"
                    >
                      −1 Wastage
                    </button>
                    <button
                      type="button"
                      disabled={busyId === b.id || b.availableQuintals <= 0}
                      onClick={() => handlePublishBulkLot(b)}
                      className="px-3 py-1.5 text-xs font-medium bg-forest-800 text-cream-50 rounded-md hover:bg-forest-900 disabled:opacity-40 cursor-pointer"
                    >
                      Publish Bulk Lot
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
