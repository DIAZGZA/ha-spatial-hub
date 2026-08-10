# Spatial Hub Renderer Contract

**Version 1.0** · Provider API v1 · gehört zu
[SPECIFICATION.md](SPECIFICATION.md)

Dieses Dokument richtet sich an jemanden, der einen **eigenen Renderer**
schreibt — in JavaScript, in Rust, als Lovelace-Karte, als App, als
WebGL-Szene. Es beschreibt, was der Hub zusagt und was ein Renderer dafür
tun muss.

Es ist das Gegenstück zur Spezifikation: dort steht, was ein *Provider*
liefert und was der Hub daraus macht. Hier steht, was am anderen Ende
herauskommt.

Die Felder, um die es geht, gibt es auch als Typen:
[`sdk/schema/spatial-hub.d.ts`](../sdk/schema/spatial-hub.d.ts) und
[`model.schema.json`](../sdk/schema/model.schema.json). Sie sagen, *welche*
Felder es gibt — was sie bedeuten, steht nur hier.

> **Warum es das gibt.** Ein externer Entwickler hat versucht, aus dem
> öffentlichen Vertrag heraus einen Renderer zu bauen — ohne eine Zeile
> des mitgelieferten zu übernehmen. Es ging. Aber an sechs Stellen musste
> er in den Quelltext sehen, weil die Antwort nirgends normativ stand.
> Jede dieser sechs Stellen steht jetzt hier.

---

## § Transport

Der Hub spricht ausschließlich über die WebSocket-API von Home Assistant.
Er bringt kein eigenes Protokoll mit und keinen eigenen Endpunkt.

```
Endpunkt          /api/websocket
Authentifizierung Home Assistant, unverändert (auth_required → auth → auth_ok)
```

Jede Nachricht trägt eine vom Aufrufer vergebene, aufsteigende `id`.

```jsonc
// Anfrage
{ "id": 1, "type": "spatial_hub/model" }

// Erfolg
{ "id": 1, "type": "result", "success": true, "result": { … } }

// Fehler
{ "id": 1, "type": "result", "success": false,
  "error": { "code": "not_found", "message": "…" } }

// Ereignis (zu einem laufenden Abonnement)
{ "id": 2, "type": "event", "event": { "reason": "state" } }
```

Das ist Home Assistants eigener Rahmen, nicht unserer. Wer eine
Client-Bibliothek benutzt (`home-assistant-js-websocket` und die
Entsprechungen), bekommt ihn geschenkt — und bekommt dann **das
Ergebnis** zurück, nicht diesen Umschlag. Ein unabhängiger Entwickler
hat `antwort.result` gelesen, wo die Bibliothek schon das Modell
zurückgab, und stand vor einer leeren Karte.

> **Baust du eine Lovelace-Karte?** Dann überspring diesen Abschnitt:
> Kein Token, kein Handschlag, keine eigene `id`-Zählung. Siehe
> § Was ein Renderer können muss → *Wenn der Renderer in Home Assistant
> läuft.*

### Ohne Bibliothek

Wer eine eigene Seite baut, hat keine Bibliothek, die ihm den Rahmen
schenkt — und muss den Handschlag selbst führen. Die Zeile oben nennt
ihn, zeigt ihn aber nicht; jeder unabhängige Renderer hat ihn bisher
erraten. Er ist kurz:

```js
// http://host:8123  →  ws://host:8123/api/websocket   (https → wss)
const socket = new WebSocket(
  base.replace(/^http/, "ws").replace(/\/$/, "") + "/api/websocket",
);

socket.onmessage = (event) => {
  const message = JSON.parse(event.data);
  if (message.type === "auth_required") {
    socket.send(JSON.stringify({ type: "auth", access_token: token }));
    return;                       // hier noch keine `id`
  }
  if (message.type === "auth_ok") start();          // ab jetzt mit `id`
  if (message.type === "auth_invalid") fail(message.message);
};
```

Zwei Punkte, an denen es sonst klemmt:

- **`auth` trägt keine `id`.** Die Zählung beginnt erst nach `auth_ok`.
- **Home Assistant spricht zuerst.** `auth_required` kommt ungefragt;
  wer beim Öffnen sendet, sendet zu früh.

Das ist Home Assistants Protokoll, nicht unseres — der Hub ist an dieser
Stelle gar nicht beteiligt. Es steht hier, weil ein Renderer ohne diesen
Absatz nicht bis zum ersten Befehl kommt.

### Fehlercodes

Ein Renderer MUSS auf diese Codes unterschiedlich reagieren können. Sie
sind Home Assistants Standardcodes; der Hub erfindet keine eigenen.

| Code | Wer sendet ihn | Was ein Renderer tun sollte |
|---|---|---|
| `not_found` | Hub — nicht eingerichtet, oder Node/Bereich/Provider gibt es nicht mehr | Modell neu holen; die Welt hat sich unter dem Renderer bewegt |
| `invalid_format` | Hub — die Nachricht passt nicht zum Schema, oder ein Hintergrundbild ist zu groß | Fehler im Renderer oder in der Eingabe; melden, nicht wiederholen |
| `action_failed` | Hub — der **Provider** hat die Aktion abgelehnt | Dem Benutzer die `message` zeigen; sie kommt vom Provider und ist für ihn geschrieben |
| `unauthorized` | Home Assistant — der Befehl ist `require_admin` | Die Schaltfläche gar nicht erst zeigen, statt die Fehlermeldung |

`spatial_hub/action` und `spatial_hub/area/assign` sind
administratorpflichtig. Ein Renderer SOLL das an
`user.is_admin` erkennen und die Bedienelemente weglassen — eine
Schaltfläche, die zuverlässig scheitert, ist schlechter als keine.

Woher der Wert kommt, stand hier lange nicht, und ein unabhängiger
Editor hat die Prüfung deshalb ganz weggelassen — „ich bekomme das Feld
nicht vom Server". Er ist nicht im Modell, denn er gehört nicht dem Hub:

```jsonc
{ "id": 3, "type": "auth/current_user" }
// → { "result": { "id": "…", "name": "Jan", "is_admin": true } }
```

Das ist Home Assistants eigener Befehl, direkt nach `auth_ok` zu
schicken. Der Hub ist daran nicht beteiligt und erfährt auch nichts
davon.

Ein Fehler ist **nie** ein Grund, das Modell zu verwerfen. Was gezeichnet
ist, bleibt gezeichnet.

---

## § Der kleinste Renderer

Zwei Befehle, und das Haus steht:

```js
const model = await connection.sendMessagePromise({ type: "spatial_hub/model" });

await connection.subscribeMessage(
  () => refresh(),                       // → erneut spatial_hub/model
  { type: "spatial_hub/subscribe" },
);
```

Mehr ist für eine reine Anzeige nicht nötig. Das Ereignis trägt
absichtlich **nur einen Grund** und keine Nutzdaten:

