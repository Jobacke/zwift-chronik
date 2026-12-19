# Rennrad-Chronik (`zwift.vjbackhaus.de`)

Kurvenchronik-inspirierte Parameter- und Statistik-Auswertung für alle erfassten Strava-Rennrad- und Zwift-Einheiten.

## Funktionsumfang (`v1.0.0`)
- **Kurbelumdrehungen & Kadenz-Chronik `[B]`/`[M]`:** Umdrehungen pro Einheit, pro Tag, pro Woche, pro Monat, pro Jahr und pro Kilometer sowie zeitgewichtete Ø Trittfrequenz (`rpm`) und mittleres Kurbel-Drehmoment (`Nm`).
- **Leistung, Arbeit & Effizienz:** Ø Leistung (`W`), gewichtete Leistung (`NP`), `W/kg`, mechanische Gesamtarbeit (`kJ` / `MJ`), Variabilitäts-Index (`NP / Ø W`) und Effizienz-Index (`W/bpm`).
- **Herzfrequenz-Chronik:** Zeitgewichtete Ø Herzfrequenz (`bpm`), Maximalpuls, kumulierte Herzschläge im Sattel (gesamt & pro km) sowie Strava Relative Effort.
- **Strecke, Tempo & Höhenmeter:** Distanz (`km`), Fahrzeit, Ø Tempo (`km/h`), Top-Speed, Höhenmeter (`Hm`), Steigungsdichte (`Hm/100 km`) und Steiggeschwindigkeit (`VAM`).
- **Flexible Filter:** Zeitraum (`7T`, `14T`, `30T`, `90T`, `180T`, `365T`, Dieses Jahr, Letztes Jahr, Alle, Von–Bis), Indoor/Outdoor, Titelsuche, Wochentag, Sensorik-Filter und Schwellenwerte (Min/Max km, Dauer, Watt, Puls, Kadenz, Hm).
- **Ansichten:** Übersicht & Perioden-Chart, Parameter-Korrelation (Streudiagramm) & Wochentags-Verteilung, Bestwerte-Chronik & Indoor-vs.-Outdoor-Vergleich sowie sortierbare Fahrten-Tabelle mit Detail-Modal und Excel-CSV-Export.

## Deployment (GitHub Pages + CNAME `zwift.vjbackhaus.de`)
1. Auf GitHub ein neues Repository anlegen (z. B. `Jobacke/zwift-chronik`).
2. Lokales Repo verbinden und pushen:
   ```bash
   git remote add origin https://github.com/Jobacke/zwift-chronik.git
   git push -u origin main
   ```
3. In den GitHub-Repository-Einstellungen unter **Settings → Pages** als Source den Branch `gh-pages` (`/ (root)`) aktivieren (die GitHub Action `.github/workflows/deploy.yml` erstellt `gh-pages` inkl. `CNAME = zwift.vjbackhaus.de` automatisch beim Push auf `main`).
4. Beim DNS-Anbieter von `vjbackhaus.de` einen **CNAME-Eintrag** anlegen:
   - Host/Name: `zwift`
   - Ziel: `jobacke.github.io`
5. In den Strava API-Einstellungen (`https://www.strava.com/settings/api`) sicherstellen, dass als **Authorization Callback Domain** `vjbackhaus.de` eingetragen ist (gilt für alle Subdomains inkl. `zwift.vjbackhaus.de`).
