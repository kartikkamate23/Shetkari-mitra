import { useEffect, useState } from 'react';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase.ts';
import { formatIstTime, formatWindowSchedule, verificationLabel } from '../lib/domain.ts';
import { INDIA_STATES_AND_UTS } from '../lib/indiaGeo.ts';
import type {
  AuctionWindow,
  AuditLog,
  DirectoryEntry,
  DisputeRecord,
  PlatformConfig,
  StateComplianceConfig,
  VerificationStatus,
} from '../lib/types.ts';

interface GeoCoverageResponse {
  totalJurisdictions: number;
  statesCount: number;
  utsCount: number;
  liveMarketCoverage: {
    statesRetrieved: string[];
    statesRetrievedCount: number;
    districtsRetrievedCount: number;
    totalCachedObservations: number;
    note: string;
  };
}

interface AdminDashboardProps {
  isAdmin: boolean;
  windows: AuctionWindow[];
  directory: DirectoryEntry[];
  disputes: DisputeRecord[];
  auditLogs: AuditLog[];
  config: PlatformConfig | null;
}

export function AdminDashboard({
  isAdmin,
  windows,
  directory,
  disputes,
  auditLogs,
  config,
}: AdminDashboardProps) {
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [geoCoverage, setGeoCoverage] = useState<GeoCoverageResponse | null>(null);
  const [selectedStateCode, setSelectedStateCode] = useState('MH');
  const [compliance, setCompliance] = useState<StateComplianceConfig>(() => {
    const mh = INDIA_STATES_AND_UTS.find((s) => s.code === 'MH') || INDIA_STATES_AND_UTS[0];
    return {
      id: mh.code,
      stateCode: mh.code,
      stateName: mh.name,
      commercialTradingEnabled: true,
      apmcLicenseRequired: true,
      interstatePermitRequired: true,
      mandiCessPercent: 1,
      documentationNote: mh.apmcNote,
    };
  });
  const [savingCompliance, setSavingCompliance] = useState(false);

  useEffect(() => {
    if (!isAdmin) return;
    fetch('/api/geo/india')
      .then((r) => r.json())
      .then((d) => setGeoCoverage(d as GeoCoverageResponse))
      .catch(() => {
        /* non-blocking */
      });
  }, [isAdmin]);

  useEffect(() => {
    if (!isAdmin) return;
    const meta = INDIA_STATES_AND_UTS.find((s) => s.code === selectedStateCode);
    if (!meta) return;
    getDoc(doc(db, 'complianceConfigs', selectedStateCode))
      .then((snap) => {
        if (snap.exists()) {
          setCompliance(snap.data() as StateComplianceConfig);
        } else {
          setCompliance({
            id: meta.code,
            stateCode: meta.code,
            stateName: meta.name,
            commercialTradingEnabled: true,
            apmcLicenseRequired: true,
            interstatePermitRequired: true,
            mandiCessPercent: 1,
            documentationNote: meta.apmcNote,
          });
        }
      })
      .catch(() => {
        /* fallback to default meta */
      });
  }, [isAdmin, selectedStateCode]);

  const handleSaveCompliance = async () => {
    setSavingCompliance(true);
    setError('');
    setMsg('');
    try {
      await setDoc(
        doc(db, 'complianceConfigs', compliance.stateCode),
        {
          ...compliance,
          mandiCessPercent: Math.max(0, Math.min(10, Number(compliance.mandiCessPercent) || 0)),
          documentationNote: compliance.documentationNote.trim().slice(0, 400),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      setMsg(`Compliance rules saved for ${compliance.stateName} (${compliance.stateCode}).`);
    } catch (err) {
      setError('Could not save state compliance configuration.');
      handleFirestoreError(err, OperationType.WRITE, `complianceConfigs/${compliance.stateCode}`);
    } finally {
      setSavingCompliance(false);
    }
  };

  if (!isAdmin) {
    return (
      <div className="bg-white border border-cream-200 rounded-xl p-10 text-center space-y-2">
        <h3 className="text-base font-semibold text-forest-950">Administrator Access Required</h3>
        <p className="text-sm text-ink-500">
          Operations, business verification, feature flags, and audit logs are strictly enforced on the backend for authorized administrators only.
        </p>
      </div>
    );
  }

  const updateVerification = async (entry: DirectoryEntry, status: VerificationStatus) => {
    setError('');
    setMsg('');
    try {
      await updateDoc(doc(db, 'directory', entry.uid), { verificationStatus: status, updatedAt: serverTimestamp() });
      await updateDoc(doc(db, 'users', entry.uid), { verificationStatus: status, updatedAt: serverTimestamp() });
      setMsg(`Updated ${entry.displayName} to ${verificationLabel(status)}.`);
    } catch (err) {
      setError('Could not update verification status.');
      handleFirestoreError(err, OperationType.UPDATE, `directory/${entry.uid}`);
    }
  };

  const toggleFlag = async (field: keyof PlatformConfig, next: boolean) => {
    setError('');
    setMsg('');
    try {
      await setDoc(
        doc(db, 'platformConfig', 'default'),
        {
          id: 'default',
          monetizationEnabled: config?.monetizationEnabled ?? false,
          commissionPercent: config?.commissionPercent ?? 0,
          realPaymentsEnabled: config?.realPaymentsEnabled ?? false,
          enamAdapterEnabled: config?.enamAdapterEnabled ?? false,
          msambAdapterEnabled: config?.msambAdapterEnabled ?? false,
          whatsappAdapterEnabled: config?.whatsappAdapterEnabled ?? false,
          smsAdapterEnabled: config?.smsAdapterEnabled ?? false,
          [field]: next,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      setMsg(`Feature flag "${field}" set to ${next ? 'Enabled' : 'Disabled'}.`);
    } catch (err) {
      setError('Failed to update platform configuration.');
      handleFirestoreError(err, OperationType.WRITE, 'platformConfig/default');
    }
  };

  const toggleWindow = async (win: AuctionWindow) => {
    try {
      await updateDoc(doc(db, 'auctionWindows', win.id), {
        active: !win.active,
        updatedAt: serverTimestamp(),
      });
      setMsg(`${win.name} ${!win.active ? 'activated' : 'paused'}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `auctionWindows/${win.id}`);
    }
  };

  const resolveDispute = async (d: DisputeRecord, status: 'RESOLVED' | 'DISMISSED') => {
    try {
      await updateDoc(doc(db, 'disputes', d.id), {
        status,
        resolutionNote: `Marked ${status.toLowerCase()} by administrator.`,
        updatedAt: serverTimestamp(),
      });
      setMsg(`Dispute ${d.id} marked ${status}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `disputes/${d.id}`);
    }
  };

  return (
    <div className="space-y-6">
      {error && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-2.5">{error}</div>}
      {msg && <div className="text-sm text-forest-900 bg-forest-50 border border-forest-200 rounded-lg px-4 py-2.5">{msg}</div>}

      {/* Honest Pan-India Geographic & AGMARKNET Coverage */}
      <div className="bg-white border border-cream-200 rounded-xl p-6 space-y-3">
        <div className="border-b border-cream-200 pb-3">
          <h3 className="text-base font-semibold text-forest-950">Pan-India Geographic & Live Market Coverage</h3>
          <p className="text-xs text-ink-500">
            Strict separation between full national geographic master and actual live AGMARKNET rows retrieved from data.gov.in.
          </p>
        </div>
        {geoCoverage ? (
          <div className="space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
              <div>
                <div className="text-xs text-ink-500">Geographic Master</div>
                <div className="font-mono font-semibold text-forest-950 tabular-nums mt-0.5">
                  {geoCoverage.statesCount} States + {geoCoverage.utsCount} UTs
                </div>
              </div>
              <div>
                <div className="text-xs text-ink-500">States in Live Cache</div>
                <div className="font-mono font-semibold text-forest-950 tabular-nums mt-0.5">
                  {geoCoverage.liveMarketCoverage.statesRetrievedCount} / {geoCoverage.totalJurisdictions}
                </div>
              </div>
              <div>
                <div className="text-xs text-ink-500">Districts Retrieved</div>
                <div className="font-mono font-semibold text-forest-950 tabular-nums mt-0.5">
                  {geoCoverage.liveMarketCoverage.districtsRetrievedCount}
                </div>
              </div>
              <div>
                <div className="text-xs text-ink-500">Cached Observations</div>
                <div className="font-mono font-semibold text-forest-950 tabular-nums mt-0.5">
                  {geoCoverage.liveMarketCoverage.totalCachedObservations}
                </div>
              </div>
            </div>
            <p className="text-xs text-ink-500">
              Currently retrieved states: {geoCoverage.liveMarketCoverage.statesRetrieved.length > 0 ? geoCoverage.liveMarketCoverage.statesRetrieved.join(', ') : 'None yet'}. {geoCoverage.liveMarketCoverage.note}
            </p>
          </div>
        ) : (
          <p className="text-xs text-ink-500">Loading Pan-India coverage summary…</p>
        )}
      </div>

      {/* State Compliance Framework */}
      <div className="bg-white border border-cream-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-cream-200 pb-3">
          <div>
            <h3 className="text-base font-semibold text-forest-950">State / UT Compliance Framework</h3>
            <p className="text-xs text-ink-500">Configure advisory APMC, interstate permit, and cess metadata per Indian jurisdiction.</p>
          </div>
          <select
            value={selectedStateCode}
            onChange={(e) => setSelectedStateCode(e.target.value)}
            className="min-h-[38px] px-3 border border-cream-300 rounded-lg text-sm bg-white"
          >
            {INDIA_STATES_AND_UTS.map((s) => (
              <option key={s.code} value={s.code}>
                {s.name} ({s.code})
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <label className="flex items-center gap-2 px-3 py-2.5 rounded-lg border border-cream-200 bg-cream-50 cursor-pointer">
            <input
              type="checkbox"
              checked={compliance.commercialTradingEnabled}
              onChange={(e) => setCompliance((c) => ({ ...c, commercialTradingEnabled: e.target.checked }))}
              className="accent-forest-800"
            />
            Commercial Trading Enabled
          </label>
          <label className="flex items-center gap-2 px-3 py-2.5 rounded-lg border border-cream-200 bg-cream-50 cursor-pointer">
            <input
              type="checkbox"
              checked={compliance.apmcLicenseRequired}
              onChange={(e) => setCompliance((c) => ({ ...c, apmcLicenseRequired: e.target.checked }))}
              className="accent-forest-800"
            />
            APMC License Required
          </label>
          <label className="flex items-center gap-2 px-3 py-2.5 rounded-lg border border-cream-200 bg-cream-50 cursor-pointer">
            <input
              type="checkbox"
              checked={compliance.interstatePermitRequired}
              onChange={(e) => setCompliance((c) => ({ ...c, interstatePermitRequired: e.target.checked }))}
              className="accent-forest-800"
            />
            Interstate Permit Required
          </label>
          <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-cream-200 bg-white">
            <span className="text-ink-500">Indicative Cess (%)</span>
            <input
              type="number"
              min="0"
              max="10"
              step="0.25"
              value={compliance.mandiCessPercent}
              onChange={(e) => setCompliance((c) => ({ ...c, mandiCessPercent: Number(e.target.value) || 0 }))}
              className="w-16 text-right font-mono tabular-nums border border-cream-300 rounded px-1.5 py-0.5"
            />
          </label>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={compliance.documentationNote}
            onChange={(e) => setCompliance((c) => ({ ...c, documentationNote: e.target.value }))}
            placeholder="Documentation or local APMC advisory note"
            className="flex-1 min-h-[40px] px-3 border border-cream-300 rounded-lg text-sm"
          />
          <button
            type="button"
            disabled={savingCompliance}
            onClick={handleSaveCompliance}
            className="px-4 py-2 bg-forest-800 text-cream-50 text-xs font-medium rounded-lg hover:bg-forest-900 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            {savingCompliance ? 'Saving…' : 'Save State Rules'}
          </button>
        </div>
      </div>

      {/* Feature Flags */}
      <div className="bg-white border border-cream-200 rounded-xl p-6 space-y-4">
        <div className="border-b border-cream-200 pb-3">
          <h3 className="text-base font-semibold text-forest-950">Feature Flags & Monetization Controls</h3>
          <p className="text-xs text-ink-500">All paid providers, fees, and external adapters remain disabled by default until approved.</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-sm">
          {([
            ['monetizationEnabled', 'Platform Fees / Subscriptions'],
            ['realPaymentsEnabled', 'Live Payment Gateway'],
            ['enamAdapterEnabled', 'e-NAM Authorized Adapter'],
            ['msambAdapterEnabled', 'MSAMB Authorized Adapter'],
            ['whatsappAdapterEnabled', 'WhatsApp Alerts Adapter'],
            ['smsAdapterEnabled', 'SMS Alerts Adapter'],
          ] as const).map(([key, label]) => {
            const on = Boolean(config?.[key]);
            return (
              <button
                key={key}
                type="button"
                onClick={() => toggleFlag(key, !on)}
                className={`flex items-center justify-between px-4 py-3 rounded-lg border text-left cursor-pointer ${
                  on ? 'bg-forest-50 border-forest-700 text-forest-950' : 'bg-cream-50 border-cream-200 text-ink-700'
                }`}
              >
                <span className="font-medium text-xs">{label}</span>
                <span className="font-mono text-xs">{on ? 'ON' : 'OFF'}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Auction Windows */}
      <div className="bg-white border border-cream-200 rounded-xl p-6 space-y-3">
        <h3 className="text-base font-semibold text-forest-950">Scheduled Auction Windows (IST)</h3>
        <div className="divide-y divide-cream-200 text-sm">
          {windows.map((w) => (
            <div key={w.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="font-medium text-forest-950">{w.name}</div>
                <div className="text-xs text-ink-500">
                  {formatWindowSchedule(w)} · Min increment ₹{w.minBidIncrementInr} · Anti-sniping +{w.antiSnipingMinutes}m
                </div>
              </div>
              <button
                type="button"
                onClick={() => toggleWindow(w)}
                className="px-3 py-1.5 text-xs font-medium border border-cream-300 rounded-md hover:bg-cream-50 cursor-pointer"
              >
                {w.active ? 'Active — Pause' : 'Paused — Enable'}
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Business Verification Queue */}
      <div className="bg-white border border-cream-200 rounded-xl p-6 space-y-3">
        <h3 className="text-base font-semibold text-forest-950">Participant Verification Directory</h3>
        <div className="divide-y divide-cream-200 text-sm">
          {directory.map((entry) => (
            <div key={entry.uid} className="py-3 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="font-medium text-forest-950">
                  {entry.displayName} {entry.organizationName ? `(${entry.organizationName})` : ''}
                </div>
                <div className="text-xs text-ink-500">
                  {entry.district} · Roles: {entry.roles.join(', ')} · Current: {verificationLabel(entry.verificationStatus)}
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => updateVerification(entry, 'document_reviewed')}
                  className="px-2.5 py-1.5 text-xs border border-cream-300 rounded-md hover:bg-cream-50 cursor-pointer"
                >
                  Mark Reviewed
                </button>
                <button
                  type="button"
                  onClick={() => updateVerification(entry, 'verified')}
                  className="px-2.5 py-1.5 text-xs bg-forest-800 text-cream-50 rounded-md hover:bg-forest-900 cursor-pointer"
                >
                  Verify Business
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Disputes */}
      <div className="bg-white border border-cream-200 rounded-xl p-6 space-y-3">
        <h3 className="text-base font-semibold text-forest-950">Dispute Resolution Queue</h3>
        {disputes.length === 0 ? (
          <p className="text-sm text-ink-500">No open disputes.</p>
        ) : (
          <div className="divide-y divide-cream-200 text-sm">
            {disputes.map((d) => (
              <div key={d.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-medium text-forest-950">{d.reason} · {d.status}</div>
                  <div className="text-xs text-ink-500">Deal {d.dealId} · By {d.reporterName} · {d.description}</div>
                </div>
                {d.status === 'OPEN' && (
                  <div className="flex gap-2">
                    <button type="button" onClick={() => resolveDispute(d, 'RESOLVED')} className="px-3 py-1.5 text-xs bg-forest-800 text-cream-50 rounded-md cursor-pointer">
                      Resolve
                    </button>
                    <button type="button" onClick={() => resolveDispute(d, 'DISMISSED')} className="px-3 py-1.5 text-xs border border-cream-300 rounded-md cursor-pointer">
                      Dismiss
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Audit Logs */}
      <div className="bg-white border border-cream-200 rounded-xl p-6 space-y-3">
        <h3 className="text-base font-semibold text-forest-950">Recent Immutable Audit Events</h3>
        {auditLogs.length === 0 ? (
          <p className="text-sm text-ink-500">No audit entries recorded yet.</p>
        ) : (
          <div className="divide-y divide-cream-200 text-xs">
            {auditLogs.slice(0, 15).map((log) => (
              <div key={log.id} className="py-2 flex flex-wrap justify-between gap-2">
                <div>
                  <span className="font-mono font-semibold text-forest-900">{log.action}</span>
                  {' · '}
                  <span className="text-ink-700">{log.summary}</span>
                </div>
                <span className="text-ink-400">{log.actorRole} · {formatIstTime(Date.now())}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
