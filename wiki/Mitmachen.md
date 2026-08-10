# Mitmachen

Dieses Projekt braucht genau eine Sorte Hilfe mehr als jede andere:
**jemanden, der nicht wir ist.**

Der Stand, ehrlich: Die Software läuft und ist getestet. Als Standard ist
sie unbewiesen. Alle bisherigen Provider stammen aus diesem Projekt
selbst; die fremden Renderer sind Übungen, keine Installationen. Die
ganze Maschinerie — SDK, Conformance-Kit, Spezifikation, Schema — steht
seit langem bereit und ist noch nie von jemandem benutzt worden, der
etwas damit vorhatte.

## Du pflegst eine Integration

Das ist der wertvollste Beitrag, den es gibt. Fünf Zeilen:

```python
from .spatial_hub_provider import spatial_provider

spatial_provider(
    hass, entry,
    name="My Integration",
    data=lambda: ["light.kitchen", "switch.coffee_machine"],
)
```

Die Datei holst du dir mit
`python3 sdk/install.py --into custom_components/deine_integration`. Sie
liegt **neben** deinem Code; du importierst nichts aus dem Hub. Ohne
installierten Hub verhält sich deine Integration exakt so, als gäbe es
diesen Code nicht.

Mehr dazu:
[`sdk/README.md`](https://github.com/Chance-Konstruktion/ha-spatial-hub/blob/main/sdk/README.md)
· Prüfen, ob es trägt:
`python3 tools/check_provider.py pfad/zu/deiner/integration`

**Und wenn du nein sagst, sag uns bitte warum.** Ein „zu viel Aufwand",
„verstehe den Nutzen nicht", „will keine zweite Abhängigkeit" ist für
dieses Projekt mehr wert als ein weiterer eigener Provider. Das ist die
einzige Zahl hier, die noch bei null steht.

## Du willst einen eigenen Renderer bauen

Der Vertrag ist
[`docs/RENDERER.md`](https://github.com/Chance-Konstruktion/ha-spatial-hub/blob/main/docs/RENDERER.md),
und er ist vollständig genug, dass fünf verschiedene Sprachmodelle daraus
funktionierende Renderer gebaut haben, ohne den Quelltext zu sehen —
siehe [Fremde Renderer](Fremde-Renderer).

Zwei Werkzeuge nehmen dir die dummen Fehler ab:

```bash
node tools/check_renderer.mjs dein_renderer.html

python3 tools/demo_house.py > /tmp/haus.json
node tools/preview_renderer.mjs dein_renderer.html /tmp/haus.json bild.png eg
```

Such dir eine Stufe aus und sag, welche es ist. „Stufe 1, reine Anzeige"
ist eine vollständige Antwort, und ein Beispiel, das seine Lücken nennt,
ist mehr wert als eines, das sie verschweigt — die letzteren werden als
Vorlage benutzt und vererben sie weiter.

## Du hast eine Lücke gefunden

Melde sie, auch wenn du sie umgehen konntest. **Besonders dann.**

Über zwanzig Löcher sind in diesem Projekt gefunden worden, und keines
davon wurde je *gemeldet* — sie wurden stillschweigend umgangen. Der
erste fremde Renderer griff auf ein Feld zu, das es nicht gab, weil das
dokumentierte fehlte, und sagte kein Wort dazu. Ein „unklar war, ob X"
ist ein Fehlerbericht, auch wenn dein Code am Ende funktioniert.

## Du hast eine Meinung

Auch die ist willkommen, und sie muss nicht freundlich sein. Die
Entscheidung, den Renderer vorerst *nicht* aus dem Hub zu lösen, geht auf
ein Memo zurück, das ausdrücklich um Widerspruch gebeten wurde — und das
beste Argument darin stand vorher nirgends.

## Was wir nicht annehmen

**Sonderbehandlungen für einzelne Integrationen.** Der Hub darf keine
beim Namen kennen; ein Pull Request mit `if provider == "…"` wird
abgelehnt, egal wie klein er ist. Wenn deine Integration etwas braucht,
das das gemeinsame Vokabular nicht hergibt, ist das ein Gespräch über
das Vokabular.

**Verträge, die niemand prüft.** Neue Zusagen in `SPECIFICATION.md` oder
`RENDERER.md` brauchen einen Test daneben. Über zwanzig Tests binden
Dokument an Code — dass jeder Websocket-Befehl im Vertrag steht, dass
jedes Feld erklärt ist, dass beide Seiten dieselben Vokabeln benutzen.
Ein Absatz ohne Test ist nach zwei Wochen falsch, und niemand merkt es.
