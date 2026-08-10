# Fragen und Antworten

Warum es so ist, wie es ist. Was es *tut*, steht in den Verträgen — hier
stehen die Entscheidungen dahinter.

## Warum noch ein Grundriss? Es gibt doch schon welche

Es gibt schöne. Was keinem davon fehlt, ist die Zeichnung — es fehlt der
**Ort, an dem die Daten herkommen**. Jeder von ihnen wird von Hand
gepflegt, Entität für Entität, Koordinate für Koordinate, und jeder muss
wieder angefasst werden, wenn ein Raum umbenannt wird, ein Gerät umzieht
oder eine Lampe dazukommt.

Diese Handarbeit ist kein Mangel jener Projekte. Sie ist eine fehlende
Schicht darunter, und der Hub ist ein Versuch, genau diese Schicht zu
bauen: ein Dienst, der beantwortet, *was in diesem Haus ist und wo* —
zusammengesetzt aus Registries und Integrationen, nicht aus Klickarbeit.

## Warum darf der Hub keine Integration beim Namen kennen?

Weil er sonst genau so alt wird wie die Liste, die jemand einmal
gepflegt hat. Ein Hub, der `if provider == "unifi"` enthält, ist ein Hub,
der bei der nächsten Integration wieder angefasst werden muss — und beim
übernächsten Mal von jemandem, der nicht mehr weiß, warum die
Sonderbehandlung dort steht.

Die Regel hat einen Preis: Alles, was eine Integration über sich sagen
will, muss durch das gemeinsame Vokabular passen — Knoten, Kanten,
Zustände, Fähigkeiten, Symbole. Das ist unbequem, wenn man ein
Spezialfeld will. Es ist der Grund, warum die nächste Integration von
selbst richtig aussieht.

Dasselbe gilt für Renderer: Einer, der auf `"tpms"` prüft, um einen
Reifendrucksensor zu erkennen, begeht dieselbe Regelverletzung. Die
richtige Frage ist `device_class`.

## Warum normalisierte Koordinaten statt Metern?

Weil dasselbe Modell auf einem Telefon, einem Tablet und einem
Wandpanel richtig aussehen soll. `0…1` ist bildschirmunabhängig; Meter
sind es nicht.

Und weil die meisten Leute ihr Haus **nicht** auf den Zentimeter kennen.
Der Editor funktioniert nach Augenmaß — ziehen, bis es aussieht wie zu
Hause —, und ein so gezeichneter Grundriss ist ein gültiger Grundriss.
Wer sein Haus exakt kennt, gibt `metres` an, eine einzige Zahl; alle
anderen Längen rechnen sich daraus. Nichts setzt sie voraus.

## Warum liegt der Garten außerhalb von 0…1?

Weil ein Garten kein Stockwerk ist. Bekäme er eins, läge es zwischen
Keller und Erdgeschoss, als könne man in den Garten hinuntersteigen —
und ein Haus mit Vorgarten, Hintergarten und Terrasse hätte gleich drei
davon.

Stattdessen gehören alle Außenbereiche zum Erdgeschoss und legen sich
als Ring darum. Das Fenster einer Etage mit Außenbereich reicht deshalb
von `-0,28` bis `1,28`. Ein Renderer, der auf `0…1` klemmt, schneidet
genau das weg — der häufigste Fehler in fünfzehn fremden Läufen.

## Warum entscheidet `layer_id` nicht über Sichtbarkeit?

Weil Zugehörigkeit und Sichtbarkeit zwei Fragen sind. Ein Provider darf
seine Geräte in Gruppen ordnen; er soll dadurch nicht riskieren, dass die
Hälfte verschwindet, wenn jemand eine Gruppe ausblendet.

Die Regel: **Ein Provider verschwindet vom Plan, wenn alle seine Ebenen
unsichtbar sind.** Nie halb, nie geraten. Wer wirklich getrennt schalten
will, hat zwei Provider.

An dieser Stelle ist ein unabhängiger Entwickler gescheitert, deshalb
steht sie im Vertrag mit Codebeispiel.

## Warum trägt das Änderungsereignis keine Daten?

Weil eine teilweise Aktualisierung eine zweite Wahrheit neben dem Modell
wäre — und die erste, die auseinanderläuft. Das Ereignis nennt nur einen
Grund, und die einzige richtige Reaktion auf **jeden** Grund ist
dieselbe: das Modell neu holen.

Für sehr große Installationen ist ein Delta-Kanal vorgesehen. Er käme als
*zusätzlicher* Befehl, nie als Änderung an `subscribe`: Ein Renderer, der
heute funktioniert, funktioniert dann weiter.

## Warum ist ein Provider-SVG sicher?

Weil der Hub jedes einmal bei der Anmeldung siebt und **neu aufschreibt**,
statt Verbotenes herauszuschneiden. Wer entfernt, muss jede Schreibweise
kennen, in der etwas auftreten kann; wer nur Erlaubtes hinschreibt, muss
das nie — was er nicht versteht, kommt nicht mit.

Übrig bleibt, was zeichnet. Nicht übrig bleibt alles, was ausführt
(`script`, `on…`), alles, was nachlädt (`image`, `use`,
`foreignObject`) und jede URL, die nicht in dieselbe Zeichnung zeigt.

Diese Grenze liegt bewusst **im Hub und nicht im Renderer** — sonst läge
sie in jedem Renderer noch einmal, in JavaScript, in Rust, in Kotlin,
jeder mit eigenen Lücken.

## Warum ist der mitgelieferte Renderer nicht ausgelagert?

Er ist zweieinhalbmal so groß wie der ganze Hub, und die Sorge ist
berechtigt: Wer installiert, sieht ein Panel und hält *das* für das
Produkt.

Trotzdem bleibt er vorerst, aus zwei Gründen. Erstens ist er der
einzige Nutzer der Schnittstelle, der sie wirklich unter Druck setzt;
getrennt würde er zum konservativen Client, und der Vertrag hörte auf zu
wachsen. Zweitens sähe ein neuer Nutzer nach der Installation eine leere
Seitenleiste und müsste ein zweites Paket suchen, bevor er den ersten
Nutzen sieht.

Die Bedingung für die Trennung steht in `ROADMAP.md` § F und ist von
außen prüfbar: **ein fremder Renderer auf Stufe 4, und zwei Provider,
die nicht wir pflegen.** Beides ist heute nicht erfüllt.

## Muss ich meine Integration ändern, um mitzumachen?

Nein. Fünf Zeilen im `async_setup_entry`, und die einfachste Fassung ist
eine Liste von Entity-IDs:

```python
spatial_provider(
    hass, entry,
    name="My Integration",
    data=lambda: ["light.kitchen", "switch.coffee_machine"],
)
```

Die Datei, die du dafür brauchst, kopierst du dir neben deinen Code —
du importierst **nichts** aus dem Hub. Ohne installierten Hub verhält
sich deine Integration exakt so, als gäbe es diesen Code nicht.

## Und wenn ich nicht will?

Das ist eine völlig vernünftige Antwort, und sie kostet deine Nutzer
nichts: Sie können die Ebene im Editor selbst zusammenstellen, indem sie
beschreiben, was daraufgehört. Der Adapter ist besser — er weiß, was
deine Daten bedeuten — aber er ist keine Voraussetzung.
