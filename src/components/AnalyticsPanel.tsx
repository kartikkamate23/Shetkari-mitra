import { useMemo } from 'react';
import { computeRoleAnalytics, formatInr } from '../lib/domain.ts';
import type {
  CropListing,
  Deal,
  DisputeRecord,
  InstitutionalRfq,
  InventoryBatch,
  MarketSyncMeta,
  UserProfile,
} from '../lib/types.ts';

interface AnalyticsPanelProps {
  user: UserProfile;
  isAdmin: boolean;
  listings: CropListing[];
  deals: Deal[];
  batches: InventoryBatch[];
  rfqs: InstitutionalRfq[];
  disputes: DisputeRecord[];
  marketSyncMeta: MarketSyncMeta | null;
}

export function AnalyticsPanel({
  user,
  isAdmin,
  listings,
  deals,
  batches,
  rfqs,
  disputes,
  marketSyncMeta,
}: AnalyticsPanelProps) {
  const stats = useMemo(
    () =>
      computeRoleAnalytics({
        uid: user.uid,
        listings,
        deals,
        batches,
        rfqs,
        disputes,
      }),
    [user.uid, listings, deals, batches, rfqs, disputes]
  );

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-xl font-semibold text-forest-950">Trade Analytics</h1>
        <p className="text-xs text-ink-500 mt-0.5">
          All metrics are computed strictly from real Firestore records. Estimated margins or spreads are never labeled as verified profits.
        </p>
      </div>

      {/* Farmer Metrics */}
      <section className="bg-white border border-cream-200 rounded-xl p-6 space-y-4">
        <h2 className="text-base font-semibold text-forest-950">Farmer Selling Summary</h2>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
          <div>
            <div className="text-xs text-ink-500">Published Lots</div>
            <div className="text-2xl font-mono font-semibold text-forest-950 tabular-nums mt-1">{stats.farmer.publishedListings}</div>
          </div>
          <div>
            <div className="text-xs text-ink-500">Accepted Deal Value</div>
            <div className="text-2xl font-mono font-semibold text-forest-950 tabular-nums mt-1">{formatInr(stats.farmer.acceptedDealValueInr)}</div>
          </div>
          <div>
            <div className="text-xs text-ink-500">Est. Net Proceeds</div>
            <div className="text-2xl font-mono font-semibold text-forest-800 tabular-nums mt-1">{formatInr(stats.farmer.estimatedNetProceedsInr)}</div>
          </div>
          <div>
            <div className="text-xs text-ink-500">Pending Pickups / Payments</div>
            <div className="text-2xl font-mono font-semibold text-gold-700 tabular-nums mt-1">
              {stats.farmer.pendingPickups} / {stats.farmer.pendingPayments}
            </div>
          </div>
        </div>
        <p className="text-xs text-ink-500 border-t border-cream-200 pt-3">
          Average improvement vs asking price:{' '}
          <span className="font-mono tabular-nums text-ink-900">
            {stats.farmer.avgPriceImprovementPct !== null
              ? `${stats.farmer.avgPriceImprovementPct > 0 ? '+' : ''}${stats.farmer.avgPriceImprovementPct}%`
              : 'Insufficient accepted deals yet'}
          </span>
        </p>
      </section>

      {/* Trader Inventory & Spread Metrics */}
      <section className="bg-white border border-cream-200 rounded-xl p-6 space-y-4">
        <h2 className="text-base font-semibold text-forest-950">Trader & FPO Inventory Performance</h2>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
          <div>
            <div className="text-xs text-ink-500">Purchased Stock</div>
            <div className="text-2xl font-mono font-semibold text-forest-950 tabular-nums mt-1">{stats.trader.purchasedQuintals} qtl</div>
          </div>
          <div>
            <div className="text-xs text-ink-500">Available / Reserved</div>
            <div className="text-2xl font-mono font-semibold text-forest-950 tabular-nums mt-1">
              {stats.trader.availableQuintals} / {stats.trader.reservedQuintals}
            </div>
          </div>
          <div>
            <div className="text-xs text-ink-500">Recorded Procurement Cost</div>
            <div className="text-2xl font-mono font-semibold text-ink-900 tabular-nums mt-1">{formatInr(stats.trader.recordedProcurementCostInr)}</div>
          </div>
          <div>
            <div className="text-xs text-ink-500">Recorded Gross Spread</div>
            <div className="text-2xl font-mono font-semibold text-gold-700 tabular-nums mt-1">
              {stats.trader.recordedGrossSpreadInr !== null ? formatInr(stats.trader.recordedGrossSpreadInr) : '—'}
            </div>
          </div>
        </div>
        <p className="text-xs text-ink-400">
          Gross spread reflects bulk revenue minus recorded batch costs and excludes unrecorded overheads or taxes; not verified net profit.
        </p>
      </section>

      {/* Institutional Procurement Metrics */}
      <section className="bg-white border border-cream-200 rounded-xl p-6 space-y-4">
        <h2 className="text-base font-semibold text-forest-950">Institutional Procurement Summary</h2>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
          <div>
            <div className="text-xs text-ink-500">RFQs Published</div>
            <div className="text-2xl font-mono font-semibold text-forest-950 tabular-nums mt-1">{stats.institutional.rfqsPosted}</div>
          </div>
          <div>
            <div className="text-xs text-ink-500">Quotes Received</div>
            <div className="text-2xl font-mono font-semibold text-forest-950 tabular-nums mt-1">{stats.institutional.totalQuotesReceived}</div>
          </div>
          <div>
            <div className="text-xs text-ink-500">Awarded RFQs</div>
            <div className="text-2xl font-mono font-semibold text-forest-950 tabular-nums mt-1">{stats.institutional.awardedRfqs}</div>
          </div>
          <div>
            <div className="text-xs text-ink-500">Actual Deal Value</div>
            <div className="text-2xl font-mono font-semibold text-forest-800 tabular-nums mt-1">{formatInr(stats.institutional.actualProcurementValueInr)}</div>
          </div>
        </div>
      </section>

      {/* Admin Operations Overview */}
      {isAdmin && (
        <section className="bg-cream-100 border border-cream-200 rounded-xl p-6 space-y-4">
          <h2 className="text-base font-semibold text-forest-950">Platform Operations (Admin View)</h2>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
            <div>
              <div className="text-xs text-ink-500">Live Auctions</div>
              <div className="text-2xl font-mono font-semibold text-forest-950 tabular-nums mt-1">{stats.admin.liveAuctions}</div>
            </div>
            <div>
              <div className="text-xs text-ink-500">Total Listings</div>
              <div className="text-2xl font-mono font-semibold text-forest-950 tabular-nums mt-1">{stats.admin.totalListings}</div>
            </div>
            <div>
              <div className="text-xs text-ink-500">Open Disputes</div>
              <div className="text-2xl font-mono font-semibold text-gold-700 tabular-nums mt-1">{stats.admin.openDisputes}</div>
            </div>
            <div>
              <div className="text-xs text-ink-500">AGMARKNET Status</div>
              <div className="text-sm font-mono font-semibold text-forest-900 mt-2">{marketSyncMeta?.status || 'unknown'}</div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
