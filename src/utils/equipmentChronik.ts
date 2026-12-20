import { EnrichedRide } from '../types/chronik';

export interface BikeEquipment {
  bike: string;
  trainer: string;
  powerMeter: string;
  bikeComputer: string;
  shoes: string;
  hrSensor?: string;
  fan?: string;
  wheelset?: string;
  notes?: string;
  customFields?: Record<string, string>;
}

export interface ActivityEquipmentRecord {
  equipment: BikeEquipment;
  source: 'backfill' | 'default' | 'custom';
  updatedAt: number;
}

export type ComponentCategoryKey =
  | 'bike'
  | 'powerMeter'
  | 'hrSensor'
  | 'trainer'
  | 'wheelset'
  | 'fan'
  | 'bikeComputer'
  | 'shoes';

export const COMPONENT_CATEGORY_META: Record<
  ComponentCategoryKey,
  { label: string; plural: string; color: string; shortLabel: string }
> = {
  bike: { label: 'Rad', plural: 'Räder', color: '#fc4c02', shortLabel: 'Räder' },
  powerMeter: { label: 'Wattmesser', plural: 'Wattmesser', color: '#f59e0b', shortLabel: 'Wattmesser' },
  hrSensor: { label: 'HF-Sensor', plural: 'HF-Sensoren', color: '#f43f5e', shortLabel: 'HF-Sensoren' },
  trainer: { label: 'Smart-Trainer', plural: 'Smart-Trainer', color: '#38bdf8', shortLabel: 'Trainer' },
  wheelset: { label: 'Laufradsatz', plural: 'Laufradsätze', color: '#10b981', shortLabel: 'Laufradsätze' },
  fan: { label: 'Lüfter', plural: 'Lüfter', color: '#22d3ee', shortLabel: 'Lüfter' },
  bikeComputer: { label: 'Radcomputer', plural: 'Radcomputer', color: '#a855f7', shortLabel: 'Computer' },
  shoes: { label: 'Radschuhe', plural: 'Radschuhe', color: '#84cc16', shortLabel: 'Schuhe' },
};

export const GARMIN_VECTOR_3_INDOOR_CUTOFF = '2026-12-17';
export const TICKR_FIT_CUTOFF = '2026-11-30';
export const HEADWIND_START_DATE = '2026-11-06';
export const OUTDOOR_WHEELSET_START_DATE = '2024-01-01';

const CLOUD_EQUIP_CACHE_KEY = 'zwift_chronik_analytics_equipment_cache_v1';