```json
{ "reason": "state" }                       // ein Gerät hat sich geändert
{ "reason": "registry" }                    // Räume, Etagen, Geräte in Home Assistant
{ "reason": "registry,state" }              // beides, zusammengefasst
{ "reason": "layout" }                      // jemand hat etwas verschoben
{ "reason": "options" }                     // Einstellungen der Integration
{ "reason": "manual" }                      // ohne näheren Grund
{ "reason": "spatial_hub_data_updated" }    // ein Provider meldet neue Daten
{ "reason": "spatial_hub_provider_registered" }
{ "reason": "spatial_hub_provider_removed" }
```

**Ein Renderer DARF sich auf diese Zeichenkette nicht verlassen.** Sie
ist ein Protokollhinweis, keine Aufzählung: Änderungen aus der Registry
werden über eine halbe Sekunde gesammelt und dann mit Komma verbunden
ausgeliefert (`"registry,state"`), und neue Gründe kommen dazu, ohne
dass das eine neue API-Fassung wäre.

Die einzige richtige Reaktion auf **jeden** Grund ist dieselbe: das
Modell neu holen. Genau deshalb steht im Ereignis kein Inhalt. Eine
teilweise Aktualisierung wäre eine zweite Wahrheit neben dem Modell, und
die erste, die auseinanderläuft.

> Für sehr große Installationen ist ein Delta-Kanal vorgesehen, aber
> nicht gebaut. Er käme als **zusätzlicher** Befehl, nie als Änderung an
> `subscribe`: ein Renderer, der heute funktioniert, funktioniert dann
> weiter.

---

## § Das Modell

`spatial_hub/model` liefert den vollständigen räumlichen Zustand. Es gibt
keinen zweiten Abruf, keine Nachladung, keine Referenz, die aufgelöst
werden müsste.

| Feld | Pflicht für den Renderer | Bedeutung |
|---|---|---|
| `api_version` | **lesen** | Siehe § Versionen |
| `floors` | ja | Etagen, von unten nach oben |
| `areas` | ja | Räume, Außenbereiche, virtuelle Flächen, Service |
| `nodes` | ja | Geräte |
| `edges` | ja | Verbindungen |
| `layers` | ja | Ebenen, gruppiert nach Provider |
| `providers` | ja | Wer geliefert hat, mit Fähigkeiten und Warnungen |
| `theme` | nein | Farben und Formen; ohne sie eigene wählen |
| `icon_sets` | nein | Eigene Symbole der Provider, siehe § Symbole |
| `shapes` | nein | Freie Formen im Grundriss |
| `hidden` | **nein** | Was der Benutzer ausgeblendet hat — siehe unten, es ist kein Filter |
| `user` | — | **gibt es nicht.** Wer der Benutzer ist, weiß Home Assistant, nicht der Hub — siehe § Transport |
| `custom_layers`, `custom_layers_are_default` | **nein** | Editor-Sache, siehe unten |

### Drei Felder an Bereichen, die keiner Tabelle entstammen

Der Hub legt sie beim Zusammenbauen dazu. Sie stehen im Modell, in keiner
Spezifikationstabelle, und drei unabhängige Entwickler haben sie als
„unbekannte Felder" gemeldet — einer hat deshalb an der falschen Stelle
nachgesehen, welcher Bereich draußen liegt.

| Feld | Was es sagt |
|---|---|
| `outdoor` | `true` an jedem Bereich mit `kind == "outdoor"`. **Dasselbe zweimal**, aus Bequemlichkeit für die Hausansicht. Frag nach `kind`, nicht danach. |
| `surface` | Was draußen unter den Füßen liegt: `lawn`, `paved`, `water`. Aus dem Namen geraten, vom Benutzer überschreibbar. Drinnen bedeutungslos. |
| `auto` | `false`, sobald jemand diesen Bereich selbst verschoben hat. Bei Geräten heißt dasselbe Feld `metadata.auto_position`. |

Keins davon musst du zeichnen. Sie stehen hier, damit niemand mehr rät,
ob sie etwas bedeuten, das er übersieht.

### `hidden` ist eine Quittung, keine Aufgabe

Der Name führt in die Irre, und deshalb steht es hier ausdrücklich:

> **Was ausgeblendet ist, steht gar nicht erst in `nodes` und `areas`.**
> Der Hub hat es beim Zusammenbauen entfernt.

`hidden` ist die *Liste dessen, was fehlt* — nicht die Liste dessen, was
ein Renderer noch herausfiltern müsste:

```json
{ "nodes": [ { "id": "demo:alt", "label": "Altes Gerät" } ],
  "areas": [ { "id": "keller",  "name": "Keller" } ] }
```

Nur `id` und ein Name, sonst nichts — der Rest wäre ja gerade das, was
niemand sehen soll.

**Ein Renderer, der nur anzeigt, ignoriert das Feld vollständig.** Es
steht im Modell, damit ein Editor einen Knopf „wieder einblenden"
anbieten kann, ohne einen zweiten Befehl zu brauchen. Wer versucht,
`nodes` gegen `hidden` zu filtern, tut Arbeit, die schon getan ist.

> Diese Zeile stand vorher unter Stufe 1 als „`hidden` beachten". Ein
> unabhängiger Renderer las die Tabellenzeile, fand im Beispielmodell
> zwei leere Listen und konnte nicht entscheiden, was zu tun ist. Ein
> Feld, dessen Form nirgends steht und das im Beispiel leer ist, ist
> nicht dokumentiert, sondern nur erwähnt.

### `custom_layers` gehört dem Editor

`custom_layers` beschreibt, wie der Benutzer *generische* Ebenen
zugeschnitten hat — welche Entitäten ohne eigenen Provider zu einer
Ebene zusammengefasst werden. Der Hub hat das beim Zusammenbauen bereits
angewandt: die entstandenen Ebenen stehen ganz normal in `layers`,
ihre Geräte in `nodes`.

**Ein Renderer, der nicht bearbeitet, ignoriert das Feld vollständig.**
Es steht im Modell, damit ein Editor es anzeigen kann, ohne einen
zweiten Befehl zu brauchen. Wer es zeichnet, zeichnet die Konfiguration
statt des Hauses.

---

## § Koordinaten

Ein Punkt ist **auf seine Etage normiert**, nicht auf Pixel:

```
x  0 … 1   links → rechts
y  0 … 1   hinten → vorn
z  optional, siehe unten
```

Das Haus belegt `0 … 1` in beiden Achsen. Außenbereiche liegen
**außerhalb** dieses Bereichs — ein Garten vor dem Haus hat `y > 1`, und
Werte unter 0 sind genauso normal. Ein Renderer, der bei 0 und 1
abschneidet, schneidet den Garten ab.

Das gilt für **alle** Ortsangaben im Modell, mit einer Ausnahme:

