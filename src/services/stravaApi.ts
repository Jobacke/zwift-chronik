import { StravaActivity } from '../types/chronik';
import { getCloudSyncPassword, pushStravaAuthToCloud } from './cloudAuthSync';

export interface StravaAuthConfig {
  clientId: string;
  clientSecret: string;
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  athleteName?: string;
  athleteAvatar?: string;
}

export const DEFAULT_STRAVA_CLIENT_ID = '290793';

const AUTH_STORAGE_KEY = 'zwift_chronik_strava_auth_v1';
const ACTIVITIES_STORAGE_KEY = 'zwift_chronik_activities_v1';
const LAST_SYNC_STORAGE_KEY = 'zwift_chronik_last_sync_v1';
const TEMP_CLIENT_ID_KEY = 'zwift_chronik_temp_cid';
const TEMP_CLIENT_SECRET_KEY = 'zwift_chronik_temp_csec';
const OAUTH_NONCE_KEY = 'zwift_chronik_oauth_nonce';

const CYCLING_TYPES = new Set([
  'Ride',
  'VirtualRide',
  'GravelRide',
  'MountainBikeRide',
  'EBikeRide',
  'EMountainBikeRide',
  'Handcycle',
  'Velomobile',
]);

export function isCyclingActivity(act: StravaActivity): boolean {
  return CYCLING_TYPES.has(act.type) || (act.sport_type ? CYCLING_TYPES.has(act.sport_type) : false);
}

export function getStoredStravaConfig(): StravaAuthConfig | null {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.accessToken) return parsed;
    }
    // Same-Origin auf freizeit.vjbackhaus.de: Strava-Token direkt aus dem Freizeit-Board-Tresor übernehmen!
    const vaultRaw = localStorage.getItem('board_vault_strava_pulse_auth');
    if (vaultRaw) {
      const vaultParsed = JSON.parse(vaultRaw);
      if (vaultParsed && vaultParsed.accessToken) {
        return vaultParsed;
      }
    }
    return null;
  } catch {
    return null;
  }
}

export function saveStravaConfig(config: StravaAuthConfig, skipCloudPush = false): void {
  const raw = JSON.stringify(config);
  try {
    localStorage.setItem(AUTH_STORAGE_KEY, raw);
    // Auf freizeit.vjbackhaus.de auch im Board-Tresor spiegeln, damit alle Board-Apps verbunden bleiben
    if (typeof window !== 'undefined' && window.location.hostname === 'freizeit.vjbackhaus.de') {
      localStorage.setItem('board_vault_strava_pulse_auth', raw);
    }
  } catch {}
  if (!skipCloudPush && getCloudSyncPassword()) {
    void pushStravaAuthToCloud(config);
  }
}

export function clearStravaAuth(): void {
  try {
    localStorage.removeItem(AUTH_STORAGE_KEY);
    localStorage.removeItem(ACTIVITIES_STORAGE_KEY);
    localStorage.removeItem(LAST_SYNC_STORAGE_KEY);
    localStorage.removeItem(TEMP_CLIENT_SECRET_KEY);
    localStorage.removeItem(OAUTH_NONCE_KEY);
  } catch {}
}

