# Gahlendorf – App

Progressive Web App für Renovierung, Kosten, Finanzen und Wissen rund um Gahlendorf.
**Seit 24.11.2026 ersetzt sie die Arbeitsmappe `Fehmarn.ods`** (letzte ODS-Version 8.12, Entscheidung Lars).

- **App (dieses Repo, öffentlich):** nur Code, keine Daten. Läuft über GitHub Pages.
- **Daten (Repo `Gahlendorf-Daten`, privat):** seit 1.1.0 **eine Datei je Blatt**: `meta.json` (Reihenfolge der Blätter, Formate, Auswahllisten, Bilder-Zuordnung, Fotos zu Aufgaben) und `sheets/<blatt>.json` (Eingaben, Formeln, letzte Werte); dazu `bilder/` (Bilder aus der ODS) und `bilder/aufgaben/` (Fotos aus der App). Bis 1.0.x lag alles in einer `workbook.json`.
- **Sync:** Cloudflare Worker `gahlendorf-sync` (Ordner `worker/`) – liest und schreibt das private Repo, **Lesen und Schreiben nur mit Schlüssel**.

> Datenschutz: In dieses Repo gehören **nie** echte Daten (auch keine Test-Kopie). `tests.js` arbeitet mit einer synthetischen Mini-Arbeitsmappe; der Abgleich mit echten Daten läuft nur lokal über `GAHLENDORF_DATA=…`.

## Architektur

| Datei | Aufgabe |
|---|---|
| `index.html` | Oberfläche in fünf Bereichen (Heute, Bauen, Geld, Haus, Wissen) mit Unterleiste, Suche über alles, Kartenansichten, Sicherung per Knopfdruck, Speicher (IndexedDB), Sync, Export |
| `engine-worker.js` | Rechenkern im Hintergrund (Web Worker) |
| `engine.js` | HyperFormula + Zusatzfunktionen, damit die ODS-Formeln **unverändert** wie in LibreOffice rechnen |
| `core.js` | Arbeitsmappe im Rechenkern: Operationen, Protokoll, Schnappschuss – gemeinsam für App, Tests und Chat-Werkzeug |
| `ui-logic.js` | Reine Oberflächen-Logik ohne DOM (Bereiche/Navigation `AREAS`, Heute dran, Aufräumen, Filter, Monatliche Kosten, Links, Klartext-Status, Datumsrechnung) – von `tests.js` geprüft |
| `wbcodec.js` | Kompaktes Speicherformat (Formeln relativ kodiert, Vorlagen + Läufe je Spalte); `encodeSplit`/`fromTexts` = eine Datei je Blatt |
| `sw.js`, `manifest.webmanifest`, `icons/` | Installierbar, App-Hülle offline |
| `tools/wbcli.js` | Kommandozeile für die Claude-Chats (gleiche Ops wie die App; `log` zeigt die Fehlerlogs der Geräte) |
| `tools/build_data.sh` (+ `ods_extras.py`, `ods_images.py`, `ods2json.js`) | Einmaliger Import aus einer `.ods` (Migration / Notfall) |
| `worker/` | Cloudflare Worker + `wrangler.toml` |
| `tests.js` | Commit-Gate: `node tests.js` muss grün sein (Exitcode 0) |

### Rechnen
- Formeln bleiben im Excel-Stil (englische Funktionsnamen, Komma als Trenner) – so wie LibreOffice sie beim Export schreibt.
- `engine.js` ergänzt bzw. ersetzt Funktionen mit LibreOffice-Verhalten: N, TEXTJOIN, LOOKUP, RANK, FIXED, VALUE, TEXT, INDEX (einzeilig = Spaltenindex, leere Zelle = „leer“), MATCH (Platzhalter `*`/`?`), COUNTIF(S)/SUMIF(S)/AVERAGEIF(S)/MINIFS/MAXIFS (Kriterium `""` = leere Zellen, `"<>"` = nicht leer), ROW(Bereich) als Matrix, ROUNDUP/ROUNDDOWN ohne Gleitkommafehler, IRR, TODAY (für Tests einstellbar).
- Abgleich bei der Migration: **41.891 von 41.892 Formeln identisch** mit LibreOffice (einzige Abweichung: leere Zelle wird als leer statt 0 angezeigt).
- Start: Die App zeigt sofort die zuletzt gespeicherten Werte; der Rechenkern baut sich im Hintergrund auf (Desktop ca. 15–25 s, Handy länger). Änderungen erscheinen sofort, Folgewerte (Summen, Fälligkeiten, Ampeln) nach dem Rechengang.

### Operationen (`core.js` → `Book.apply(op)`)
Jede Änderung ist eine Operation. Sie wird lokal ausgeführt, im Journal gespeichert und bei einem Sync-Konflikt auf die frische Fassung erneut angewandt. Zeilen werden über ihren **Schlüssel** gefunden (Renovierungsplan/Kostenplan: Nr. in Spalte A, Wissensspeicher: ID, Kontakte: Name), nicht über die Position.

