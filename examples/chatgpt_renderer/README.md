# Spatial Explorer — ein Renderer von jemand anderem

Dieser Renderer stammt **nicht aus diesem Projekt**. Er wurde von einem
externen Modell (ChatGPT) geschrieben, das den Hub nicht kannte, nur das
öffentliche Modell gelesen hat und keine Zeile aus dem eingebauten
Renderer übernommen hat.

Genau deshalb liegt er hier. Der eingebaute Renderer beweist gar nichts —
er ist von denselben Leuten wie der Hub, und wenn die API nur ihm passt,
merkt es niemand. Dieser hier ist die zweite, unabhängige Antwort auf die
Frage, die dieses Projekt trägt:

> Kann jemand, der den Hub nicht kennt, aus dem öffentlichen Modell einen
> eigenen Renderer bauen?

Die Antwort ist ja. Das Bild unten ist echt, aus diesem Verzeichnis
erzeugt.

![Spatial Explorer](../../docs/images/chatgpt_renderer.png)

## Ausprobieren

```bash
# In Home Assistant: Profil → Sicherheit → Langlebiges Zugriffstoken
open examples/chatgpt_renderer/index.html
```

URL und Token eintragen, **Connect**. Sonst nichts — keine Installation,
kein Build, keine Abhängigkeit. Eine Datei, 380 Zeilen.

Ohne laufende Instanz geht es auch, mit dem Demo-Haus:

```bash
python3 tools/demo_house.py > /tmp/haus.json
node tools/preview_renderer.mjs \
     examples/chatgpt_renderer/index.html /tmp/haus.json /tmp/bild.png eg
```

## Was er tut

Er ist ein **Stufe-1-Renderer** nach [RENDERER.md](../../docs/RENDERER.md):
reine Anzeige, kein Bearbeiten.

- Spricht Home Assistants WebSocket direkt, ohne Bibliothek
- Benutzt genau zwei Befehle: `spatial_hub/model` und `spatial_hub/subscribe`
- Zeichnet Etagen, Bereiche, Formen, Geräte und Verbindungen
- Nimmt das aufgelöste Theme des Hubs, statt Farben selbst zu erfinden
- Zustands- und Güte-Farben aus dem Theme-Vokabular, auch unbekannte
- Geräte-Inspektor mit Etage, Bereich, Entität, Aktionen, Metadaten
- Reagiert auf jedes Ereignis mit einem vollständigen Neuladen
- Kennt keine Integration beim Namen
- Speichert das Token nirgends — es lebt im Formularfeld und sonst nirgends

## Was er nicht tut

Ehrlicherweise, damit niemand ihn für vollständig hält:

- **Keine Raumkonturen.** `area.shape` wird ignoriert, jeder Raum ist ein
  Rechteck. Ein L-förmiger Flur sieht hier wie ein Kasten aus.
- **Keine Türen und Fenster.**
- **Keine Ebenen-Sichtbarkeit.** Eine ausgeschaltete Ebene wird trotzdem
  gezeichnet — das ist Stufe 1, aber es ist eine echte Lücke.
- **Keine Bereichsarten.** Garten, virtuell und Service sehen aus wie
  Zimmer.
- **Keine eigenen Symbole.** `icon_sets` wird nicht gelesen; Geräte sind
  farbige Punkte mit Beschriftung.
- **Kein Seitenverhältnis pro Etage.** Alles wird in 1000×700 gezwängt.

Das ist keine Kritik. Das ist der Umfang, den er beansprucht, und er
hält ihn ein. Wer mehr will, liest die Stufen 2 bis 4.

## Drei Fehler, die erst beim Laufenlassen auftauchten

Der Renderer kam mit fünf eigenen Tests, alle grün. Beim ersten Bild waren
trotzdem drei Fehler zu sehen — und keiner davon ist ein Testfehler,
sondern die Art Fehler, die man nur sieht. Alle drei sind hier behoben und
im Quelltext an Ort und Stelle vermerkt.

**1. Jedes Gerät war ein weißer Kreis.** Der helle Ring wurde *nach* dem
farbigen Kern gezeichnet und hat ihn zugedeckt. Die Legende zeigte fünf
Zustandsfarben, der Plan nicht eine einzige.

**2. „Connect to a Spatial Hub to begin" blieb stehen.** `display:grid`
schlägt das `hidden`-Attribut, also stand der Platzhalter quer über dem
fertigen Grundriss.

**3. Der Garten wurde abgeschnitten.** Die Koordinaten wurden auf `0…1`
begrenzt. Das Haus liegt dort — Außenbereiche liegen absichtlich
*außerhalb*. Die Terrasse hatte ein negatives `y`, verschwand oberhalb der
Zeichenfläche, und das Terrassenlicht wurde an die Oberkante geklemmt, wo
es mitten im Esszimmer saß.

Der dritte ist der wichtigste, und zwar nicht wegen des Fehlers.
[`docs/RENDERER.md`](../../docs/RENDERER.md) warnt unter § Koordinaten
wörtlich davor:

> Ein Renderer, der bei 0 und 1 abschneidet, schneidet den Garten ab.

Dieser Satz wurde geschrieben, **nachdem** dieser Renderer fertig war, und
ohne ihn zu kennen. Dass ein unabhängiger Entwickler genau in die Falle
gelaufen ist, vor der der Vertrag jetzt warnt, ist der beste Beleg dafür,
dass der Satz dort gebraucht wird — und dass ein Vertrag, der nur im
Quelltext steht, keiner ist.

## Herkunft

Geschrieben von ChatGPT als externe Umsetzungsübung, unverändert
übernommen bis auf die drei Reparaturen oben. Struktur, Aufteilung,
Gestaltung und jede Entscheidung darin sind seine.
