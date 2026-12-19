import React, { useState } from 'react';
import { CheckCircle2, KeyRound, LogOut, Upload, X } from 'lucide-react';
import {
  clearStravaAuth,
  DEFAULT_STRAVA_CLIENT_ID,
  getStoredTempCredentials,
  parseImportedJson,
  startStravaOAuth,
  StravaAuthConfig,
} from '../services/stravaApi';
import { StravaActivity } from '../types/chronik';

interface Props {
  open: boolean;
  onClose: () => void;
  auth: StravaAuthConfig | null;
  weightKg: number;
  onWeightChange: (kg: number) => void;
  onImportActivities: (activities: StravaActivity[]) => void;
  onDisconnected: () => void;
}

export const StravaConnectModal: React.FC<Props> = ({
  open,
  onClose,
  auth,
  weightKg,
  onWeightChange,
  onImportActivities,
  onDisconnected,
}) => {
  const temp = getStoredTempCredentials();
  const [clientId, setClientId] = useState(auth?.clientId || temp.clientId || DEFAULT_STRAVA_CLIENT_ID);
  const [clientSecret, setClientSecret] = useState(auth?.clientSecret || temp.clientSecret || '');
  const [error, setError] = useState<string | null>(null);
  const [importMsg, setImportMsg] = useState<string | null>(null);

  if (!open) return null;

  const handleConnect = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!clientId.trim() || !clientSecret.trim()) {
      setError('Bitte Client ID und Client Secret aus deinen Strava API-Einstellungen eingeben.');
      return;
    }
    try {
      startStravaOAuth(clientId, clientSecret);
    } catch (err: any) {
      setError(err?.message || 'Verbindung konnte nicht gestartet werden.');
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

  const handleDisconnect = () => {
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
              <h3 className="text-base font-bold text-white">Strava-Verbindung &amp; Einstellungen</h3>
              <p className="text-xs text-slate-400">Direkter Abruf deiner Rennrad- &amp; Zwift-Daten</p>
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
                Verbunden als <strong>{auth.athleteName || 'Strava-Athlet'}</strong>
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

        <form onSubmit={handleConnect} className="space-y-3">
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
            Hinweis: Die Anmeldung nutzt automatisch die bereits registrierte Strava-Callback-Domain{' '}
            <code className="text-slate-200">analytics.vjbackhaus.de</code> als sicheres Relay zurück zu{' '}
            <code className="text-slate-200">zwift.vjbackhaus.de</code>. Das Secret wird ausschließlich
            lokal im Browser gespeichert.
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
