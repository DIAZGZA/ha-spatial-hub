# Spatial Hub Editor — der erste fremde Editor

Dieser Editor stammt **nicht aus diesem Projekt**. Er wurde von einem
externen Modell (Kimi K2.6) in fünfzehn Minuten geschrieben, das den Hub
nicht kannte und nur die Vertragsdateien vor sich hatte.

Er ist das einzige Ausstellungsstück hier, das **zurückschreibt**.
Vierzehn fremde Läufe davor haben ausschließlich gelesen; der ganze
Abschnitt § Zurückschreiben war bis dahin nie von jemandem gelesen
worden, der ihn nicht selbst geschrieben hatte.

![Spatial Hub Editor](../../docs/images/kimi_editor.png)

## Ausprobieren

```bash
open examples/kimi_editor/index.html
```

URL und langlebiges Zugriffstoken eintragen, **Verbinden**. Ziehen
speichert sofort — das ist der Punkt.

Ohne laufende Instanz:

```bash
python3 tools/demo_house.py > /tmp/haus.json
node tools/preview_renderer.mjs \
     examples/kimi_editor/index.html /tmp/haus.json /tmp/bild.png eg \
     /tmp/befehle.json --drag
python3 tools/check_writes.py /tmp/befehle.json
```

Der letzte Befehl ist der interessante: Er hält jeden gesendeten Befehl
gegen die **echten** voluptuous-Schemata aus `websocket.py` — dieselben,
die in einer Installation urteilen.

## Was er tut

**Stufe 3** nach [RENDERER.md](../../docs/RENDERER.md):

- alles aus Stufe 2 — Raumkonturen, Türen und Fenster als Lücken in der
  Wand, Bereichsarten, Grundstück, Theme, Symbole aus `icon_sets`
- **Geräte ziehen** → `layout/set` mit `section: "nodes"` beim Loslassen
- **Räume verschieben und in der Größe ändern** über vier Eck-Anfasser
  → `layout/set` mit `position` **und** `size`
- **Zurücksetzen** per Rechtsklick → `layout/reset`
- **Ebenen schalten** → `layout/set` mit `section: "layers"`
- **Aktionen** aus dem Kontextmenü, mit Rückfrage bei `confirm: true`
- **Kamera:** Mausrad zoomt am Zeiger, Ziehen verschiebt, ein Knopf
  passt wieder ein
- Admin-Prüfung über `auth/current_user`, nicht über das Modell
- **Niemals ungefragt schreiben:** gesendet wird nur nach einer echten
  Bewegung, nie beim Öffnen

Die gesendeten Befehle sind gültig. Nachgeprüft, nicht behauptet.

## Was er nicht tut

- **Keine Symbolgröße, die hält.** Auf dem Bild oben liegt ein Symbol in
  Plakatgröße über dem Grundriss. Er hat `width="16"` gesetzt, richtig
  und an der richtigen Stelle — und ein `svg { width: 100% }` in seinem
  eigenen Stilblock schlägt das Attribut. Der Fehler ist absichtlich
  nicht repariert; er steht jetzt als eigener Abschnitt im Vertrag.
- **Kein Einrasten**, kein `snap_reach`.
- **Keine Hausansicht**, keine `unjoined`-Wände, keine Service-Gehäuse.
- **Kein `area/assign`**, kein `more-info`, kein Verlauf — das ist
  Stufe 4.
- **Beschriftungen überdecken sich**, wie schon bei seinem Renderer.

## Was er dem Vertrag beigebracht hat

Fünf Löcher in einem Lauf, mehr als jeder andere:

**1. Der Schreib-Schlüssel.** Der Vertrag zeigte `"key": "kueche"` und
schrieb in dieselbe Zeile „die Kennung *mit* Präfix". Nur Nodes tragen
eins. Er hat richtig geraten und es trotzdem aufgeschrieben. Jetzt steht
dort eine Tabelle mit `key`-Form und erlaubten `values` je Abschnitt.

**2. `size` und `visible`.** Die beiden Felder, ohne die ein Editor
nicht existieren kann — Größe ändern und Ebene ausschalten —, waren
nirgends als erlaubt genannt. Auch die hat er geraten.

**3. `user.is_admin` im Schema.** Das JSON-Schema versprach ein Feld,
das der Hub nie liefert und das die Prosa ausdrücklich verneint. Er hat
daraufhin **beide** Wege gebaut, um sicherzugehen. Entfernt.

**4. Die CSS-Regel oben.** Dritter Unfall derselben Familie; § Symbole
nennt ihn jetzt samt Lösung.

**5. Und der schwerste liegt im Hub selbst.** Weil er Symbole
weiterreicht statt sie neu zu zeichnen, fiel auf, dass der Hub sie
kaputt ausliefert: `svg.py` baute jedes Provider-SVG mit Pythons
`HTMLParser` neu auf und schrieb dabei alle Namen klein — `viewbox`
statt `viewBox`, `<lineargradient>` statt `<linearGradient>`. Ein
Browser repariert das beim Einsetzen, weshalb es dem eingebauten
Renderer nie aufgefallen ist. Ein Renderer außerhalb eines Browsers
bekommt ein Symbol ohne `viewBox`.

Punkt 5 ist der Grund, warum dieses Verzeichnis existiert. Kein Test
hätte ihn gefunden, denn kein Test liest ein Dokument — und unser
eigener Renderer konnte ihn nicht finden, weil er den Fehler jedes Mal
stillschweigend repariert hat.

## Herkunft

Geschrieben von Kimi K2.6 als externe Umsetzungsübung, unverändert
übernommen — keine Reparatur, keine Zeile geändert, das Symbol in
Plakatgröße eingeschlossen. Seine eigenen Notizen liegen als
[`NOTIZEN.md`](NOTIZEN.md) daneben; der Abschnitt „Zum Schema" darin ist
die einzige Rückmeldung, die es zu `sdk/schema/` gibt.
