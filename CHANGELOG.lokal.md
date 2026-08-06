# Änderungen ohne GitHub

Solange der GitHub-Zugang gesperrt ist, entsteht hier die Liste der
Änderungen, die lokal committet und als Zip weitergegeben wurden.

Der Zweck ist nicht Buchhaltung, sondern Wiederherstellbarkeit: Wenn
GitHub wieder aufmacht, steht hier in einer Datei, was seitdem passiert
ist und in welcher Reihenfolge — und falls ein Zip verloren geht, ist an
den Commit-Hashes ablesbar, was fehlt.

Jeder Eintrag nennt den Commit, den Anlass und die Prüfung. Ein Eintrag
ohne Prüfung ist eine Behauptung.

---

## ee9c26e — Das Panel bleibt nicht schwarz: der Cache-Schlüssel steht im Pfad

**Gefunden beim Testen:** Nach dem Einspielen des Branch-Stands blieb das
Panel schwarz, ohne dass ein Reload half.

**Ursache — und es war nicht der neue Code.** Nur das Einstiegsmodul
bekam den Cache-Schlüssel als `?v=…`, und eine Query erreicht genau die
Datei, an der sie hängt. Die Geschwister (`panel-geometry.js`,
`panel-styles.js` …) holt der Browser selbst über die relativen Importe
im Modul — unter einer festen Adresse, ausgeliefert mit einem Jahr
Cache-Kopf.

