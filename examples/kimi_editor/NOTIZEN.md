# NOTIZEN.md — Spatial Hub Editor (Stufe 3)

## Was im Vertrag unklar, widersprüchlich oder falsch war

1. **`layout/set` — „die Kennung *mit* Präfix, wie im Modell"**
   Das steht so in RENDERER.md § Zurückschreiben. Aber im Modell haben **Areas keine Präfixe** (z. B. `"kueche"`), während **Nodes Präfixe haben** (`"demo:cco"`). Layers haben wiederum keine Präfixe mit Doppelpunkt (`"demo_layer"`). Ich musste raten, dass „wie im Modell" wörtlich zu nehmen ist: für Nodes mit Präfix, für Areas und Layers ohne. Eine einheitliche Regel „immer mit Präfix" wäre falsch gewesen.

2. **`position.z` beim Zurückschreiben**
   Die Prosa sagt, `z` ist optional und nicht in Metern. Aber bei `layout/set` für `position` muss ich ein komplettes Objekt senden. Ich habe `z: 0` ergänzt, wenn es fehlte. Unklar, ob das erlaubt ist oder ob ich `z` weglassen darf. Das Schema verlangt `x` und `y`, `z` ist optional — also sollte Weglassen erlaubt sein, aber die Sicherheit fehlte.

3. **„Rechne in Pixel, nicht in Etagen-Einheiten" vs. SVG-`viewBox`**
   Die Warnung in RENDERER.md § Koordinaten ist verständlich, aber für einen SVG-basierten Renderer ist eine Kamera-Transform auf einer Gruppe (`<g transform="translate(...) scale(...)">`) technisch äquivalent zu einem `viewBox`, nur mit anderer API. Ich habe die Empfehlung befolgt (Pixel-Berechnung + Gruppen-Transform), aber die Aussage „Tu das nicht" bezog sich auf `viewBox` als Koordinatensystem für das ganze SVG — nicht auf jede Form von Transform.

4. **Türen/Fenster: „side: 0 hinten, 1 rechts, 2 vorne, 3 links"**
   Ohne ein Bild ist unklar, was „hinten" und „vorne" im Kastenkoordinatensystem bedeutet. Ich habe es am Beispielmodell abgelesen: y=0 ist oben (hinten?), y=1 ist unten (vorne?). Die Interpretation 0=oben, 1=rechts, 2=unten, 3=links scheint mit dem Diele-Beispiel zu korrelieren (Tür oben im Plan).

5. **`layout/set` für `size` von Areas**
   Nirgends steht explizit, dass `size` ein erlaubtes Feld für `layout/set` bei Areas ist. Ich habe es angenommen, weil es der einzige Weg ist, Größenänderungen zu persistieren. Wenn der Hub es ablehnt, wäre das ein Rückschlag, der nicht vorhersehbar war.

6. **Layer-Visibility speichern**
   Die Doku beschreibt, wie Sichtbarkeit gelesen wird, aber nicht, ob `layout/set` mit `section: "layers"` erlaubt ist. Ich habe es implementiert, weil Layers im Modell stehen und `visible` ein Feld darin ist. Aber es stand nicht ausdrücklich in der Befehlsliste.

## Was ich raten musste, weil es nicht dastand

