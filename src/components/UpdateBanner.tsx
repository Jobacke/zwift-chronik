import React, { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';

declare const __APP_BUILD_ID__: string | undefined;
const CURRENT_BUILD = typeof __APP_BUILD_ID__ !== 'undefined' ? __APP_BUILD_ID__ : 'dev';
const MIN_GAP = 60 * 1000;

/**
 * Automatisierte Versionsaktualisierung (analog zu analytics.vjbackhaus.de):
 * Fragt beim Öffnen, bei Tab-Fokus und alle 10 Minuten /version.json ab (cache: 'no-store').
 * Liegt online ein neuerer Build, erscheint „Neue Version verfügbar · Neu laden“ und erzwingt
 * via ?appv=… + Service-Worker-Cache-Bereinigung das sofortige Laden der neuen Version.
 */
export const UpdateBanner: React.FC = () => {
  const [available, setAvailable] = useState<{ build?: string; version?: string } | null>(null);

  useEffect(() => {
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('appv')) {
        url.searchParams.delete('appv');
        window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
      }
    } catch {
      /* ignore */
    }

    if (CURRENT_BUILD === 'dev') return undefined;
    let lastCheck = 0;
    let cancelled = false;

    const check = async (force = false) => {
      const now = Date.now();
      if (!force && now - lastCheck < MIN_GAP) return;
      lastCheck = now;
      try {
        const r = await fetch(`./version.json?t=${now}`, { cache: 'no-store' });
        if (!r.ok) return;
        const info = await r.json();
        if (!cancelled && info?.build && info.build !== CURRENT_BUILD) {
          setAvailable(info);
        }
      } catch {
        /* offline – später erneut */
      }
    };

    const onVisible = () => {
      if (document.visibilityState === 'visible') check();
    };
    const onManualTrigger = () => {
      check(true);
    };

    check();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    window.addEventListener('zwift-chronik-check-update', onManualTrigger);
    const timer = setInterval(() => check(), 10 * 60 * 1000);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
      window.removeEventListener('zwift-chronik-check-update', onManualTrigger);
      clearInterval(timer);
    };
  }, []);

  if (!available) return null;

  const reload = async () => {
    try {
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((reg) => reg.update()));
      }
    } catch {
      /* ignore */
    }
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('appv', String(available.build || Date.now()).slice(0, 12));
      window.location.replace(url.toString());
    } catch {
      window.location.reload();
    }
  };

  return (
    <div
      role="status"
      className="fixed left-1/2 bottom-6 z-50 flex w-[calc(100%-28px)] max-w-[520px] -translate-x-1/2 items-center gap-3 rounded-2xl bg-strava-500 py-2.5 pl-4 pr-2.5 text-white shadow-[0_12px_32px_rgba(0,0,0,0.5)]"
    >
      <span className="flex-1 text-xs sm:text-sm font-bold leading-snug">
        Neue Version{available.version ? ` ${available.version}` : ''} verfügbar
      </span>
      <button
        type="button"
        onClick={reload}
        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-white px-3 py-2 text-xs font-extrabold text-orange-700 transition hover:bg-orange-50"
      >
        <RefreshCw className="h-3.5 w-3.5" />
        Neu laden
      </button>
    </div>
  );
};