| Operation | Felder | Wirkung |
|---|---|---|
| `set` | `sheet, key\|r, match, c, input` | eine Zelle; Protokolleintrag (außer `log:false`) |
| `sets` | `sheet, key\|r, match, cells:{Spalte:Wert}` | mehrere Zellen einer Zeile in einem Rechengang, ein Protokolleintrag |
| `task` | `fields:{B:…, D:…, F:…, Z:Datum …}` | neue Aufgabe im Renovierungsplan: letzte Aufgabenzeile mit Formeln kopieren, H N P AD Z Y W leeren, C=offen, T=beide, O=Lars, nächste freie Nr. |
| `ws` | `fields:{inhalt, nr, thema, typ, quelle, status, aufgabe}` | neuer Wissensspeicher-Eintrag mit nächster W-Nummer und heutigem Datum |
| `row` | `sheet, col, fields:{Spalte:Wert}, copyFormulas` | neue Zeile am Blattende (z. B. Kontakte) |
| `foto` | `nr, path, date` | Foto zu einer Aufgabe (Datei `bilder/aufgaben/<nr>-<zeit>.jpg`, Liste in `meta.json` → `fotos`) |
| `bulk` | `sheet, rows:[{key\|r, match, cells}], what` | Sammelaktion: viele Zeilen in einem Rechengang, ein Protokolleintrag (z. B. überfällige Aufgaben verschieben) |
| `version` | `to, date, by` | Versionspflege wie bisher: Übersicht B3/C3, Legende A1, Arbeitsweise B12, Stand der Dinge A1 |

Jede Operation schreibt ins Blatt **Aenderungsprotokoll** (`[Lars] …`, `[Mio] …`, `[Renovierungsplan-Chat] …`).

**Regel aus der Arbeitsweise (18.11.2026) bleibt:** Status und „erledigt am“ von Maßnahmen, die im Kostenplan stehen, werden nur im Kostenplan geändert. Die App macht das automatisch: Ändert man den Status einer solchen Aufgabe, schreibt sie in den Kostenplan (Spalten C/D).

### Sync (Worker v2, „Git-Tree-Commit“)
1. `GET ?manifest=1` → aktueller Commit + Kennung (Blob-SHA) jeder Datei. Die App lädt nur Dateien, deren Kennung sich geändert hat (`?fresh=1&path=…&ref=<commit>`).
2. Speichern: lokal 3,5 s nach der letzten Änderung (IndexedDB); ans Repo höchstens alle 2 Minuten bzw. sofort beim Verlassen der App / „Jetzt abgleichen“.
3. `POST ?commit=1` mit `{base, message, files:[{path,text}|{path,base64}]}` – nur die geänderten Blätter (+ neue Fotos). Der Worker baut daraus **einen** Commit (Blobs → Tree → Commit → Ref ohne force).
4. `409` = inzwischen hat jemand anderes committet (anderes Gerät, Claude-Chat) → frische Fassung holen, eigene Ops aus dem Journal erneut anwenden, wieder senden.
5. Übernahme aus 1.0.x: Die App wandelt eine lokale bzw. entfernte `workbook.json` automatisch ins neue Format um.

## Einrichtung (einmalig)
1. **GitHub-Token** (github.com → Settings → Developer settings → Fine-grained tokens): nur Repo `Gahlendorf-Daten`, Berechtigung *Contents: Read and write*.
2. **Cloudflare Worker** (bei Updates nur den Code ersetzen und *Deploy*) (dash.cloudflare.com → Workers & Pages → Create → Worker `gahlendorf-sync`): Inhalt von `worker/worker.js` einfügen, Deploy. Unter *Settings → Variables and Secrets* drei **Secrets** anlegen: `GITHUB_TOKEN` (Token aus 1), `READ_KEY` und `WRITE_KEY` (je eine lange Zufallszeichenkette, z. B. 40 Zeichen aus einem Passwortmanager).
3. **GitHub Pages** für dieses Repo: Settings → Pages → *Deploy from a branch* → `main` / `(root)`.
4. **App öffnen** (`https://golftraining-lars.github.io/Gahlendorf/`), *Wissen → Einstellungen & Sicherung*: Worker-Adresse, Lese- und Schreib-Schlüssel, Name → *Speichern & verbinden*. Danach „Zum Startbildschirm hinzufügen“.
5. Auf Mios Gerät genauso, mit Name „Mio“ (Schreib-Schlüssel leer lassen = nur lesen).

## Arbeiten mit Claude-Chats
Chats klonen beide Repos, ändern `workbook.json` **nur über `tools/wbcli.js`** (gleiche Ops wie die App, rechnet alle Formeln neu) und committen ins Daten-Repo. Details: `CLAUDE.md` im Daten-Repo.

```bash
node tools/wbcli.js read   ../gahlendorf-daten/workbook.json Renovierungsplan 500 515
node tools/wbcli.js apply  ../gahlendorf-daten/workbook.json ops.json     # Ops wie oben
node tools/wbcli.js script ../gahlendorf-daten/workbook.json skript.js    # freie Änderungen über die Book-API
node tools/wbcli.js xlsx   ../gahlendorf-daten/workbook.json Fehmarn.xlsx # Export für LibreOffice
node tools/wbcli.js serial 24.11.2026                                     # Datum → Zahl (Datumszellen)
node tools/wbcli.js log    ../gahlendorf-daten [alle|N]                   # Fehlerlogs + Systemprüfung der App-Geräte (sheets/app-log-*.json)
python3 tools/tagesliste.py ../gahlendorf-daten/workbook.json tagesliste.html 2026-11-24  # Tagesliste-Seite
```
**Fehlerlog der App:** Jedes Gerät legt sein Log samt Systemprüfung als `sheets/app-log-<geräte-id>.json` im Daten-Repo ab (mit jedem Senden, 30 s nach Fehler/Warnung, beim Verlassen der App, per Knopf „Log an Claude senden“). Die Datei steht **nicht** in `meta.json` – App und `wbcli` übergehen sie beim Laden. Lesen: `node tools/wbcli.js log ../gahlendorf-daten`.