- **Wie groß ist ein Node?** `theme.node_size` ist 0.4…3, aber in welcher Einheit? Ich habe es als Multiplikator für einen Basiswert von 10 Pixeln interpretiert. Nirgends steht die Basiseinheit.
- **Wie initialisieren sich Kamera und Fit?** Die Doku fordert Fit-to-Screen, aber nicht, wie die Startposition aussieht. Ich habe die Kamera so initialisiert, dass das Haus (inkl. Margin) mittig liegt.
- **Resize-Handles für Räume:** Nicht spezifiziert. Ich habe 4 Eck-Handles implementiert, die die `size` und `position` (als Mittelpunkt) gleichzeitig anpassen.
- **Kontextmenü für Reset:** Nicht spezifiziert, wo der „Zurücksetzen"-Knopf sitzen soll. Ich habe ein Rechtsklick-Menü gewählt.
- **Ob `layout/reset` sofortiges Neuladen erfordert:** Ich lade das Modell nach erfolgreichem Reset neu, um den alten Zustand wiederherzustellen. Das ist eine Annahme.
- **Wie `z_index` bei mehreren sichtbaren Layers desselben Providers zu behandeln ist:** Die Doku sagt „höchsten z_index und höchste opacity nehmen". Ich habe die Sichtbarkeit pro Provider gruppiert (OR über alle Layers), aber nicht den z_index für die Zeichenreihenfolge verwendet. Das ist ein Kompromiss.

## Wo ich mich am Beispielmodell orientieren musste statt an der Doku

- **`doors`/`windows` Seiten-Interpretation:** Die Bezeichnungen „hinten/vorne/links/rechts" waren ohne das Beispielmodell nicht eindeutig. Ich habe die Diele (`doors: [{side:0, at:0.5}]`) als Referenz genutzt: Die Diele liegt bei y=0.25, die Tür bei side=0 muss also die obere Kante sein.
- **`shape` des Wohnzimmers:** Die L-förmigen Punkte (`0,0 → 1,0 → 1,0.55 → 0.45,0.55 → 0.45,1 → 0,1`) haben bestätigt, dass 0,0 links oben ist und y nach unten zeigt.
- **`outdoor_margin: 0.28`:** Hat gezeigt, wie viel Rand um das Haus gezeichnet werden muss.
- **Node-Präfixe:** Das Beispielmodell zeigt eindeutig `demo:pl-wohn` etc., während Areas `kueche` heißen. Das war der einzige verlässliche Hinweis für das `layout/set`-Präfix-Problem.
- **`metadata.auto_position`:** Im Beispiel bei einigen Nodes gesetzt, bei anderen nicht. Hätte ich raten können, aber das Beispiel zeigt, dass es nicht immer vorhanden ist.

## Was ich bewusst weggelassen habe und warum

- **`shapes` (freie Formen):** Die Doku sagt, der Hub liest sie nie. Sie sind im Beispielmodell leer. Für einen funktionalen Editor war das der erste Kandidat zum Streichen.
- **`area.background`:** Nicht implementiert. Der Hub liest es nie, und es wäre ein zusätzlicher Bild-Rendering-Pfad gewesen.
- **`unjoined` (Wand-Trennungen):** Die Wand-Logik wäre deutlich komplexer geworden (Kollisionserkennung für Wände). Ich habe stattdessen jede Area unabhängig gezeichnet.
- **`service`-Bereiche als „Gehäuse":** Die Doku fordert eine geschlossene Kontur mit zweiter Linie innen. Ich habe sie wie `indoor` gezeichnet, aber mit anderer Füllfarbe. Das ist ein Zeichendetail, das die Funktionalität nicht beeinträchtigt.
- **`edge.animated` / `edge.directed`:** Nicht visuell umgesetzt. Pfeilspitzen und Animationen wären reiner optischer Schnicksack gewesen.
- **`node.rotation`, `node.scale`, `node.label_offset`:** In der Prosa als „aus Nutzeranordnung" erwähnt, aber ohne Semantik. Ich habe sie ignoriert.
- **`theme.edge_style: curved`:** Nur straight implementiert. Kurven wären ein zusätzlicher Pfad-Generator gewesen.
- **`theme.snap_reach`:** Kein Einrasten implementiert. Das wäre ein großer zusätzlicher Interaktions-Block.
- **`spatial_hub/area/assign`, `spatial_hub/history`, `more-info`, `provider.panel_url`:** Das sind explizit Stufe 4 laut RENDERER.md. Dieser Lauf zielt auf Stufe 3.
- **Hausansicht (Sandwich):** `in_sandwich` und `single_only` wurden nicht berücksichtigt, da wir nur eine Einzel-Etagen-Ansicht haben.
- **Maßstab (`floor.metres`):** Nicht angezeigt. Die Doku erlaubt das explizit.
- **3D / `z`-Achse:** Ignoriert, wie von der Spezifikation empfohlen.

