import { StravaActivity } from '../types/chronik';
import { getCloudSyncPassword, pullStravaAuthFromCloud, pushStravaAuthToCloud } from './cloudAuthSync';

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
const BOARD_VAULT_KEY = 'board_vault_strava_pulse_auth';
const ACTIVITIES_STORAGE_KEY = 'zwift_chronik_activities_v1';
const LAST_SYNC_STORAGE_KEY = 'zwift_chronik_last_sync_v1';
const TEMP_CLIENT_ID_KEY = 'zwift_chronik_temp_cid';
const TEMP_CLIENT_SECRET_KEY = 'zwift_chronik_temp_csec';
const OAUTH_NONCE_KEY = 'zwift_chronik_oauth_nonce';

const IDB_NAME = 'zwift_chronik_vault_v1';
const IDB_STORE = 'kv';
const IDB_AUTH_KEY = 'strava_auth';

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

export function isStandalonePWA(): boolean {
  try {
    if (typeof window === 'undefined') return false;
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true
    );
  } catch {
    return false;
  }
}

export function extractStravaCode(input: string): string | null {
  const t = input.trim();
  if (!t) return null;
  const m = t.match(/[?&#]code=([^&#\s]+)/);
  if (m) return decodeURIComponent(m[1]);
  return /^[A-Za-z0-9_-]{16,}$/.test(t) ? t : null;
}

/* ---------- IndexedDB Backup (schützt vor localStorage-Verlust) ---------- */

function openVaultDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') {
        resolve(null);
        return;
      }
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbSaveAuth(config: StravaAuthConfig): Promise<void> {
  const db = await openVaultDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(config, IDB_AUTH_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

async function idbLoadAuth(): Promise<StravaAuthConfig | null> {
  const db = await openVaultDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(IDB_AUTH_KEY);
      req.onsuccess = () => {
        const val = req.result as StravaAuthConfig | undefined;
        db.close();
        resolve(val && val.accessToken ? val : null);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

async function idbClearAuth(): Promise<void> {
  const db = await openVaultDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(IDB_AUTH_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

function parseAuthJson(raw: string | null): StravaAuthConfig | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && parsed.accessToken) {
      return parsed as StravaAuthConfig;
    }
  } catch {}
  return null;
}

function pickBestAuth(a: StravaAuthConfig | null, b: StravaAuthConfig | null): StravaAuthConfig | null {
  if (a && !b) return a;
  if (!a && b) return b;
  if (!a || !b) return null;
  const aComplete = Boolean(a.refreshToken && a.clientSecret);
  const bComplete = Boolean(b.refreshToken && b.clientSecret);
  if (aComplete !== bComplete) return aComplete ? a : b;
  return (b.expiresAt || 0) > (a.expiresAt || 0) ? b : a;
}

export function getStoredStravaConfig(): StravaAuthConfig | null {
  try {
    const own = parseAuthJson(localStorage.getItem(AUTH_STORAGE_KEY));
    const vault = parseAuthJson(localStorage.getItem(BOARD_VAULT_KEY));
    const best = pickBestAuth(own, vault);
    if (best && best === vault && (!own || (vault.expiresAt || 0) > (own.expiresAt || 0))) {
      // Frischeres Token aus dem Freizeit-Board-Tresor lokal übernehmen
      try {
        localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(best));
        void idbSaveAuth(best);
      } catch {}
    }
    return best;
  } catch {
    return null;
  }
}

export async function restoreStravaConfigFromBackup(): Promise<StravaAuthConfig | null> {
  const local = getStoredStravaConfig();
  if (local) return local;
  const backed = await idbLoadAuth();
  if (backed && backed.accessToken) {
    saveStravaConfig(backed, true);
    return backed;
  }
  return null;
}

export function saveStravaConfig(config: StravaAuthConfig, skipCloudPush = false): void {
  const raw = JSON.stringify(config);
  try {
    localStorage.setItem(AUTH_STORAGE_KEY, raw);
    if (config.clientId) localStorage.setItem(TEMP_CLIENT_ID_KEY, config.clientId.trim());
    if (config.clientSecret) localStorage.setItem(TEMP_CLIENT_SECRET_KEY, config.clientSecret.trim());
    // Auf freizeit.vjbackhaus.de auch im Board-Tresor spiegeln, damit alle Board-Apps verbunden bleiben
    if (typeof window !== 'undefined' && window.location.hostname === 'freizeit.vjbackhaus.de') {
      localStorage.setItem(BOARD_VAULT_KEY, raw);
    }
    if (typeof window !== 'undefined' && window.self !== window.top) {
      try {
        window.parent.postMessage({ type: 'board-storage-set', key: 'strava_pulse_auth', value: raw }, '*');
      } catch {}
    }
  } catch {}
  void idbSaveAuth(config);
  try {
    if (typeof navigator !== 'undefined' && navigator.storage && typeof navigator.storage.persist === 'function') {
      void navigator.storage.persist().catch(() => {});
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
  void idbClearAuth();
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
    const existing = getStoredStravaConfig();
    return {
      clientId: (
        localStorage.getItem(TEMP_CLIENT_ID_KEY) ||
        existing?.clientId ||
        DEFAULT_STRAVA_CLIENT_ID
      ).trim(),
      clientSecret: (
        localStorage.getItem(TEMP_CLIENT_SECRET_KEY) ||
        existing?.clientSecret ||
        ''
      ).trim(),
    };
  } catch {
    return { clientId: DEFAULT_STRAVA_CLIENT_ID, clientSecret: '' };
  }
}

export function parseOAuthState(state: string | null): {
  prefix: string;
  isAppMode: boolean;
  nonce: string;
} {
  const raw = String(state || '');
  // Formate:
  // - freizeit_chronik.app.<nonce> / freizeit_chronik.web.<nonce> / freizeit_chronik.<nonce>
  // - zwift.app.<nonce> / zwift.web.<nonce> / zwift.<nonce>
  // - app.<nonce> / web.<nonce> / <nonce>
  const parts = raw.split('.');
  if (parts.length >= 3 && (parts[0] === 'freizeit_chronik' || parts[0] === 'zwift')) {
    return {
      prefix: parts[0],
      isAppMode: parts[1] === 'app',
      nonce: parts.slice(2).join('.'),
    };
  }
  if (parts.length === 2 && (parts[0] === 'freizeit_chronik' || parts[0] === 'zwift')) {
    return { prefix: parts[0], isAppMode: false, nonce: parts[1] };
  }
  if (parts.length === 2 && (parts[0] === 'app' || parts[0] === 'web')) {
    return { prefix: '', isAppMode: parts[0] === 'app', nonce: parts[1] };
  }
  return { prefix: '', isAppMode: false, nonce: raw };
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
    const mode = isStandalonePWA() ? 'app' : 'web';
    const redirectUri =
      isProductionZwift || isFreizeitSameOrigin
        ? 'https://analytics.vjbackhaus.de/'
        : window.location.origin + window.location.pathname;
    const state = isFreizeitSameOrigin
      ? `freizeit_chronik.${mode}.${nonce}`
      : isProductionZwift
        ? `zwift.${mode}.${nonce}`
        : `${mode}.${nonce}`;
    const url = `https://www.strava.com/oauth/authorize?client_id=${encodeURIComponent(
      cid
    )}&response_type=code&redirect_uri=${encodeURIComponent(
      redirectUri
    )}&approval_prompt=auto&scope=read,activity:read_all&state=${encodeURIComponent(state)}`;

    // Im Freizeit-Board Cockpit (iframe) blockiert Strava X-Frame-Options → Top-Level öffnen!
    if (window.self !== window.top) {
      try {
        window.parent.postMessage({ type: 'zna-open-url', url }, '*');
        return;
      } catch {
        try {
          if (window.top) {
            window.top.location.href = url;
            return;
          }
        } catch {}
      }
    }
    window.location.href = url;
  } catch {
    throw new Error('Strava OAuth konnte nicht gestartet werden.');
  }
}

export function consumeOAuthNonce(state: string | null): boolean {
  try {
    const expected = localStorage.getItem(OAUTH_NONCE_KEY);
    localStorage.removeItem(OAUTH_NONCE_KEY);
    const { nonce } = parseOAuthState(state);
    return Boolean(nonce && expected && nonce === expected);
  } catch {
    return false;
  }
}

async function fetchWithRetry(url: string, init?: RequestInit, retries = 2): Promise<Response> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fetch(url, { cache: 'no-store', ...init });
    } catch (err) {
      lastErr = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 450 * (attempt + 1)));
      }
    }
  }
  const msg = lastErr instanceof Error ? lastErr.message : String(lastErr || '');
  if (/load failed|failed to fetch|network/i.test(msg)) {
    throw new Error('Verbindung zu Strava kurz unterbrochen (Netzwerk/WebKit). Bitte erneut auf „Sync“ tippen.');
  }
  throw lastErr;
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
  const res = await fetchWithRetry('https://www.strava.com/oauth/token', {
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

async function performTokenRefresh(cfg: StravaAuthConfig): Promise<StravaAuthConfig> {
  const res = await fetchWithRetry('https://www.strava.com/oauth/token', {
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
  return updated;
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
    try {
      const updated = await performTokenRefresh(cfg);
      return updated.accessToken;
    } catch (firstErr) {
      // Selbstheilung 1: Falls der Board-Tresor (z. B. durch Analytics) bereits ein neueres Refresh-Token hat
      try {
        const vault = parseAuthJson(localStorage.getItem(BOARD_VAULT_KEY));
        if (vault && vault.refreshToken && vault.refreshToken !== cfg.refreshToken && vault.clientSecret) {
          const updated = await performTokenRefresh(vault);
          return updated.accessToken;
        }
      } catch {}

      // Selbstheilung 2: Falls der Cloud-Tresor ein neueres Refresh-Token hat
      if (getCloudSyncPassword()) {
        try {
          const cloud = await pullStravaAuthFromCloud();
          if (cloud.status === 'ok' && cloud.config.refreshToken && cloud.config.refreshToken !== cfg.refreshToken) {
            saveStravaConfig(cloud.config, true);
            const updated = await performTokenRefresh(cloud.config);
            return updated.accessToken;
          }
        } catch {}
      }
      throw firstErr;
    }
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
    let res: Response;
    try {
      res = await fetchWithRetry(
        `https://www.strava.com/api/v3/athlete/activities?page=${page}&per_page=${perPage}`,
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );
    } catch (err) {
      if (collected.length > 0) break;
      throw err;
    }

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
