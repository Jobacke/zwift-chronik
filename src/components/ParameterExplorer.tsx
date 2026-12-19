import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import { EnrichedRide, MetricKey } from '../types/chronik';
import { aggregateByWeekday, fmtDec1, fmtDec2, fmtInt, METRIC_DEFINITIONS } from '../utils/chronikMath';

interface Props {
  rides: EnrichedRide[];
  onSelectRide: (ride: EnrichedRide) => void;
}

type AxisKey =
  | 'avgCadence'
  | 'avgWatts'
  | 'avgHr'
  | 'avgSpeedKmh'
  | 'distanceKm'
  | 'movingTimeMin'
  | 'elevationM'
  | 'revolutions'
  | 'torqueNm'
  | 'wattsPerBpm';

const AXIS_OPTIONS: {
  key: AxisKey;
  label: string;
  unit: string;
  getValue: (r: EnrichedRide) => number | null;
  fmt: (v: number) => string;
}[] = [
  { key: 'avgCadence', label: 'Ø Trittfrequenz', unit: 'rpm', getValue: (r) => r.avgCadence, fmt: fmtDec1 },
  { key: 'avgWatts', label: 'Ø Leistung', unit: 'W', getValue: (r) => r.avgWatts, fmt: fmtInt },
  { key: 'avgHr', label: 'Ø Herzfrequenz', unit: 'bpm', getValue: (r) => r.avgHr, fmt: fmtInt },
  { key: 'avgSpeedKmh', label: 'Ø Tempo', unit: 'km/h', getValue: (r) => r.avgSpeedKmh, fmt: fmtDec1 },
  { key: 'distanceKm', label: 'Distanz', unit: 'km', getValue: (r) => r.distanceKm, fmt: fmtDec1 },
  {
    key: 'movingTimeMin',
    label: 'Fahrzeit',
    unit: 'min',
    getValue: (r) => Math.round(r.movingTimeSec / 60),
    fmt: fmtInt,
  },
  { key: 'elevationM', label: 'Höhenmeter', unit: 'Hm', getValue: (r) => r.elevationM, fmt: fmtInt },
  { key: 'revolutions', label: 'Kurbelumdrehungen', unit: 'Umdr.', getValue: (r) => r.revolutions, fmt: fmtInt },
  { key: 'torqueNm', label: 'Ø Drehmoment', unit: 'Nm', getValue: (r) => r.torqueNm, fmt: fmtDec1 },
  { key: 'wattsPerBpm', label: 'Effizienz (W/bpm)', unit: 'W/bpm', getValue: (r) => r.wattsPerBpm, fmt: fmtDec2 },
];

const WEEKDAY_METRICS: MetricKey[] = [
  'revolutions',
  'distanceKm',
  'movingTimeHours',
  'ridesCount',
  'avgWatts',
  'elevationM',
  'kilojoules',
];

