import React from 'react';
import { ExternalLink, Wrench, X } from 'lucide-react';
import { EnrichedRide } from '../types/chronik';
import { fmtDec1, fmtDec2, fmtDuration, fmtInt } from '../utils/chronikMath';
import {
  ActivityEquipmentRecord,
  getRideEquipmentBadges,
  resolveRideEquipment,
} from '../utils/equipmentChronik';

interface Props {
  ride: EnrichedRide | null;
  equipmentOverrides?: Record<string, ActivityEquipmentRecord>;
  onClose: () => void;
}

export const RideDetailModal: React.FC<Props> = ({ ride, equipmentOverrides, onClose }) => {
  if (!ride) return null;

  const isDemo = Number(ride.id) >= 900100 && Number(ride.id) <= 900200;
  const equipmentBadges = getRideEquipmentBadges(resolveRideEquipment(ride, equipmentOverrides));

  const groups: { title: string; items: { label: string; value: string; badge: 'M' | 'B' }[] }[] = [
    {
      title: 'Kadenz & Kurbelumdrehungen',
      items: [
        {
          label: 'Kurbelumdrehungen gesamt',
          value: ride.revolutions !== null ? `${fmtInt(ride.revolutions)} Umdr.` : '–',
          badge: 'B',
        },
        {
          label: 'Ø Trittfrequenz',
          value: ride.avgCadence !== null ? `${fmtDec1(ride.avgCadence)} rpm` : '–',
          badge: 'M',
        },
        {
          label: 'Umdrehungen pro km',
          value: ride.revolutionsPerKm !== null ? `${fmtInt(ride.revolutionsPerKm)} Umdr./km` : '–',
          badge: 'B',
        },
        {
          label: 'Ø Kurbel-Drehmoment',
          value: ride.torqueNm !== null ? `${fmtDec1(ride.torqueNm)} Nm` : '–',
          badge: 'B',
        },
      ],
    },
    {
      title: 'Leistung & Arbeit',
      items: [
        {
          label: 'Ø Leistung',
          value: ride.avgWatts !== null ? `${fmtInt(ride.avgWatts)} W` : '–',
          badge: 'M',
        },
        {
          label: 'Gewichtete Leistung (NP)',
          value: ride.weightedWatts !== null ? `${fmtInt(ride.weightedWatts)} W` : '–',
          badge: 'M',
        },
        {
          label: 'Leistung pro kg',
          value: ride.wattsPerKg !== null ? `${fmtDec2(ride.wattsPerKg)} W/kg` : '–',
          badge: 'B',
        },
        {
          label: 'Mechanische Arbeit',
          value: ride.kilojoules !== null ? `${fmtInt(ride.kilojoules)} kJ` : '–',
          badge: 'M',
        },
        {
          label: 'Variabilitäts-Index (NP / Ø W)',
          value: ride.variabilityIndex !== null ? fmtDec2(ride.variabilityIndex) : '–',
          badge: 'B',
        },
      ],
    },
    {
      title: 'Herzfrequenz & Effizienz',
      items: [
        {
          label: 'Ø Herzfrequenz',
          value: ride.avgHr !== null ? `${fmtInt(ride.avgHr)} bpm` : '–',
          badge: 'M',
        },
        {
          label: 'Max. Herzfrequenz',
          value: ride.maxHr !== null ? `${fmtInt(ride.maxHr)} bpm` : '–',
          badge: 'M',
        },
        {
          label: 'Herzschläge im Sattel',
          value: ride.heartbeats !== null ? `${fmtInt(ride.heartbeats)} Schläge` : '–',
          badge: 'B',
        },
        {
          label: 'Herzschläge pro km',
          value: ride.heartbeatsPerKm !== null ? `${fmtInt(ride.heartbeatsPerKm)} Schl./km` : '–',
          badge: 'B',
        },
        {
          label: 'Effizienz (Watt / Puls)',
          value: ride.wattsPerBpm !== null ? `${fmtDec2(ride.wattsPerBpm)} W/bpm` : '–',
          badge: 'B',
        },
        {
          label: 'Relativer Aufwand (Strava)',
          value: ride.sufferScore !== null ? `${fmtInt(ride.sufferScore)} Pkt.` : '–',
          badge: 'M',
        },
      ],
    },
    {
      title: 'Strecke, Zeit & Höhenprofil',
      items: [
        { label: 'Distanz', value: `${fmtDec1(ride.distanceKm)} km`, badge: 'M' },
        { label: 'Fahrzeit (bewegt)', value: fmtDuration(ride.movingTimeSec), badge: 'M' },
        { label: 'Gesamtzeit (inkl. Pausen)', value: fmtDuration(ride.elapsedTimeSec), badge: 'M' },
        { label: 'Ø Tempo', value: `${fmtDec1(ride.avgSpeedKmh)} km/h`, badge: 'M' },
        {
          label: 'Top-Speed',
          value: ride.maxSpeedKmh !== null ? `${fmtDec1(ride.maxSpeedKmh)} km/h` : '–',
          badge: 'M',
        },
        { label: 'Höhenmeter', value: `${fmtInt(ride.elevationM)} Hm`, badge: 'M' },
        {
          label: 'Steigungsdichte',
          value: ride.elevationPer100Km !== null ? `${fmtInt(ride.elevationPer100Km)} Hm/100km` : '–',
          badge: 'B',
        },
        {
          label: 'Steiggeschwindigkeit (VAM)',
          value: ride.vam !== null ? `${fmtInt(ride.vam)} Hm/h` : '–',
          badge: 'B',
        },
      ],
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 p-0 sm:p-4 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-white/10 bg-ink-900/95 p-5 sm:p-6 shadow-2xl space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-white/[0.08] pb-4">
          <div>
            <div className="flex items-center gap-2">
              <span
                className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                  ride.isIndoor
                    ? 'bg-cyan-500/15 text-cyan-300'
                    : 'bg-strava-500/15 text-orange-300'
                }`}
              >
                {ride.sportLabel}
              </span>
              <span className="text-xs text-slate-400">
                {ride.date.toLocaleDateString('de-DE', {
                  weekday: 'long',
                  day: '2-digit',
                  month: 'long',
                  year: 'numeric',
                })}{' '}
                ·{' '}
                {ride.date.toLocaleTimeString('de-DE', {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            </div>
            <h3 className="mt-1.5 text-lg sm:text-xl font-bold text-white">{ride.name}</h3>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-white/10 bg-white/[0.05] p-2 text-slate-400 hover:bg-white/10 hover:text-white"
            aria-label="Schließen"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {groups.map((grp) => (
            <div key={grp.title} className="surface-muted p-4 space-y-2.5">
              <h4 className="eyebrow text-slate-300">{grp.title}</h4>
              <div className="space-y-2">
                {grp.items.map((item) => (
                  <div
                    key={item.label}
                    className="flex items-center justify-between gap-2 text-xs sm:text-sm"
                  >
                    <span className="text-slate-400">
                      {item.label}{' '}
                      <span className="text-[10px] text-slate-500">[{item.badge}]</span>
                    </span>
                    <span className="font-semibold text-white num">{item.value}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        {equipmentBadges.length > 0 && (
          <div className="surface-muted p-4 space-y-2.5">
            <div className="flex items-center gap-1.5">
              <Wrench className="h-3.5 w-3.5 text-strava-400" />
              <h4 className="eyebrow text-slate-300">Eingesetzte Bike-Komponenten</h4>
            </div>
            <div className="flex flex-wrap gap-2">
              {equipmentBadges.map((b) => (
                <div
                  key={b.key}
                  className="rounded-xl border border-white/[0.08] bg-black/30 px-2.5 py-1.5 text-xs"
                >
                  <span className="block text-[10px]" style={{ color: b.color }}>
                    {b.label}
                  </span>
                  <span className="font-semibold text-white">{b.value}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex items-center justify-between border-t border-white/[0.08] pt-4 text-xs text-slate-400">
          <span>[M] = Strava-Messwert · [B] = Exakt berechnete Kennzahl</span>
          {!isDemo && (
            <a
              href={`https://www.strava.com/activities/${ride.id}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl bg-strava-500/20 px-3 py-1.5 font-medium text-orange-200 hover:bg-strava-500/30"
            >
              In Strava öffnen
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </div>
      </div>
    </div>
  );
};
