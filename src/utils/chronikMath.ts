import {
  ChronikRecord,
  EnrichedRide,
  FilterState,
  MetricDefinition,
  MetricKey,
  PeriodBucket,
  PeriodGranularity,
  StravaActivity,
  SummaryStats,
} from '../types/chronik';

export const WEEKDAY_LABELS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
export const WEEKDAY_FULL = [
  'Montag',
  'Dienstag',
  'Mittwoch',
  'Donnerstag',
  'Freitag',
  'Samstag',
  'Sonntag',
];

export const DEFAULT_FILTER_STATE: FilterState = {
  datePreset: '90d',
  customFrom: '',
  customTo: '',
  environment: 'all',
  searchQuery: '',
  weekday: null,
  onlyWithCadence: false,
  onlyWithWatts: false,
  onlyWithHr: false,
  minDistanceKm: '',
  maxDistanceKm: '',
  minDurationMin: '',
  maxDurationMin: '',
  minAvgWatts: '',
  minAvgHr: '',
  minAvgCadence: '',
  minElevationM: '',
};

const nf0 = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const nf2 = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function fmtInt(n: number): string {
  return nf0.format(Math.round(n));
}

export function fmtDec1(n: number): string {
  return nf1.format(n);
}

export function fmtDec2(n: number): string {
  return nf2.format(n);
}

export function fmtDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) {
    return `${h}h ${String(m).padStart(2, '0')}m`;
  }
  return `${m}:${String(rem).padStart(2, '0')}`;
}

export function fmtDurationLong(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return `${fmtInt(h)}h ${String(m).padStart(2, '0')}m`;
}

export function getLocalDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getIsoWeekKey(d: Date): string {
  const target = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNr = (target.getUTCDay() + 6) % 7;
  target.setUTCDate(target.getUTCDate() - dayNr + 3);
  const firstThursday = new Date(Date.UTC(target.getUTCFullYear(), 0, 4));
  const diff = target.getTime() - firstThursday.getTime();
  const week = 1 + Math.round(diff / (7 * 24 * 3600 * 1000));
  return `${target.getUTCFullYear()}-KW${String(week).padStart(2, '0')}`;
}

