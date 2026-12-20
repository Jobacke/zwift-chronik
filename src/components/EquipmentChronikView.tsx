import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  ArrowLeftRight,
  Calendar,
  ChevronRight,
  Gauge,
  History,
  ShieldCheck,
  Wrench,
  X,
} from 'lucide-react';
import { EnrichedRide } from '../types/chronik';
import { fmtDec1, fmtDec2, fmtDuration, fmtInt } from '../utils/chronikMath';
import {
  ActivityEquipmentRecord,
  buildHardwareMilestones,
  buildMaintenanceRadar,
  buildMonthlyComponentSeries,
  COMPONENT_CATEGORY_META,
  ComponentCategoryKey,
  ComponentChronikStat,
  computeComponentStats,
  computeEquipmentComparisons,
  EquipmentComparison,
} from '../utils/equipmentChronik';

interface Props {
  rides: EnrichedRide[];
  allRides: EnrichedRide[];
  equipmentOverrides?: Record<string, ActivityEquipmentRecord>;
  onSelectRide: (ride: EnrichedRide) => void;
}

const CHART_PALETTE = ['#fc4c02', '#22d3ee', '#10b981', '#f59e0b', '#f43f5e', '#a855f7', '#84cc16'];

function formatDateDE(ymd: string): string {
  if (!ymd || ymd.length < 10) return '–';
  const [y, m, d] = ymd.split('-');
  return `${d}.${m}.${y}`;
}

