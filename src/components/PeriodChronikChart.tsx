import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, TrendingUp } from 'lucide-react';
import { EnrichedRide, MetricKey, PeriodGranularity } from '../types/chronik';
import {
  aggregateByPeriod,
  fmtDec1,
  fmtInt,
  METRIC_DEFINITIONS,
  METRIC_LIST,
} from '../utils/chronikMath';

interface Props {
  rides: EnrichedRide[];
}

const GRANULARITIES: { value: PeriodGranularity; label: string }[] = [
  { value: 'ride', label: 'Pro Training' },
  { value: 'day', label: 'Pro Tag' },
  { value: 'week', label: 'Pro Woche' },
  { value: 'month', label: 'Pro Monat' },
  { value: 'year', label: 'Pro Jahr' },
];

export const PeriodChronikChart: React.FC<Props> = ({ rides }) => {
  const [granularity, setGranularity] = useState<PeriodGranularity>('week');
  const [metric, setMetric] = useState<MetricKey>('revolutions');
  const [chartType, setChartType] = useState<'bar' | 'line'>('bar');

  const metricDef = METRIC_DEFINITIONS[metric];
  const buckets = useMemo(() => aggregateByPeriod(rides, granularity), [rides, granularity]);

  const maxBucket = useMemo(() => {
    let best = 0;
    for (const b of buckets) {
      const v = b[metric];
      if (v > best) best = v;
    }
    return best;
  }, [buckets, metric]);

  return (
    <section className="surface p-4 sm:p-5 space-y-5">
      {/* Kopfzeile */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base sm:text-lg font-semibold text-white">
              Zeitraum-Chronik: {metricDef.label}
            </h2>
            <span className="rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[10px] font-semibold text-slate-400">
              [{metricDef.badge}]
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">{metricDef.description}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-white/10 bg-black/30 p-1">
            {GRANULARITIES.map((g) => (
              <button
                key={g.value}
                type="button"
                onClick={() => setGranularity(g.value)}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                  granularity === g.value
                    ? 'bg-strava-500 text-white shadow'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {g.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-black/30 p-1">
            <button
              type="button"
              onClick={() => setChartType('bar')}
              className={`rounded-lg p-1.5 transition ${
                chartType === 'bar' ? 'bg-white/15 text-white' : 'text-slate-400 hover:text-white'
              }`}
              title="Balkendiagramm"
            >
              <BarChart3 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setChartType('line')}
              className={`rounded-lg p-1.5 transition ${
                chartType === 'line' ? 'bg-white/15 text-white' : 'text-slate-400 hover:text-white'
              }`}
              title="Liniendiagramm"
            >
              <TrendingUp className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Metrik-Auswahl-Chips */}
      <div className="flex flex-wrap gap-1.5">
        {METRIC_LIST.map((m) => (
          <button
            key={m.key}
            type="button"
            onClick={() => setMetric(m.key)}
            className={`chip ${metric === m.key ? 'chip-active' : ''}`}
          >
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: m.color }}
            />
            {m.shortLabel}
          </button>
        ))}
      </div>

      {/* Diagramm */}
      {buckets.length === 0 ? (
        <div className="surface-muted flex h-64 items-center justify-center text-sm text-slate-400">
          Keine Daten im aktuellen Filter.
        </div>
      ) : (
        <div className="h-72 sm:h-80 w-full">
          <ResponsiveContainer width="100%" height="100%">
            {chartType === 'bar' ? (
              <BarChart data={buckets} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#94a3b8', fontSize: 11 }}
                  axisLine={{ stroke: 'rgba(255,255,255,0.1)' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: '#94a3b8', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={56}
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
                  formatter={(value: number) => [
                    `${metricDef.format(value)} ${metricDef.unit}`,
                    metricDef.label,
                  ]}
                  labelFormatter={(label, payload) => {
                    const item = payload?.[0]?.payload;
                    return item?.subLabel ? `${label} · ${item.subLabel}` : `${label} (${item?.ridesCount ?? 0} Fahrten)`;
                  }}
                />
                <Bar
                  dataKey={metric}
                  fill={metricDef.color}
                  radius={[6, 6, 0, 0]}
                  maxBarSize={42}
                />
              </BarChart>
            ) : (
              <LineChart data={buckets} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#94a3b8', fontSize: 11 }}
                  axisLine={{ stroke: 'rgba(255,255,255,0.1)' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: '#94a3b8', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={56}
                  tickFormatter={(v) => (v >= 10000 ? `${(v / 1000).toFixed(0)}k` : String(v))}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0b101b',
                    borderColor: 'rgba(255,255,255,0.12)',
                    borderRadius: '0.75rem',
                    fontSize: '12px',
                  }}
                  formatter={(value: number) => [
                    `${metricDef.format(value)} ${metricDef.unit}`,
                    metricDef.label,
                  ]}
                  labelFormatter={(label, payload) => {
                    const item = payload?.[0]?.payload;
                    return item?.subLabel ? `${label} · ${item.subLabel}` : `${label} (${item?.ridesCount ?? 0} Fahrten)`;
                  }}
                />
                <Line
                  type="monotone"
                  dataKey={metric}
                  stroke={metricDef.color}
                  strokeWidth={2.5}
                  dot={{ r: 3.5, fill: metricDef.color, strokeWidth: 0 }}
                  activeDot={{ r: 6 }}
                />
              </LineChart>
            )}
          </ResponsiveContainer>
        </div>
      )}

      {/* Kompakte Perioden-Übersichtstabelle (umgekehrt chronologisch: neueste oben) */}
      {buckets.length > 0 && (
        <div className="overflow-x-auto border-t border-white/[0.06] pt-4">
          <table className="w-full text-left text-xs num">
            <thead>
              <tr className="border-b border-white/[0.07] text-[11px] uppercase tracking-wider text-slate-400">
                <th className="py-2 pr-3 font-semibold">Zeitraum</th>
                <th className="py-2 px-2 text-right font-semibold">Fahrten</th>
                <th className="py-2 px-2 text-right font-semibold text-cyan-300">Umdrehungen</th>
                <th className="py-2 px-2 text-right font-semibold">Ø rpm</th>
                <th className="py-2 px-2 text-right font-semibold">Distanz</th>
                <th className="py-2 px-2 text-right font-semibold">Zeit</th>
                <th className="py-2 px-2 text-right font-semibold">Ø Watt</th>
                <th className="py-2 px-2 text-right font-semibold">Ø Tempo</th>
                <th className="py-2 px-2 text-right font-semibold">Ø Puls</th>
                <th className="py-2 pl-2 text-right font-semibold">Hm</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.04]">
              {[...buckets]
                .reverse()
                .slice(0, 16)
                .map((b) => {
                  const pct = maxBucket > 0 ? Math.min(100, (b[metric] / maxBucket) * 100) : 0;
                  return (
                    <tr key={b.key} className="hover:bg-white/[0.03]">
                      <td className="py-2 pr-3 font-medium text-slate-200 whitespace-nowrap">
                        <div>{b.label}</div>
                        {b.subLabel && (
                          <div className="max-w-[200px] truncate text-[11px] text-slate-500">
                            {b.subLabel}
                          </div>
                        )}
                        <div className="mt-1 h-1 w-24 rounded-full bg-white/[0.06] overflow-hidden">
                          <div
                            className="h-full rounded-full"
                            style={{ width: `${pct}%`, backgroundColor: metricDef.color }}
                          />
                        </div>
                      </td>
                      <td className="py-2 px-2 text-right text-slate-300">{b.ridesCount}</td>
                      <td className="py-2 px-2 text-right font-semibold text-cyan-300">
                        {b.revolutions > 0 ? fmtInt(b.revolutions) : '–'}
                      </td>
                      <td className="py-2 px-2 text-right text-slate-300">
                        {b.avgCadence > 0 ? fmtDec1(b.avgCadence) : '–'}
                      </td>
                      <td className="py-2 px-2 text-right text-slate-200">{fmtDec1(b.distanceKm)} km</td>
                      <td className="py-2 px-2 text-right text-slate-300">{fmtDec1(b.movingTimeHours)} h</td>
                      <td className="py-2 px-2 text-right text-amber-300">
                        {b.avgWatts > 0 ? `${fmtInt(b.avgWatts)} W` : '–'}
                      </td>
                      <td className="py-2 px-2 text-right text-sky-300">{fmtDec1(b.avgSpeedKmh)} km/h</td>
                      <td className="py-2 px-2 text-right text-rose-300">
                        {b.avgHr > 0 ? `${fmtInt(b.avgHr)}` : '–'}
                      </td>
                      <td className="py-2 pl-2 text-right text-emerald-300">{fmtInt(b.elevationM)}</td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