export function loadCachedAnalyticsEquipment(): Record<string, ActivityEquipmentRecord> {
  try {
    const raw = localStorage.getItem(CLOUD_EQUIP_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveCachedAnalyticsEquipment(map: Record<string, ActivityEquipmentRecord>): void {
  try {
    localStorage.setItem(CLOUD_EQUIP_CACHE_KEY, JSON.stringify(map));
  } catch {}
}

/**
 * Liefert die eingesetzten Bike-Komponenten für eine Fahrt:
 * 1) Falls in Analytics (Cloud-Sync) individuell hinterlegt → diese übernehmen
 * 2) Sonst exakt nach den historischen Indoor-/Outdoor-Regeln ableiten
 */
export function resolveRideEquipment(
  ride: EnrichedRide,
  overrides?: Record<string, ActivityEquipmentRecord>
): BikeEquipment {
  const custom = overrides?.[ride.id]?.equipment;
  if (custom) return custom;

  const d = ride.dateKey; // YYYY-MM-DD (local)
  if (ride.isIndoor) {
    return {
      bike: 'Trek Madone 4.5',
      trainer: 'Wahoo KICKR CORE',
      powerMeter: d <= GARMIN_VECTOR_3_INDOOR_CUTOFF ? 'Garmin Vector 3' : 'Favero Assioma RL pro 2',
      bikeComputer: 'Wahoo ELEMNT',
      shoes: 'Nike Triathlon',
      hrSensor: d <= TICKR_FIT_CUTOFF ? 'Tickr-Fit' : 'Magene Brustgurt',
      fan: d >= HEADWIND_START_DATE ? 'Wahoo KICKR Headwind' : '',
      wheelset: '',
    };
  }

  return {
    bike: 'Trek Madone 5.2',
    trainer: '',
    powerMeter: 'Garmin Vector 3',
    bikeComputer: 'Wahoo ELEMNT',
    shoes: '',
    hrSensor: '',
    fan: '',
    wheelset: d >= OUTDOOR_WHEELSET_START_DATE ? 'DT Swiss PR 1400 Dicut 32 ORC' : '',
  };
}

export function getRideEquipmentBadges(eq: BikeEquipment): Array<{ key: string; label: string; value: string; color: string }> {
  const out: Array<{ key: string; label: string; value: string; color: string }> = [];
  const order: ComponentCategoryKey[] = [
    'bike',
    'trainer',
    'powerMeter',
    'hrSensor',
    'wheelset',
    'fan',
    'bikeComputer',
    'shoes',
  ];
  for (const k of order) {
    const val = (eq[k] || '').trim();
    if (val) {
      out.push({
        key: k,
        label: COMPONENT_CATEGORY_META[k].label,
        value: val,
        color: COMPONENT_CATEGORY_META[k].color,
      });
    }
  }
  if (eq.customFields) {
    for (const [k, v] of Object.entries(eq.customFields)) {
      if (v && v.trim()) {
        const cleanLabel = k.replace(/^custom_/, '').replace(/_[a-z0-9]+$/, '').replace(/_/g, ' ');
        out.push({ key: k, label: cleanLabel, value: v.trim(), color: '#94a3b8' });
      }
    }
  }
  return out;
}

export interface ComponentChronikStat {
  id: string; // `${category}::${name}`
  category: ComponentCategoryKey;
  categoryLabel: string;
  name: string;
  color: string;
  ridesCount: number;
  indoorCount: number;
  outdoorCount: number;
  totalDistanceKm: number;
  totalMovingTimeSec: number;
  totalElevationM: number;
  totalRevolutions: number;
  totalKilojoules: number;
  totalHeartbeats: number;
  avgWatts: number | null;
  avgHr: number | null;
  maxHr: number | null;
  avgCadence: number | null;
  avgSpeedKmh: number;
  avgWattsPerBpm: number | null;
  avgTorqueNm: number | null;
  firstDateKey: string;
  lastDateKey: string;
  isCurrentlyActive: boolean;
  rides: EnrichedRide[];
}

export function computeComponentStats(
  rides: EnrichedRide[],
  overrides?: Record<string, ActivityEquipmentRecord>
): ComponentChronikStat[] {
  const buckets = new Map<
    string,
    {
      category: ComponentCategoryKey;
      name: string;
      rides: EnrichedRide[];
    }
  >();

  const keys: ComponentCategoryKey[] = [
    'bike',
    'powerMeter',
    'hrSensor',
    'trainer',
    'wheelset',
    'fan',
    'bikeComputer',
    'shoes',
  ];

  for (const ride of rides) {
    const eq = resolveRideEquipment(ride, overrides);
    for (const cat of keys) {
      const name = (eq[cat] || '').trim();
      if (!name) continue;
      const id = `${cat}::${name}`;
      let entry = buckets.get(id);
      if (!entry) {
        entry = { category: cat, name, rides: [] };
        buckets.set(id, entry);
      }
      entry.rides.push(ride);
    }
  }

  const retiredNames = new Set(['tickr-fit']);
  const results: ComponentChronikStat[] = [];

  for (const [id, { category, name, rides: list }] of buckets.entries()) {
    const sorted = [...list].sort((a, b) => a.date.getTime() - b.date.getTime());
    let totalDistanceKm = 0;
    let totalMovingTimeSec = 0;
    let totalElevationM = 0;
    let totalRevolutions = 0;
    let totalKilojoules = 0;
    let totalHeartbeats = 0;
    let indoorCount = 0;
    let outdoorCount = 0;

    let wattsWeightedSum = 0;
    let wattsTimeSec = 0;
    let hrWeightedSum = 0;
    let hrTimeSec = 0;
    let maxHr: number | null = null;
    let cadWeightedSum = 0;
    let cadTimeSec = 0;
    let effWeightedSum = 0;
    let effTimeSec = 0;
    let torqueWeightedSum = 0;
    let torqueTimeSec = 0;

    for (const r of sorted) {
      totalDistanceKm += r.distanceKm;
      totalMovingTimeSec += r.movingTimeSec;
      totalElevationM += r.elevationM;
      if (r.revolutions) totalRevolutions += r.revolutions;
      if (r.kilojoules) totalKilojoules += r.kilojoules;
      if (r.heartbeats) totalHeartbeats += r.heartbeats;
      if (r.isIndoor) indoorCount++;
      else outdoorCount++;

      if (r.avgWatts !== null && r.movingTimeSec > 0) {
        wattsWeightedSum += r.avgWatts * r.movingTimeSec;
        wattsTimeSec += r.movingTimeSec;
      }
      if (r.avgHr !== null && r.movingTimeSec > 0) {
        hrWeightedSum += r.avgHr * r.movingTimeSec;
        hrTimeSec += r.movingTimeSec;
      }
      if (r.maxHr !== null && (maxHr === null || r.maxHr > maxHr)) {
        maxHr = r.maxHr;
      }
      if (r.avgCadence !== null && r.movingTimeSec > 0) {
        cadWeightedSum += r.avgCadence * r.movingTimeSec;
        cadTimeSec += r.movingTimeSec;
      }
      if (r.wattsPerBpm !== null && r.movingTimeSec > 0) {
        effWeightedSum += r.wattsPerBpm * r.movingTimeSec;
        effTimeSec += r.movingTimeSec;
      }
      if (r.torqueNm !== null && r.movingTimeSec > 0) {
        torqueWeightedSum += r.torqueNm * r.movingTimeSec;
        torqueTimeSec += r.movingTimeSec;
      }
    }

    const avgSpeedKmh = totalMovingTimeSec > 0 ? totalDistanceKm / (totalMovingTimeSec / 3600) : 0;
    const isCurrentlyActive = !retiredNames.has(name.toLowerCase());

    results.push({
      id,
      category,
      categoryLabel: COMPONENT_CATEGORY_META[category].label,
      name,
      color: COMPONENT_CATEGORY_META[category].color,
      ridesCount: sorted.length,
      indoorCount,
      outdoorCount,
      totalDistanceKm,
      totalMovingTimeSec,
      totalElevationM,
      totalRevolutions,
      totalKilojoules,
      totalHeartbeats,
      avgWatts: wattsTimeSec > 0 ? wattsWeightedSum / wattsTimeSec : null,
      avgHr: hrTimeSec > 0 ? hrWeightedSum / hrTimeSec : null,
      maxHr,
      avgCadence: cadTimeSec > 0 ? cadWeightedSum / cadTimeSec : null,
      avgSpeedKmh,
      avgWattsPerBpm: effTimeSec > 0 ? effWeightedSum / effTimeSec : null,
      avgTorqueNm: torqueTimeSec > 0 ? torqueWeightedSum / torqueTimeSec : null,
      firstDateKey: sorted[0]?.dateKey || '',
      lastDateKey: sorted[sorted.length - 1]?.dateKey || '',
      isCurrentlyActive,
      rides: [...sorted].reverse(), // neueste zuerst
    });
  }

  return results.sort((a, b) => b.totalMovingTimeSec - a.totalMovingTimeSec);
}

export interface HeadToHeadSide {
  label: string;
  subLabel: string;
  ridesCount: number;
  totalHours: number;
  totalDistanceKm: number;
  totalRevolutions: number;
  avgWatts: number | null;
  avgHr: number | null;
  maxHr: number | null;
  avgCadence: number | null;
  avgWattsPerBpm: number | null;
  avgTorqueNm: number | null;
  avgSpeedKmh: number;
}

function summarizeRideSubset(label: string, subLabel: string, rides: EnrichedRide[]): HeadToHeadSide {
  let dist = 0;
  let sec = 0;
  let revs = 0;
  let wSum = 0;
  let wSec = 0;
  let hrSum = 0;
  let hrSec = 0;
  let maxHr: number | null = null;
  let cadSum = 0;
  let cadSec = 0;
  let effSum = 0;
  let effSec = 0;
  let tqSum = 0;
  let tqSec = 0;

  for (const r of rides) {
    dist += r.distanceKm;
    sec += r.movingTimeSec;
    if (r.revolutions) revs += r.revolutions;
    if (r.avgWatts !== null) {
      wSum += r.avgWatts * r.movingTimeSec;
      wSec += r.movingTimeSec;
    }
    if (r.avgHr !== null) {
      hrSum += r.avgHr * r.movingTimeSec;
      hrSec += r.movingTimeSec;
    }
    if (r.maxHr !== null && (maxHr === null || r.maxHr > maxHr)) maxHr = r.maxHr;
    if (r.avgCadence !== null) {
      cadSum += r.avgCadence * r.movingTimeSec;
      cadSec += r.movingTimeSec;
    }
    if (r.wattsPerBpm !== null) {
      effSum += r.wattsPerBpm * r.movingTimeSec;
      effSec += r.movingTimeSec;
    }
    if (r.torqueNm !== null) {
      tqSum += r.torqueNm * r.movingTimeSec;
      tqSec += r.movingTimeSec;
    }
  }

  return {
    label,
    subLabel,
    ridesCount: rides.length,
    totalHours: sec / 3600,
    totalDistanceKm: dist,
    totalRevolutions: revs,
    avgWatts: wSec > 0 ? wSum / wSec : null,
    avgHr: hrSec > 0 ? hrSum / hrSec : null,
    maxHr,
    avgCadence: cadSec > 0 ? cadSum / cadSec : null,
    avgWattsPerBpm: effSec > 0 ? effSum / effSec : null,
    avgTorqueNm: tqSec > 0 ? tqSum / tqSec : null,
    avgSpeedKmh: sec > 0 ? dist / (sec / 3600) : 0,
  };
}

export interface EquipmentComparison {
  id: 'powerMeter' | 'hrSensor' | 'headwind' | 'bikes';
  title: string;
  subtitle: string;
  left: HeadToHeadSide;
  right: HeadToHeadSide;
  accentLeft: string;
  accentRight: string;
}

export function computeEquipmentComparisons(
  rides: EnrichedRide[],
  overrides?: Record<string, ActivityEquipmentRecord>
): EquipmentComparison[] {
  const indoorRides = rides.filter((r) => r.isIndoor);
  const outdoorRides = rides.filter((r) => !r.isIndoor);

  const vector3Indoor = indoorRides.filter(
    (r) => resolveRideEquipment(r, overrides).powerMeter === 'Garmin Vector 3'
  );
  const faveroIndoor = indoorRides.filter(
    (r) => resolveRideEquipment(r, overrides).powerMeter === 'Favero Assioma RL pro 2'
  );

  const tickrRides = indoorRides.filter(
    (r) => resolveRideEquipment(r, overrides).hrSensor === 'Tickr-Fit'
  );
  const mageneRides = indoorRides.filter(
    (r) => resolveRideEquipment(r, overrides).hrSensor === 'Magene Brustgurt'
  );

  const noHeadwindIndoor = indoorRides.filter(
    (r) => !resolveRideEquipment(r, overrides).fan
  );
  const withHeadwindIndoor = indoorRides.filter(
    (r) => resolveRideEquipment(r, overrides).fan === 'Wahoo KICKR Headwind'
  );

  const madone45 = rides.filter(
    (r) => resolveRideEquipment(r, overrides).bike === 'Trek Madone 4.5'
  );
  const madone52 = rides.filter(
    (r) => resolveRideEquipment(r, overrides).bike === 'Trek Madone 5.2'
  );

  return [
    {
      id: 'powerMeter',
      title: 'Wattmesser-Duell (Indoor)',
      subtitle: 'Wechsel am 18.12.2026: Vergleich Leistung, Effizienz & Drehmoment',
      left: summarizeRideSubset('Garmin Vector 3', 'Indoor bis 17.12.2026', vector3Indoor),
      right: summarizeRideSubset('Favero Assioma RL pro 2', 'Indoor ab 18.12.2026', faveroIndoor),
      accentLeft: '#f59e0b',
      accentRight: '#fc4c02',
    },
    {
      id: 'hrSensor',
      title: 'HF-Sensor-Duell (Indoor)',
      subtitle: 'Wechsel am 01.12.2026: Optisch (Armband) vs. EKG-Brustgurt',
      left: summarizeRideSubset('Tickr-Fit', 'Bis 30.11.2026', tickrRides),
      right: summarizeRideSubset('Magene Brustgurt', 'Ab 01.12.2026', mageneRides),
      accentLeft: '#fb7185',
      accentRight: '#f43f5e',
    },
    {
      id: 'headwind',
      title: 'Kühlungs-Effekt: Wahoo KICKR Headwind',
      subtitle: 'Indoor-Training vor vs. ab 06.11.2026 mit aktiver Fahrtwind-Kühlung',
      left: summarizeRideSubset('Ohne KICKR Headwind', 'Indoor vor 06.11.2026', noHeadwindIndoor),
      right: summarizeRideSubset('Mit KICKR Headwind', 'Indoor ab 06.11.2026', withHeadwindIndoor),
      accentLeft: '#94a3b8',
      accentRight: '#22d3ee',
    },
    {
      id: 'bikes',
      title: 'Räder-Duell: Indoor vs. Outdoor',
      subtitle: 'Trek Madone 4.5 (Smart-Trainer) vs. Trek Madone 5.2 (Straße)',
      left: summarizeRideSubset('Trek Madone 4.5', 'Indoor · KICKR CORE', madone45),
      right: summarizeRideSubset('Trek Madone 5.2', 'Outdoor · DT Swiss PR 1400', madone52.length ? madone52 : outdoorRides),
      accentLeft: '#38bdf8',
      accentRight: '#10b981',
    },
  ];
}

export interface MonthlyComponentSeriesPoint {
  monthKey: string;
  label: string;
  [seriesName: string]: string | number;
}

export function buildMonthlyComponentSeries(
  rides: EnrichedRide[],
  category: ComponentCategoryKey,
  metric: 'hours' | 'distanceKm' | 'revolutions' | 'kilojoules',
  overrides?: Record<string, ActivityEquipmentRecord>
): { data: MonthlyComponentSeriesPoint[]; seriesNames: string[] } {
  const monthMap = new Map<string, Record<string, number>>();
  const seriesTotals = new Map<string, number>();

  for (const r of rides) {
    const eq = resolveRideEquipment(r, overrides);
    const name = (eq[category] || '').trim() || (category === 'fan' && r.isIndoor ? 'Ohne Lüfter' : '');
    if (!name) continue;
    let val = 0;
    if (metric === 'hours') val = r.movingTimeSec / 3600;
    else if (metric === 'distanceKm') val = r.distanceKm;
    else if (metric === 'revolutions') val = (r.revolutions || 0) / 1000; // in Tsd.
    else if (metric === 'kilojoules') val = r.kilojoules || 0;

    let m = monthMap.get(r.monthKey);
    if (!m) {
      m = {};
      monthMap.set(r.monthKey, m);
    }
    m[name] = (m[name] || 0) + val;
    seriesTotals.set(name, (seriesTotals.get(name) || 0) + val);
  }

  const seriesNames = Array.from(seriesTotals.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([n]) => n);

  const monthKeys = Array.from(monthMap.keys()).sort();
  const monthNames = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];

  const data: MonthlyComponentSeriesPoint[] = monthKeys.map((mk) => {
    const [yr, mo] = mk.split('-');
    const mIdx = Math.max(0, Math.min(11, Number(mo) - 1));
    const point: MonthlyComponentSeriesPoint = {
      monthKey: mk,
      label: `${monthNames[mIdx]} ${yr.slice(2)}`,
    };
    const vals = monthMap.get(mk) || {};
    for (const s of seriesNames) {
      point[s] = Number((vals[s] || 0).toFixed(1));
    }
    return point;
  });

  return { data, seriesNames };
}

export interface HardwareMilestone {
  dateKey: string;
  dateFormatted: string;
  title: string;
  detail: string;
  badge: string;
  color: string;
  ridesAfter: number;
  hoursAfter: number;
  kmAfter: number;
}

export function buildHardwareMilestones(
  rides: EnrichedRide[],
  overrides?: Record<string, ActivityEquipmentRecord>
): HardwareMilestone[] {
  const defs: Array<{
    dateKey: string;
    dateFormatted: string;
    title: string;
    detail: string;
    badge: string;
    color: string;
    match: (r: EnrichedRide, eq: BikeEquipment) => boolean;
  }> = [
    {
      dateKey: '2026-12-18',
      dateFormatted: '18.12.2026',
      title: 'Favero Assioma RL pro 2 im Indoor-Einsatz',
      detail: 'Ablösung der Garmin Vector 3 Pedale auf dem Trek Madone 4.5 (Smart-Trainer)',
      badge: 'Wattmesser',
      color: '#fc4c02',
      match: (r, eq) => r.isIndoor && eq.powerMeter === 'Favero Assioma RL pro 2',
    },
    {
      dateKey: '2026-12-01',
      dateFormatted: '01.12.2026',
      title: 'Umstieg auf Magene Brustgurt (EKG)',
      detail: 'Wechsel vom optischen Tickr-Fit Armband auf Brustgurt-Messung für höhere Präzision',
      badge: 'HF-Sensor',
      color: '#f43f5e',
      match: (r, eq) => r.isIndoor && eq.hrSensor === 'Magene Brustgurt',
    },
    {
      dateKey: '2026-11-06',
      dateFormatted: '06.11.2026',
      title: 'Wahoo KICKR Headwind integriert',
      detail: 'Aktive herzfrequenz-/geschwindigkeitsgesteuerte Kühlung im Indoor-Setup',
      badge: 'Lüfter',
      color: '#22d3ee',
      match: (r, eq) => r.isIndoor && eq.fan === 'Wahoo KICKR Headwind',
    },
    {
      dateKey: '2024-01-01',
      dateFormatted: 'Saison 2024',
      title: 'DT Swiss PR 1400 Dicut 32 ORC (Outdoor)',
      detail: 'Neuer Laufradsatz am Trek Madone 5.2 mit Garmin Vector 3 & Wahoo ELEMNT',
      badge: 'Laufradsatz',
      color: '#10b981',
      match: (r, eq) => !r.isIndoor && eq.wheelset === 'DT Swiss PR 1400 Dicut 32 ORC',
    },
  ];

  return defs.map((d) => {
    const matched = rides.filter((r) => d.match(r, resolveRideEquipment(r, overrides)));
    return {
      dateKey: d.dateKey,
      dateFormatted: d.dateFormatted,
      title: d.title,
      detail: d.detail,
      badge: d.badge,
      color: d.color,
      ridesAfter: matched.length,
      hoursAfter: matched.reduce((s, r) => s + r.movingTimeSec, 0) / 3600,
      kmAfter: matched.reduce((s, r) => s + r.distanceKm, 0),
    };
  });
}

export interface MaintenanceRadarItem {
  id: string;
  componentName: string;
  taskLabel: string;
  currentValue: number;
  intervalValue: number;
  unit: string;
  percent: number;
  secondaryInfo: string;
  color: string;
}

export function buildMaintenanceRadar(stats: ComponentChronikStat[]): MaintenanceRadarItem[] {
  const find = (cat: ComponentCategoryKey, name: string) =>
    stats.find((s) => s.category === cat && s.name === name);

  const items: MaintenanceRadarItem[] = [];

  const madone45 = find('bike', 'Trek Madone 4.5');
  if (madone45) {
    const revsM = madone45.totalRevolutions;
    items.push({
      id: 'm45-chain',
      componentName: 'Trek Madone 4.5 (Indoor)',
      taskLabel: 'Ketten- & Antriebs-Check (Richtwert 4.000 km)',
      currentValue: Math.round(madone45.totalDistanceKm),
      intervalValue: 4000,
      unit: 'km',
      percent: Math.min(100, (madone45.totalDistanceKm / 4000) * 100),
      secondaryInfo: `${(madone45.totalMovingTimeSec / 3600).toFixed(1)} h · ${Math.round(revsM / 1000)} Tsd. Kurbelumdr.`,
      color: '#38bdf8',
    });
  }

  const madone52 = find('bike', 'Trek Madone 5.2');
  if (madone52) {
    items.push({
      id: 'm52-chain',
      componentName: 'Trek Madone 5.2 (Outdoor)',
      taskLabel: 'Kette, Reifen & Bremsbeläge (Richtwert 3.500 km)',
      currentValue: Math.round(madone52.totalDistanceKm),
      intervalValue: 3500,
      unit: 'km',
      percent: Math.min(100, (madone52.totalDistanceKm / 3500) * 100),
      secondaryInfo: `${(madone52.totalMovingTimeSec / 3600).toFixed(1)} h · ${Math.round(madone52.totalElevationM)} Hm`,
      color: '#10b981',
    });
  }

  const dtSwiss = find('wheelset', 'DT Swiss PR 1400 Dicut 32 ORC');
  if (dtSwiss) {
    items.push({
      id: 'dtswiss-hub',
      componentName: 'DT Swiss PR 1400 Dicut 32 ORC',
      taskLabel: 'Freilauf-Fett & Lager-Check (Richtwert 5.000 km)',
      currentValue: Math.round(dtSwiss.totalDistanceKm),
      intervalValue: 5000,
      unit: 'km',
      percent: Math.min(100, (dtSwiss.totalDistanceKm / 5000) * 100),
      secondaryInfo: `${dtSwiss.ridesCount} Outdoor-Fahrten seit ${dtSwiss.firstDateKey}`,
      color: '#34d399',
    });
  }

  const shoes = find('shoes', 'Nike Triathlon');
  if (shoes) {
    const hrs = shoes.totalMovingTimeSec / 3600;
    items.push({
      id: 'shoes-cleats',
      componentName: 'Nike Triathlon Schuhe',
      taskLabel: 'Cleats / Schuhplatten-Check (Richtwert 150 h)',
      currentValue: Number(hrs.toFixed(1)),
      intervalValue: 150,
      unit: 'h',
      percent: Math.min(100, (hrs / 150) * 100),
      secondaryInfo: `${Math.round(shoes.totalDistanceKm)} km · ${shoes.ridesCount} Einheiten`,
      color: '#84cc16',
    });
  }

  const kickr = find('trainer', 'Wahoo KICKR CORE');
  if (kickr) {
    const hrs = kickr.totalMovingTimeSec / 3600;
    items.push({
      id: 'kickr-service',
      componentName: 'Wahoo KICKR CORE',
      taskLabel: 'Riemen-, Kassetten- & Spindown-Check (Richtwert 200 h)',
      currentValue: Number(hrs.toFixed(1)),
      intervalValue: 200,
      unit: 'h',
      percent: Math.min(100, (hrs / 200) * 100),
      secondaryInfo: `${Math.round(kickr.totalKilojoules / 1000)} MJ Arbeit · ${kickr.ridesCount} Indoor-Fahrten`,
      color: '#f59e0b',
    });
  }

  return items;
}