| Angabe | Bezugssystem |
|---|---|
| `node.position` | Etage |
| `area.position` | Etage (Mittelpunkt) |
| `area.size` | Etage (Breite und Tiefe) |
| `floor.outline`, `floor.plot` | Etage |
| `shapes[].points` | **Etage** — dasselbe System wie `position` |
| `area.shape` | **Raumkasten**, `0 … 1` innerhalb von `position`/`size` |
| `area.doors[].at`, `.width` | **Wandanteil**, `0 … 1` entlang der Kante |
| `area.windows[]` | wie `doors` |

Die Ausnahme ist Absicht: die Kontur eines Raumes soll ihre Form
behalten, wenn er größer gezogen wird, und eine Tür soll dort bleiben,
wo sie war.

### Rechne in Pixel, nicht in Etagen-Einheiten

Es ist verlockend, die Koordinaten direkt als `viewBox` zu nehmen —
`viewBox="-0.4 -0.4 1.8 1.8"`, und schon zeichnet man mit den Zahlen aus
dem Modell. **Tu das nicht.** Rechne einmal um und zeichne in Pixeln:

```js
const scale = Math.min(breite, höhe) / (1 + 2 * margin);   // margin = floor.outdoor_margin
const px = (p) => ({
  x: (p.x + margin) * scale,
  y: (p.y + margin) * scale,
});
```

Danach ist alles gewöhnliches Web: `font-size: 13px` ist dreizehn Pixel,
`stroke-width: 1` ist ein Strich, ein Symbol mit `24` ist 24 Pixel groß.

Der `viewBox`-Weg ist **nicht falsch**, aber er stellt eine Falle auf,
in die bisher jeder getreten ist, der sie versucht hat: er erklärt eine
Einheit zum ganzen Haus, und damit muss *jede* Länge in diesen Einheiten
stehen — auch die aus dem Stylesheet.

```css
/* im viewBox-Weg, wenn eine Einheit das Haus ist: */
.raumname { font-size: 0.035px; }   /* dreizehn px wären 13 Häuser hoch */
```

> Zwei unabhängige Renderer sind hier gescheitert, der zweite **nachdem
> er diese Warnung gelesen hatte** — er zitiert sie in seinen Notizen und
> schrieb im Stylesheet trotzdem `font-size: 13px`. Ein Grundriss war
> jedes Mal korrekt gezeichnet und jedes Mal von einem einzigen Raumnamen
> vollständig zugedeckt. Deshalb steht hier jetzt eine Empfehlung und
> nicht mehr nur eine Warnung: `px` im Stylesheet ist der Reflex, und
> gegen einen Reflex hilft kein Hinweis, sondern nur ein anderer Weg.

Wer trotzdem im `viewBox` zeichnet, prüft eine Sache: **jede Zahl in
einer CSS-Regel, die ein SVG-Element trifft**, muss dann kleiner als 1
sein — `font-size`, `stroke-width`, `r`, `dasharray`. Steht dort eine
zweistellige Zahl, ist es ein Fehler.

### Jedes Gerät hat eine Position

`node.position` ist auf der Leitung **nie `null`**. Die Spezifikation
erlaubt einem *Provider*, sie wegzulassen — der Hub setzt dann selbst
eine: Mitte des Bereichs, sonst Mitte der Etage, mehrere Geräte
nebeneinander statt aufeinander. Was der Renderer bekommt, ist bereits
platziert.

Der Hub vermerkt das mit `metadata.auto_position: true`. Ein Renderer
DARF das benutzen, um geratene Orte zurückhaltender zu zeichnen. Er DARF
solche Geräte **nicht** weglassen — ein Gerät, das im Haus ist, aber
nicht im Bild, ist der schlimmere Fehler.

### Kanten über Etagengrenzen

Eine Etagenansicht zeigt eine Etage. Liegt nur *ein* Ende einer Kante
auf der gezeigten Etage, SOLL der Renderer sie weglassen oder am Rand
andeuten — eine Linie, die ins Nichts läuft, behauptet eine Nähe, die
es nicht gibt. In einer gestapelten Ansicht, die mehrere Etagen
gleichzeitig zeigt, wird sie ganz normal gezeichnet: dort sind beide
Enden sichtbar.

### `z` ist ein Hinweis, kein Maß

`position.z` ist optional und **nicht in Metern**. Es ist keine Höhe über
dem Boden und keine Etagenhöhe — der Hub kennt beide nicht. Es ist die
Möglichkeit für einen Provider, einer dritten Achse eine Bedeutung zu
geben, die *er* kennt, und für einen Renderer, sie zu benutzen, wenn er
kann.

Ein 2D-Renderer MUSS `z` ignorieren dürfen, ohne dass etwas falsch wird.
Ein 3D-Renderer SOLLTE es als relatives Maß behandeln und niemals so,
als stünde dort eine physikalische Länge.

---

## § Kennungen

Jede Kennung, die ein Renderer zu sehen bekommt, trägt den Provider als
Präfix:

```
demo:cco            ein Node
demo:cco__pl-wohn   die Kante dazwischen
```

Das gilt auch für `edge.source` und `edge.target` — sie nennen Nodes
**mit** Präfix und lassen sich deshalb direkt gegen `node.id` vergleichen.

> Die Spezifikation sagt an dieser Stelle „Node-IDs ohne Namespace", und
> das stimmt: sie beschreibt, was ein *Provider* schreibt. Er benennt
> seine eigenen Geräte ohne Präfix, und der Hub setzt es beim Anmelden
> davor, damit zwei Provider beide einen `router` haben dürfen. Für einen
> Renderer ist der Satz dort trotzdem irreführend — ein unabhängiger
> Renderer-Entwickler ist darüber gestolpert und hat sich am
> Beispielmodell orientiert, was richtig war.

### Was ein Renderer nicht selbst herleiten muss

Der Hub liefert **jedes Gerät fertig eingeordnet**: `area_id` und
`floor_id` stehen an jedem Node, auch dort, wo der Provider nur einen
Bereich genannt hat oder gar nichts. Dasselbe gilt für `position` —
siehe § Koordinaten — und für `provider_id` und `layer_id`.

Ein Renderer, der aus `area_id` die Etage nachschlägt, weil das Feld
vielleicht fehlen könnte, baut einen Weg, den nie jemand geht. Ein
unabhängiger Renderer hat genau das getan und es als Unklarheit gemeldet;
hier ist die Antwort: **Wenn ein Feld im Modell steht, steht es an jedem
Gegenstand.** Optional ist, was der Hub nicht wissen kann — `metres`,
`plot`, `background` —, und das ist dann `null` und nicht abwesend.

Ein Renderer soll das Präfix **nicht auseinandernehmen**, um den Provider
zu ermitteln. Dafür gibt es `provider_id`. Die Kennung ist eine Kennung:
undurchsichtig, stabil, und das Einzige, was Layout-Überschreibungen
wiederfinden lässt.

Auch nicht zum Anzeigen: **`label` ist nie leer.** Nennt der Provider
keine Beschriftung, setzt der Hub seine eigene Kennung ein — ohne
Präfix, also genau das, was ein `id.split(":")[1]` liefern würde.

