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

---

> Die folgenden zwölf Einträge sind ohne Git entstanden, in einer zweiten
> Arbeitskopie. Es gibt nur ihren Endstand, keine Zwischenstände — sie sind
> deshalb zusammen als ein Commit (`266836f`) in die Historie gekommen und tragen
> alle diesen einen Hash.

## 266836f — Wer nicht weiß, wo er ist, darf sagen, wonach er nah ist

**Gefunden** „kannst du bitte das bluetooth teil so bauen, das es die
Entfernungen auf der Karte in die Berechnung der Signalstärke einbaut, um
den genauen Ort zu lokalisieren?"

**Ursache** Der Provider-Vertrag ist einseitig, und das ist gut so: Ein
Adapter erfährt nie, wohin der Nutzer einen Knoten gezogen hat. Genau das
bräuchte er aber, um zwischen zwei Empfängern zu rechnen. Übrig blieben
drei schlechte Wege — Koordinaten ein zweites Mal im Adapter pflegen, dem
Adapter die Geometrie durchreichen, oder es lassen.

**Behoben** Ein vierter: Der Knoten sagt die *Beziehung*, der Hub löst die
*Geometrie* auf. Neues Feld `anchors` — eine Liste aus `{id, weight}` — und
`discovery.async_resolve_anchors()` setzt den Knoten auf den gewichteten
Schwerpunkt seiner Anker, dort wo sie tatsächlich liegen.

Gewichte sind relativ und einheitenlos; verglichen wird nur innerhalb einer
Liste. Damit nennt der Mechanismus weder ein Funkprotokoll noch eine
Integration: Signalstärke, Linkqualität, Durchsatz und Hop-Zahl passen
gleich gut hinein. Der Hub rechnet reine Geometrie und weiß nicht, dass es
Funk war.

Schwerpunkt und nicht Kreisschnitt: Bei drei verrauschten Radien schneiden
sich die Kreise oft gar nicht, und eine Ausgleichsrechnung wirft die
Antwort dann bei vier dB Änderung durchs halbe Haus.

Drei Regeln, in dieser Reihenfolge: Eine Position vom Nutzer schlägt Anker
immer. Anker lösen sich nur gegen Knoten auf, die selbst eine Position
haben — ein geankerter Knoten ist kein gültiger Anker, damit sind Zyklen
ausgeschlossen. Löst sich keiner auf, behält der Knoten seine Platzierung.

**Geändert** `models.py` (`Anchor`, `MAX_ANCHORS = 16`, `Node.anchors` in
`from_dict`/`as_dict`), `discovery.py` (`async_resolve_anchors`),
`hub.py` (Aufruf nach `_apply_node_layout`, weil erst dort die
Nutzeranordnung steht), `registry.py` (Anker-IDs werden mit-namespaced),
`const.py` (`CURRENT_SDK_VERSION` 4 → 5), `sdk/spatial_hub_provider.py`
(`node(anchors=…)`, neuer `anchor()`-Builder, `SDK_VERSION` 5) und
`sdk/spatial_hub_conformance.py`. Specification 1.0 → **1.1** mit neuem
Kapitel `§ Anchor`; `tests/test_specification.py` kennt das Kapitel.

**Geprüft** Ende zu Ende gegen eine Nachbildung: Ein Tag bei −62 dBm
(Empfänger @ 0.20/0.20) und −75 dBm (@ 0.80/0.60) landet auf
(0.34, 0.29) — 77 % Richtung des lauteren, wie erwartet. Selbst gezogen
gewinnt die Nutzerposition und die Anker schweigen. Gewicht 0, negativ,
`inf`, unlesbar sowie leere ID werden verworfen; Kappung greift bei 16 von
50. Die Prüfungen aus `test_specification.py` (elf Kapitel, Header-Versionen,
Node-Felder, Außenrand) und `test_community.py`
(`test_the_directory_stays_documentation`) sind mit ihrer eigenen Logik
nachgestellt und grün — nach Abzug der Prosa steht keines der Wörter
`rssi`, `lqi`, `dbm`, `bluetooth`, `zigbee`, `powerline`, `esphome`,
`thread`, `matter` im Hub-Kern.

**Nicht geprüft** Die Suite selbst lief nicht: In dieser Umgebung sind
weder `pytest` noch `homeassistant` installiert. Node-Tests und die
übrigen Python-Tests stehen aus, ebenso jede Prüfung gegen eine laufende
Instanz. Der Renderer ist unverändert — der Hub liefert eine gewöhnliche
`position`, das Panel zeichnet sie also schon; ein Unschärfe-Hof aus
`metadata.anchor_spread` ist **nicht** gebaut.

---

## 266836f — Einpassen ist keine Zoomstufe, die man verbieten darf

**Gefunden** „in der Sandwichansicht wird der Browser so groß, dass es
nicht ins Bild passt — nur im Haus-Modus, bei den anderen haben wir das
schon gefixt."

**Ursache** `_fitToScreen` rechnet den nötigen Faktor aus und klemmte ihn
dann auf `ZOOM.min = 0.4`. Das Haus ist hochkant: vier Etagen ergeben
912 × 1630, also Seitenverhältnis 0,56. Nachgerechnet für echte
Fenstergrößen brauchte es 0,24 bis 0,35 — und bekam 0,4. Auf 1280 × 620
stand die Zeichnung damit anderthalbmal zu groß im Fenster.

Auf dem Telefon fiel es nie auf: dort ist die Zeichnung schmal, das
Einpassen landet bei 0,9 und lief nie gegen die Grenze. Die Einzeletage
(Seitenverhältnis 1,6) ebenso wenig — deshalb war nur die Hausansicht
betroffen.

`ZOOM.min` soll den Nutzer davon abhalten, den Grundriss zu einem Punkt
zu schrumpfen. Auf ein berechnetes Einpassen angewandt, misst dieselbe
Zahl nicht mehr die Lesbarkeit, sondern erzwingt einen Ausschnitt.

**Behoben** `_fitToScreen` klemmt nur noch nach oben und merkt sich das
Ergebnis als `_fitZoom`. Neu ist `_zoomFloor` — die kleinere von
`ZOOM.min` und dem eingepassten Wert —, und daran hängen sowohl `_zoomBy`
als auch das Pinch-Zoom. Damit bleibt die Schutzgrenze überall dort
stehen, wo sie bisher wirkte, und gibt genau dort nach, wo sie die
angeforderte Ansicht verboten hat. Wer hineinzoomt, kommt auch wieder
ganz heraus.

**Geändert** `www/spatial-hub-panel.js`: `_fitToScreen`, `_zoomBy`,
`_onTouchMove`, neuer Getter `_zoomFloor`.

**Geprüft** Nachgerechnet für 1920×900, 1600×780, 1440×700, 1280×620,
1100×560, 800×520 und 390×700: vorher passte die Hausansicht auf keiner
Desktop-Größe, jetzt auf allen. Die Einzeletage ist an jeder Größe
unverändert, weil ihr Einpassfaktor überall über 0,4 liegt; auf dem
Telefon bleibt der Boden 0,4.

**Nicht geprüft** Kein Syntaxlauf über die Datei — in dieser Umgebung ist
keine JavaScript-Laufzeit installiert (weder Node noch Deno). Ebenso
ungeprüft im Browser: dass das Fenster nach dem Einpassen auch wirklich
zentriert steht.

---

## 266836f — Die Seite gehört dem Nutzer, nicht der Reiterleiste

**Gefunden** „wenn die Legende ausgeklappt ist, geht das Bild random an
den Anfang hoch, ohne dass man was anklicken kann; fällt aber nur im Haus
auf, da man dort runterscrollen muss, um die Legende zu sehen."

**Ursache** `_revealCurrentTab()` läuft bei jedem Render und rief
`tab.scrollIntoView({ block: "nearest", inline: "nearest" })`. Das schiebt
**jeden** scrollbaren Vorfahren, die Seite eingeschlossen — `block` ist
genau die Achse, die dem Nutzer gehört.

Gemeint war nie die Seite. Die Absicht steht im Docstring der Funktion:
Die Reiterleiste ist eine scrollende Zeile, und der gewählte Reiter soll
darin sichtbar bleiben. Das ist die *waagerechte* Achse, und `.tabs` ist
mit `overflow-x:auto` selbst das scrollende Element.

Warum es nur im Hausmodus auffiel: Dort ist die Zeichnung hoch und die
Legende liegt unter der Falz. Man scrollt hinunter, irgendein Provider
meldet neue Daten, es wird neu gezeichnet — und die Seite springt zurück.
„Random" ist es, weil der Takt von den Providern kommt und nicht von einer
Eingabe. Mit fünf frisch installierten Adaptern, die alle 30 bis 60
Sekunden melden, entsprechend häufig.

**Behoben** Die Leiste wird selbst geschoben: `strip.scrollLeft` wird auf
die linke oder rechte Kante des Reiters gesetzt, und nur dann, wenn er
wirklich außerhalb liegt. Kein `scrollIntoView` mehr, damit kein
Vorfahre mehr mitscrollen kann.

**Geändert** `www/spatial-hub-panel.js`: `_revealCurrentTab`.

**Geprüft** 366 Node-Tests grün. Der alte Test schrieb
`{block:"nearest", inline:"nearest"}` als Vertrag fest und ist auf den
neuen umgeschrieben: rechts draußen schiebt die Leiste genau so weit, dass
der Reiter hineinpasst, links draußen an seine linke Kante, und ein schon
sichtbarer Reiter bewegt gar nichts. Dazu ein neuer Test, der den
eigentlichen Fehler bewacht — `scrollIntoView` wird nicht mehr gerufen,
und im gesamten Renderer steht kein `scrollIntoView({ block: …` mehr.

**Nicht geprüft** Im Browser gegen eine laufende Instanz.

---

## 266836f — Die Wolken kleben ans Dach, statt darüber zu schweben

**Gefunden** „da ist viel zu viel Abstand zu den Wolken, die Wolken
sollten direkt über dem obersten Geschoss sein." Dazu die ältere
Vorgabe: „Die Wolken sollten sehr flach sein, die Icons können dort ja
nebeneinander sein. Das Haus sollte 65 % bekommen, Wolken 20."

**Ursache** Zwei Abstände addierten sich, ohne dass einer davon davon
wusste. Eine Wolkenebene bekam erstens einen ganzen Etagenplatz im
Stapel (`index * gapOf(depth)`) und wurde zweitens aus diesem Platz
heraus noch einmal nach oben gehoben (`planeLift` = eine halbe
Etagentiefe plus 130 Einheiten). Zwischen Dachkante und Wolkenkante lagen
damit rund 345 Einheiten Nichts — mehr als ein ganzes Stockwerk tief ist.

Und sie war so tief wie ein Stockwerk. Eine Ebene, die dieselbe Fläche,
dieselbe Flucht und dieselbe Tiefe hat wie ein Geschoss, *ist* im Bild
ein Geschoss — nur ohne Wände.

Beides ließ sich mit der alten Rechnung nicht beheben: `index * gap`
setzt voraus, dass jede Ebene gleich tief ist und jeder Abstand gleich
groß. Sobald eine Ebene flacher wird, müssen Abstände sich aufsummieren
statt sich zu multiplizieren.

**Behoben** Neu `rowsOf(floors, depth)` in `panel-geometry.js`: es legt
jede Ebene einzeln ab und liefert `[{ top, depth }]` plus die Bildhöhe.
Eine Wolkenebene ist `CLOUD_FLAT` = 0,26 einer Stockwerkstiefe tief, und
über dem Dach steht `SKY_AIR` = eine halbe Stockwerkstiefe Luft — mehr
als zwischen zwei Geschossen, damit sie nicht als Speicher gelesen wird,
aber keine leere Etage mehr.

Die 65 % sind eine **Untergrenze**, keine Zielgröße, und funktionieren
wie `HOUSE_SHARE` in der Breite: Reicht der Anteil des Hauses nicht, wird
nicht das Haus größer gezeichnet — es ist so tief, wie sein Grundriss es
macht —, sondern alles andere rückt zusammen: Ränder, Luft und die
Wolkenebenen. Ein Haus mit sechs Stockwerken liegt ohnehin bei 66,8 % und
wird nicht angefasst.

Dazu die Wolke selbst: Sie wurde in ihren Kasten *gezogen*
(`preserveAspectRatio` gab es hier nie, die Matrix bildete 100×60 auf die
Kastenkanten ab). Auf einer flachen Ebene wäre daraus ein Streifen von
sieben zu eins geworden — ein Fleck, kein Zeichen. Jetzt behält sie ihr
Verhältnis und steht mittig in dem, was ihr gehört; mehrere nebeneinander
sind damit mehrere Wolken und nicht eine lange.

**Geändert** `www/panel-geometry.js`: `planeLift` und `skyOf` entfallen,
neu `rowsOf`, `CLOUD_FLAT`, `SKY_AIR`, `STACK_HOUSE_SHARE`;
`projectOnto` und `stackHeight` rechnen darüber.
`www/panel-markup.js`: die Wolkenmatrix passt sich ein, statt zu ziehen.
`www/spatial-hub-panel.js`: `_planeLift` entfällt (war ohnehin ungenutzt).

**Geprüft** 368 Node-Tests grün. Zwei alte Tests schrieben genau das
fest, was gemeldet wurde — „nur der Himmel schwebt" (`planeLift > 0`) und
„die Wolken schweben frei über dem Dach" (mehr als 300 Einheiten
Abstand); beide sind auf den neuen Vertrag umgeschrieben und messen jetzt
von Kante zu Kante statt von Mitte zu Mitte. Neu dazu: die Wolkenebene
ist weniger als halb so tief wie ein Stockwerk, die Luft über dem Dach
ist größer als zwischen zwei Geschossen und kleiner als ein Stockwerk,
das Haus bekommt bei 1, 2, 3 und 6 Stockwerken mindestens 65 % der
Bildhöhe, und die Wolkenmatrix ist in beiden Achsen gleich skaliert.

Am Testhaus (Keller, EG, OG, virtuelle Ebene) nachgerechnet: Bildhöhe
1154 statt vorher 1630, Haus 65,0 %, Wolkenebene samt Luft darunter
14,0 % — unter der Obergrenze von 20 %.

**Nicht geprüft** Im Browser gegen eine laufende Instanz. Das gerenderte
HTML ist aus dem echten Panel erzeugt und angesehen worden, aber nicht in
Home Assistant selbst.

---

## 266836f — Ein Spalt zwischen den Etagen, keine leere Etage

**Gefunden** Nachgefasst zum Eintrag darüber: „die Etagen viel näher
zusammen, es sollten zwischen den Etagen maximal 30 Pixel Luft sein! Die
Wolken sollen nicht so winzig sein, aber halt flach bleiben — flache
Wolken, die nicht 1/5 vom Bild einnehmen."

**Ursache** Zwei Sachen, die der erste Durchgang nicht getroffen hat.

Erstens stand der Etagenabstand als **Ganghöhe** in `STACK.gap` — 340,
also Etagentiefe *plus* Zwischenraum in einer Zahl. Wer sie las, musste
erst 250 abziehen, um zu wissen, wovon die Rede war, und die 90 Einheiten,
die dabei herauskamen, hat nie jemand als Größe angesehen und beurteilt.
Genau deshalb standen sie so lange auf dem Dreifachen dessen, was eine
gesprengte Axonometrie zeigt.

Zweitens war die Wolke **zu klein geraten, weil sie richtig eingepasst
wurde**. Der Eintrag darüber hat sie streng verhältnistreu in ihren
Kasten gelegt, damit sie auf der flachen Ebene kein Streifen wird. Auf
einer Ebene von einem Viertel Stockwerkstiefe heißt verhältnistreu aber:
so hoch wie der flache Kasten und nur ein Drittel so breit — die Wolke
verliert sich in der Fläche, die ihr gehört. Eine richtige Regel, die den
falschen Fall trifft.

**Behoben** `STACK.gap` wird zu `STACK.air` = **30**: der Zwischenraum
selbst, nicht seine Summe mit etwas anderem. `gapOf` entfällt damit.
Über dem Dach steht `SKY_AIR` = das Doppelte davon — der Spalt im Stapel
sagt „noch dasselbe Haus", und das soll über dem Dach nicht stehen.

