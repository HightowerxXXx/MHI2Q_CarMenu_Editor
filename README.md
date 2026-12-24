# MMI CarMenu Editor (MIB2 High)

Fahrzeugmenüs ansehen, umfärben, speichern. Zeigt die Fahrzeugmenüs und Audi Drive Select aus einer `CARMENU_….kzb` so an, wie das MMI sie zeichnet, und speichert Änderungen als neue kzb. Läuft komplett im Browser, ohne Installation und ohne Upload.

**Direkt starten: https://hightowerxxxx.github.io/MHI2Q_CarMenu_Editor/**

- Jedes Teil am Auto einzeln färben, 159 bis 269 Teile je Modell
- Alle Fahrzeugmenüs, Drive Select und der Hauptmenü-Ring folgen den Farben
- Vorschau wie im MMI, mit Vorher/Nachher
- Präsentationsbild vom eigenen Auto zum Teilen

> **Beta.** Am PC mit allen Modellen unten geprüft. **Auf einer echten Q5-Unit (P5092) laufen einzeln gefärbte Teile in Drive Select und das umgefärbte Auto im Hauptmenü-Ring.** Die angepassten Bilder der übrigen Menüs und die anderen Modelle sind auf einer Unit noch nicht bestätigt. Spiel eine Datei nur ein, wenn du per SSH auf die Unit kommst und das Original zurückspielen kannst. Rückmeldungen bitte als [Issue](../../issues/new/choose).
>
> **English:** Browser tool that previews and edits the MIB2 High car menu (`CARMENU_….kzb`) offline. Beta: individually colored parts in Drive Select and the recolored car in the main menu ring run on a real Q5 unit (P5092). Adjusted images in the other menus and the other models are not confirmed on a unit yet. The interface is German for now. Feedback in English is welcome.

**Kostenlos, nicht zum Verkauf.** Das Original gibt es nur hier: https://github.com/HightowerxXXx/MHI2Q_CarMenu_Editor – hast du dafür bezahlt, wurdest du abgezockt. Bitte melde das als [Issue](../../issues/new/choose). *This tool is free. If you paid for it, you got scammed.*

**Auf eigenes Risiko.** Kein Produkt von Audi. In diesem Repo liegen keine Audi-Dateien: Jeder lädt die kzb aus seinem eigenen Auto.

## Benutzen
1. `index.html` herunterladen und in Chrome, Edge oder Firefox öffnen.
2. Die **originale** `CARMENU_….kzb` hineinziehen (beide Varianten zusammen, z. B. `CARMENU_AU426.kzb` und `CARMENU_AU426_9.kzb`). Sie liegen auf der Unit in `/eso/hmi/lsd/kzbs/HMISystemEvoHigh/`. Das Programm merkt sie sich in diesem Browser und speichert immer aus Original plus Änderungen. Eine schon bearbeitete kzb mit gleichem Namen danach dazuziehen: Ihre Änderungen werden übernommen.
3. Menü anklicken. Unter **Menübild** das Bild ersetzen oder leeren, unter **Autoteile** Farbe, Glanz und Spiegelung ändern. Jedes Teil ist einzeln wählbar: Türen, Haube, Kotflügel, Spiegelkappen, Scheinwerfer, Grillstreben, Felgen, Schriftzüge … Ein Klick auf das Auto findet das passende Teil, mit Strg nimmst du weitere dazu, „Ganzer Lack“ wählt alle Blechteile.
4. Unter **Hauptmenü: Ring** siehst du das Auto für den Hauptmenü-Ring in deinen Farben, direkt aus dem 3D-Modell der CARMENU gezeichnet. Beim Speichern kommt es als `Ring_….png` mit. Für die fertige Datei zieh einmal `MAINWIZARD_….kzb` mit derselben Modellnummer hinein (gleicher Ordner auf der Unit). Das Programm merkt sie sich und speichert dann CARMENU und Ring zusammen. Zur Wahl stehen Audis Foto in deinen Farben, das 3D-Modell oder ein eigenes Bild.
5. **Präsentationsbild** (ganz oben in der Menüliste) zeigt dein Auto groß im Studio. Mit der Maus drehen, Hintergrund, Titel und Format wählen, auf Wunsch vier Menübilder darunter, dann als PNG speichern.
6. Mit **Geteilt** Original und Änderung nebeneinander sehen, mit **Übersicht** alle Menüs auf einmal prüfen.
7. Unter **Speichern** die neue kzb erzeugen. Die angezeigte Prüfsumme muss auf der Unit bei `cksum` genauso herauskommen.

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
- Vergleich mit einer echten Q5-Unit (Bild 1540×720, Drive Select): Farben, Licht und Teile stimmen überein. Das Auto ist dort rund 10 % kleiner als in der Vorschau, und die Scheinwerfer leuchten heller.
- Die Kantenglättung der HMI (FXAA) fehlt, Farben können auf dem Display etwas anders wirken.
- Getestet am PC mit den Originalen der Firmware P5092 (Laden, Zeichnen, Speichern mit Gegenprobe):