export function enrichActivities(activities: StravaActivity[], weightKg = 94): EnrichedRide[] {
  return activities
    .map((raw): EnrichedRide => {
      const date = new Date(raw.start_date);
      const isIndoor =
        raw.type === 'VirtualRide' ||
        raw.sport_type === 'VirtualRide' ||
        Boolean(raw.trainer) ||
        /\b(zwift|rouvy|mywhoosh|wahoo|kickr|indoor|erg)\b/i.test(raw.name || '');

      const distanceKm = (raw.distance || 0) / 1000;
      const movingTimeSec = Math.max(0, raw.moving_time || 0);
      const elapsedTimeSec = Math.max(movingTimeSec, raw.elapsed_time || movingTimeSec);
      const movingTimeHours = movingTimeSec / 3600;
      const elevationM = Math.max(0, raw.total_elevation_gain || 0);

      const avgSpeedKmh =
        raw.average_speed && raw.average_speed > 0
          ? raw.average_speed * 3.6
          : movingTimeSec > 0 && raw.distance > 0
            ? (raw.distance / movingTimeSec) * 3.6
            : 0;

      const maxSpeedKmh = raw.max_speed && raw.max_speed > 0 ? raw.max_speed * 3.6 : null;
      const avgHr = raw.average_heartrate && raw.average_heartrate > 0 ? raw.average_heartrate : null;
      const maxHr = raw.max_heartrate && raw.max_heartrate > 0 ? raw.max_heartrate : null;
      const avgCadence = raw.average_cadence && raw.average_cadence > 0 ? raw.average_cadence : null;
      const avgWatts = raw.average_watts && raw.average_watts > 0 ? raw.average_watts : null;
      const weightedWatts =
        raw.weighted_average_watts && raw.weighted_average_watts > 0 ? raw.weighted_average_watts : null;
      const maxWatts = raw.max_watts && raw.max_watts > 0 ? raw.max_watts : null;
      const kilojoules =
        raw.kilojoules && raw.kilojoules > 0
          ? raw.kilojoules
          : avgWatts && movingTimeSec > 0
            ? Math.round((avgWatts * movingTimeSec) / 1000)
            : null;
      const sufferScore = raw.suffer_score && raw.suffer_score > 0 ? raw.suffer_score : null;

      // Berechnungen [B]
      const revolutions =
        avgCadence && movingTimeSec > 0 ? Math.round((movingTimeSec / 60) * avgCadence) : null;
      const revolutionsPerKm = revolutions && distanceKm > 0.2 ? revolutions / distanceKm : null;

      const heartbeats = avgHr && movingTimeSec > 0 ? Math.round((movingTimeSec / 60) * avgHr) : null;
      const heartbeatsPerKm = heartbeats && distanceKm > 0.2 ? heartbeats / distanceKm : null;

      const wattsPerKg = avgWatts && weightKg > 0 ? avgWatts / weightKg : null;
      const wattsPerBpm = avgWatts && avgHr ? avgWatts / avgHr : null;
      const torqueNm =
        avgWatts && avgCadence ? avgWatts / (2 * Math.PI * (avgCadence / 60)) : null;

      const elevationPer100Km = distanceKm > 0.2 ? (elevationM / distanceKm) * 100 : null;
      const vam = movingTimeHours > 0.05 ? elevationM / movingTimeHours : null;
      const variabilityIndex = weightedWatts && avgWatts ? weightedWatts / avgWatts : null;

      const weekdayIndex = (date.getDay() + 6) % 7; // 0 = Mo .. 6 = So
      const hourOfDay = date.getHours();

      return {
        raw,
        id: String(raw.id),
        name: raw.name || 'Ohne Titel',
        date,
        dateKey: getLocalDateKey(date),
        weekKey: getIsoWeekKey(date),
        monthKey: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`,
        yearKey: String(date.getFullYear()),
        weekdayIndex,
        hourOfDay,
        isIndoor,
        sportLabel: isIndoor ? 'Indoor / Zwift' : 'Outdoor / Rennrad',
        distanceKm,
        movingTimeSec,
        elapsedTimeSec,
        elevationM,
        avgSpeedKmh,
        maxSpeedKmh,
        avgHr,
        maxHr,
        avgCadence,
        avgWatts,
        weightedWatts,
        maxWatts,
        kilojoules,
        sufferScore,
        revolutions,
        revolutionsPerKm,
        heartbeats,
        heartbeatsPerKm,
        wattsPerKg,
        wattsPerBpm,
        torqueNm,
        elevationPer100Km,
        vam,
        variabilityIndex,
        pauseSec: Math.max(0, elapsedTimeSec - movingTimeSec),
      };
    })
    .sort((a, b) => b.date.getTime() - a.date.getTime());
}

export function applyFilters(rides: EnrichedRide[], filter: FilterState): EnrichedRide[] {
  const now = new Date();
  let minTime: number | null = null;
  let maxTime: number | null = null;

  if (filter.datePreset === '7d') {
    minTime = now.getTime() - 7 * 86400_000;
  } else if (filter.datePreset === '14d') {
    minTime = now.getTime() - 14 * 86400_000;
  } else if (filter.datePreset === '30d') {
    minTime = now.getTime() - 30 * 86400_000;
  } else if (filter.datePreset === '90d') {
    minTime = now.getTime() - 90 * 86400_000;
  } else if (filter.datePreset === '180d') {
    minTime = now.getTime() - 180 * 86400_000;
  } else if (filter.datePreset === '365d') {
    minTime = now.getTime() - 365 * 86400_000;
  } else if (filter.datePreset === 'ytd') {
    minTime = new Date(now.getFullYear(), 0, 1).getTime();
  } else if (filter.datePreset === 'lastYear') {
    minTime = new Date(now.getFullYear() - 1, 0, 1).getTime();
    maxTime = new Date(now.getFullYear() - 1, 11, 31, 23, 59, 59, 999).getTime();
  } else if (filter.datePreset === 'custom') {
    if (filter.customFrom) minTime = new Date(`${filter.customFrom}T00:00:00`).getTime();
    if (filter.customTo) maxTime = new Date(`${filter.customTo}T23:59:59.999`).getTime();
  }

  const q = filter.searchQuery.trim().toLowerCase();
  const minDist = filter.minDistanceKm !== '' ? Number(filter.minDistanceKm) : null;
  const maxDist = filter.maxDistanceKm !== '' ? Number(filter.maxDistanceKm) : null;
  const minDur = filter.minDurationMin !== '' ? Number(filter.minDurationMin) * 60 : null;
  const maxDur = filter.maxDurationMin !== '' ? Number(filter.maxDurationMin) * 60 : null;
  const minW = filter.minAvgWatts !== '' ? Number(filter.minAvgWatts) : null;
  const minHr = filter.minAvgHr !== '' ? Number(filter.minAvgHr) : null;
  const minCad = filter.minAvgCadence !== '' ? Number(filter.minAvgCadence) : null;
  const minElev = filter.minElevationM !== '' ? Number(filter.minElevationM) : null;

  return rides.filter((r) => {
    const t = r.date.getTime();
    if (minTime !== null && t < minTime) return false;
    if (maxTime !== null && t > maxTime) return false;
    if (filter.environment === 'indoor' && !r.isIndoor) return false;
    if (filter.environment === 'outdoor' && r.isIndoor) return false;
    if (filter.weekday !== null && r.weekdayIndex !== filter.weekday) return false;
    if (q && !r.name.toLowerCase().includes(q)) return false;

    if (filter.onlyWithCadence && r.avgCadence === null) return false;
    if (filter.onlyWithWatts && r.avgWatts === null) return false;
    if (filter.onlyWithHr && r.avgHr === null) return false;

    if (minDist !== null && Number.isFinite(minDist) && r.distanceKm < minDist) return false;
    if (maxDist !== null && Number.isFinite(maxDist) && r.distanceKm > maxDist) return false;
    if (minDur !== null && Number.isFinite(minDur) && r.movingTimeSec < minDur) return false;
    if (maxDur !== null && Number.isFinite(maxDur) && r.movingTimeSec > maxDur) return false;
    if (minW !== null && Number.isFinite(minW) && (r.avgWatts === null || r.avgWatts < minW)) return false;
    if (minHr !== null && Number.isFinite(minHr) && (r.avgHr === null || r.avgHr < minHr)) return false;
    if (minCad !== null && Number.isFinite(minCad) && (r.avgCadence === null || r.avgCadence < minCad))
      return false;
    if (minElev !== null && Number.isFinite(minElev) && r.elevationM < minElev) return false;

    return true;
  });
}

export const METRIC_DEFINITIONS: Record<MetricKey, MetricDefinition> = {
  revolutions: {
    key: 'revolutions',
    label: 'Kurbelumdrehungen',
    shortLabel: 'Umdrehungen',
    unit: 'Umdr.',
    color: '#22d3ee',
    kind: 'sum',
    badge: 'B',
    description: 'Gesamtzahl der Pedalumdrehungen (Fahrzeit × Ø Kadenz)',
    format: (v) => fmtInt(v),
  },
  distanceKm: {
    key: 'distanceKm',
    label: 'Distanz',
    shortLabel: 'Distanz',
    unit: 'km',
    color: '#fc4c02',
    kind: 'sum',
    badge: 'M',
    description: 'Zurückgelegte Strecke in Kilometern',
    format: (v) => fmtDec1(v),
  },
  movingTimeHours: {
    key: 'movingTimeHours',
    label: 'Fahrzeit',
    shortLabel: 'Fahrzeit',
    unit: 'h',
    color: '#a855f7',
    kind: 'sum',
    badge: 'M',
    description: 'Aktive Bewegungszeit im Sattel in Stunden',
    format: (v) => fmtDec1(v),
  },
  elevationM: {
    key: 'elevationM',
    label: 'Höhenmeter',
    shortLabel: 'Höhenmeter',
    unit: 'Hm',
    color: '#10b981',
    kind: 'sum',
    badge: 'M',
    description: 'Kumulierte positive Höhenmeter',
    format: (v) => fmtInt(v),
  },
  avgWatts: {
    key: 'avgWatts',
    label: 'Ø Leistung',
    shortLabel: 'Ø Watt',
    unit: 'W',
    color: '#f59e0b',
    kind: 'avg',
    badge: 'M',
    description: 'Zeitgewichtete Durchschnittsleistung in Watt',
    format: (v) => fmtInt(v),
  },
  kilojoules: {
    key: 'kilojoules',
    label: 'Mechanische Arbeit',
    shortLabel: 'Arbeit',
    unit: 'kJ',
    color: '#fb923c',
    kind: 'sum',
    badge: 'M',
    description: 'Geleistete mechanische Gesamtarbeit in Kilojoule',
    format: (v) => fmtInt(v),
  },
  avgHr: {
    key: 'avgHr',
    label: 'Ø Herzfrequenz',
    shortLabel: 'Ø Puls',
    unit: 'bpm',
    color: '#f43f5e',
    kind: 'avg',
    badge: 'M',
    description: 'Zeitgewichtete mittlere Herzfrequenz',
    format: (v) => fmtInt(v),
  },
  heartbeats: {
    key: 'heartbeats',
    label: 'Herzschläge im Sattel',
    shortLabel: 'Herzschläge',
    unit: 'Schl.',
    color: '#fb7185',
    kind: 'sum',
    badge: 'B',
    description: 'Gesamtzahl der Herzschläge während der Fahrt (Fahrzeit × Ø Puls)',
    format: (v) => fmtInt(v),
  },
  avgSpeedKmh: {
    key: 'avgSpeedKmh',
    label: 'Ø Tempo',
    shortLabel: 'Ø Tempo',
    unit: 'km/h',
    color: '#38bdf8',
    kind: 'avg',
    badge: 'M',
    description: 'Zeitgewichtete Durchschnittsgeschwindigkeit',
    format: (v) => fmtDec1(v),
  },
  avgCadence: {
    key: 'avgCadence',
    label: 'Ø Trittfrequenz',
    shortLabel: 'Ø Kadenz',
    unit: 'rpm',
    color: '#2dd4bf',
    kind: 'avg',
    badge: 'M',
    description: 'Zeitgewichtete mittlere Trittfrequenz in Umdrehungen pro Minute',
    format: (v) => fmtDec1(v),
  },
  torqueNm: {
    key: 'torqueNm',
    label: 'Ø Drehmoment',
    shortLabel: 'Drehmoment',
    unit: 'Nm',
    color: '#eab308',
    kind: 'avg',
    badge: 'B',
    description: 'Mittleres Kurbel-Drehmoment P / (2π · rpm / 60)',
    format: (v) => fmtDec1(v),
  },
  wattsPerBpm: {
    key: 'wattsPerBpm',
    label: 'Effizienz-Index',
    shortLabel: 'W/bpm',
    unit: 'W/bpm',
    color: '#34d399',
    kind: 'avg',
    badge: 'B',
    description: 'Leistung pro Herzschlag (Watt / Herzfrequenz)',
    format: (v) => fmtDec2(v),
  },
  sufferScore: {
    key: 'sufferScore',
    label: 'Relativer Aufwand',
    shortLabel: 'Aufwand',
    unit: 'Pkt.',
    color: '#ec4899',
    kind: 'sum',
    badge: 'M',
    description: 'Strava Relative Effort / Suffer Score',
    format: (v) => fmtInt(v),
  },
  ridesCount: {
    key: 'ridesCount',
    label: 'Anzahl Fahrten',
    shortLabel: 'Fahrten',
    unit: 'Fahrten',
    color: '#818cf8',
    kind: 'sum',
    badge: 'M',
    description: 'Anzahl erfasster Einheiten im Zeitraum',
    format: (v) => fmtInt(v),
  },
};

export const METRIC_LIST: MetricDefinition[] = Object.values(METRIC_DEFINITIONS);

export function computeSummaryStats(rides: EnrichedRide[], weightKg = 94): SummaryStats {
  const ridesCount = rides.length;
  let indoorCount = 0;
  let outdoorCount = 0;
  let totalDistanceKm = 0;
  let totalMovingTimeSec = 0;
  let totalElapsedTimeSec = 0;
  let totalElevationM = 0;
  let totalRevolutions = 0;
  let ridesWithCadence = 0;
  let cadenceTimeSec = 0;
  let cadenceWeightedSum = 0;
  let cadenceDistKm = 0;

  let totalHeartbeats = 0;
  let ridesWithHr = 0;
  let hrTimeSec = 0;
  let hrWeightedSum = 0;
  let maxHr: number | null = null;

  let totalKilojoules = 0;
  let ridesWithWatts = 0;
  let wattsTimeSec = 0;
  let wattsWeightedSum = 0;
  let npTimeSec = 0;
  let npWeightedSum = 0;

  let torqueTimeSec = 0;
  let torqueWeightedSum = 0;
  let effTimeSec = 0;
  let effWeightedSum = 0;

  let maxSpeedKmh: number | null = null;
  let totalSufferScore = 0;

  let minTs = Infinity;
  let maxTs = -Infinity;

  for (const r of rides) {
    if (r.isIndoor) indoorCount++;
    else outdoorCount++;

    totalDistanceKm += r.distanceKm;
    totalMovingTimeSec += r.movingTimeSec;
    totalElapsedTimeSec += r.elapsedTimeSec;
    totalElevationM += r.elevationM;

    if (r.maxSpeedKmh !== null) {
      maxSpeedKmh = maxSpeedKmh === null ? r.maxSpeedKmh : Math.max(maxSpeedKmh, r.maxSpeedKmh);
    }

    if (r.revolutions !== null && r.avgCadence !== null) {
      totalRevolutions += r.revolutions;
      ridesWithCadence++;
      cadenceTimeSec += r.movingTimeSec;
      cadenceWeightedSum += r.avgCadence * r.movingTimeSec;
      cadenceDistKm += r.distanceKm;
    }

    if (r.heartbeats !== null && r.avgHr !== null) {
      totalHeartbeats += r.heartbeats;
      ridesWithHr++;
      hrTimeSec += r.movingTimeSec;
      hrWeightedSum += r.avgHr * r.movingTimeSec;
    }
    if (r.maxHr !== null) {
      maxHr = maxHr === null ? r.maxHr : Math.max(maxHr, r.maxHr);
    }

    if (r.kilojoules !== null) {
      totalKilojoules += r.kilojoules;
    }
    if (r.avgWatts !== null) {
      ridesWithWatts++;
      wattsTimeSec += r.movingTimeSec;
      wattsWeightedSum += r.avgWatts * r.movingTimeSec;
    }
    if (r.weightedWatts !== null) {
      npTimeSec += r.movingTimeSec;
      npWeightedSum += r.weightedWatts * r.movingTimeSec;
    }
    if (r.torqueNm !== null) {
      torqueTimeSec += r.movingTimeSec;
      torqueWeightedSum += r.torqueNm * r.movingTimeSec;
    }
    if (r.wattsPerBpm !== null) {
      effTimeSec += r.movingTimeSec;
      effWeightedSum += r.wattsPerBpm * r.movingTimeSec;
    }
    if (r.sufferScore !== null) {
      totalSufferScore += r.sufferScore;
    }

    const ts = r.date.getTime();
    if (ts < minTs) minTs = ts;
    if (ts > maxTs) maxTs = ts;
  }

  const spanDays =
    ridesCount > 1 && Number.isFinite(minTs) && Number.isFinite(maxTs)
      ? Math.max(1, Math.round((maxTs - minTs) / 86400_000) + 1)
      : ridesCount === 1
        ? 1
        : 0;
  const spanWeeks = Math.max(1, spanDays / 7);

  const avgSpeedKmh = totalMovingTimeSec > 0 ? totalDistanceKm / (totalMovingTimeSec / 3600) : 0;
  const avgCadence = cadenceTimeSec > 0 ? cadenceWeightedSum / cadenceTimeSec : null;
  const avgWatts = wattsTimeSec > 0 ? wattsWeightedSum / wattsTimeSec : null;
  const avgWeightedWatts = npTimeSec > 0 ? npWeightedSum / npTimeSec : null;
  const avgWattsPerKg = avgWatts !== null && weightKg > 0 ? avgWatts / weightKg : null;
  const avgHr = hrTimeSec > 0 ? hrWeightedSum / hrTimeSec : null;
  const avgTorqueNm = torqueTimeSec > 0 ? torqueWeightedSum / torqueTimeSec : null;
  const avgWattsPerBpm = effTimeSec > 0 ? effWeightedSum / effTimeSec : null;
  const avgElevationPer100Km = totalDistanceKm > 0.2 ? (totalElevationM / totalDistanceKm) * 100 : null;

  return {
    ridesCount,
    indoorCount,
    outdoorCount,
    totalDistanceKm,
    totalMovingTimeSec,
    totalElapsedTimeSec,
    totalElevationM,
    totalRevolutions,
    ridesWithCadence,
    totalHeartbeats,
    ridesWithHr,
    totalKilojoules,
    ridesWithWatts,
    totalSufferScore,
    avgSpeedKmh,
    maxSpeedKmh,
    avgCadence,
    avgWatts,
    avgWeightedWatts,
    avgWattsPerKg,
    avgHr,
    maxHr,
    avgTorqueNm,
    avgWattsPerBpm,
    avgElevationPer100Km,
    avgDistancePerRideKm: ridesCount > 0 ? totalDistanceKm / ridesCount : 0,
    avgDurationPerRideSec: ridesCount > 0 ? totalMovingTimeSec / ridesCount : 0,
    avgRevolutionsPerRide: ridesWithCadence > 0 ? totalRevolutions / ridesWithCadence : null,
    avgRevolutionsPerKm: cadenceDistKm > 0.2 ? totalRevolutions / cadenceDistKm : null,
    avgRevolutionsPerWeek: ridesWithCadence > 0 ? totalRevolutions / spanWeeks : null,
    avgKmPerWeek: ridesCount > 0 ? totalDistanceKm / spanWeeks : 0,
    avgHoursPerWeek: ridesCount > 0 ? totalMovingTimeSec / 3600 / spanWeeks : 0,
    spanDays,
  };
}

const MONTH_SHORT = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];

export function aggregateByPeriod(
  rides: EnrichedRide[],
  granularity: PeriodGranularity
): PeriodBucket[] {
  const chronological = [...rides].sort((a, b) => a.date.getTime() - b.date.getTime());

  if (granularity === 'ride') {
    return chronological.map((r) => {
      const dd = `${String(r.date.getDate()).padStart(2, '0')}.${String(r.date.getMonth() + 1).padStart(
        2,
        '0'
      )}.`;
      return {
        key: r.id,
        label: dd,
        subLabel: r.name,
        ridesCount: 1,
        indoorCount: r.isIndoor ? 1 : 0,
        outdoorCount: r.isIndoor ? 0 : 1,
        revolutions: r.revolutions ?? 0,
        distanceKm: Number(r.distanceKm.toFixed(2)),
        movingTimeHours: Number((r.movingTimeSec / 3600).toFixed(2)),
        elevationM: Math.round(r.elevationM),
        avgWatts: r.avgWatts ? Math.round(r.avgWatts) : 0,
        kilojoules: r.kilojoules ? Math.round(r.kilojoules) : 0,
        avgHr: r.avgHr ? Math.round(r.avgHr) : 0,
        heartbeats: r.heartbeats ?? 0,
        avgSpeedKmh: Number(r.avgSpeedKmh.toFixed(1)),
        avgCadence: r.avgCadence ? Number(r.avgCadence.toFixed(1)) : 0,
        torqueNm: r.torqueNm ? Number(r.torqueNm.toFixed(1)) : 0,
        wattsPerBpm: r.wattsPerBpm ? Number(r.wattsPerBpm.toFixed(2)) : 0,
        sufferScore: r.sufferScore ?? 0,
      };
    });
  }

  const map = new Map<string, EnrichedRide[]>();
  for (const r of chronological) {
    const key =
      granularity === 'day'
        ? r.dateKey
        : granularity === 'week'
          ? r.weekKey
          : granularity === 'month'
            ? r.monthKey
            : r.yearKey;
    const list = map.get(key);
    if (list) list.push(r);
    else map.set(key, [r]);
  }

  const buckets: PeriodBucket[] = [];
  for (const [key, group] of map.entries()) {
    const s = computeSummaryStats(group);
    let label = key;
    if (granularity === 'day') {
      const [y, m, d] = key.split('-');
      label = `${d}.${m}.${y.slice(2)}`;
    } else if (granularity === 'week') {
      const [y, kw] = key.split('-');
      label = `${kw} '${y.slice(2)}`;
    } else if (granularity === 'month') {
      const [y, m] = key.split('-');
      label = `${MONTH_SHORT[Number(m) - 1] || m} '${y.slice(2)}`;
    }

    buckets.push({
      key,
      label,
      ridesCount: s.ridesCount,
      indoorCount: s.indoorCount,
      outdoorCount: s.outdoorCount,
      revolutions: Math.round(s.totalRevolutions),
      distanceKm: Number(s.totalDistanceKm.toFixed(1)),
      movingTimeHours: Number((s.totalMovingTimeSec / 3600).toFixed(2)),
      elevationM: Math.round(s.totalElevationM),
      avgWatts: s.avgWatts ? Math.round(s.avgWatts) : 0,
      kilojoules: Math.round(s.totalKilojoules),
      avgHr: s.avgHr ? Math.round(s.avgHr) : 0,
      heartbeats: Math.round(s.totalHeartbeats),
      avgSpeedKmh: Number(s.avgSpeedKmh.toFixed(1)),
      avgCadence: s.avgCadence ? Number(s.avgCadence.toFixed(1)) : 0,
      torqueNm: s.avgTorqueNm ? Number(s.avgTorqueNm.toFixed(1)) : 0,
      wattsPerBpm: s.avgWattsPerBpm ? Number(s.avgWattsPerBpm.toFixed(2)) : 0,
      sufferScore: Math.round(s.totalSufferScore),
    });
  }

  return buckets;
}

export function aggregateByWeekday(rides: EnrichedRide[]): PeriodBucket[] {
  return WEEKDAY_LABELS.map((label, idx) => {
    const group = rides.filter((r) => r.weekdayIndex === idx);
    const s = computeSummaryStats(group);
    return {
      key: String(idx),
      label,
      subLabel: WEEKDAY_FULL[idx],
      ridesCount: s.ridesCount,
      indoorCount: s.indoorCount,
      outdoorCount: s.outdoorCount,
      revolutions: Math.round(s.totalRevolutions),
      distanceKm: Number(s.totalDistanceKm.toFixed(1)),
      movingTimeHours: Number((s.totalMovingTimeSec / 3600).toFixed(2)),
      elevationM: Math.round(s.totalElevationM),
      avgWatts: s.avgWatts ? Math.round(s.avgWatts) : 0,
      kilojoules: Math.round(s.totalKilojoules),
      avgHr: s.avgHr ? Math.round(s.avgHr) : 0,
      heartbeats: Math.round(s.totalHeartbeats),
      avgSpeedKmh: Number(s.avgSpeedKmh.toFixed(1)),
      avgCadence: s.avgCadence ? Number(s.avgCadence.toFixed(1)) : 0,
      torqueNm: s.avgTorqueNm ? Number(s.avgTorqueNm.toFixed(1)) : 0,
      wattsPerBpm: s.avgWattsPerBpm ? Number(s.avgWattsPerBpm.toFixed(2)) : 0,
      sufferScore: Math.round(s.totalSufferScore),
    };
  });
}

export function computeRecords(rides: EnrichedRide[]): ChronikRecord[] {
  if (rides.length === 0) return [];
  const records: ChronikRecord[] = [];

  const pickMax = (
    id: string,
    title: string,
    category: ChronikRecord['category'],
    unit: string,
    badge: 'M' | 'B',
    getter: (r: EnrichedRide) => number | null,
    formatter: (v: number) => string
  ) => {
    let bestRide: EnrichedRide | null = null;
    let bestVal = -Infinity;
    for (const r of rides) {
      const v = getter(r);
      if (v !== null && Number.isFinite(v) && v > bestVal) {
        bestVal = v;
        bestRide = r;
      }
    }
    if (bestRide && bestVal > 0) {
      records.push({
        id,
        title,
        category,
        valueFormatted: formatter(bestVal),
        unit,
        ride: bestRide,
        badge,
      });
    }
  };

  pickMax('max-revs', 'Meiste Kurbelumdrehungen', 'cadence', 'Umdr.', 'B', (r) => r.revolutions, fmtInt);
  pickMax('max-cadence', 'Höchste Ø Trittfrequenz', 'cadence', 'rpm', 'M', (r) => r.avgCadence, fmtDec1);
  pickMax('max-watts', 'Höchste Ø Leistung', 'power', 'W', 'M', (r) => r.avgWatts, fmtInt);
  pickMax('max-np', 'Höchste Gewichtete Leistung (NP)', 'power', 'W', 'M', (r) => r.weightedWatts, fmtInt);
  pickMax('max-kj', 'Meiste mechanische Arbeit', 'power', 'kJ', 'M', (r) => r.kilojoules, fmtInt);
  pickMax('max-torque', 'Höchstes Ø Drehmoment', 'power', 'Nm', 'B', (r) => r.torqueNm, fmtDec1);
  pickMax('max-dist', 'Längste Distanz', 'distance', 'km', 'M', (r) => r.distanceKm, fmtDec1);
  pickMax('max-time', 'Längste Fahrzeit', 'distance', '', 'M', (r) => r.movingTimeSec, fmtDuration);
  pickMax('max-speed', 'Schnellstes Ø Tempo', 'speed', 'km/h', 'M', (r) => r.avgSpeedKmh, fmtDec1);
  pickMax('top-speed', 'Höchster Top-Speed', 'speed', 'km/h', 'M', (r) => r.maxSpeedKmh, fmtDec1);
  pickMax('max-elev', 'Meiste Höhenmeter', 'climbing', 'Hm', 'M', (r) => r.elevationM, fmtInt);
  pickMax('max-vam', 'Höchste Steiggeschwindigkeit (VAM)', 'climbing', 'Hm/h', 'B', (r) => r.vam, fmtInt);
  pickMax('max-hr-avg', 'Höchste Ø Herzfrequenz', 'heart', 'bpm', 'M', (r) => r.avgHr, fmtInt);
  pickMax('max-hr-peak', 'Höchster Maximalpuls', 'heart', 'bpm', 'M', (r) => r.maxHr, fmtInt);
  pickMax('max-beats', 'Meiste Herzschläge im Sattel', 'heart', 'Schl.', 'B', (r) => r.heartbeats, fmtInt);
  pickMax('max-eff', 'Bester Effizienz-Index', 'heart', 'W/bpm', 'B', (r) => r.wattsPerBpm, fmtDec2);

  return records;
}

export function exportRidesToCsv(rides: EnrichedRide[]): void {
  const headers = [
    'Datum',
    'Uhrzeit',
    'Titel',
    'Umgebung',
    'Dauer (s)',
    'Dauer',
    'Distanz (km)',
    'Höhenmeter (m)',
    'Ø Tempo (km/h)',
    'Top-Speed (km/h)',
    'Ø Kadenz (rpm)',
    'Umdrehungen',
    'Ø Leistung (W)',
    'NP (W)',
    'Arbeit (kJ)',
    'Drehmoment (Nm)',
    'Ø Puls (bpm)',
    'Max Puls (bpm)',
    'Herzschläge',
    'Effizienz (W/bpm)',
    'Aufwand',
  ];

  const rows = rides.map((r) => [
    r.dateKey,
    `${String(r.date.getHours()).padStart(2, '0')}:${String(r.date.getMinutes()).padStart(2, '0')}`,
    `"${r.name.replace(/"/g, '""')}"`,
    r.sportLabel,
    r.movingTimeSec,
    fmtDuration(r.movingTimeSec),
    r.distanceKm.toFixed(2).replace('.', ','),
    Math.round(r.elevationM),
    r.avgSpeedKmh.toFixed(1).replace('.', ','),
    r.maxSpeedKmh !== null ? r.maxSpeedKmh.toFixed(1).replace('.', ',') : '',
    r.avgCadence !== null ? r.avgCadence.toFixed(1).replace('.', ',') : '',
    r.revolutions ?? '',
    r.avgWatts !== null ? Math.round(r.avgWatts) : '',
    r.weightedWatts !== null ? Math.round(r.weightedWatts) : '',
    r.kilojoules !== null ? Math.round(r.kilojoules) : '',
    r.torqueNm !== null ? r.torqueNm.toFixed(1).replace('.', ',') : '',
    r.avgHr !== null ? Math.round(r.avgHr) : '',
    r.maxHr !== null ? Math.round(r.maxHr) : '',
    r.heartbeats ?? '',
    r.wattsPerBpm !== null ? r.wattsPerBpm.toFixed(2).replace('.', ',') : '',
    r.sufferScore ?? '',
  ]);

  const csv = '\uFEFF' + [headers.join(';'), ...rows.map((row) => row.join(';'))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `rennrad-chronik-${getLocalDateKey(new Date())}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
