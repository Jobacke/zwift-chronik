import React, { useMemo, useState } from 'react';
import { Award, ChevronRight, Home, Sun } from 'lucide-react';
import { ChronikRecord, EnrichedRide } from '../types/chronik';
import {
  computeRecords,
  computeSummaryStats,
  fmtDec1,
  fmtDec2,
  fmtDurationLong,
  fmtInt,
} from '../utils/chronikMath';

interface Props {
  rides: EnrichedRide[];
  weightKg: number;
  onSelectRide: (ride: EnrichedRide) => void;
}

const CATEGORIES: { key: 'all' | ChronikRecord['category']; label: string }[] = [
  { key: 'all', label: 'Alle Bestwerte' },
  { key: 'cadence', label: 'Kadenz & Umdrehungen' },
  { key: 'power', label: 'Leistung & Arbeit' },
  { key: 'speed', label: 'Tempo' },
  { key: 'distance', label: 'Distanz & Zeit' },
  { key: 'climbing', label: 'Höhenmeter' },
  { key: 'heart', label: 'Puls & Effizienz' },
];

export const RecordsAndCompare: React.FC<Props> = ({ rides, weightKg, onSelectRide }) => {
  const [category, setCategory] = useState<'all' | ChronikRecord['category']>('all');

  const records = useMemo(() => computeRecords(rides), [rides]);
  const visibleRecords = useMemo(
    () => (category === 'all' ? records : records.filter((r) => r.category === category)),
    [records, category]
  );

  const indoorStats = useMemo(
    () => computeSummaryStats(rides.filter((r) => r.isIndoor), weightKg),
    [rides, weightKg]
  );
  const outdoorStats = useMemo(
    () => computeSummaryStats(rides.filter((r) => !r.isIndoor), weightKg),
    [rides, weightKg]
  );

  const compareRows = [
    { label: 'Fahrten', indoor: fmtInt(indoorStats.ridesCount), outdoor: fmtInt(outdoorStats.ridesCount) },
    {
      label: 'Gesamtdistanz',
      indoor: `${fmtDec1(indoorStats.totalDistanceKm)} km`,
      outdoor: `${fmtDec1(outdoorStats.totalDistanceKm)} km`,
    },
    {
      label: 'Gesamtfahrzeit',
      indoor: fmtDurationLong(indoorStats.totalMovingTimeSec),
      outdoor: fmtDurationLong(outdoorStats.totalMovingTimeSec),
    },
    {
      label: 'Kurbelumdrehungen Σ',
      indoor: indoorStats.ridesWithCadence > 0 ? fmtInt(indoorStats.totalRevolutions) : '–',
      outdoor: outdoorStats.ridesWithCadence > 0 ? fmtInt(outdoorStats.totalRevolutions) : '–',
    },
    {
      label: 'Ø Trittfrequenz',
      indoor: indoorStats.avgCadence !== null ? `${fmtDec1(indoorStats.avgCadence)} rpm` : '–',
      outdoor: outdoorStats.avgCadence !== null ? `${fmtDec1(outdoorStats.avgCadence)} rpm` : '–',
    },
    {
      label: 'Ø Leistung',
      indoor: indoorStats.avgWatts !== null ? `${fmtInt(indoorStats.avgWatts)} W` : '–',
      outdoor: outdoorStats.avgWatts !== null ? `${fmtInt(outdoorStats.avgWatts)} W` : '–',
    },
    {
      label: 'Ø Drehmoment',
      indoor: indoorStats.avgTorqueNm !== null ? `${fmtDec1(indoorStats.avgTorqueNm)} Nm` : '–',
      outdoor: outdoorStats.avgTorqueNm !== null ? `${fmtDec1(outdoorStats.avgTorqueNm)} Nm` : '–',
    },
    {
      label: 'Ø Tempo',
      indoor: `${fmtDec1(indoorStats.avgSpeedKmh)} km/h`,
      outdoor: `${fmtDec1(outdoorStats.avgSpeedKmh)} km/h`,
    },
    {
      label: 'Ø Herzfrequenz',
      indoor: indoorStats.avgHr !== null ? `${fmtInt(indoorStats.avgHr)} bpm` : '–',
      outdoor: outdoorStats.avgHr !== null ? `${fmtInt(outdoorStats.avgHr)} bpm` : '–',
    },
    {
      label: 'Effizienz (W/bpm)',
      indoor: indoorStats.avgWattsPerBpm !== null ? fmtDec2(indoorStats.avgWattsPerBpm) : '–',
      outdoor: outdoorStats.avgWattsPerBpm !== null ? fmtDec2(outdoorStats.avgWattsPerBpm) : '–',
    },
    {
      label: 'Höhenmeter Σ',
      indoor: `${fmtInt(indoorStats.totalElevationM)} Hm`,
      outdoor: `${fmtInt(outdoorStats.totalElevationM)} Hm`,
    },
    {
      label: 'Mechanische Arbeit Σ',
      indoor: indoorStats.totalKilojoules > 0 ? `${fmtInt(indoorStats.totalKilojoules)} kJ` : '–',
      outdoor: outdoorStats.totalKilojoules > 0 ? `${fmtInt(outdoorStats.totalKilojoules)} kJ` : '–',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Hall of Fame / Bestwerte */}
      <section className="surface p-4 sm:p-5 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <Award className="h-5 w-5 text-amber-400" />
            <div>
              <h2 className="text-base sm:text-lg font-semibold text-white">
                Bestwerte-Chronik im aktuellen Filter
              </h2>
              <p className="text-xs text-slate-400">
                Klick auf eine Kachel öffnet die jeweilige Einheit im Detail.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((c) => (
              <button
                key={c.key}
                type="button"
                onClick={() => setCategory(c.key)}
                className={`chip ${category === c.key ? 'chip-active' : ''}`}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>

        {visibleRecords.length === 0 ? (
          <div className="surface-muted py-12 text-center text-sm text-slate-400">
            Keine Bestwerte im gewählten Filter vorhanden.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {visibleRecords.map((rec) => (
              <button
                key={rec.id}
                type="button"
                onClick={() => onSelectRide(rec.ride)}
                className="surface-muted group p-3.5 text-left transition hover:border-strava-400/50 hover:bg-white/[0.05] flex flex-col justify-between gap-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    {rec.title}
                  </span>
                  <span className="text-[10px] font-semibold text-slate-500">[{rec.badge}]</span>
                </div>

                <div className="flex items-baseline gap-1.5 num">
                  <span className="text-2xl font-bold text-white">{rec.valueFormatted}</span>
                  {rec.unit && <span className="text-xs font-medium text-slate-400">{rec.unit}</span>}
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-white/[0.06] pt-2 text-[11px] text-slate-400">
                  <div className="min-w-0">
                    <div className="truncate font-medium text-slate-200">{rec.ride.name}</div>
                    <div>
                      {rec.ride.date.toLocaleDateString('de-DE', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-500 transition group-hover:translate-x-0.5 group-hover:text-white" />
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Indoor vs. Outdoor Vergleich */}
      <section className="surface p-4 sm:p-5 space-y-4">
        <div>
          <h2 className="text-base sm:text-lg font-semibold text-white">
            Indoor (Zwift) vs. Outdoor (Rennrad)
          </h2>
          <p className="text-xs text-slate-400">
            Direkter Parameter-Vergleich aller gefilterten Einheiten nach Umgebung.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm num">
            <thead>
              <tr className="border-b border-white/[0.08] text-xs uppercase tracking-wider text-slate-400">
                <th className="py-2.5 pr-4 text-left font-semibold">Parameter</th>
                <th className="py-2.5 px-4 text-right font-semibold text-cyan-300">
                  <span className="inline-flex items-center gap-1.5">
                    <Home className="h-3.5 w-3.5" />
                    Indoor / Zwift
                  </span>
                </th>
                <th className="py-2.5 pl-4 text-right font-semibold text-orange-300">
                  <span className="inline-flex items-center gap-1.5">
                    <Sun className="h-3.5 w-3.5" />
                    Outdoor / Straße
                  </span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.04]">
              {compareRows.map((row) => (
                <tr key={row.label} className="hover:bg-white/[0.025]">
                  <td className="py-2.5 pr-4 text-slate-300">{row.label}</td>
                  <td className="py-2.5 px-4 text-right font-semibold text-white">{row.indoor}</td>
                  <td className="py-2.5 pl-4 text-right font-semibold text-white">{row.outdoor}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
