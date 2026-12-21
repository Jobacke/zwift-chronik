import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Award,
  BarChart3,
  Check,
  ChevronLeft,
  Copy,
  Link2,
  List,
  RefreshCw,
  Sliders,
  Smartphone,
  Wrench,
} from 'lucide-react';
import { APP_CNAME, APP_NAME, APP_VERSION } from './version';
import { DEMO_RIDES } from './data/demoRides';
import {
  consumeOAuthNonce,
  exchangeOAuthCode,
  fetchStravaCyclingActivities,
  getLastSyncTimestamp,
  getStoredActivities,
  getStoredStravaConfig,
  getStoredTempCredentials,
  isStandalonePWA,
  parseOAuthState,
  restoreStravaConfigFromBackup,
  saveStoredActivities,
  saveStravaConfig,
  StravaAuthConfig,
} from './services/stravaApi';
import { getCloudSyncPassword, pullAnalyticsEquipmentFromCloud, pullStravaAuthFromCloud } from './services/cloudAuthSync';
import {
  ActivityEquipmentRecord,
  loadCachedAnalyticsEquipment,
  saveCachedAnalyticsEquipment,
} from './utils/equipmentChronik';
import { EnrichedRide, FilterState, StravaActivity } from './types/chronik';
import {
  applyFilters,
  computeSummaryStats,
  DEFAULT_FILTER_STATE,
  enrichActivities,
} from './utils/chronikMath';
import { FilterBar } from './components/FilterBar';
import { SummaryGrid } from './components/SummaryGrid';
import { PeriodChronikChart } from './components/PeriodChronikChart';
import { ParameterExplorer } from './components/ParameterExplorer';
import { RecordsAndCompare } from './components/RecordsAndCompare';
import { RidesChronikTable } from './components/RidesChronikTable';
import { RideDetailModal } from './components/RideDetailModal';
import { StravaConnectModal } from './components/StravaConnectModal';
import { UpdateBanner } from './components/UpdateBanner';
import { EquipmentChronikView } from './components/EquipmentChronikView';

type TabKey = 'overview' | 'explorer' | 'records' | 'equipment' | 'table';

const WEIGHT_STORAGE_KEY = 'zwift_chronik_weight_kg';

