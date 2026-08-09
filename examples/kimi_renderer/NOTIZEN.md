# NOTIZEN.md — Spatial Hub Renderer

## Was im Vertrag unklar, widersprüchlich oder falsch war

1. **„Ganghöhe" vs. „Luft dazwischen" (SPECIFICATION.md § Sandwich)**
   Der Absatz sagt: „Von der Hinterkante eines Geschosses bis zur Hinterkante des nächsten MUSS mehr Platz sein als ein Geschoss tief ist." Dann folgt ein langer Einschub, dass es die Ganghöhe und nicht die Luft dazwischen sei. Für einen Renderer, der eine 2D-Etagenansicht zeichnet (Stufe 2), ist dieser Absatz irrelevant, aber die Formulierung lässt offen, ob die Hausansicht (Sandwich) zu Stufe 2 gehört oder nicht.

2. **„Fenster" der weitesten Etage (SPECIFICATION.md § Draußen gehört zu einer Etage)**
   „In der Hausansicht teilen sich alle Geschosse ein Fenster, und zwar das der weitesten Etage." Das Wort „Fenster" wird hier als Metapher für den sichtbaren Ausschnitt verwendet, steht aber im selben Kapitel wie echte Fenster. Ein unvorsichtiger Leser könnte meinen, es ginge um echte Fensteröffnungen.

3. **Widerspruch: „Ein Garten ist keine Etage" vs. Außenbereiche-Zuordnung**
   Die Spezifikation sagt, Außenbereiche ohne eigene Etage kommen ans Erdgeschoss. Gleichzeitig sagt sie „Ein Garten ist keine Etage." Das ist logisch konsistent (der Garten ist ein Bereich, keine Etage), aber die Formulierung ist so knapp, dass man beim ersten Lesen einen Widerspruch vermutet.

4. **Node-IDs: Spezifikation sagt „ohne Namespace", Renderer bekommt sie MIT**
   `SPECIFICATION.md` § Node: „Node-IDs, wie *du* sie vergibst — ohne Präfix." `RENDERER.md` § Kennungen korrigiert das: „Die Spezifikation sagt an dieser Stelle 'Node-IDs ohne Namespace' … Für einen Renderer ist der Satz dort trotzdem irreführend." Das ist keine Lüge, aber ein dokumentierter Stolperstein, der erst im Renderer-Vertrag aufgelöst wird.

