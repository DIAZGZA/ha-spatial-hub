# Fremde Renderer

Die Behauptung dieses Projekts ist, dass der Renderer austauschbar ist.
Eine Behauptung, die man nur mit einem zweiten Renderer belegen kann —
und am besten mit einem, der nicht von uns ist.

Inzwischen sind es fünfzehn Läufe von sechs verschiedenen Modellen. Vier
der Ergebnisse liegen im Repository unter
[`examples/`](https://github.com/Chance-Konstruktion/ha-spatial-hub/tree/main/examples).

## Wie das läuft

Ein frisches Gespräch, ohne Vorgeschichte. Es bekommt genau drei bis
vier Dateien: den Vertrag, die Spezifikation, ein echtes Modell aus dem
Demo-Haus, manchmal das Schema. Es darf nichts nachschlagen — kein Web,
kein GitHub. Sobald es den Quelltext findet, prüft es sich gegen die
Wahrheit statt gegen das Dokument, und der Test ist wertlos.

Und es wird **nicht nachgebessert**. Was beim ersten Anlauf herauskommt,
ist das Ergebnis. Wer korrigiert, misst, wie gut ein Modell Korrekturen
umsetzt — gemessen werden soll aber, ob der Vertrag ohne Hilfe trägt.

Dazu kommt eine `NOTIZEN.md` mit vier Fragen: Was war unklar? Was
musstest du raten? Wo hast du dich am Beispielmodell orientiert statt an
der Doku? Was hast du bewusst weggelassen?

**Die Notizen sind wertvoller als der Code.**

## Warum das etwas findet, das Tests nicht finden

Kein Test liest ein Dokument. Über zwanzig Löcher sind so gefunden
worden, und **zwei davon lagen im Code** — der Rest im Vertrag.

Der entscheidende Punkt ist aber ein anderer: **Lücken werden nie
gemeldet, sie werden stillschweigend umgangen.** Der erste fremde
Renderer schrieb `node.metadata.provider_id`, weil das dokumentierte
Feld nicht existierte, und sagte kein Wort dazu. Genau deshalb findet
ein fremdes Modell mehr als noch ein Testlauf: Es stolpert an Stellen,
an denen wir längst nicht mehr stolpern, weil wir wissen, wie es gemeint
ist.

Und eine Warnung schlägt keinen Reflex. In einer Runde hatte das Modell
die Warnung gelesen, sie in seinen Notizen zitiert — und zwei Zeilen
später denselben Fehler gemacht. Seitdem gilt: Der Vertrag muss einen
anderen **Weg** anbieten, nicht eine Mahnung.

## Was dabei herausgekommen ist

Ein paar Beispiele, die zeigen, wovon die Rede ist:

**Der Garten wurde abgeschnitten.** Ein Renderer begrenzte alle
Koordinaten auf `0…1`. Das Haus liegt dort — Außenbereiche liegen
absichtlich *außerhalb*. Die Terrasse verschwand, und ihr Licht klebte
an der Oberkante mitten im Esszimmer.

**Der Hub lieferte kaputtes SVG.** Provider-Symbole wurden mit Pythons
`HTMLParser` neu aufgebaut, der alle Namen kleinschreibt: `viewbox`
statt `viewBox`. Ein Browser repariert das stillschweigend, weshalb es
dem eingebauten Renderer nie auffiel. Ein Renderer außerhalb eines
Browsers bekommt ein Symbol ohne `viewBox`.

**Drei Befehle kannte nur das eingebaute Panel.** `providers`,
`diagnostics` und `entities/facets` standen in keinem Dokument. Das ist
kein Fehler, den jemand meldet, sondern ein Vorsprung, den niemand
aufholen kann — weil er nicht wissen konnte, dass es etwas aufzuholen
gibt. Ein Test hält jetzt fest, dass kein vierter entstehen kann.

**`area/assign` hatte keine Nutzlast.** Der Befehl stand dreimal im
Vertrag, und was man ihm schickt, nirgends. Drei Modelle rieten
unabhängig: `item_id`, `target`, `entity_id`. Nur das letzte ist
richtig; zwei wären in einer Installation abgewiesen worden.

**Stufe 4 endet nicht am Hub.** Drei Läufe für eine Lovelace-Karte,
drei Mal derselbe Satz in den Notizen: Sie funktioniert, weil das Modell
Home-Assistant-Wissen mitbringt — nicht, weil der Vertrag es hergibt.
`hass.connection`, das `hass-more-info`-Ereignis, `window.customCards`,
`getCardSize()`: nichts davon gehört dem Hub, und alles davon braucht
man. Es steht jetzt drin.

## Die Werkzeuge

Beides liegt im Repository und ist für jeden da, der einen eigenen
Renderer baut:

```bash
# Statisch: die Fehler, die man einer Datei ansieht
node tools/check_renderer.mjs dein_renderer.html

# Ein Bild, ohne Home Assistant zu starten
python3 tools/demo_house.py > /tmp/haus.json
node tools/preview_renderer.mjs dein_renderer.html /tmp/haus.json bild.png eg

# Und für einen Editor: was er sendet, gegen das echte Schema
node tools/preview_renderer.mjs … /tmp/befehle.json --drag
python3 tools/check_writes.py /tmp/befehle.json
```

Der Prüfer hat übrigens dreimal selbst danebengelegen — einmal hat er
einen richtigen Renderer beschuldigt, einmal einen falschen
freigesprochen. Jeder dieser Irrtümer steht als Test daneben. Wer einen
falschen Treffer findet, hat einen Fehler im Prüfer gefunden, nicht in
seinem Renderer.

## Die Ausstellungsstücke

- [`examples/second_renderer/`](https://github.com/Chance-Konstruktion/ha-spatial-hub/tree/main/examples/second_renderer)
  — unserer, 198 Zeilen, Stufe 1. Der Gegenbeweis in eigener Sache.
- [`examples/chatgpt_renderer/`](https://github.com/Chance-Konstruktion/ha-spatial-hub/tree/main/examples/chatgpt_renderer)
  — der erste fremde, gegen eine frühere Fassung des Vertrags. Stufe 1,
  mit einer langen und ehrlichen Lückenliste.
- [`examples/kimi_renderer/`](https://github.com/Chance-Konstruktion/ha-spatial-hub/tree/main/examples/kimi_renderer)
  — derselbe Versuch gegen die heutige Fassung. Stufe 2: Raumkonturen,
  Türen mit Schwenkbogen, Fenster als Öffnung in der Mauer.
- [`examples/kimi_editor/`](https://github.com/Chance-Konstruktion/ha-spatial-hub/tree/main/examples/kimi_editor)
  — der einzige, der zurückschreibt. Stufe 3, in fünfzehn Minuten
  gebaut, unrepariert übernommen samt eines Symbols in Plakatgröße.

Der Unterschied zwischen dem zweiten und dem dritten ist der Punkt: Es
ist nicht das bessere Modell, sondern der bessere Vertrag. Jede Zeile,
in der sie sich unterscheiden, ist ein Abschnitt, der zwischen ihnen
geschrieben wurde.
