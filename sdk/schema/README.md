# Schema und Typen

Vier unabhängige Entwickler haben danach gefragt, jeder ohne von den
anderen zu wissen. Hier ist es.

| Datei | Was es beschreibt |
|---|---|
| [`model.schema.json`](model.schema.json) | was der **Hub liefert** — die Antwort auf `spatial_hub/model` |
| [`provider.schema.json`](provider.schema.json) | was eine **Integration zurückgeben darf** — der Rückgabewert von `data` |
| [`spatial-hub.d.ts`](spatial-hub.d.ts) | dieselben Typen für TypeScript-Renderer |

Zwei Schemata und nicht eins, weil es zwei verschiedene Dinge sind. Auf
der Provider-Seite gibt es keine Präfixe, kein `provider_id`, keine
`entities` und keine aufgelösten Positionen — der Hub setzt das alles
davor, danach und dazwischen. Ein einziges Schema für beide Seiten wäre
für keine der beiden richtig.

## Benutzen

**Als Renderer**, ohne Build und ohne Abhängigkeit:

```ts
import type { SpatialModel } from "./spatial-hub";

const model: SpatialModel = message.result;
```

**Als Provider**, wenn du prüfen willst, was du zurückgibst:

```python
import json, jsonschema

schema = json.load(open("sdk/schema/provider.schema.json"))
jsonschema.validate(get_spatial_data(), schema)   # im Test, nicht im Betrieb
```

Im Betrieb braucht es das nicht: Der Hub nimmt an, was er lesen kann, und
sagt in seinen Warnungen, was er weggelassen hat. Das Schema ist die
schnellere Antwort auf dieselbe Frage — vor dem ersten Start statt danach.

## Was hier *nicht* steht

**Die Bedeutung.** Dass `position` die Mitte eines Kastens ist und nicht
seine Ecke, dass Kante `i` von Ecke `i` zu Ecke `i+1` läuft, dass ein
Renderer, der auf `0…1` klemmt, den Garten abschneidet — nichts davon ist
ein Typ. Das steht in [`docs/SPECIFICATION.md`](../../docs/SPECIFICATION.md)
und [`docs/RENDERER.md`](../../docs/RENDERER.md), und ein Schema ist keine
Abkürzung darum herum. Die `description`-Felder hier sind Merkzettel, die
auf die Prosa zeigen, keine zweite Quelle.

Widersprechen sich Prosa und Schema, **gilt die Prosa**. Dann ist das
Schema falsch abgeschrieben, und das ist ein Fehler, den wir hören wollen.

## Dass es noch stimmt

`tests/test_schema.py` prüft drei Richtungen:

1. Das **Demo-Haus** — durch den echten Hub gebaut, mit drei Etagen,
   Außenbereichen, L-förmigem Zimmer, Türen, Fenstern, geankerten Knoten
   und zwei Symbolsätzen — validiert gegen `model.schema.json`.
2. **Jeder Feldname**, den die Tabellen in `SPECIFICATION.md` nennen,
   existiert im Schema. Wer ein Feld dokumentiert und das Schema
   vergisst, wird rot.
3. Die **TypeScript-Interfaces** tragen dieselben Felder wie die
   JSON-Definitionen — Feld für Feld, in beide Richtungen.

Punkt 2 ist der wichtigste. Er ist der Grund, warum diese Dateien nicht
das übliche Schicksal generierter Typen haben.