```js
const name = node.label;              // reicht immer
const name = node.label || node.id.split(":")[1];   // nie nötig
```

> Ein unabhängiger Renderer hat den zweiten Weg als Notnagel geschrieben.
> Er läuft nie an, aber er steht da — und der nächste, der ihn liest,
> hält das Zerlegen für vorgesehen.

---

## § Ebenen und Sichtbarkeit

Das ist die Stelle, an der ein externer Entwickler hängen geblieben ist,
und deshalb steht sie hier als ausdrückliche Regel:

> **Ein Node gehört zur Sichtbarkeit seines Providers, nicht zu einer
> einzelnen Ebene.**

Ein Node trägt `provider_id` **und** `layer_id`, beide vom Hub gesetzt.
Für die Sichtbarkeit zählt nur das erste, und das ist der Punkt: ein
Provider kann mehrere Ebenen haben, aber seine Geräte gehen nicht mit
einer einzelnen davon unter.

> Beide standen bis Version 1.1 nur in `metadata`. Ein unabhängiger
> Renderer, der diesen Abschnitt wörtlich befolgt hat, bekam
> `undefined` und zeichnete **nichts** — die Sichtbarkeitsregel hängt
> genau an diesem Feld. Sie stehen jetzt dort, wo dieser Vertrag
> hinzeigt; in `metadata` bleiben sie zusätzlich stehen, damit niemand
> bricht, der sie dort gefunden hat.

```
Provider „acme"
 ├── Ebene A   sichtbar
 ├── Ebene B   unsichtbar
 └── Nodes     → sichtbar, weil *eine* Ebene sichtbar ist
```

Daraus folgt für den Renderer:

```js
const visible = (node) =>
  layers.some((layer) => layer.provider_id === node.provider_id && layer.visible);
```

`layer_id` sagt, auf welcher seiner Ebenen ein Gerät liegt — ein Provider
darf das pro Gerät angeben, und der Hub trägt es weiter. Es ist ein
Hinweis zum Ordnen und Beschriften, **nicht** zum Ausblenden: eine
ausgeschaltete Ebene nimmt ihre Geräte nicht mit, solange eine andere
Ebene desselben Providers sichtbar ist. Wer wirklich getrennt schalten
will, hat zwei Provider.

`z_index` und `opacity` einer Ebene gelten für alles, was von diesem
Provider kommt. Bei mehreren sichtbaren Ebenen SOLL der Renderer den
höchsten `z_index` und die höchste `opacity` nehmen — sichtbar ist
sichtbar.

---

## § Symbole

> **Das SVG hier ist sicher und darf ohne weitere Prüfung ins Dokument.**
> Der Hub hat es bei der Anmeldung gesiebt. Einzelheiten weiter unten —
> aber wer nur diese Zeile liest, hat genug gelesen.

Der Satz steht bewusst vor allem anderen. Zwei unabhängige Renderer
haben `icon_sets` **ganz weggelassen** und in ihren Notizen denselben
Grund genannt: zu riskant, fremdes SVG ins eigene Dokument zu setzen.
Beide hatten recht, vorsichtig zu sein, und beide haben eine Zusage
übersehen, die dreißig Zeilen tiefer stand. Ein Grundriss ohne Symbole
ist das Ergebnis, und der Vertrag verbietet ihn — es war also unsere
Reihenfolge, nicht ihre Vorsicht.

`icon_sets` enthält die eigenen Symbole der Provider, nach Provider-ID
und darin nach Schlüssel:

```json
{ "acme": { "mdi:router": { "svg": "<svg …>", "default_color": "#4caf50" } } }
```

Die Reihenfolge beim Zeichnen eines Node:

1. `icon_sets[node.provider_id][node.icon]` — das eigene Symbol
2. `node.icon` — der MDI-Name
3. `providers[…].icon` — das Symbol des Providers selbst, als MDI-Name

Dasselbe steht ein zweites Mal in `providers[…].icon_set`, weil ein
Provider seine Anmeldung dort mitbringt. Es ist derselbe Inhalt, nicht
ein zweiter — nimm `icon_sets`, dort steht alles beieinander und du
brauchst den Provider nicht erst zu suchen.

Ein Renderer DARF Geräte **nicht** als anonyme Punkte zeichnen. Gemeint
ist das Aussehen, nicht der Ort: ein Gerät bekommt ein Symbol, keinen
namenlosen Kreis. Es ist **kein** Grund, ein Gerät wegzulassen — siehe
§ Koordinaten, jedes Gerät im Modell hat eine Position.

### Das SVG ist sicher

> **Zusicherung des Hubs:** Was in `icon_sets[…].svg` steht, ist
> gesäubert und darf ohne weitere Prüfung ins Dokument gesetzt werden.

Der Hub siebt jedes Provider-SVG einmal bei der Anmeldung
(`custom_components/spatial_hub/svg.py`). Übrig bleibt, was zeichnet:
Formen, Pfade, Gruppen, Text, Verläufe, und von den Attributen die für
Geometrie und Farbe. Nicht übrig bleibt alles, was ausführt (`script`,
`on…`), alles, was nachlädt (`image`, `use`, `foreignObject`) und jede
URL, die nicht in dieselbe Zeichnung zeigt.

Diese Grenze liegt **im Hub und nicht im Renderer**, weil sie sonst in
jedem Renderer noch einmal läge — in JavaScript, in Rust, in Kotlin,
jeder mit eigenen Lücken. Ein Renderer darf zusätzlich säubern; er muss
es nicht.

Ein Symbol, das nichts Zeichenbares enthielt, fehlt einfach. Der
Rückfall auf den MDI-Namen ist dann der normale Weg, nicht der
Ausnahmefall.

### Aber die Größe gehört dem Renderer

Ein Symbol kommt als vollständiges `<svg>` mit eigenem `viewBox` und
**ohne brauchbare Eigengröße**. Wer es einfach einsetzt —

```js
holder.innerHTML = iconSet[node.icon].svg;   // ← so nicht
```

— bekommt ein Symbol, das sich nimmt, was der umgebende Kasten hergibt,
und das ist beim ersten Versuch der halbe Bildschirm. Genau das ist
passiert, als ein unabhängiger Renderer diesen Abschnitt buchstabengetreu
befolgt hat: der Grundriss stand korrekt da, und darüber lagen zwei
Symbole in Plakatgröße.

Der Renderer bestimmt die Größe, immer:

```js
const box = 18;                              // in seinen eigenen Einheiten
holder.innerHTML = iconSet[node.icon].svg;
const drawing = holder.firstElementChild;
drawing.setAttribute("width", box);
drawing.setAttribute("height", box);
drawing.removeAttribute("style");            // falls doch eine Größe drinsteht
```

