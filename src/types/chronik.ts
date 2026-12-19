export interface StravaActivity {
  id: string | number;
  name: string;
  type: string;
  sport_type?: string;
  start_date: string; // ISO UTC
  start_date_local?: string;
  distance: number; // meters
  moving_time: number; // seconds
  elapsed_time: number; // seconds
  total_elevation_gain: number; // meters
  average_speed: number; // m/s
  max_speed?: number; // m/s
  average_heartrate?: number;
  max_heartrate?: number;
  average_cadence?: number;
  average_watts?: number;
  weighted_average_watts?: number;
  max_watts?: number;
  kilojoules?: number;
  calories?: number;
  suffer_score?: number;
  trainer?: boolean;
  manual?: boolean;
  device_watts?: boolean;
  gear_id?: string | null;
}

export interface EnrichedRide {
  raw: StravaActivity;
  id: string;
  name: string;
  date: Date;
  dateKey: string; // YYYY-MM-DD (local)
  weekKey: string; // YYYY-Www
  monthKey: string; // YYYY-MM
  yearKey: string; // YYYY
  weekdayIndex: number; // 0 = Mo .. 6 = So
  hourOfDay: number; // 0..23
  isIndoor: boolean;
  sportLabel: string;

  // Messwerte [M]
  distanceKm: number;
  movingTimeSec: number;
  elapsedTimeSec: number;
  elevationM: number;
  avgSpeedKmh: number;
  maxSpeedKmh: number | null;
  avgHr: number | null;
  maxHr: number | null;
  avgCadence: number | null;
  avgWatts: number | null;
  weightedWatts: number | null;
  maxWatts: number | null;
  kilojoules: number | null;
  sufferScore: number | null;

  // Berechnungen [B]
  revolutions: number | null; // Kurbelumdrehungen gesamt
  revolutionsPerKm: number | null;
  heartbeats: number | null; // Herzschläge gesamt
  heartbeatsPerKm: number | null;
  wattsPerKg: number | null;
  wattsPerBpm: number | null;
  torqueNm: number | null; // Mittleres Drehmoment in Nm
  elevationPer100Km: number | null;
  vam: number | null; // Hm/h
  variabilityIndex: number | null; // NP / AvgW
  pauseSec: number;
}

export type DateRangePreset =
  | '7d'
  | '14d'
  | '30d'
  | '90d'
  | '180d'
  | '365d'
  | 'ytd'
  | 'lastYear'
  | 'all'
  | 'custom';

export type EnvironmentFilter = 'all' | 'indoor' | 'outdoor';

export interface FilterState {
  datePreset: DateRangePreset;
  customFrom: string; // YYYY-MM-DD
  customTo: string; // YYYY-MM-DD
  environment: EnvironmentFilter;
  searchQuery: string;
  weekday: number | null; // 0=Mo..6=So or null
  onlyWithCadence: boolean;
  onlyWithWatts: boolean;
  onlyWithHr: boolean;
  minDistanceKm: string;
  maxDistanceKm: string;
  minDurationMin: string;
  maxDurationMin: string;
  minAvgWatts: string;
  minAvgHr: string;
  minAvgCadence: string;
  minElevationM: string;
}

export type PeriodGranularity = 'ride' | 'day' | 'week' | 'month' | 'year';

export type MetricKey =
  | 'revolutions'
  | 'distanceKm'
  | 'movingTimeHours'
  | 'elevationM'
  | 'avgWatts'
  | 'kilojoules'
  | 'avgHr'
  | 'heartbeats'
  | 'avgSpeedKmh'
  | 'avgCadence'
  | 'torqueNm'
  | 'wattsPerBpm'
  | 'sufferScore'
  | 'ridesCount';

export interface MetricDefinition {
  key: MetricKey;
  label: string;
  shortLabel: string;
  unit: string;
  color: string;
  kind: 'sum' | 'avg';
  badge: 'M' | 'B';
  description: string;
  format: (v: number) => string;
}

export interface PeriodBucket {
  key: string;
  label: string;
  subLabel?: string;
  ridesCount: number;
  indoorCount: number;
  outdoorCount: number;
  revolutions: number;
  distanceKm: number;
  movingTimeHours: number;
  elevationM: number;
  avgWatts: number;
  kilojoules: number;
  avgHr: number;
  heartbeats: number;
  avgSpeedKmh: number;
  avgCadence: number;
  torqueNm: number;
  wattsPerBpm: number;
  sufferScore: number;
}

export interface SummaryStats {
  ridesCount: number;
  indoorCount: number;
  outdoorCount: number;
  totalDistanceKm: number;
  totalMovingTimeSec: number;
  totalElapsedTimeSec: number;
  totalElevationM: number;
  totalRevolutions: number;
  ridesWithCadence: number;
  totalHeartbeats: number;
  ridesWithHr: number;
  totalKilojoules: number;
  ridesWithWatts: number;
  totalSufferScore: number;

  // Zeit-/Distanzgewichtete Durchschnitte
  avgSpeedKmh: number;
  maxSpeedKmh: number | null;
  avgCadence: number | null;
  avgWatts: number | null;
  avgWeightedWatts: number | null;
  avgWattsPerKg: number | null;
  avgHr: number | null;
  maxHr: number | null;
  avgTorqueNm: number | null;
  avgWattsPerBpm: number | null;
  avgElevationPer100Km: number | null;
  avgDistancePerRideKm: number;
  avgDurationPerRideSec: number;
  avgRevolutionsPerRide: number | null;
  avgRevolutionsPerKm: number | null;
  avgRevolutionsPerWeek: number | null;
  avgKmPerWeek: number;
  avgHoursPerWeek: number;
  spanDays: number;
}

export interface ChronikRecord {
  id: string;
  title: string;
  category: 'cadence' | 'power' | 'speed' | 'distance' | 'heart' | 'climbing';
  valueFormatted: string;
  unit: string;
  ride: EnrichedRide;
  badge: 'M' | 'B';
}