export default function App() {
  const [auth, setAuth] = useState<StravaAuthConfig | null>(() => getStoredStravaConfig());
  const [rawActivities, setRawActivities] = useState<StravaActivity[]>(() => {
    const stored = getStoredActivities();
    return stored && stored.length > 0 ? stored : DEMO_RIDES;
  });
  const [isDemoMode, setIsDemoMode] = useState<boolean>(() => {
    const stored = getStoredActivities();
    return !(stored && stored.length > 0);
  });
  const [weightKg, setWeightKg] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem(WEIGHT_STORAGE_KEY));
      return Number.isFinite(saved) && saved >= 35 && saved <= 200 ? saved : 94;
    } catch {
      return 94;
    }
  });

  const [filter, setFilter] = useState<FilterState>(DEFAULT_FILTER_STATE);
  const [activeTab, setActiveTab] = useState<TabKey>('overview');
  const [selectedRide, setSelectedRide] = useState<EnrichedRide | null>(null);
  const [connectOpen, setConnectOpen] = useState(false);
  const [pendingCode, setPendingCode] = useState<string | null>(null);
  const [pendingHint, setPendingHint] = useState<string | null>(null);
  const [handoffCode, setHandoffCode] = useState<string | null>(null);
  const [handoffCopied, setHandoffCopied] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [lastSyncAt, setLastSyncAt] = useState<number | null>(() => getLastSyncTimestamp());
  const [equipmentOverrides, setEquipmentOverrides] = useState<Record<string, ActivityEquipmentRecord>>(() =>
    loadCachedAnalyticsEquipment()
  );

  // Optionale individuelle Komponenten-Zuordnungen aus Analytics Cloud-Sync übernehmen
  useEffect(() => {
    if (!getCloudSyncPassword()) return;
    let cancelled = false;
    pullAnalyticsEquipmentFromCloud().then((remote) => {
      if (!cancelled && remote && Object.keys(remote).length > 0) {
        saveCachedAnalyticsEquipment(remote);
        setEquipmentOverrides(remote);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [auth]);

  const handleWeightChange = (kg: number) => {
    setWeightKg(kg);
    try {
      localStorage.setItem(WEIGHT_STORAGE_KEY, String(kg));
    } catch {}
  };

  const syncFromStrava = useCallback(async () => {
    setSyncing(true);
    setSyncError(null);
    try {
      const acts = await fetchStravaCyclingActivities();
      setRawActivities(acts);
      setIsDemoMode(false);
      setLastSyncAt(Date.now());
    } catch (err: any) {
      setSyncError(err?.message || 'Strava-Abruf fehlgeschlagen.');
    } finally {
      setSyncing(false);
    }
  }, []);

  // Strava OAuth Callback & Safari→App-Übergabe verarbeiten
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('code');
    const oauthError = params.get('error');
    const state = params.get('state');
    if (oauthError) {
      window.history.replaceState({}, document.title, window.location.pathname);
      setSyncError('Strava-Freigabe wurde abgebrochen oder verweigert.');
      return;
    }
    if (!code) return;

    window.history.replaceState({}, document.title, window.location.pathname);
    const { prefix, isAppMode } = parseOAuthState(state);

    // Wenn die Anmeldung aus der installierten iPhone-/Mac-Web-App gestartet wurde,
    // aber der Rücksprung in Safari landet → Code NICHT in Safari verbrennen, sondern für die App anzeigen!
    if (isAppMode && !isStandalonePWA()) {
      setHandoffCode(code);
      setHandoffCopied(false);
      return;
    }

    const nonceOk = consumeOAuthNonce(state);
    const { clientId, clientSecret } = getStoredTempCredentials();
    const existingAuth = getStoredStravaConfig();
    const knownRelayState = prefix === 'freizeit_chronik' || prefix === 'zwift';

    if (!clientSecret) {
      if (existingAuth) {
        // Bereits dauerhaft verbunden → kein störendes Anmeldefenster öffnen
        return;
      }
      setPendingCode(code);
      setPendingHint(
        'Strava-Freigabecode empfangen, aber in diesem Browser ist dein Client Secret noch nicht gespeichert. Bitte Secret eintragen und unten auf „Einlösen“ tippen.'
      );
      setConnectOpen(true);
      return;
    }

    if (!nonceOk && !knownRelayState) {
      if (existingAuth) return;
      setPendingCode(code);
      setPendingHint(
        'Strava-Freigabecode empfangen. Falls du aus der Freizeit-Dashboard App kommst, kopiere diesen Code in die App – oder klicke unten auf „Einlösen“.'
      );
      setConnectOpen(true);
      return;
    }

    setSyncing(true);
    exchangeOAuthCode(clientId, clientSecret, code)
      .then((cfg) => {
        setAuth(cfg);
        setConnectOpen(false);
        return fetchStravaCyclingActivities();
      })
      .then((acts) => {
        setRawActivities(acts);
        setIsDemoMode(false);
        setLastSyncAt(Date.now());
      })
      .catch((err: any) => {
        // Falls bereits eine gültige Verbindung besteht (z. B. doppeltes Callback-Fenster in Safari Web-App), nicht mit Fehler stören
        if (getStoredStravaConfig()) {
          return;
        }
        setSyncError(err?.message || 'Strava-Anmeldung fehlgeschlagen.');
      })
      .finally(() => setSyncing(false));
  }, []);

  // Backup-Wiederherstellung (IndexedDB + Freizeit-Board Parent-Tresor), falls localStorage leer ist
  useEffect(() => {
    if (auth) return;
    let cancelled = false;
    restoreStravaConfigFromBackup().then((restored) => {
      if (!cancelled && restored) {
        setAuth(restored);
      }
    });

    if (typeof window !== 'undefined' && window.self !== window.top) {
      const onMessage = (ev: MessageEvent) => {
        if (ev.source !== window.parent) return;
        if (ev.data?.type === 'board-storage-value' && ev.data?.key === 'strava_pulse_auth' && ev.data?.value) {
          try {
            const parsed = JSON.parse(ev.data.value) as StravaAuthConfig;
            if (parsed && parsed.accessToken) {
              saveStravaConfig(parsed, true);
              if (!cancelled) setAuth(parsed);
            }
          } catch {}
        }
      };
      window.addEventListener('message', onMessage);
      try {
        window.parent.postMessage({ type: 'board-storage-get', key: 'strava_pulse_auth' }, '*');
      } catch {}
      return () => {
        cancelled = true;
        window.removeEventListener('message', onMessage);
      };
    }
    return () => {
      cancelled = true;
    };
  }, [auth]);

  // Auto-Sync beim Öffnen: falls lokal noch nicht verbunden aber Cloud-Sync-Passwort da ist -> automatisch laden
  useEffect(() => {
    if (auth) {
      const ts = getLastSyncTimestamp();
      if (!ts || Date.now() - ts > 5 * 60_000) {
        syncFromStrava();
      }
      return;
    }
    if (getCloudSyncPassword()) {
      pullStravaAuthFromCloud().then((res) => {
        if (res.status === 'ok') {
          saveStravaConfig(res.config, true);
          setAuth(res.config);
        }
      });
    }
  }, [auth, syncFromStrava]);

  // Beim Zurückkehren in die App prüfen, ob der Board-Tresor ein neueres Token hat
  useEffect(() => {
    const onResume = () => {
      if (document.visibilityState && document.visibilityState !== 'visible') return;
      const latest = getStoredStravaConfig();
      if (latest && (!auth || latest.accessToken !== auth.accessToken)) {
        setAuth(latest);
      }
    };
    document.addEventListener('visibilitychange', onResume);
    window.addEventListener('focus', onResume);
    window.addEventListener('pageshow', onResume);
    return () => {
      document.removeEventListener('visibilitychange', onResume);
      window.removeEventListener('focus', onResume);
      window.removeEventListener('pageshow', onResume);
    };
  }, [auth]);

  const enrichedRides = useMemo(
    () => enrichActivities(rawActivities, weightKg),
    [rawActivities, weightKg]
  );

  const filteredRides = useMemo(
    () => applyFilters(enrichedRides, filter),
    [enrichedRides, filter]
  );

  const summaryStats = useMemo(
    () => computeSummaryStats(filteredRides, weightKg),
    [filteredRides, weightKg]
  );

  const tabs: { key: TabKey; label: string; mobileLabel: string; icon: React.ReactNode }[] = [
    { key: 'overview', label: 'Übersicht & Perioden', mobileLabel: 'Übersicht', icon: <BarChart3 className="h-4 w-4 shrink-0" /> },
    { key: 'explorer', label: 'Parameter & Muster', mobileLabel: 'Parameter', icon: <Sliders className="h-4 w-4 shrink-0" /> },
    { key: 'records', label: 'Bestwerte & Vergleich', mobileLabel: 'Bestwerte', icon: <Award className="h-4 w-4 shrink-0" /> },
    { key: 'equipment', label: 'Komponenten-Chronik', mobileLabel: 'Komponenten', icon: <Wrench className="h-4 w-4 shrink-0" /> },
    { key: 'table', label: 'Fahrten-Chronik', mobileLabel: 'Chronik', icon: <List className="h-4 w-4 shrink-0" /> },
  ];

  const shortAthleteName = auth?.athleteName ? auth.athleteName.split(' ')[0] : 'Strava';

  const isInsideFreizeitBoard =
    typeof window !== 'undefined' &&
    (window.location.pathname.includes('/rennrad-chronik') || window.self !== window.top);

  const handleBackToFreizeit = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (window.self !== window.top) {
      e.preventDefault();
      try {
        const targetOrigin = window.location.pathname.includes('/rennrad-chronik')
          ? window.location.origin
          : 'https://freizeit.vjbackhaus.de';
        window.parent.postMessage({ type: 'board-close-cockpit' }, targetOrigin);
      } catch {
        window.top?.location.assign('../');
      }
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      {/* Header mit sauberer iOS Safe-Area (2-zeilig kompakt auf iPhone, 1-zeilig auf Desktop) */}
      <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-ink-950/92 backdrop-blur-xl safe-header">
        <div className="mx-auto max-w-7xl px-3.5 sm:px-6">
          {/* Desktop (sm+): 1-zeilig | Mobile (<sm): obere Aktionsleiste + darunter Titelzeile */}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
            {/* Mobile Zeile 1: ‹ Freizeit links, Sync & Strava rechts */}
            <div className="flex items-center justify-between gap-2 sm:hidden">
              {isInsideFreizeitBoard ? (
                <a
                  href="../"
                  onClick={handleBackToFreizeit}
                  className="inline-flex shrink-0 items-center gap-0.5 rounded-xl border border-white/15 bg-white/[0.07] px-2.5 py-1.5 text-xs font-semibold text-slate-200 transition active:scale-95"
                  title="Zurück zum Freizeit-Board"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  <span>Freizeit</span>
                </a>
              ) : (
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Strava · Radsport
                </span>
              )}

              <div className="flex shrink-0 items-center gap-1.5">
                {auth && (
                  <button
                    type="button"
                    onClick={syncFromStrava}
                    disabled={syncing}
                    className="chip px-2.5 py-1.5"
                    title="Strava-Daten jetzt aktualisieren"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 text-cyan-300 ${syncing ? 'animate-spin' : ''}`} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setConnectOpen(true)}
                  className={`chip whitespace-nowrap px-2.5 py-1.5 ${
                    auth
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                      : 'border-strava-500/50 bg-strava-500/20 text-orange-100'
                  }`}
                >
                  <Link2 className="h-3.5 w-3.5 shrink-0" />
                  <span>{auth ? shortAthleteName : 'Strava'}</span>
                </button>
              </div>
            </div>

            {/* Titelblock (Mobile Zeile 2 · Desktop links) */}
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              {isInsideFreizeitBoard && (
                <a
                  href="../"
                  onClick={handleBackToFreizeit}
                  className="hidden sm:inline-flex shrink-0 items-center gap-1 rounded-xl border border-white/15 bg-white/[0.07] px-2.5 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-white/30 hover:bg-white/[0.12] hover:text-white"
                  title="Zurück zum Freizeit-Board"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  <span>Freizeit</span>
                </a>
              )}
              <img
                src="./apple-touch-icon.png?v=1.0.6"
                alt="Rennrad-Chronik Icon"
                className="h-8 w-8 sm:h-10 sm:w-10 shrink-0 rounded-xl sm:rounded-2xl border border-white/10 shadow-lg shadow-strava-500/20 object-cover"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h1 className="truncate text-base sm:text-lg font-bold tracking-tight text-white">
                    {APP_NAME}
                  </h1>
                  <button
                    type="button"
                    onClick={() => window.dispatchEvent(new Event('zwift-chronik-check-update'))}
                    title="Klicken zum Prüfen auf neue Versionen"
                    className="shrink-0 rounded-md border border-white/10 bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-semibold text-slate-300 transition hover:border-strava-400/50 hover:text-white num"
                  >
                    {APP_VERSION}
                  </button>
                </div>
                <p className="hidden sm:block text-xs text-slate-400">
                  Parameter-, Kadenz-, Puls- &amp; Leistungs-Chronik für Rennrad &amp; Zwift
                </p>
              </div>
            </div>

            {/* Desktop Aktionen rechts */}
            <div className="hidden sm:flex shrink-0 items-center gap-2">
              {auth && (
                <button
                  type="button"
                  onClick={syncFromStrava}
                  disabled={syncing}
                  className="chip"
                  title="Strava-Daten jetzt aktualisieren"
                >
                  <RefreshCw className={`h-3.5 w-3.5 text-cyan-300 ${syncing ? 'animate-spin' : ''}`} />
                  <span>{syncing ? 'Synchronisiere …' : 'Sync'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setConnectOpen(true)}
                className={`chip whitespace-nowrap ${
                  auth
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                    : 'border-strava-500/50 bg-strava-500/20 text-orange-100'
                }`}
              >
                <Link2 className="h-3.5 w-3.5 shrink-0" />
                <span>{auth ? auth.athleteName || 'Strava aktiv' : 'Strava verbinden'}</span>
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-7xl flex-1 space-y-5 px-4 py-5 sm:px-6">
        {/* Demo-Hinweis nur anzeigen, solange weder verbunden noch synchronisiert wird */}
        {isDemoMode && !auth && !syncing && (
          <div className="flex flex-col gap-2 rounded-2xl border border-cyan-400/25 bg-cyan-500/10 px-4 py-3 text-xs text-cyan-100 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 shrink-0 text-cyan-300" />
              <span>
                <strong>Demo-Daten aktiv:</strong> Verbinde dein Strava-Konto (oder importiere eine
                JSON-Datei), um deine echten Rennrad- &amp; Zwift-Fahrten auszuwerten.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setConnectOpen(true)}
              className="shrink-0 rounded-xl bg-strava-500 px-3 py-1.5 font-semibold text-white hover:bg-strava-400"
            >
              Jetzt mit Strava verbinden
            </button>
          </div>
        )}

        {syncError && (
          <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
            {syncError}
          </div>
        )}

        {/* Zentrale Filter-Leiste */}
        <FilterBar
          filter={filter}
          onChange={setFilter}
          totalCount={enrichedRides.length}
          filteredCount={filteredRides.length}
        />

        {/* Navigations-Tabs (2x2 Grid auf iPhone, Flex-Leiste auf Desktop) */}
        <nav className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setActiveTab(t.key)}
              className={`inline-flex items-center justify-center sm:justify-start gap-2 rounded-2xl border px-3 py-2.5 sm:px-4 text-xs sm:text-sm font-semibold transition ${
                activeTab === t.key
                  ? 'border-strava-500/60 bg-strava-500/20 text-white shadow-lg shadow-strava-500/10'
                  : 'border-white/[0.07] bg-white/[0.03] text-slate-400 hover:bg-white/[0.07] hover:text-white'
              }`}
            >
              {t.icon}
              <span className="sm:hidden">{t.mobileLabel}</span>
              <span className="hidden sm:inline">{t.label}</span>
            </button>
          ))}
        </nav>

        {/* Tab-Inhalt */}
        {activeTab === 'overview' && (
          <div className="space-y-5">
            <SummaryGrid stats={summaryStats} />
            <PeriodChronikChart rides={filteredRides} />
          </div>
        )}

        {activeTab === 'explorer' && (
          <ParameterExplorer rides={filteredRides} onSelectRide={setSelectedRide} />
        )}

        {activeTab === 'records' && (
          <RecordsAndCompare
            rides={filteredRides}
            weightKg={weightKg}
            onSelectRide={setSelectedRide}
          />
        )}

        {activeTab === 'equipment' && (
          <EquipmentChronikView
            rides={filteredRides}
            allRides={enrichedRides}
            equipmentOverrides={equipmentOverrides}
            onSelectRide={setSelectedRide}
          />
        )}

        {activeTab === 'table' && (
          <RidesChronikTable rides={filteredRides} onSelectRide={setSelectedRide} />
        )}
      </main>

      {/* Footer mit sichtbarer Versionsnummer & Safe-Area */}
      <footer className="mt-8 border-t border-white/[0.06] bg-black/25 safe-footer">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-4 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-300">{APP_NAME}</span>
            <span className="rounded border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[10px] font-semibold text-slate-300 num">
              {APP_VERSION}
            </span>
            <span>· {APP_CNAME}</span>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <span>[M] Messwert · [B] Berechnung</span>
            {lastSyncAt && (
              <span className="num">
                Letzter Sync:{' '}
                {new Date(lastSyncAt).toLocaleString('de-DE', {
                  day: '2-digit',
                  month: '2-digit',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            )}
          </div>
        </div>
      </footer>

      {/* Modals */}
      <RideDetailModal
        ride={selectedRide}
        equipmentOverrides={equipmentOverrides}
        onClose={() => setSelectedRide(null)}
      />
      <StravaConnectModal
        open={connectOpen}
        onClose={() => {
          setConnectOpen(false);
          setPendingCode(null);
          setPendingHint(null);
        }}
        auth={auth}
        weightKg={weightKg}
        onWeightChange={handleWeightChange}
        initialCode={pendingCode}
        initialHint={pendingHint}
        onImportActivities={(acts) => {
          saveStoredActivities(acts);
          setRawActivities(acts);
          setIsDemoMode(false);
          setLastSyncAt(Date.now());
        }}
        onCloudAuthLoaded={(cfg) => {
          setAuth(cfg);
          setPendingCode(null);
          setPendingHint(null);
          setConnectOpen(false);
          setTimeout(() => syncFromStrava(), 100);
        }}
        onDisconnected={() => {
          setAuth(null);
          setRawActivities(DEMO_RIDES);
          setIsDemoMode(true);
          setLastSyncAt(null);
        }}
      />

      {/* Safari -> Freizeit-Dashboard Web-App Übergabe-Dialog */}
      {handoffCode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md">
          <div className="w-full max-w-md rounded-3xl border border-amber-400/30 bg-ink-900/95 p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-amber-500/20 text-amber-300">
                <Smartphone className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">Strava-Freigabe an App übergeben</h3>
                <p className="text-xs text-slate-400">Einmalig für dauerhafte Anmeldung in der Web-App</p>
              </div>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Strava hat die Freigabe im <strong>Safari-Fenster</strong> geöffnet (getrennter Speicher).
              Kopiere diesen einmaligen Freigabecode, wechsle zurück ins <strong>Freizeit-Dashboard → Rennrad-Chronik</strong>{' '}
              und tippe dort auf <strong>„Aus Zwischenablage einfügen &amp; dauerhaft verbinden“</strong>.
            </p>
            <div className="rounded-xl border border-white/10 bg-black/40 px-3 py-2 font-mono text-xs text-amber-200 break-all select-all">
              {handoffCode}
            </div>
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(handoffCode);
                  setHandoffCopied(true);
                } catch {
                  setHandoffCopied(false);
                }
              }}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-strava-500 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-strava-500/20 hover:bg-strava-400"
            >
              {handoffCopied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {handoffCopied ? 'Kopiert! Jetzt zurück zur App wechseln' : 'Freigabecode kopieren'}
            </button>
            <div className="flex items-center justify-between pt-1 text-xs">
              <button
                type="button"
                onClick={() => {
                  const code = handoffCode;
                  setHandoffCode(null);
                  setPendingCode(code);
                  setPendingHint(null);
                  setConnectOpen(true);
                }}
                className="text-slate-300 hover:text-white underline underline-offset-2"
              >
                Oder direkt hier in Safari verbinden
              </button>
              <button
                type="button"
                onClick={() => setHandoffCode(null)}
                className="text-slate-400 hover:text-white"
              >
                Schließen
              </button>
            </div>
          </div>
        </div>
      )}
      <UpdateBanner />
    </div>
  );
}