In SVG geht dasselbe über ein `<foreignObject>` oder ein `<symbol>` mit
`<use>`; entscheidend ist nur, dass Breite und Höhe von außen kommen. Der
`viewBox` des Symbols bleibt dabei unangetastet — er ist die
Zeichenanweisung, nicht die Größe.

### Und eine CSS-Regel schlägt beides

```css
svg { width: 100%; height: 100%; }     /* ← trifft auch jedes Symbol */
```

Diese Regel ist für die Zeichenfläche gedacht und trifft den Selektor
nach dem sie benannt ist: **jedes** `<svg>` im Dokument, auch die, die
aus `icon_sets` kommen. CSS schlägt die Attribute `width` und `height`,
also gewinnt sie gegen die Größe, die der Renderer zwei Absätze weiter
oben sorgfältig gesetzt hat.

Ein unabhängiger Editor ist genau so gestrandet: Er hat `width="16"` und
`height="16"` gesetzt, richtig und an der richtigen Stelle, und ein
einziges `svg { … }` in seinem Stilblock hat daraus ein Symbol von
vierhundert Bildpunkten gemacht, das den halben Grundriss verdeckte.

**Gib der Zeichenfläche eine Kennung und dem Symbol eine Klasse.**

```css
#scene > svg { width: 100%; height: 100%; }
.icon      { width: 18px; height: 18px; }
```

Es ist derselbe Fehler wie `font-size: 13px` in einer Zeichnung, deren
Einheit das ganze Haus ist — und er ist jetzt dreimal passiert. Ein
Renderer lebt in zwei Koordinatensystemen und zwei Kaskaden; die Regeln,
die für das eine gelten, richten im anderen Schaden an.

---

## § Räume, Türen und Fenster

Alles hier ist **Stufe 2** und optional — ein Renderer, der Räume als
Rechtecke zeichnet, ist ein gültiger Renderer. Aber es stand bisher nur
als Zeile in der Koordinatentabelle, und ein unabhängiger Renderer hat
Türen und Fenster deshalb ausdrücklich weggelassen: „zu unklar". Das war
kein Urteil über die Idee, sondern über diesen Abschnitt, den es noch
nicht gab.

### Der Umriss

`area.shape` ist ein Polygon **im Kasten des Raums**: `0 … 1` innerhalb
von `position`/`size`, nicht in Etagenkoordinaten. Es überlebt damit
Verschieben und Vergrößern des Raums — eine Nische bleibt eine Nische.

Die Achsen zeigen wie überall sonst: `x` nach rechts, **`y` nach unten**.
Dasselbe System wie `position`, also ohne Umrechnung.

```js
const outline = area.shape || [ {x:0,y:0}, {x:1,y:0}, {x:1,y:1}, {x:0,y:1} ];
const punkt = (p) => ({
  x: area.position.x - area.size.width  / 2 + p.x * area.size.width,
  y: area.position.y - area.size.height / 2 + p.y * area.size.height,
});
```

Fehlt `shape`, ist der Raum das Rechteck oben — genau diese vier Ecken,
in genau dieser Reihenfolge. Das ist keine Kosmetik, denn:

### Die Kanten sind durchnummeriert

**Kante `i` läuft von Ecke `i` zu Ecke `i+1`**, die letzte zurück zur
ersten. Beim Rechteck heißt das: `0` oben, `1` rechts, `2` unten,
`3` links.

Darauf beziehen sich Türen und Fenster:

```json
{ "side": 0, "at": 0.35, "width": 0.22, "kind": "slide" }
```

| Feld | Bedeutung |
|---|---|
| `side` | welche Kante — Index in `shape` (oder ins Rechteck) |
| `at` | die **Mitte** der Öffnung, `0 … 1` von Ecke `side` zur nächsten |
| `width` | wie breit, als Anteil **dieser** Kante |
| `kind` | `"slide"` für eine Schiebetür; fehlt es, ist es eine Drehtür |

Die Öffnung reicht also von `at - width/2` bis `at + width/2`. Ein
`side`, den es im Polygon nicht gibt, wird **weggelassen** — eine halb
erfundene Öffnung wäre schlimmer als gar keine.

`doors` und `windows` sind zwei getrennte Listen und keine Liste mit
einem Feld „Art". Sie werden verschieden gezeichnet: eine Tür hat eine
Angel und einen Schwenkbogen, ein Fenster hat eine Brüstung. Getrennt zu
speichern erspart jeder Stelle im Bild die Frage, was das Ding gerade
ist.

### Welche Wand außen liegt

Der Vertrag verlangte „Außenwand am stärksten, Innenwände leiser" und
nannte kein Kriterium. Ein unabhängiger Renderer hat es sich selbst
hergeleitet und richtig hergeleitet — aber raten musste er:

**Eine Wand ist innen, wenn sie mit der Wand eines anderen Raums
zusammenfällt.** Sonst ist sie außen. Zwei Bedingungen, und die zweite
wird gern vergessen:

1. Die beiden Kanten liegen aufeinander (mit Toleranz — gezeichnete
   Grundrisse treffen sich selten auf die dritte Nachkommastelle).
2. Sie laufen ein Stück **nebeneinander her**. Zwei Räume, die sich in
   einer Ecke berühren, teilen keine Wand; sie treffen sich in einem
   Punkt.

Bereiche mit `kind: "outdoor"` zählen dabei nicht mit. Eine Terrasse, die
an der Hauswand liegt, macht diese Wand nicht zur Innenwand.

> Trägt ein Bereich eine Liste `unjoined`, hat der Benutzer die
> Verbindung zu den dort genannten Räumen ausdrücklich getrennt. Dann
> gilt die Wand als außen, obwohl die Geometrie etwas anderes sagt — die
> Entscheidung des Benutzers schlägt die Rechnung.

### Was `room_style` bedeutet

Drei Werte, die bisher nur aufgezählt waren:

| Wert | Was gezeichnet wird |
|---|---|
| `filled` | Fläche gefüllt, Wände darüber |
| `outline` | nur die Wände, keine Füllung |
| `none` | weder noch — der Raum ist da, aber unsichtbar; Geräte bleiben |

`none` ist kein Versehen: Es gibt Pläne, auf denen nur die Geräte und
ihre Verbindungen zählen und der Grundriss stört.

### Was ein Renderer daraus macht, ist seine Sache

Der Hub speichert diese Felder und **liest sie nie**. Ob eine Tür ein
Bogen wird, eine Lücke in der Wand oder ein dickerer Strich, entscheidet
allein, wer zeichnet. Das Mindeste, das etwas bringt, ist die Lücke: die
Wand an dieser Stelle nicht durchziehen. Alles Weitere ist Kür.

---

## § Zurückschreiben

Bis hierher liest ein Renderer nur. Ab hier ändert er etwas, und darum
stehen die Befehle jetzt vollständig da statt nur namentlich in der
Stufenliste — ein falsch geratenes Feld wird von Home Assistant
abgewiesen, und der Benutzer sieht bloß, dass sein Zug nicht gespeichert
wurde.

