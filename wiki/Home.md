# Spatial Hub

> Ein Grundriss, der nicht zeichnet, was du konfiguriert hast, sondern
> was dein Haus ist.

Nach der Installation steht **Spatial Hub** in der Seitenleiste, und dort
liegt dein Haus: Etagen als Reiter, Räume als Flächen, Geräte als Punkte
darin. Ein Klick auf ein Gerät öffnet dasselbe Fenster wie überall sonst
in Home Assistant.

**Einzurichten ist nichts.** Kennt Home Assistant deine Etagen und
Bereiche, steht der Grundriss. Du pflegst ihn nicht — er folgt dem, was
sich in Home Assistant ohnehin ändert.

Räume verschieben, Konturen zeichnen, Türen setzen: kannst du, musst du
nicht. Es macht aus dem Raster dein Haus.

## Wo du anfängst

**Du willst es benutzen.**
→ [Installation](Installation) — fünf Schritte über HACS, danach neu
starten.

**Etwas geht nicht.**
→ [Wenn etwas nicht geht](Wenn-etwas-nicht-geht)

**Warum ist das so gebaut?**
→ [Fragen und Antworten](Fragen-und-Antworten)

Ab hier geht es ums Selberbauen. Zum Benutzen brauchst du nichts davon.

---

## Wenn du selbst etwas baust

Das Panel in der Seitenleiste ist nur *ein* Weg, diese Daten zu zeichnen.
Darunter liegt ein Dienst: Er sammelt räumliche Angaben von beliebigen
Integrationen ein, führt sie mit Home Assistants Etagen und Bereichen
zusammen und liefert **ein** Modell aus. Wer es zeichnet, ist austauschbar.

**Du pflegst eine Integration und jemand hat nach Unterstützung gefragt.**
→ [`sdk/README.md`](https://github.com/Chance-Konstruktion/ha-spatial-hub/blob/main/sdk/README.md)
Fünf Zeilen für den einfachsten Fall: eine Liste von Entity-IDs, mehr
nicht. Home Assistant weiß schon, wie `light.kitchen` heißt und in
welchem Raum es liegt.

**Du willst einen eigenen Renderer bauen.**
→ [`docs/RENDERER.md`](https://github.com/Chance-Konstruktion/ha-spatial-hub/blob/main/docs/RENDERER.md)
Der vollständige Vertrag: Transport, Koordinaten, Ebenen, Symbole,
Zurückschreiben, und die vier Konformitätsstufen. Fünf Renderer sind
danach schon gebaut worden, alle von Leuten, die den Quelltext nie
gesehen haben — siehe [Fremde Renderer](Fremde-Renderer).

### Die Rollenverteilung in vier Zeilen

| Wer | Zuständig für | Ausdrücklich nicht |
|---|---|---|
| **Provider** | Daten, plus optional Symbole und Farben | Anordnung, Kamera, Speicherung |
| **Hub** | Sammeln, Platzieren, Themes auflösen | Zeichnen, eine Integration kennen |
| **Renderer** | Darstellung und Bedienung | Daten erfinden, Provider unterscheiden |
| **Home Assistant** | Etagen, Bereiche, Geräte, Zustände | — |

Die Regel, aus der fast jede Entscheidung folgt: **Der Hub darf keine
einzige Integration beim Namen kennen.** Er kennt nur Provider, Ebenen,
Knoten, Kanten, Aktionen und Fähigkeiten — deshalb kann eine neue
Integration Teil des Grundrisses werden, ohne dass sich hier eine Zeile
ändert.

### Wo der Vertrag steht

Nicht hier, sondern im Repository, damit die Testsuite ihn lesen kann:

- [`docs/SPECIFICATION.md`](https://github.com/Chance-Konstruktion/ha-spatial-hub/blob/main/docs/SPECIFICATION.md)
  — was hereinkommt
- [`docs/RENDERER.md`](https://github.com/Chance-Konstruktion/ha-spatial-hub/blob/main/docs/RENDERER.md)
  — was am anderen Ende herausfällt
- [`sdk/schema/`](https://github.com/Chance-Konstruktion/ha-spatial-hub/tree/main/sdk/schema)
  — JSON-Schema und TypeScript-Typen, als Abschrift

Dieses Wiki erklärt, **warum** — die Dokumente sagen, **was**.

## Stand

Früher Vorabstand. Die Software läuft und ist getestet; als Standard ist
sie unbewiesen. Alle bisherigen Provider stammen aus diesem Projekt
selbst, und die fremden Renderer sind Übungen, keine Installationen.
Was das heißt und woran sich das ändern muss, steht unter
[Mitmachen](Mitmachen).
