import { useState } from 'react';
import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase.ts';
import { verificationLabel } from '../lib/domain.ts';
import { ALL_STATE_NAMES, getDistrictsForState } from '../lib/indiaGeo.ts';
import type { CropGrade, LanguageCode, PaymentSchedule, UserProfile, UserRole } from '../lib/types.ts';

const SELECTABLE_ROLES: { role: UserRole; label: string; desc: string }[] = [
  { role: 'farmer', label: 'Farmer', desc: 'List harvests, compare net offers, verify farm pickup.' },
  { role: 'trader', label: 'Trader / Aggregator', desc: 'Bid on farm lots, manage warehouse inventory, sell bulk.' },
  { role: 'fpo', label: 'FPO', desc: 'Aggregate member lots and supply institutional buyers directly.' },
  { role: 'commission_agent', label: 'Commission Agent', desc: 'Coordinate compliant scheduled market trade.' },
  { role: 'institutional_buyer', label: 'Institutional Buyer', desc: 'Buy bulk lots and publish reverse procurement RFQs.' },
  { role: 'logistics_provider', label: 'Logistics Provider', desc: 'Commercial farm-to-yard transport coordination.' },
];

const COMMODITY_OPTIONS = ['Onion', 'Tomato', 'Pomegranate', 'Wheat', 'Soybean', 'Grapes', 'Potato'];
const GRADE_OPTIONS: CropGrade[] = ['A+', 'A', 'B', 'FAQ'];

interface ProfileEditorProps {
  profile: UserProfile;
  onSaved: (updated: UserProfile) => void;
  compact?: boolean;
}