### Die Anordnung: `layout/set` und `layout/reset`

```jsonc
{ "id": 7, "type": "spatial_hub/layout/set",
  "section": "areas",              // nodes | layers | floors | areas | settings
  "key": "kueche",                 // die Kennung, buchstäblich wie im Modell
  "values": { "position": { "x": 0.42, "y": 0.61 } } }
```

Nur die Felder, die du wirklich änderst. `values` nimmt genau die
Schlüssel des jeweiligen Abschnitts — was dort nicht vorgesehen ist,
lässt Home Assistant gar nicht erst durch, samt Tippfehler.

### Was in welchen Abschnitt gehört

| `section` | `key` | `values` |
|---|---|---|
| `nodes` | `node.id`, **mit** Präfix (`demo:cco`) | `position` · `icon` · `color` · `scale` · `rotation` · `label_offset` · `hidden` |
| `areas` | `area.id`, **ohne** Präfix (`kueche`) | `position` · `size` · `color` · `hidden` · `kind` · `in_sandwich` · `single_only` · `shape` · `unjoined` · `doors` · `windows` · `background` |
| `floors` | `floor.id` (`eg`) | `name` · `order` · `background` · `aspect` · `in_sandwich` · `outline` · `kind` · `plot` · `metres` |
| `layers` | `layer.id` (`demo_layer`) | `visible` · `z_index` · `opacity` |
| `settings` | `"view"` | `theme` · `custom_layers` · `custom_shapes` |

**Der `key` ist buchstäblich die Kennung, die im Modell steht** — nicht
mehr und nicht weniger. Hier stand einmal „mit Präfix", und das war für
Bereiche und Ebenen falsch: Nur Nodes tragen einen, weil nur sie von
einem Provider kommen. Ein Bereich heißt `kueche`, weil Home Assistant
ihn so nennt, und eine Ebene heißt, wie ihr Provider sie genannt hat.

> Ein unabhängiger Editor hat den Widerspruch gemeldet — Beispielzeile
> und Kommentar in derselben Zeile sagten Verschiedenes, und er musste
> raten. Er hat richtig geraten und es trotzdem aufgeschrieben.

Zwei Zeilen dieser Tabelle sind der Grund, dass sie hier steht: `size`
bei einem Bereich und `visible` bei einer Ebene sind die beiden Felder,
ohne die ein Editor nicht existieren kann — Größe ändern und Ebene
ausschalten —, und beide waren nirgends als erlaubt genannt.

**Ein Schreiben kommt als Ereignis zurück.** Nach einem angenommenen
`layout/set` verschickt der Hub ein `{"reason": "layout"}` an alle
Abonnenten — auch an den, der geschrieben hat. Das ist kein Fehler und
kein Echo, das man unterdrücken müsste: Es ist die Bestätigung, dass der
Zug gespeichert ist, und der zweite Bildschirm im Flur sieht ihn dadurch
auch. Ein Editor SOLL seine eigene Anzeige trotzdem sofort bewegen und
nicht auf das Ereignis warten — sonst hängt das Gerät eine Netzwerkrunde
lang am alten Platz.

**`null` ist der Rückwärtsgang.** `{"position": null}` löscht die
Überschreibung und gibt den Gegenstand an die automatische Anordnung
zurück. Genau das ist der „Zurücksetzen"-Knopf eines Editors — nicht ein
zweiter Befehl.

`spatial_hub/layout/reset` wirft *alle* Überschreibungen eines
Gegenstands weg und braucht nur `section` und `key`.

**Rechne die Kamera heraus, bevor du schreibst.** Was gespeichert
wird, sind Etagenkoordinaten — nicht das, was gerade unter dem Zeiger
lag. Zoom und Verschiebung sind Zustand des Renderers (§ Camera) und
gehen den Hub nichts an; wer den Ablagepunkt ohne Rückrechnung
speichert, schreibt bei jeder anderen Zoomstufe etwas anderes. Ein
unabhängiger Editor hat es richtig gemacht und trotzdem gemeldet, dass
es nirgends steht.

**Klemme beim Ziehen nichts auf `0 … 1`.** Der Hub nimmt `-1 … 2`
entgegen, und zwar für Bereiche genauso wie für Geräte — der Garten
liegt außerhalb des Hauses, das ist ja gerade seine Definition. Wer beim
Ziehen auf `0 … 1` begrenzt, macht aus einer Terrasse etwas, das an der
Hauswand klebt, und **speichert das auch noch**: Beim Lesen wäre der
Garten nur unsichtbar, beim Schreiben ist er kaputt.

> Ein unabhängiger Editor hat genau die Hälfte davon richtig gemacht:
> Geräte durfte man nach draußen ziehen, Räume nicht. Der Unterschied
> stand nirgends, also musste er zweimal geraten werden, und einmal ging
> es schief.

> **Und die Regel, ohne die Bearbeiten schadet: niemals ungefragt
> schreiben.** Was der Benutzer nicht angefasst hat, bekommt keinen
> gespeicherten Wert. Ein Renderer, der beim Öffnen einmal alles
> speichert, was er gerade sieht, friert die automatische Anordnung für
> immer ein — und niemand kann daran ablesen, dass das passiert ist.

### Verlauf und Aktionen

```jsonc
{ "id": 8, "type": "spatial_hub/history",
  "kind": "node", "item_id": "demo:cco", "hours": 24 }

{ "id": 9, "type": "spatial_hub/action",
  "kind": "node", "item_id": "demo:cco",
  "action": "restart",             // node.actions[].id  →  heißt hier `action`
  "data": {} }
```

Zwei Stellen, an denen sich raten lässt und beide Male falsch:

- Das Feld heißt **`action`**, der Wert steht im Modell aber unter
  `node.actions[].id`. Ein `action_id` gibt es nicht.
- **`kind` ist Pflicht** (`"node"` oder `"edge"`), obwohl die `item_id`
  eindeutig ist.

`spatial_hub/action` ist **administratorpflichtig**, ebenso
`spatial_hub/area/assign`. Ein Renderer SOLL die Schaltfläche an
`user.is_admin` weglassen, statt sie anzubieten und `unauthorized`
zurückzubekommen — siehe § Transport.

Trägt eine Aktion `confirm: true`, MUSS vorher gefragt werden. Der Hub
prüft das nicht; er kann es nicht. Es ist die einzige Sicherung zwischen
einem Fehlgriff und echter Hardware.

---

## § Was ein Renderer können muss

Vier Stufen. Sie sind keine Wertung, sondern eine Ansage: wer sagt
„Stufe 1", hat gesagt, was er tut, und niemand ist enttäuscht.

### Stufe 1 — Anzeige

Das Mindeste, das kein falsches Bild erzeugt.