Sobald der Renderer einen *neuen* Namen aus einem Geschwistermodul
importierte (`aspectOf`, `metresAcross`, `metresDeep` aus PR #45), bekam
der Browser ein neues Einstiegsmodul und eine ein Jahr alte Geometrie.
Ein fehlgeschlagener Import ist kein halbes Bild, sondern gar keins.

Scharf war das seit dem Aufteilen der großen Datei — es traf also nicht
nur uns, sondern jede Installation, die auf so eine Version aktualisiert.

**Behoben:** Ein relativer Import erbt den Pfad, nicht die Query. Der
Schlüssel steht jetzt im Pfad, unter dem der ganze Ordner ausgeliefert
wird (`/spatial_hub_frontend/<hash>/spatial-hub-panel.js`), damit Modul
und Geschwister immer aus demselben Stand kommen. Ein unverändertes Panel
darf weiter ein Jahr im Cache liegen — das war ja der Sinn der Übung.

**Geändert:** `custom_components/spatial_hub/frontend.py`,
`tests/test_frontend.py`

**Geprüft:** 311 Python-Tests grün (`pytest-asyncio` nachinstalliert,
damit die async-Tests wirklich laufen statt zu scheitern), 316
Node-Tests grün. Neu:
`test_the_siblings_are_served_under_the_same_key_as_the_panel` hält fest,
dass Einstiegsmodul und alle relativ importierten Geschwister im selben
versionierten Ordner liegen.

**Nicht im Zip vom Vortag.** Wer den älteren Stand eingespielt hat,
braucht diesen hier — oder einmal Strg+Shift+R, das umgeht auch den
Cache der Unterressourcen.

---

## 11bdbcc — Die Etage ist ein Grundriss, die Flucht gehört dem Stapel

**Gefunden beim Testen:** Der Rahmen sitzt nicht, die Wände sehen
schrecklich aus, die Icons sitzen falsch. Dazu: Die virtuelle Ebene nahm
den ganzen Bildschirm ein, das Obergeschoss nicht einmal die Hälfte.

**Die Entscheidung:** Die Einzelansicht einer Etage ist flach — beim
Ansehen wie beim Bearbeiten. Die Flucht ist die Aussage „mehrere
Stockwerke übereinander"; bei einem Stockwerk gibt es die nicht zu
machen, und was ohne sie bleibt, ist eine schiefe Zeichnung, in der kein
Zimmer mehr rechtwinklig ist. Ein Grundriss ist von oben gesehen —
deshalb heißt er so. Die Sandwich-Ansicht behält die Schräge unverändert.

**Was das im Bild ändert:**

- **Keine Flucht.** Hinterkante so breit wie Vorderkante, rechte Winkel
  bleiben rechte Winkel.
- **Keine Stauchung.** Ein Haus, das so tief wie breit ist, wird so
  gezeichnet. `squash` gehört in die Schrägansicht, wo alles kürzer wird,
  was vom Betrachter wegführt.
- **Wände als Band statt als Fläche.** Im Grundriss ist eine Wand ein
  Band mit zwei Kanten und Lücken an den Türen — genau das, was die
  Mauerkrone ohnehin schon zeichnete. Die stehende Wandfläche und die
  Fensterbrüstung entfallen; beide sind Ansichten einer Wand von der
  Seite. Das Balkongeländer wird zur Linie um den Belag.
- **Ein Rahmen für alle Etagen.** Vorher rahmte sich jede Etage selbst:
  Erdgeschoss mit Grundstück klein, Obergeschoss ohne groß, die
  Wolkenebene mit ihrem einen Bereich bildschirmfüllend — drei Etagen
  desselben Hauses in drei Größen, und beim Umschalten sprang der
  Maßstab. Jetzt bestimmt die weiteste Etage den Rahmen (in aller Regel
  das Erdgeschoss mit seinem Grundstück), und ein Bildpunkt ist auf jeder
  Etage derselbe Ort. Das ist der Gesamtgrundriss, an dem sich eine Wand
  im Obergeschoss über der darunter ausrichten lässt.

**Geändert:** `panel-geometry.js` (`depthOf`, `projectOnto` kennen
`flat`), `panel-markup.js` (`lift` durchgereicht, 0 heißt flach),
`panel-styles.js` (`.deck-rail-flat`), `spatial-hub-panel.js` (`_flat`,
`_wallRise`, gemeinsamer Rahmen), `tests/test_panel_logic.mjs`

**Geprüft:** 320 Node-Tests grün, 312 Python-Tests grün. Vier neue
Tests: keine Flucht auf einer Etage und weiterhin eine im Stapel, ein
quadratisches Haus quadratisch gezeichnet, Wände als Band statt als
Fläche, und derselbe Rahmen auf jeder Etage. Dazu ein erzeugter
Screenshot aus dem echten Renderer, angesehen statt abgehakt.

**Noch offen und sichtbar:** Die Räume füllen das Haus nicht (rechts
neben Gäste-WC und Wohnzimmer bleibt Fläche leer) — das ist
`async_arrange_areas` auf der Hub-Seite und steht als eigener Punkt auf
der Roadmap.

---

## c3c9462 — Mauerwerk statt Umrandung, und keine Gehrung in der Ecke

**Gefunden beim Ansehen:** In jeder Ecke stand ein Strich auf 45 Grad.

**Ursache:** Jede Wandseite ist ein eigenes Viereck, das an der Ecke auf
Gehrung ausläuft — und solange jedes davon seine eigene Kontur trug, war
diese Gehrung eine gezeichnete Linie. Kein Grundriss zeichnet sie: er
zeichnet zwei Linien, die um die Ecke laufen, und dazwischen Mauerwerk.

**Behoben:** Fläche und Kante sind getrennt. Die Fläche füllt ohne Rand
(zwei angrenzende Flächen derselben Füllung haben keine sichtbare Fuge),
die beiden Laufkanten kommen als eigene Linien dazu und treffen sich
exakt im Eckpunkt. Am Wandende — dort, wo eine Tür die Mauer unterbricht
— kommt die Laibung quer dazu, weil dort die Wand wirklich aufhört.

**Dazu:** Die Wand ist schraffiert wie im Schnitt einer Bauzeichnung.
Vorher war sie weiß gefüllt und umrandet, also dasselbe Weiß wie der
Raum daneben; unterschieden hat sie nur die Linie. Damit las das Bild
als „Räume mit Strichen dazwischen" statt als „Masse, in die Räume
geschnitten sind". Die Musterkachel bringt ihren eigenen Untergrund mit
und ist deckend — sonst sähe man im Stapel durch die Mauerkrone auf das
Stockwerk darunter.

**Geändert:** `panel-geometry.js` (`capsOf`), `panel-styles.js`,
`spatial-hub-panel.js` (`MASONRY_PATTERN`)

**Geprüft:** 320 Node-Tests grün, 312 Python-Tests grün, und ein
erzeugter Screenshot, angesehen.

**Was der Screenshot jetzt zeigt und was es bedeutet:** Jeder Raum hat
seine eigene Wand, angrenzende Räume teilen sich eine — und das Haus hat
zusätzlich eine Außenwand. Wo ein Raum nicht bis an die Außenwand reicht,
stehen deshalb zwei Wände mit einem Spalt dazwischen. Das ist kein
Zeichenfehler, sondern die Anordnung: die Räume füllen das Haus nicht.
Derselbe offene Punkt wie bisher, jetzt nur deutlich sichtbar.

---

## e90f0bc — Die Räume füllen das Haus, und ein Schacht geht hindurch

**Die Räume ans Haus.** Die Automatik legte sie auf das quadratischste
Raster mit einem Zehntel jeder Zelle als Rand — damit Nachbarn als
getrennte Räume lesen. Als Bauzeichnung liest das etwas ganz anderes:
vorn ein leerer Streifen über die volle Hausbreite, jede Trennwand als
zwei Wände mit Spalt, und die Außenwand steht für sich mit einer Fuge
dahinter. Das Haus bekam einen Sockel, und jeder Raum sah aus wie eine
Kiste in einer Halle.

In einem echten Grundriss ist jeder Quadratmeter jemandes Zimmer. Was
zwei Räume trennt, ist **eine** Wand, und die Außenwand eines Eckzimmers
**ist** die Wand des Hauses. Der Renderer konnte das längst — zwei
Räume, die sich berühren, teilen sich die Wand — es kam nur nie vor,
weil sich nie zwei berührten.

- `_grid_cell` gibt jetzt die ganze Zelle her, ohne Rand.
- Eine unvollständige letzte Zeile wird auf die volle Breite gestreckt.
  Fünf Räume auf einem Dreierraster sind oben drei und unten zwei zu je
  einer halben Hausbreite — nicht zwei Drittel Haus und ein Loch.
- `outerSidesOf` sagt, welche Seiten eines Raumes auf der Außenwand
  liegen; die zeichnet er nicht mehr selbst. Sonst stünden dort zwei
  Bauteile an einer Stelle, doppelt schraffiert, und hinter jeder Tür in
  der Außenwand eine zweite, geschlossene Wand.

**Der Schacht.** Ein Schornstein, ein Lüftungsschacht, ein Aufzug: ein
Merkmal einer gezeichneten Fläche (`shaft`), keine eigene Liste.
Gezeichnet und verschoben wird er wie jede andere Fläche, er gilt nur
überall — auf jeder Etage an derselben Stelle, gemauert schraffiert
statt als markierter Bereich. Die Etage bleibt trotzdem an ihm stehen:
sie sagt, wo er entstanden ist, und damit, wer ihn wieder loswird. Ohne
Beschriftung im Bild — ein Name ist breiter als das Bauteil und lag im
Nachbarraum; der Titel steht am Element, wer will, tippt ihn an.

**Geändert:** `discovery.py` (`_grid_cell`), `hub.py`, `websocket.py`
(Schema), `panel-geometry.js` (`outerSidesOf`), `panel-styles.js`
(`.plane-shaft`), `spatial-hub-panel.js`, `tests/test_hub.py`,
`tests/test_panel_logic.mjs`

**Geprüft:** 325 Node-Tests grün, 314 Python-Tests grün. Neu: der
Schacht auf jeder Etage und die gezeichnete Fläche nur auf ihrer, der
Schacht als Mauerwerk statt in eigener Farbe, und die Runde durch den
Speicher. Dazu zwei erzeugte Screenshots, angesehen — Einzeletage und
Stapel.

---

## 19d4527 — Leitplanken: ein Zimmer läuft nicht durch das andere

Zwei Dinge waren möglich und sahen beide nicht nach Absicht aus, sondern
nach kaputt: Zimmer, die einander überlappen, und Zimmer, die neben dem
Haus stehen. Wände hören dann mitten im Nachbarzimmer auf.

Geprüft wird beim **Ziehen**, nicht beim Speichern. Eine Meldung
hinterher sagt „das war falsch"; eine Wand, die nicht weitergeht, sagt
„hier ist die Grenze" — im selben Moment, in dem man dagegen zieht.
Berühren bleibt erlaubt und ist das Ziel. Für Garten und Wolke gilt die
Regel nicht.

**Geprüft:** 327 Node-Tests grün, 314 Python-Tests grün.

---

## 5d75f90 — Der Wandgraph, erster Teil: der Kern

Der Anlass: „Wände müssen immer manifold sein", und eine frei stehende
Wand im Raum soll möglich sein. Beides ist im Kastenmodell nicht
erreichbar — dort ist ein Raum ein Kasten, und Wände werden aus ihm
abgeleitet. Wände gibt es als Sache nicht, also gibt es auch nichts, was
eine frei stehende Wand *sein* könnte.

`panel-plan.js` ist der neue Kern, reine Geometrie ohne DOM und ohne
Panel:

- **Ecke, Wandstück, Fläche.** Eine Wand verbindet zwei Ecken, ein Raum
  ist die Fläche zwischen Wänden. Geschlossenheit ist damit keine Prüfung
  mehr, sondern die Datenstruktur: ein Umlauf, der sich nicht schließt,
  ist keine Fläche und kommt gar nicht erst vor.
- **Verschweißte Ecken.** Zwei Kästen, die um ein Tausendstel
  danebenliegen, waren bisher zwei Wände mit einem Spalt — und den Spalt
  sieht niemand, bevor er im Bild steht. Punkte näher als ein Zehntel der
  Rasterweite sind derselbe Punkt.
- **Planar gemacht.** Wände, die sich kreuzen, werden am Kreuzungspunkt
  geteilt; eine Ecke mitten auf einer Wand wird in sie eingebunden. Ohne
  das ist ein Anschluss im Bild ein Anschluss und im Graphen nichts.
- **Flächen über Halbkanten.** Der übliche Umlauf: jede Wand in beide
  Richtungen, an jeder Ecke die nächste im Uhrzeigersinn. Die äußere
  Fläche fällt weg, sie ist nicht der Garten, sondern „alles andere".
- **Die frei stehende Wand.** Ein loses Ende ist ausdrücklich **kein**
  Fehler — genau das ist die Mauer, die in den Raum ragt. Sie wird
  gemeldet, damit der Editor sie kennzeichnen kann, und macht den
  Grundriss nicht ungültig. Ein Grundriss, der so etwas verbietet, ist
  einer, in dem eine Küche keine Theke haben darf.

**Noch nichts davon ist angeschlossen.** Weder Hub noch Renderer noch
Editor benutzen den Graphen; er ist erst der geprüfte Unterbau.

**Geprüft:** 332 Node-Tests grün (fünf neu, alle über den Graphen), 314
Python-Tests grün.

---

## 4fa030b — Der Wandgraph, zweiter Teil: die Etage wird daraus gezeichnet

Der Graph ist angeschlossen — für die flache Etage. Vorher zeichnete
**jeder Raum seine vier Wände**, und der Renderer sortierte hinterher
aus, wer eine geteilte malen darf. Jetzt gibt es die Wand, und sie wird
gezeichnet: einmal, mit ihrer Dicke, mit ihren Öffnungen.

- **Eine Wand, ein Band.** Um ihre Mitte verbreitert und nicht nach
  innen: eine Wand zwischen zwei Zimmern gehört beiden je zur Hälfte, und
  welches „innen" wäre, ist bei einer geteilten Wand keine Frage mit
  Antwort.
- **Türen und Fenster stehen weiter an den Räumen** und werden auf die
  Wand übersetzt, auf der sie liegen. Das ist der Gewinn: Eine Tür
  zwischen zwei Zimmern ist ein Loch in *einer* Wand — egal, welcher der
  beiden Räume sie eingetragen hat.
- **Die Trennwand.** „Wand trennen" ist im Modell eine Aussage über zwei
  Räume, nicht über eine Wand. Der Graph kennt nur die Wand, also wird
  zurückübersetzt: Liegen zwei Räume an ihr, die sich ausdrücklich nicht
  zusammengetan haben, ist sie doppelt so dick und heißt so. Gefragt wird
  dabei `joinsOf` — dieselbe Stelle, die auch sonst entscheidet, wer eine
  gemeinsame Wand zeichnet. Eine zweite Regel daneben wäre eine zweite
  Wahrheit.

**Der Stapel noch nicht.** Dort ist eine Wand eine stehende Fläche mit
Höhe, und die aus dem Graphen zu bauen ist ein eigener Schritt — einer,
der mit dem gespeicherten Graphen kommt und nicht davor. Zwei Zeichenwege
nebeneinander sind kein Zustand, den man behält; sie sind der Weg dorthin.

**Geändert:** `panel-plan.js` (Öffnungen auf Wände übersetzen, Bänder),
`panel-markup.js` (`withWalls`), `panel-styles.js`,
`spatial-hub-panel.js` (`_planFor`, `_planWallsHtml`, `_isPartyWall`)

**Geprüft:** 332 Node-Tests grün, 314 Python-Tests grün, und ein
erzeugter Screenshot, angesehen.

---

## 6b7a2ad — Ein Fenster ist kein Loch, und eine Tür ist 90 cm breit

**Der Fehler:** Seit die Wände aus dem Graphen kommen, wurden *alle*
Öffnungen als Lücke geschnitten — Türen wie Fenster. Eine Wand mit
Fenster sah damit aus wie eine Wand, die aufhört: ein Loch im Haus, durch
das man hinausfällt.

Ein Fenster ist keine Lücke. Die Mauer läuft darunter weiter, dünner, und
in ihr steht die Scheibe. Genau so wird es jetzt gezeichnet: ein
schmaleres Band an der Stelle, dazu die Scheibe als Linie. Nur Türen
unterbrechen die Wand wirklich.

**Die Breite in Metern.** Es gab sie schon als Regler von 0,05 bis 0,9 —
als Anteil der Wand. Das ist richtig gespeichert und trotzdem keine
Auskunft: Niemand weiß, ob „0,22 der Wand" eine 90-cm-Tür ist. Im
Meter-Modus steht jetzt ein Feld daneben, in Metern, und der Hub rechnet
zurück. Gespeichert bleibt der Anteil — sonst gäbe es zwei Zahlen für
dieselbe Tür, und wer die Wand verschiebt, müsste die Tür
hinterherpflegen. Dieselbe Entscheidung wie bei der Haustiefe.

Die Wandlänge dafür kommt aus zwei getrennten Rechnungen: quer und tief
sind nicht dieselbe Strecke — dieselbe Falle wie bei den Raummaßen.

**Geändert:** `spatial-hub-panel.js` (`_sideMetres`, Fenster im Graphen),
`panel-markup.js` (`openingsHtml` mit Meterfeld), `panel-styles.js`

**Geprüft:** 334 Node-Tests grün (zwei neu: Fenster als Mauerwerk mit
Scheibe statt als Lücke, und die Rückrechnung von 90 cm auf 5 m Wand),
314 Python-Tests grün, ein Screenshot angesehen.

---

## 0c4c85a — Schiebetüren, und Einbauten sitzen wieder auf ihrer Wand

**Schiebetüren.** Türen waren bisher immer Drehtüren: Lücke plus
Anschlagbogen. Eine Tür trägt jetzt eine Art (`kind`) — ohne Angabe
bleibt sie, was sie war. Eine Schiebetür bekommt kein Bogen, sondern das
Blatt neben der Öffnung und die Laufschiene darüber. Ein Bogen ist die
Aussage „hier braucht es Platz zum Aufschlagen" — und wer eine
Schiebetür einbaut, tut das meistens genau deshalb. Im Raumdialog ein
Haken pro Tür.

**Zwei Fehler, die dabei sichtbar wurden:**

- **Alle Einbauten schwebten über ihrer Wand.** Der Türbogen, das
  Fenster, das Schiebeblatt wurden auf der *Mauerkrone* gezeichnet, und
  deren Höhe stand als feste 26 Einheiten im Code. Flach gibt es keine
  Höhe — die Krone *ist* die Wand. Gezeichnet war alles richtig, es lag
  nur nicht dort, wo die Wand ist. Jetzt geht die Höhe als Argument mit,
  genau wie bei den Wänden selbst.
- **Geliehene Öffnungen waren im Grundriss falsch.** Wer eine geteilte
  Wand malte, malte auch die Löcher des Nachbarn hinein — nötig, solange
  Wände den Räumen gehörten. Seit der Graph sie schneidet, ist es
  überflüssig und dazu falsch: Anschlag und Schiebeblatt richten sich
  nach der Raummitte, und geliehen war das die Mitte des *falschen*
  Raumes. Eine Schiebetür der Küche fuhr im Flur nebenan. Flach zeichnet
  jetzt jeder Raum seine eigenen Öffnungen.

Und weil die Wand dem Graphen gehört, gilt flach auch `keep` nicht mehr
für Einbauten: Eine Tür war sonst unsichtbar, nur weil der Nachbar die
Wand gezogen hat.

**Geändert:** `websocket.py` (`kind` im Türschema), `panel-geometry.js`
(`slidesOf`, `isSliding`), `panel-markup.js`, `panel-styles.js`,
`spatial-hub-panel.js`, Tests

**Geprüft:** 336 Node-Tests grün, 315 Python-Tests grün — neu: die
Schiebetür fährt statt zu schwingen und lässt dieselbe Lücke, die Art
überlebt das Bearbeiten einer anderen Tür desselben Raumes (geschrieben
wird immer die ganze Liste), das Schema lehnt eine erfundene Art ab, und
die Brüstung gibt es im Stapel und nicht im Grundriss.

---

## 0112ce4 — Eine Wand ziehen, und die Kopfzeile gehört den Etagen

**Die Wand ließ sich nicht mehr ziehen.** Gemeldet als „ich kann immer
nur Ecken ziehen" — und das war eine Folge des Hausfüllens: Die acht
Griffe gab es weiter, aber jede Zwischenwand hatte jetzt einen Nachbarn
direkt dahinter, und die neue Leitplanke hielt den Zug an, bevor er
irgendwohin führte. Bewegen ließ sich nur noch, was keinen Nachbarn hat.

Eine geteilte Wand gehört **beiden** Räumen. Sie zu ziehen heißt: einer
wird größer, der andere kleiner — dieselbe Bewegung, von zwei Seiten aus
beschrieben. Genau das passiert jetzt: Beim Anfassen wird ermittelt, wer
an derselben Wand hängt, beim Ziehen wandert seine gegenüberliegende
Kante mit, und geprüft wird der ganze Zug (sonst schöbe man den Nachbarn
in dessen Nachbarn). Geschrieben wird jeder Raum einzeln — rückgängig
soll den ganzen Zug zurücknehmen, und dafür muss jeder Teil benannt sein.

**Die Kopfzeile.** Das Suchfeld war immer 120 px breit und nahm der
Reiterleiste die halbe Zeile; die letzten Etagen lagen darunter.
Zugeklappt ist es jetzt die Lupe und macht sich auf, wenn jemand
hineintippt — oder wenn etwas darin steht, denn eine laufende Suche
unsichtbar zu machen wäre schlimmer als der Platz. Dazu darf es
schrumpfen statt die Reiter zu verdrängen. Was man nicht benutzt, braucht
keinen Platz.

**Geändert:** `spatial-hub-panel.js` (`_wallPartners`, `_withEdgeAt`,
Zug und Schreiben), `panel-styles.js`, Tests

**Geprüft:** 338 Node-Tests grün, 315 Python-Tests grün — neu: die
geteilte Wand kennt ihren Partner, die Außenwand hat keinen, die Kante
wandert richtig, und das Suchfeld ist zugeklappt null Pixel breit.

---

## bd607a3 — Die Etagen werden nicht mehr zusammengedrückt, und ein flaches Fenster füllt sich

**Beides war derselbe Fehler.** `flex:1 1 220px` heißt: Die Reiterleiste
schrumpft *zuerst*, und erst wenn sie nicht mehr kann, weicht etwas
anderes. Auf einem vollen Kopf — Telefon im Querformat, Panel im
Hochformat neben offener Seitenleiste — endete das mit halb
abgeschnittenen Etagen hinter dem Suchfeld. Die Reiter waren nicht
versteckt, sie waren zu schmal.

220 px war dabei als *Basis* angegeben, und eine Basis darf
unterschritten werden. Jetzt steht die Untergrenze in `min-width` — drei
Reiter breit, und nicht verhandelbar. Passt der Rest nicht daneben,
bricht die Kopfzeile um; `flex-wrap` stand schon da. Eine zweite Zeile
ist ehrlicher als eine abgeschnittene erste.

**Das flache Fenster.** Im Querformat ist Höhe das Knappe und Breite das,
was im Überfluss da ist. Unter 640 px Höhe wird deshalb alles kleiner,
was neben dem Plan Höhe kostet: Hinweise, Legende (rollt), Ablagefach
(rollt). Der Plan bekommt, was übrig bleibt — und das ist gemessen, nicht
geraten.

**Geändert:** `panel-styles.js`, Tests

**Geprüft:** 339 Node-Tests grün, 315 Python-Tests grün.

---

## f35e410 — Zwei Zeilen im Kopf: schauen oben, bauen darunter

Die Kopfzeile hatte alles in einer Reihe: Etagen, Suche, Zoom — und beim
Bearbeiten ein Dutzend Werkzeuge dazu. Sie war damit immer zu voll, und
was nachgab, waren ausgerechnet die Etagen, also die Frage, die man als
Erstes stellt.

**Erste Zeile, immer da:** links Bearbeiten, Suchen, Zoom — rechts die
Etagen und das Haus.

**Zweite Zeile, nur beim Bearbeiten:** Räume/Geräte, Rückgängig,
Aussehen, Etage, Ecken, Grundstück, Maße, fremde Konturen, Zurücksetzen.
Sie klappt unter der ersten auf, mit einem Strich darüber — sie gehört
zur Arbeit, nicht zur Orientierung.

**Der Stift wird zum Haken.** Derselbe Knopf schließt, was er geöffnet
hat; er sitzt an derselben Stelle wie vorher.

**Die Diagnose steht jetzt bei der Legende.** Sie baut nichts um, sie
erklärt, was der Hub gerade sieht — in der Kopfzeile stand sie zwischen
Werkzeugen, mit denen sie nichts zu tun hat. Und dort gilt sie für jeden,
nicht nur für den, der bearbeiten darf.

Schmal (unter 760 px) bekommen die Etagen weiterhin die oberste eigene
Zeile: „welche Etage" ist die erste Frage, alles andere ist Werkzeug dazu.

**Geändert:** `spatial-hub-panel.js` (`_headerHtml`, `_legendHtml`),
`panel-styles.js`, Tests

**Geprüft:** 343 Node-Tests grün, 315 Python-Tests grün — vier neu: eine
Leiste beim Schauen und zwei beim Bauen, der Stift wird zum Haken, das
Bauwerkzeug steht nur im Bau-Modus, und die Diagnose ist auch ohne
Bearbeiten-Recht erreichbar.

---

## eb87647 — Rasen, Pflaster, Wasser — und ein Gerät auf eine andere Etage

**Draußen ist nicht gleich draußen.** Ein Garten und eine Einfahrt sind
beide „außen" und trotzdem nicht dasselbe Ding: das eine ist Rasen, das
andere gepflastert, und in einer Zeichnung ist genau das der Unterschied,
an dem man die Stelle wiedererkennt. Eine gepflasterte Einfahrt sieht aus
wie eine Einfahrt — niemand muss „Einfahrt" lesen.

Bewusst **keine neue Raumart**: Der Katalog der Arten steht in der
Spezifikation und gilt für jeden Provider; ein Belag ist ein
Zeichendetail. Erkannt wird er wie die Art selbst — an dem, was der
Nutzer hingeschrieben hat (Einfahrt, Hof, Carport, Terrasse → gepflastert;
Pool, Teich → Wasser; sonst Rasen) — und im Raumdialog steht die
Korrektur, für alle, deren „Hof" eine Wiese ist.

**Ein Gerät auf eine andere Etage.** Ein Gerät hat keine eigene Etage: Es
liegt auf der seines Bereichs. „Verschieben" heißt deshalb, es einem
Bereich dort zuzuweisen — und genau das steht im Dialog, denn es ist
keine Feinheit: Geschrieben wird ins Bereichsregister von Home Assistant,
und das gilt überall, in jedem Dashboard und jeder Automatisierung. Der
Rechtsklick auf ein Gerät hat jetzt „Auf andere Etage …", der Dialog
listet die Etagen mit ihren Bereichen, und „Ohne Bereich" führt zurück
ins Ablagefach.

Beides schreibt über denselben Befehl wie das Ziehen (`area/assign`) —
eine zweite Fassung wäre eine zweite Gelegenheit, das Register anders
anzufassen.

**Geändert:** `discovery.py` (`area_surface`), `hub.py`, `websocket.py`,
`panel-markup.js`, `panel-styles.js`, `spatial-hub-panel.js`, Tests

**Geprüft:** 346 Node-Tests grün, 316 Python-Tests grün.

---

## 0b815dd — Ins Fach ziehen, und von dort auf jede Etage

Der Menüpunkt von eben ist der genaue Weg; das hier ist der schnelle.
Ein Gerät ins Ablagefach zu ziehen nimmt es aus seinem Bereich — und von
dort findet es auf jeder Etage wieder einen. Ein Klick und ein Wisch,
statt eines Dialogs.

- **Getroffen wird auf dem Bildschirm**, nicht im Grundriss: Das Fach
  steht unter dem Plan im Dokument, und zwischen beiden gibt es keine
  Umrechnung — nur den Bildschirm, auf dem beide liegen.
- **Während etwas darüber hängt, sagt das Fach es** (gestrichelter Rand).
  Ohne diese Rückmeldung ist Loslassen ein Versuch.
- **Beim Sortieren der Geräte ist das Fach immer da**, auch leer. Ein
  Ziel, das erst erscheint, wenn etwas darin liegt, kann niemand treffen.
  Wer nur schaut, sieht es weiterhin nur, wenn wirklich etwas wartet.

Geschrieben wird über denselben Befehl wie Menü und Ziehen
(`area/assign`).

**Geändert:** `spatial-hub-panel.js` (`_overTray`, Ablage als Ziel),
`panel-styles.js`, Tests

**Geprüft:** 348 Node-Tests grün, 316 Python-Tests grün.

## b5432ad — Eine Wand ist eine Strecke, kein Paar Ecken

**Gefunden** Drei Meldungen aus dem Test: (1) bei einem L-Raum liess sich
die Abschlusswand nicht verschieben, man kam immer nur an einzelne Ecken;
(2) Geräte im Fach „Ohne Etage" liessen sich nicht wieder herausziehen;
(3) in der virtuellen Ebene wanderte ein gezogenes Icon direkt aus dem
Plan nach „Ohne Etage" und war von dort nicht zurückzuholen.

**Ursache** (1) Es gab nur Eckgriffe. Zwei Ecken nacheinander treffen nie
dieselbe Linie — aus dem rechten Winkel wurde eine Schräge, und die
anschliessenden Wände passten sich nicht an. (2) Das Ablagefach steht
unter dem Plan im Dokument, nicht auf der Bühne; der Zug fand keine
Bühne und damit kein Ziel. (3) `_moveIntoArea` deutete „kein Raum unter
dem Zeiger" als „aus dem Bereich heraus" — in der Sandwichansicht trifft
man neben einem Raum leicht ins Leere.

**Behoben** (1) Neuer Wandgriff zwischen je zwei Ecken (`data-edge-area`,
Modus `edge`): beide Enden wandern gemeinsam quer zur Wand, die
anschliessenden Wände werden länger oder kürzer. Nur für achsenparallele
Wände; eine Schräge bekommt keinen Griff, den sie nicht einhalten kann.
(2) Beim Zug aus dem Fach wird die Bühne gesucht statt getroffen; wer
keine Etage hat, landet auf der gerade sichtbaren. Position und Layout
werden dabei nicht geschrieben — den Platz gibt der Raum. (3) Auf nichts
fallen lassen tut nichts mehr. Aus einem Bereich heraus geht weiterhin
über das Ablagefach und über das Menü — beides gesagt, nicht danebengefasst.

**Geändert** `panel-markup.js` (`cornerHandlesHtml` zeichnet Wandgriffe),
`panel-styles.js` (`.wall-grip`), `spatial-hub-panel.js` (Modus `edge` in
Aufnahme, Bewegung und Ablage; `fromTray`; `_moveIntoArea`).

**Geprüft** 353 Node-Tests, 316 Python-Tests grün, darunter fünf neue:
Wandgriffe an einem L, keine Griffe an einer Schräge, beide Enden wandern
gemeinsam, Fallenlassen ins Leere schreibt nichts, Gerät aus dem Fach
findet seinen Raum.

## 95d7ea9 — Eine Tür setzt man an die Wand, nicht in ein Formular

**Gefunden** „Das mit der Tür ist absoluter Murks, der Dialog verdeckt die
Karte und man sieht nicht, wo die Tür gesetzt wird." Dasselbe für Fenster.

**Ursache** Eine Öffnung hat drei Angaben — welche Wand, wo darauf, wie
breit — und alle drei waren Zahlen in einem Dialog, der über dem Plan lag.
Über genau der Stelle, um die es ging. Man musste sich die Wand merken, sie
in Zahlen übersetzen, wegklicken und nachsehen, ob es stimmte.

**Behoben** Zwei neue Werkzeuge in der Bearbeiten-Leiste (Tür, Fenster).
Ist eines an, setzt ein Klick auf eine Wand die Öffnung genau dort. Die
Breite wird nicht gefragt, sondern angenommen — Tür 0,95 m, Fenster 1,5 m —
und als Anteil *dieser* Wand gerechnet, damit sie im Flur kein Scheunentor
ist. Bestehende Öffnungen bekommen einen Griff auf dem Plan: ziehen
verschiebt sie die Wand entlang (sie geht nicht um die Ecke und hängt nicht
halb daneben), ein Klick darauf nimmt sie weg. Der Dialog bleibt als
zweiter, genauer Weg und sagt jetzt oben, dass es auf dem Plan schneller
geht.

**Geändert** `panel-markup.js` (`openingHandlesHtml`, Hinweistexte),
`panel-styles.js` (`.opening-grip`, Zeiger im Öffnungsmodus),
`spatial-hub-panel.js` (`_opening`-Modus, `_wallNear`, `_placeOpening`,
`_openingWidth`, `_openingsOf`, Drag-Modus `opening`, Klick-zum-Entfernen,
Werkzeugknöpfe, Hinweiszeile). Tür- und Ecken-Modus schliessen einander
aus, und im Öffnungsmodus liegen keine acht Grössengriffe mehr über den
Wänden, die jeden Klick abfangen würden.

**Geprüft** 360 Node-Tests, 316 Python-Tests grün, darunter sieben neue:
Setzen per Zeigen, Danebenzeigen setzt nichts, Breite hängt an der
Wandlänge, Griff statt Grössengriffe, Ziehen bleibt auf der Wand, Tippen
entfernt, Tür und Ecke schliessen einander aus.

## b79b4b0 — Eine Tür verschwindet nicht unter dem Finger

**Gefunden** „Wegnehmen: einmal drauftippen, ohne zu ziehen — ist doch doof,
wenn dann muss eine Frage aufgehen, oder ein Entfernen-Symbol, das man
bestätigen muss!"

**Ursache** Stimmt: ein Antippen ist keine Entscheidung. Auf dem Telefon
tippt man neben einen Griff von dreizehn Pixeln öfter als darauf — und
dann war die Tür weg, ohne dass jemand das gesagt hätte.

**Behoben** Zwei Schritte, der zweite sichtbar. Antippen wählt die Öffnung
aus (roter Ring), erst das rote **×** an ihrer Ecke nimmt sie weg —
dasselbe Kreuz, dieselbe Stelle und dieselbe Farbe wie beim Entfernen einer
Ecke. Nochmal antippen wählt sie wieder ab. Auf dem Desktop erscheint das
Kreuz auch beim Überfahren.

**Geändert** `panel-markup.js` (`openingHandlesHtml` zeichnet Kreuz und
Auswahl), `panel-styles.js` (`.opening-drop`, `.opening-grip.on`),
`spatial-hub-panel.js` (`_openingPick`, Antippen wählt statt zu löschen,
`data-opening-drop`-Handler, Kreuz startet kein Ziehen, Setzen feuert nicht
auf einem Griff, Hinweistext).

**Geprüft** 361 Node-Tests, 316 Python-Tests grün, zwei umgeschriebene bzw.
neue: Antippen wählt aus und schreibt nichts, das Kreuz nimmt die richtige
Öffnung weg.

## 8672edd — Der Plan ist der Arbeitsplatz, nicht ein Bild darin

**Gefunden** „Der Editor ist immer noch in Karten, er soll immer das
gesamte Frame ausfüllen, keine Ränder, nirgendwo! Auch ein Vollbildmodus
muss möglich sein, gerade auf dem Smartphone."

**Ursache** Der Ausschnitt bekam das Seitenverhältnis der Zeichnung
(`aspect-ratio:--frame-aspect`), `_sizeFrame` rechnete die knappere Achse
durch, dazu `max-width:1280px`, `margin-inline:auto`, runde Ecken und
Schatten. Das ist ein Rahmen um ein Bild — für einen Arbeitsplatz falsch:
alles, was im Fenster daneben übrig blieb, blieb leer.

**Behoben** Der Ausschnitt nimmt beide Achsen ganz (`main` und
`.viewport` auf `flex:1 1 auto`, `_sizeFrame` setzt Breite und Höhe des
verfügbaren Platzes). Eingepasst wird der Plan *darin* — das konnte
`_fitToScreen` schon. Keine Kartenecken, kein Schatten, keine
Seitenränder; was neben der Zeichnung übrig bleibt, bekommt dieselbe
Fläche wie die Bühne. Dazu ein echter Vollbildmodus: Knopf neben dem Zoom,
`requestFullscreen()` auf dem Panel selbst (nicht dem Dokument, damit die
HA-Seitenleiste mit verschwindet), `fullscreenchange` hat das letzte Wort
über Knopf und Symbol.

**Geändert** `panel-styles.js` (`.viewport`, `.stage`, `main`,
`.app.fullscreen`, flaches Fenster), `spatial-hub-panel.js`
(`_sizeFrame`, `_fullscreen`, `_toggleFullscreen`, `_canFullscreen`,
`_host`, `_onFullscreenChange`, Listener an/ab, Knopf, Shell-Klasse).

**Geprüft** 365 Node-Tests, 316 Python-Tests grün. Drei alte Tests, die
genau den Kartenrahmen festschrieben, sind auf den neuen Vertrag
umgeschrieben; vier neue: kein Kartenrand mehr, Knopf vorhanden, Browser
hat das letzte Wort, Vollbild ist randlos. Screenshot geprüft: der
Grundriss steht von Kante zu Kante.
