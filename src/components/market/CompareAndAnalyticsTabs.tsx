import { useCallback, useEffect, useMemo, useState } from 'react';
import { Award, Fuel, TrendingDown, TrendingUp, Truck, Volume2, VolumeX } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatInr } from '../../lib/domain.ts';
import {
  AGRI_VEHICLES,
  DEFAULT_DIESEL_PRICE_INR,
  getEstimatedDieselPriceInr,
  localizeVehicleLabel,
} from '../../lib/marketEngine.ts';
import { ALL_STATE_NAMES, getDistrictsForState } from '../../lib/indiaGeo.ts';
import { canSpeak, localizeCropName, MARKET_UI_COPY, speakFarmerText, stopSpeaking } from '../../lib/farmerCopy.ts';
import type {
  LanguageCode,
  MarketCompareResult,
  MarketHistoryAnalytics,
  MarketObservation,
  QuantityUnit,
  SmartSellMarketRow,
} from '../../lib/types.ts';

interface CompareTabProps {
  commodities: string[];
  observations?: MarketObservation[];
  availableStates?: string[];
  sharedState?: string;
  sharedDistrict?: string;
  onSharedStateChange?: (state: string) => void;
  onSharedDistrictChange?: (district: string) => void;
  onSharedCropChange?: (commodity: string) => void;
  defaultCommodity?: string;
  defaultDistrict: string;
  language?: LanguageCode;
}