- `spatial_hub/model` und `spatial_hub/subscribe`
- Etagen, Bereiche, Geräte, Verbindungen zeichnen
- Normierte Koordinaten, **einschließlich außerhalb von 0…1**
- Sichtbarkeit nach § Ebenen
- Unbekannte `state`-Werte wie `unknown` behandeln, nicht verwerfen
- Jedes Gerät mit einem Symbol, nie als anonymer Punkt

### Stufe 2 — Grundriss

Zusätzlich das, was aus der Anzeige eine Zeichnung macht.

- `area.kind` unterscheiden: `indoor`, `outdoor`, `virtual`, `service`
- `area.shape`, `doors`, `windows`
- `floor.outline`, `floor.plot`, `shapes`
- `theme` anwenden
- `icon_sets`

### Stufe 3 — Bearbeiten

Zusätzlich alles, was zurückschreibt.

- `spatial_hub/layout/set` und `layout/reset`
- Ziehen, Einrasten, Kamera
- Und die Regel, ohne die Bearbeiten schadet: **niemals ungefragt
  schreiben.** Was der Benutzer nicht angefasst hat, bleibt ohne
  gespeicherten Wert — sonst friert der erste Blick auf den Plan die
  automatische Anordnung für immer ein.

### Stufe 4 — In Home Assistant eingebettet

Zusätzlich das, was nur innerhalb von Home Assistant geht.

- `more-info` für `entity_id` und `device_id`
- `spatial_hub/history`, `spatial_hub/action`
- `spatial_hub/area/assign` — siehe unten, das ist der eine Befehl, der
  **außerhalb** des Hubs schreibt
- `provider.panel_url` — **nur relative Pfade dieser Instanz**; der Hub
  weist alles andere ab, und ein Renderer SOLL es trotzdem nicht selbst
  zusammensetzen

### Wenn der Renderer *in* Home Assistant läuft

Alles bis hierher beschreibt eine eigene Seite: URL eintippen, Token
eintippen, Handschlag führen. Eine Lovelace-Karte hat davon **nichts**,
und der Abschnitt § Transport ist für sie nicht nur überflüssig, sondern
irreführend.

Zwei unabhängige Entwickler haben es unabhängig voneinander gemeldet,
und einem hat es einen echten Fehler eingebracht: Er hat die
Antwortform aus § Transport wörtlich genommen und `antwort.result`
gelesen — die Bibliothek gibt aber schon das Ergebnis zurück, nicht den
Umschlag. Sein Modell blieb leer.

```js
class SpatialHubCard extends HTMLElement {
  set hass(hass) { this._hass = hass; if (!this._model) this._start(); }

  async _start() {
    // Schon verbunden, schon angemeldet. Kein Token, kein auth_required,
    // keine eigene id-Zählung -- und die Antwort ist das Ergebnis selbst.
    this._model = await this._hass.connection.sendMessagePromise({
      type: "spatial_hub/model",
    });

    this._unsub = await this._hass.connection.subscribeMessage(
      () => this._start(),
      { type: "spatial_hub/subscribe" },
    );
    this._draw();
  }

  disconnectedCallback() { this._unsub?.(); }

  getCardSize() { return 6; }        // sonst sitzt die Karte im Raster falsch
}

customElements.define("spatial-hub-card", SpatialHubCard);

// Damit sie im Karten-Editor auftaucht:
window.customCards = (window.customCards ||= []);
window.customCards.push({ type: "spatial-hub-card", name: "Spatial Hub" });
```

Und die Wege zurück nach Home Assistant, die § Popup fordert:

```js
// More-Info-Dialog
const event = new Event("hass-more-info", { bubbles: true, composed: true });
event.detail = { entityId: node.entity_id };
this.dispatchEvent(event);

// Gerät öffnen, Provider-Ansicht: Navigation innerhalb der Oberfläche
history.pushState(null, "", `/config/devices/device/${node.device_id}`);
window.dispatchEvent(new Event("location-changed"));

// Wer der Benutzer ist -- hier ohne auth/current_user
const darfHandeln = this._hass.user?.is_admin;

// Ein MDI-Name, ohne die Pfade selbst mitzubringen
const icon = document.createElement("ha-icon");
icon.setAttribute("icon", node.icon);
```

**Fehler kommen hier als Ausnahme, nicht als Antwort.** Die Tabelle in
§ Transport beschreibt `{"success": false, "error": {…}}` auf der
Leitung. `sendMessagePromise` wirft stattdessen, und die Form des
geworfenen Objekts hängt an der Frontend-Fassung. Verlass dich auf
`error.code`, wenn es da ist, und behandle sein Fehlen wie einen
unbekannten Fehler — nie darauf, dass eine bestimmte Eigenschaft
existiert.

Nichts davon gehört dem Hub, und deshalb stand es lange nicht hier: Es
ist Home Assistants Oberfläche, nicht unsere Schnittstelle. Aber der
Vertrag **verlangt** Stufe 4, und ohne diese acht Zeilen ist Stufe 4 nur
für den erreichbar, der Home Assistant ohnehin kennt. Ein Vertrag, der
etwas fordert und den Weg dahin verschweigt, fordert nichts.

> Beide Entwickler haben denselben Satz geschrieben: Die Karte
> funktioniert, weil sie das Wissen mitbringen — nicht, weil der Vertrag
> es hergibt. Das ist der Grund für diesen Abschnitt.

### Was `history` zurückgibt

```jsonc
{ "id": 8, "type": "spatial_hub/history",
  "kind": "node", "item_id": "demo:cco", "hours": 24 }

// → { "kind": "node", "item_id": "demo:cco", "hours": 24,
//     "series": [ { "t": "2026-01-01T00:00:00Z", "value": 1.0 }, … ] }
```

**Kein nacktes Array.** Zwei unabhängige Renderer haben eines erwartet
und hätten auf einem Objekt iteriert; einer hat zusätzlich `timestamp`
statt `t` geraten. Die Reihe steht unter `series`, älteste zuerst, und
sie ist leer, wenn der Provider nichts liefert — das ist kein Fehler.

### Ein Gerät in einen anderen Raum: `area/assign`

Der einzige Befehl, der außerhalb des Hubs schreibt. Alles andere hier
ordnet ein Bild; dieser ändert die Konfiguration, die jedes Dashboard,
jede Automatisierung und jeder Sprachassistent liest. Deshalb
administratorpflichtig, und deshalb die ausführliche Antwort.

```jsonc
{ "id": 13, "type": "spatial_hub/area/assign",
  "entity_id": "light.kitchen",   // Pflicht — die ENTITÄT, nicht der Node
  "area_id": "wohnzimmer",        // Pflicht; null nimmt den Raum weg
  "scope": "device" }             // optional, siehe unten — besser weglassen

// → { "scope": "device", "target": "…", "before": "kueche",
//     "after": "wohnzimmer", "siblings": [ … ] }
```

