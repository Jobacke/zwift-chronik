import { StravaAuthConfig } from './stravaApi';
import { ActivityEquipmentRecord } from '../utils/equipmentChronik';

const FIREBASE_API_KEY = 'AIzaSyBntKv5YUjvoDDXsuBxQmzPFRqX99KMbxo';
const FIREBASE_PROJECT_ID = 'schichttagebuch-da2c3';
const SYNC_EMAIL = 'strava-sync@vjbackhaus.de';
const SYNC_PASS_KEY = 'zwift_chronik_cloud_sync_password';

let cachedFbAuth: { uid: string; idToken: string; expiresAt: number } | null = null;

export function getCloudSyncPassword(): string {
  try {
    return (
      localStorage.getItem(SYNC_PASS_KEY) ||
      localStorage.getItem('strava_pulse_cloud_sync_password') ||
      ''
    );
  } catch {
    return '';
  }
}

export function setCloudSyncPassword(password: string): void {
  try {
    if (password.trim()) {
      localStorage.setItem(SYNC_PASS_KEY, password.trim());
    } else {
      localStorage.removeItem(SYNC_PASS_KEY);
    }
  } catch {}
  cachedFbAuth = null;
}

async function getFirebaseAuth(passwordOverride?: string): Promise<{ uid: string; idToken: string } | null> {
  const password = (passwordOverride ?? getCloudSyncPassword()).trim();
  if (!password) return null;
  if (!passwordOverride && cachedFbAuth && Date.now() < cachedFbAuth.expiresAt) {
    return { uid: cachedFbAuth.uid, idToken: cachedFbAuth.idToken };
  }

  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${FIREBASE_API_KEY}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: SYNC_EMAIL,
          password,
          returnSecureToken: true,
        }),
      }
    );
    if (!res.ok) return null;
    const data = await res.json();
    if (!data.localId || !data.idToken) return null;
    cachedFbAuth = {
      uid: data.localId,
      idToken: data.idToken,
      expiresAt: Date.now() + 45 * 60 * 1000,
    };
    return { uid: cachedFbAuth.uid, idToken: cachedFbAuth.idToken };
  } catch {
    return null;
  }
}

async function deriveKey(password: string, salt: Uint8Array): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, [
    'deriveKey',
  ]);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: salt as BufferSource, iterations: 120_000, hash: 'SHA-256' },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

function toBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function fromBase64(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function encryptPayload(payload: object, password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(password, salt);
  const plain = new TextEncoder().encode(JSON.stringify(payload));
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain));
  return JSON.stringify({
    v: 1,
    s: toBase64(salt),
    i: toBase64(iv),
    c: toBase64(cipher),
  });
}

async function decryptPayload<T>(raw: string, password: string): Promise<T | null> {
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.v !== 1 || !parsed.s || !parsed.i || !parsed.c) return null;
    const salt = fromBase64(parsed.s);
    const iv = fromBase64(parsed.i);
    const cipher = fromBase64(parsed.c);
    const key = await deriveKey(password, salt);
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv as BufferSource },
      key,
      cipher as BufferSource
    );
    return JSON.parse(new TextDecoder().decode(plain)) as T;
  } catch {
    return null;
  }
}

function docUrl(uid: string): string {
  return `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/users/${uid}/data/zwift_chronik_auth`;
}

export async function pushStravaAuthToCloud(
  config: StravaAuthConfig,
  passwordOverride?: string
): Promise<boolean> {
  const password = (passwordOverride ?? getCloudSyncPassword()).trim();
  if (!password) return false;
  const fb = await getFirebaseAuth(password);
  if (!fb) return false;

  try {
    const encrypted = await encryptPayload({ config, updatedAt: Date.now() }, password);
    const res = await fetch(docUrl(fb.uid), {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${fb.idToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        fields: {
          encryptedPayload: { stringValue: encrypted },
          updatedAt: { integerValue: String(Date.now()) },
        },
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function pullStravaAuthFromCloud(
  passwordOverride?: string
): Promise<{ status: 'ok'; config: StravaAuthConfig } | { status: 'empty' | 'auth_error' | 'error' }> {
  const password = (passwordOverride ?? getCloudSyncPassword()).trim();
  if (!password) return { status: 'auth_error' };
  const fb = await getFirebaseAuth(password);
  if (!fb) return { status: 'auth_error' };

  try {
    const res = await fetch(docUrl(fb.uid), {
      headers: { Authorization: `Bearer ${fb.idToken}` },
      cache: 'no-store',
    });
    if (res.status === 404) return { status: 'empty' };
    if (!res.ok) return { status: 'error' };
    const doc = await res.json();
    const raw = doc?.fields?.encryptedPayload?.stringValue;
    if (!raw) return { status: 'empty' };
    const decoded = await decryptPayload<{ config: StravaAuthConfig; updatedAt: number }>(raw, password);
    if (!decoded?.config?.accessToken) return { status: 'error' };
    return { status: 'ok', config: decoded.config };
  } catch {
    return { status: 'error' };
  }
}

export async function deleteStravaAuthFromCloud(): Promise<boolean> {
  const fb = await getFirebaseAuth();
  if (!fb) return false;
  try {
    const res = await fetch(docUrl(fb.uid), {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${fb.idToken}` },
    });
    return res.ok || res.status === 404;
  } catch {
    return false;
  }
}

/**
 * Liest optionale individuelle Bike-Komponenten-Zuordnungen aus dem gemeinsamen Analytics-Cloud-Dokument
 * (users/{uid}/data/strava_analytics), falls Cloud-Sync aktiv ist.
 */
export async function pullAnalyticsEquipmentFromCloud(): Promise<Record<string, ActivityEquipmentRecord> | null> {
  const password = getCloudSyncPassword().trim();
  if (!password) return null;
  const fb = await getFirebaseAuth(password);
  if (!fb) return null;

  try {
    const url = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/users/${fb.uid}/data/strava_analytics`;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${fb.idToken}` },
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const doc = await res.json();
    const rawJson = doc?.fields?.payload?.stringValue;
    if (!rawJson) return null;
    const parsed = JSON.parse(rawJson) as {
      activityEquipment?: Record<string, ActivityEquipmentRecord>;
    };
    if (parsed?.activityEquipment && typeof parsed.activityEquipment === 'object') {
      return parsed.activityEquipment;
    }
    return null;
  } catch {
    return null;
  }
}
