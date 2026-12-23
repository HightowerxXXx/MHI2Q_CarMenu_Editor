# MMI CarMenu Editor (MIB2 High)

Fahrzeugmenüs ansehen, umfärben, speichern. Zeigt die Fahrzeugmenüs und Audi Drive Select aus einer `CARMENU_….kzb` so an, wie das MMI sie zeichnet, und speichert Änderungen als neue kzb. Läuft komplett im Browser, ohne Installation und ohne Upload.

> **Beta.** Am PC mit allen Modellen unten geprüft. **Auf einer echten Q5-Unit (P5092) läuft eine Datei mit geänderter Wagenfarbe.** Geänderte Menübilder und die anderen Modelle sind noch nicht auf einer Unit getestet. Spiel eine Datei nur ein, wenn du per SSH auf die Unit kommst und das Original zurückspielen kannst. Rückmeldungen bitte als [Issue](../../issues/new/choose).
>
> **English:** Browser tool that previews and edits the MIB2 High car menu (`CARMENU_….kzb`) offline. Beta: a file with a changed paint color runs on a real Q5 unit (P5092). Changed menu images and the other models have only been tested on PC. The interface is German for now. Feedback in English is welcome.

**Auf eigenes Risiko.** Kein Produkt von Audi. In diesem Repo liegen keine Audi-Dateien: Jeder lädt die kzb aus seinem eigenen Auto.

## Benutzen
1. `index.html` herunterladen und in Chrome, Edge oder Firefox öffnen.
2. Die **originale** `CARMENU_….kzb` hineinziehen (beide Varianten zusammen, z. B. `CARMENU_AU426.kzb` und `CARMENU_AU426_9.kzb`). Sie liegen auf der Unit in `/eso/hmi/lsd/kzbs/HMISystemEvoHigh/`. Das Programm merkt sie sich in diesem Browser und speichert immer aus Original plus Änderungen. Eine schon bearbeitete kzb mit gleichem Namen danach dazuziehen: Ihre Änderungen werden übernommen.
3. Menü anklicken. Unter **Menübild** das Bild ersetzen oder leeren, unter **Autoteile** Farbe, Glanz und Spiegelung ändern. Ein Klick auf das Auto findet das passende Teil.
4. Mit **Geteilt** Original und Änderung nebeneinander sehen, mit **Übersicht** alle Menüs auf einmal prüfen.
5. Unter **Speichern** die neue kzb erzeugen. Die angezeigte Prüfsumme muss auf der Unit bei `cksum` genauso herauskommen.

Vor dem Einspielen immer das Original auf der Unit sichern. Nach dem Kopieren `sync`, dann stromlos neu starten.

## Einspielen und zurück
Auf der Unit per SSH, Beispiel Q5. `_9` genauso behandeln.
```
mount -uw /mnt/app
cd /eso/hmi/lsd/kzbs/HMISystemEvoHigh
ls -l CARMENU_AU426*
[ -f CARMENU_AU426.kzb.bak ] || cp CARMENU_AU426.kzb CARMENU_AU426.kzb.bak
sync
```
Neue Datei als `CARMENU_AU426.kzb.neu` in diesen Ordner kopieren und `cksum` mit der Anzeige im Programm vergleichen. Nur bei gleicher Zahl weiter:
```
cksum CARMENU_AU426.kzb.neu
cp CARMENU_AU426.kzb.neu CARMENU_AU426.kzb
sync
```
Dann stromlos neu starten. Zurück zum Original: `cp CARMENU_AU426.kzb.bak CARMENU_AU426.kzb`, `sync`, neu starten.

## Rückmeldung geben
Am meisten hilft: Modell, Firmware, was du geändert hast, ob die Unit sauber startet, und ein Foto oder Screenshot neben dem Bild aus der Vorschau. **Bitte keine kzb-Dateien hochladen**, sie gehören Audi.

## Was die Vorschau kann und was nicht
- Modell, Texturen, Materialien, Licht, Kamera und die Plätze der Bilder kommen aus der geladenen Datei. Die Shader sind den Quelltexten in der kzb nachgebaut.
- Der Boden bei Drive Select gehört zu einer anderen Datei: beim Q5 angenähert, bei den anderen Modellen schwarz. Menütexte sind nachgestellt.
- Die Kantenglättung der HMI (FXAA) fehlt, Farben können auf dem Display etwas anders wirken.
- Getestet am PC mit den Originalen der Firmware P5092 (Laden, Zeichnen, Speichern mit Gegenprobe):

| Datei | Modell |
|---|---|
| `CARMENU_AU276` | Q2 |
| `CARMENU_AU426`, `CARMENU_AU426_9` | Q5 (FY) |
| `CARMENU_AU491` / `AU492` / `AU496` | A4 (B9) Limousine / Avant / allroad |
| `CARMENU_AU493` / `AU494` / `AU495` | A5 (F5) Sportback / Coupé / Cabrio |
| `CARMENU_AU736`, `CARMENU_AU736_9` | Q7 (4M) |

- Bei A4 und A5 gehört ein Teil der Scheinwerfer zum Material der Karosserie und färbt sich mit.
- Der Q2 hat zusätzliche graue Retusche-Bilder. Bei anderer Wagenfarbe im jeweiligen Menü leeren.
- Verklickt? ✕ neben dem Dateinamen nimmt eine Datei wieder heraus, Strg+Z macht Änderungen rückgängig.
- Alle Modelle können gleichzeitig geladen sein. Änderungen gelten immer nur für das gewählte Modell.

## Aufbau der kzb
Steht als Kommentar am Anfang von `src/kzb.js`. Die häufigste Falle: Im Verzeichnis steht der Datensatz (Offset, Größe, Typ) **vor** dem Namen. Wer ihn danach liest, gibt jedem Bild den Namen seines Vorgängers.

## Entwickeln
- `python3 build.py` baut `index.html` aus `src/` und `vendor/`.
- `node test/t.mjs datei.kzb …` prüft Lesen, PNG und Schreiben. `test/render.py` und `test/ui.py` brauchen Playwright und Chrome.

## Dank
- wrngwrld, [a4-carmenu-mod](https://github.com/wrngwrld/a4-carmenu-mod) (MIT): Hinweise zu Mesh-Aufbau, Layer-Daten, Animationsclips und Würfeltextur.
- [fflate](https://github.com/101arrowz/fflate) (MIT) von Arjun Barrett, Lizenz in `vendor/fflate.LICENSE`.

## Lizenz
MIT, siehe `LICENSE`. Gilt für dieses Programm, nicht für Dateien von Audi.