Die Wolkenebene wird von 0,26 auf **0,4** einer Stockwerkstiefe angehoben:
deutlich flacher als ein Geschoss, aber wieder eine Fläche, auf der etwas
liegen kann. Und die Wolke darf ihren Kasten wieder ausnutzen — bis zum
`STRETCH` = 2,5-fachen ihres Vorlagenverhältnisses. Eine Grenze statt
einer Regel: kein Streifen von sieben zu eins, aber auch kein Fleck in
der Ecke.

Dazu neu `STACK_SKY_SHARE` = 0,2 als **Obergrenze** für die Wolkenzone.
Sie ist nötig, weil die 65 % des Hauses und das Fünftel der Wolken nicht
dasselbe sagen: Ein Bungalow unter einer Wolkenebene erfüllt die 65 %
mühelos, und die Wolke belegte trotzdem 21,1 % — es ist ja nichts sonst
da, was Platz bräuchte. Die beiden Zusagen streiten nicht miteinander:
Wolken schmaler zu machen hebt den Anteil des Hauses, die zweite kann die
erste also nicht kaputtmachen.

**Geändert** `www/panel-geometry.js`: `STACK.gap` → `STACK.air`, `gapOf`
entfällt, `CLOUD_FLAT` 0,26 → 0,4, `SKY_AIR` 0,5 (Stockwerkstiefen) → 2
(Etagenabstände), neu `STACK_SKY_SHARE`; `rowsOf` trennt Wolkenzone von
Rand und hält beide Grenzen. `www/panel-markup.js`: die Wolkenmatrix
begrenzt die Verzerrung, statt sie zu verbieten.

**Geprüft** 369 Node-Tests grün. Der Test „many storeys get more drawing"
verglich den Etagenschritt mit einer hingeschriebenen 300, obwohl ein
Stockwerk 250 tief ist — er misst die Tiefe jetzt selbst und prüft
zusätzlich die 30 als Obergrenze. Der Wolkentest fordert nicht mehr
strenge Verhältnistreue, sondern beide Grenzen: höchstens 2,5-fach
gezogen, aber mehr als 1,2-fach, sonst lässt sie ihren Kasten leer. Neu
dazu, dass die Wolkenzone bei 1, 2, 3 und 6 Stockwerken unter einem
Fünftel bleibt.

Nachgerechnet über die Hausgrößen (je mit einer Wolkenebene):

| Stockwerke | Bildhöhe | Haus | Wolkenzone | Luft zwischen Etagen |
|---|---|---|---|---|
| 1 | 379 | 65,9 % | 20,0 % | — |
| 2 | 769 | 65,0 % | 19,0 % | 27,4 |
| 3 | 1075 | 69,8 % | 14,9 % | 30,0 |
| 4 | 1355 | 73,8 % | 11,8 % | 30,0 |
| 6 | 1915 | 78,3 % | 8,4 % | 30,0 |

Am Testhaus: Bildhöhe 1075 statt 1154 im Eintrag darüber und 1630 vorher.

**Nicht geprüft** Im Browser gegen eine laufende Instanz.

---

## 266836f — „Ohne Etage" ist kein Stockwerk

**Gefunden** Letzter offener Punkt der Liste: „‚ohne Ebene' sollte kein
Stockwerk sein, dass wir ein Zimmer angezeigt wird!"

**Ursache** Der Hub sammelt Bereiche ohne Etage auf einer eigenen Etage
`_unassigned` und markiert sie (`unassigned: true`) — richtig so, das ist
die einzige Stelle, an der sie überhaupt sichtbar werden. Der Renderer hat
sie dann aber ans Ende des Stapels gestellt, und dort war sie eine Aussage
über das Haus: ein Geschoss unter dem Keller, mit Bodenplatte, Außenwand
und Etagennamen, in dem ein Zimmer liegt. „Ohne Etage" heißt aber, dass
niemand weiß, wo der Raum hingehört — das ist keine Antwort auf die Frage,
wie das Haus aussieht.

**Behoben** `_stackFloors` lässt sie weg. Damit verschwinden auch ihre
Geräte aus der Zeichnung — `_visibleNodes` zeigt im Haus nur, was auf
einer gezeigten Etage steht.

Und genau das wäre der schlimmere Fehler gewesen: weder auf dem Plan noch
darunter, sondern weg. Deshalb neu `_homelessNodes` — „alles, was in
*dieser* Ansicht keinen Platz hat". Zwei Sorten in einer Ablage: Geräte
ganz ohne Etage, und im Haus zusätzlich Geräte auf einer Etage, die die
Zeichnung nicht zeigt. In der Einzelansicht gilt nur die erste Sorte; dort
*ist* die gezeigte Etage die Antwort, und was auf einer anderen steht, ist
nicht heimatlos, sondern woanders.

Verloren geht nichts: Die Etage behält ihren eigenen Reiter, in der
Einzelansicht steht der Hinweis, wo man es geradezieht (in Home Assistant,
nicht hier), und die Geräte stehen in der Ablage.

**Geändert** `www/spatial-hub-panel.js`: `_stackFloors`, neu
`_homelessNodes`, `_trayHtml` nimmt es. `docs/SPECIFICATION.md`: neuer
normativer Satz im Kapitel *Sandwich*.

**Geprüft** 372 Node-Tests grün. Der Test „the storey for roomless areas
stays at the bottom of the stack" hielt genau das Gegenteil fest und ist
ersetzt: die Etage ist nicht im Stapel, ihr Name steht nicht in der
Zeichnung, und sie ist trotzdem noch in `_floors` — verschwunden wäre
schlimmer als falsch einsortiert. Dazu neu, dass ihre Geräte in der
Ablage landen und in der Einzelansicht *nicht*.

**Nicht geprüft** Im Browser gegen eine laufende Instanz.

---

## 266836f — Ein Bild rechnet den Rahmen einmal aus, nicht 1191-mal

**Gefunden** Beim Durchsehen nach totem Code und Optimierungspotenzial,
nicht durch eine Beschwerde. Gemessen an einem Haus mit drei Stockwerken,
18 Räumen, 60 Geräten und einer Wolkenebene.

**Ursache** `_frame` und `_widestFloor` sind Getter, und `_widestFloor`
ruft `frameOf` für **jede** Etage auf, was wiederum **jeden** Bereich
liest. `_project` fragt beide — je Punkt. Gezählt je Bild:

| Getter | Aufrufe | Zeit |
|---|---|---|
| `_widestFloor` | 1191 | 11,5 ms |
| `_frame` | 795 | 11,1 ms |
| `_stackDepth` | 396 | 9,4 ms |
| `_nameGutter` | 396 | 1,2 ms |

(Die Zeiten überlappen sich — `_frame` ruft `_widestFloor`, `_stackDepth`
ruft beide.) Alle 1191 Aufrufe liefern dasselbe: Die Frage „wie weit
reicht das Haus" hat während eines Bildes genau eine Antwort.

Dazu kam eine Regression aus dem Eintrag über den Wolken: `projectOnto`
rief seit `rowsOf` den ganzen Stapel je Punkt durch. Bei 395 Projektionen
je Bild sind das nur 0,3 ms — gemessen, nicht geschätzt —, aber es ist
Arbeit, die niemand braucht.

**Behoben** Ein Platz, der genau so lange gilt, wie gezeichnet wird:
`_drawing(make)` öffnet ihn, `_once(key, make)` benutzt ihn, `_stackHtml`
und `_stageHtml` sind Hüllen um `_stackBody`/`_stageBody`.

Bewusst **kein** Zwischenspeicher über die Zeit hinweg. Wer einen Garten
nach hinten zieht, ändert genau die Zahl, die dort stünde — ein Wert, der
ein Bild überlebt, wäre beim Ziehen einen Zug hinterher, und das ist ein
schlimmerer Fehler als eine langsame Zeichnung. Nachgesehen, dass in
`_stackBody` und `_stageBody` keine einzige Zuweisung an `this._…` steht:
Zeichnen ändert nichts, also kann der Platz nicht veralten.

`stackRows` in der Geometrie merkt sich zusätzlich den letzten Stapel —
verglichen wird die Liste selbst und nicht ihr Inhalt, weil ein tiefer
Vergleich je Punkt teurer wäre als die Rechnung.

**Geändert** `www/spatial-hub-panel.js`: neu `_drawing`, `_once`,
`_stackBody`, `_stageBody`; `_frame`, `_widestFloor`, `_stackFloors`,
`_stackDepth`, `_nameGutter` gehen durch den Platz.
`www/panel-geometry.js`: neu `stackRows` und `ONE_PLANE`.
`www/panel-plan.js`: `otherEnd` entfernt — exportiert, nirgends benutzt,
das einzige wirklich tote Stück im ganzen Frontend.

**Geprüft** 372 Node-Tests grün. Neu zwei Tests, die beide Richtungen
festhalten: `_stackHtml()` liefert Zeichen für Zeichen dasselbe wie
`_stackBody()` (dieselbe Zeichnung ohne Platz), und ein Bereich, der
zwischen zwei Abfragen verschoben wird, vergrößert den Rahmen sofort.

**Zeit je Bild: 22,8 ms → 6,3 ms.** Ausgabe unverändert (152 884 Zeichen),
`_widestFloor` von 1191 auf 2 Aufrufe.

**Nicht geprüft** Im Browser gegen eine laufende Instanz. Die Messung
läuft unter Node ohne DOM; im Browser kommt das Einhängen des Markups
hinzu, das hier fehlt.

---

## 266836f — Der Rahmen misst den Körper, aber der Körper hat keine Höhe

**Gefunden** „Die 3D-Ansicht: der Frame, in dem der Renderer läuft, ist
einfach viel zu groß, er skaliert immer falsch! Nur die Breite passt, aber
die Legende ist immer aus dem Bild, man muss runterscrollen — aber
runterscrollen ist reinzoomen, alles für die Katz."

**Ursache** `_sizeFrame` rechnet so:

```
used = body.scrollHeight - viewport.offsetHeight
room = body.clientHeight - used
```

Das ist richtig — solange der Körper eine Höhe **hat**. Er hängt an einer
Kette aus `height:100%` (`:host` → `.app` → `.body { flex:1 }`). Steht
darüber irgendwo ein Behälter ohne feste Höhe, löst sich die Kette auf:
Der Körper ist dann so hoch wie sein Inhalt, `scrollHeight` gleich
`clientHeight` — und `room` ergibt genau die Höhe, die der Ausschnitt
schon hatte. Ein **Festpunkt**: Die Zahl bestätigt sich selbst und wird
nie kleiner.

Der Ausschnitt ist dann so hoch, wie die Zeichnung breit ist, mal ihrem
Seitenverhältnis — bei der Hausansicht rund 0,95. Auf einem 1400 Pixel
breiten Panel sind das 1330 Pixel Höhe. Deshalb passte genau die Breite
und sonst nichts, und deshalb stand die Legende unter dem Fensterrand.

Dass Runterscrollen zoomt, ist kein zweiter Fehler, sondern die Folge:
Das Rad zoomt über dem Plan (und nur dort — das ist richtig so), aber wenn
der Plan höher ist als das Fenster, ist „über dem Plan" überall.

**Behoben** Eine zweite Messung, die nicht davon abhängt, dass ein
Vorfahr eine Höhe hat: `_roomOnScreen` nimmt `window.innerHeight`, zieht
die Oberkante des Ausschnitts ab (die hängt nicht von seiner eigenen Höhe
ab) und dazu alles, was darunter stehen bleiben muss — gemessen als
Unterkante des Körpers minus Unterkante des Ausschnitts, also Hinweise,
Ablage und Legende samt Abständen. Es gilt der kleinere der beiden Werte.

Dazu als **Deckel** statt als Vorschlag: `max-height` neben `height`. Der
Ausschnitt steht mit `flex:1 1 auto` in einer Spalte, die selbst wächst —
eine gesetzte Höhe ist dort nur der Ausgangswert, und freier Platz im
Elter schiebt ihn wieder darüber hinaus.

**Geändert** `www/spatial-hub-panel.js`: `_sizeFrame`, neu
`_roomOnScreen`.

**Geprüft** 373 Node-Tests grün. Neu ein Test mit beiden Fällen an
denselben Zahlen: Bei aufgelöster Kette lieferte die alte Rechnung 1400
Pixel in einem 800 Pixel hohen Fenster, jetzt sind es 580 — genug, dass
die 120 Pixel Legende darunter noch hineinpassen. Im gesunden Fall sagen
beide Messungen dieselben 580; das Fenster ist dort nur die zweite
Meinung und ändert nichts.

**Nicht geprüft** Im Browser gegen eine laufende Instanz — und das ist
hier mehr als die übliche Einschränkung. Die Ursache ist aus dem
Quelltext hergeleitet und passt Punkt für Punkt auf das Gemeldete, aber
welcher Behälter in Home Assistant die Höhenkette aufgibt, ist nicht
nachgesehen. Die Änderung kann den Ausschnitt nur verkleinern, nie
vergrößern, und ist im gesunden Fall nachweislich wirkungslos — sie ist
damit auch dann sicher, wenn die Ursache eine andere ist.

---

## 266836f — Verbindungen, die man lesen kann

**Gefunden** „Die Verbindungslinien sehen absolut unbrauchbar aus! Das
‚Gebogen‘ der Linien funktioniert nicht richtig."

**Ursache** Vier Fehler auf einmal, und einer davon stand als Versprechen
im Kommentar der Funktion.

1. **Die Linie lag unter dem Knoten.** Sie lief von Mitte zu Mitte, und
   ein Punkt hat einen Radius — Anfang und Ende verschwanden darunter, die
   Pfeilspitze einer gerichteten Kante gleich mit.
2. **Die Woelbung war ein fester Anteil der Länge** (0,14). Quer durch den
   Grundriss holte eine Kante damit weit aus und lief durch drei fremde
   Zimmer; eine kurze blieb fast gerade. Genau verkehrt herum.
3. **Zwei Kanten desselben Paares bogen sich gleich** und lagen exakt
   übereinander. Der Kommentar dort sagte wörtlich „damit zwei Kanten
   zwischen demselben Paar unterscheidbar bleiben“ — das war nicht wahr.
4. **Die Normale wurde in Rahmenkoordinaten gebildet.** Ist die Bühne
   breiter als hoch — der Normalfall, das Haus ist 1,6 zu 1 —, steht die
   Wölbung nicht senkrecht auf der Linie, sondern schief.

Dazu in der **Hausansicht**: Dort gab es die Einstellung überhaupt nicht.
Jede Verbindung war eine Gerade, auch die zwischen zwei Stockwerken — und
gerade die schneidet quer durch alles, was dazwischen liegt. Gerichtete
Kanten hatten dort keine Pfeilspitze (der Marker stand nur in der flachen
Bühne), und eine ausgewählte Kante sah aus wie jede andere.

**Behoben** Neu `edgePath` und `lanesOf` in `panel-geometry.js` — rein,
ohne Panel, prüfbar.

`edgePath` rechnet durchgehend in dem Raum, in dem beide Achsen gleich
lang sind (`squash`), und rechnet erst das Ergebnis zurück. Damit stimmen
Senkrechte, Länge und Abstand vom Knoten — alle drei sind Aussagen über
das Bild und nicht über die Koordinaten. Die Enden werden entlang der
**Tangente** zurückgenommen, nicht geradeaus: Bei einer stark gebogenen
Kante hinge das Ende sonst neben dem Knoten. Die Wölbung ist gedeckelt
(120 Einheiten), also für kurze Kanten eine Andeutung und für lange keine
Ausfahrt.

`lanesOf` gibt jeder Kante eine Spur: eine allein bekommt 0, zwei bekommen
−½ und +½, drei bekommen −1, 0, +1. Das Vorzeichen richtet sich nach einer
festen Reihenfolge des Paares und nicht nach Quelle und Ziel —
gegenläufige Kanten zeigen in entgegengesetzte Richtungen, ihre Normalen
also auch, und ohne den Wechsel lägen A→B und B→A wieder aufeinander.

Die Hausansicht benutzt dasselbe, kennt jetzt die Einstellung, bekommt die
Pfeilspitze (`ARROW_MARKER`, einmal für beide Ansichten) und zeigt eine
ausgewählte Kante als solche. Eine Verbindung **zwischen** zwei
Stockwerken ist immer gebogen, auch wenn „gerade“ eingestellt ist: Der
Bogen läuft an den Etagen vorbei statt hindurch, und das ist die einzige
Linie, bei der die Einstellung mit der Lesbarkeit kollidiert.

