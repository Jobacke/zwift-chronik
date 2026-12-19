import React, { useState } from 'react';
import {
  Calendar,
  Filter,
  RotateCcw,
  Search,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { DateRangePreset, EnvironmentFilter, FilterState } from '../types/chronik';
import { DEFAULT_FILTER_STATE, WEEKDAY_LABELS } from '../utils/chronikMath';

interface Props {
  filter: FilterState;
  onChange: (next: FilterState) => void;
  totalCount: number;
  filteredCount: number;
}

const DATE_PRESETS: { value: DateRangePreset; label: string }[] = [
  { value: '7d', label: '7 T' },
  { value: '14d', label: '14 T' },
  { value: '30d', label: '30 T' },
  { value: '90d', label: '90 T' },
  { value: '180d', label: '180 T' },
  { value: '365d', label: '365 T' },
  { value: 'ytd', label: 'Dieses Jahr' },
  { value: 'lastYear', label: 'Letztes Jahr' },
  { value: 'all', label: 'Alle' },
  { value: 'custom', label: 'Zeitraum' },
];

const ENV_OPTIONS: { value: EnvironmentFilter; label: string }[] = [
  { value: 'all', label: 'Alle' },
  { value: 'indoor', label: 'Indoor / Zwift' },
  { value: 'outdoor', label: 'Outdoor / Straße' },
];

export const FilterBar: React.FC<Props> = ({ filter, onChange, totalCount, filteredCount }) => {
  const [advancedOpen, setAdvancedOpen] = useState(false);

  const patch = (partial: Partial<FilterState>) => onChange({ ...filter, ...partial });

  const advancedCount = [
    filter.weekday !== null,
    filter.onlyWithCadence,
    filter.onlyWithWatts,
    filter.onlyWithHr,
    filter.minDistanceKm !== '',
    filter.maxDistanceKm !== '',
    filter.minDurationMin !== '',
    filter.maxDurationMin !== '',
    filter.minAvgWatts !== '',
    filter.minAvgHr !== '',
    filter.minAvgCadence !== '',
    filter.minElevationM !== '',
  ].filter(Boolean).length;

  const isModified =
    JSON.stringify(filter) !== JSON.stringify(DEFAULT_FILTER_STATE);

  return (
    <section className="surface p-3.5 sm:p-5 space-y-3 sm:space-y-4">
      {/* Zeile 1: Zeitraum (horizontal scrollbar auf iPhone) + Umgebung */}
      <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 sm:flex-wrap sm:overflow-visible">
          <span className="mr-0.5 inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            <Calendar className="h-3.5 w-3.5 text-strava-400" />
            <span className="hidden sm:inline">Zeitraum</span>
          </span>
          {DATE_PRESETS.map((p) => (
            <button
              key={p.value}
              type="button"
              onClick={() => patch({ datePreset: p.value })}
              className={`chip shrink-0 whitespace-nowrap ${filter.datePreset === p.value ? 'chip-active' : ''}`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-3 gap-1.5 sm:flex sm:flex-wrap sm:items-center">
          {ENV_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => patch({ environment: opt.value })}
              className={`chip justify-center whitespace-nowrap ${filter.environment === opt.value ? 'chip-active' : ''}`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Custom Datumsbereich */}
      {filter.datePreset === 'custom' && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:max-w-md">
          <label className="space-y-1">
            <span className="eyebrow">Von Datum</span>
            <input
              type="date"
              value={filter.customFrom}
              onChange={(e) => patch({ customFrom: e.target.value })}
              className="input-field num"
            />
          </label>
          <label className="space-y-1">
            <span className="eyebrow">Bis Datum</span>
            <input
              type="date"
              value={filter.customTo}
              onChange={(e) => patch({ customTo: e.target.value })}
              className="input-field num"
            />
          </label>
        </div>
      )}

      {/* Zeile 2: Suche + Erweiterte Filter + Trefferzahl */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={filter.searchQuery}
            onChange={(e) => patch({ searchQuery: e.target.value })}
            placeholder="Titel filtern (z. B. VO2max, GA1, Plan 04, Alpe, Recovery …)"
            className="input-field pl-9"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setAdvancedOpen((v) => !v)}
            className={`chip ${advancedOpen || advancedCount > 0 ? 'chip-active' : ''}`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Parameter-Filter
            {advancedCount > 0 && (
              <span className="ml-0.5 rounded-full bg-strava-500 px-1.5 py-0.2 text-[10px] font-bold text-white">
                {advancedCount}
              </span>
            )}
            {advancedOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>

          {isModified && (
            <button
              type="button"
              onClick={() => onChange(DEFAULT_FILTER_STATE)}
              className="chip text-slate-300"
              title="Alle Filter zurücksetzen"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
          )}

          <div className="ml-auto flex items-center gap-1.5 rounded-xl border border-white/10 bg-black/30 px-3 py-1.5 text-xs text-slate-300 num">
            <Filter className="h-3.5 w-3.5 text-cyan-400" />
            <span className="font-semibold text-white">{filteredCount}</span>
            <span className="text-slate-500">/ {totalCount} Fahrten</span>
          </div>
        </div>
      </div>

      {/* Aufklappbare Parameter-Filter */}
      {advancedOpen && (
        <div className="surface-muted p-4 space-y-4">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-xs font-medium text-slate-400">Wochentag:</span>
              <button
                type="button"
                onClick={() => patch({ weekday: null })}
                className={`chip ${filter.weekday === null ? 'chip-active' : ''}`}
              >
                Alle
              </button>
              {WEEKDAY_LABELS.map((day, idx) => (
                <button
                  key={day}
                  type="button"
                  onClick={() => patch({ weekday: filter.weekday === idx ? null : idx })}
                  className={`chip ${filter.weekday === idx ? 'chip-active' : ''}`}
                >
                  {day}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-xs font-medium text-slate-400">Sensorik:</span>
              <button
                type="button"
                onClick={() => patch({ onlyWithCadence: !filter.onlyWithCadence })}
                className={`chip ${filter.onlyWithCadence ? 'chip-active' : ''}`}
              >
                Nur mit Kadenz
              </button>
              <button
                type="button"
                onClick={() => patch({ onlyWithWatts: !filter.onlyWithWatts })}
                className={`chip ${filter.onlyWithWatts ? 'chip-active' : ''}`}
              >
                Nur mit Watt
              </button>
              <button
                type="button"
                onClick={() => patch({ onlyWithHr: !filter.onlyWithHr })}
                className={`chip ${filter.onlyWithHr ? 'chip-active' : ''}`}
              >
                Nur mit Puls
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
            <label className="space-y-1">
              <span className="eyebrow">Min km</span>
              <input
                type="number"
                min={0}
                step="1"
                value={filter.minDistanceKm}
                onChange={(e) => patch({ minDistanceKm: e.target.value })}
                placeholder="0"
                className="input-field num"
              />
            </label>
            <label className="space-y-1">
              <span className="eyebrow">Max km</span>
              <input
                type="number"
                min={0}
                step="1"
                value={filter.maxDistanceKm}
                onChange={(e) => patch({ maxDistanceKm: e.target.value })}
                placeholder="∞"
                className="input-field num"
              />
            </label>
            <label className="space-y-1">
              <span className="eyebrow">Min Dauer (m)</span>
              <input
                type="number"
                min={0}
                step="5"
                value={filter.minDurationMin}
                onChange={(e) => patch({ minDurationMin: e.target.value })}
                placeholder="0"
                className="input-field num"
              />
            </label>
            <label className="space-y-1">
              <span className="eyebrow">Max Dauer (m)</span>
              <input
                type="number"
                min={0}
                step="5"
                value={filter.maxDurationMin}
                onChange={(e) => patch({ maxDurationMin: e.target.value })}
                placeholder="∞"
                className="input-field num"
              />
            </label>
            <label className="space-y-1">
              <span className="eyebrow">Min Ø Watt</span>
              <input
                type="number"
                min={0}
                step="5"
                value={filter.minAvgWatts}
                onChange={(e) => patch({ minAvgWatts: e.target.value })}
                placeholder="W"
                className="input-field num"
              />
            </label>
            <label className="space-y-1">
              <span className="eyebrow">Min Ø Puls</span>
              <input
                type="number"
                min={0}
                step="5"
                value={filter.minAvgHr}
                onChange={(e) => patch({ minAvgHr: e.target.value })}
                placeholder="bpm"
                className="input-field num"
              />
            </label>
            <label className="space-y-1">
              <span className="eyebrow">Min Ø Kadenz</span>
              <input
                type="number"
                min={0}
                step="2"
                value={filter.minAvgCadence}
                onChange={(e) => patch({ minAvgCadence: e.target.value })}
                placeholder="rpm"
                className="input-field num"
              />
            </label>
            <label className="space-y-1">
              <span className="eyebrow">Min Hm</span>
              <input
                type="number"
                min={0}
                step="50"
                value={filter.minElevationM}
                onChange={(e) => patch({ minElevationM: e.target.value })}
                placeholder="Hm"
                className="input-field num"
              />
            </label>
          </div>
        </div>
      )}
    </section>
  );
};
