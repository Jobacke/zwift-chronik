import React from 'react';
import {
  Clock,
  Flame,
  Gauge,
  Heart,
  Mountain,
  RefreshCw,
  Route,
  Zap,
} from 'lucide-react';
import { SummaryStats } from '../types/chronik';
import { fmtDec1, fmtDec2, fmtDuration, fmtDurationLong, fmtInt } from '../utils/chronikMath';

interface Props {
  stats: SummaryStats;
}

interface KpiCardProps {
  icon: React.ReactNode;
  accentClass: string;
  label: string;
  badge: 'M' | 'B';
  value: string;
  unit?: string;
  sublines: { label: string; value: string }[];
}

const KpiCard: React.FC<KpiCardProps> = ({
  icon,
  accentClass,
  label,
  badge,
  value,
  unit,
  sublines,
}) => (
  <div className="surface p-4 flex flex-col justify-between gap-3">
    <div className="flex items-start justify-between gap-2">
      <div className="flex items-center gap-2">
        <div className={`flex h-8 w-8 items-center justify-center rounded-xl ${accentClass}`}>
          {icon}
        </div>
        <span className="eyebrow">{label}</span>
      </div>
      <span
        className="rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[10px] font-semibold text-slate-400"
        title={badge === 'M' ? 'Direkter Messwert [M]' : 'Abgeleitete Berechnung [B]'}
      >
        [{badge}]
      </span>
    </div>

    <div className="flex items-baseline gap-1.5 num">
      <span className="text-2xl sm:text-3xl font-bold tracking-tight text-white">{value}</span>
      {unit && <span className="text-sm font-medium text-slate-400">{unit}</span>}
    </div>

    <div className="grid grid-cols-2 gap-x-3 gap-y-1 border-t border-white/[0.06] pt-2.5 text-xs">
      {sublines.map((s) => (
        <div key={s.label} className="flex items-center justify-between gap-1">
          <span className="text-slate-400 truncate">{s.label}</span>
          <span className="font-medium text-slate-200 num">{s.value}</span>
        </div>
      ))}
    </div>
  </div>
);