export function CompareTab({
  commodities,
  observations = [],
  availableStates = [],
  sharedState,
  sharedDistrict,
  onSharedStateChange,
  onSharedDistrictChange,
  onSharedCropChange,
  defaultCommodity,
  defaultDistrict,
  language = 'en',
}: CompareTabProps) {
  const copy = MARKET_UI_COPY[language];
  const initialState = sharedState || 'Maharashtra';
  const [stateName, setStateName] = useState(initialState);
  const [commodity, setCommodity] = useState(defaultCommodity || commodities[0] || 'Onion');
  const [district, setDistrict] = useState(
    sharedDistrict || defaultDistrict || getDistrictsForState(initialState)[0]?.name || 'Nashik'
  );
  const [quantity, setQuantity] = useState('20');
  const [unit, setUnit] = useState<QuantityUnit>('quintal');
  const [tripType, setTripType] = useState<'one_way' | 'round_trip'>('round_trip');
  const [vehicleId, setVehicleId] = useState('auto');
  const [dieselPrice, setDieselPrice] = useState(String(getEstimatedDieselPriceInr(initialState)));
  const [dieselCustomized, setDieselCustomized] = useState(false);
  const [transportMode, setTransportMode] = useState<'vehicle' | 'custom_per_km'>('vehicle');
  const [ratePerKm, setRatePerKm] = useState('18');
  const [commissionPct, setCommissionPct] = useState('2');
  const [showCostInputs, setShowCostInputs] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<MarketCompareResult | null>(null);
  const [selected, setSelected] = useState<SmartSellMarketRow | null>(null);
  const [speaking, setSpeaking] = useState(false);

  const oneWayLabel = language === 'mr' ? 'जाणे फक्त' : language === 'hi' ? 'सिर्फ जाना' : 'Go Only (1-Way)';
  const returnLabel = language === 'mr' ? 'येणे (रिकामी)' : language === 'hi' ? 'वापसी (खाली)' : 'Return (Empty)';
  const roundTripLabel = language === 'mr' ? 'जाणे + येणे' : language === 'hi' ? 'आना + जाना' : 'Go + Return';

  const districtOptions = useMemo(() => {
    const geo = getDistrictsForState(stateName).map((d) => d.name);
    const live = observations
      .filter((o) => o.state.toLowerCase() === stateName.toLowerCase())
      .map((o) => o.district);
    return Array.from(new Set([...geo, ...live])).sort((a, b) => a.localeCompare(b));
  }, [stateName, observations]);

  useEffect(() => {
    if (defaultCommodity) setCommodity(defaultCommodity);
  }, [defaultCommodity]);

  useEffect(() => {
    if (!sharedState || sharedState === stateName) return;
    setStateName(sharedState);
    const nextDists = getDistrictsForState(sharedState).map((d) => d.name);
    const nextDist =
      sharedDistrict && nextDists.includes(sharedDistrict)
        ? sharedDistrict
        : nextDists[0] || '';
    setDistrict(nextDist);
    if (!dieselCustomized) setDieselPrice(String(getEstimatedDieselPriceInr(sharedState)));
  }, [sharedState, stateName, sharedDistrict, dieselCustomized]);

  useEffect(() => () => stopSpeaking(), []);

  const loadComparison = useCallback(async (overrides?: { trip?: 'one_way' | 'round_trip'; veh?: string; state?: string; dist?: string; crop?: string }) => {
    const activeTrip = overrides?.trip ?? tripType;
    const activeVeh = overrides?.veh ?? vehicleId;
    const activeState = overrides?.state ?? stateName;
    const activeDist = overrides?.dist ?? district;
    const activeCrop = overrides?.crop ?? commodity;
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/market/v2/compare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          commodity: activeCrop,
          quantity: Math.max(0.1, Number(quantity) || 20),
          quantityUnit: unit,
          farmState: activeState,
          farmDistrict: activeDist,
          marketScope: 'same_state',
          marketState: activeState,
          tripType: activeTrip,
          vehicleId: activeVeh,
          dieselPricePerL: Math.max(40, Math.min(200, Number(dieselPrice) || DEFAULT_DIESEL_PRICE_INR)),
          transportMode,
          transportPerKmTotal: Math.max(0, Number(ratePerKm) || 0),
          loadingCostPerUnit: 25,
          unloadingCostPerUnit: 25,
          commissionPercent: Math.max(0, Number(commissionPct) || 0),
          otherSellingCosts: 0,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setError(data.error || 'Comparison failed.');
        return;
      }
      setResult(data as MarketCompareResult);
      setSelected((data.comparisons?.[0] as SmartSellMarketRow) ?? null);
    } catch {
      setError('Network error comparing markets.');
    } finally {
      setLoading(false);
    }
  }, [commodity, stateName, district, quantity, unit, tripType, vehicleId, dieselPrice, transportMode, ratePerKm, commissionPct]);

  useEffect(() => {
    void loadComparison();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [commodity, stateName, district]);

  const chartData = useMemo(
    () =>
      (result?.comparisons || []).slice(0, 8).map((c) => ({
        name: c.market.replace(/^APMC\s+/i, '').slice(0, 14),
        oneWayNet: c.oneWayNetPricePerQuintal,
        roundTripNet: c.roundTripNetPricePerQuintal,
        isBest: c.isBestNetRevenue,
      })),
    [result]
  );

  const bestMarket = result?.comparisons.find((c) => c.isBestNetRevenue) ?? result?.comparisons[0] ?? null;
  const secondBest = result?.comparisons && result.comparisons.length > 1 ? result.comparisons[1] : null;
  const bestLeadInr = bestMarket && secondBest ? bestMarket.netRevenue - secondBest.netRevenue : null;

  const handleSpeakWinner = () => {
    if (!bestMarket || !result) return;
    if (speaking) {
      stopSpeaking();
      setSpeaking(false);
      return;
    }
    const cropLabel = localizeCropName(commodity, language);
    const vehText = bestMarket.selectedVehicle ? localizeVehicleLabel(bestMarket.selectedVehicle.vehicle, language, true) : '';
    const text =
      language === 'mr'
        ? `${result.quantityQuintals} क्विंटल ${cropLabel} साठी सर्वोत्तम बाजार ${bestMarket.market}. ${vehText ? `सर्वोत्तम गाडी ${vehText}. ` : ''}जाणे फक्त खर्च ${bestMarket.oneWayTransportCost ?? 0} रुपये आणि हातात ${bestMarket.oneWayNetRevenue} रुपये. जाणे येणे एकूण खर्च ${bestMarket.roundTripTransportCost ?? 0} रुपये आणि हातात ${bestMarket.roundTripNetRevenue} रुपये.`
        : language === 'hi'
          ? `${result.quantityQuintals} क्विंटल ${cropLabel} के लिए सबसे अच्छी मंडी ${bestMarket.market}। ${vehText ? `सबसे अच्छी गाड़ी ${vehText}। ` : ''}सिर्फ जाने पर हाथ में ${bestMarket.oneWayNetRevenue} रुपये और आने-जाने पर ${bestMarket.roundTripNetRevenue} रुपये।`
          : `For ${result.quantityQuintals} quintals of ${cropLabel}, best market is ${bestMarket.market}. ${vehText ? `Best vehicle is ${vehText}. ` : ''}Go-only net is ${bestMarket.oneWayNetRevenue} rupees; round-trip net is ${bestMarket.roundTripNetRevenue} rupees.`;
    setSpeaking(true);
    speakFarmerText(text, language);
    setTimeout(() => setSpeaking(false), 11000);
  };

  return (
    <div className="space-y-5">
      {/* Input Bar synced with active State / District / Crop */}
      <div className="bg-white border border-cream-200 rounded-xl p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-sm">
          <label className="space-y-1">
            <span className="text-xs text-ink-700 font-semibold">{language === 'mr' ? 'राज्य' : language === 'kn' ? 'ರಾಜ್ಯ' : 'State / UT'}</span>
            <select
              value={stateName}
              onChange={(e) => {
                const nextSt = e.target.value;
                setStateName(nextSt);
                const nextDist = getDistrictsForState(nextSt)[0]?.name || '';
                setDistrict(nextDist);
                onSharedStateChange?.(nextSt);
              }}
              className="w-full min-h-[46px] px-3 bg-white border border-cream-300 rounded-xl font-medium"
            >
              {ALL_STATE_NAMES.map((st) => (
                <option key={st} value={st}>{st}{availableStates.includes(st) ? ' ●' : ''}</option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-xs text-ink-700 font-semibold">{language === 'mr' ? 'तुमचा जिल्हा' : language === 'hi' ? 'आपका जिला' : language === 'kn' ? 'ನಿಮ್ಮ ಜಿಲ್ಲೆ' : 'Your District'}</span>
            <select
              value={district}
              onChange={(e) => {
                setDistrict(e.target.value);
                onSharedDistrictChange?.(e.target.value);
              }}
              className="w-full min-h-[46px] px-3 bg-white border border-cream-300 rounded-xl font-medium"
            >
              {districtOptions.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-xs text-ink-700 font-semibold">{language === 'mr' ? 'पीक' : language === 'hi' ? 'फसल' : language === 'kn' ? 'ಬೆಳೆ' : 'Crop'}</span>
            <select
              value={commodity}
              onChange={(e) => {
                setCommodity(e.target.value);
                onSharedCropChange?.(e.target.value);
              }}
              className="w-full min-h-[46px] px-3 bg-white border border-cream-300 rounded-xl font-medium"
            >
              {(commodities.length ? commodities : ['Onion']).map((c) => (
                <option key={c} value={c}>{localizeCropName(c, language)} {language !== 'en' ? `(${c})` : ''}</option>
              ))}
              {!commodities.includes(commodity) && (
                <option value={commodity}>{localizeCropName(commodity, language)} ({commodity})</option>
              )}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-xs text-ink-700 font-semibold">{language === 'mr' ? 'वजन' : language === 'hi' ? 'वज़न' : language === 'kn' ? 'ತೂಕ' : 'Weight'}</span>
            <div className="flex gap-1.5">
              <input type="number" min="0.1" step="any" value={quantity} onChange={(e) => setQuantity(e.target.value)} className="w-full min-h-[46px] px-3 border border-cream-300 rounded-xl font-mono font-semibold" />
              <select value={unit} onChange={(e) => setUnit(e.target.value as QuantityUnit)} className="min-h-[46px] px-2.5 bg-white border border-cream-300 rounded-xl">
                <option value="quintal">qtl</option>
                <option value="kg">kg</option>
                <option value="tonne">t</option>
              </select>
            </div>
          </label>
          <div className="flex items-end">
            <button type="button" disabled={loading} onClick={() => void loadComparison()} className="w-full min-h-[46px] px-5 bg-forest-800 text-cream-50 font-semibold rounded-xl hover:bg-forest-900 cursor-pointer">
              {loading ? 'Comparing…' : copy.compareBtn}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-cream-200 text-sm">
          <div className="grid grid-cols-2 gap-1 p-1 bg-cream-100 rounded-xl">
            <button
              type="button"
              onClick={() => {
                setTripType('one_way');
                void loadComparison({ trip: 'one_way' });
              }}
              className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold cursor-pointer ${
                tripType === 'one_way' ? 'bg-forest-900 text-cream-50' : 'text-ink-700 hover:bg-white'
              }`}
            >
              {oneWayLabel}
            </button>
            <button
              type="button"
              onClick={() => {
                setTripType('round_trip');
                void loadComparison({ trip: 'round_trip' });
              }}
              className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold cursor-pointer ${
                tripType === 'round_trip' ? 'bg-forest-900 text-cream-50' : 'text-ink-700 hover:bg-white'
              }`}
            >
              {roundTripLabel}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="inline-flex items-center gap-1.5 text-ink-600 bg-cream-50 border border-cream-200 rounded-lg px-2.5 py-1.5">
              <Truck className="w-3.5 h-3.5 text-forest-700" />
              {vehicleId === 'auto' ? `Auto best vehicle · ~₹${dieselPrice}/L diesel` : `Custom vehicle · ₹${dieselPrice}/L`}
            </span>
            <button type="button" onClick={() => setShowCostInputs((v) => !v)} className="font-semibold text-forest-800 hover:underline cursor-pointer">
              {showCostInputs ? copy.hideCosts : 'Change vehicle, diesel & costs (optional)'}
            </button>
          </div>
        </div>

        {showCostInputs && (
          <div className="flex flex-wrap gap-4 pt-3 border-t border-cream-200 text-xs">
            <label className="space-y-1 min-w-[240px] flex-1">
              <span className="text-ink-500 font-medium">Override Vehicle (default: Auto Best)</span>
              <select
                value={vehicleId}
                onChange={(e) => {
                  const v = e.target.value;
                  setVehicleId(v);
                  setTransportMode('vehicle');
                  void loadComparison({ veh: v });
                }}
                className="w-full min-h-[38px] px-2.5 bg-white border border-cream-300 rounded-lg"
              >
                <option value="auto">Auto — Best Vehicle for Load</option>
                {AGRI_VEHICLES.map((v) => (
                  <option key={v.id} value={v.id}>{localizeVehicleLabel(v, language)} · {v.maxPayloadQuintals} qtl</option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-ink-500 font-medium">Diesel ₹ / L</span>
              <input
                type="number"
                min="40"
                max="200"
                step="0.5"
                value={dieselPrice}
                onChange={(e) => {
                  setDieselCustomized(true);
                  setDieselPrice(e.target.value);
                }}
                className="block w-28 min-h-[38px] px-2.5 border border-cream-300 rounded-lg font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="text-ink-500 font-medium">Custom ₹ / km</span>
              <input
                type="number"
                min="0"
                value={ratePerKm}
                onChange={(e) => {
                  setRatePerKm(e.target.value);
                  setTransportMode('custom_per_km');
                }}
                className="block w-28 min-h-[38px] px-2.5 border border-cream-300 rounded-lg font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="text-ink-500 font-medium">Mandi Fee %</span>
              <input type="number" min="0" step="0.5" value={commissionPct} onChange={(e) => setCommissionPct(e.target.value)} className="block w-28 min-h-[38px] px-2.5 border border-cream-300 rounded-lg font-mono" />
            </label>
          </div>
        )}
      </div>

      {error && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-3">{error}</div>}

      {result && (
        <>
          {/* #1 Best Market Winner Banner with Separate Go-Only & Round-Trip Net */}
          {bestMarket && (
            <div className="bg-forest-900 text-cream-50 rounded-2xl p-6 space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="inline-flex flex-wrap items-center gap-2 text-xs font-semibold text-gold-300">
                    <span className="inline-flex items-center gap-1"><Award className="w-4 h-4" /> #1 {copy.bestNetBadge} · {result.quantityQuintals} qtl</span>
                    {bestMarket.selectedVehicle && (
                      <span className="inline-flex items-center gap-1 bg-white/15 text-cream-50 px-2 py-0.5 rounded-lg">
                        <Truck className="w-3.5 h-3.5 text-gold-300" />
                        {bestMarket.selectedVehicle.tripsRequired}× {localizeVehicleLabel(bestMarket.selectedVehicle.vehicle, language, true)}
                      </span>
                    )}
                  </div>
                  <div className="text-2xl font-semibold tracking-tight">
                    {bestMarket.market} <span className="text-sm font-normal text-cream-200">· {bestMarket.district}{bestMarket.state ? `, ${bestMarket.state}` : ''}</span>
                  </div>
                  <div className="text-xs text-cream-200 flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span>Modal {formatInr(bestMarket.modalPriceInr)}/qtl</span>
                    {bestMarket.distanceKm !== null && <span>· Go {bestMarket.distanceKm} km + Return {bestMarket.returnDistanceKm} km</span>}
                    {bestMarket.selectedVehicle && (
                      <span className="inline-flex items-center gap-1 text-gold-300 font-mono">
                        · <Fuel className="w-3.5 h-3.5" />
                        {bestMarket.selectedVehicle.goFuelLitres.toFixed(1)} L go + {bestMarket.selectedVehicle.returnFuelLitres.toFixed(1)} L return = {(bestMarket.selectedVehicle.goFuelLitres + bestMarket.selectedVehicle.returnFuelLitres).toFixed(1)} L diesel
                      </span>
                    )}
                    {bestLeadInr !== null && bestLeadInr > 0 && <span>· +{formatInr(bestLeadInr)} {copy.extraVsSecond}</span>}
                  </div>
                </div>

                {canSpeak() && (
                  <button
                    type="button"
                    onClick={handleSpeakWinner}
                    className="inline-flex items-center gap-1.5 min-h-[44px] px-4 bg-gold-500 text-forest-950 text-xs font-semibold rounded-xl hover:bg-gold-300 cursor-pointer shrink-0 self-start"
                  >
                    {speaking ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                    {speaking ? copy.stopBtn : copy.listenBtn}
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-white/15 pt-4">
                <div className={`rounded-xl p-3.5 border ${tripType === 'one_way' ? 'bg-white/15 border-gold-300' : 'bg-white/5 border-white/15'}`}>
                  <div className="text-xs text-cream-200">{oneWayLabel} · {bestMarket.distanceKm ?? '—'} km · Transport −{formatInr(bestMarket.oneWayTransportCost ?? 0)}</div>
                  <div className="text-2xl font-mono font-bold text-gold-300 tabular-nums mt-0.5">{formatInr(bestMarket.oneWayNetRevenue)}</div>
                  <div className="text-[11px] font-mono text-cream-100">₹{(bestMarket.oneWayNetPricePerQuintal / 100).toFixed(1)}{copy.perKg} · {formatInr(bestMarket.oneWayNetPricePerQuintal)}/qtl</div>
                </div>
                <div className={`rounded-xl p-3.5 border ${tripType === 'round_trip' ? 'bg-white/15 border-gold-300' : 'bg-white/5 border-white/15'}`}>
                  <div className="text-xs text-cream-200">{roundTripLabel} · {bestMarket.roundTripDistanceKm ?? '—'} km · Go −{formatInr(bestMarket.oneWayTransportCost ?? 0)} + Ret −{formatInr(bestMarket.returnTransportCost ?? 0)}</div>
                  <div className="text-2xl font-mono font-bold text-gold-300 tabular-nums mt-0.5">{formatInr(bestMarket.roundTripNetRevenue)}</div>
                  <div className="text-[11px] font-mono text-cream-100">₹{(bestMarket.roundTripNetPricePerQuintal / 100).toFixed(1)}{copy.perKg} · {formatInr(bestMarket.roundTripNetPricePerQuintal)}/qtl</div>
                </div>
              </div>
            </div>
          )}

          {/* Top 3 Market Cards with Separate Go/Return Costs & Best Vehicle */}
          {result.comparisons.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {result.comparisons.slice(0, 3).map((m) => {
                const keepPct = m.grossRevenue > 0 ? Math.max(5, Math.min(100, Math.round((m.netRevenue / m.grossRevenue) * 100))) : 80;
                return (
                  <button
                    key={m.observationId}
                    type="button"
                    onClick={() => setSelected(m)}
                    className={`text-left rounded-xl p-4 border transition-colors cursor-pointer space-y-3 ${
                      m.isBestNetRevenue ? 'bg-forest-50 border-forest-600/60' : 'bg-white border-cream-200 hover:border-forest-600/30'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-mono text-ink-500">#{m.rank} · {m.district}</div>
                        <div className="text-base font-semibold text-forest-950 leading-snug">{m.market}</div>
                      </div>
                      {m.isBestNetRevenue && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase text-forest-900 bg-gold-100 border border-gold-500/40 px-2 py-0.5 rounded shrink-0">
                          <Award className="w-3 h-3 text-gold-600" />
                          {copy.bestNetBadge}
                        </span>
                      )}
                    </div>

                    {m.selectedVehicle && (
                      <div className="text-[11px] font-medium text-forest-800 inline-flex items-center gap-1">
                        <Truck className="w-3.5 h-3.5" />
                        {m.selectedVehicle.tripsRequired}× {localizeVehicleLabel(m.selectedVehicle.vehicle, language, true)} ({m.selectedVehicle.loadFactorPct}%)
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="bg-white/80 border border-cream-200 rounded-lg p-2">
                        <div className="text-[10px] text-ink-500">{oneWayLabel}</div>
                        <div className="font-mono font-semibold text-forest-950 tabular-nums">{formatInr(m.oneWayNetRevenue)}</div>
                        <div className="text-[10px] font-mono text-red-700">{m.distanceKm}km · −{formatInr(m.oneWayTransportCost ?? 0)}</div>
                      </div>
                      <div className="bg-white/80 border border-cream-200 rounded-lg p-2">
                        <div className="text-[10px] text-ink-500">{roundTripLabel}</div>
                        <div className="font-mono font-semibold text-forest-950 tabular-nums">{formatInr(m.roundTripNetRevenue)}</div>
                        <div className="text-[10px] font-mono text-red-700">Ret −{formatInr(m.returnTransportCost ?? 0)}</div>
                      </div>
                    </div>

                    <div className="h-2 rounded-full bg-cream-200 overflow-hidden flex">
                      <div className="h-full bg-forest-700" style={{ width: `${keepPct}%` }} />
                      <div className="h-full bg-gold-500" style={{ width: `${100 - keepPct}%` }} />
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* Chart + Selected Detail */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-8 bg-white border border-cream-200 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-forest-950">
                {language === 'mr' ? 'जाणे फक्त विरुद्ध जाणे+येणे निव्वळ दर (₹/क्विं)' : 'One-Way Net vs Round-Trip Net (₹/quintal)'}
              </h3>
              <p className="text-xs text-ink-500 mb-3">{result.distanceNotice}</p>
              {chartData.length === 0 ? (
                <div className="py-12 text-center text-xs text-ink-500">{copy.noPricesTitle}</div>
              ) : (
                <ResponsiveContainer width="100%" height={260}>
                  <BarChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 16 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5DEC9" />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#4A554A' }} interval={0} angle={-18} textAnchor="end" height={48} />
                    <YAxis tick={{ fontSize: 11, fill: '#4A554A' }} tickFormatter={(v) => `₹${v}`} />
                    <Tooltip formatter={(val) => `${formatInr(Number(val))}/qtl`} />
                    <Bar dataKey="oneWayNet" name={`${oneWayLabel} / qtl`} fill="#1E4D2B" radius={[4, 4, 0, 0]}>
                      {chartData.map((entry, idx) => (
                        <Cell key={`cell-${idx}`} fill={entry.isBest ? '#14532D' : '#6A8E76'} />
                      ))}
                    </Bar>
                    <Bar dataKey="roundTripNet" name={`${roundTripLabel} / qtl`} fill="#C48F2D" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>

            <div className={`lg:col-span-4 rounded-xl p-5 space-y-3 border ${selected?.isBestNetRevenue ? 'bg-forest-50 border-forest-600/50' : 'bg-white border-cream-200'}`}>
              <h3 className="text-sm font-semibold text-forest-950">
                {language === 'mr' ? 'निवडलेला बाजार तपशील' : 'Selected Market Detail'}
              </h3>
              {selected ? (
                <div className="space-y-3 text-xs">
                  <div>
                    <div className="text-base font-semibold text-forest-950">{selected.market}</div>
                    <div className="text-ink-500">{selected.district} · {selected.observationDate}</div>
                    {selected.selectedVehicle && (
                      <div className="text-forest-800 font-medium mt-1">
                        {selected.selectedVehicle.tripsRequired}× {localizeVehicleLabel(selected.selectedVehicle.vehicle, language)} ({selected.selectedVehicle.loadFactorPct}%)
                      </div>
                    )}
                  </div>
                  <div className="space-y-1.5 border-t border-b border-cream-200 py-2.5 font-mono tabular-nums">
                    <div className="flex justify-between"><span className="font-sans text-ink-600">{oneWayLabel} ({selected.distanceKm ?? '—'} km)</span><span className="text-red-700">−{formatInr(selected.oneWayTransportCost ?? 0)}</span></div>
                    <div className="flex justify-between"><span className="font-sans text-ink-600">{returnLabel} ({selected.returnDistanceKm ?? '—'} km)</span><span className="text-red-700">−{formatInr(selected.returnTransportCost ?? 0)}</span></div>
                    <div className="flex justify-between"><span className="font-sans text-ink-600">Mandi & Hamali</span><span className="text-red-700">−{formatInr(selected.nonTransportExpenses)}</span></div>
                    <div className="flex justify-between font-semibold text-forest-950 pt-1 border-t border-cream-200">
                      <span className="font-sans">{copy.youKeep} ({oneWayLabel})</span><span>{formatInr(selected.oneWayNetRevenue)}</span>
                    </div>
                    <div className="flex justify-between font-semibold text-forest-950">
                      <span className="font-sans">{copy.youKeep} ({roundTripLabel})</span><span>{formatInr(selected.roundTripNetRevenue)}</span>
                    </div>
                  </div>
                  {selected.warnings.length > 0 && (
                    <ul className="text-[11px] text-ink-600 space-y-1 list-disc list-inside">
                      {selected.warnings.slice(0, 3).map((w) => <li key={w}>{w}</li>)}
                    </ul>
                  )}
                </div>
              ) : (
                <p className="text-xs text-ink-500">Tap any market card or row to see deductions.</p>
              )}
            </div>
          </div>

          {/* Full Detailed Table with Separate Go & Return Columns */}
          <div className="bg-white border border-cream-200 rounded-xl overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[920px]">
              <thead className="bg-cream-50 border-b border-cream-200 text-ink-500">
                <tr>
                  <th className="px-3 py-3 font-medium">Rank</th>
                  <th className="px-3 py-3 font-medium">Market / Best Vehicle</th>
                  <th className="px-3 py-3 font-medium text-right">{copy.usualLabel}</th>
                  <th className="px-3 py-3 font-medium text-right">{oneWayLabel}<br /><span className="text-[10px] font-normal">Dist · Cost</span></th>
                  <th className="px-3 py-3 font-medium text-right">{returnLabel}<br /><span className="text-[10px] font-normal">Dist · Cost</span></th>
                  <th className={`px-3 py-3 font-medium text-right ${tripType === 'one_way' ? 'text-forest-950 font-semibold' : ''}`}>{copy.youKeep}<br /><span className="text-[10px] font-normal">{oneWayLabel}</span></th>
                  <th className={`px-3 py-3 font-medium text-right ${tripType === 'round_trip' ? 'text-forest-950 font-semibold' : ''}`}>{copy.youKeep}<br /><span className="text-[10px] font-normal">{roundTripLabel}</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-cream-200">
                {result.comparisons.map((row) => {
                  const isSelected = selected?.observationId === row.observationId;
                  return (
                    <tr
                      key={row.observationId}
                      onClick={() => setSelected(row)}
                      className={`cursor-pointer transition-colors ${
                        row.isBestNetRevenue
                          ? 'bg-forest-50 hover:bg-forest-100/70'
                          : isSelected
                            ? 'bg-cream-100/80'
                            : 'hover:bg-cream-50'
                      }`}
                    >
                      <td className="px-3 py-3 font-mono font-semibold text-forest-950">
                        <span className="inline-flex items-center gap-1">
                          {row.isBestNetRevenue && <Award className="w-3.5 h-3.5 text-gold-600" />}
                          #{row.rank}
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        <div className="font-medium text-forest-950 flex flex-wrap items-center gap-1.5">
                          <span>{row.market}</span>
                          <span className="font-normal text-ink-500">({row.district})</span>
                          {row.isBestNetRevenue && (
                            <span className="text-[10px] font-semibold uppercase tracking-wide text-forest-900 bg-gold-100 border border-gold-500/40 px-1.5 py-0.5 rounded">
                              {copy.bestNetBadge}
                            </span>
                          )}
                        </div>
                        {row.selectedVehicle && (
                          <div className="text-[11px] text-forest-800 mt-0.5">
                            {row.selectedVehicle.tripsRequired}× {localizeVehicleLabel(row.selectedVehicle.vehicle, language, true)}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums">{formatInr(row.modalPriceInr)}</td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums">
                        <div>{row.distanceKm !== null ? `${row.distanceKm} km` : '—'}</div>
                        <div className="text-[11px] text-red-700">−{formatInr(row.oneWayTransportCost ?? 0)}</div>
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums">
                        <div>{row.returnDistanceKm !== null ? `${row.returnDistanceKm} km` : '—'}</div>
                        <div className="text-[11px] text-red-700">−{formatInr(row.returnTransportCost ?? 0)}</div>
                      </td>
                      <td className={`px-3 py-3 text-right font-mono tabular-nums ${tripType === 'one_way' ? 'font-bold text-forest-950 text-sm' : 'text-ink-700'}`}>
                        {formatInr(row.oneWayNetRevenue)}
                      </td>
                      <td className={`px-3 py-3 text-right font-mono tabular-nums ${tripType === 'round_trip' ? 'font-bold text-forest-950 text-sm' : 'text-ink-700'}`}>
                        {formatInr(row.roundTripNetRevenue)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

interface AnalyticsTabProps {
  commodities: string[];
  districts: string[];
  defaultCommodity?: string;
  language?: LanguageCode;
}

export function AnalyticsTab({ commodities, districts, defaultCommodity, language = 'en' }: AnalyticsTabProps) {
  const copy = MARKET_UI_COPY[language];
  const [commodity, setCommodity] = useState(defaultCommodity || commodities[0] || 'Onion');
  const [district, setDistrict] = useState('all');
  const [window, setWindow] = useState<'7d' | '30d' | '90d' | 'all'>('30d');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [data, setData] = useState<MarketHistoryAnalytics | null>(null);

  useEffect(() => {
    if (defaultCommodity) setCommodity(defaultCommodity);
  }, [defaultCommodity]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    const qs = new URLSearchParams({ window });
    if (district !== 'all') qs.set('district', district);
    fetch(`/api/market/v2/analytics/${encodeURIComponent(commodity)}?${qs}`)
      .then((r) => r.json())
      .then((json) => {
        if (!active) return;
        if (!json.success) {
          setError(json.error || 'Failed to load historical analytics.');
          return;
        }
        setData(json.analytics as MarketHistoryAnalytics);
      })
      .catch(() => active && setError('Network error loading analytics.'))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [commodity, district, window]);

  const trendUp = (data?.priceChangePercent ?? 0) > 0;
  const trendDown = (data?.priceChangePercent ?? 0) < 0;

  return (
    <div className="space-y-5">
      <div className="bg-white border border-cream-200 rounded-xl p-5 flex flex-wrap items-end justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-end gap-3">
          <label className="space-y-1">
            <span className="text-ink-700 font-semibold">{language === 'mr' ? 'पीक' : language === 'hi' ? 'फसल' : 'Crop'}</span>
            <select value={commodity} onChange={(e) => setCommodity(e.target.value)} className="min-h-[44px] px-3 bg-white border border-cream-300 rounded-xl text-sm font-medium">
              {(commodities.length ? commodities : ['Onion']).map((c) => (
                <option key={c} value={c}>{localizeCropName(c, language)} {language !== 'en' ? `(${c})` : ''}</option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-ink-700 font-semibold">{language === 'mr' ? 'जिल्हा' : language === 'hi' ? 'जिला' : 'District'}</span>
            <select value={district} onChange={(e) => setDistrict(e.target.value)} className="min-h-[44px] px-3 bg-white border border-cream-300 rounded-xl text-sm font-medium">
              <option value="all">{language === 'mr' ? 'सर्व जिल्हे' : language === 'hi' ? 'सभी जिले' : 'All Districts'}</option>
              {districts.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </label>
        </div>

        <div className="flex items-center gap-1 p-1 bg-cream-100 rounded-xl">
          {(['7d', '30d', '90d', 'all'] as const).map((w) => (
            <button
              key={w}
              type="button"
              onClick={() => setWindow(w)}
              className={`min-h-[38px] px-3.5 rounded-lg font-medium cursor-pointer ${window === w ? 'bg-white text-forest-950 shadow-sm' : 'text-ink-500'}`}
            >
              {w === 'all' ? 'All' : w.toUpperCase()}
            </button>
          ))}
        </div>
      </div>

      {error && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-3">{error}</div>}
      {loading && <div className="text-xs text-ink-500">Loading historical rates…</div>}

      {data && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-cream-200 rounded-xl p-4">
              <div className="text-xs text-ink-500">{copy.usualLabel}</div>
              <div className="text-xl font-mono font-semibold text-forest-950 tabular-nums mt-1">
                {data.latestModalAvg !== null ? `${formatInr(data.latestModalAvg)}` : '—'}
              </div>
              {data.latestModalAvg !== null && (
                <div className="text-xs text-ink-500 mt-0.5 font-mono">₹{(data.latestModalAvg / 100).toFixed(1)} {copy.perKg}</div>
              )}
            </div>
            <div className="bg-white border border-cream-200 rounded-xl p-4">
              <div className="text-xs text-ink-500">{language === 'mr' ? 'भाव बदल' : language === 'hi' ? 'भाव बदलाव' : 'Price Trend'}</div>
              <div className={`text-xl font-mono font-semibold tabular-nums mt-1 flex items-center gap-1.5 ${trendUp ? 'text-forest-800' : trendDown ? 'text-red-700' : 'text-ink-700'}`}>
                {trendUp && <TrendingUp className="w-5 h-5" />}
                {trendDown && <TrendingDown className="w-5 h-5" />}
                {data.priceChangePercent !== null ? `${data.priceChangePercent > 0 ? '+' : ''}${data.priceChangePercent}%` : '—'}
              </div>
            </div>
            <div className="bg-white border border-cream-200 rounded-xl p-4">
              <div className="text-xs text-ink-500">{copy.lowLabel} – {copy.highLabel}</div>
              <div className="text-lg font-mono font-semibold text-ink-900 tabular-nums mt-1">
                {data.periodLow !== null && data.periodHigh !== null ? `${formatInr(data.periodLow)} – ${formatInr(data.periodHigh)}` : '—'}
              </div>
            </div>
            <div className="bg-white border border-cream-200 rounded-xl p-4">
              <div className="text-xs text-ink-500">{language === 'mr' ? 'नोंदवलेले दिवस' : language === 'hi' ? 'दर्ज दिन' : 'Reported Days'}</div>
              <div className="text-xl font-mono font-semibold text-gold-700 tabular-nums mt-1">
                {data.dataPointsCount}
              </div>
            </div>
          </div>

          <div className="bg-white border border-cream-200 rounded-xl p-5 space-y-3">
            <div>
              <h3 className="text-sm font-semibold text-forest-950">
                {language === 'mr' ? 'भावातील चढ-उतार (₹/क्विंटल)' : language === 'hi' ? 'भाव का उतार-चढ़ाव (₹/क्विंटल)' : 'Daily Price Movement (₹/quintal)'}
              </h3>
              <p className="text-xs text-ink-500">{data.gapsNote}</p>
            </div>
            {data.series.length < 2 ? (
              <div className="py-8 text-center text-xs text-ink-600 space-y-1.5">
                <div className="text-sm font-semibold text-forest-950">
                  {data.series.length === 1
                    ? `${data.series[0].date}: ${formatInr(data.series[0].modalAvg)}/qtl (₹${(data.series[0].modalAvg / 100).toFixed(1)}/kg) across ${data.series[0].observationCount} markets`
                    : 'No historical reports yet for this filter'}
                </div>
                <p className="max-w-lg mx-auto">
                  {language === 'mr'
                    ? 'अधिक दिवसांचे भाव जमा झाल्यावर येथे आलेख दिसेल. आम्ही कधीही खोटे आकडे दाखवत नाही.'
                    : language === 'hi'
                      ? 'और दिनों के भाव आने पर यहाँ लाइन ग्राफ़ दिखेगा। हम कभी नकली आँकड़े नहीं दिखाते।'
                      : 'As daily government reports accumulate, the trend line and 7-day average appear here automatically. We never invent missing days.'}
                </p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={260}>
                <LineChart data={data.series} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5DEC9" />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#4A554A' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#4A554A' }} tickFormatter={(v) => `₹${v}`} />
                  <Tooltip formatter={(val) => `${formatInr(Number(val))}/qtl`} />
                  <Line type="monotone" dataKey="modalAvg" name="Usual Rate" stroke="#1E4D2B" strokeWidth={2.5} dot={{ r: 3 }} />
                  <Line type="monotone" dataKey="sma7" name="7-Day Avg" stroke="#C48F2D" strokeWidth={1.5} strokeDasharray="4 4" dot={false} />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>

          {data.seasonalPatterns.length > 0 && (
            <div className="bg-white border border-cream-200 rounded-xl overflow-x-auto">
              <table className="w-full text-left text-xs min-w-[420px]">
                <thead className="bg-cream-50 border-b border-cream-200 text-ink-500">
                  <tr>
                    <th className="px-4 py-3 font-medium">Month</th>
                    <th className="px-4 py-3 font-medium text-right">{copy.usualLabel} (₹/qtl)</th>
                    <th className="px-4 py-3 font-medium text-right">Reports</th>
                    <th className="px-4 py-3 font-medium text-right">Arrivals</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-cream-200">
                  {data.seasonalPatterns.map((s) => (
                    <tr key={s.month}>
                      <td className="px-4 py-2.5 font-medium text-forest-950">{s.monthLabel}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatInr(s.avgModalPrice)}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">{s.observationCount}</td>
                      <td className="px-4 py-2.5 text-right text-ink-400">Not provided by API</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
