import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Bike,
  ChevronRight,
  Columns,
  Download,
  Heart,
  Zap,
} from 'lucide-react';
import { EnrichedRide } from '../types/chronik';
import {
  exportRidesToCsv,
  fmtDec1,
  fmtDec2,
  fmtDuration,
  fmtInt,
} from '../utils/chronikMath';

interface Props {
  rides: EnrichedRide[];
  onSelectRide: (ride: EnrichedRide) => void;
}

type SortField =
  | 'date'
  | 'movingTimeSec'
  | 'distanceKm'
  | 'revolutions'
  | 'avgCadence'
  | 'avgWatts'
  | 'kilojoules'
  | 'avgSpeedKmh'
  | 'avgHr'
  | 'elevationM'
  | 'torqueNm'
  | 'wattsPerBpm'
  | 'sufferScore';

export const RidesChronikTable: React.FC<Props> = ({ rides, onSelectRide }) => {
  const [sortField, setSortField] = useState<SortField>('date');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [showExtended, setShowExtended] = useState(false);

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortField(field);
      setSortDir('desc');
    }
  };

  const sortedRides = useMemo(() => {
    return [...rides].sort((a, b) => {
      const getVal = (r: EnrichedRide): number => {
        if (sortField === 'date') return r.date.getTime();
        const v = r[sortField];
        return v === null || v === undefined ? -Infinity : v;
      };
      const av = getVal(a);
      const bv = getVal(b);
      if (av === bv) return 0;
      return sortDir === 'desc' ? bv - av : av - bv;
    });
  }, [rides, sortField, sortDir]);

  const SortIcon: React.FC<{ field: SortField }> = ({ field }) => {
    if (sortField !== field) return <ArrowUpDown className="h-3 w-3 opacity-35" />;
    return sortDir === 'desc' ? (
      <ArrowDown className="h-3 w-3 text-strava-400" />
    ) : (
      <ArrowUp className="h-3 w-3 text-strava-400" />
    );
  };

  const ThBtn: React.FC<{ field: SortField; label: string; align?: 'left' | 'right'; className?: string }> = ({
    field,
    label,
    align = 'right',
    className = '',
  }) => (
    <th className={`py-3 px-2.5 font-semibold whitespace-nowrap ${align === 'right' ? 'text-right' : 'text-left'} ${className}`}>
      <button
        type="button"
        onClick={() => toggleSort(field)}
        className={`inline-flex items-center gap-1 hover:text-white transition ${
          align === 'right' ? 'flex-row-reverse' : ''
        }`}
      >
        <span>{label}</span>
        <SortIcon field={field} />
      </button>
    </th>
  );

  return (
    <section className="surface overflow-hidden">
      <div className="flex flex-col gap-3 border-b border-white/[0.07] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base sm:text-lg font-semibold text-white">
            Fahrten-Chronik ({rides.length})
          </h2>
          <p className="text-xs text-slate-400">
            Alle Spalten sortierbar · Klick auf eine Zeile zeigt sämtliche Parameter im Detail.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowExtended((v) => !v)}
            className={`chip ${showExtended ? 'chip-active' : ''}`}
          >
            <Columns className="h-3.5 w-3.5" />
            {showExtended ? 'Kompaktansicht' : 'Alle Parameter'}
          </button>

          <button
            type="button"
            onClick={() => exportRidesToCsv(sortedRides)}
            disabled={sortedRides.length === 0}
            className="chip disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5 text-emerald-400" />
            CSV-Export
          </button>
        </div>
      </div>

      {sortedRides.length === 0 ? (
        <div className="py-16 text-center text-sm text-slate-400">
          Keine Fahrten entsprechen den aktuellen Filtern.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm num">
            <thead>
              <tr className="border-b border-white/[0.08] bg-black/20 text-[11px] uppercase tracking-wider text-slate-400">
                <ThBtn field="date" label="Einheit" align="left" className="pl-4" />
                <ThBtn field="movingTimeSec" label="Dauer" />
                <ThBtn field="distanceKm" label="Distanz" />
                <ThBtn field="revolutions" label="Umdrehungen" className="text-cyan-300" />
                <ThBtn field="avgCadence" label="Ø Kadenz" />
                <ThBtn field="avgWatts" label="Ø Leistung" />
                <ThBtn field="avgSpeedKmh" label="Tempo" />
                <ThBtn field="avgHr" label="Ø Puls" />
                <ThBtn field="elevationM" label="Höhe" />
                {showExtended && (
                  <>
                    <ThBtn field="kilojoules" label="Arbeit" />
                    <ThBtn field="torqueNm" label="Drehm." />
                    <ThBtn field="wattsPerBpm" label="W/bpm" />
                  </>
                )}
                <ThBtn field="sufferScore" label="Aufwand" />
                <th className="w-8 pr-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {sortedRides.map((r) => (
                <tr
                  key={r.id}
                  onClick={() => onSelectRide(r)}
                  className="group cursor-pointer transition hover:bg-white/[0.04]"
                >
                  <td className="py-3 pl-4 pr-3">
                    <div className="flex items-center gap-3">
                      <div
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border ${
                          r.isIndoor
                            ? 'border-cyan-400/25 bg-cyan-500/10 text-cyan-300'
                            : 'border-orange-400/25 bg-strava-500/10 text-orange-300'
                        }`}
                      >
                        <Bike className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="max-w-[230px] sm:max-w-[320px] truncate font-semibold text-slate-100 group-hover:text-white">
                          {r.name}
                        </div>
                        <div className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-400">
                          <span>
                            {r.date.toLocaleDateString('de-DE', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                            })}
                            ,{' '}
                            {r.date.toLocaleTimeString('de-DE', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.2 text-[10px] font-medium ${
                              r.isIndoor
                                ? 'bg-cyan-500/15 text-cyan-300'
                                : 'bg-strava-500/15 text-orange-300'
                            }`}
                          >
                            {r.isIndoor ? 'Indoor' : 'Outdoor'}
                          </span>
                        </div>
                      </div>
                    </div>
                  </td>

                  <td className="py-3 px-2.5 text-right text-slate-200 whitespace-nowrap">
                    {fmtDuration(r.movingTimeSec)}
                  </td>
                  <td className="py-3 px-2.5 text-right text-slate-200 whitespace-nowrap">
                    {fmtDec1(r.distanceKm)} km
                  </td>
                  <td className="py-3 px-2.5 text-right font-semibold text-cyan-300 whitespace-nowrap">
                    {r.revolutions !== null ? fmtInt(r.revolutions) : '–'}
                  </td>
                  <td className="py-3 px-2.5 text-right text-slate-300 whitespace-nowrap">
                    {r.avgCadence !== null ? `${fmtDec1(r.avgCadence)} rpm` : '–'}
                  </td>
                  <td className="py-3 px-2.5 text-right whitespace-nowrap">
                    {r.avgWatts !== null ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-amber-300">
                        <Zap className="h-3 w-3" />
                        {fmtInt(r.avgWatts)} W
                      </span>
                    ) : (
                      <span className="text-slate-500">–</span>
                    )}
                  </td>
                  <td className="py-3 px-2.5 text-right text-slate-200 whitespace-nowrap">
                    {fmtDec1(r.avgSpeedKmh)} km/h
                  </td>
                  <td className="py-3 px-2.5 text-right whitespace-nowrap">
                    {r.avgHr !== null ? (
                      <span className="inline-flex items-center gap-1 text-rose-300">
                        <Heart className="h-3 w-3" />
                        {fmtInt(r.avgHr)}
                      </span>
                    ) : (
                      <span className="text-slate-500">–</span>
                    )}
                  </td>
                  <td className="py-3 px-2.5 text-right text-slate-300 whitespace-nowrap">
                    {fmtInt(r.elevationM)} Hm
                  </td>

                  {showExtended && (
                    <>
                      <td className="py-3 px-2.5 text-right text-orange-200 whitespace-nowrap">
                        {r.kilojoules !== null ? `${fmtInt(r.kilojoules)} kJ` : '–'}
                      </td>
                      <td className="py-3 px-2.5 text-right text-yellow-200 whitespace-nowrap">
                        {r.torqueNm !== null ? `${fmtDec1(r.torqueNm)} Nm` : '–'}
                      </td>
                      <td className="py-3 px-2.5 text-right text-emerald-300 whitespace-nowrap">
                        {r.wattsPerBpm !== null ? fmtDec2(r.wattsPerBpm) : '–'}
                      </td>
                    </>
                  )}

                  <td className="py-3 px-2.5 text-right whitespace-nowrap">
                    {r.sufferScore !== null ? (
                      <span className="inline-block min-w-[2rem] rounded-md bg-orange-500/15 px-1.5 py-0.5 text-center text-xs font-semibold text-orange-300">
                        {fmtInt(r.sufferScore)}
                      </span>
                    ) : (
                      <span className="text-slate-500">–</span>
                    )}
                  </td>

                  <td className="py-3 pr-3 text-right">
                    <ChevronRight className="h-4 w-4 text-slate-600 transition group-hover:translate-x-0.5 group-hover:text-slate-200" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
