# Wenn etwas nicht geht

## Zuerst: die Diagnose

Der Hub beantwortet die Frage „warum ist da nichts?" selbst. Im Panel
unter *Einstellungen → Diagnose*, oder über die Websocket-API:

```jsonc
{ "id": 1, "type": "spatial_hub/diagnostics" }
```

Sie meldet **je Provider**, was geliefert wurde, was verworfen wurde,
was in eine Zeitüberschreitung lief, was eine Ausnahme geworfen hat und
was nach einem Tippfehler in der Anmeldung aussieht. Eine leere Ebene
soll nie ein Rätsel sein.

Die meisten Fragen unten beantwortet sie, bevor man sie stellt.

---

## Der Grundriss ist leer

**Kennt Home Assistant deine Räume?** Der Hub erfindet keine. Unter
*Einstellungen → Bereiche & Zonen* müssen Bereiche existieren, und
Geräte müssen ihnen zugeordnet sein. Ohne das gibt es nichts zu
zeichnen.

**Ist mindestens ein Provider angemeldet?** Ohne Provider zeigt der Hub
die Räume, aber keine Geräte. Der eingebaute Generic Adapter füllt das
normalerweise: Er baut Ebenen aus Domänen und Geräteklassen, ohne dass
eine Integration etwas tun muss.

**Sind alle Ebenen ausgeschaltet?** Sichtbarkeit hängt am **Provider**,
nicht an der einzelnen Ebene: Ein Provider verschwindet vom Plan, wenn
*alle* seine Ebenen unsichtbar sind. Ein Klick in der Ebenenliste bringt
ihn zurück.

## Ein Gerät fehlt

**Hat es einen Bereich?** Ein Gerät ohne Bereich hat keinen Ort. Der Hub
rät ihn nicht — das wäre eine Behauptung über dein Haus.

**Ist es ausgeblendet?** Ausgeblendete Geräte stehen in `hidden` und
sind aus dem Modell bereits entfernt. Im Panel lassen sie sich wieder
einblenden.

**Was sagt die Diagnose?** Wenn ein Provider den Knoten geliefert hat
und er trotzdem fehlt, steht der Grund dort — meist eine fehlende
Kennung oder ein Feld, das nicht gelesen werden konnte.

## Ein Gerät sitzt im falschen Raum

Zieh es hin, wo es hingehört. Das speichert eine Überschreibung, und die
schlägt jede automatische Anordnung.

**Rechtsklick → Zurücksetzen** gibt es wieder an die Automatik zurück.

Willst du das Gerät nicht nur im Plan, sondern **in Home Assistant**
umziehen, dann ist das der Weg über *In Bereich einsortieren* im Popup.
Das ändert die Konfiguration, die auch jede Automatisierung und jeder
Sprachassistent liest — deshalb ist es Administratoren vorbehalten.

## Der Garten ist abgeschnitten

Das ist ein Fehler im Renderer, nicht in deinen Daten. Das Haus belegt
`0…1`, Außenbereiche liegen absichtlich **außerhalb** davon. Ein
Renderer, der Koordinaten auf `0…1` begrenzt, schneidet den Garten weg.
Der eingebaute tut das nicht; wenn du einen fremden benutzt, ist es
diese Stelle.

## Das Panel bleibt schwarz nach einem Update

Der Browser hält die alte Fassung im Zwischenspeicher. Ein hartes
Neuladen (Strg+Umschalt+R) hilft. Passiert das nach *jedem* Update,
melde es bitte — die Cache-Kennung soll sich mit jeder Änderung ändern,
und wenn nicht, ist das ein Fehler.

## Symbole fehlen oder sind riesig

Provider-Symbole sind vollständige SVG-Dateien ohne brauchbare
Eigengröße; **der Renderer bestimmt die Größe**. Ein Symbol, das den
halben Bildschirm füllt, hat keine bekommen — oder eine CSS-Regel wie
`svg { width: 100% }` hat sie überschrieben. Beides ist in
`docs/RENDERER.md` unter § Symbole beschrieben, mit Lösung.

Fehlt ein Symbol ganz, war nichts Zeichenbares darin: Der Hub siebt
jedes Provider-SVG einmal bei der Anmeldung, und was nur aus Skript und
Nachladen bestand, kommt nicht durch. Der Rückfall auf den MDI-Namen ist
dann der normale Weg.

## Eine Aktion schlägt fehl

Die Fehlermeldung kommt vom **Provider**, nicht vom Hub — der führt
nichts selbst aus, sondern reicht durch. Steht dort etwas Unverständliches,
gehört die Frage zu der Integration, die die Aktion angeboten hat.

Steht dort `unauthorized`, fehlen Administratorrechte. Aktionen und das
Einsortieren in Bereiche sind bewusst darauf beschränkt.

## Nichts davon passt

Öffne ein Issue mit der Ausgabe von `spatial_hub/diagnostics`, deiner
Home-Assistant-Fassung und dem, was du erwartet hättest. Die Diagnose
ist die eine Angabe, die fast immer entscheidet — ohne sie fängt jede
Antwort mit derselben Rückfrage an.