**Es ist `entity_id`, nicht `node.id`.** Ein unabhängiger Renderer hat
hier `{"item_id": node.id, …}` geraten, weil jeder andere Befehl mit
`item_id` arbeitet — und wäre in einer Installation abgewiesen worden.
Der Grund für den Ausreißer: Der Hub schreibt in Home Assistants
Registry, und die kennt keine Nodes. Ein Node ohne `entity_id` lässt
sich nicht einsortieren; die Schaltfläche gehört dann weggelassen.

**`scope` fragt man besser nicht.** Ohne Angabe rechnet der Hub es aus:
Ein Punkt sitzt, wo er sitzt, weil *etwas* seinen Bereich bestimmt hat —
entweder eine Überschreibung an der Entität oder der Bereich ihres
Geräts. Wer den Punkt dorthin gesetzt hat, bewegt ihn auch. Damit
verschiebt das Ziehen einer Platine die ganze Platine, und das Ziehen
einer Entität, die jemand absichtlich aus dem Raum ihres Geräts
herausgezogen hat, bewegt nur sie.

Die Antwort trägt alles, was ein Rückgängig braucht: `before` und
`after`, dazu `scope` und `target` — welche Registry es am Ende war und
welcher Eintrag darin.

**Rückgängig ist kein eigener Befehl.** Die Spezifikation verlangt eine
sichtbare Zeile mit „Rückgängig", und der Weg dahin ist derselbe Befehl
noch einmal, mit `before` als neuem `area_id`. Genau dafür steht es in
der Antwort. Einen `undo`-Befehl gibt es nicht und wird es nicht geben:
Er wäre eine zweite Wahrheit über etwas, das die Registry schon weiß.

**`siblings`** steht nur da, wenn es etwas zu sagen gibt: Seit 2026.8
gehört ein Gerät zu einem Config-Eintrag, und dieselbe physische Kiste
kann einen zweiten Eintrag einer anderen Integration haben — mit eigenem
Bereich, den dieser Zug nicht angefasst hat. Ein Renderer SOLL das
zeigen, statt den Umzug halb erledigt aussehen zu lassen.

### Die drei Befehle, die hier gefehlt haben

Der eingebaute Renderer benutzt sie seit langem, und dieses Dokument
kannte sie nicht. Das ist die unangenehmste Sorte Lücke: kein Fehler,
den jemand meldet, sondern ein Vorsprung des mitgelieferten Renderers,
den kein fremder aufholen kann, weil er nicht weiß, dass es etwas
aufzuholen gibt.

```jsonc
{ "id": 10, "type": "spatial_hub/providers" }
// → { "providers": [ … ] } — dasselbe wie model.providers, ohne das
//   ganze Modell zu holen. Für eine Liste in den Einstellungen.

{ "id": 11, "type": "spatial_hub/diagnostics" }
// → { "api_version": 1, "sdk_version": …,
//     "providers": { "acme": { "warnings": [ … ], … } } }

{ "id": 12, "type": "spatial_hub/entities/facets" }
// → { "domains": [ … ], "device_classes": [ … ], "labels": [ … ] }
```

**`diagnostics`** ist für den, der eine Integration anbindet: Eine leere
Ebene soll nie ein Rätsel sein. Der Befehl baut das Modell frisch und
meldet je Provider, was verworfen wurde, was in eine Zeitüberschreitung
lief, was geworfen hat und was nach einem Tippfehler in der Anmeldung
aussieht. Ein Renderer SOLL das irgendwo zeigen — nicht prominent, aber
auffindbar.

**`entities/facets`** nennt die Domänen, Geräteklassen und Labels, die es
in **diesem** Haus wirklich gibt. Es ist die Zutatenliste für eine eigene
Ebene (§ Das Modell, `custom_layers`): Wer eine Regel bauen lässt, soll
sie gegen das aufstellen, was da ist, und nicht gegen eine geratene Liste
von Integrationsnamen.

**`providers`** ist eine Abkürzung und sonst nichts. Wer das Modell
ohnehin hat, hat die Liste schon.

Ein Test (`tests/test_websocket.py`) hält von jetzt an fest, dass **jeder
registrierte Befehl in diesem Dokument steht**. Ein vierter, den nur der
eingebaute Renderer kennt, kann nicht mehr entstehen.

---

## § Versionen

`api_version` im Modell sagt, welche Fassung dieser Hub spricht.

- **Gleiche Zahl** — alles wie beschrieben.
- **Höhere Zahl als erwartet** — zeichnen. Neue Fassungen fügen Felder
  hinzu und benennen keine um; ein Renderer, der Unbekanntes überspringt,
  bleibt richtig. Er DARF einen Hinweis anzeigen, MUSS aber nicht die
  Arbeit verweigern.
- **Niedrigere Zahl** — zeichnen, und Felder, die fehlen, als fehlend
  behandeln.

Ein Feld, das eine Fassung hinzufügt, ist immer optional. Fällt eines
weg, ist das eine neue Hauptversion und bekommt ein eigenes Dokument.

---

## § Nachsehen, bevor es läuft

```bash
node tools/check_renderer.mjs pfad/zu/deinem/renderer.html
```

Zehn Punkte, statisch geprüft. Keiner davon ist ausgedacht: Jeder ist
einem unabhängigen Entwickler wirklich passiert — der Griff nach
`metadata.provider_id`, das Klemmen auf `0…1`, das Filtern gegen
`hidden`, ein erfundener Befehl, das Zerlegen der Kennung am
Doppelpunkt, die Sichtbarkeit an `layer_id` statt am Provider.

Es ersetzt kein Bild. Wie es aussieht, zeigt

```bash
python3 tools/demo_house.py > /tmp/haus.json
node tools/preview_renderer.mjs dein_renderer.html /tmp/haus.json bild.png eg
```

— ein gefälschter Socket, ein echtes Modell, ein Screenshot. Die
schlimmsten Fehler dieses Vertrags sind alle erst dort aufgefallen.

Und ein `FEHL` ist eine Behauptung über eine Textstelle, kein Urteil:
Wer einen falschen Treffer findet, hat einen Fehler im Prüfer gefunden.
Das ist zweimal vorgekommen, und beide Male stand danach ein Test
daneben, der den falschen Treffer festhält.

---

## § Der zweite Renderer

[`examples/second_renderer/`](../examples/second_renderer/) ist eine
vollständige Stufe-1-Umsetzung in 198 Zeilen, ohne eine gemeinsame Zeile
mit dem eingebauten Renderer. Sie ist als Beleg gedacht, nicht als
Vorlage: wenn sie ohne unseren Code auskommt, kommt jeder aus.

Daneben liegen zwei, die **nicht von uns** sind:
[`chatgpt_renderer/`](../examples/chatgpt_renderer/) gegen eine frühere
Fassung dieses Dokuments, [`kimi_renderer/`](../examples/kimi_renderer/)
gegen die heutige. Der eine zeichnet Kästen, der andere einen Grundriss
mit Türen und Fenstern. Der Unterschied ist nicht das Modell, sondern
was zwischen ihnen hier geschrieben wurde.