**Geändert** `www/panel-geometry.js`: neu `EDGE`, `lanesOf`, `edgePath`.
`www/spatial-hub-panel.js`: `_edgeHtml` und die Kanten der Hausansicht
gehen darüber, neu `_stageSquash` und `ARROW_MARKER`.

**Geprüft** 376 Node-Tests grün. Zwei alte Tests schrieben genau das
Gemeldete fest (Endpunkte in der Knotenmitte, `<line>` statt Pfad) und
sind auf den neuen Vertrag umgeschrieben. Neu vier Tests: beide Enden
gleich weit vom Knoten weg, drei Kanten desselben Paares auf drei Wegen
und die beiden Bögen auf verschiedenen Seiten (gemessen im Bild, nicht
relativ zur Kante — sonst dreht sich mit der Gegenrichtung auch die
Seitenangabe), die Wölbung einer 4000 Einheiten langen Kante unter dem
Deckel, und die Wölbung senkrecht auf dem Schirm bei einer Bühne von 2:1.

**Nicht geprüft** Im Browser gegen eine laufende Instanz.

---

## 266836f — „Service (lokal)“: ein Ding im Raum, das keiner ist

**Gefunden** „Unter Bereiche: Raum, Garten/Außenbereich und Virtuell — wir
brauchen Virtuell Cloud und Service Lokal! Das WLAN oder ein 3D-Drucker
kann ein Gerät sein, also eine Zusammenfassung eines Raumes, die dann als
Gerät auf der Karte angezeigt wird. Wenn ich einen Raum habe, z. B.
Ender3Pro, dann soll dieser Raum als Raum im Raum einzurichten sein. Wie
auch ein Homeserver: Das ist ein so großer Bereich, der ist zwar in einem
Raum, hat aber einen eigenen Raum."

**Ursache** Der Katalog hatte drei Arten, und keine davon passte. Ein
Heimserver ist kein `virtual` — die Cloud liegt nirgends im Haus, und er
liegt an einer sehr bestimmten Stelle darin. Er ist aber auch kein
`indoor`: Ein Raum ist ein Ort, an dem man ist, und alle Regeln, die
daraus folgen, sind hier falsch. Vor allem diese — **zwei Zimmer dürfen
sich nicht überlappen**. Der Drucker steht in der Werkstatt, überlappt sie
also per Definition, und die Leitplanke im Editor hätte genau das
verhindert.

**Behoben** Vierte Art `service`. Was sie von `indoor` unterscheidet, ist
nicht Kosmetik, sondern jede einzelne Regel:

- Sie **darf** ihren Raum überlappen — das ist der Zweck. Nur aus dem Haus
  darf sie nicht, sonst stünde der Drucker im Garten.
- Sie bekommt **keine Mauer**, sondern ein Gehäuse: geschlossene Kontur,
  eine zweite Linie knapp innen, und im Stapel etwas Höhe. Mauerwerk sagt
  „hier hört der Raum auf“, und das ist bei einem Einbau die eine Aussage,
  die nicht stimmt.
- Sie wird **nach** dem Raum gezeichnet, in dem sie steht — in beiden
  Ansichten und im Stapel auch gegen die Tiefensortierung. Sonst übermalt
  der Raum sie mit seinem eigenen Boden.
- Ohne eigene Position landet sie **nicht** auf dem Zimmerraster
  (`_service_cell`): Der Hub weiß nicht, in welchem Raum sie steht, und
  ein Rasterplatz wäre eine Behauptung, die den Zimmern Fläche wegnimmt.
  Stattdessen ein kleiner Kasten in der Mitte — sichtbar als „noch nicht
  eingeordnet“, und einen Zug von richtig.

Die Zusammenfassung, um die es geht, fällt dabei von selbst ab:
`_areaAt` nimmt schon immer den **kleinsten** Bereich, der einen Punkt
enthält. Ein Gerät, das auf den Drucker gezogen wird, landet damit beim
Drucker und nicht im Zimmer darum.

Und die beiden Namen heißen jetzt, was sie sind: **Service (lokal)** und
**Virtuell (Cloud)**.

**Geändert** `const.py` (`AreaKind.SERVICE`, Aliasse), `hub.py`
(`_resolve_area_kinds` lässt sie in Ruhe und markiert sie),
`discovery.py` (`_service_cell`), `www/panel-geometry.js` (`AREA_KIND`,
`roomFits`), `www/panel-markup.js` (Gehäuse statt Mauer),
`www/panel-styles.js`, `www/spatial-hub-panel.js` (Auswahl, Kontextmenü,
Zeichenreihenfolge), `docs/SPECIFICATION.md` § Area Type.

**Geprüft** 381 Node-Tests grün, davon fünf neue: der Drucker darf in
seine Werkstatt und nicht in den Garten, zwei Zimmer dürfen sich weiterhin
nicht überlappen, er wird in beiden Ansichten nach dem Raum gezeichnet, er
bekommt Gehäuse statt Mauer (und das Zimmer daneben weiterhin seine
Mauer), ein Punkt auf ihm gehört ihm, und die Auswahl nennt beide Arten
beim neuen Namen.

**Nicht geprüft** Die Python-Tests — hier ist kein `pytest` und kein
`homeassistant` installiert. Die Zusicherungen von
`tests/test_specification.py` habe ich von Hand nachgerechnet: Alle vier
Arten stehen im Kapitel, die Tabelle verspricht keine fünfte, und kein
Alias verdeckt eine echte Art. Ebenso ungeprüft: im Browser gegen eine
laufende Instanz.

---

## 266836f — Eine Sekunde verweilen, und das Gerät sagt, was es misst

**Gefunden** „Wichtig wäre mir, wenn man mit der Maus über ein Icon
hovert und dort 1 Sekunde verweilt, dass man die Hauptentität angezeigt
bekommt — bei einem TPMS-Sensor Luftdruck und Temperatur, bei einem
HK-Ventil die Raumtemperatur und die eingestellte Temperatur."

**Ursache** Die Daten waren da (`entities` am Node), aber unbrauchbar:
Jeder Eintrag trug nur `entity_id`, `name` und `state`. Ohne Einheit und
Messgröße ist `"2.4"` eine Zahl und keine Angabe — daraus lässt sich weder
`2,4 bar` machen noch entscheiden, ob dieser Wert oder der daneben der
interessantere ist. Und bei einem Heizkörper steht im `state` ohnehin nur
`heat`; die beiden Zahlen, um die es geht, stehen in den Attributen.

**Behoben** Der Hub liefert je Entität zusätzlich `unit` und
`device_class`, und bei `climate` die beiden Temperaturen als `current`
und `target`. Das ist keine Kenntnis einer Integration: `climate` ist eine
Domäne von Home Assistant, und jedes Ventil jedes Herstellers meldet es so.

Die Auswahl trifft der Renderer, und zwar nach **`device_class`** und
niemals nach einem Namen. `READING_RANK` ist eine Aussage darüber, wofür
man ein Gerät ansieht: was es *misst*, bevor was es *über sich selbst*
meldet. Niemand fährt mit der Maus über einen Reifendrucksensor, um die
Batterie zu sehen. Ein Renderer, der auf `"tpms"` prüfte, wäre dieselbe
Regelverletzung wie ein Hub, der eine Integration kennt — eine Ebene
tiefer.

Die Sekunde ist **Verweilen und nicht Überfahren**: Ein Tooltip, der beim
Durchwischen aufgeht, ist ein Flackern. Ein Ruck von weniger als sechs
Pixeln setzt die Sekunde *nicht* zurück, sonst geht sie bei zittriger Hand
nie zu Ende. Auf dem Telefon gibt es das nicht — ein Finger, der eine
Sekunde liegen bleibt, meint „gedrückt halten", und das ist vergeben.

Das Kärtchen wird **eingehängt, nicht gerendert**. Ein `_render()` für
einen Tooltip baut den ganzen Grundriss neu auf, während die Maus darauf
steht: Der Knoten unter dem Zeiger wäre ein anderes Element, und das
Kärtchen ginge im selben Moment wieder zu, in dem es aufgeht. Nach einem
echten Render wird es wieder hereingesetzt, damit ein Provider, der im
Hintergrund meldet, niemandem den Tooltip wegnimmt.

**Geändert** `discovery.py` (`_reading_of`), `www/panel-markup.js`
(`READING_RANK`, `readingsOf`, `readingText`, `hoverCardHtml`),
`www/spatial-hub-panel.js` (`_onPeekMove`, `_openPeek`, `_closePeek`,
`_renderPeek`, `_nodeUnder`), `www/panel-styles.js`,
`docs/SPECIFICATION.md` § Node.

**Geprüft** 389 Node-Tests grün, davon sechs neue: der Reifendrucksensor
zeigt Druck vor Batterie und die Firmware gar nicht, das Ventil zeigt Soll
und Ist statt `heat`, `23.500000000000004` wird zu `23,5 °C`, ein Gerät
ohne Messwerte bekommt kein leeres Kärtchen, zwei Pixel Zittern setzen die
Sekunde nicht zurück, und auf dem Telefon passiert gar nichts.

---

## 266836f — Strichstärke 1…15, und eine Legende, die die Linien erklärt

**Gefunden** „Man muss auch die Verbindungsliniendicke von 1 Pixel bis 15
Pixel einstellen können, und in der Legende sollte auch irgendwas stehen,
wie die Linien was zu bedeuten haben."

**Ursache** Die Stärke stand als `edge.width || 2` im Markup — eine
Konstante mitten in einem Template, ohne Einstellung. Und die Legende
erklärte Ebenen und Provider, also *wer* zeichnet. Was gezeichnet wird,
stand nirgends: Eine Verbindung trägt vier Aussagen (Farbe, Strichart,
Pfeil, Stärke), und keine davon ist selbsterklärend. Eine gestrichelte
Linie hat schon jeder für „kaputt" gehalten; sie heißt „geschätzt".

**Behoben** Neu `theme.edge_width`, 1 bis 15, mit Regler im Theme-Dialog.
Untergrenze 1 und nicht 0 — dieselbe Überlegung wie bei `house_weight`:
Eine gespeicherte Null löscht die Verbindungen aus dem Bild und lässt
einen Plan zurück, der kaputt aussieht, mit dem Regler, der es getan hat,
drei Dialoge entfernt. Geklemmt wird an drei Stellen (Websocket, Theme,
Renderer), weil ein alter gespeicherter Wert keinen der drei Wege nimmt.
Eine Kante, die ihre eigene `width` mitbringt, behält sie.

Die Legende bekommt einen Abschnitt **Verbindungen** — gezeichnet mit
demselben SVG wie im Plan und mit den Farben aus dem Theme, nicht mit
hingeschriebenen. Eine Legende, die andere Farben zeigt als die Zeichnung,
ist schlimmer als keine.

**Geändert** `theme.py`, `websocket.py`, `www/panel-geometry.js`
(`edgeWidth`), `www/spatial-hub-panel.js` (Regler, `_edgeLegendHtml`),
`www/panel-styles.js`, `docs/SPECIFICATION.md` § Theme.

**Geprüft** 389 Node-Tests grün, davon zwei neue: die Spanne hält 0 auf 1
und 99 auf 15 und einen Text auf die Voreinstellung, eine Kante mit
eigener Breite behält sie, der Regler steht mit `min=1 max=15` im Dialog,
und die Legende nennt alle vier Aussagen mit den Farben des Themes.

**Nicht geprüft** Beide Einträge: im Browser gegen eine laufende Instanz,
und die Python-Tests — hier ist kein `pytest` installiert.

## 1d260ee — Die neuen Wörter reichen bis zum Provider durch

**Gefunden** Nach dem Zusammenführen der beiden Arbeitskopien: 389
Renderer-Tests grün, aber vier rote Python-Tests.

**Ursache** Alle vier vom selben Typ — ein Begriff wurde im Hub eingeführt
und in der Spezifikation beschrieben, aber nicht bis dorthin getragen, wo
ihn jemand anderes braucht. (1) `SERVICE` fehlte im Provider-Shim
`sdk/spatial_hub_provider.py`: wer einen Drucker als eigenes Ding melden
wollte, hätte `AreaKind.SERVICE` geschrieben und einen AttributeError
bekommen. (2)+(3) Die beiden Beispiel-Integrationen trugen noch v4 des
Shims. (4) `test_the_node_fields…` las eine Tabelle zu viel: unter der
Gerätetabelle steht jetzt eine zweite — was eine *Entität* meldet — und
deren `unit`/`device_class` verlangte der Test von `Node`.

**Behoben** `SERVICE` im Shim ergänzt, samt der Begründung, warum es keine
vierte Sorte `INDOOR` ist. Beispiele mit `sdk/install.py` neu eingespielt
(v4 → v5). Die beiden Tabellen im Test getrennt — und die zweite nicht nur
ausgenommen, sondern mit einer eigenen Prüfung versehen: was das Dokument
als Messwert verspricht, muss aus `_reading_of` auch herauskommen.

**Geändert** `sdk/spatial_hub_provider.py`,
`examples/*/spatial_hub_provider.py`, `tests/test_specification.py`.

**Geprüft** 389 Node-Tests, 317 Python-Tests grün — beide Arbeitskopien
zusammen, zum ersten Mal vollständig.

## 5326dd2 — Vier Lücken zwischen dem, was dasteht, und dem, was gilt

**Gefunden** Zwei externe Reviews, ein eigener Nachgang. Alle vier Punkte
sind derselbe Fehler in vier Kleidern: irgendwo steht eine Aussage, und
irgendwo anders steht, was wirklich der Fall ist.

**1 — Testabhängigkeiten.** Sie standen im CI-Workflow und nirgends sonst.
Die CI lief, ein fremder Entwickler bekam `ModuleNotFoundError: voluptuous`
— zwei Leser sind daran gescheitert, bevor sie zur ersten Zeile Code kamen.
Neu: `requirements_test.txt`, die CI liest sie statt einer eigenen Liste,
und die README nennt beide Zeilen (`pip install -r requirements_test.txt`,
dann `pytest`).

**2 — Die Unabhängigkeitsregel war eine Absprache.** „Der Hub kennt keine
Integration" stand in README, Spezifikation und einem halben Dutzend
Kommentaren — geprüft hat es nie jemand. Neu: `tests/test_independence.py`,
auf **Code** statt auf Text. Ein Kommentar, der Powerline nennt, um die
Regel zu erklären, ist die Regel; ein `if provider == "powerline"` ist ihr
Bruch. Python über den Syntaxbaum (Kommentare und Docstrings raus,
Bezeichner und Zeichenketten rein), JavaScript über einen Scanner, der
Kommentare entfernt und Zeichenketten behält — `"zigbee"` als Literal ist
genau die Form eines Verstosses. Beide Bereiche sind heute sauber.
Dazu ein Wächter-Test, der prüft, dass die Prüfung etwas fängt — und der
schlug beim ersten Lauf sofort zu: `\b` hält den Unterstrich für ein
Wortzeichen, `zigbee_nodes` wäre durchgerutscht. Grenze sind jetzt
Buchstaben.

**3 — `STORAGE_VERSION = 1` war richtig und sah aus wie ein Versäumnis.**
Alles seit dem ersten Tag war additiv; ein alter Eintrag ohne `doors` ist
ein gültiger neuer ohne Türen. Das steht jetzt dort, wo die Zahl steht,
samt `STORAGE_MINOR_VERSION` für genau diesen Unterschied. Neu:
`storage.async_migrate`, am `Store` eingehängt und geprüft — heute ein
Durchreichen, aber vorhanden, bevor der erste echte Bruch kommt. Eine
Datei aus einer *neueren* Fassung bleibt unangetastet stehen: wer
zurückrollt, soll seine Anordnung nicht verlieren. Der `Store`-Stub in
`conftest.py` folgt jetzt der echten Signatur.

**4 — Die Roadmap führte zwei erledigte Punkte als offen.** „Die Räume
füllen das Haus nicht" (erledigt in `e90f0bc`) und „Die Raumnamen laufen
ineinander" (erledigt in `c3c9462`). Genau der Vorwurf, den dieses Projekt
einem Review gemacht hat — Dokument und Zustand auseinander —, nur bei uns.
Korrigiert, mit der Beschreibung, wie es behoben wurde. Offen bleibt ein
Punkt, und der ist wirklich offen.