Startprompts für die Chats: `docs/Startprompt_Tagesliste_Chat.txt`, `docs/Startprompt_Gahlendorf_Chat.txt`.

## Standardregeln (wie bei der Golf-PWA)
- Bei **jeder** Code-Änderung `tests.js` anpassen; `node tests.js` muss grün sein, bevor committet wird.
- Diese Doku aktuell halten: neue Operationen in die Tabelle oben (der Test prüft das), Changelog unten, Versionsnummer in `core.js` (`VERSION`), `index.html` (`APP_VERSION`) und `sw.js` (Cache-Name) gleich halten (der Test prüft das).

## Changelog
## 1.10.0
- 04.12.2026: **Renovierung zusammengeführt** (Konzept Variante B, Entscheidung Lars). Geld → **Renovierung** hat vier Reiter: **Plan** (Kostenplan als Zeitplan nach Quartal, Suche, „ja/später/nein“ direkt antippen, Kostenherkunft je Maßnahme Rechnung/Auftrag/Angebot/Schätzung aus dem Blatt Kosten, Erledigtes/Entfallenes/Abgewähltes eingeklappt, schlanker Dialog mit Belegliste und „Weitere Angaben“), **Belege** (Angebote, Aufträge, Rechnungen, Schätzungen aus dem Blatt Kosten + Kostenübersicht), **Förderung** (Förderung, Nachweis Bank), **Geblockt** (geblockte Kosten, Geldquellen änderbar, Quartale + eingeplante Zuschüsse). Kopf: **Budget-Waage** verfügbar − geblockt = frei − eingeplant = Puffer mit Ampel. Kosten, Förderung, Kostenübersicht und Nachweis Bank stehen nicht mehr einzeln in der Geld-Leiste (Seiten bleiben über Links erreichbar, nicht im Archiv). Neue reine Funktionen `U.costSource`, `U.quarterOrder`, `U.kpModel`, `U.blockModel`, `U.KT`; `VIEWS.seite` → `seiteHTML(n)`. **Geblockte Kosten:** Zeilen in „Einmalzahlungen & Kredite“ mit Spalte G „Kostenblock (geblockt)“ = Name des Blocks; im Kostenplan Rücklage (Eingabe) und Summe der Einzelposten, geblockt wird der größere Wert (Kostenplan-Formeln, Daten-Repo).

## 1.9.3
- 03.12.2026: **Kreditraten-Hochlauf im Geld-Überblick** (Wunsch Lars). Neue Funktion `kreditPhasen(compact)` (aus „Einmalzahlungen & Kredite“, Tabelle „Zeitraum“): Zeitstrahl mit Monatsspanne je Phase, Rate pro Monat und Veränderung zur Vorphase, aktuelle Phase markiert; erscheint als „Kreditraten Gahlendorf – Hochlauf“ im Geld-Überblick und (ausführlich mit FuchsBau/KfW) unter Kredite & Zahlungen. Phasen mit „entfällt“ werden übersprungen statt die Liste abzubrechen.

## 1.9.2
- 03.12.2026: **Jahreszahlungen nie mehr aus dem Blick** (Konzept A+B+C, Freigabe Lars). Neue Geld-Seite **Jahreszahlungen** (`VIEWS.jahr`, Schlüssel `jahr`): 12 Monatskarten ab dem aktuellen Monat mit allen Jahres-, Halbjahres- und Quartalszahlungen, Monatssumme und Balken (`U.duePlan`), Kennzahlen Jahressumme / Ø pro Monat / teuerster Monat, Kasten **Fälligkeit offen – Datum nachtragen** (`U.dueOpen`). Monatlich: bei „Tatsächlich fällig“ Kasten **Nicht in diesem Monat fällig** mit der nächsten Fälligkeit (`U.dueElsewhere`) – jeder Posten mit Datum steht so in jedem Monat irgendwo; jeder Jahresposten zeigt „nächste TT.MM.JJJJ“ (`U.nextDue`). Heute: **Als Nächstes fällig** (die nächsten 6, Countdown, Summe der nächsten 60 Tage; `U.dueNext`) statt des 14-Tage-Fensters.

