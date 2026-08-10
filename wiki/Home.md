# Spatial Hub

> Ein Grundriss, der nicht zeichnet, was du konfiguriert hast, sondern
> was dein Haus ist.

Spatial Hub ist **keine Karte**. Es ist ein Dienst in Home Assistant, der
räumliche Daten von beliebigen Integrationen einsammelt, sie mit Home
Assistants eigenen Etagen und Bereichen zusammenführt und **ein** Modell
daraus ausliefert — das jeder Renderer zeichnen kann.

Der Hub kennt weder Powerline noch UniFi noch Shelly. Er kennt nur
Provider, Ebenen, Knoten, Kanten, Aktionen und Fähigkeiten. Genau
deshalb kann eine neue Integration Teil des Grundrisses werden, ohne
dass sich hier eine Zeile ändert.

## Wo du anfängst

**Du willst es benutzen.**
→ [Installation](Installation) · danach zeigt die Seitenleiste dein Haus.
Nichts einzurichten; wenn Home Assistant Etagen und Bereiche kennt, steht
der Grundriss.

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

**Etwas geht nicht.**
→ [Wenn etwas nicht geht](Wenn-etwas-nicht-geht)

**Warum ist das so gebaut?**
→ [Fragen und Antworten](Fragen-und-Antworten)

## Die Rollenverteilung in vier Zeilen

| Wer | Zuständig für | Ausdrücklich nicht |
|---|---|---|
| **Provider** | Daten, plus optional Symbole und Farben | Anordnung, Kamera, Speicherung |
| **Hub** | Sammeln, Platzieren, Themes auflösen | Zeichnen, eine Integration kennen |
| **Renderer** | Darstellung und Bedienung | Daten erfinden, Provider unterscheiden |
| **Home Assistant** | Etagen, Bereiche, Geräte, Zustände | — |

Die Regel, aus der fast jede Entscheidung folgt: **Der Hub darf keine
einzige Integration beim Namen kennen.**

## Wo der Vertrag steht

Alles Normative liegt im Repository, nicht hier — und das ist Absicht.
Die Testsuite liest die Verträge: Über zwanzig Tests prüfen, dass jeder
Websocket-Befehl darin steht, dass jedes Feld erklärt ist, dass Prosa
und Code dieselben Vokabeln benutzen. Ein Dokument im Wiki läge in einem
anderen Repository, und kein Test könnte es mehr sehen.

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