export function ProfileEditor({ profile, onSaved, compact = false }: ProfileEditorProps) {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [roles, setRoles] = useState<UserRole[]>(profile.roles.length ? profile.roles : ['farmer']);
  const [activeRole, setActiveRole] = useState<UserRole>(profile.activeRole);
  const [stateName, setStateName] = useState(profile.state || 'Maharashtra');
  const [district, setDistrict] = useState(profile.district || 'Nashik');
  const [taluka, setTaluka] = useState(profile.taluka || '');
  const [pincode, setPincode] = useState(profile.pincode || '');
  const [village, setVillage] = useState(profile.village || '');
  const [language, setLanguage] = useState<LanguageCode>(profile.language || 'en');
  const [businessName, setBusinessName] = useState(profile.businessName || '');
  const [licenseRef, setLicenseRef] = useState(profile.licenseRef || '');
  const [representativeName, setRepresentativeName] = useState(profile.representativeName || '');
  const [commodities, setCommodities] = useState<string[]>(profile.buyerPreferences?.commodities ?? []);
  const [grades, setGrades] = useState<CropGrade[]>(profile.buyerPreferences?.grades ?? ['A+', 'A']);
  const [prefDistricts, setPrefDistricts] = useState<string[]>(profile.buyerPreferences?.preferredDistricts ?? []);
  const [minQty, setMinQty] = useState(String(profile.buyerPreferences?.minQtyQuintals ?? 10));
  const [maxQty, setMaxQty] = useState(String(profile.buyerPreferences?.maxQtyQuintals ?? 500));
  const [maxBudget, setMaxBudget] = useState(String(profile.buyerPreferences?.maxBudgetPerQuintalInr ?? 5000));
  const [paymentTerms, setPaymentTerms] = useState<PaymentSchedule>(
    profile.buyerPreferences?.paymentTerms ?? 'within_48h'
  );
  const [requestVerification, setRequestVerification] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [savedMsg, setSavedMsg] = useState('');

  const toggleRole = (role: UserRole) => {
    setRoles((prev) => {
      if (prev.includes(role)) {
        if (prev.length === 1) return prev;
        const next = prev.filter((r) => r !== role);
        if (activeRole === role) setActiveRole(next[0]);
        return next;
      }
      return [...prev, role];
    });
  };

  const toggleItem = <T extends string>(list: T[], item: T, setter: (v: T[]) => void) => {
    setter(list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSavedMsg('');
    if (!displayName.trim()) {
      setError('Display name is required.');
      return;
    }

    setSaving(true);
    const nextVerification =
      profile.verificationStatus === 'self_declared' && requestVerification && licenseRef.trim()
        ? 'pending'
        : profile.verificationStatus;

    const updatedRoles = roles.filter((r) => r !== 'admin');
    const safeRoles: UserRole[] = profile.roles.includes('admin')
      ? Array.from(new Set<UserRole>(['admin', ...updatedRoles]))
      : updatedRoles.length
      ? updatedRoles
      : ['farmer'];
    const safeActiveRole: UserRole = safeRoles.includes(activeRole) ? activeRole : safeRoles[0];

    const payload = {
      displayName: displayName.trim().slice(0, 120),
      roles: safeRoles,
      activeRole: safeActiveRole,
      verificationStatus: nextVerification,
      language,
      state: stateName,
      district: district.trim().slice(0, 80),
      taluka: taluka.trim().slice(0, 60),
      pincode: pincode.trim().slice(0, 10),
      village: village.trim().slice(0, 100),
      businessName: businessName.trim().slice(0, 140),
      licenseRef: licenseRef.trim().slice(0, 80),
      representativeName: representativeName.trim().slice(0, 120),
      buyerPreferences: {
        commodities,
        grades,
        preferredDistricts: prefDistricts,
        maxDistanceKm: 250,
        minQtyQuintals: Math.max(0, Number(minQty) || 0),
        maxQtyQuintals: Math.max(1, Number(maxQty) || 500),
        maxBudgetPerQuintalInr: Math.max(0, Number(maxBudget) || 0),
        deliveryPref: profile.buyerPreferences?.deliveryPref ?? 'negotiable',
        paymentTerms,
      },
      updatedAt: serverTimestamp(),
    };

    try {
      await updateDoc(doc(db, 'users', profile.uid), payload);
      // Sync non-PII public trading card
      await setDoc(
        doc(db, 'directory', profile.uid),
        {
          uid: profile.uid,
          displayName: payload.displayName,
          organizationName: payload.businessName,
          state: payload.state,
          district: payload.district,
          roles: safeRoles,
          verificationStatus: nextVerification,
          completedDealsCount: profile.completedDealsCount ?? 0,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      onSaved({ ...profile, ...payload });
      setSavedMsg('Profile and trading preferences saved.');
    } catch (err) {
      setError('Could not save profile changes. Please retry.');
      handleFirestoreError(err, OperationType.UPDATE, `users/${profile.uid}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className={compact ? 'space-y-5' : 'max-w-3xl space-y-6'}>
      <div className="bg-white border border-cream-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-cream-200 pb-4">
          <div>
            <h2 className="text-lg font-semibold text-forest-950">Account & Trading Roles</h2>
            <p className="text-sm text-ink-500">
              Select all roles used under this account. Exact address and contact details remain private.
            </p>
          </div>
          <span className="text-xs font-medium text-forest-700">
            Status: {verificationLabel(profile.verificationStatus)}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-ink-700">Full Name</span>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full min-h-[42px] px-3 border border-cream-300 rounded-lg text-sm bg-cream-50/50 focus:outline-none focus:ring-2 focus:ring-forest-700"
              required
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-ink-700">Preferred Language</span>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value as LanguageCode)}
              className="w-full min-h-[42px] px-3 border border-cream-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-forest-700"
            >
              <option value="en">English</option>
              <option value="mr">मराठी (Marathi)</option>
              <option value="hi">हिन्दी (Hindi)</option>
              <option value="kn">ಕನ್ನಡ (Kannada)</option>
            </select>
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-ink-700">State / Union Territory</span>
            <select
              value={stateName}
              onChange={(e) => {
                const next = e.target.value;
                setStateName(next);
                const d = getDistrictsForState(next);
                if (d[0]) setDistrict(d[0].name);
              }}
              className="w-full min-h-[42px] px-3 border border-cream-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-forest-700"
            >
              {ALL_STATE_NAMES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-ink-700">District</span>
            <select
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
              className="w-full min-h-[42px] px-3 border border-cream-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-forest-700"
            >
              {getDistrictsForState(stateName).map((d) => (
                <option key={d.code} value={d.name}>
                  {d.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-ink-700">Taluka / Tehsil / Block (Optional)</span>
            <input
              type="text"
              value={taluka}
              onChange={(e) => setTaluka(e.target.value)}
              placeholder="e.g. Niphad"
              className="w-full min-h-[42px] px-3 border border-cream-300 rounded-lg text-sm bg-cream-50/50 focus:outline-none focus:ring-2 focus:ring-forest-700"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-ink-700">PIN & Village / Market Area</span>
            <div className="grid grid-cols-3 gap-2">
              <input
                type="text"
                maxLength={6}
                value={pincode}
                onChange={(e) => setPincode(e.target.value.replace(/\D/g, ''))}
                placeholder="PIN"
                className="col-span-1 min-h-[42px] px-2.5 border border-cream-300 rounded-lg text-sm font-mono tabular-nums bg-cream-50/50"
              />
              <input
                type="text"
                value={village}
                onChange={(e) => setVillage(e.target.value)}
                placeholder="e.g. Lasalgaon Area"
                className="col-span-2 min-h-[42px] px-3 border border-cream-300 rounded-lg text-sm bg-cream-50/50 focus:outline-none focus:ring-2 focus:ring-forest-700"
              />
            </div>
          </label>
        </div>

        <div className="space-y-2.5">
          <span className="text-xs font-medium text-ink-700">Authorized Roles Under Your Account</span>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {SELECTABLE_ROLES.map((item) => {
              const selected = roles.includes(item.role);
              return (
                <button
                  key={item.role}
                  type="button"
                  onClick={() => toggleRole(item.role)}
                  className={`text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                    selected
                      ? 'bg-forest-50 border-forest-700 text-forest-950'
                      : 'bg-white border-cream-200 text-ink-700 hover:bg-cream-50'
                  }`}
                >
                  <div className="text-sm font-medium">{item.label}</div>
                  <div className="text-xs text-ink-500 mt-0.5 leading-snug">{item.desc}</div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-cream-200">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-ink-700">Business / FPO Name (Optional)</span>
            <input
              type="text"
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              placeholder="e.g. Sahyadri Agro Traders"
              className="w-full min-h-[42px] px-3 border border-cream-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-forest-700"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-ink-700">APMC / Trading License Ref</span>
            <input
              type="text"
              value={licenseRef}
              onChange={(e) => setLicenseRef(e.target.value)}
              placeholder="Optional reference number"
              className="w-full min-h-[42px] px-3 border border-cream-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-forest-700"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-ink-700">Authorized Representative</span>
            <input
              type="text"
              value={representativeName}
              onChange={(e) => setRepresentativeName(e.target.value)}
              placeholder="Optional contact person"
              className="w-full min-h-[42px] px-3 border border-cream-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-forest-700"
            />
          </label>
        </div>

        {profile.verificationStatus === 'self_declared' && (
          <label className="flex items-start gap-2.5 text-sm text-ink-700 cursor-pointer">
            <input
              type="checkbox"
              checked={requestVerification}
              onChange={(e) => setRequestVerification(e.target.checked)}
              className="mt-1 accent-forest-800"
            />
            <span>
              Request administrator business verification using the trading license reference above (no sensitive bank details or government ID numbers are collected).
            </span>
          </label>
        )}
      </div>

      <div className="bg-white border border-cream-200 rounded-xl p-6 space-y-5">
        <div className="border-b border-cream-200 pb-3">
          <h3 className="text-base font-semibold text-forest-950">Buyer Matching Preferences</h3>
          <p className="text-sm text-ink-500">
            Powers your deterministic Recommended Deals feed so you only see relevant crop lots.
          </p>
        </div>

        <div className="space-y-2">
          <span className="text-xs font-medium text-ink-700">Target Commodities</span>
          <div className="flex flex-wrap gap-2">
            {COMMODITY_OPTIONS.map((c) => {
              const active = commodities.includes(c);
              return (
                <button
                  key={c}
                  type="button"
                  onClick={() => toggleItem(commodities, c, setCommodities)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-forest-800 text-cream-50 border-forest-800'
                      : 'bg-white text-ink-700 border-cream-300 hover:bg-cream-50'
                  }`}
                >
                  {c}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <span className="text-xs font-medium text-ink-700">Required Grades</span>
          <div className="flex flex-wrap gap-2">
            {GRADE_OPTIONS.map((g) => {
              const active = grades.includes(g);
              return (
                <button
                  key={g}
                  type="button"
                  onClick={() => toggleItem(grades, g, setGrades)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-forest-800 text-cream-50 border-forest-800'
                      : 'bg-white text-ink-700 border-cream-300 hover:bg-cream-50'
                  }`}
                >
                  Grade {g}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <span className="text-xs font-medium text-ink-700">Preferred Sourcing Districts</span>
          <div className="flex flex-wrap gap-2">
            {getDistrictsForState(stateName).slice(0, 10).map((distObj) => {
              const d = distObj.name;
              const active = prefDistricts.includes(d);
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => toggleItem(prefDistricts, d, setPrefDistricts)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-forest-100 text-forest-900 border-forest-700'
                      : 'bg-white text-ink-700 border-cream-300 hover:bg-cream-50'
                  }`}
                >
                  {d}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-ink-700">Min Qty (qtl)</span>
            <input
              type="number"
              min="0"
              value={minQty}
              onChange={(e) => setMinQty(e.target.value)}
              className="w-full min-h-[42px] px-3 border border-cream-300 rounded-lg text-sm tabular-nums"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-ink-700">Max Qty (qtl)</span>
            <input
              type="number"
              min="1"
              value={maxQty}
              onChange={(e) => setMaxQty(e.target.value)}
              className="w-full min-h-[42px] px-3 border border-cream-300 rounded-lg text-sm tabular-nums"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-ink-700">Max Budget (₹/qtl)</span>
            <input
              type="number"
              min="0"
              value={maxBudget}
              onChange={(e) => setMaxBudget(e.target.value)}
              className="w-full min-h-[42px] px-3 border border-cream-300 rounded-lg text-sm tabular-nums"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-ink-700">Payment Terms</span>
            <select
              value={paymentTerms}
              onChange={(e) => setPaymentTerms(e.target.value as PaymentSchedule)}
              className="w-full min-h-[42px] px-3 border border-cream-300 rounded-lg text-sm bg-white"
            >
              <option value="immediate">Immediate</option>
              <option value="within_48h">Within 48 hours</option>
              <option value="within_7d">Within 7 days</option>
            </select>
          </label>
        </div>
      </div>

      {error && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-3">{error}</div>}
      {savedMsg && <div className="text-sm text-forest-900 bg-forest-50 border border-forest-200 rounded-lg px-4 py-3">{savedMsg}</div>}

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving}
          className="px-6 py-2.5 bg-forest-800 text-cream-50 text-sm font-medium rounded-lg hover:bg-forest-900 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
        >
          {saving ? 'Saving…' : 'Save Account & Preferences'}
        </button>
      </div>
    </form>
  );
}