export const SummaryGrid: React.FC<Props> = ({ stats }) => {
  return (
    <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {/* 1. Kurbelumdrehungen */}
      <KpiCard
        icon={<RefreshCw className="h-4 w-4 text-cyan-300" />}
        accentClass="bg-cyan-500/15"
        label="Kurbelumdrehungen"
        badge="B"
        value={stats.ridesWithCadence > 0 ? fmtInt(stats.totalRevolutions) : '–'}
        unit="Umdr."
        sublines={[
          {
            label: 'Ø Kadenz',
            value: stats.avgCadence !== null ? `${fmtDec1(stats.avgCadence)} rpm` : '–',
          },
          {
            label: 'Ø / Fahrt',
            value: stats.avgRevolutionsPerRide !== null ? fmtInt(stats.avgRevolutionsPerRide) : '–',
          },
          {
            label: 'Ø / Woche',
            value: stats.avgRevolutionsPerWeek !== null ? fmtInt(stats.avgRevolutionsPerWeek) : '–',
          },
          {
            label: 'Umdr. / km',
            value: stats.avgRevolutionsPerKm !== null ? fmtInt(stats.avgRevolutionsPerKm) : '–',
          },
        ]}
      />

      {/* 2. Distanz & Einheiten */}
      <KpiCard
        icon={<Route className="h-4 w-4 text-orange-300" />}
        accentClass="bg-strava-500/15"
        label="Distanz & Fahrten"
        badge="M"
        value={fmtDec1(stats.totalDistanceKm)}
        unit="km"
        sublines={[
          { label: 'Fahrten', value: `${fmtInt(stats.ridesCount)}` },
          { label: 'Ø / Fahrt', value: `${fmtDec1(stats.avgDistancePerRideKm)} km` },
          { label: 'Ø / Woche', value: `${fmtDec1(stats.avgKmPerWeek)} km` },
          { label: 'In / Out', value: `${stats.indoorCount} / ${stats.outdoorCount}` },
        ]}
      />

      {/* 3. Leistung & Drehmoment */}
      <KpiCard
        icon={<Zap className="h-4 w-4 text-amber-300" />}
        accentClass="bg-amber-500/15"
        label="Leistung & Arbeit"
        badge="M"
        value={stats.avgWatts !== null ? fmtInt(stats.avgWatts) : '–'}
        unit="W"
        sublines={[
          {
            label: 'Ø NP',
            value: stats.avgWeightedWatts !== null ? `${fmtInt(stats.avgWeightedWatts)} W` : '–',
          },
          {
            label: 'Ø W/kg',
            value: stats.avgWattsPerKg !== null ? `${fmtDec2(stats.avgWattsPerKg)}` : '–',
          },
          {
            label: 'Gesamt-Arbeit',
            value: stats.totalKilojoules > 0 ? `${fmtInt(stats.totalKilojoules)} kJ` : '–',
          },
          {
            label: 'Ø Drehmoment',
            value: stats.avgTorqueNm !== null ? `${fmtDec1(stats.avgTorqueNm)} Nm` : '–',
          },
        ]}
      />

      {/* 4. Herzfrequenz & Herzschläge */}
      <KpiCard
        icon={<Heart className="h-4 w-4 text-rose-300" />}
        accentClass="bg-rose-500/15"
        label="Herzfrequenz"
        badge="M"
        value={stats.avgHr !== null ? fmtInt(stats.avgHr) : '–'}
        unit="bpm"
        sublines={[
          {
            label: 'Max Puls',
            value: stats.maxHr !== null ? `${fmtInt(stats.maxHr)} bpm` : '–',
          },
          {
            label: 'Herzschläge',
            value: stats.totalHeartbeats > 0 ? fmtInt(stats.totalHeartbeats) : '–',
          },
          {
            label: 'Effizienz',
            value: stats.avgWattsPerBpm !== null ? `${fmtDec2(stats.avgWattsPerBpm)} W/bpm` : '–',
          },
          {
            label: 'Aufwand Σ',
            value: stats.totalSufferScore > 0 ? fmtInt(stats.totalSufferScore) : '–',
          },
        ]}
      />

      {/* 5. Fahrzeit */}
      <KpiCard
        icon={<Clock className="h-4 w-4 text-purple-300" />}
        accentClass="bg-purple-500/15"
        label="Fahrzeit im Sattel"
        badge="M"
        value={fmtDurationLong(stats.totalMovingTimeSec)}
        sublines={[
          { label: 'Ø / Fahrt', value: fmtDuration(stats.avgDurationPerRideSec) },
          { label: 'Ø / Woche', value: `${fmtDec1(stats.avgHoursPerWeek)} h` },
          { label: 'Zeitspanne', value: `${fmtInt(stats.spanDays)} Tage` },
          {
            label: 'Pausenzeit',
            value: fmtDuration(Math.max(0, stats.totalElapsedTimeSec - stats.totalMovingTimeSec)),
          },
        ]}
      />

      {/* 6. Tempo */}
      <KpiCard
        icon={<Gauge className="h-4 w-4 text-sky-300" />}
        accentClass="bg-sky-500/15"
        label="Tempo"
        badge="M"
        value={fmtDec1(stats.avgSpeedKmh)}
        unit="km/h"
        sublines={[
          {
            label: 'Top-Speed',
            value: stats.maxSpeedKmh !== null ? `${fmtDec1(stats.maxSpeedKmh)} km/h` : '–',
          },
          {
            label: 'Steigung',
            value:
              stats.avgElevationPer100Km !== null
                ? `${fmtInt(stats.avgElevationPer100Km)} Hm/100k`
                : '–',
          },
        ]}
      />

      {/* 7. Höhenmeter */}
      <KpiCard
        icon={<Mountain className="h-4 w-4 text-emerald-300" />}
        accentClass="bg-emerald-500/15"
        label="Höhenmeter"
        badge="M"
        value={fmtInt(stats.totalElevationM)}
        unit="Hm"
        sublines={[
          {
            label: 'Ø / Fahrt',
            value:
              stats.ridesCount > 0
                ? `${fmtInt(stats.totalElevationM / stats.ridesCount)} Hm`
                : '–',
          },
          {
            label: 'Everests',
            value: `${fmtDec2(stats.totalElevationM / 8848)}×`,
          },
        ]}
      />

      {/* 8. Energie-Äquivalent */}
      <KpiCard
        icon={<Flame className="h-4 w-4 text-orange-300" />}
        accentClass="bg-orange-500/15"
        label="Gesamt-Arbeit"
        badge="B"
        value={stats.totalKilojoules > 0 ? fmtDec2(stats.totalKilojoules / 1000) : '–'}
        unit="MJ"
        sublines={[
          {
            label: 'In kJ',
            value: stats.totalKilojoules > 0 ? `${fmtInt(stats.totalKilojoules)} kJ` : '–',
          },
          {
            label: 'Ø kJ / Fahrt',
            value:
              stats.ridesWithWatts > 0
                ? `${fmtInt(stats.totalKilojoules / stats.ridesWithWatts)} kJ`
                : '–',
          },
        ]}
      />
    </section>
  );
};