export const ParameterExplorer: React.FC<Props> = ({ rides, onSelectRide }) => {
  const [xAxis, setXAxis] = useState<AxisKey>('avgCadence');
  const [yAxis, setYAxis] = useState<AxisKey>('avgWatts');
  const [weekdayMetric, setWeekdayMetric] = useState<MetricKey>('revolutions');

  const xDef = AXIS_OPTIONS.find((a) => a.key === xAxis)!;
  const yDef = AXIS_OPTIONS.find((a) => a.key === yAxis)!;

  const { indoorPoints, outdoorPoints } = useMemo(() => {
    const indoor: { x: number; y: number; name: string; dateKey: string; ride: EnrichedRide }[] = [];
    const outdoor: { x: number; y: number; name: string; dateKey: string; ride: EnrichedRide }[] = [];
    for (const r of rides) {
      const xv = xDef.getValue(r);
      const yv = yDef.getValue(r);
      if (xv === null || yv === null) continue;
      const pt = { x: Number(xv.toFixed(2)), y: Number(yv.toFixed(2)), name: r.name, dateKey: r.dateKey, ride: r };
      if (r.isIndoor) indoor.push(pt);
      else outdoor.push(pt);
    }
    return { indoorPoints: indoor, outdoorPoints: outdoor };
  }, [rides, xDef, yDef]);

  const weekdayData = useMemo(() => aggregateByWeekday(rides), [rides]);
  const wdDef = METRIC_DEFINITIONS[weekdayMetric];

  return (
    <div className="space-y-6">
      {/* Streudiagramm: Parameter-Korrelation */}
      <section className="surface p-4 sm:p-5 space-y-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-base sm:text-lg font-semibold text-white">
              Parameter-Korrelation ({xDef.label} vs. {yDef.label})
            </h2>
            <p className="text-xs text-slate-400">
              Jeder Punkt entspricht einer Fahrt. Klick auf einen Punkt öffnet die Einzelauswertung.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 text-xs text-slate-300">
              <span className="text-slate-400">X:</span>
              <select
                value={xAxis}
                onChange={(e) => setXAxis(e.target.value as AxisKey)}
                className="input-field py-1.5 text-xs w-auto"
              >
                {AXIS_OPTIONS.map((a) => (
                  <option key={a.key} value={a.key} className="bg-ink-900">
                    {a.label} ({a.unit})
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-1.5 text-xs text-slate-300">
              <span className="text-slate-400">Y:</span>
              <select
                value={yAxis}
                onChange={(e) => setYAxis(e.target.value as AxisKey)}
                className="input-field py-1.5 text-xs w-auto"
              >
                {AXIS_OPTIONS.map((a) => (
                  <option key={a.key} value={a.key} className="bg-ink-900">
                    {a.label} ({a.unit})
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        <div className="flex items-center gap-4 text-xs text-slate-300">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-cyan-400" />
            Indoor / Zwift ({indoorPoints.length})
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-strava-500" />
            Outdoor / Rennrad ({outdoorPoints.length})
          </span>
        </div>

        <div className="h-72 sm:h-80 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ScatterChart margin={{ top: 12, right: 16, bottom: 12, left: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
              <XAxis
                type="number"
                dataKey="x"
                name={xDef.label}
                unit={` ${xDef.unit}`}
                tick={{ fill: '#94a3b8', fontSize: 11 }}
                axisLine={{ stroke: 'rgba(255,255,255,0.1)' }}
                domain={['auto', 'auto']}
              />
              <YAxis
                type="number"
                dataKey="y"
                name={yDef.label}
                unit={` ${yDef.unit}`}
                tick={{ fill: '#94a3b8', fontSize: 11 }}
                axisLine={false}
                width={56}
                domain={['auto', 'auto']}
              />
              <ZAxis range={[55, 55]} />
              <Tooltip
                cursor={{ strokeDasharray: '3 3', stroke: 'rgba(255,255,255,0.2)' }}
                content={({ active, payload }) => {
                  if (!active || !payload || !payload.length) return null;
                  const pt = payload[0].payload as {
                    x: number;
                    y: number;
                    name: string;
                    dateKey: string;
                  };
                  return (
                    <div className="rounded-xl border border-white/15 bg-ink-900/95 p-3 text-xs shadow-xl">
                      <div className="font-semibold text-white max-w-[240px] truncate">{pt.name}</div>
                      <div className="text-slate-400 mb-1.5">{pt.dateKey}</div>
                      <div className="space-y-0.5 num">
                        <div>
                          <span className="text-slate-400">{xDef.label}: </span>
                          <span className="font-semibold text-white">
                            {xDef.fmt(pt.x)} {xDef.unit}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400">{yDef.label}: </span>
                          <span className="font-semibold text-white">
                            {yDef.fmt(pt.y)} {yDef.unit}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                }}
              />
              <Scatter
                name="Indoor / Zwift"
                data={indoorPoints}
                fill="#22d3ee"
                fillOpacity={0.85}
                onClick={(d: any) => d?.ride && onSelectRide(d.ride)}
                style={{ cursor: 'pointer' }}
              />
              <Scatter
                name="Outdoor / Rennrad"
                data={outdoorPoints}
                fill="#fc4c02"
                fillOpacity={0.9}
                onClick={(d: any) => d?.ride && onSelectRide(d.ride)}
                style={{ cursor: 'pointer' }}
              />
            </ScatterChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Wochentags-Muster */}
      <section className="surface p-4 sm:p-5 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base sm:text-lg font-semibold text-white">
              Wochentags-Verteilung ({wdDef.label})
            </h2>
            <p className="text-xs text-slate-400">
              An welchen Tagen kommen die meisten Umdrehungen, Kilometer oder Watt zusammen?
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {WEEKDAY_METRICS.map((mk) => {
              const m = METRIC_DEFINITIONS[mk];
              return (
                <button
                  key={mk}
                  type="button"
                  onClick={() => setWeekdayMetric(mk)}
                  className={`chip ${weekdayMetric === mk ? 'chip-active' : ''}`}
                >
                  {m.shortLabel}
                </button>
              );
            })}
          </div>
        </div>

        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={weekdayData} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
              <XAxis dataKey="label" tick={{ fill: '#94a3b8', fontSize: 12 }} axisLine={false} tickLine={false} />
              <YAxis
                tick={{ fill: '#94a3b8', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                width={54}
                tickFormatter={(v) => (v >= 10000 ? `${(v / 1000).toFixed(0)}k` : String(v))}
              />
              <Tooltip
                cursor={{ fill: 'rgba(255,255,255,0.04)' }}
                contentStyle={{
                  backgroundColor: '#0b101b',
                  borderColor: 'rgba(255,255,255,0.12)',
                  borderRadius: '0.75rem',
                  fontSize: '12px',
                }}
                formatter={(value: number) => [`${wdDef.format(value)} ${wdDef.unit}`, wdDef.label]}
                labelFormatter={(_, payload) => {
                  const p = payload?.[0]?.payload;
                  return p ? `${p.subLabel} (${p.ridesCount} Fahrten)` : '';
                }}
              />
              <Bar dataKey={weekdayMetric} fill={wdDef.color} radius={[6, 6, 0, 0]} maxBarSize={48} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
};
