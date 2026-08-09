# Spatial Hub Renderer — ein Grundriss von jemand anderem

Dieser Renderer stammt **nicht aus diesem Projekt**. Er wurde von einem
externen Modell (Kimi K2.6) geschrieben, das den Hub nicht kannte, den
Quelltext nie gesehen hat und nur drei Dateien vor sich hatte:
[`docs/RENDERER.md`](../../docs/RENDERER.md),
[`docs/SPECIFICATION.md`](../../docs/SPECIFICATION.md) und ein
Beispielmodell.

Neben ihm liegt [`chatgpt_renderer/`](../chatgpt_renderer/), unter
denselben Bedingungen entstanden, aber gegen eine frühere Fassung des
Vertrags. Der Unterschied zwischen beiden ist das, was seither in den
Vertrag geschrieben wurde — und deshalb liegen sie hier zu zweit.

![Spatial Hub Renderer](../../docs/images/kimi_renderer.png)

## Ausprobieren

```bash
# In Home Assistant: Profil → Sicherheit → Langlebiges Zugriffstoken
open examples/kimi_renderer/index.html
```

URL und Token eintragen, **Verbinden**. Sonst nichts — keine
Installation, kein Build, keine Abhängigkeit. Eine Datei.

Ohne laufende Instanz geht es auch, mit dem Demo-Haus:

```bash
python3 tools/demo_house.py > /tmp/haus.json
node tools/preview_renderer.mjs \
     examples/kimi_renderer/index.html /tmp/haus.json /tmp/bild.png eg
```

## Was er tut

Er ist ein **Stufe-2-Renderer** nach [RENDERER.md](../../docs/RENDERER.md)
— der erste fremde, der über reine Anzeige hinausgeht:

- Spricht Home Assistants WebSocket direkt, ohne Bibliothek
- Benutzt genau zwei Befehle: `spatial_hub/model` und `spatial_hub/subscribe`
- **Zeichnet `area.shape`.** Das L-förmige Wohnzimmer ist ein L.
- **Türen und Fenster als echte Öffnungen.** Die Wandkante wird in
  Segmente zerlegt, die Öffnung bleibt frei — eine Tür bekommt ihren
  Schwenkbogen, ein Fenster eine Scheibe, und die Mauer läuft darunter
  weiter.
- **Außen- und Innenwände verschieden stark**, unterschieden über eine
  Nachbarschaftsprüfung der Kanten
- Grundstück, Umriss und freie Flächen (`floor.plot`, `floor.outline`,
  `floor.shapes`)
- Bereichsarten: Garten, Service-Gehäuse mit zweiter Linie knapp innen
- Eigene Symbole aus `icon_sets` **und** `providers[].icon_set`, mit
  einem Rückfall auf ein gezeichnetes Ersatzsymbol
- Sichtbarkeit pro Provider, nicht pro Ebene — die Regel aus
  § Ebenen, wörtlich befolgt
- Nimmt das aufgelöste Theme des Hubs, inklusive `room_style`,
  `node_shape`, `labels` und `fallback`
- Rechnet in Pixel, mit `outdoor_margin` als Rand — der Garten wird
  nicht abgeschnitten
- Kennt keine Integration beim Namen
- Speichert das Token nirgends

## Was er nicht tut

Ehrlicherweise, damit niemand ihn für vollständig hält:

- **Keine Kamera.** Kein Zoom, kein Verschieben; der Plan wird einmal
  eingepasst.
- **Keine Beschriftungs-Kollisionen aufgelöst.** Auf dem Bild oben
  liegen Gerätenamen über Raumnamen. Das ist der sichtbarste Mangel.
- **Keine Animation, keine Pfeilspitzen.** `edge.animated` und
  `edge.directed` werden gelesen und ignoriert.
- **Keine Hausansicht.** Nur eine Etage zur Zeit, keine gestapelten
  Geschosse.
- **Virtuelle Bereiche fallen ganz weg**, statt über dem Dach zu liegen.
- **`hidden` wird ignoriert** — für einen Renderer, der nur anzeigt,
  erlaubt der Vertrag das ausdrücklich.
- **Bei mehreren sichtbaren Ebenen** nimmt er die `opacity` der obersten
  statt der höchsten. Der Vertrag sagt dort SOLL, nicht MUSS.
- **Stufe 3 und 4 fehlen ganz:** kein Ziehen, kein `more-info`, keine
  Aktionen, kein Verlauf.

Das ist keine Kritik. Das ist der Umfang, den er beansprucht, und er
hält ihn ein.

## Was er dem Vertrag beigebracht hat

Er kam mit einer Liste dessen, was er raten musste. Zwei Punkte daraus
waren echte Löcher und stehen seither in
[`docs/RENDERER.md`](../../docs/RENDERER.md):

**1. Welche Wand außen liegt.** Der Vertrag verlangte „Außenwand am
stärksten, Innenwände leiser" und nannte kein Kriterium. Er hat sich
eins ausgedacht — Kanten stimmen überein, also innen. Das ist fast
richtig; zwei Räume, die sich in einer Ecke berühren, teilen sich keine
Wand. Der Abschnitt § Welche Wand außen liegt nennt jetzt beide
Bedingungen, schließt Außenbereiche aus und sagt, dass `unjoined` die
Geometrie schlägt.

**2. `room_style`.** `filled`, `outline` und `none` waren eine
Aufzählung ohne Bedeutung. Er hat geraten, richtig geraten, und den
Mangel aufgeschrieben. Jetzt steht eine Tabelle da.

Beides sind Fehler des Vertrags, nicht seine. Genau dafür liegt er hier.

## Herkunft

Geschrieben von Kimi K2.6 als externe Umsetzungsübung, unverändert
übernommen — keine Reparatur, keine Zeile geändert. Struktur,
Aufteilung, Gestaltung und jede Entscheidung darin sind seine. Seine
eigenen Notizen zu Lücken und Ratespielen liegen als
[`NOTIZEN.md`](NOTIZEN.md) daneben.
