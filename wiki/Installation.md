# Installation

## Über HACS

1. HACS → **Integrationen** → Menü oben rechts → *Benutzerdefinierte
   Repositories*
2. `https://github.com/Chance-Konstruktion/ha-spatial-hub` als Kategorie
   **Integration** hinzufügen
3. *Spatial Hub* suchen, installieren
4. Home Assistant neu starten
5. *Einstellungen → Geräte & Dienste → Integration hinzufügen* →
   **Spatial Hub**

## Von Hand

Den Ordner `custom_components/spatial_hub/` in dein
`config/custom_components/` kopieren, neu starten, Integration
hinzufügen. Es gibt keinen Build-Schritt, kein npm, kein Bundle — das
Panel besteht aus ES-Modulen, die der Browser direkt lädt.

## Was danach passieren soll

**Nichts einzurichten.** Direkt nach der Installation steht *Spatial
Hub* in der Seitenleiste, und dort steht dein Haus: Etagen als Reiter,
Räume als Flächen, Geräte als Punkte darin.

Das funktioniert, weil Home Assistant das meiste schon weiß. Etagen und
Bereiche kommen aus seiner Registry, Geräte aus ihren Bereichen, Namen
und Symbole aus den Entitäten. Der Hub erfindet nichts dazu.

Ist die Seitenleiste leer, ist meistens Home Assistant selbst noch leer
— siehe [Wenn etwas nicht geht](Wenn-etwas-nicht-geht).

## Was du danach tun kannst, aber nicht musst

**Räume zurechtziehen.** Der Editor arbeitet nach Augenmaß: Räume
verschieben, in der Größe ändern, Konturen zeichnen, Türen und Fenster
setzen. Nichts davon ist nötig, damit der Plan funktioniert — es macht
ihn nur zu *deinem* Haus statt zu einem Raster.

**Geräte umsortieren.** Ein Gerät an die richtige Stelle ziehen
speichert eine Überschreibung, die jede Automatik schlägt. Rechtsklick →
*Zurücksetzen* nimmt sie zurück.

Willst du ein Gerät nicht nur im Plan, sondern **in Home Assistant**
umziehen, geht das über *In Bereich einsortieren* im Popup. Das ändert
die Konfiguration, die auch Automatisierungen und Sprachassistenten
lesen — deshalb nur für Administratoren.

**Eigene Ebenen bauen.** Statt auf eine Integration zu warten, kannst du
eine Ebene selbst beschreiben: „alle Lichter", „alles mit Geräteklasse
Temperatur". Der Hub baut sie aus dem, was wirklich da ist.

## Anforderungen

Home Assistant 2024.6 oder neuer. Sonst nichts — keine Datenbank, kein
MQTT, keine Cloud, keine weiteren Integrationen.

## Aktualisieren

Über HACS wie jede andere Integration, danach neu starten. Bleibt das
Panel danach schwarz, ist es der Browser-Zwischenspeicher: einmal hart
neu laden. Sollte das bei *jedem* Update passieren, ist es ein Fehler —
dann bitte melden.

## Deinstallieren

Integration entfernen, Ordner löschen. Die gespeicherte Anordnung liegt
in `.storage/spatial_hub` und verschwindet mit der Integration. An deinen
Geräten, Bereichen und Etagen ändert das nichts — der Hub hat sie nie
besessen, er hat sie nur gelesen.

Die einzige Ausnahme: Wenn du Geräte über *In Bereich einsortieren*
verschoben hast, sind diese Änderungen in Home Assistants eigener
Registry und bleiben. Das ist Absicht — sie gehören dorthin.