| Datei | Modell |
|---|---|
| `CARMENU_AU276` | Q2 |
| `CARMENU_AU426`, `CARMENU_AU426_9` | Q5 (FY) |
| `CARMENU_AU491` / `AU492` / `AU496` | A4 (B9) Limousine / Avant / allroad |
| `CARMENU_AU493` / `AU494` / `AU495` | A5 (F5) Sportback / Coupé / Cabrio |
| `CARMENU_AU736`, `CARMENU_AU736_9` | Q7 (4M) |

- Das Auto ist je nach Modell in 159 bis 269 Einzelteile zerlegt. Die Blechteile sind an den Fugen getrennt, die in Audis Textur eingezeichnet sind.
- In vielen Menübildern steckt ein Stück vom silbernen Serienauto (Dach, Türkante, A-Säule). Diese Stellen folgen automatisch deinen Farben, Symbole und fremde Autos bleiben, wie sie sind. Abschalten: Häkchen unter „Menübild“.
- Einige Modelle haben graue Korrekturbilder für das silberne Serienauto. Bei anderer Wagenfarbe unter „Autoteile“ mit einem Klick leeren.
- Die Spiegelung im Boden ist in der kzb ein eigenes Modell. Sie folgt automatisch den Farben der Autoteile.
- Verklickt? ✕ neben dem Dateinamen nimmt eine Datei wieder heraus, Strg+Z macht Änderungen rückgängig.
- Alle Modelle können gleichzeitig geladen sein. Änderungen gelten immer nur für das gewählte Modell.

## Aufbau der kzb
Steht als Kommentar am Anfang von `src/kzb.js`. Die häufigste Falle: Im Verzeichnis steht der Datensatz (Offset, Größe, Typ) **vor** dem Namen. Wer ihn danach liest, gibt jedem Bild den Namen seines Vorgängers.

## Einzelteile
Audi fasst viele Teile unter einem Material zusammen (beim A4 zum Beispiel Karosserie und Scheinwerfergehäuse). `src/parts.js` zerlegt das Modell in zusammenhängende Stücke, `src/panels.js` enthält je Modell die Fugen und Namen der Blechteile. Beim Speichern bekommt nur das, was wirklich anders aussieht, ein eigenes Material (`Name~1`, `~2` …): `restructure` in `src/kzb.js` fügt es ins Verzeichnis ein, nummeriert alle Verweise um und liest die neue Datei zur Gegenprobe wieder ein. Die Datei wächst dabei um höchstens rund 140 KB, mit angepassten Menübildern um rund 100 bis 250 KB.

## Menübilder und Ring
- `src/menus.js`: Das 3D-Modell liegt in jedem Menü deckungsgleich über dem Menübild. Graue Bildpunkte auf einem umgefärbten Teil ändern sich im selben Verhältnis wie das 3D-Auto an dieser Stelle. Aus Graubildern werden dabei Farbbilder. Größere Bilder rücken in der Datei auf, es bleibt kein toter Platz.
- `src/ring.js`: Im Ring ist das Auto ein fertiges Foto. `src/ringcams.js` enthält je Modell die passende Kameraposition, damit jedes Teil im Foto bekannt ist. `ringRender` zeichnet das Auto aus demselben Blickwinkel ganz ohne Foto. Das neue Bild kommt an den alten Platz, die Dateigröße bleibt gleich.

## Präsentationsbild
`showShot` in `src/scene.js` zeichnet das 3D-Auto mit eigener Kamera im Licht von Drive Select, `src/show.js` setzt Hintergrund, Schatten, Spiegelung und Text darum herum.

## Entwickeln
- `python3 build.py` baut `index.html` aus `src/` und `vendor/`.
- `node test/t.mjs datei.kzb …` prüft Lesen, PNG und Schreiben. `node test/parts.mjs datei.kzb …` prüft die Einzelteile samt Speichern und Zurücklesen, `node test/ring.mjs` und `python3 test/ring3d.py` die Ring-Autos, `python3 test/menus.py ordner ausgabe` die Menübilder, `python3 test/show.py ordner ausgabe` das Präsentationsbild. `test/render.py` und `test/ui.py` brauchen Playwright und Chrome.

## Dank
- wrngwrld, [a4-carmenu-mod](https://github.com/wrngwrld/a4-carmenu-mod) (MIT): Hinweise zu Mesh-Aufbau, Layer-Daten, Animationsclips und Würfeltextur.
- [fflate](https://github.com/101arrowz/fflate) (MIT) von Arjun Barrett, Lizenz in `vendor/fflate.LICENSE`.

## Lizenz
[PolyForm Noncommercial 1.0.0](https://polyformproject.org/licenses/noncommercial/1.0.0), siehe `LICENSE`: Du darfst das Programm für nicht kommerzielle Zwecke kostenlos nutzen, ändern und weitergeben. **Verkaufen und jede andere kommerzielle Nutzung sind nicht erlaubt**, auch nicht als Teil eines bezahlten Umbaus. Beim Weitergeben müssen Lizenz und Urheberhinweis dabei bleiben.

Die erste Version vom Dezember 2026 (ohne Einzelteile, Ring und Präsentationsbild) stand unter MIT. Die Lizenz gilt für dieses Programm, nicht für Dateien von Audi. `vendor/fflate` steht weiter unter MIT.
