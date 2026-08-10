# Das Wiki

Diese Dateien sind der Inhalt des **GitHub-Wikis** und liegen hier im
Repository, damit sie mit ihm zusammen versioniert und gesichert sind.
Das Wiki selbst ist ein eigenes Git-Repository:

```bash
git clone https://github.com/Chance-Konstruktion/ha-spatial-hub.wiki.git
cp wiki/*.md ha-spatial-hub.wiki/
cd ha-spatial-hub.wiki && git add -A && git commit -m "…" && git push
```

Der Dateiname ist der Seitenname; `Home.md` ist die Startseite.

## Was hier hineingehört — und was nicht

**Nicht ins Wiki gehören die Verträge.** `docs/SPECIFICATION.md` und
`docs/RENDERER.md` bleiben im Repository, und zwar aus einem Grund, der
schwerer wiegt als jede Bequemlichkeit: Die Testsuite liest sie. Über
zwanzig Tests prüfen, dass jeder registrierte Websocket-Befehl im
Vertrag steht, dass jedes Feld erklärt ist, dass Prosa und Code
dieselben Vokabeln benutzen. Ein Dokument im Wiki liegt in einem anderen
Repository, und **kein Test kann es mehr sehen**.

Genau das ist die Eigenschaft, die dieses Projekt trägt. Die Verträge
wären nach zwei Wochen im Wiki wieder falsch, und niemand würde es
merken.

**Ins Wiki gehört alles, was kein Test prüfen kann:**

| Seite | Wofür |
|---|---|
| `Home.md` | Wo man anfängt — die eine Seite, die jemand zuerst sieht |
| `Installation.md` | HACS, manuell, erste Schritte, was danach zu sehen ist |
| `Fragen-und-Antworten.md` | Warum es so ist, wie es ist |
| `Wenn-etwas-nicht-geht.md` | Fehlersuche, Diagnose, wo man hinschaut |
| `Fremde-Renderer.md` | Die Geschichte der fünfzehn Läufe, als Beleg |
| `Mitmachen.md` | Wie man einen Provider oder Renderer beisteuert |

Faustregel: **Was normativ ist, gehört ins Repository. Was erzählend
ist, gehört ins Wiki.** Wenn eine Wiki-Seite anfängt, Feldnamen
aufzuzählen, ist sie an der falschen Stelle — dann gehört der Absatz in
den Vertrag und ins Wiki nur der Verweis darauf.
