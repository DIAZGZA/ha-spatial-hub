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