**Geändert** `requirements_test.txt` (neu), `.github/workflows/tests.yml`,
`README.md`, `tests/test_independence.py` (neu), `tests/test_storage.py`
(neu), `tests/conftest.py`, `custom_components/spatial_hub/const.py`,
`custom_components/spatial_hub/storage.py`, `ROADMAP.md`.

**Geprüft** 389 Node-Tests, 324 Python-Tests grün (vorher 317 — sieben neue:
fünf Unabhängigkeit, zwei Migration).

## 82677b2 — Was ein Fremder findet, der das Kit einfach benutzt

**Gefunden** Ein externes Review, das nicht gelesen, sondern ausprobiert
hat: Installer laufen lassen, Provider gebaut, Conformance-Kit gefüttert.
Drei echte Fehler, alle drei nur so zu finden.

**1 — Das Conformance-Kit widersprach der Spezifikation.** `device_id` und
`anchors` stehen im Dokument, der SDK-Baustein bietet sie an, der Prüfstand
lehnte sie als „unknown keys" ab: ein regelkonformer Provider fiel durch
genau die Prüfung, die ihm Sicherheit geben soll. Umgekehrt liess er
`layer_id` durch — kennt weder die Spezifikation noch das Node-Modell, liest
niemand: wer es setzte, bestand und sah das Feld verschwinden.
Behoben; dazu `test_the_conformance_kit_knows_every_field_the_specification_names`,
das Dokument, Datenmodell und Prüfstand gegeneinander hält — inklusive der
Forderung, dass der Hub jedes dokumentierte Feld auch trägt.

**2 — Der Installer gab ein Schnipsel aus, das nicht läuft.** Es endete auf
`coordinator=coordinator`; wer keinen hat, bekam beim ersten Einfügen einen
`NameError`. Jetzt steht der Minimalfall dort, und die Coordinator-Zeile
daneben als das, was sie ist.

**3 — Teil-Capabilities schalteten Funktionen ab.** Der Kommentar im Shim
versprach wörtlich, dass ein vergessenes Flag nichts abschaltet — der Code
brach es, sobald überhaupt etwas angegeben wurde (`capabilities or {...}`
statt `{**inferred, **stated}`). Wer `{"nodes": True, "edges": True}`
schrieb, verlor Aktionen, Historie und Symbolsatz. Behoben, zwei Tests; mit
der alten Fassung fällt der erste um — ausprobiert.

**4 — Roadmap und README zählten verschieden.** Roadmap: zwei eigene
Provider. README: acht. Acht stimmt, und das macht das Argument stärker
statt schwächer — acht Adapter aus einer Feder beweisen, dass die API *uns*
passt. Steht jetzt an beiden Stellen, samt aktueller Zeilenzahlen
(Renderer ~11.600/6 Dateien, Hub ~4.400/13 Module).

**5 — „Pictures are coming" ist weg**, die Bilder sind da
(`docs/images/haus.png`, `etage.png`). Erzeugt aus dem echten Hub und dem
echten Renderer, also veralten sie mit dem Code statt neben ihm.

**Geändert** `sdk/spatial_hub_conformance.py`, `sdk/install.py`,
`sdk/spatial_hub_provider.py`, `examples/*/spatial_hub_provider.py`,
`tests/test_specification.py`, `tests/test_provider_shim.py`, `README.md`,
`ROADMAP.md`, `docs/images/` (neu).

**Geprüft** 389 Node-Tests, 328 Python-Tests grün (vorher 324 — vier neue).

## 191c0a9 — Die andere Hälfte des Vertrags

**Gefunden** Ein externes Review aus der Sicht eines *Renderer*-Entwicklers:
Kann man aus dem öffentlichen Vertrag heraus einen eigenen Renderer bauen,
ohne eine Zeile des mitgelieferten? Ja — aber an sechs Stellen musste er in
den Quelltext sehen, und an einer steckte ein echter Mangel.

**1 — Provider-SVG war ungesäubert.** Der Hub reichte `icon_set` unverändert
durch, der eingebaute Renderer setzt es roh ins DOM. Damit hatte die Frage
„darf ich das blind einsetzen?" keine Antwort — und ohne Antwort muss jeder
Renderer selbst säubern, in jeder Sprache neu, jeder mit eigenen Lücken.
Neu: `custom_components/spatial_hub/svg.py`, im Weg bei der Anmeldung.
Neu aufgebaut statt herausgeschnitten (nur Erlaubtes wird wieder
hingeschrieben). Erlaubt: Formen, Pfade, Text, Verläufe, Geometrie- und
Farbattribute. Nicht erlaubt: `script`, `on*`, `image`, `use`,
`foreignObject`, `style`, jede URL mit Schema. Der Angreifer ist dabei
nicht der Provider (der hat als HA-Integration ohnehin alles), sondern das,
was er unbeabsichtigt weiterreicht — ein Gerätename aus dem Netz.
Der erste Test fand sofort einen Fehler in meiner eigenen Fassung: der
`script`-Tag flog raus, sein Inhalt blieb als sichtbarer Text stehen.

**2 — `docs/RENDERER.md`** (neu), das Gegenstück zur Spezifikation.
Transport samt Fehlercodes, die einzige Ausnahme im Koordinatensystem
(`shape`/`doors` sind kastenrelativ, `shapes[].points` nicht), `z` als
Renderer-Hinweis statt als Maß, `custom_layers` als Editor-Sache, und die
Regel, an der er wirklich hängenblieb: **ein Node gehört zur Sichtbarkeit
seines Providers, nicht einer einzelnen Ebene.** Dazu vier
Konformitätsstufen (Anzeige / Grundriss / Bearbeiten / HA-eingebettet).

**3 — Eigener Fehler beim Schreiben.** Die Liste der Abonnement-Gründe habe
ich aus dem Gedächtnis notiert, und sie war falsch: der Hub sendet auch
Signalnamen und kommaverbundene Sammelgründe (`"registry,state"`). Genau
der Fehler, den ich zwei Reviews lang angekreidet habe. Drei neue Tests
halten das Dokument jetzt an der Wirklichkeit fest.

**Geändert** `custom_components/spatial_hub/svg.py` (neu),
`registry.py`, `docs/RENDERER.md` (neu), `docs/SPECIFICATION.md`,
`README.md`, `tests/test_svg.py` (neu), `tests/test_specification.py`.

**Geprüft** 389 Node-Tests, 343 Python-Tests grün (vorher 328 — fünfzehn
neue: elf SVG, drei Renderer-Vertrag, eine Registry-Zusage).

## c25fe87 — Ein Renderer, der nicht von uns ist

**Gefunden** ChatGPT hat einen eigenen Renderer gebaut — ohne den Hub zu
kennen, nur aus dem öffentlichen Modell, ohne eine Zeile aus dem Panel. Zur
Prüfung geliefert und zur Aufnahme vorgeschlagen.

**Urteil: aufnehmen.** Struktur, Sicherheit und Umfang sind sauber:
maskiert konsequent, speichert das Token nirgends, benutzt genau die zwei
Befehle des Vertrags, filtert Ausgeblendetes, kennt keine Integration beim
Namen, Knoten sind per Tastatur bedienbar. 380 Zeilen in einer Datei.

**Sein Voll-Zip NICHT übernommen** — es stammt vom Stand mit 30
Changelog-Einträgen, also ohne die Zusammenführung, die vier DX-Punkte, die
Conformance-Reparaturen, `svg.py` und `RENDERER.md`. Nur die drei neuen
Dateien wurden integriert.

**Drei Fehler, die erst beim Laufenlassen auftauchten.** Er kam mit fünf
eigenen Tests, alle grün; im ersten Bild standen trotzdem drei sichtbare
Fehler. (1) Jedes Gerät war ein weisser Kreis — der helle Ring wurde nach
dem farbigen Kern gezeichnet und deckte ihn zu. (2) „Connect to a Spatial
Hub to begin" blieb über dem fertigen Plan stehen, weil `display:grid` das
`hidden`-Attribut schlägt. (3) Die Koordinaten waren auf `0…1` geklemmt —
die Terrasse verschwand oberhalb der Zeichenfläche, ihr Licht sass an der
Oberkante mitten im Esszimmer.

Der dritte ist der wichtigste, und nicht wegen des Fehlers: `RENDERER.md`
warnt unter § Koordinaten wörtlich davor, und der Satz wurde geschrieben,
*nachdem* dieser Renderer fertig war, ohne ihn zu kennen. Dass ein
unabhängiger Entwickler genau dort hineingelaufen ist, belegt, dass der
Vertrag gebraucht wird.

**Behoben**, jede Stelle im Quelltext vermerkt; das Klemmen ersetzt durch
einen gemessenen Ausschnitt (`frameOf`). Vier neue Tests halten die
Reparaturen fest, einer davon prüft, dass die README ihre Lücken nennt.

**Neu** `examples/chatgpt_renderer/` (index.html, README),
`tests/test_chatgpt_renderer.py`, `tools/preview_renderer.mjs` (gefälschter
Socket + echtes Demo-Modell → Bild), `docs/images/chatgpt_renderer.png`.
`examples/README.md` unterscheidet jetzt beide Renderer-Beispiele.

**Geprüft** 389 Node-Tests, 353 Python-Tests grün (vorher 343). Bild aus dem
echten Demo-Modell erzeugt und angesehen.

## 174afea — Der Vertrag zeigte auf ein Feld, das es nicht gab

**Gefunden** Ein Haiku-Subagent, eingesperrt in ein Verzeichnis mit genau
drei Dateien (`RENDERER.md`, `SPECIFICATION.md`, ein echtes Modell), sollte
einen Renderer bauen. Kein Repo, kein eingebauter Renderer, kein Web — der
Test, den ChatGPT nicht bestehen *konnte*, weil er alles sehen durfte.

**Ursache** `docs/RENDERER.md` erklärte die Sichtbarkeitsregel an
`node.provider_id`. Dieses Feld gibt es auf der Leitung nicht — es lag in
`metadata`. Wer den Abschnitt wörtlich befolgt, vergleicht gegen
`undefined`, bekommt für jedes Gerät „unsichtbar" und zeichnet **einen
leeren Grundriss**. Derselbe Abschnitt behauptete zudem, ein Node trage
*kein* `layer_id` — er trägt eines, und ein Provider darf es pro Gerät
setzen (`registry.py` liest `raw.get("layer_id")`).

Aufgefallen ist es nicht als Beschwerde: Haiku hat im Beispielmodell
nachgesehen und stillschweigend `node.metadata.provider_id` geschrieben. So
überleben Dokumentationsfehler — sie werden umgangen, nicht gemeldet.

**Behoben** Am Modell, nicht am Text. `provider_id` und `layer_id` sind
jetzt echte Felder an `Node` und `Edge` (`models.py`), gesetzt in
`registry.py`; die Kopien in `metadata` bleiben für alles, was sie dort
gefunden hat. `RENDERER.md` und `SPECIFICATION.md` sagen jetzt beides
richtig, samt Hinweis, dass `layer_id` zum Ordnen dient und **nicht** zum
Ausblenden.

Dazu die halbe Reparatur von `82677b2` ganz gemacht: `layer_id` war aus dem
Conformance-Kit geflogen, weil es in der Spezifikation fehlte. Es fehlte
dort — also gehörte es dort hin, nicht aus dem Prüfstand heraus.

Und der Prüftisch selbst hatte einen: `tools/preview_renderer.mjs` kannte
nur `addEventListener` und wies damit einen völlig richtigen Renderer ab,
der `socket.onmessage` benutzt.

**Geändert** `models.py`, `registry.py`, `docs/RENDERER.md`,
`docs/SPECIFICATION.md`, `sdk/spatial_hub_conformance.py`,
`tests/test_specification.py`, `tools/preview_renderer.mjs`.

**Geprüft** 389 Node-Tests, 355 Python-Tests grün (vorher 353 — zwei neue:
jedes im Vertrag genannte Feld muss existieren, und die Sichtbarkeitsregel
muss an einem echten Modell ein Gerät übriglassen). Am Demo-Haus
nachgerechnet: vorher 0 von 13 Geräten sichtbar, jetzt 13 von 13.

## c4e6c95 — Zwei Renderer, zwei Löcher, beide im Vertrag

**Aufbau** Zweite Runde des Fremdtests, diesmal zu zweit: ein Haiku- und ein
Sonnet-Subagent, jeder eingesperrt in ein eigenes Verzeichnis mit dem
*reparierten* Vertrag, der Spezifikation und einem echten Modell. Kein Repo,
kein bestehender Renderer, kein Web.

**Die Reparatur von `174afea` hat gewirkt.** Haiku schreibt jetzt
`node.provider_id` — kein einziger Griff mehr nach `metadata`, obwohl er
beim ersten Mal genau dorthin ausweichen musste. Sonnet ebenso, an vier
Stellen. Beide klemmen die Koordinaten **nicht** auf 0…1 (die Warnung wirkt),
beide beachten `hidden`, beide kommen mit den zwei Befehlen aus, keiner nennt
eine Integration beim Namen.

**Zwei neue Löcher, beide im Vertrag.**

**1 — Die Größe eines Symbols stand nirgends.** § Symbole sagte „gesäubert,
darf ohne weitere Prüfung ins Dokument gesetzt werden" — und genau das tat
Sonnet (`holder.innerHTML = svg`). Ein Provider-Symbol ist ein vollständiges
`<svg>` mit eigenem `viewBox` und ohne brauchbare Eigengröße; eingesetzt
nimmt es sich, was der Kasten hergibt. Sein Grundriss stand korrekt da, und
darüber lagen zwei Symbole in Plakatgröße. Er hat sich buchstabengetreu an
den Vertrag gehalten und deshalb verloren. Neuer Unterabschnitt „Aber die
Größe gehört dem Renderer" mit den drei Zeilen, die es tun.

**2 — Dass Kennungen mit Präfix ankommen, stand auch nirgends.** Die
Spezifikation sagt bei `edge.source` „Node-IDs ohne Namespace" — richtig für
den *Provider*, irreführend für einen Renderer: auf der Leitung steht
`demo:cco`. Sonnet hat den Widerspruch bemerkt, sich am Beispielmodell
orientiert (richtig) und ihn gemeldet (auch richtig). Neuer Abschnitt
**§ Kennungen**, und die Spezifikationszeile sagt jetzt, aus wessen Sicht sie
gilt. Dazu die wichtigere Regel: das Präfix ist **nicht** dazu da,
auseinandergenommen zu werden — dafür gibt es `provider_id`.

**Beobachtet, nicht behoben** Haikus Renderer wirft beim Etagenwechsel
(`Cannot read properties of null`), Raumnamen überlappen die Gerätepunkte;
Sonnets Symbole sprengen das Bild. Beides sind Fehler *ihrer* Renderer, nicht
des Hubs — festgehalten, weil sie zeigen, was ein Stufe-1-Renderer beim
ersten Anlauf wirklich falsch macht.

**Geändert** `docs/RENDERER.md` (§ Kennungen neu, § Symbole erweitert),
`docs/SPECIFICATION.md`, `tests/test_specification.py`.

**Geprüft** 389 Node-Tests, 357 Python-Tests grün (vorher 355 — zwei neue).

---

## Runde 3 — der Prüfer lag falscher als der Geprüfte

Dritter Durchgang mit einem abgeschotteten Haiku-Subagenten, wieder nur
`RENDERER.md`, `SPECIFICATION.md`, `beispiel-modell.json`. Die Reparatur aus
Runde 2 hält: `node.provider_id` viermal, kein Umweg über `metadata`, kein
Abschneiden bei 0…1, nur die zwei erlaubten Befehle.

**Drei neue Löcher, alle im Vertrag.**