## 1.9.1
- 03.12.2026: **Fälligkeiten für Jahreszahlungen** (Freigabe Lars). Turnus neu „vierteljährlich“ und „halbjährlich“ (Betrag = je Fälligkeit, „pro Monat“ ÷ 3 / ÷ 6); Budget Spalte AB „fällig am“ (`U.BU_DUE_COL`, „TT.MM.“, mehrere mit „/“; `U.parseDue`). Monatlich: Umschalter **Geglättet / Tatsächlich fällig** (`o.due` in `U.budgetMonth`/`monthVal` – voller Betrag im Fälligkeitsmonat, ohne Datum geglättet), Kennzahl **Rücklage für Jahreszahlungen / Monat** (`out.periodic`), Liste **Diesen Monat fällig** (`U.dueInMonth`), Fälligkeit an jedem Posten. Heute: Kasten **Jahreszahlungen in 14 Tagen – Konto gedeckt?** (`U.dueSoon`). Posten-Dialog und „+ Posten“ mit Feld „fällig am“. In der Arbeitsmappe (Daten 9.20) rechnen Finanzplan/Liquidität die Jahreszahlungen im echten Monat.
## 1.9.0
- 02.12.2026: **Geld ohne Tabellen (Konzept C, Freigabe Lars).** Kein Punkt im Bereich Geld öffnet mehr eine Tabelle; „Als Tabelle“ ist dort entfernt, und jeder Weg zu einem Geld-Blatt (Suche, Archiv, Links) wird über `U.geldRoute` auf eine Seite umgelenkt (`U.GELD_ROUTE`: Budget → Monatlich, Kostenplan → Renovierung, Konto-Blätter → Konten, Liquidität → Planung, Einmalzahlungen & Kredite → Kredite & Zahlungen; `U.GELD_PAGES` → automatische Seite `seite:<Blatt>`). **Automatische Seite** (`U.sheetSections`): zerlegt ein Blatt in Überschriften, Hinweise, Kennzahlen (Bezeichnung + Wert; gelbe Eingabezellen sind antippbar und änderbar), Listen mit Kopfzeile (Karten, Gruppen, Antippen = alle Angaben als Formular) und Monatsverläufe (Diagramm + Monatsauswahl). Einstellungen je Blatt in `SEITE` (Belege: Filter Rechnung/Angebot/Schätzung, Suche, Summen je Kategorie, neueste zuerst; Förderung nach Status). **Eigene Seiten:** *Konten* (Lars DKB / Mio privat / Neue Bergstraße umschaltbar, Monatsauswahl, Betrag je Kategorie mit Plan, Ø, Ampel und Balken „Anteil am Plan“; `U.kontoModel`), *Planung* (Variante per Knopf, Kennzahlen, Kontostand-Verlauf, Monat mit seinen Einmalzahlungen, „Pro Monat frei“ und einklappbare Einstellungen aus dem Finanzplan), *Kredite & Zahlungen* (Kreditdaten, Kreditphasen als Zeitstrahl mit „jetzt“, Zusatzkredite, einmalige Zahlungen nach Monat mit Summe, „+ Zahlung“ füllt die nächste freie Zeile). Unterleiste Geld: Überblick, Monatlich, Renovierung, Belege, Konten, Planung + Weitere.
## 1.8.6
- 01.12.2026: Budget-Grenze für „+ Posten“ von Zeile 130 auf **180** (`U.BUDGET_MAX_ROW`). Die Summenformeln in Finanzen-Überblick, Finanzplan und Konto Neue Bergstraße wurden in der Arbeitsmappe (Daten 9.06) auf Budget-Zeile 180 erweitert.
## 1.8.5
- 01.12.2026: Sofortkorrektur zu 1.8.4: Die neue Versions-Selbstprüfung griff auf `U` zu, bevor es definiert war (const, „temporal dead zone“) → App startete nicht. Jetzt Prüfung über `UILogic.VERSION`; Test verhindert die Verwendung von `U` vor seiner Definition.
## 1.8.4
- 01.12.2026: **Fehler „U.staleCheck is not a function“ behoben.** Nach dem Update lud der Browser die neue index.html, aber eine alte ui-logic.js aus seinem HTTP-Zwischenspeicher. Jetzt: Skripte mit `?v=<Version>` (index.html, Rechenkern-Worker und dessen `importScripts`), Service Worker fragt mit `cache:'no-cache'` nach, `U.VERSION` muss zu `APP_VERSION` passen (sonst einmal automatisch neu laden), und die Überschreib-Prüfung fehlt im Notfall still statt das Senden abzubrechen. Test prüft die Versionen in allen Dateien.
## 1.8.3
- 01.12.2026: **Schutz vor Überschreiben neuerer Repo-Stände.** Anlass: Ein App-Commit (01.12., 15:59) setzte auf dem neuesten Repo-Stand auf, enthielt aber ältere Fassungen von Wissensspeicher, Arbeitsweise, Übersicht u. a. und machte damit einen Claude-Commit rückgängig. Ursache (wahrscheinlich): Beim Abgleich wurde `textsBase` auf den neuen Stand gesetzt, bevor die neuen Texte gesichert waren – wird die App in diesem Fenster (Rechenkern-Start bis ~90 s) geschlossen, startet sie mit altem Text und neuer Basis. (1) Reihenfolge korrigiert (`rebase`/`pull`: erst Texte + `snapSeq` sichern, dann `textsBase`). (2) Vor jedem Senden `U.staleCheck`: Eingaben, die sich gegenüber der Basis ändern, ohne dass eine ungesendete Änderung das Blatt/die Zeile berührt, gelten als veraltet → Senden angehalten, Fehlerlog-Eintrag, Repo-Stand vollständig neu laden (Blob-Cache verworfen) und eigene Änderungen neu anwenden; erst danach wird gesendet.
## 1.8.2
- 01.12.2026: Sonderzahlungen Lars als **Einzelzahlungen** (je Zahlung eine Budget-Zeile mit Monat ab/bis im Bereich „Sonderzahlungen Lars“) – `U.isSalary` erfasst jetzt auch diesen Bereich, damit der 35-Std.-Schalter sie linear 35/40 rechnet.
## 1.8.1
- 01.12.2026: Geld → Monatlich: **Posten bestätigen** – Häkchen links an jedem Posten (und im Posten-Dialog); bestätigte Posten sind grün, Datum in Budget Spalte AA (`U.BU_OK_COL`), Gruppenkopf zeigt „bestätigt/gesamt“. **Automatische Posten bearbeiten und entfernen:** Knopf „Selbst bearbeiten (Automatik lösen)“ friert die berechneten Werte ein (Formeln → Werte, Hinweis in „Quelle“, Verknüpfung leer; `U.budgetUnlink`), danach normal bearbeitbar; „Entfernen“ geht jetzt auch bei automatischen Posten (`U.budgetClear`, Zeile wird „frei (neuer Posten)“).
## 1.8.0
- 01.12.2026: **Budget-Turnus „je Monat“** – Beträge je Kalendermonat in Budget Spalten O–Z (Jan–Dez), Feld „Betrag“ leer; „pro Monat (auto)“ zeigt den Wert des Stand-Monats aus dem Finanzen-Überblick. `U.monthVal` liest den Monatswert, `U.budgetMonth` rechnet damit (35-Std.-Schalter gilt auch für „Gehalts-Sonderzahlungen“). Posten-Dialog zeigt bei „je Monat“ die 12 Monatsfelder. **Sonderzahlungen als eigene Bereiche** („Sonderzahlungen …“, `U.isSonder`): Geld → Monatlich zeigt „davon Sonderzahlungen“ und „Rest ohne Sonderzahlungen“; der Verlauf hat die Spalte „ohne Sonderz.“ statt „mit Sonderz.“ (vorher Ø Sonderzahlung aus dem Finanzplan aufgeschlagen).
## 1.7.6
- 01.12.2026: Geld → „+ Posten“ hängt eine neue Budget-Zeile am Ende an, wenn keine „frei …“-Zeile mehr da ist (Operation `row` mit `copyFormulas`, übernimmt die Formel „pro Monat“). Grenze Zeile 130 (`U.BUDGET_MAX_ROW`) – so weit rechnen Finanzplan-Monatstabelle und Finanzen-Überblick; vorher kam „Keine freie Zeile im Budget“.
## 1.7.5
- 01.12.2026: Geld → Blatt **„Konto Neue Bergstraße“** in der Unterleiste („Weitere“) und unter „Weitere Blätter“ (Monatssummen eines Immobilienkontos; Inhalt nur im Daten-Repo).
## 1.7.4
- 01.12.2026: Geld → neues Blatt **„Konto Ist Mio“** in der Unterleiste („Weitere“) und unter „Weitere Blätter“ im Finanzen-Überblick (Monatssummen des Girokontos von Mio; Inhalt nur im Daten-Repo).
## 1.7.3
- 01.12.2026: **Bereich antippen statt tippen.** „+ Posten“ und der Posten-Dialog in Geld → Monatlich zeigen den Bereich als Auswahlliste (vorher Textfeld mit Vorschlagsliste, die auf Android nicht antippbar war); Standard „Gahlendorf laufend“; Eintrag **„+ Neuer Bereich …“** blendet ein Namensfeld ein. **Bereiche umbenennen:** Knopf in jeder Bereichsgruppe und unten („Bereiche umbenennen“) – benennt alle Budget-Zeilen (Spalte A) und die gleichnamige Zeile im Abschnitt „Budget nach Bereich“ des Finanzen-Überblicks in einem Rechengang um (Operation `bulk` mit Fingerabdruck). Hinweise vor dem Umbenennen, wenn der Name „Gahlendorf“ am Anfang verliert/bekommt (Kachel „davon Gahlendorf“), „(Detail)“ oder den Vermietungs-Schalter berührt oder einen bestehenden Bereich trifft (zusammenlegen). Logik `U.bereichList`, `U.renameBereich` mit Tests.
## 1.7.2
- 30.11.2026: **Monatsrechnung vor der ersten Kreditauszahlung korrigiert.** Lag ein Monat vor dem Beginn der Monatstabelle („Laufende Kosten“), nahm die App die volle Endrate aus dem Budget (FuchsBau + KfW) – jetzt 0 € bis zur Auszahlung (`U.creditFor` liefert `{fb:0,kfw:0,vor:true}`).
## 1.7.1
- 30.11.2026: Arbeitszeit-Schalter nutzt bei 35 Std. den Nettowert aus Budget **Spalte N „bei 35 Std./Woche (netto)“** (in den Daten aus Gehaltsabrechnungen geschätzt); ohne Wert weiter linear 35/40.
## 1.7.0
- 30.11.2026: **Arbeitszeit-Schalter** in Geld → Monatlich: „40 Std./Woche (aktuell)“ / „35 Std./Woche“. Lars’ Gehalt (Budget-Posten Einnahme, Person Lars, „Gehalt“ im Namen) und die Ø-Sonderzahlung werden bei 35 Std. linear mit 35/40 gerechnet (`U.budgetMonth(…,{std})`); Kachel „Unterschied zu 40 Std.“; der Geld-Überblick folgt dem Schalter. Gespeichert je Gerät (wie die anderen Filter); die Blätter Budget/Finanzplan bleiben unverändert.
## 1.6.4
- 30.11.2026: **Nur ein Abgleich gleichzeitig.** Gerätelog 15:04: Holen (beim Zurückkehren) und Senden (nach Konflikt) liefen parallel, jeder setzte den Rechenkern neu auf → „Rechenkern neu gestartet“ als Sendefehler. Neu: `withSync` – Speichern/Senden, Holen/Neu-Aufsetzen und Log-Senden warten aufeinander; innere Aufrufe (Holen aus dem Senden heraus) laufen ohne erneutes Warten.
## 1.6.3
- 30.11.2026: **Wichtige Korrektur Sync.** Lief beim Start noch das Nachrechnen alter Änderungen, während die App einen neueren Repo-Stand holte, konnte ein Zwischenstand vom ALTEN Repo-Stand gesendet werden und neuere Repo-Änderungen überschreiben (passiert am 30.11. 14:55: Daten 8.81 – Wissensspeicher W1492 und Versionsnummer – überschrieben, Lars’ Änderungen kamen vollständig an). Neu: `textsBase`/`engBase` merken, von welchem Repo-Commit lokaler Stand und Rechenkern stammen; ein Schnappschuss aus einem Kern mit altem Stand wird verworfen, gesendet wird nur, wenn der lokale Stand zur Repo-Basis passt (sonst erst neu abgleichen).
## 1.6.2
- 30.11.2026: **Statusänderungen etwa 3× schneller.** Die Abhängigkeits-Prüfungen aus Spalte J „Hinweise (auto)“ des Renovierungsplans (unbekannte/doppelte Nr., „Erledigt, aber Vorgänger noch offen“, „Vorgänger entfällt“, Prio-Regel, Etappen-Regel) rechnet jetzt die App (`U.depHints`): in der Aufgabe unter „Hinweise“ und in der Systemprüfung („Abhängigkeiten“). Spalte J (Daten 8.82) prüft nur noch Pflichtfelder, doppelte Nr. und Selbstbezug. Messung PC: 10 s → 3,4 s je Statusänderung.
## 1.6.1
- 30.11.2026: **Änderungen gesammelt rechnen.** Eine Statusänderung im Renovierungsplan kostet 10 s (PC) bis 15–70 s (Handy) Rechenzeit – Lars’ 35 Änderungen aus „Überfälliges aufräumen“ stauten sich, bei jedem Neustart begann das Nachrechnen von vorn, gesendet wurde nie. Neu: `Book.applyMany(ops)` + Worker-Befehl `ops` – alle wartenden Änderungen (Start, Neustart, Abgleich, und alles, was während einer laufenden Rechnung getippt wird) laufen in EINEM Rechengang (17 Änderungen ≈ 12 s statt ≈ 170 s). Warnung „langsam“ höchstens alle 5 Min. Haupt-Zeitfresser: Spalte J „Hinweise (auto)“ im Renovierungsplan (≈ 6 von 10 s).
## 1.6.0
- 30.11.2026: **Audit umgesetzt (Robustheit).** Senden/Abrufen mit Zeitlimit (`fetchT`, 45–90 s) – kein ewiges „sendet …“ mehr. Nach einem Sendefehler **automatische Wiederholung** (30 s, 2, 5, 15 Min.) und beim Zurückkehren in die App. **Rechenkern-Wächter:** Zeitlimit je Aufruf, bei Hängen/Absturz Neustart und erneutes Anwenden der noch nicht gesicherten Änderungen (`snapSeq` = bis wohin `texts` gesichert ist; seq darüber wird nachgeholt – auch beim nächsten Start, falls die App direkt nach einer Änderung geschlossen wurde). **Fingerabdruck** für Änderungen per Zeilennummer (`match:{c,v}` in `set`/`sets`/`bulk`): nach einem Konflikt wird die Zeile über ihren Inhalt wiedergefunden, sonst Fehler statt falscher Zeile; nicht übernommene Änderungen werden gemeldet. Fehlermeldungen in **Klartext** mit nächstem Schritt (`U.errText`). „Arbeitsmappe laden“ prüft den Inhalt und fragt, bevor ungesendete Änderungen verworfen werden. Systemprüfung: zählt nur Fehler der laufenden Version, erkennt „sendet/rechnet“ länger als 2 Min.; voller Einstellungsspeicher, nicht ladbare Fotos und Service-Worker-Fehler werden gemeldet statt verschluckt. Fehlerlog wird nur noch bei neuen Warnungen/Fehlern (oder 1×/Tag) mitgesendet.
- **Bedienung:** Unterleiste je Bereich mit 4–6 Hauptpunkten + „Weitere (n)“, 44 px hoch. Tagesliste: Block **„Diese Woche“** (Termine, Zahlungen & Kredit 30 Tage mit Auszahlungsstand, „Warten auf Antwort / nachfragen“) und Sammelaktion **„Viele auf einmal verschieben“** (neue Operation `bulk`, ein Rechengang, mit Rückgängig). **Suche:** exakte Nr. zuerst, offene vor erledigten, „alle zeigen“, Eingabefeld sofort aktiv, durchsucht jetzt auch Kostenplan, Einkaufsliste und Budget. **Schrittfolge:** eine Aufgabe ist frühestens fällig, wenn ihre offenen Voraussetzungen fällig sind (`U.propagateDue`, Hinweis „wartet auf Nr. …“). Entscheidungen zeigen das Statusdetail (Spalte G). Datenstand in deutschem Format; Titel „Gahlendorf“ (Adresse aus dem öffentlichen Repo entfernt).
- **wbcli** rechnet `FIXED`/`TEXT` jetzt wie die App deutsch („3.888 €“ statt „3,888 €“) – vorher schrieb jeder Wechsel zwischen App und Chat mehrere Blätter nur wegen des Zahlenformats neu. tests.js: Datenabgleich mit echtem Heute und deutschem Format.
## 1.5.0
- 30.11.2026: **Ursache „Permission denied“ beim Teilen gefunden:** Chrome/Android teilt nur Text, CSV, PDF, Bilder, Audio und Video – `.xlsx`, `.json`, `.gz` werden immer abgelehnt, obwohl `navigator.canShare()` „ja“ meldet (Chromium `share_service_impl.cc`). Neu: Sicherung **speichert** Excel und gepackte Daten (Ordner „Download“), **teilen** nur noch die Daten als Textdatei `…_Daten.txt` (lässt sich über „Arbeitsmappe laden“ wieder einlesen). Prüfung über `U.shareAllowed` statt `canShare`.
- **Systemprüfung** (Wissen → Systemprüfung): App-Version, Offline-Modus, Rechenkern (Startdauer), Arbeitsmappe (Pflichtblätter), Datenversion, Formelfehler, Monatsrechnung plausibel (13 Monate × 2 Szenarien), Abgleich (wartende Änderungen + Alter), zuletzt geholt/gesendet, Schreibrecht, Internet, Speicherplatz, Einstellungs- und Datenspeicher (Schreib-/Lesetest), App-Cache, Worker-Antwortzeit, Stand im Repo, Sicherung, Teilen. Läuft auch im Hintergrund (nach Start, alle 10 Min., beim Zurückkehren); Wechsel auf Warnung/Fehler → Fehlerlog, Fehler → roter Punkt auf „Wissen“.
- **Fehlerlog detaillierter:** Spur der letzten Schritte („Zuvor: Ansicht … › Tipp … › Änderung …“) an jedem Fehler, online/Hintergrund, Dauer von Rechenkern-Aufrufen (Warnung ab 8 s) und Worker-Anfragen (HTTP-Status, ms, Größe), Rechenkern-Startzeit, Teilen mit Dateityp/Größe/Nutzer-Geste.
- **Log an Claude:** Log + Systemprüfung landen als `sheets/app-log-<id>.json` im Daten-Repo (automatisch bzw. per Knopf); `wbcli.js log` zeigt sie an.
## 1.4.4
- 30.11.2026: **Update-Hinweis.** Die App prüft beim Start und beim Zurückkehren, ob eine neue Version veröffentlicht ist (Cache-Name in `sw.js`), und zeigt „Neue App-Version … – Jetzt aktualisieren“ (sendet vorher offene Änderungen, leert den App-Cache, lädt neu). Anlass: Lars’ Handy lief nach dem Update noch mit 1.4.0.
## 1.4.3
- 30.11.2026: Werkzeug-Karten mit Filter „bestellt“ (Statusliste der Arbeitsmappe jetzt prüfen/fehlt/bestellt/da).
## 1.4.2
- 30.11.2026: Sicherung: „Teilen“ reagierte bei Lars nicht (zwei große Dateien, ca. 29 MB). Jetzt **Excel gepackt** (ZIP-Kompression, statt 16 MB nur noch ein Bruchteil) und **Daten als `.json.gz`** (gzip); **einzeln teilen** („Excel teilen“, „Daten teilen“) mit Zeitüberwachung (reagiert Teilen nach 8 s nicht → Hinweis + Eintrag im Fehlerlog); Herunterladen bleibt. „Arbeitsmappe laden“ liest auch `.json.gz`.
## 1.4.1
- 30.11.2026: **Sicherung repariert.** Android lehnte das Teilen mit „Permission denied“ ab, weil zwischen Tipp und Teilen der Abgleich und der Excel-Bau lagen (die Tipp-Berechtigung läuft nach wenigen Sekunden ab). Jetzt: Knopf erstellt die Dateien, danach öffnet sich ein Dialog mit eigenem Knopf **„Teilen“** (frischer Tipp) sowie **„Excel herunterladen“** / **„JSON herunterladen“**; erlaubt der Browser das Teilen der Dateiart nicht, wird das angezeigt und Herunterladen angeboten. **Fehlerlog** (Wissen → Fehlerlog): Fehler, Warnungen und wichtige Schritte (Sync, Konflikte, Sicherung, Rechenkern, Änderungen, Fotos, unbehandelte Skriptfehler) mit Zeit, Ansicht, Rechenkern-/Sync-Zustand und Stack; Filter, „Log kopieren“ (für den Chat), „Als Datei teilen“, „Log leeren“, Gerätedaten; Zähler neuer Fehler in der Unterleiste. Nur lokal, max. 300 Einträge.
## 1.4.0
- 30.11.2026: **Übersichtlicher (Freigabe Lars).** Unten fünf **Bereiche** statt Blattliste: **Heute** (Tagesliste, Stand der Dinge, Cockpit) · **Bauen** (Aufgaben, Eigenleistung, Einkauf, Werkzeug, Material, Schrittfolge, Etappen, Fotos, Mängel, Feuchte, Aufmaß, Grundrisse …) · **Geld** (neuer Überblick: Rest pro Monat allein/gemeinsam, knappster Monat, Konten, Renovierungspuffer, Prognose; Monatlich, Renovierung, Belege, Kredite, Liquidität, Konto Ist, Förderung …) · **Haus** (neuer Überblick: fällige Wartung mit „✓ heute“, Fristen 30 Tage; Kontakte, Behörden & Versorger, Notfall, Heizung, Schlüssel, Mobilität, Familie, Freizeit, Garten …) · **Wissen** (Wissensspeicher, Entscheidungen, Notizen, Protokoll, Arbeitsweise, Archiv, Einstellungen). Jeder Bereich hat oben eine **Unterleiste**; der Bereich merkt sich die zuletzt geöffnete Seite. Blätter ohne Bereich (Legende, Listen, Vorlauftest, Archiv, Strategien …) liegen unter **Archiv & alle Blätter** (Tabellen nur noch als „Experte“). **Suche über alles** (Lupe oben): Aufgaben, Wissen, Kontakte, Entscheidungen, Listen und Bereiche. **Kartenansichten** statt Tabelle für Wartung (✓ heute erledigt, mit Rückgängig), Fristen (abhaken), Werkzeug (Status antippen: da/fehlt/bestellt/prüfen), Mängel, Notizen und die Ortslisten (Telefon und Mail antippbar). **Sicherung per Knopfdruck** (Wissen → Einstellungen & Sicherung): erst abgleichen, dann Excel + JSON teilen (Handy, z. B. in Dropbox) bzw. herunterladen; Zeitpunkt der letzten Sicherung wird angezeigt.
## 1.3.0
- 30.11.2026: **Neuer Reiter „Monatlich“** (Wunsch Lars): monatliche Einnahmen und Ausgaben aus dem Blatt **Budget** – Szenario „Ich trage alles“ (ohne Posten von Mio) oder „Gemeinsam mit Mio“, Schalter Zimmervermietung, Monatsauswahl (36 Monate), Kennzahlen (Einnahmen, Ausgaben, davon Gahlendorf, Rest, Rest mit Ø Sonderzahlung, Rest nach Rücklage), **Verlauf** (12 Monate + jede spätere Änderung), Posten nach Bereich mit Summen. Gahlendorf-Kredite mit der **Rate des jeweiligen Monats** aus „Laufende Kosten“ → Monatstabelle (Zinsphase, Bereitstellungszinsen, Tilgung, KfW-Vollrate). Jeder Posten antippen = bearbeiten (Betrag, Turnus, Person, ab/bis, Status, Hinweis, entfernen); „+ Posten“ füllt die nächste freie Budget-Zeile. Automatisch berechnete Beträge (Kredite, Vermietung, Wärmepumpe) sind gesperrt und verweisen auf das Quellblatt. Logik in `ui-logic.js` (`budgetMonth`, `creditFor`) mit Tests.
## 1.2.0
- 24.11.2026: **Bedienung (Audit 1–13).** Start: Block „Heute dran“ (max. 5: fester Termin heute, dann Prio 1–2 fällig), weitere Bereiche einklappbar mit Anzahl; **„Überfälliges aufräumen“** (je Aufgabe +1 Woche / +1 Monat / +3 Monate / Datum / erledigt / entfällt / überspringen; setzt Spalte Z bzw. den Status – Kostenplan-Regel bleibt). Aufgabendialog: Knöpfe unten immer sichtbar, Nachfrage bei ungespeicherten Änderungen, Schnellknöpfe für die Fälligkeit, „Meine Bemerkungen“ (Spalte N) oben, Bemerkungen (M) einklappbar. Langer Druck auf den Erledigt-Kreis = Statusauswahl. **Rückgängig** (6 s) nach erledigt/Status/Datum/Einkauf. Startanzeige des Rechenkerns mit Fortschritt (nach der Dauer des letzten Starts) und vorgemerkten Änderungen. Statusanzeige oben in Klartext („Alles gespeichert“, „3 Änderungen warten“). Aufgaben: Filter Etappe/Gewerk/Ausführung, „Ohne Datum“, Sortierung, „weitere laden“. Wissen: Themen-Leiste, Filter Thema/Typ, Aufgaben-Nummern antippbar, „weitere laden“. Mehr: Suche, zuletzt geöffnet. Tabellen: Zeile als Karte (Zeilennummer bzw. am Handy jede Zelle), Spaltenauswahl je Blatt. Neue Ansichten **Eigenleistung**, **Einkaufsliste** (abhaken), **Fotos & Bilder**. Bedienbarkeit mit Tastatur/Bildschirmleser (Rollen, Beschriftungen). Neue Datei `ui-logic.js` (reine Logik, in `tests.js` geprüft).
## 1.1.0
- 24.11.2026: **Eine Datei je Blatt** + Worker v2 (ein Commit mit nur den geänderten Blättern über die Git-Daten-API) – das Daten-Repo wächst nur noch um echte Änderungen. **Start = Tagesliste** (Heute, Überfällig, Diese Woche, Termine 7 Tage, Wartung, Entscheidungen). **Diagramme** Kontostand-Prognose (Finanzen). **Bedingte Farben** in der Tabellenansicht (Prio-Farbskala, Status, Ampeln, gestrichene Kosten). **Fotos an Aufgaben** (verkleinert, offline vorgemerkt). Ansichten finden Kostenplan-/Finanzzeilen über Beschriftungen statt fester Positionen; Protokoll zeigt Datumsangaben als TT.MM.JJJJ. `wbcli.js` und `tagesliste.py` lesen/schreiben den Daten-Ordner.
## 1.0.1
- 24.11.2026: Senden ans Daten-Repo höchstens alle 2 Minuten (sofort beim Verlassen der App / „Jetzt abgleichen“) – jeder Push ist ein Commit der ganzen Arbeitsmappe. Geräte ohne Schreib-Schlüssel sind echt „nur lesen“. Content-Security-Policy. Neu: `tools/tagesliste.py` (Tagesliste aus workbook.json), `wbcli.js serial`, Startprompts in `docs/`.
## 1.0.0
- 24.11.2026: Erste Fassung. Komplette Übernahme von Fehmarn.ods v8.12 (61 Blätter, 41.892 Formeln, 54 Auswahllisten, 48 Bilder). Ansichten Start, Aufgaben (Status, Neu, Erledigt-Haken), Kosten (Kostenplan), Wissen (Suche, Neu), Finanzen, Kontakte, Entscheidungen, Berichte, alle Blätter als Tabelle mit Bearbeiten. Offline-fähig, Sync über Cloudflare Worker, Excel-Export.