5. **„Rechne in Pixel, nicht in Etagen-Einheiten" — aber `viewBox` ist nicht falsch**
   `RENDERER.md` § Koordinaten warnt eindringlich vor dem `viewBox`-Weg („Tu das nicht"), sagt dann aber: „Der viewBox-Weg ist nicht falsch." Die Empfehlung ist stark, die Erlaubnis bleibt. Ein Renderer, der den `viewBox`-Weg wählt, ist nicht inkonform, nur unbequem.

6. **Tür/Fenster: „Lücke" ohne Zeichenanweisung**
   Die Spezifikation beschreibt Türen und Fenster als „Lücken" in der Wand, gibt aber keine SVG- oder Canvas-Anweisung, wie eine Lücke in einem `stroke` entsteht. Die einzige konkrete Vorgabe ist: „Ein Renderer, der Wände mit Stärke zeichnet, MUSS die Lücke durch die ganze Mauer führen." Das ist eine Anforderung an das Ergebnis, nicht an den Weg.

7. **`theme.room_style` — keine visuelle Definition**
   Die Werte `outline`, `filled`, `none` sind aufgelistet, aber nicht definiert, was sie visuell bedeuten. `filled` ist intuitiv, `outline` könnte nur die Kontur bedeuten oder eine gefüllte Fläche mit Rahmen.

8. **`theme.labels` — Hover in SVG**
   Der Wert `hover` ist klar im DOM-Kontext, aber in reinem SVG (kein HTML/CSS-Hover auf Gruppen in allen Browsern gleich) nicht trivial. Die Spezifikation gibt keine Hinweise auf die Umsetzung.

## Was ich raten musste, weil es nicht dastand

1. **Wie man eine Wand-Lücke in SVG zeichnet**
   Die Spezifikation fordert Lücken, sagt aber nicht, wie. Ich habe die Wandkante in Segmente aufgeteilt (vor der Öffnung, nach der Öffnung) und die Segmente als separate `line`-Elemente gezeichnet. Die Öffnung selbst bleibt frei.

2. **Wie man Außen- von Innenwänden unterscheidet**
   Die Spezifikation sagt „Außenwand am stärksten, Innenwände leiser", gibt aber kein Kriterium. Ich habe eine Nachbarschaftsprüfung implementiert: Wenn eine Kante eines `indoor`-Bereichs exakt mit einer Kante eines anderen `indoor`-Bereichs übereinstimmt (Toleranz 1e-4), ist sie eine Innenwand. Sonst Außenwand.

3. **Wie ein Service-Gehäuse aussieht**
   „geschlossene Kontur mit einer zweiten Linie knapp innen, so wie eine Bauzeichnung einen Einbau zeigt." Ich habe eine simple geometrische Schrumpfung des Polygons um 6 Pixel verwendet und die innere Kontur gezeichnet.

4. **Wie `virtual`-Bereiche in der Etagenansicht behandelt werden**
   Die Spezifikation sagt, sie gehören „in den Himmel über dem Dach". Ich habe sie in der Etagenansicht komplett ausgeblendet, da sie dort keinen physischen Platz haben.

5. **Wie `floor.plot` (Grundstück) aussieht**
   „unter allem anderen", „der Grund, auf dem das Haus steht". Ich habe es als dunkelgrünes, halbtransparentes Polygon gezeichnet.

6. **Wie `shapes` (freie Flächen) aussehen**
   Nur `color` und `points` sind definiert. Ich habe sie als halbtransparente Polygone mit der angegebenen Farbe gezeichnet.

7. **MDI-Icons ohne Bibliothek**
   Die Spezifikation sagt, ein Renderer soll auf MDI-Namen zurückfallen, wenn kein `icon_set` vorhanden ist. Ohne eingebundene MDI-Bibliothek habe ich ein Fallback-Symbol gebaut: eine gefüllte Form (Kreis/Rechteck) mit dem ersten Buchstaben des Labels.

8. **Tür-Schwenkbogen**
   Die Spezifikation sagt „ein Tür bekommt einen Schwenkbogen", gibt aber keine Parameter (Radius, Öffnungsrichtung, Winkel). Ich habe einen festen Radius von 12 px gewählt und den Bogen in Richtung der Normalen der Wand gezeichnet.

9. **Fenster-Brüstung**
   „die Mauer läuft darunter weiter". Ich habe die Fensteröffnung als Lücke in der Wand gezeichnet und darüber eine dünne blaue Linie als Scheibe.

10. **`theme.room_style` Aussehen**
    Ich habe `filled` als gefülltes Polygon, `outline` als gefülltes Polygon mit sichtbarem Rand und `none` als unsichtbare Füllung interpretiert.

## Wo ich mich am Beispielmodell orientiert habe statt an der Doku

1. **`area.shape` ist kastenlokal**
   Die Spezifikation sagt es, aber erst das Beispielmodell (Wohnzimmer mit 6 Punkten) zeigt, dass die Punkte tatsächlich im Bereich `[0,1]×[0,1]` liegen und auf die `size` des Bereichs skaliert werden müssen.

2. **`doors[].side` bei Rechtecken**
   Die Spezifikation sagt: `0` hinten, `1` rechts, `2` vorne, `3` links. Das Beispielmodell zeigt bei `bad` (Rechteck) `side: 3` für eine Tür und `side: 1` für ein Fenster. Das bestätigt die Reihenfolge.

3. **`floor.outline` ist `{x, y, width, height}`**
   Die Spezifikation beschreibt es als Kasten, das Beispielmodell zeigt die exakte JSON-Struktur mit `x: 0, y: 0, width: 1, height: 1`.

4. **`outdoor_margin` ist 0.28**
   Das Beispielmodell zeigt den konkreten Wert. Die Spezifikation nennt nur „aktuell −0,28 … 1,28".

5. **`icon_sets` vs. `providers[].icon_set`**
   Das Beispielmodell enthält beide Strukturen (top-level `icon_sets` und in jedem Provider `icon_set`). Die Spezifikation erwähnt nur `icon_sets` in `RENDERER.md`, aber das Beispiel zeigt, dass beide vorkommen können.

6. **`metadata.auto_position`**
   Die Spezifikation sagt, der Hub setzt `metadata.auto_position`. Das Beispielmodell zeigt es bei einigen Nodes (`true`) und bei anderen fehlend. Ich habe es nicht visuell unterschieden, da die Positionen sowieso im Modell stehen.

7. **`theme.fallback` existiert**
   Die Spezifikation erwähnt `fallback` nur am Rande. Das Beispielmodell zeigt die vollständige Struktur mit `state_colors` und `quality_colors` darin.

8. **`edges` haben `quality`, `width`, `dashed`**
   Das Beispielmodell zeigt `quality: "good"`, `width: 2.0`, `dashed: true`. Die Spezifikation listet die Felder auf, aber das Beispiel zeigt die konkreten Werte.

9. **`layers` haben `provider_id`, `z_index`, `opacity`, `visible`**
   Das Beispiel zeigt die Struktur einschließlich `visible: false` für `mesh_spuren`.

10. **`hidden` ist leer**
    Das Beispielmodell zeigt `hidden: { nodes: [], areas: [] }`. Die Spezifikation sagt, es ist eine Quittung. Ich habe es ignoriert.

## Was ich bewusst weggelassen habe und warum

1. **Stufe 3 — Bearbeiten (Ziehen, Einrasten, Kamera)**
   Nicht gefordert. Stufe 2 ist das Ziel.

2. **Stufe 4 — Eingebettet in Home Assistant**
   `more-info`, `history`, `action`, `area/assign`, `panel_url` — alles nicht gefordert.

3. **Hausansicht / Sandwich-Ansicht**
   Die Spezifikation beschreibt eine 3D-ähnliche Ansicht mit stehenden Wänden, Bodenplatten und versetzten Etagen. Das ist Stufe 2 nicht explizit verlangt; Stufe 2 verlangt „Grundriss", was als 2D-Etagenansicht interpretiert wurde.

4. **MDI-Icon-Bibliothek**
   Keine externen Bibliotheken erlaubt. Statt MDI-Icons per Namen nachzuladen, gibt es ein Fallback-Symbol (gefüllte Form + Buchstabe).

5. **Kamera (Zoom, Pan, Fit-to-Screen)**
   Die Spezifikation § Camera fordert es, aber das ist Teil der Interaktion und nicht explizit in Stufe 2 gefordert. Der Grundriss wird skaliert, um in den verfügbaren Platz zu passen.

6. **Animationen (`edge.animated`)**
   Das Feld existiert im Modell, aber es ist nicht klar, wie eine Animation in statischem SVG aussehen soll. Weggelassen.

7. **Pfeilspitzen (`edge.directed`)**
   Nicht umgesetzt, da die Richtung nicht visuell spezifiziert ist.

8. **3D / `position.z`**
   Ein 2D-Renderer darf `z` ignorieren. Die Spezifikation bestätigt das.

9. **`custom_layers` und `hidden`**
   `RENDERER.md` sagt ausdrücklich: „Ein Renderer, der nur anzeigt, ignoriert das Feld vollständig."

10. **`area.background` (Hintergrundbilder)**
    Nicht im Beispielmodell vorhanden und komplex umzusetzen (Bild-URLs in SVG). Weggelassen.

11. **`floor.metres` (Maßstab)**
    Die Spezifikation sagt: „fehlt es, MUSS ein Renderer schlicht keine Maße anzeigen". Weggelassen.

12. **`unjoined` (getrennte Wände)**
    Das Feld ist in der Spezifikation erwähnt, aber nicht im Beispielmodell. Die Nachbarschaftsprüfung arbeitet rein geometrisch.

13. **Treppen-Erkennung**
    Die Spezifikation sagt: „Woran ein Renderer sie erkennt, ist ihm überlassen". Ich habe keine Treppenerkennung implementiert.

14. **Nutzeranordnung (`node.scale`, `node.rotation`, `node.label_offset`)**
    Die Spezifikation erwähnt diese Felder als vom Hub ergänzt, aber sie sind nicht im Beispielmodell. Weggelassen.

15. **Entity-Details (`node.entities` mit `current`, `target`, `unit`)**
    Die Spezifikation beschreibt sie ausführlich, aber für einen reinen Grundriss-Renderer (Stufe 2) sind sie nicht zwingend. Ein Popup wäre Stufe 4.

16. **Actions und Confirm-Dialoge**
    Nicht gefordert für Stufe 2.

17. **Anchors visualisieren**
    `metadata.anchor_spread` und `metadata.anchored` könnten als Fehlerbalken/Hof gezeichnet werden. Weggelassen, da nicht explizit gefordert.