export function getStoredActivities(): StravaActivity[] | null {
  try {
    const raw = localStorage.getItem(ACTIVITIES_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function saveStoredActivities(activities: StravaActivity[]): void {
  try {
    localStorage.setItem(ACTIVITIES_STORAGE_KEY, JSON.stringify(activities));
    localStorage.setItem(LAST_SYNC_STORAGE_KEY, String(Date.now()));
  } catch {}
}

export function getLastSyncTimestamp(): number | null {
  try {
    const raw = localStorage.getItem(LAST_SYNC_STORAGE_KEY);
    if (!raw) return null;
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

export function getStoredTempCredentials(): { clientId: string; clientSecret: string } {
  try {
    return {
      clientId: (localStorage.getItem(TEMP_CLIENT_ID_KEY) || DEFAULT_STRAVA_CLIENT_ID).trim(),
      clientSecret: (localStorage.getItem(TEMP_CLIENT_SECRET_KEY) || '').trim(),
    };
  } catch {
    return { clientId: DEFAULT_STRAVA_CLIENT_ID, clientSecret: '' };
  }
}

export function startStravaOAuth(clientId: string, clientSecret: string): void {
  const cid = clientId.trim() || DEFAULT_STRAVA_CLIENT_ID;
  const csec = clientSecret.trim();
  try {
    localStorage.setItem(TEMP_CLIENT_ID_KEY, cid);
    if (csec) localStorage.setItem(TEMP_CLIENT_SECRET_KEY, csec);
    const bytes = crypto.getRandomValues(new Uint8Array(12));
    const nonce = Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    localStorage.setItem(OAUTH_NONCE_KEY, nonce);
    // Strava erlaubt pro API-App nur eine Callback-Domain (analytics.vjbackhaus.de).
    // Auf zwift.vjbackhaus.de und freizeit.vjbackhaus.de/rennrad-chronik nutzen wir analytics.vjbackhaus.de als Relay.
    const host = window.location.hostname;
    const isProductionZwift = host === 'zwift.vjbackhaus.de';
    const isFreizeitSameOrigin = host === 'freizeit.vjbackhaus.de';
    const redirectUri =
      isProductionZwift || isFreizeitSameOrigin
        ? 'https://analytics.vjbackhaus.de/'
        : window.location.origin + window.location.pathname;
    const state = isFreizeitSameOrigin
      ? `freizeit_chronik.${nonce}`
      : isProductionZwift
        ? `zwift.${nonce}`
        : nonce;
    const url = `https://www.strava.com/oauth/authorize?client_id=${encodeURIComponent(
      cid
    )}&response_type=code&redirect_uri=${encodeURIComponent(
      redirectUri
    )}&approval_prompt=auto&scope=read,activity:read_all&state=${encodeURIComponent(state)}`;
    window.location.href = url;
  } catch {
    throw new Error('Strava OAuth konnte nicht gestartet werden.');
  }
}

export function consumeOAuthNonce(state: string | null): boolean {
  try {
    const expected = localStorage.getItem(OAUTH_NONCE_KEY);
    localStorage.removeItem(OAUTH_NONCE_KEY);
    const normalized = String(state || '').replace(/^(zwift|freizeit_chronik)\./, '');
    return Boolean(normalized && expected && normalized === expected);
  } catch {
    return false;
  }
}

async function readStravaError(res: Response): Promise<string> {
  try {
    const body = await res.json();
    return body?.message || res.statusText || `HTTP ${res.status}`;
  } catch {
    return res.statusText || `HTTP ${res.status}`;
  }
}

export async function exchangeOAuthCode(
  clientId: string,
  clientSecret: string,
  code: string
): Promise<StravaAuthConfig> {
  const res = await fetch('https://www.strava.com/oauth/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_id: clientId.trim(),
      client_secret: clientSecret.trim(),
      code: code.trim(),
      grant_type: 'authorization_code',
    }),
  });
  if (!res.ok) {
    const msg = await readStravaError(res);
    throw new Error(`Strava Token-Austausch fehlgeschlagen (${res.status}: ${msg}).`);
  }
  const data = await res.json();
  const cfg: StravaAuthConfig = {
    clientId: clientId.trim(),
    clientSecret: clientSecret.trim(),
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAt: data.expires_at,
    athleteName: `${data.athlete?.firstname || ''} ${data.athlete?.lastname || ''}`.trim() || undefined,
    athleteAvatar: data.athlete?.profile_medium || data.athlete?.profile || undefined,
  };
  saveStravaConfig(cfg);
  return cfg;
}

let refreshInFlight: Promise<string> | null = null;

export async function getValidAccessToken(forceRefresh = false): Promise<string> {
  if (refreshInFlight) return refreshInFlight;
  const cfg = getStoredStravaConfig();
  if (!cfg || !cfg.accessToken) {
    throw new Error('Nicht mit Strava verbunden.');
  }
  const nowSec = Math.floor(Date.now() / 1000);
  if (!forceRefresh && cfg.expiresAt && cfg.expiresAt > nowSec + 300) {
    return cfg.accessToken;
  }
  if (!cfg.refreshToken || !cfg.clientSecret) {
    throw new Error('Strava-Sitzung abgelaufen. Bitte neu mit Strava verbinden.');
  }

  refreshInFlight = (async () => {
    const res = await fetch('https://www.strava.com/oauth/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: cfg.clientId || DEFAULT_STRAVA_CLIENT_ID,
        client_secret: cfg.clientSecret,
        refresh_token: cfg.refreshToken,
        grant_type: 'refresh_token',
      }),
    });
    if (!res.ok) {
      const msg = await readStravaError(res);
      throw new Error(`Strava Token-Erneuerung fehlgeschlagen (${res.status}: ${msg}).`);
    }
    const data = await res.json();
    const updated: StravaAuthConfig = {
      ...cfg,
      accessToken: data.access_token,
      refreshToken: data.refresh_token || cfg.refreshToken,
      expiresAt: data.expires_at,
    };
    saveStravaConfig(updated);
    return updated.accessToken;
  })();

  try {
    return await refreshInFlight;
  } finally {
    refreshInFlight = null;
  }
}

export async function fetchStravaCyclingActivities(maxActivities = 1200): Promise<StravaActivity[]> {
  let token = await getValidAccessToken();
  let retried = false;
  const collected: StravaActivity[] = [];
  const perPage = 200;
  let page = 1;

  while (collected.length < maxActivities) {
    const res = await fetch(
      `https://www.strava.com/api/v3/athlete/activities?page=${page}&per_page=${perPage}`,
      {
        headers: { Authorization: `Bearer ${token}` },
      }
    );

    if (res.status === 401 && !retried) {
      retried = true;
      token = await getValidAccessToken(true);
      continue;
    }

    if (!res.ok) {
      if (collected.length > 0) break;
      const msg = await readStravaError(res);
      throw new Error(`Strava API Fehler (${res.status}: ${msg}).`);
    }

    const batch: StravaActivity[] = await res.json();
    if (!Array.isArray(batch) || batch.length === 0) break;
    collected.push(...batch);
    if (batch.length < perPage) break;
    page += 1;
  }

  const cyclingOnly = collected.filter(isCyclingActivity);
  saveStoredActivities(cyclingOnly);
  return cyclingOnly;
}

export function parseImportedJson(rawText: string): StravaActivity[] {
  const parsed = JSON.parse(rawText);
  const arr: unknown[] = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.activities)
      ? parsed.activities
      : [];
  const valid = arr.filter(
    (item): item is StravaActivity =>
      Boolean(item && typeof item === 'object' && 'start_date' in item && 'moving_time' in item)
  );
  return valid.filter(isCyclingActivity);
}
