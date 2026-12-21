import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ClipboardPaste,
  Cloud,
  CloudDownload,
  CloudUpload,
  KeyRound,
  LogOut,
  Smartphone,
  Upload,
  X,
} from 'lucide-react';
import {
  clearStravaAuth,
  DEFAULT_STRAVA_CLIENT_ID,
  exchangeOAuthCode,
  extractStravaCode,
  getStoredTempCredentials,
  isStandalonePWA,
  parseImportedJson,
  saveStravaConfig,
  startStravaOAuth,
  StravaAuthConfig,
} from '../services/stravaApi';
import {
  deleteStravaAuthFromCloud,
  getCloudSyncPassword,
  pullStravaAuthFromCloud,
  pushStravaAuthToCloud,
  setCloudSyncPassword,
} from '../services/cloudAuthSync';
import { StravaActivity } from '../types/chronik';

interface Props {
  open: boolean;
  onClose: () => void;
  auth: StravaAuthConfig | null;
  weightKg: number;
  onWeightChange: (kg: number) => void;
  onImportActivities: (activities: StravaActivity[]) => void;
  onCloudAuthLoaded: (config: StravaAuthConfig) => void;
  onDisconnected: () => void;
  initialCode?: string | null;
  initialHint?: string | null;
}

export const StravaConnectModal: React.FC<Props> = ({
  open,
  onClose,
  auth,
  weightKg,
  onWeightChange,
  onImportActivities,
  onCloudAuthLoaded,
  onDisconnected,
  initialCode,
  initialHint,
}) => {
  const temp = getStoredTempCredentials();
  const [clientId, setClientId] = useState(auth?.clientId || temp.clientId || DEFAULT_STRAVA_CLIENT_ID);
  const [clientSecret, setClientSecret] = useState(auth?.clientSecret || temp.clientSecret || '');
  const [syncPassword, setSyncPassword] = useState(() => getCloudSyncPassword());
  const [manualCode, setManualCode] = useState(initialCode || '');
  const [showCodeBox, setShowCodeBox] = useState(() => Boolean(initialCode) || (isStandalonePWA() && !auth));
  const [redeemBusy, setRedeemBusy] = useState(false);
  const [cloudBusy, setCloudBusy] = useState(false);
  const [cloudMsg, setCloudMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [importMsg, setImportMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const t = getStoredTempCredentials();
    if (!clientId) setClientId(auth?.clientId || t.clientId || DEFAULT_STRAVA_CLIENT_ID);
    if (!clientSecret && (auth?.clientSecret || t.clientSecret)) {
      setClientSecret(auth?.clientSecret || t.clientSecret);
    }
    if (initialCode) {
      setManualCode(initialCode);
      setShowCodeBox(true);
    } else if (isStandalonePWA() && !auth) {
      setShowCodeBox(true);
    }
    if (initialHint) {
      setError(initialHint);
    }
  }, [open, initialCode, initialHint, auth]);

  if (!open) return null;

  const handleConnect = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!clientId.trim() || !clientSecret.trim()) {
      setError('Bitte Client ID und Client Secret aus deinen Strava API-Einstellungen eingeben.');
      return;
    }
    if (syncPassword.trim()) {
      setCloudSyncPassword(syncPassword.trim());
    }
    try {
      startStravaOAuth(clientId, clientSecret);
    } catch (err: any) {
      setError(err?.message || 'Verbindung konnte nicht gestartet werden.');
    }
  };

  const redeemCode = async (rawInput: string) => {
    setError(null);
    const code = extractStravaCode(rawInput);
    if (!code) {
      setError('Kein gültiger Strava-Freigabecode erkannt. Bitte Code oder Rücksprung-URL aus Safari einfügen.');
      return;
    }
    if (!clientId.trim() || !clientSecret.trim()) {
      setError('Bitte zuerst Client ID und Client Secret eintragen, dann Code einlösen.');
      return;
    }
    if (syncPassword.trim()) {
      setCloudSyncPassword(syncPassword.trim());
    }
    setRedeemBusy(true);
    try {
      const cfg = await exchangeOAuthCode(clientId, clientSecret, code);
      setManualCode('');
      onCloudAuthLoaded(cfg);
    } catch (err: any) {
      setError(err?.message || 'Freigabecode konnte nicht eingelöst werden. Bitte erneut mit Strava verbinden.');
    } finally {
      setRedeemBusy(false);
    }
  };

  const handlePasteAndRedeem = async () => {
    setError(null);
    try {
      const clip = await navigator.clipboard.readText();
      if (!clip || !clip.trim()) {
        setError('Zwischenablage ist leer. Bitte zuerst in Safari auf „Freigabecode kopieren“ tippen.');
        return;
      }
      setManualCode(clip.trim());
      await redeemCode(clip.trim());
    } catch {
      setError('Bitte den kopierten Code manuell in das Eingabefeld einfügen und auf „Code einlösen“ tippen.');
    }
  };

  const handleCloudSave = async () => {
    setCloudMsg(null);
    if (!auth) {
      setCloudMsg({ text: 'Bitte zuerst einmalig mit Strava verbinden.', ok: false });
      return;
    }
    if (!syncPassword.trim()) {
      setCloudMsg({ text: 'Bitte dein Cloud-Sync-Passwort eingeben.', ok: false });
      return;
    }
    setCloudBusy(true);
    setCloudSyncPassword(syncPassword.trim());
    const ok = await pushStravaAuthToCloud(auth, syncPassword.trim());
    setCloudBusy(false);
    setCloudMsg(
      ok
        ? {
            text: 'Strava-Verknüpfung AES-256-verschlüsselt in deinem Cloud-Tresor gesichert! Auf iPhone/iPad reicht ab jetzt das Sync-Passwort.',
            ok: true,
          }
        : { text: 'Cloud-Anmeldung fehlgeschlagen – bitte Sync-Passwort prüfen.', ok: false }
    );
  };

  const handleCloudLoad = async () => {
    setCloudMsg(null);
    if (!syncPassword.trim()) {
      setCloudMsg({ text: 'Bitte dein Cloud-Sync-Passwort eingeben.', ok: false });
      return;
    }
    setCloudBusy(true);
    setCloudSyncPassword(syncPassword.trim());
    const res = await pullStravaAuthFromCloud(syncPassword.trim());
    setCloudBusy(false);

    if (res.status === 'ok') {
      saveStravaConfig(res.config, true);
      onCloudAuthLoaded(res.config);
      setCloudMsg({
        text: `Strava-Verknüpfung (${res.config.athleteName || 'Athlet'}) geladen – synchronisiere Fahrten …`,
        ok: true,
      });
    } else if (res.status === 'empty') {
      setCloudMsg({
        text: 'Im Cloud-Tresor liegt noch keine Strava-Verknüpfung. Bitte zuerst auf einem verbundenen Gerät auf „In Cloud sichern“ tippen.',
        ok: false,
      });
    } else if (res.status === 'auth_error') {
      setCloudMsg({ text: 'Sync-Passwort nicht korrekt – bitte prüfen.', ok: false });
    } else {
      setCloudMsg({ text: 'Cloud-Tresor konnte nicht gelesen werden.', ok: false });
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    setImportMsg(null);
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseImportedJson(text);
      if (parsed.length === 0) {
        setError('Keine gültigen Strava-Radsport-Aktivitäten in der JSON-Datei gefunden.');
        return;
      }
      onImportActivities(parsed);
      setImportMsg(`${parsed.length} Radsport-Einheiten erfolgreich importiert.`);
    } catch {
      setError('Datei konnte nicht als Strava-JSON gelesen werden.');
    }
  };

  const handleDisconnect = async () => {
    if (getCloudSyncPassword()) {
      await deleteStravaAuthFromCloud();
    }
    clearStravaAuth();
    onDisconnected();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 p-0 sm:p-4 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-white/10 bg-ink-900/95 p-5 sm:p-6 shadow-2xl space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/[0.08] pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-strava-500/20 text-strava-400">
              <KeyRound className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Strava-Verbindung &amp; Cloud-Tresor</h3>
              <p className="text-xs text-slate-400">Dauerhaft gespeichert · synchronisierbar Mac ↔ iPhone</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-white/10 bg-white/[0.05] p-2 text-slate-400 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {auth && (
          <div className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs">
            <div className="flex items-center gap-2 text-emerald-200">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>
                Dauerhaft verbunden als <strong>{auth.athleteName || 'Strava-Athlet'}</strong> (Auto-Refresh &amp; Tresor-Backup aktiv)
              </span>
            </div>
            <button
              type="button"
              onClick={handleDisconnect}
              className="inline-flex items-center gap-1 rounded-lg border border-rose-400/30 bg-rose-500/15 px-2.5 py-1 text-rose-200 hover:bg-rose-500/25"
            >
              <LogOut className="h-3.5 w-3.5" />
              Trennen
            </button>
          </div>
        )}

        {/* Geräteübergreifender Cloud-Tresor (AES-256-GCM + Firestore) */}
        <div className="rounded-2xl border border-cyan-400/25 bg-cyan-500/[0.07] p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Cloud className="h-4 w-4 text-cyan-300" />
            <div className="text-xs font-semibold text-white">
              Geräteübergreifend synchronisieren (Mac ↔ iPhone)
            </div>
          </div>
          <p className="text-[11px] text-slate-300 leading-relaxed">
            Speichert deine Strava-Verknüpfung <strong>AES-256-verschlüsselt</strong> in deinem
            Sync-Konto (<code className="text-cyan-200">strava-sync@vjbackhaus.de</code>). Einmal auf
            dem Mac sichern – auf dem iPhone genügt das Sync-Passwort ohne erneute Strava-Anmeldung.
          </p>
          <input
            type="password"
            value={syncPassword}
            onChange={(e) => setSyncPassword(e.target.value)}
            placeholder="Cloud-Sync-Passwort (wie bei Analytics)"
            className="input-field"
          />
          <div className="flex flex-wrap gap-2">
            {auth && (
              <button
                type="button"
                disabled={cloudBusy}
                onClick={handleCloudSave}
                className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-500/25 border border-cyan-400/40 px-3 py-2 text-xs font-semibold text-cyan-100 hover:bg-cyan-500/35 disabled:opacity-50"
              >
                <CloudUpload className="h-3.5 w-3.5" />
                {cloudBusy ? 'Speichere …' : 'In Cloud sichern'}
              </button>
            )}
            <button
              type="button"
              disabled={cloudBusy}
              onClick={handleCloudLoad}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 border border-white/15 px-3 py-2 text-xs font-semibold text-white hover:bg-white/15 disabled:opacity-50"
            >
              <CloudDownload className="h-3.5 w-3.5" />
              {cloudBusy ? 'Lade …' : 'Aus Cloud laden'}
            </button>
          </div>
          {cloudMsg && (
            <div
              className={`rounded-xl px-3 py-2 text-xs ${
                cloudMsg.ok
                  ? 'border border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                  : 'border border-rose-500/30 bg-rose-500/10 text-rose-200'
              }`}
            >
              {cloudMsg.text}
            </div>
          )}
        </div>

        {/* Direkte Strava OAuth-Anmeldung */}
        <form onSubmit={handleConnect} className="space-y-3">
          <div className="eyebrow text-slate-300">Erstmalig mit Strava verbinden</div>
          <label className="block space-y-1">
            <span className="eyebrow">Strava Client ID</span>
            <input
              type="text"
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              className="input-field num"
              placeholder="290793"
            />
          </label>
          <label className="block space-y-1">
            <span className="eyebrow">Strava Client Secret (nur lokal im Browser)</span>
            <input
              type="password"
              value={clientSecret}
              onChange={(e) => setClientSecret(e.target.value)}
              className="input-field"
              placeholder="Client Secret aus strava.com/settings/api"
            />
          </label>
          <p className="text-[11px] text-slate-400">
            Hinweis: Auf diesem Gerät bleibt die Verbindung dauerhaft im Browser &amp; IndexedDB-Tresor
            gespeichert und erneuert abgelaufene Tokens automatisch im Hintergrund.
          </p>

          {error && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
              {error}
            </div>
          )}

          <button
            type="submit"
            className="w-full rounded-xl bg-strava-500 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-strava-500/20 transition hover:bg-strava-400"
          >
            Mit Strava verbinden &amp; synchronisieren
          </button>
        </form>

        {/* Safari -> App Übergabe (für iPhone Home-Screen / macOS Web-App) */}
        {(!auth || Boolean(initialCode)) && (
          <div className="rounded-2xl border border-amber-400/25 bg-amber-500/[0.07] p-4 space-y-3">
            <button
              type="button"
              onClick={() => setShowCodeBox((v) => !v)}
              className="flex w-full items-center justify-between text-left"
            >
              <div className="flex items-center gap-2">
                <Smartphone className="h-4 w-4 text-amber-300 shrink-0" />
                <span className="text-xs font-semibold text-white">
                  Freigabecode aus Safari einlösen (iPhone / Mac Web-App)
                </span>
              </div>
              <span className="text-[11px] text-amber-200">{showCodeBox ? 'Ausblenden' : 'Öffnen'}</span>
            </button>

            {showCodeBox && (
              <div className="space-y-2.5">
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  Wenn Strava nach dem Klick oben in <strong>Safari</strong> geöffnet wurde: dort auf{' '}
                  <strong>„Freigabecode kopieren“</strong> tippen, zurück in die App wechseln und hier
                  einfügen – danach bleibst du <strong>dauerhaft angemeldet</strong>.
                </p>
                <button
                  type="button"
                  disabled={redeemBusy}
                  onClick={handlePasteAndRedeem}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-amber-400/40 bg-amber-500/20 px-3 py-2 text-xs font-semibold text-amber-100 hover:bg-amber-500/30 disabled:opacity-50"
                >
                  <ClipboardPaste className="h-3.5 w-3.5" />
                  {redeemBusy ? 'Verbinde dauerhaft …' : 'Aus Zwischenablage einfügen & dauerhaft verbinden'}
                </button>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={manualCode}
                    onChange={(e) => setManualCode(e.target.value)}
                    placeholder="Oder Freigabecode hier einfügen …"
                    className="input-field flex-1 text-xs"
                  />
                  <button
                    type="button"
                    disabled={redeemBusy || !manualCode.trim()}
                    onClick={() => redeemCode(manualCode)}
                    className="shrink-0 rounded-xl bg-white/10 border border-white/15 px-3 py-2 text-xs font-semibold text-white hover:bg-white/15 disabled:opacity-40"
                  >
                    Einlösen
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Gewicht für W/kg */}
        <div className="surface-muted p-4 space-y-2">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-semibold text-white">Körpergewicht für W/kg</div>
              <div className="text-[11px] text-slate-400">Wird nur für die Berechnung W/kg verwendet.</div>
            </div>
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                min={40}
                max={180}
                step={0.5}
                value={weightKg}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  if (Number.isFinite(v) && v >= 35 && v <= 200) onWeightChange(v);
                }}
                className="input-field w-20 text-right num py-1.5"
              />
              <span className="text-xs text-slate-400">kg</span>
            </div>
          </div>
        </div>

        {/* Alternativer JSON-Import */}
        <div className="surface-muted p-4 space-y-2">
          <div className="text-xs font-semibold text-white">Offline-Alternative: Strava-JSON importieren</div>
          <p className="text-[11px] text-slate-400">
            Du kannst auch eine exportierte Strava-Aktivitäten-JSON-Datei direkt lokal einlesen.
          </p>
          <label className="chip cursor-pointer">
            <Upload className="h-3.5 w-3.5 text-cyan-300" />
            JSON-Datei wählen
            <input type="file" accept=".json,application/json" onChange={handleFileUpload} className="hidden" />
          </label>
          {importMsg && <div className="text-xs text-emerald-300">{importMsg}</div>}
        </div>
      </div>
    </div>
  );
};