**1 — `hidden` klang wie ein Filter und ist eine Quittung.** Das Feld hatte
eine Tabellenzeile („Was der Benutzer ausgeblendet hat") und einen
Stichpunkt unter Stufe 1 („`hidden` beachten"). Seine *Form* stand nirgends,
und im Beispielmodell sind beide Listen leer. Der Renderer konnte also weder
aus der Doku noch aus den Daten entscheiden, was zu tun ist, und ließ das
Feld ganz weg. Das war zufällig richtig: der Hub entfernt Ausgeblendetes
schon beim Zusammenbauen aus `nodes` und `areas`; `hidden` listet nur nach,
was fehlt — `id` und ein Name, sonst nichts. Der Stichpunkt unter Stufe 1
verlangte damit Arbeit, die längst getan war. Neuer Abschnitt
„`hidden` ist eine Quittung, keine Aufgabe", Stichpunkt gestrichen.

Bemerkenswert daran: mein eigener statischer Prüfer hat *dasselbe* falsch
gesehen und dem Renderer eine fehlende Filterung angekreidet. Die Prüfung ist
umgedreht — sie schlägt jetzt an, wenn jemand gegen `hidden` filtert.

**2 — „nie als anonyme Punkte" wurde als Löschbefehl gelesen.** Der Satz
steht in § Symbole und meint das Aussehen: ein Gerät bekommt ein Symbol,
keinen namenlosen Kreis. Daneben erlaubt die Spezifikation `position: null`.
Der Renderer hielt beides für einen Widerspruch und ließ Geräte ohne Position
**weg**. Beides stimmt, nur nicht gleichzeitig: `null` darf beim *Provider*
stehen, der Hub platziert vorher (`async_place_nodes`) — auf der Leitung hat
jedes Gerät eine Position. Neuer Abschnitt „Jedes Gerät hat eine Position",
samt `metadata.auto_position` als Hinweis auf geratene Orte und dem
ausdrücklichen Verbot, solche Geräte wegzulassen.

**3 — Kanten über Etagengrenzen waren ungeregelt.** Der Renderer hat sich
richtig entschieden (nur zeichnen, wenn beide Enden auf der Etage liegen) und
gemeldet, dass er raten musste. Steht jetzt da, mitsamt dem Gegenfall: in
einer gestapelten Ansicht wird die Kante ganz normal gezeichnet.

**Das Muster** Vier Läufe, jedes Mal weniger Funde, und keiner davon lag je
im Code. Ein Feld, dessen Form nirgends steht und das im Beispiel leer ist,
ist nicht dokumentiert, sondern nur erwähnt — das ist die Lehre aus Punkt 1.

**Geändert** `docs/RENDERER.md`, `tests/test_specification.py` (drei neue
Tests: `hidden` als Quittung, die Quittung verrät nichts, jedes Gerät steht
irgendwo).

**Geprüft** 389 Node-Tests, 360 Python-Tests grün (vorher 357).

---

## Runde 4 — der Vertrag endete vor dem ersten Befehl

Vierter Durchgang, gleicher Aufbau. **Kein neuer inhaltlicher Fehler mehr:**
`node.provider_id` direkt, kein Abschneiden bei 0…1, kein Filtern gegen
`hidden`, nur die zwei erlaubten Befehle, Kennungen unzerlegt. Die sechs
„Widersprüche" in seinen Notizen sind durchweg Stellen, die er als *gut
dokumentiert* abhakt — er zitiert die Reparaturen der Runden 2 und 3.

**Ein neues Loch, und es ist das älteste.** § Transport nannte den
Handschlag in einer Zeile (`auth_required → auth → auth_ok`) und verwies für
alles Weitere auf `home-assistant-js-websocket`. Wer eine eigenständige Seite
baut, hat keine Bibliothek. **Jeder** unabhängige Renderer bisher — ChatGPT,
Haiku dreimal, Sonnet — hat den Handschlag erfunden; richtig, aber geraten,
und dieser hat es zum ersten Mal ausdrücklich gemeldet. Ein Vertrag, der vor
dem ersten Befehl aufhört, hört vor dem ersten Befehl auf.

Neuer Unterabschnitt **„Ohne Bibliothek"** mit den echten Nachrichten, der
`ws://`-Ableitung aus der `http://`-Adresse und den zwei Stellen, an denen es
sonst klemmt: `auth` trägt **keine** `id`, und Home Assistant spricht zuerst.

**Beobachtet, nicht behoben** Seine Etagenknöpfe zeigen nur den ausgewählten
beschriftet (weiß auf weiß), und der Grundriss sitzt in der oberen linken
Ecke statt den Platz zu nutzen. Beides Darstellungsfehler *seines* Renderers.

**Geändert** `docs/RENDERER.md` (§ Transport), `tests/test_specification.py`.

**Geprüft** 389 Node-Tests, 361 Python-Tests grün (vorher 360).

---

## Runde 5 — der Grundriss stimmte, die Schrift hat ihn zugedeckt

Fünfter Durchgang, mit dem Handschlag aus Runde 4 im Vertrag. Der Handschlag
saß auf Anhieb, die Etagenknöpfe waren repariert — und das Bild zeigte einen
großen dunkelgrauen Klumpen mit welligen Rändern.

**Es waren Buchstaben.** Der Renderer nimmt die normierten Koordinaten
direkt als `viewBox="-0.4 -0.4 1.8 1.8"` — der naheliegende und richtige Weg.
Damit ist eine Einheit das ganze Haus. Rechtecke, Linien und Symbole hatte er
korrekt in diesen Einheiten (`stroke-width: 0.01`, Symbol `0.03`); die
Beschriftung kam aus dem Stylesheet mit `font-size: 13px` — **dreizehnmal so
hoch wie das Haus.** Übrig blieben ein paar riesige graue Kurven.

Sein Grundriss war fehlerfrei. Man sah ihn nur nicht.

Neuer Abschnitt in § Koordinaten: **„Wer in Etagen-Einheiten zeichnet, muss
alles darin messen"** — mit der Schrift als benannter Falle, dem Hinweis auf
`stroke-width` und Radien, und der Regel dahinter: in Pixeln rechnen ist
genauso richtig, **gemischt ist beides falsch**.

**Auch der Prüftisch war zu streng.** `preview_renderer.mjs` starb, weil sich
sein `.node` nicht anklicken ließ (eine SVG-Fläche lag darüber). Ein
Klickfehler ist kein Zeichenfehler — der Klick darf jetzt scheitern, das Bild
wird trotzdem gemacht. Sonst wirft man ein fertiges Haus weg, weil eine
Klinke klemmt. Dieselbe Lektion wie damals bei `onmessage`.

**Fehlalarm im statischen Prüfer** `Math.max(0.003, edge.width / 100)` ist
kein Abschneiden von Koordinaten, sondern eine Mindest-Strichstärke.

**Geändert** `docs/RENDERER.md` (§ Koordinaten), `tools/preview_renderer.mjs`,
`tests/test_specification.py`.

**Geprüft** 389 Node-Tests, 362 Python-Tests grün (vorher 361).

---

## Runde 6 — eine Warnung, die den Weg ins Stylesheet nicht überlebt

Sechster Durchgang. Alles Inhaltliche sauber — der statische Prüfer meldet
zum ersten Mal alle sieben Punkte grün. Und dann dasselbe Bild wie in Runde 5:
ein schwarzer Klumpen über dem Grundriss.

**Er hatte die Warnung gelesen.** Sie steht wörtlich in seinen Notizen:
„Gleichzeitig warnt es: `font-size: 13px` im SVG wird zur 13×-Einheit des
Hauses." Zwei Bildschirmzeilen weiter, in seinem eigenen Stylesheet:
`.room-label { font-size: 13px; }`.

Das ist die eigentliche Erkenntnis dieser Runde. `px` im Stylesheet ist kein
Wissensfehler, sondern ein **Reflex** — und gegen einen Reflex hilft kein
Hinweis. Der Vertrag stellte bisher beide Wege als gleichwertig hin
(„beides ist richtig"). Einer von beiden ist eine Falle, in die jeder tritt,
der sie versucht.

Der Abschnitt heißt jetzt **„Rechne in Pixel, nicht in Etagen-Einheiten"** und
gibt die Umrechnung als Code statt als Rat. Der `viewBox`-Weg bleibt erlaubt,
aber mit einer Prüfregel, die man ohne Nachdenken anwenden kann: *jede Zahl
in einer CSS-Regel, die ein SVG-Element trifft, muss kleiner als 1 sein —
steht dort eine zweistellige Zahl, ist es ein Fehler.*

**Was das über die vorige Runde sagt** Die Reparatur aus Runde 5 war richtig
beschrieben und trotzdem wirkungslos. Ein Vertrag wird nicht daran gemessen,
ob er die Wahrheit sagt, sondern ob er sie an der Stelle sagt, an der jemand
zur Tastatur greift.

**Geändert** `docs/RENDERER.md` (§ Koordinaten neu gefasst),
`tests/test_specification.py`.

**Geprüft** 389 Node-Tests, 362 Python-Tests grün.

---

## Runde 7 — der andere Weg hat geholfen

Siebter Durchgang, gegen die neu gefasste Empfehlung. **Der Grundriss steht.**
Terrasse außerhalb 0…1 vollständig, Räume sauber, Etagenknöpfe alle lesbar,
Gerätenamen in normaler Schriftgröße, Symbole in richtiger Größe, Klick
funktioniert. Nach zwei Runden mit demselben zugedeckten Bild reicht ein
anderer *Weg*, wo zwei Warnungen nicht gereicht haben.

**Ein Rest, und er ist klein.** Er schreibt sich als Notnagel
`node.label || node.id.split(":")[1]` hin. Der läuft nie an — `label` ist
nie leer, der Hub setzt bei fehlender Beschriftung die Kennung des Providers
ein, ohne Präfix. Aber er widerspricht § Kennungen („nicht
auseinandernehmen"), und der nächste, der ihn liest, hält das Zerlegen für
vorgesehen. Also steht die Zusage jetzt da, mit beiden Zeilen nebeneinander:
die, die immer reicht, und die, die nie nötig ist.

**Seine übrigen Notizen** benennen keine Vertragsfehler mehr, sondern die
Grenze des Prüfaufbaus: das Beispielmodell hat einen Provider, keine
Polygone, keine Türen, keine Fenster und ein leeres Theme — mehrere Regeln
sind damit gar nicht prüfbar. Das ist richtig beobachtet und der nächste
sinnvolle Schritt für diese Reihe.

**Geändert** `docs/RENDERER.md` (§ Kennungen), `tests/test_specification.py`.

**Geprüft** 389 Node-Tests, 363 Python-Tests grün (vorher 362).

---

## Runde 8 — die andere Hälfte des Vertrags, zum ersten Mal geprüft

Sieben Runden hatten nur Renderer getestet. `SPECIFICATION.md` ist aber in
erster Linie für Provider-Entwickler geschrieben, und die hatte noch niemand
simuliert. Erst musste dafür ein Werkzeug her: **`tools/check_provider.py`**
lädt eine fremde Integration wirklich — ihr `async_setup_entry` läuft, die
Anmeldung landet im echten `hass.data`, der echte Registry-Code holt die Daten.

Aufgabe: eine fiktive Funknetz-Integration mit sechs Repeatern, vier
Batteriesensoren **ohne feste Position** (also `anchors`), einer
bestätigungspflichtigen Aktion, eigenen Symbolen und einem Coordinator.

**Fund 1 — sieben Geräte, die es nicht gibt.** Er schrieb
`return nodes + edges`. Das ist das Naheliegende, und es ist falsch: eine
flache Liste ist eine Liste von *Knoten*, für eine Kante ist darin kein Platz.
Der Hub las die sieben Verbindungen als sieben Repeater — **ohne ein Wort**.
Ein Kantendict hat `id` und `label`, also geht es als Knoten durch.

Das ist genau die Fehlerklasse, für die dieser Prüftisch gebaut wurde: ein
Renderer, der etwas falsch versteht, zeichnet es falsch; ein Provider, der
etwas falsch versteht, gibt es dem Hub, und der rechnet damit weiter. Ein
Phantomgerät ist schlimmer als eine fehlende Verbindung — die fehlende sieht
man, das Phantom nicht.

Der Hub sagt es jetzt: nur eine Kante hat `source` **und** `target`, das reicht
als Erkennung. Sie wird verworfen statt gezeichnet, mit dem Satz, der die
Reparatur enthält. Und der Shim sagt es *vorher*, in einem neuen Abschnitt
„What `data` returns".

**Fund 2 — die Rückrufe hatten keine dokumentierte Form.** `action` und
`history` ruft der **Hub** auf, ihre Signatur ist also Vertrag. Sie stand
nirgends. Er hat `(kind, item_id, action_id, data)` geraten und exakt richtig
geraten — Glück, kein Vertrag. Beide sind jetzt im Shim beschrieben, samt der
Falle: `item_id` kommt **ohne** Provider-Präfix an. Ein Test bindet den Text an
den echten Aufruf in `hub.py`.

**Prüftisch nachgebessert** Das Home-Assistant-Doppel kannte
`DataUpdateCoordinator` nicht — den importiert jede echte Integration. Ihn
fehlen zu lassen hieße, jeden ehrlichen Provider an der Tür abzuweisen und den
Fehler bei ihm zu suchen.

**Geändert** `custom_components/spatial_hub/registry.py`,
`sdk/spatial_hub_provider.py` (+ beide Beispielkopien),
`tools/check_provider.py`, `tools/README.md`, `tests/test_registry.py`,
`tests/test_provider_shim.py`.

**Geprüft** 389 Node-Tests, 366 Python-Tests grün (vorher 363).

---

## Punkt 2 — ein Beispielmodell, das nicht nur den einfachsten Fall zeigt

Haiku hatte in Runde 7 gemeldet, das Beispielmodell sei „zu simpel für echte
Validierung". Beim Nachzählen war es schlimmer als gemeldet: ein Bereich trug
die Schlüssel `position`, `size`, `kind` und sonst nichts. `shape`, `doors`,
`windows` und `anchors` stehen nur dann im Modell, **wenn jemand sie gesetzt
hat** — vorher konnte ein Renderer-Entwickler sie nicht einmal *entdecken*.
Sieben unabhängige Renderer haben Stufe 2 ausgelassen; das ist der Grund, und
es war keine Faulheit.

`tools/demo_house.py` liefert jetzt: ein L-förmiges Wohnzimmer, sechs Räume
mit Türen, fünf mit Fenstern, ein gefülltes Theme (bisher war nur `fallback`
gesetzt — wer nur das Beispiel kannte, hielt die Ersatzebene für die Farben),
**einen zweiten Provider** mit eigenem Zeichensatz, zwei Ebenen und einer
davon unsichtbar, sowie vier Anhänger, die keine Position haben und nur
messen, welchen Empfängern sie wie nah sind.

**Und dabei ein echter Fehler.** `anchors` hatte noch nie jemand von außen
benutzt. Der Hub rechnet aus den Ankern eine Position — und setzt **keine
Etage**. Jede Einzelansicht zeigt genau ein Geschoss, also landet ein so
platzierter Knoten in der Ablage neben dem Plan: ausgerechnet und anschließend
versteckt. Die schwerste Messung entscheidet jetzt über die Etage, denn
„am nächsten an diesem Empfänger" ist die einzige Etagenaussage, die die
Messung überhaupt trägt. Eine Etage, die der Provider selbst nennt, bleibt
unangetastet.

Der Renderer aus Runde 7 zeigt gegen das reichere Modell unverändert seinen
Grundriss — und man sieht zum ersten Mal, was er auslässt: das L wird ein
Rechteck, Türen und Fenster fehlen, `room_style` und `labels` bleiben liegen.
Das ist kein Mangel des Renderers, sondern der Zweck der Übung.

**Geändert** `tools/demo_house.py`,
`custom_components/spatial_hub/discovery.py`, `tests/test_specification.py`.

**Geprüft** 389 Node-Tests, 369 Python-Tests grün (vorher 366).

---

## Runde 9 — zwei Läufe parallel, Provider sauber, Renderer auf Stufe 2

Zum ersten Mal beide Hälften gleichzeitig, gegen dieselben frisch reparierten
Dokumente.

### Provider: sauber

HydroLine — Hauptventil, fünf Ventilkreise, drei Bodenfeuchte-Sensoren ohne
eigene Position, Rohrverbindungen, zwei Aktionen, Verlaufsdaten. Durch den
echten Registry-Code: **9 Knoten, 5 Kanten, kein einziger Hinweis.** Der
`return nodes + edges`-Fehler aus Runde 8 kam nicht wieder; die Reparatur
trägt. Zwei Ebenen selbst vergeben, Kennungen korrekt, Rückrufe in der
dokumentierten Form.

### Renderer: erstmals Stufe 2

Das reichere Beispielmodell hat sofort gewirkt. Das L-förmige Wohnzimmer wird
als L gezeichnet, die Terrasse als Außenbereich eingefärbt, Ebenen sind pro
Provider schaltbar und „Spuren" ist korrekt aus. Alle sieben statischen
Prüfpunkte grün.

**Und dann der Fund, auf den es ankam:** Türen und Fenster hat er ausdrücklich
weggelassen — „Spec zu unklar". Beim Nachsehen hatte er recht: `doors` und
`windows` standen **nur als Zeile in der Koordinatentabelle**. Ohne die
Kantennummerierung ist `side: 0` keine Angabe, sondern ein Raten unter vier
Möglichkeiten. Dazu die Frage, ob `at` die Mitte oder der Rand ist, und ob
`area.shape` im Bildschirm- oder im Raumsystem liegt.

Neuer Abschnitt **§ Räume, Türen und Fenster**: box-lokale Koordinaten mit
`y` nach unten wie überall, die Regel „Kante `i` läuft von Ecke `i` zu Ecke
`i+1`" (beim Rechteck: 0 oben, 1 rechts, 2 unten, 3 links), `at` als Mitte,
`width` als Anteil dieser Kante, `kind: "slide"`, und warum `doors` und
`windows` getrennte Listen sind. Ein Test bindet den Text an die echte
Geometrie im Panel.

**Zweiter Fund** `icon_sets` und `providers[].icon_set` sind derselbe Inhalt
an zwei Stellen. Er hat beide gefunden und gefragt, welches gilt — beide, und
genau das musste dastehen, sonst wählt jeder anders und einer wählt falsch.

**Prüftisch nachgebessert** `homeassistant.helpers.typing` fehlte im
Doppel. Eine Integration schreibt `from homeassistant.helpers.typing import
ConfigType` in die erste Zeile; ohne das Modul fällt sie beim Import um, und
der Prüftisch hätte daraus „kaputter Provider" gemacht.

**Geändert** `docs/RENDERER.md`, `tools/check_provider.py`,
`tests/test_specification.py`.

**Geprüft** 389 Node-Tests, 371 Python-Tests grün (vorher 369).

---

## Runde 10 — der erste Editor, und der erste Fehler, der etwas kaputt macht

Punkt 3: die Schreibseite. Zum ersten Mal sollte jemand nicht nur zeichnen,
sondern speichern. Der Editor läuft — Geräte und Räume ziehen, Inspektor mit
Koordinateneingabe, „Zurücksetzen", `layout/set` und `layout/reset` in genau
der dokumentierten Form, `null` als Rückwärtsgang verstanden.

**Fund 1 — der geklemmte Garten, diesmal beim Schreiben.** Er begrenzt beim
Ziehen die Geräte auf `-margin … 1+margin` (richtig) und die **Räume auf
`0 … 1`** (falsch). Der Hub nimmt `-1 … 2` entgegen; eine Terrasse lässt sich
in diesem Editor nicht nach draußen ziehen, und was gespeichert wird, ist eine
Terrasse, die an der Hauswand klebt.

Das ist dieselbe Klemme wie in ChatGPTs allererstem Renderer — aber die
Wirkung ist eine andere: **beim Lesen ist der Garten nur unsichtbar, beim
Schreiben ist er kaputt.** Er hat die Hälfte richtig gemacht, weil der
Unterschied nirgends stand und darum zweimal geraten werden musste.

**Fund 2 — eine Prüfung verlangen und die Quelle verschweigen.** § Transport
sagt seit je, ein Renderer SOLL administratorpflichtige Bedienelemente an
`user.is_admin` weglassen. Woher der Wert kommt, stand nirgends — er ist
nicht im Modell, weil er nicht dem Hub gehört. Er hat die Prüfung deshalb
ganz weggelassen: „ich bekomme das Feld nicht vom Server". Damit zeigt sein
Editor jedem Gast Knöpfe, die zuverlässig scheitern — genau das, was der Satz
verhindern wollte. Jetzt steht `auth/current_user` da, mit Antwortform.

**Fund 3 — dieselbe Zeile zum zweiten Mal gemeldet.** `edge.source` „ohne
Präfix": für einen Provider wahr, für einen Renderer irreführend. Runde 2
hatte das schon gemeldet, ich hatte es in RENDERER.md § Kennungen erklärt —
und dieser hier nennt die Spezifikation trotzdem „überholt oder falsch". Ein
Hinweis auf der *anderen* Seite hilft nicht; der Verweis steht jetzt in der
Zeile selbst.

**Korrektur zur letzten Runde** Der Eintrag zu Runde 9 nannte 371 Python-Tests;
tatsächlich waren es 372.

**Geändert** `docs/RENDERER.md`, `docs/SPECIFICATION.md`,
`tests/test_specification.py`.

**Geprüft** 389 Node-Tests, 375 Python-Tests grün.

---

## DeepSeek — der erste Lauf mit einem fremden Anbieter

Zwei Ergebnisse auf einmal, Provider und Renderer, gebaut von DeepSeek aus
denselben Prüfpaketen.

### Provider: läuft, und trotzdem ein Fund

Durch den echten Registry-Code: **9 Knoten, 5 Kanten, kein Hinweis.** Anker
auf eigene Knoten, Aktionen mit Bestätigung, Verlaufsdaten, eigener
Zeichensatz — alles in der dokumentierten Form.

**Aber:** Er schreibt `node("x", metadata={...})` statt der flachen
Schlüsselwörter. Der Bauhelfer nimmt `**metadata` entgegen, also landete der
ganze Block eine Ebene zu tief — `node.metadata.metadata`. Im Popup steht
dann eine einzige Zeile mit einem Objekt darin statt der fünf Werte.
Nichts stürzt ab, alles kommt an, nur in einer Schachtel zu viel.

Beides sind naheliegende Lesarten von „was du sonst noch übergibst, landet in
den Metadaten". `node()` und `edge()` packen ein ausdrückliches `metadata=`
jetzt aus; die flache Schreibweise gewinnt bei einer Kollision, weil sie die
nähere ist. Zwei Tests dazu.

**Bemerkenswert:** Haiku hat in Runde 8 und 9 flache Schlüsselwörter benutzt
und wäre nie darüber gestolpert. Genau deshalb ist ein anderer Anbieter mehr
wert als eine weitere Runde mit demselben.

### Renderer: der erste, der Türen und Fenster überhaupt versucht

Und der erste, der abstürzt. `el is not defined` — seine SVG-Hilfsfunktion
liegt in `render()`, `drawWalls()` steht daneben und ruft sie auf. Ein
Raum wird gezeichnet, dann bricht alles ab.

Das ist **sein** Fehler, kein Vertragsfehler. Erwähnenswert ist etwas anderes:
Er ist der erste von zehn Läufen, der `doors` und `windows` angefasst hat —
und zwar unmittelbar nachdem der Abschnitt § Räume, Türen und Fenster
dazugekommen ist. Der Abschnitt wirkt, auch wenn dieser Lauf ihn nicht ins
Bild bekommen hat.

**Geändert** `sdk/spatial_hub_provider.py` (+ beide Beispielkopien),
`tests/test_provider_shim.py`.

**Geprüft** 389 Node-Tests, 377 Python-Tests grün (vorher 375).

---

## Vier fremde Modelle an einem Tag — DeepSeek, Gemini (Flash und Pro), Kimi

Der erste Durchgang, in dem der Vertrag nicht gegen ein Modell geprüft wurde,
sondern gegen vier. Fünf Ergebnisse: drei Provider, drei Renderer.

### Was durchlief

| | Provider | Renderer |
|---|---|---|
| DeepSeek | 9 Knoten, 5 Kanten, sauber | stürzt ab (`el is not defined`, eigener Scope-Fehler) |
| Gemini 3.1 Pro | 9 Knoten, 5 Kanten, sauber | zeichnet, ein Symbol sprengt das Bild |
| Gemini 3.6 Flash | — | **zeichnet Türen und Fenster** |
| Kimi K2.6 | 9 Knoten, 5 Kanten, sauber | — |

**Alle drei Provider liefen fehlerfrei durch den echten Registry-Code.** Gemini
zitiert die Runde-8-Reparatur wörtlich im Kommentar („Sobald Edges existieren,
MUSS ein Dict zurückgegeben werden"). Geminis Flash-Renderer ist der erste von
zwölf Läufen, der Türen und Fenster wirklich ins Bild bringt — der Abschnitt
aus Runde 9 wirkt. Und er hat die Schrift in Etagen-Einheiten bemessen
(`font-size: 0.022px`), also auch die Falle aus Runde 6 vermieden.

### Fünf neue Funde

**1 — Die Null verschwand.** Kimi hat den Shim *gelesen*, nicht nur benutzt:
`result.update({... if value})` streicht `value=0.0`. Sein gestörter
Bewässerungskreis meldete null Liter pro Minute — die präziseste Aussage über
genau diesen Kreis — und sie kam nie an. Jetzt gilt nur noch `None` und der
Leerstring als „nicht gesagt". Sein Code lief trotzdem; er hat es gemeldet,
weil er nachgesehen hat.

**2 — Die siebte Fähigkeit.** `animation` steht in der Spezifikation und stand
im Shim nicht. **Kimi und Gemini haben das unabhängig voneinander gemeldet** —
zwei Modelle, dieselbe Stelle, also ein Vertragsfehler und keine Marotte.

**3 — Eine Schachtel zu viel.** DeepSeek schreibt `node(..., metadata={...})`
statt flacher Schlüsselwörter; der Block landete in `metadata.metadata`.
`node()` und `edge()` packen ein ausdrückliches `metadata=` jetzt aus.

**4 — `from .const import AreaKind`.** Die Spezifikation verlangt den Vergleich
gegen Konstanten und zeigte einen Import, den es in einer fremden Integration
nicht gibt. Gemini hat vergeblich nach der `const.py` gesucht. Ein Provider
importiert **nichts** aus dem Hub — das ist der Sinn der Kopie.

**5 — „Nodes tragen keinen Layer".** Ein Selbstwiderspruch im selben Dokument:
§ Node führt `layer_id` auf, der Hub setzt es, und § Layer bestritt seine
Existenz. Gemeint war die Sichtbarkeit. Zwei unabhängige Entwickler haben es
gemeldet, einer hatte vorher die Regel falsch gebaut.

**Dazu** drei Felder an Bereichen, die im Modell stehen und in keiner Tabelle:
`outdoor` (dasselbe wie `kind`, aus Bequemlichkeit), `surface`, `auto`. Drei
Entwickler haben sie als „unbekannte Felder" gemeldet.

### Was das über das Verfahren sagt

Haiku hat in zwei Provider-Runden flache Schlüsselwörter benutzt und wäre über
Fund 3 nie gestolpert. Er hat den Shim benutzt und nicht gelesen, also Fund 1
nie gesehen. **Zwanzig weitere Haiku-Runden hätten diese beiden nicht
gefunden.** Ein anderer Anbieter ist keine Wiederholung.

**Geändert** `sdk/spatial_hub_provider.py` (+ beide Beispielkopien),
`docs/SPECIFICATION.md`, `docs/RENDERER.md`, `tests/test_provider_shim.py`,
`tests/test_specification.py`.

**Geprüft** 389 Node-Tests, 382 Python-Tests grün (vorher 377).

---

## Kimi K2.6 — der beste Renderer aus dreizehn Läufen

Über eine Stunde Arbeit, mehrfach von Serverlast unterbrochen. Das Ergebnis
ist der erste Lauf, den man wirklich herzeigen kann — und trotzdem hat er
zwei Löcher gefunden.

**Was er zeichnet, hat vor ihm keiner geschafft:** Türschwenkbögen, dicke
Außenwände und dünnere Innenwände, Fenster als echte Aussparung mit Scheibe,
das L-förmige Wohnzimmer als L. Dazu Etagenwahl, Provider-Symbole,
Kantenqualitäten, `floor.outline`, `plot` und `shapes`, Sichtbarkeit nach
Provider statt nach Ebene. Alle sieben inhaltlichen Prüfpunkte grün; die zwei
Meldungen des statischen Prüfers sind Fehlalarme (seine Klemmungen sind
Parameter *entlang einer Wandkante*, keine Koordinaten, und `data-floor`
setzt er zur Laufzeit).

**Fund 1 — welche Wand außen liegt.** Der Vertrag verlangte „Außenwand am
stärksten, Innenwände leiser" und nannte **kein Kriterium**. Kimi hat es sich
selbst hergeleitet: Kante gegen Kante, Toleranz 1e-4. Richtig — aber geraten,
und ohne die zweite Bedingung. Zwei Räume, die sich in einer *Ecke* berühren,
teilen keine Wand; sie treffen sich in einem Punkt. Genau das steht seit
jeher im Panel (`touching at a single corner is not a shared wall`) und stand
in keinem Dokument.

Neuer Abschnitt **§ Welche Wand außen liegt**: beide Bedingungen,
Außenbereiche zählen nicht mit, und `unjoined` schlägt die Rechnung — die
Entscheidung des Benutzers gilt, auch wenn die Geometrie widerspricht.

**Fund 2 — `room_style` war nie definiert.** `outline` · `filled` · `none`
standen als Aufzählung da und nirgends, was sie zeichnen. Kimi hat geraten
und plausibel geraten. Jetzt als Tabelle, samt der Begründung für `none`: Es
gibt Pläne, auf denen nur Geräte und Verbindungen zählen.

**Was er sonst meldet** ist überwiegend Sorgfalt, nicht Mangel — die
Metapher „Fenster" für den Bildausschnitt im selben Kapitel wie echte
Fenster, der scheinbare Widerspruch „ein Garten ist keine Etage", die
Spannung zwischen „tu das nicht" und „nicht falsch" beim `viewBox`-Weg. Alle
drei sind Formulierungen, keine Fehler; er sagt das auch selbst.

**Geändert** `docs/RENDERER.md`, `tests/test_specification.py`.

**Geprüft** 389 Node-Tests, 384 Python-Tests grün (vorher 382).

---

## 2b87e96 — Der zweite fremde Renderer, unter eigenem Namen

**Anlass:** Der erste fremde Renderer im Repo (`examples/chatgpt_renderer/`)
ist ein Stufe-1-Renderer mit einer langen Lückenliste. Er belegt, dass ein
Außenstehender aus dem öffentlichen Modell etwas bauen kann — aber nur
etwas Einfaches. Ein zweiter, gegen die heutige Fassung des Vertrags
gebaut, belegt etwas anderes: dass der Vertrag inzwischen für einen
Grundriss reicht.

**Was dazukam:** `examples/kimi_renderer/` — Renderer von Kimi K2.6,
unverändert übernommen, samt seiner eigenen `NOTIZEN.md`. Er zeichnet
Raumkonturen, Türen mit Schwenkbogen, Fenster als echte Öffnung in der
Mauer, unterschiedliche Wandstärken außen und innen, Grundstück und
Umriss, eigene Symbole aus `icon_sets`, und er hängt die Sichtbarkeit an
den Provider statt an die Ebene. Stufe 2 statt Stufe 1.

Beide Beispiele heißen jetzt nach ihrem Urheber. Das ist kein Ornament:
wer sie vergleicht, muss wissen, dass es zwei verschiedene Autoren sind
und nicht zwei Versuche desselben.

**Die Vergleichstabelle** in `examples/README.md` ist der eigentliche
Inhalt dieses Commits. Jede Zeile, in der die beiden sich unterscheiden,
ist ein Abschnitt, der zwischen ihnen in `docs/RENDERER.md` geschrieben
wurde — meistens, weil der ältere ihn schmerzhaft vermisst hat.

**Prüfung:** `tests/test_kimi_renderer.py`, neun Tests. Sie halten fest,
was er kann (Konturen, Türen, Fenster, Grundstück), dass er keine
Bibliothek und keinen Integrationsnamen kennt, dass er kein Token
speichert, dass er die Sichtbarkeit am Provider aufhängt und nicht am
`layer_id`, und dass seine README ihre eigenen Lücken nennt. Bild aus
`tools/preview_renderer.mjs`, echt, in `docs/images/kimi_renderer.png`.
395 Python-Tests, 389 Node-Tests, alle grün.

---

## 3e96a71 — Schema und Typen, weil vier Leute unabhängig danach gefragt haben

**Anlass:** Ein Wunsch ist ein Wunsch. Vier voneinander unabhängige
externe Entwickler, die denselben Satz sagen, sind ein Mangel. ChatGPT,
DeepSeek, Gemini und Kimi haben alle nach maschinenlesbaren Typen
gefragt — der eine, um sein Modell zu prüfen, der andere, um seinen
Renderer zu tippen.

**Was dazukam:** `sdk/schema/` mit drei Dateien.

`model.schema.json` beschreibt, was der Hub liefert. `provider.schema.json`
beschreibt, was eine Integration zurückgeben darf — und das ist bewusst
ein **zweites** Schema, kein Zweig im ersten: Auf der Provider-Seite gibt
es keine Präfixe, kein `provider_id`, keine `entities` und keine
aufgelösten Positionen. Ein Schema für beide Seiten wäre für keine
richtig. Es kodiert außerdem die beiden Fehler, die fremde Provider
tatsächlich gemacht haben: eine nackte Liste hält nur Knoten (`return
nodes + edges` fällt durch), und ein Provider kann kein `provider_id`
behaupten.

`spatial-hub.d.ts` sind dieselben Typen für Renderer — ohne Build, ohne
Abhängigkeit, eine Datei danebenlegen.

**Was ausdrücklich nicht darin steht:** die Bedeutung. Dass `position`
die Mitte eines Kastens ist und nicht seine Ecke, dass Kante `i` von
Ecke `i` zu Ecke `i+1` läuft, dass ein Renderer, der auf `0…1` klemmt,
den Garten abschneidet — nichts davon ist ein Typ. Widersprechen sich
Prosa und Schema, gilt die Prosa. Das steht in der README daneben, damit
niemand das Schema für die Abkürzung um den Vertrag herum hält.

**Prüfung:** `tests/test_schema.py`, 27 Tests in drei Richtungen. Das
Demo-Haus — durch den echten Hub gebaut, mit drei Etagen,
Außenbereichen, L-förmigem Zimmer, Türen, Fenstern, geankerten Knoten
und zwei Symbolsätzen — validiert gegen das Modell-Schema. Jeder
Feldname aus den Tabellen von `SPECIFICATION.md` muss im Schema
existieren. Und die TypeScript-Interfaces tragen Feld für Feld dasselbe
wie die JSON-Definitionen, in beide Richtungen.

Die zweite Richtung ist die wichtigste: Sie ist der Grund, warum diese
Dateien nicht das übliche Schicksal generierter Typen haben. Wer ein
Feld dokumentiert und das Schema vergisst, wird rot.

`jsonschema` steht jetzt in `requirements_test.txt`, aus demselben Grund
wie `voluptuous`: Eine Zusage, die nur der eigene Parser liest, ist
keine. Fehlt das Paket, überspringt sich der Test statt rot zu werden.

423 Python-Tests, 389 Node-Tests, alle grün.

---

## a3eb508 — Ein Prüfer für fremde Renderer, und was er sofort gefunden hat

**Anlass:** Der Prüfer existierte längst, aber nur in meinem
Arbeitsverzeichnis. Vierzehn fremde Renderer sind durch ihn gelaufen;
jeder Punkt darin ist einem unabhängigen Entwickler wirklich passiert.
Ein Werkzeug, das nur wir haben, ist keins.

**Was dazukam:** `tools/check_renderer.mjs`, zehn Punkte, statisch. Der
Griff nach `metadata.provider_id`, das Klemmen auf `0…1`, das Filtern
gegen `hidden`, erfundene Befehle, das Zerlegen der Kennung am
Doppelpunkt, die Sichtbarkeit an `layer_id` statt am Provider, fremdes
SVG ohne eigene Größe, ein Integrationsname im Quelltext, ein
gespeichertes Zugriffstoken, `0.28` als fest verdrahteter Außenrand.

**Was er beim ersten Lauf gefunden hat:** ein langlebiges
Zugriffstoken im `localStorage` — in **unserem eigenen**
`examples/second_renderer/`, nachdem er die beiden fremden für sauber
erklärt hatte. Die README des ChatGPT-Beispiels lobt ausdrücklich, dass
es das nicht tut, und ein Test hält es dort fest. Unser eigenes Beispiel
tat das Gegenteil. Jetzt merkt es sich die Adresse und das Token nur im
Formularfeld.

Das ist die dritte Sorte Fund in diesem Verfahren: nicht im Vertrag,
nicht in einem fremden Beitrag, sondern in unserem eigenen Beleg.

**Prüfung:** `tests/test_check_renderer.py`, 18 Tests. Jeder Punkt steht
zweimal — einmal an einem Text, der ihn auslösen MUSS, und einmal an
einem, der ihn nicht auslösen darf. Die zweite Hälfte ist die
wichtigere: Ein `Math.max(0, Math.min(1, t))` auf einem Parameter
*entlang* einer Wandkante ist richtig, eine Mindest-Strichstärke ist
kein Klemmen, die Adresse zu merken ist kein Token, und ein Kommentar
*über* eine Falle ist keine Falle. Auf allen vieren lag der Prüfer
einmal falsch.

Dazu drei Läufe gegen die drei Renderer im Repo, die alle sauber sein
müssen.

441 Python-Tests, 389 Node-Tests, alle grün.

---

## e930b6e — Der Prüfstand kann jetzt ziehen

**Anlass:** Stufe 3 des Renderer-Vertrags — das Zurückschreiben — ist
die einzige Hälfte, die noch nie ein Außenstehender gelesen hat.
Vierzehn fremde Läufe haben ausschließlich gelesen. Das lag nicht an den
Modellen, sondern am Prüfstand: `preview_renderer.mjs` klickt sich
durch, aber es fasst nichts an, und ein Editor, den niemand anfasst,
sendet nie etwas. Ein leeres Protokoll sieht dann genauso aus wie ein
fehlerfreies.

**Was dazukam:** `--drag`. Der Prüfstand zieht ein Gerät mit echten
Zeigerereignissen über den Plan — gedrückt halten, in vier Schritten
bewegen, loslassen. In mehreren Schritten, weil ein einzelner Sprung für
viele Zieh-Implementierungen wie gar keine Bewegung aussieht. Kein
Sonderweg, den ein fremder Renderer eigens einbauen müsste.

Damit schließt sich die Kette, die schon dalag: `--drag` erzeugt die
Befehle, das Protokoll schreibt sie mit, und `tools/check_writes.py`
hält sie gegen die **echten** voluptuous-Schemata aus `websocket.py` —
dieselben, die in einer Installation urteilen.

**Prüfung:** Gegen `examples/kimi_renderer/` gelaufen. Er ist ein
Stufe-2-Renderer, schreibt also nichts zurück, und genau das steht im
Protokoll: `spatial_hub/model` und `spatial_hub/subscribe`, sonst
nichts, beide gültig. Ein leeres Ergebnis, das man lesen kann — vorher
war es nicht unterscheidbar von einem ungeprüften.

441 Python-Tests, 389 Node-Tests, alle grün.

---

## b6dd87d — Der erste fremde Editor, und fünf Löcher auf einmal

**Anlass:** Der Stufe-3-Lauf. Kimi K2.6 hat aus dem Vertrag allein einen
Editor gebaut, der zieht, Räume verschiebt und in der Größe ändert,
zurücksetzt, Ebenen schaltet und eine Kamera hat. Er funktioniert. Seine
Notizen und der Prüfstand haben trotzdem fünf Stellen aufgedeckt, drei
davon schwer.

**1 — Der Hub liefert kaputtes SVG.** `svg.py` baut jedes Provider-Symbol
neu auf und benutzt dafür Pythons `HTMLParser` — der schreibt alle Namen
klein. Herausgekommen ist `viewbox` statt `viewBox` und
`<lineargradient>` statt `<linearGradient>`. SVG unterscheidet Groß- und
Kleinschreibung; beides ist damit falsch.

Warum es nie auffiel: Ein Browser repariert es beim Einsetzen per
`innerHTML`, weil er die Umschreibetabelle für Fremdinhalt kennt. Der
eingebaute Renderer hat also nie etwas gemerkt. Wer dasselbe Symbol als
XML liest — `DOMParser("image/svg+xml")`, eine Datei, ein Renderer, der
nicht in einem Browser läuft —, bekommt ein Symbol ohne `viewBox` und
einen Verlauf, den es nicht gibt. Der Vertrag sagt ausdrücklich zu, dass
ein Renderer in Rust oder als App gebaut werden darf.

Behoben: Tag- und Attributnamen werden jetzt in kanonischer
SVG-Schreibweise ausgegeben. Zwei Tests, einer davon prüft **jedes**
Symbol des Demo-Hauses mit einem echten XML-Parser.

**2 — Der Schreib-Schlüssel.** `RENDERER.md` zeigte
`"key": "kueche"` und schrieb in dieselbe Zeile „die Kennung *mit*
Präfix". Beides zusammen ist ein Widerspruch: Nur Nodes tragen ein
Präfix, weil nur sie von einem Provider kommen. Er hat richtig geraten
und es aufgeschrieben. Jetzt steht dort eine Tabelle mit `key`-Form und
erlaubten `values` je Abschnitt — und ein Test hält sie gegen
`storage.py`.

Zwei Zeilen dieser Tabelle sind der eigentliche Fund: `size` bei einem
Bereich und `visible` bei einer Ebene, die beiden Felder, ohne die ein
Editor nicht existieren kann, waren nirgends als erlaubt genannt. Er hat
sie geraten.

**3 — `user.is_admin` im Schema.** Mein eigener Fehler von heute
Nachmittag: `model.schema.json` versprach ein Feld, das der Hub nie
liefert und das die Prosa ausdrücklich verneint. Er hat daraufhin beide
Wege gebaut, um sicherzugehen. Ein Schema, das ein Feld verspricht, das
es nicht gibt, ist schlimmer als keins — es liest sich wie die genauere
Quelle. Entfernt, aus beiden Dateien, mit Test.

**4 — Eine CSS-Regel schlägt die Symbolgröße.** Er hat `width="16"`
gesetzt, richtig und an der richtigen Stelle. Ein einziges
`svg { width: 100% }` in seinem Stilblock hat daraus ein Symbol von
vierhundert Bildpunkten gemacht, das den halben Grundriss verdeckte. Der
dritte CSS-Unfall dieser Familie; § Symbole nennt ihn jetzt samt Lösung.

**5 — Zwei Kleinigkeiten:** `0 hinten / 2 vorne` bei Türen (ein Grundriss
hat kein Vorn — er musste es am Beispielmodell abzählen; jetzt „0 oben,
kleines y") und `node_size` 0,4…3 ohne Einheit (jetzt: ein Faktor, keine
Länge).

**Und ein Fund im Prüfer selbst:** `check_renderer.mjs` kannte
`layout/reset` nicht und hat einen richtigen Editor beschuldigt. Die
Befehlsliste kommt jetzt aus `websocket.py` statt aus einer Liste von
Hand.

**Zum Schema, wonach ich ihn gefragt hatte:** geholfen für die Struktur,
nach zwanzig Minuten zugeklappt. „Die Semantik lebt ausschließlich in
der Prosa." Das ist genau die Rolle, die die README ihm zuweist — und
die einzige Stelle, an der es ihn in die Irre geschickt hat, war Punkt 3.

454 Python-Tests, 389 Node-Tests, alle grün.

---

## 2ba722a — Kimis Editor als Ausstellungsstück, und Groks drei Läufe

**Der Editor kommt rein.** `examples/kimi_editor/` — das einzige
Beispiel im Repo, das zurückschreibt, in fünfzehn Minuten gebaut.
Unrepariert übernommen, samt des Symbols in Plakatgröße, das eine
CSS-Regel in seinem eigenen Stilblock verursacht.

Der Test dafür ist ein anderer als bei den Renderern: Für die
Schreibseite gibt es kein Bild. `tests/test_kimi_editor.py` zieht ihn
durch den Prüfstand, schreibt jeden gesendeten Befehl mit und hält ihn
gegen die **echten** voluptuous-Schemata aus `websocket.py`. Ergebnis:
gültig. Dazu Tests darauf, dass er nie ungefragt schreibt, dass er
Home Assistant nach `is_admin` fragt statt das Modell, und dass er beim
Ziehen nicht auf `0 … 1` klemmt.

**Grok hat alle drei Pakete in acht Minuten gemacht.** Der Provider
läuft sauber durch `check_provider.py` — neun Knoten, fünf Kanten, keine
Warnung. Renderer und Editor zeichnen einen richtigen Grundriss mit
L-Zimmer, Schwenkbögen und Fenstern.

**Beide zeichnen aber keine Geräte.** Nur Beschriftungen, kein einziges
Symbol. Sein Grund steht in den Notizen: „zu riskant ohne genaue
Schema-Kenntnis der SVG-Sicherheit". Damit sind es **zwei von drei**
fremden Renderern, die `icon_sets` aus Vorsicht weggelassen haben —
obwohl in § Symbole eine ausdrückliche Zusicherung steht, dass das SVG
gesiebt ist. Sie stand dreißig Zeilen zu tief. Jetzt steht sie als
erster Absatz des Abschnitts, vor allem anderen. Das war unsere
Reihenfolge, nicht ihre Vorsicht.

**Drei weitere Stellen aus seinen Notizen:**

- **Ein Schreiben kommt als Ereignis zurück.** Er hat gefragt, ob der
  Hub nach `layout/set` ein Ereignis schickt. Er tut es. Jetzt steht
  dort auch, was das für einen Editor heißt: eigene Anzeige sofort
  bewegen, nicht auf die Netzwerkrunde warten.
- **Was ein Renderer nicht herleiten muss.** Er hat einen Weg gebaut,
  um aus `area_id` die Etage nachzuschlagen, falls `floor_id` fehlt. Sie
  fehlt nie. Neuer Abschnitt in § Kennungen: Steht ein Feld im Modell,
  steht es an jedem Gegenstand.
- **Die Capability-Liste.** Vierter unabhängiger Provider, der danach
  fragt. Sie steht jetzt vollständig im Shim, mit der eigentlichen
  Antwort daneben: Alle sieben werden aus dem abgeleitet, was man
  ohnehin übergibt, und die richtige Handlung ist meistens, nichts zu
  setzen. Dazu die `history`-Signatur ausgeschrieben — er hatte
  `(kind, item_id, start, end)` geraten und wäre mit einem Argument zu
  wenig aufgerufen worden.

**Und ein Fund im Werkzeug:** `check_provider.py` ist an
`DataUpdateCoordinator[dict[str, Any]]` gescheitert — die übliche
Schreibweise in Home Assistant. Das Doppel hat eine völlig richtige
Integration schon beim Import abgewiesen, mit einem Fehler, der wie ihr
Fehler aussah.

**Nicht geändert:** Er hat `hidden` als „nur skizziert" gemeldet und
dagegen gefiltert. Dazu gibt es seit Wochen einen eigenen Abschnitt
(„`hidden` ist eine Quittung, keine Aufgabe"). Nicht jede Meldung ist
ein Loch.

467 Python-Tests, 389 Node-Tests, alle grün.

---

## add2695 — Drei Befehle, die nur der eingebaute Renderer kannte

**Anlass:** Beim Zusammenstellen der Unterlagen für die Frage „soll der
Renderer aus dem Hub heraus?" wollte ich belegen, dass die Kopplung
null ist — das mitgelieferte Panel spricht nur dokumentierte Befehle.
Der Beleg ging schief.

**Was gefunden wurde:** Das Panel benutzt `spatial_hub/providers`,
`spatial_hub/diagnostics` und `spatial_hub/entities/facets`.
`RENDERER.md` kannte keinen davon.

Das ist die unangenehmste Sorte Lücke, und sie ist genau das, worum es
in der Frage geht: kein Fehler, den jemand meldet, sondern ein
**Vorsprung des mitgelieferten Renderers, den kein fremder aufholen
kann** — weil er nicht wissen konnte, dass es etwas aufzuholen gibt.
Vier fremde Renderer sind an dieser Stelle vorbeigelaufen, ohne dass
einer von ihnen etwas vermissen konnte.

`diagnostics` ist dabei der wertvollste: Er meldet je Provider, was
verworfen wurde, was in eine Zeitüberschreitung lief und was nach einem
Tippfehler in der Anmeldung aussieht. Genau das Werkzeug, das ein
fremder Integrations-Entwickler braucht — und es war unsichtbar.
`entities/facets` ist die Zutatenliste für den Ebenen-Editor; ohne ihn
kann ein fremder Renderer das Feature gar nicht bauen.

**Was jetzt gilt:** Alle drei stehen in § Was ein Renderer können muss,
mit Rückgabeform und Zweck. Und zwei Tests in
`tests/test_websocket.py` halten es in beide Richtungen fest:

- **Jeder registrierte Befehl steht im Vertrag.** Ein vierter, den nur
  der eingebaute Renderer kennt, kann nicht mehr entstehen.
- **Das Panel benutzt keinen eigenen Befehl.** Das ist der billigste
  Beleg für Austauschbarkeit, den es gibt: Wenn der mitgelieferte
  Renderer mit denselben Befehlen auskommt wie ein fremder, kommt jeder
  fremde aus.

**Dazu zwei neue Prüfpakete** (im Zip, nicht im Repo): `stufe4-test/`
— die letzte Stufe, die nie ein Außenstehender gebaut hat, und die
erste, deren Zielumgebung Home Assistant selbst ist statt einer eigenen
HTML-Seite. Und `trennung-test/`, das gar keinen Code will, sondern ein
Memo zur Architekturfrage, mit Zahlen und der Bitte, streitbar zu sein.

469 Python-Tests, 389 Node-Tests, alle grün.

---

## 8f53f41 — Die Trennungsfrage ist entschieden, und sie hat eine Bedingung

**Anlass:** Ob der mitgelieferte Renderer aus dem Hub heraus soll,
stand seit heute als Sorge im Raum: 11 617 Zeilen Renderer gegen 4 749
Zeilen Hub, und wer installiert, hält das Panel für das Produkt.

Ein externes Modell hat die Frage als Memo beantwortet. Ergebnis:
**vorerst nicht trennen.**

**Das stärkste Argument darin stand hier vorher nicht:** Der eingebaute
Renderer ist der einzige Nutzer der API, der sie unter Druck setzt. Neue
Fähigkeiten entstehen an ihm und fließen von dort in den Vertrag.
Getrennt wird er zum konservativen Client, der nur noch umsetzt, was
sicher ist — und der Vertrag hört auf zu wachsen. Das ist eine Kostenart,
die ich nicht auf der Rechnung hatte.

**Die Bedingung**, ab der die Trennung fällig ist, steht jetzt in
`ROADMAP.md` § F und ist von außen prüfbar:

> Ein fremder Renderer erreicht Stufe 4, und es gibt zwei Provider, die
> nicht wir pflegen.

Beides heute nachweislich unerfüllt — fünf fremde Renderer, der beste
auf Stufe 3; acht Provider, alle unsere. Die Trennung wäre dann die
Formalisierung einer Lage, die schon besteht, statt des Versuchs, sie
herbeizuführen.

**Zwei Empfehlungen übernommen, eine abgelehnt.** Übernommen: den
Vertrag vollständig machen (Stufe 4 steht als Liste da, nicht als
Anleitung — *dass* es `more-info` gibt, sagt das Dokument, *wie* eine
Karte an ihre Verbindung kommt, nicht), und das README beim Hub
anfangen lassen statt beim Panel. Geprüft wird ein zweiter
mitgelieferter Renderer.

Abgelehnt: ein Renderer-Auswahldialog beim ersten Start. Das Projekt hat
sich in Phase 12 auf Zero-Config festgelegt, und eine Frage an jemanden,
der die Antwort noch nicht haben kann, ist kein Standardbeweis, sondern
eine Hürde.

**Ein Fehler im Memo, der festgehalten gehört:** Es behauptet, Stufe 4
sei „nirgends als Vertrag beschrieben". Sie ist beschrieben, nur dünn.
Der Unterschied ist wichtig, weil die Therapie eine andere ist —
ausbauen, nicht anlegen.

**Prüfung:** Zwei Tests. Einer hält fest, dass die Bedingung prüfbar
bleibt und der Gegenbeleg dabeisteht; einer, dass die Begründung zu den
drei Befehlen nicht wieder verschwindet.

471 Python-Tests, 389 Node-Tests, alle grün.

---

## 8e36dc9 — Fünf Läufe von ChatGPT, und der erste Stufe-4-Versuch

**Anlass:** Alle fünf Pakete auf einmal bearbeitet — Renderer, Provider,
Editor, Stufe 4 und das Memo. Das ist der erste Lauf, bei dem alle drei
Frontends den statischen Prüfer **ohne Beanstandung** durchlaufen haben.

Und der erste, bei dem jemand **Stufe 4** versucht hat: Die Karte
benutzt acht Befehle, darunter `area/assign` und `diagnostics` — die,
die vor zwei Stunden noch gar nicht im Vertrag standen.

**Das teuerste Loch: `area/assign` ohne Payload.** Der Befehl stand
dreimal in `RENDERER.md`, und was man ihm schickt, nirgends. Geraten
wurde `{"item_id": node.id, "area_id": …}` — plausibel, weil jeder
andere Befehl `item_id` heißt, und in einer Installation abgewiesen.
Richtig ist `entity_id`, denn der Hub schreibt in Home Assistants
Registry, und die kennt keine Nodes.

Der Abschnitt steht jetzt vollständig da: `entity_id`, `area_id`
(nullable), das optionale `scope`, das man besser nicht angibt, und die
Antwort mit `before`/`after`/`target` für ein Rückgängig, plus
`siblings`.

**Die Verallgemeinerung ist wichtiger als die Reparatur.** Heute Mittag
fehlten drei ganze Befehle im Vertrag; jetzt fehlte die Nutzlast eines
genannten. Ein neuer Test in `tests/test_websocket.py` liest jedes
`vol.Required`/`vol.Optional` jeder Registrierung und verlangt, dass
jedes Feld **in der Umgebung seines Befehls** im Vertrag erklärt wird —
nicht irgendwo im Dokument, denn `entity_id` steht dort ohnehin als
Node-Feld, und genau diese Verwechslung soll er fangen. Gegengeprüft:
Ohne den neuen Abschnitt wird er rot.

**Zwei Widersprüche in meinem eigenen Schema**, beide von ihm gemeldet:
`theme` stand als Pflichtfeld, während die Prosa es optional nennt (der
Hub liefert es immer — das ist eine Eigenschaft dieser Fassung, keine
Zusage). Und die `Opening.side`-Beschreibung sagte noch „0 hinten, 2
vorne", obwohl die Spezifikation seit heute „0 oben (kleines y)" sagt.
Damit ist das Schema zum zweiten Mal die fehlerhafte Abschrift, als die
seine README es ausweist.

**Sein Stufe-4-Fazit, wörtlich:** Die Anforderung sei „technisch nicht
vollständig aus den beiliegenden Dateien allein implementierbar"; die
Lücken lägen „nicht mehr primär im räumlichen Modell, sondern an der
Grenze zum Hostsystem" — Lovelace-Card-API, `hass.callWS`,
`hass-more-info`, der Geräte-Dialog. Das ist die Antwort auf die Frage,
die das Paket gestellt hat, und sie deckt sich mit Kimis Vorhersage im
Memo.

**Und ein Fund im Prüfer selbst, der dritte:** Der Punkt „zwingt
Provider-Symbolen eine Größe auf" hat einen Renderer freigesprochen,
dessen Symbole vierhundert Bildpunkte groß sind — er suchte „irgendwo im
Code steht `width`". Jetzt wird an der Einsetzstelle gesucht, und
`width` **und** `height` müssen dort stehen: Eine Breite ohne Höhe lässt
das Symbol in einer Richtung weiter den Elternkasten füllen. Damit
fallen alle drei ChatGPT-Frontends durch diesen Punkt, und die beiden
Kimi-Beispiele bleiben sauber.

474 Python-Tests, 389 Node-Tests, alle grün.

---

## c0b38ee — Stufe 4 endet nicht am Hub, sondern an Home Assistant

**Anlass:** Kimis Lovelace-Karte, der zweite Stufe-4-Versuch. Seine
Notizen sind die wertvollsten des Tages, weil sie die Frage beantworten,
die das Paket gestellt hat: *Wo musstest du Wissen einsetzen, das in
keiner der Dateien steht?*

Neun Stellen, alle an derselben Grenze — und **ChatGPT hat vier Stunden
vorher dasselbe geschrieben**, unabhängig, in anderen Worten. Beide
enden mit demselben Satz: Die Karte funktioniert, weil sie das Wissen
mitbringen, nicht weil der Vertrag es hergibt.

**Der Vertrag hat einen der beiden aktiv in die Irre geführt.** § Transport
zeigt die Antwortform `{"id":…, "result": {…}}`. Er hat sie wörtlich
genommen und `antwort.result` gelesen — die Bibliothek gibt aber schon
das Ergebnis zurück, nicht den Umschlag. Seine Karte lädt kein Modell.
Das ist kein Missverständnis, das ist eine Falle, die dort stand.

**Neu: § Was ein Renderer können muss → „Wenn der Renderer *in* Home
Assistant läuft".** Acht Zeilen, die Stufe 4 überhaupt erst erreichbar
machen: `hass.connection.sendMessagePromise`, `subscribeMessage`,
`hass.user.is_admin`, das `hass-more-info`-Ereignis, die Navigation über
`location-changed`, `ha-icon`, `window.customCards` und `getCardSize()`.

Nichts davon gehört dem Hub, und genau deshalb stand es nie da. Aber der
Vertrag **fordert** Stufe 4 — und ein Vertrag, der etwas fordert und den
Weg dahin verschweigt, fordert nichts. Dazu ein Hinweis oben in
§ Transport, der eine Karte gar nicht erst hineinschickt.

**`history` ist kein nacktes Array.** Beide haben eines erwartet; einer
hat zusätzlich `timestamp` statt `t` geraten. Der Hub antwortet
`{kind, item_id, hours, series: [{t, value}]}`. Steht jetzt da.

**`area/assign` zum zweiten Mal geraten, zum zweiten Mal falsch** — er
hat `target`, ChatGPT hat `item_id` gesagt, richtig ist `entity_id`.
Beide Läufe liefen gegen die Fassung von heute Nachmittag; die Reparatur
von vorhin war also fällig, und dass zwei unabhängige Modelle
verschieden falsch raten, ist der beste Beleg dafür.

**Nicht geändert:** Er meldet `Floor.kind` als „in der Prosa, nicht im
Schema". Stimmt, aber es ist kein Modellfeld: `kind` an einer Etage ist
etwas, das man **schreibt** — es löst die Etage auf, siehe die
Abschnittstabelle. Im Modell steht es nie.

476 Python-Tests, 389 Node-Tests, alle grün.

---

## 42c6a4c — Ein Wiki, das kein zweiter Vertrag ist

**Anlass:** Das Projekt braucht eine Stelle für alles, was kein Test
prüfen kann — Einstieg, Fehlersuche, Begründungen, die Geschichte der
fremden Läufe. Bisher stand davon nichts irgendwo, oder es steckte
verstreut in README und ROADMAP.

**Die Entscheidung, die dabei wichtiger ist als die Seiten:** Die
Verträge wandern **nicht** ins Wiki. Ein GitHub-Wiki ist ein eigenes
Repository, und über zwanzig Tests lesen `RENDERER.md` und
`SPECIFICATION.md` — dass jeder registrierte Websocket-Befehl darin
steht, dass jedes Feld erklärt ist, dass Prosa und Code dieselben
Vokabeln benutzen. Im Wiki könnte kein Test sie mehr sehen, und sie
wären nach zwei Wochen falsch, ohne dass es jemand merkt.

Die Faustregel steht in `wiki/README.md`: **Was normativ ist, gehört ins
Repository. Was erzählend ist, gehört ins Wiki.** Fängt eine Wiki-Seite
an, Feldnamen aufzuzählen, ist sie an der falschen Stelle.

**Sechs Seiten**, 654 Zeilen, in `wiki/` — im Repo versioniert und
gesichert, von dort ins eigentliche Wiki-Repository zu kopieren:

- `Home` — die eine Seite, die jemand zuerst sieht, mit vier Einstiegen
  je nach Absicht
- `Installation` — HACS, von Hand, und vor allem: was danach zu sehen
  sein soll, ohne dass man etwas einrichtet
- `Wenn-etwas-nicht-geht` — Fehlersuche, angefangen bei
  `spatial_hub/diagnostics`, das die meisten Fragen beantwortet, bevor
  jemand sie stellt
- `Fragen-und-Antworten` — die Entscheidungen und ihre Gründe: warum
  keine Integration beim Namen, warum `0…1`, warum der Garten außerhalb
  liegt, warum das Ereignis keine Daten trägt, warum der Renderer
  vorerst bleibt
- `Fremde-Renderer` — das Verfahren, warum es findet, was Tests nicht
  finden, und die Funde selbst
- `Mitmachen` — mit der ehrlichen Zeile: Ein „nein, und hier ist warum"
  ist mehr wert als ein weiterer eigener Provider

**Prüfung:** Zwei neue Tests halten die Grenze — eine Wiki-Seite darf
keine Feldtabelle bauen, und die Startseite muss auf die Verträge
zeigen, statt sie zu kopieren. Der bestehende Link-Test versteht jetzt
Wiki-Links ohne Endung, prüft sie aber genauso: Ein toter Wiki-Link
kostet denselben Leser.

**Dazu drei Punkte aus Groks Stufe-4-Karte**, dem dritten und saubersten
Lauf dieser Art — und dem einzigen, der `entity_id` bei `area/assign`
richtig geraten hat (die anderen beiden: `item_id`, `target`):

- **Die Kamera muss herausgerechnet werden, bevor geschrieben wird.**
  Gespeichert werden Etagenkoordinaten, nicht was unter dem Zeiger lag.
  Er hat es richtig gemacht und gemeldet, dass es nirgends steht.
- **Rückgängig ist kein eigener Befehl** — es ist `area/assign` noch
  einmal, mit `before` als neuem `area_id`. Dafür steht es in der
  Antwort.
- **Fehler kommen in einer Karte als Ausnahme**, nicht als Antwort, und
  die Form hängt an der Frontend-Fassung.

485 Python-Tests, 389 Node-Tests, alle grün.

## f895c52 — Zwei Angreifer nannten dieselbe Zusage zuerst

**Anlass:** Erste nicht-kooperative Prüfung. Zwei unabhängige
Angriffsläufe setzten „ein Provider kann seinen eigenen Namen nicht
fälschen" an die Spitze ihrer Befunde — und hatten recht. Die Identität
kam vollständig aus der Nutzlast, die der Provider selbst geschrieben
hatte; der Schlüssel im gemeinsamen Dictionary wurde nie gelesen. Dazu
`/\host` als panel_url, Kanten von einem Node auf sich selbst, und das
SVG-Sieb, das beide vermutet, aber nicht prüfen konnten.

**Prüfung:** 489 Tests grün. Vier neue: Namensfälschung, panel_url mit
Backslash und Steuerzeichen, Selbstkante, plus die sechs SVG-Angriffe
wörtlich als Test — keiner kommt durch.

## 7bcf5b2 — Zwei Leser strichen wörtlich dieselben drei Sätze

**Anlass:** Erster Test auf den ersten Eindruck statt auf Umsetzbarkeit.
Zwei Urteile, nahezu deckungsgleich: gleicher Ausstiegspunkt, wortgleich
dieselben drei Sätze zum Streichen, derselbe fehlende Satz. Eines sagte
„nein, würde ich nicht installieren". Dazu zwei vermisste Felder aus dem
Lauf mit echten Integrationen — beide existieren bereits, waren nur nicht
auffindbar.

**Prüfung:** 489 Tests grün, Node-Suite grün. Startseite und README
beginnen jetzt mit dem Grundriss; die Architektur steht hinter einer
angekündigten Linie.

## Store-Migration: der Fehler hinter dem Fehler

**Anlass:** Die Integration startete in einer echten Installation gar
nicht — `TypeError: Store.__init__() got an unexpected keyword argument
'async_migrate_func'`, in der ersten Zeile von `async_setup_entry`, die
den Store anfasst. Das Argument gibt es an `Store` nicht und hat es nie
gegeben; migriert wird durch Erben und Überschreiben von
`_async_migrate_func`.

Der eigentliche Fehler war, dass 490 Tests das nicht sehen konnten: Der
Stub in `conftest.py` nahm das Argument entgegen — mit einem Kommentar
daneben, seine Signatur folge der echten.

**Prüfung:** 490 Tests grün. `LayoutStorageStore` erbt jetzt. Der Stub
nimmt exakt die Argumente der echten Klasse und keines mehr, der
Panel-Stub hat sein `**kwargs` verloren, und ein neuer Test hält fest,
welche Argumente `Store` wirklich hat.