export const EquipmentChronikView: React.FC<Props> = ({
  rides,
  allRides,
  equipmentOverrides,
  onSelectRide,
}) => {
  const [categoryFilter, setCategoryFilter] = useState<'all' | ComponentCategoryKey>('all');
  const [selectedComponentId, setSelectedComponentId] = useState<string | null>(null);
  const [activeDuelId, setActiveDuelId] = useState<EquipmentComparison['id']>('powerMeter');
  const [chartCategory, setChartCategory] = useState<ComponentCategoryKey>('bike');
  const [chartMetric, setChartMetric] = useState<'hours' | 'distanceKm' | 'revolutions' | 'kilojoules'>('hours');
  const [useAllHistoryForMaintenance, setUseAllHistoryForMaintenance] = useState(true);

  const componentStats = useMemo(
    () => computeComponentStats(rides, equipmentOverrides),
    [rides, equipmentOverrides]
  );

  const allTimeStats = useMemo(
    () => computeComponentStats(allRides, equipmentOverrides),
    [allRides, equipmentOverrides]
  );

  const filteredComponents = useMemo(() => {
    if (categoryFilter === 'all') return componentStats;
    return componentStats.filter((c) => c.category === categoryFilter);
  }, [componentStats, categoryFilter]);

  const selectedComponent: ComponentChronikStat | null = useMemo(
    () => componentStats.find((c) => c.id === selectedComponentId) || null,
    [componentStats, selectedComponentId]
  );

  const comparisons = useMemo(
    () => computeEquipmentComparisons(rides, equipmentOverrides),
    [rides, equipmentOverrides]
  );

  const activeDuel = useMemo(
    () => comparisons.find((c) => c.id === activeDuelId) || comparisons[0],
    [comparisons, activeDuelId]
  );

  const monthlySeries = useMemo(
    () => buildMonthlyComponentSeries(rides, chartCategory, chartMetric, equipmentOverrides),
    [rides, chartCategory, chartMetric, equipmentOverrides]
  );

  const milestones = useMemo(
    () => buildHardwareMilestones(allRides, equipmentOverrides),
    [allRides, equipmentOverrides]
  );

  const maintenanceItems = useMemo(
    () => buildMaintenanceRadar(useAllHistoryForMaintenance ? allTimeStats : componentStats),
    [useAllHistoryForMaintenance, allTimeStats, componentStats]
  );

  const categoryCounts = useMemo(() => {
    const counts: Partial<Record<ComponentCategoryKey, number>> = {};
    for (const c of componentStats) {
      counts[c.category] = (counts[c.category] || 0) + 1;
    }
    return counts;
  }, [componentStats]);

  const metricLabel =
    chartMetric === 'hours'
      ? 'Stunden (h)'
      : chartMetric === 'distanceKm'
        ? 'Distanz (km)'
        : chartMetric === 'revolutions'
          ? 'Kurbelumdrehungen (Tsd.)'
          : 'Arbeit (kJ)';

  const renderDelta = (left: number | null, right: number | null, unit: string, decimals = 1, invertBetter = false) => {
    if (left === null || right === null) return null;
    const diff = right - left;
    if (Math.abs(diff) < 0.005) return <span className="text-[11px] text-slate-500">±0 {unit}</span>;
    const sign = diff > 0 ? '+' : '';
    const good = invertBetter ? diff < 0 : diff > 0;
    return (
      <span
        className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold num ${
          good ? 'bg-emerald-500/15 text-emerald-300' : 'bg-amber-500/15 text-amber-300'
        }`}
      >
        {sign}
        {diff.toFixed(decimals).replace('.', ',')} {unit}
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* 1. Komponenten-Steckbriefe & Laufleistung */}
      <section className="card p-4 sm:p-5 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <Wrench className="h-4 w-4 text-strava-400" />
              <h2 className="text-base font-bold text-white">Komponenten-Steckbriefe &amp; Laufleistung</h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-400">
              Alle im gewählten Zeitraum eingesetzten Bike-Komponenten · Klick auf eine Karte öffnet die zugehörigen Fahrten
            </p>
          </div>
          <span className="rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] font-semibold text-slate-300 num self-start sm:self-auto">
            {filteredComponents.length} Komponenten · {rides.length} Fahrten
          </span>
        </div>

        {/* Kategorie-Filter-Pills */}
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
              categoryFilter === 'all'
                ? 'border-strava-400/50 bg-strava-500/20 text-orange-100'
                : 'border-white/[0.08] bg-white/[0.03] text-slate-400 hover:bg-white/[0.07] hover:text-slate-200'
            }`}
          >
            Alle ({componentStats.length})
          </button>
          {(Object.keys(COMPONENT_CATEGORY_META) as ComponentCategoryKey[]).map((cat) => {
            const count = categoryCounts[cat] || 0;
            if (count === 0) return null;
            const meta = COMPONENT_CATEGORY_META[cat];
            const active = categoryFilter === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? 'border-strava-400/50 bg-strava-500/20 text-orange-100'
                    : 'border-white/[0.08] bg-white/[0.03] text-slate-400 hover:bg-white/[0.07] hover:text-slate-200'
                }`}
              >
                {meta.shortLabel} ({count})
              </button>
            );
          })}
        </div>

        {/* Komponenten-Karten Grid */}
        {filteredComponents.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-500">
            Keine Fahrten im gewählten Zeitraum für diese Kategorie.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {filteredComponents.map((comp) => {
              const isSelected = comp.id === selectedComponentId;
              const hours = comp.totalMovingTimeSec / 3600;
              return (
                <button
                  key={comp.id}
                  type="button"
                  onClick={() => setSelectedComponentId(isSelected ? null : comp.id)}
                  className={`group text-left rounded-2xl border p-4 transition ${
                    isSelected
                      ? 'border-strava-400/60 bg-strava-500/10 ring-1 ring-strava-400/30'
                      : 'border-white/[0.08] bg-black/25 hover:border-white/20 hover:bg-white/[0.04]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className="rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider"
                          style={{ backgroundColor: `${comp.color}22`, color: comp.color }}
                        >
                          {comp.categoryLabel}
                        </span>
                        <span
                          className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                            comp.isCurrentlyActive
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-slate-500/20 text-slate-400'
                          }`}
                        >
                          {comp.isCurrentlyActive ? 'Aktiv' : 'Historisch'}
                        </span>
                      </div>
                      <h3 className="mt-1.5 truncate text-sm font-bold text-white group-hover:text-orange-200">
                        {comp.name}
                      </h3>
                    </div>
                    <ChevronRight
                      className={`h-4 w-4 shrink-0 text-slate-500 transition ${
                        isSelected ? 'rotate-90 text-strava-400' : 'group-hover:translate-x-0.5 group-hover:text-slate-300'
                      }`}
                    />
                  </div>

                  {/* Kern-KPIs */}
                  <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
                    <div className="rounded-xl border border-white/[0.06] bg-white/[0.03] px-2.5 py-2">
                      <span className="block text-[10px] text-slate-400">Distanz [M]</span>
                      <span className="num font-bold text-white">{fmtDec1(comp.totalDistanceKm)} km</span>
                    </div>
                    <div className="rounded-xl border border-white/[0.06] bg-white/[0.03] px-2.5 py-2">
                      <span className="block text-[10px] text-slate-400">Betrieb [M]</span>
                      <span className="num font-bold text-cyan-300">{fmtDec1(hours)} h</span>
                    </div>
                    <div className="rounded-xl border border-white/[0.06] bg-white/[0.03] px-2.5 py-2">
                      <span className="block text-[10px] text-slate-400">Fahrten [M]</span>
                      <span className="num font-bold text-amber-300">{fmtInt(comp.ridesCount)}</span>
                    </div>
                  </div>

                  {/* Sekundäre Kennzahlen */}
                  <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400 num">
                    {comp.totalRevolutions > 0 && (
                      <span>{fmtInt(Math.round(comp.totalRevolutions / 1000))} Tsd. Umdr. [B]</span>
                    )}
                    {comp.avgWatts !== null && <span>Ø {fmtInt(comp.avgWatts)} W</span>}
                    {comp.avgHr !== null && <span>Ø {fmtInt(comp.avgHr)} bpm</span>}
                    {comp.avgWattsPerBpm !== null && <span>{fmtDec2(comp.avgWattsPerBpm)} W/bpm</span>}
                  </div>

                  <div className="mt-2 flex items-center justify-between border-t border-white/[0.06] pt-2 text-[10px] text-slate-500">
                    <span>
                      {formatDateDE(comp.firstDateKey)} – {formatDateDE(comp.lastDateKey)}
                    </span>
                    <span>
                      {comp.indoorCount > 0 && comp.outdoorCount > 0
                        ? `${comp.indoorCount} In · ${comp.outdoorCount} Out`
                        : comp.indoorCount > 0
                          ? 'Indoor'
                          : 'Outdoor'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* Drilldown für ausgewählte Komponente */}
        {selectedComponent && (
          <div className="rounded-2xl border border-strava-400/35 bg-black/35 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-strava-400">
                  Fahrten-Chronik · {selectedComponent.categoryLabel}
                </span>
                <h3 className="text-sm font-bold text-white">
                  {selectedComponent.name} ({selectedComponent.ridesCount} Einheiten ·{' '}
                  {fmtInt(selectedComponent.totalRevolutions)} Kurbelumdrehungen ·{' '}
                  {fmtInt(selectedComponent.totalKilojoules)} kJ)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedComponentId(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
                aria-label="Detail schließen"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {selectedComponent.rides.slice(0, 9).map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => onSelectRide(r)}
                  className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-white/[0.03] px-3 py-2 text-left text-xs transition hover:border-white/20 hover:bg-white/[0.06]"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-white">{r.name}</p>
                    <p className="text-[11px] text-slate-400 num">
                      {formatDateDE(r.dateKey)} · {fmtDuration(r.movingTimeSec)} · {fmtDec1(r.distanceKm)} km
                    </p>
                  </div>
                  <div className="shrink-0 text-right num">
                    {r.avgWatts !== null && <p className="font-bold text-amber-300">{fmtInt(r.avgWatts)} W</p>}
                    {r.avgHr !== null && <p className="text-[11px] text-rose-300">{fmtInt(r.avgHr)} bpm</p>}
                  </div>
                </button>
              ))}
            </div>
            {selectedComponent.rides.length > 9 && (
              <p className="text-[11px] text-slate-500">
                Neueste 9 von {selectedComponent.rides.length} Einheiten angezeigt · Klick öffnet alle Kennzahlen.
              </p>
            )}
          </div>
        )}
      </section>

      {/* 2. Direkt-Duell: Sensor- & Hardware-Vergleich */}
      <section className="card p-4 sm:p-5 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <ArrowLeftRight className="h-4 w-4 text-cyan-400" />
              <h2 className="text-base font-bold text-white">Direkt-Duell: Sensor- &amp; Hardware-Vergleich</h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-400">
              Objektiver Vorher/Nachher-Vergleich deiner Hardware-Wechsel (zeitgewichtete Durchschnitte [B])
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {comparisons.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setActiveDuelId(c.id)}
                className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                  activeDuel.id === c.id
                    ? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-100'
                    : 'border-white/[0.08] bg-white/[0.03] text-slate-400 hover:bg-white/[0.07] hover:text-slate-200'
                }`}
              >
                {c.id === 'powerMeter'
                  ? 'Wattmesser'
                  : c.id === 'hrSensor'
                    ? 'HF-Sensor'
                    : c.id === 'headwind'
                      ? 'Headwind-Effekt'
                      : 'Indoor vs. Outdoor Rad'}
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-black/25 p-4 space-y-4">
          <div>
            <h3 className="text-sm font-bold text-white">{activeDuel.title}</h3>
            <p className="text-xs text-slate-400">{activeDuel.subtitle}</p>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {[
              { side: activeDuel.left, color: activeDuel.accentLeft, tag: 'Referenz / Vorher' },
              { side: activeDuel.right, color: activeDuel.accentRight, tag: 'Aktuell / Vergleich' },
            ].map(({ side, color, tag }) => (
              <div
                key={side.label}
                className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-4 space-y-3"
                style={{ borderTopWidth: 2, borderTopColor: color }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      {tag}
                    </span>
                    <h4 className="text-sm font-bold text-white">{side.label}</h4>
                    <p className="text-[11px] text-slate-400">{side.subLabel}</p>
                  </div>
                  <span className="rounded-lg bg-white/[0.06] px-2 py-1 text-xs font-bold text-white num">
                    {side.ridesCount} Fahrten
                  </span>
                </div>

                {side.ridesCount === 0 ? (
                  <p className="py-4 text-xs text-slate-500">
                    Noch keine Fahrten im gewählten Zeitraum vorhanden (Zeitraum oben ggf. auf „Alle“ stellen).
                  </p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs num">
                    <div className="rounded-lg bg-black/30 p-2">
                      <span className="block text-[10px] text-slate-400">Ø Leistung [M]</span>
                      <span className="font-bold text-amber-300">
                        {side.avgWatts !== null ? `${fmtInt(side.avgWatts)} W` : '–'}
                      </span>
                    </div>
                    <div className="rounded-lg bg-black/30 p-2">
                      <span className="block text-[10px] text-slate-400">Ø Puls [M]</span>
                      <span className="font-bold text-rose-300">
                        {side.avgHr !== null ? `${fmtInt(side.avgHr)} bpm` : '–'}
                      </span>
                    </div>
                    <div className="rounded-lg bg-black/30 p-2">
                      <span className="block text-[10px] text-slate-400">Effizienz [B]</span>
                      <span className="font-bold text-cyan-300">
                        {side.avgWattsPerBpm !== null ? `${fmtDec2(side.avgWattsPerBpm)} W/bpm` : '–'}
                      </span>
                    </div>
                    <div className="rounded-lg bg-black/30 p-2">
                      <span className="block text-[10px] text-slate-400">Ø Kadenz [M]</span>
                      <span className="font-bold text-white">
                        {side.avgCadence !== null ? `${fmtDec1(side.avgCadence)} rpm` : '–'}
                      </span>
                    </div>
                    <div className="rounded-lg bg-black/30 p-2">
                      <span className="block text-[10px] text-slate-400">Drehmoment [B]</span>
                      <span className="font-bold text-slate-200">
                        {side.avgTorqueNm !== null ? `${fmtDec1(side.avgTorqueNm)} Nm` : '–'}
                      </span>
                    </div>
                    <div className="rounded-lg bg-black/30 p-2">
                      <span className="block text-[10px] text-slate-400">Umfang [M]</span>
                      <span className="font-bold text-emerald-300">
                        {fmtDec1(side.totalHours)} h · {fmtInt(side.totalDistanceKm)} km
                      </span>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>

          {activeDuel.left.ridesCount > 0 && activeDuel.right.ridesCount > 0 && (
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-white/[0.07] bg-black/30 px-3.5 py-2.5 text-xs">
              <span className="font-semibold text-slate-300">Differenz ({activeDuel.right.label} vs. {activeDuel.left.label}):</span>
              <span className="flex items-center gap-1.5 text-slate-400">
                Leistung: {renderDelta(activeDuel.left.avgWatts, activeDuel.right.avgWatts, 'W', 0)}
              </span>
              <span className="flex items-center gap-1.5 text-slate-400">
                Puls: {renderDelta(activeDuel.left.avgHr, activeDuel.right.avgHr, 'bpm', 0, true)}
              </span>
              <span className="flex items-center gap-1.5 text-slate-400">
                Effizienz: {renderDelta(activeDuel.left.avgWattsPerBpm, activeDuel.right.avgWattsPerBpm, 'W/bpm', 2)}
              </span>
              <span className="flex items-center gap-1.5 text-slate-400">
                Kadenz: {renderDelta(activeDuel.left.avgCadence, activeDuel.right.avgCadence, 'rpm', 1)}
              </span>
            </div>
          )}
        </div>
      </section>

      {/* 3. Monatliche Nutzungs-Chronik (Stacked Bar Chart) */}
      <section className="card p-4 sm:p-5 space-y-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-emerald-400" />
              <h2 className="text-base font-bold text-white">Monatliche Komponenten-Chronik</h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-400">
              Verteilung von {metricLabel} nach gewählter Komponenten-Kategorie im Monatsverlauf
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={chartCategory}
              onChange={(e) => setChartCategory(e.target.value as ComponentCategoryKey)}
              className="rounded-xl border border-white/10 bg-black/40 px-3 py-1.5 text-xs font-semibold text-white focus:border-strava-400 focus:outline-none"
              aria-label="Kategorie wählen"
            >
              {(Object.keys(COMPONENT_CATEGORY_META) as ComponentCategoryKey[]).map((k) => (
                <option key={k} value={k}>
                  {COMPONENT_CATEGORY_META[k].plural}
                </option>
              ))}
            </select>
            <select
              value={chartMetric}
              onChange={(e) =>
                setChartMetric(e.target.value as 'hours' | 'distanceKm' | 'revolutions' | 'kilojoules')
              }
              className="rounded-xl border border-white/10 bg-black/40 px-3 py-1.5 text-xs font-semibold text-white focus:border-strava-400 focus:outline-none"
              aria-label="Kennzahl wählen"
            >
              <option value="hours">Betriebsstunden (h)</option>
              <option value="distanceKm">Distanz (km)</option>
              <option value="revolutions">Kurbelumdrehungen (Tsd.)</option>
              <option value="kilojoules">Arbeit (kJ)</option>
            </select>
          </div>
        </div>

        {monthlySeries.data.length === 0 ? (
          <p className="py-10 text-center text-xs text-slate-500">
            Keine Monatsdaten für diese Kategorie im gewählten Zeitraum.
          </p>
        ) : (
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlySeries.data} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                <XAxis dataKey="label" stroke="#94a3b8" fontSize={11} tickLine={false} />
                <YAxis stroke="#94a3b8" fontSize={11} tickLine={false} width={48} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: 'rgba(255,255,255,0.12)',
                    borderRadius: '12px',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                {monthlySeries.seriesNames.map((name, idx) => (
                  <Bar
                    key={name}
                    dataKey={name}
                    stackId="comp"
                    fill={CHART_PALETTE[idx % CHART_PALETTE.length]}
                    radius={idx === monthlySeries.seriesNames.length - 1 ? [4, 4, 0, 0] : [0, 0, 0, 0]}
                  />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* 4. Hardware-Zeitleiste & 5. Verschleiß-/Wartungs-Radar nebeneinander */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Hardware-Zeitleiste */}
        <section className="card p-4 sm:p-5 space-y-4">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-amber-400" />
            <div>
              <h2 className="text-base font-bold text-white">Setup-Evolution &amp; Meilensteine</h2>
              <p className="text-xs text-slate-400">Chronologie deiner Hardware-Upgrades mit realer Laufleistung</p>
            </div>
          </div>

          <ol className="relative space-y-4 border-l border-white/10 pl-5 ml-2">
            {milestones.map((m) => (
              <li key={m.dateKey + m.title} className="relative">
                <span
                  className="absolute -left-[25px] top-1.5 h-3 w-3 rounded-full ring-4 ring-ink-950"
                  style={{ backgroundColor: m.color }}
                />
                <div className="rounded-xl border border-white/[0.07] bg-black/25 p-3 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-300 num">
                      <Calendar className="h-3 w-3 text-slate-400" />
                      {m.dateFormatted}
                    </span>
                    <span
                      className="rounded-md px-1.5 py-0.5 text-[10px] font-bold"
                      style={{ backgroundColor: `${m.color}22`, color: m.color }}
                    >
                      {m.badge}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-white">{m.title}</h3>
                  <p className="text-xs text-slate-400">{m.detail}</p>
                  <div className="pt-1 flex flex-wrap gap-3 text-[11px] text-slate-300 num">
                    <span>
                      <strong className="text-white">{fmtInt(m.ridesAfter)}</strong> Fahrten
                    </span>
                    <span>
                      <strong className="text-cyan-300">{fmtDec1(m.hoursAfter)} h</strong> Betrieb
                    </span>
                    <span>
                      <strong className="text-emerald-300">{fmtInt(m.kmAfter)} km</strong> Distanz
                    </span>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </section>

        {/* Verschleiß- & Wartungs-Radar */}
        <section className="card p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <Gauge className="h-4 w-4 text-emerald-400" />
              <div>
                <h2 className="text-base font-bold text-white">Verschleiß- &amp; Wartungs-Radar [B]</h2>
                <p className="text-xs text-slate-400">
                  Laufleistungs-Orientierung aus gemessenen km, Stunden &amp; Kurbelumdrehungen
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setUseAllHistoryForMaintenance((v) => !v)}
              className="rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] font-semibold text-slate-300 hover:bg-white/[0.08]"
            >
              {useAllHistoryForMaintenance ? 'Basis: Gesamthistorie' : 'Basis: Aktueller Filter'}
            </button>
          </div>

          {maintenanceItems.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">
              Noch keine Laufleistungsdaten für das Wartungs-Radar vorhanden.
            </p>
          ) : (
            <div className="space-y-3">
              {maintenanceItems.map((item) => {
                const isDue = item.percent >= 85;
                return (
                  <div
                    key={item.id}
                    className="rounded-xl border border-white/[0.07] bg-black/25 p-3 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2 text-xs">
                      <div>
                        <span className="font-bold text-white block">{item.componentName}</span>
                        <span className="text-[11px] text-slate-400">{item.taskLabel}</span>
                      </div>
                      <span
                        className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-bold num ${
                          isDue
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                            : 'bg-white/[0.06] text-slate-200'
                        }`}
                      >
                        {item.currentValue} / {item.intervalValue} {item.unit}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-white/[0.07]">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${Math.max(3, Math.min(100, item.percent))}%`,
                          backgroundColor: isDue ? '#f59e0b' : item.color,
                        }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-slate-500 num">
                      <span>{item.secondaryInfo}</span>
                      <span>{Math.round(item.percent)}% des Richtwerts</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="flex items-start gap-2 rounded-xl border border-white/[0.06] bg-white/[0.02] p-2.5 text-[11px] text-slate-400">
            <ShieldCheck className="h-4 w-4 shrink-0 text-cyan-400 mt-0.5" />
            <span>
              <strong className="text-slate-200">Transparenz [B]:</strong> Die Richtwerte dienen als
              Laufleistungs-Orientierung auf Basis deiner real synchronisierten Strava-Daten (inkl. Sync mit
              individuellen Komponenten aus Analytics, sofern Cloud-Sync aktiv ist).
            </span>
          </div>
        </section>
      </div>
    </div>
  );
};