## Zum Schema

### Hat es geholfen?

**Ja, für die schnelle maschinelle Übersicht.** Wenn ich prüfen wollte, ob ein Feld ein Array oder ein Objekt ist, ob eine Zahl ein `minimum` hat, oder welche Felder in `Opening` required sind, war das Schema schneller als die Prosa. Die TypeScript-Datei war besonders nützlich, um die Interface-Namen und verschachtelten Typen zu sehen.

### Hat es mich irgendwo in die falsche Richtung geschickt?

**Nein direkt, aber es hat Lücken aufgezeigt, die die Prosa nicht hatte:**
- `model.schema.json` listet `user.is_admin` auf. Das war verlockend, diesen Wert zu verwenden, statt `auth/current_user` abzufragen. Die Prosa sagt aber explizit, dass `is_admin` nicht im Modell ist und man `auth/current_user` senden muss. Ich habe beides gemacht (erst auth/current_user, dann Fallback auf Modell), aber das Schema suggeriert fälschlich, dass der Wert direkt verfügbar ist.
- Das `provider.schema.json` beschreibt die Provider-Seite. Ich habe es am Anfang konsultiert und dann festgestellt, dass es für einen Renderer irrelevant ist (außer um zu verstehen, woher die Daten kommen). Es hat keine falsche Richtung geschickt, aber es war Ablenkung.

### Feld im Schema, das in der Prosa fehlt (oder umgekehrt)

**Im Schema, nicht in der Prosa erklärt:**
- `custom_layers_are_default`: Im Schema als `boolean`, in der Prosa nur als „Editor-Sache, siehe unten" erwähnt, ohne Bedeutung.
- `user.is_admin`: Im Schema vorhanden, in RENDERER.md explizit als „nicht im Modell" bezeichnet.
- `Theme.fallback`: Im Schema gut dokumentiert, in der Prosa nur kurz erwähnt.

**In der Prosa, nicht explizit im Schema:**
- `metadata.auto_position`: In RENDERER.md § Koordinaten erwähnt, im Schema steht es nur unter dem freien `metadata`-Objekt.
- `metadata.anchored` / `metadata.anchor_spread`: Ebenfalls nur in der Prosa erklärt.
- Die komplette Semantik von `layout/set` und `layout/reset` (z. B. dass `null` ein Override löscht) steht nur in der Prosa.

### Wann ich aufgehört habe, hineinzusehen

Nach etwa 20 Minuten. Sobald die grundlegende Datenstruktur klar war (Model → Floors → Areas → Nodes → Edges → Layers → Theme), habe ich hauptsächlich in der Prosa nachgeschlagen, weil die Semantik (was bedeutet ein Feld, was ist die Sichtbarkeitsregel, wie sind Koordinaten zu interpretieren) nur dort steht. Das Schema wurde danach nur noch als „schneller Typ-Check" verwendet (z. B. „hat `Opening` ein `kind`-Feld?"). Für die Interaktionslogik (Drag, Resize, Camera) war sowieso kein Schema hilfreich.

---

**Fazit:** Der Vertrag reicht für Stufe 3, aber die Stelle `layout/set` mit dem Präfix-Problem bei Areas/Layers vs. Nodes ist eine Falle, in die man als unabhängiger Entwickler hineinfällt. Das Schema hilft bei der Struktur, aber die Semantik lebt ausschließlich in der Prosa. Widersprüche zwischen beiden waren selten, aber das `user.is_admin`-Beispiel ist ein echtes Stolperstein.
