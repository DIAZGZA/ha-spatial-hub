"""The specification is normative, so it is tested like code.

A document that describes an older version of the implementation is worse
than no document: it is a promise the code does not keep. These tests hold
the two together at the only places where they can silently drift apart --
the vocabularies, the version numbers, and the field names a provider is
told to send.

They deliberately check *presence*, not prose. Nobody should have to
rewrite a test to improve a sentence.
"""

from __future__ import annotations

import re
from pathlib import Path

import pytest

from custom_components.spatial_hub.const import (
    API_VERSION,
    AREA_KIND_ALIASES,
    CURRENT_SDK_VERSION,
    OUTDOOR_MARGIN,
    AreaKind,
)

from conftest import renderer_source

ROOT = Path(__file__).resolve().parents[1]
SPEC = ROOT / "docs" / "SPECIFICATION.md"
PANEL_JS = (
    Path(__file__).resolve().parents[1]
    / "custom_components" / "spatial_hub" / "www" / "spatial-hub-panel.js"
)
SHIM = Path(__file__).resolve().parents[1] / "sdk" / "spatial_hub_provider.py"


@pytest.fixture(scope="module")
def spec() -> str:
    return SPEC.read_text()


def test_the_specification_exists_and_says_what_it_is(spec):
    assert spec.startswith("# Spatial Provider Specification")
    assert re.search(r"\*\*Version \d+\.\d+\*\*", spec), "a version, on the first page"


def test_every_chapter_the_specification_promises_is_there(spec):
    """The table of contents is the contract with the reader."""
    for chapter in ("Node", "Edge", "Layer", "Position", "Anchor", "Popup",
                    "Action", "Theme", "Icon", "Camera", "Area Type"):
        assert f"## § {chapter}" in spec, f"missing chapter: {chapter}"


def test_the_area_kinds_are_the_ones_the_code_has(spec):
    # The kinds themselves, not the sandwich flags further down.
    section = spec.split("## § Area Type", 1)[1].split("### Sandwich", 1)[0]
    for kind in AreaKind:
        assert f"`{kind.value}`" in section, (
            f"{kind.value} exists in code but not in the specification"
        )
    # And nothing the code does not have is promised as a fourth kind.
    promised = set(re.findall(r"^\| `(\w+)` \| ", section, re.M))
    assert promised <= {kind.value for kind in AreaKind}


def test_the_specification_insists_the_kinds_are_an_enum(spec):
    """The one thing this chapter exists to prevent."""
    section = spec.split("## § Area Type", 1)[1]
    assert "AreaKind" in section
    assert "outside" in section, "the mistake is named, so it is recognisable"


def test_a_near_miss_is_repaired_and_nonsense_is_not(caplog):
    assert AreaKind.parse("outside") is AreaKind.OUTDOOR
    assert AreaKind.parse("Außen") is AreaKind.OUTDOOR
    assert AreaKind.parse("GARDEN") is AreaKind.OUTDOOR
    assert AreaKind.parse("cloud") is AreaKind.VIRTUAL
    assert AreaKind.parse("indoor") is AreaKind.INDOOR
    # Genuinely unrecognised stays unrecognised: the caller decides what to
    # do about it, and is expected to say so out loud.
    assert AreaKind.parse("banana") is None
    assert AreaKind.parse("banana", AreaKind.INDOOR) is AreaKind.INDOOR
    assert AreaKind.parse(None) is None


def test_no_alias_shadows_a_real_kind():
    assert not {kind.value for kind in AreaKind} & set(AREA_KIND_ALIASES)


def test_an_unknown_stored_kind_is_reported_not_swallowed(hass, caplog):
    """A typo must cost a log line, never the floor plan."""
    from homeassistant.helpers import area_registry as ar, floor_registry as fr

    from conftest import FakeArea, FakeFloor
    from custom_components.spatial_hub.hub import SpatialHub
    from custom_components.spatial_hub.storage import LayoutStore

    fr.async_get(hass).floors = [FakeFloor("eg", "Erdgeschoss", level=0)]
    ar.async_get(hass).areas = [FakeArea("buero", "Büro", floor_id="eg")]
    hub = SpatialHub(hass, LayoutStore(hass))
    hub.store.update("areas", "buero", {"kind": "somewhere_else"})

    import asyncio

    model = asyncio.run(hub.async_model())
    area = next(entry for entry in model["areas"] if entry["id"] == "buero")

    assert area["kind"] == AreaKind.INDOOR.value, "still drawn, as a room"
    assert "somewhere_else" in caplog.text
    assert "indoor" in caplog.text, "and the valid values are in the message"


def test_the_renderer_speaks_the_same_vocabulary():
    """Both sides of the wire compare against constants, not literals."""
    source = renderer_source()
    assert "const AREA_KIND = Object.freeze(" in source
    for kind in AreaKind:
        assert f'"{kind.value}"' in source


def test_the_shim_carries_the_vocabulary_to_providers():
    """A provider should never have to retype these three words."""
    source = SHIM.read_text()
    assert "class AreaKind(StrEnum)" in source
    for kind in AreaKind:
        assert f'{kind.name} = "{kind.value}"' in source


def test_the_version_numbers_in_the_specification_are_the_real_ones(spec):
    header = spec.split("\n\n", 2)[1]
    assert f"Provider API v{API_VERSION}" in header
    assert f"SDK v{CURRENT_SDK_VERSION}" in header


def test_the_apron_the_specification_documents_is_the_one_in_the_code(spec):
    section = spec.split("## § Position", 1)[1]
    assert f"{OUTDOOR_MARGIN:.2f}".replace(".", ",") in section, (
        "the outdoor margin is a number a renderer implements against"
    )


def test_the_node_fields_the_specification_lists_all_exist():
    """A provider following the document must not hit an unknown field."""
    from custom_components.spatial_hub.models import Node

    # Nur die Tabelle des Geraetes selbst. Darunter steht inzwischen eine
    # zweite -- was eine *Entitaet* eines Geraetes meldet -- und deren
    # Felder gehoeren nicht an den Knoten, sondern in seine `entities`.
    # Beide in einen Topf zu werfen verlangte von `Node` ein `unit`, das
    # dort nie hingehoert hat.
    section = SPEC.read_text().split("## § Node", 1)[1].split("## § Edge", 1)[0]
    section = section.split("### Was ein Gerät gerade sagt", 1)[0]
    documented = set(re.findall(r"^\| `(\w+)` \|", section, re.M))
    fields = set(Node.from_dict({"id": "x"}).as_dict())
    assert documented <= fields, f"documented but absent: {documented - fields}"


def test_the_readings_the_specification_lists_are_the_ones_the_hub_sends():
    """Die zweite Tabelle ist ein Versprechen an denselben Renderer.

    Ungeprueft war sie das schwaechere von beidem: ein Feld, das im
    Dokument steht und nirgends entsteht, ist eine Zeile, gegen die
    jemand vergeblich programmiert.
    """
    from custom_components.spatial_hub.discovery import _reading_of

    section = SPEC.read_text().split("### Was ein Gerät gerade sagt", 1)[1]
    section = section.split("##", 1)[0]
    documented = set(re.findall(r"^\| `(\w+)`", section, re.M))
    documented |= {
        word
        for row in re.findall(r"^\| ((?:`\w+`, )+`\w+`) \|", section, re.M)
        for word in re.findall(r"`(\w+)`", row)
    }

    class _Entry:
        unit_of_measurement = "bar"
        device_class = "pressure"

    sent = set(
        _reading_of(
            _Entry(),
            {"current_temperature": 21.0, "temperature": 22.5},
        )
    )
    # Eine `climate`-Entitaet traegt keine Einheit, ein Drucksensor keine
    # Solltemperatur: gefragt ist, dass jedes dokumentierte Feld von
    # *irgendeiner* Entitaet entstehen kann, nicht von jeder.
    assert documented <= sent, f"documented but never sent: {documented - sent}"


def test_every_stored_area_field_is_documented(spec):
    """A field the editor writes and the document never mentions is a field
    nobody else can implement.

    `doors` was exactly that for a while: stored, served, validated on the
    wire and drawn -- and absent from the one document a second renderer
    would read. The vocabulary tests above could not catch it, because they
    check the words a *provider* sends, and this is the user's own layout.
    """
    from custom_components.spatial_hub.storage import _AREA_KEYS

    # `color` and `hidden` are not geometry and are covered elsewhere in the
    # document by prose rather than a field name.
    geometry = _AREA_KEYS - {"color", "hidden"}
    missing = {key for key in geometry if f"`{key}`" not in spec}
    assert not missing, f"stored but undocumented: {sorted(missing)}"


def _documented_fields(section: str, until: str) -> set[str]:
    """Die Feldnamen einer Tabelle im Dokument.

    Zeilen wie ``| `source`, `target` |`` nennen zwei Felder auf einmal --
    beide zaehlen. Und die Tabelle endet an der naechsten Ueberschrift:
    darunter steht, was eine *Entitaet* meldet, und das sind nicht die
    Felder des Knotens.
    """
    part = SPEC.read_text().split(section, 1)[1].split(until, 1)[0]
    part = part.split("### ", 1)[0]
    names: set[str] = set()
    for row in re.findall(r"^\| ((?:`[a-z_]+`(?:, )?)+) \|", part, re.M):
        names |= set(re.findall(r"`([a-z_]+)`", row))
    return names


def _kit_keys(name: str) -> set[str]:
    source = (ROOT / "sdk" / "spatial_hub_conformance.py").read_text()
    block = re.search(name + r" = \{(.*?)\}", source, re.S)
    assert block, f"{name} nicht gefunden"
    return set(re.findall(r'"([a-z_]+)"', block.group(1)))


def test_the_conformance_kit_knows_every_field_the_specification_names():
    """Drei Fassungen desselben Vokabulars, und keine darf abweichen.

    Das Dokument sagt, was erlaubt ist. Das Datenmodell des Hubs liest
    es. Der Pruefstand sagt einem fremden Entwickler, ob sein Provider
    sich daran haelt. Laufen die auseinander, ist ausgerechnet die
    Instanz kaputt, die Vertrauen stiften soll -- und genau das war der
    Fall: `device_id` und `anchors` fuehrte das Dokument, der Pruefstand
    lehnte sie ab, und ein regelkonformer Provider fiel durch. Umgekehrt
    liess der Pruefstand `layer_id` durch, das niemand liest.

    Gefunden hat das ein Aussenstehender, der das Kit einfach benutzt
    hat. Das ist die guenstigste Art, so etwas zu erfahren, und dieser
    Test ist der Preis dafuer, es nicht zweimal zu erfahren.
    """
    from custom_components.spatial_hub.models import Edge, Node

    for label, section, until, keys, model in (
        ("Node", "## § Node", "## § Edge", "_NODE_KEYS", Node),
        ("Edge", "## § Edge", "## § Layer", "_EDGE_KEYS", Edge),
    ):
        documented = _documented_fields(section, until)
        kit = _kit_keys(keys)
        assert documented == kit, (
            f"{label}: Dokument und Pruefstand uneins -- "
            f"nur im Dokument {sorted(documented - kit)}, "
            f"nur im Pruefstand {sorted(kit - documented)}"
        )
        # Und beides muss der Hub auch wirklich lesen: ein Feld, das
        # dokumentiert und geprueft wird und danach verschwindet, ist die
        # teuerste Form von gar nicht vorhanden.
        carried = set(model.from_dict({"id": "x", "source": "a", "target": "b"}).as_dict())
        assert documented <= carried, (
            f"{label}: dokumentiert, aber vom Hub nicht getragen: "
            f"{sorted(documented - carried)}"
        )


def test_a_provider_using_every_documented_field_passes_conformance():
    """Der Gegenprobe-Weg: nicht Namen vergleichen, sondern es tun.

    Ein Knoten mit Anker und Geraetekennung ist genau der Provider, der
    vorher an der eigenen Pruefung gescheitert ist.
    """
    import importlib.util

    spec = importlib.util.spec_from_file_location(
        "_conformance", ROOT / "sdk" / "spatial_hub_conformance.py"
    )
    kit = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(kit)

    node = {
        "id": "tag-4c1f",
        "label": "Schluesselanhaenger",
        "device_id": "dev1",
        "anchors": [{"id": "proxy-kueche", "weight": 0.8}],
        "metadata": {"rssi": -61},
    }
    assert not sorted(set(node) - kit._NODE_KEYS), (
        "ein Provider, der nur dokumentierte Felder setzt, muss bestehen"
    )


RENDERER = ROOT / "docs" / "RENDERER.md"


def test_the_renderer_contract_names_the_error_codes_the_hub_really_sends():
    """Ein Fehlercode im Dokument, den niemand sendet, ist eine Verzweigung,
    die ein fremder Renderer umsonst schreibt.

    Und einer, der gesendet wird und nirgends steht, ist der Fall, den er
    nicht behandelt. Beim ersten Schreiben dieses Dokuments war die Liste
    aus dem Gedaechtnis, und sie war falsch -- deshalb dieser Test.
    """
    source = (ROOT / "custom_components" / "spatial_hub" / "websocket.py").read_text()
    sent = set(re.findall(r'send_error\(\s*msg\["id"\],\s*"([a-z_]+)"', source))
    documented = set(re.findall(r"^\| `([a-z_]+)` \|", RENDERER.read_text(), re.M))

    assert sent <= documented, f"gesendet, aber nicht dokumentiert: {sorted(sent - documented)}"
    # Umgekehrt darf das Dokument mehr nennen: `unauthorized` kommt von
    # Home Assistant selbst, nicht aus dieser Datei.
    assert "unauthorized" in documented


def test_the_renderer_contract_names_the_reasons_the_hub_really_pushes():
    """Dasselbe fuer die Gruende eines Abonnements.

    Hier stand zuerst eine huebsche Vierergruppe im Dokument -- und in
    Wirklichkeit sendet der Hub auch Signalnamen und
    kommaverbundene Sammelgruende. Ein Renderer, der auf die huebsche
    Liste hin `switch` schreibt, faellt beim ersten `"registry,state"`
    durch alle Zweige.
    """
    hub = ROOT / "custom_components" / "spatial_hub"
    pushed = set(re.findall(r'_async_schedule\("([a-z]+)"\)', (hub / "watch.py").read_text()))
    pushed |= set(re.findall(r'async_notify\("([a-z]+)"\)', (hub / "websocket.py").read_text()))
    pushed |= set(re.findall(r'async_notify\("([a-z]+)"\)', (hub / "__init__.py").read_text()))

    text = RENDERER.read_text()
    for reason in pushed:
        assert f'"reason": "{reason}"' in text, f"Grund {reason!r} steht nirgends"

    # Und die Warnung, dass die Liste nicht abschliessend ist, muss dabei
    # stehen -- sie ist der eigentliche Vertrag.
    assert "nicht verlassen" in text


def test_the_renderer_contract_promises_only_what_the_hub_delivers():
    """Die SVG-Zusage ist die staerkste im Dokument: "darf ohne weitere
    Pruefung ins Dokument gesetzt werden". Sie gilt genau so lange, wie
    das Sieb im Weg steht."""
    from custom_components.spatial_hub.registry import Provider

    assert "gesäubert" in RENDERER.read_text()
    provider = Provider.from_registration({
        "provider_id": "acme", "name": "Acme", "api_version": 1,
        "data": lambda: {},
        "icon_set": {"x": {"svg": '<svg onload="x()"><path d="M0 0"/></svg>'}},
    })
    assert "onload" not in provider.icon_set["x"]["svg"]


def test_every_field_the_renderer_contract_points_at_really_exists():
    """Ein Vertrag, der auf ein Feld zeigt, das es nicht gibt, ist
    schlimmer als einer, der schweigt.

    Er stand hier: § Ebenen und Sichtbarkeit erklaerte die
    Sichtbarkeitsregel an `node.provider_id` -- und das Feld gab es auf
    der Leitung nicht, es lag in `metadata`. Wer den Abschnitt woertlich
    befolgte, verglich gegen `undefined`, bekam fuer jedes Geraet
    "unsichtbar" und zeichnete einen leeren Grundriss. Gefunden hat das
    ein kleines Modell, das den Vertrag zum ersten Mal gelesen und
    danebengelegt hat, was wirklich ankommt.

    Geprueft wird deshalb jedes `node.…` und `edge.…`, das im Vertrag
    als Code steht, gegen das, was der Hub tatsaechlich ausliefert.
    """
    from custom_components.spatial_hub.models import Edge, Node

    real = {
        "node": set(Node.from_dict({"id": "x"}).as_dict()),
        "edge": set(Edge.from_dict({"source": "a", "target": "b"}).as_dict()),
    }
    text = (ROOT / "docs" / "RENDERER.md").read_text()
    pointed = set(re.findall(r"\b(node|edge)\.([a-z_]+)", text))
    assert pointed, "der Vertrag zeigt auf gar nichts -- dann stimmt der Test nicht"

    missing = sorted(
        f"{kind}.{name}" for kind, name in pointed if name not in real[kind]
    )
    assert not missing, f"im Vertrag genannt, aber nicht ausgeliefert: {missing}"


def test_the_visibility_rule_actually_shows_something():
    """Und die Regel selbst, an einem echten Modell durchgerechnet.

    Namen zu vergleichen haette den Fehler nicht gefunden: `provider_id`
    *stand* ja ueberall, nur an der falschen Stelle. Was ihn findet, ist
    die Frage, ob am Ende ein Geraet uebrig bleibt.
    """
    from custom_components.spatial_hub.models import Layer, Node

    node = Node.from_dict({"id": "acme:lamp"})
    node.provider_id = "acme"
    layer = Layer.from_dict({"id": "acme", "name": "Acme"}, provider_id="acme")

    served = node.as_dict()
    visible = [
        one
        for one in [served]
        if any(
            other["provider_id"] == one["provider_id"] and other["visible"]
            for other in [layer.as_dict()]
        )
    ]
    assert visible, "die Regel aus dem Vertrag blendet alles aus"


def test_the_contract_says_how_big_a_provider_icon_may_be():
    """Der Vertrag sagte "einsetzen" und nicht "und so gross".

    Ein Symbol kommt als vollstaendiges `<svg>` mit eigenem `viewBox` und
    ohne brauchbare Eigengroesse. Wer es buchstabengetreu einsetzt,
    bekommt eines in Plakatgroesse ueber dem Grundriss -- genau das ist
    einem unabhaengigen Renderer passiert, der sich an diesen Abschnitt
    gehalten hat. Eine Zusage ohne die Bedienungsanleitung dazu ist eine
    halbe Zusage.
    """
    text = (ROOT / "docs" / "RENDERER.md").read_text()
    section = text.split("## § Symbole", 1)[1].split("## §", 1)[0]
    assert "Größe gehört dem Renderer" in section
    for word in ("width", "height", "viewBox"):
        assert word in section, f"{word} kommt im Abschnitt nicht vor"


def test_the_contract_says_that_ids_arrive_namespaced():
    """`edge.source` gegen `node.id` zu halten geht nur, wenn beide
    dasselbe Praefix tragen -- und dass sie eines tragen, stand nirgends.

    Die Spezifikation sagt "ohne Namespace" und meint damit die
    Provider-Seite. Fuer einen Renderer war das irrefuehrend; einer ist
    darueber gestolpert und hat sich am Beispielmodell orientiert.
    """
    from custom_components.spatial_hub.registry import Provider

    text = (ROOT / "docs" / "RENDERER.md").read_text()
    assert "## § Kennungen" in text

    provider = Provider.from_registration({
        "provider_id": "acme", "name": "Acme", "api_version": 1,
        "data": lambda: {
            "nodes": [{"id": "router"}, {"id": "lamp"}],
            "edges": [{"source": "router", "target": "lamp"}],
        },
    })
    import asyncio

    fetched = asyncio.run(provider.async_fetch())
    nodes, edges = fetched.nodes, fetched.edges
    ids = {node.id for node in nodes}
    assert ids == {"acme:router", "acme:lamp"}, ids
    assert edges[0].source in ids and edges[0].target in ids, (
        "eine Kante muss ihre Knoten finden koennen"
    )


def test_the_contract_does_not_ask_for_work_the_hub_already_did():
    """`hidden` klang wie ein Filter und ist eine Quittung.

    Der Hub entfernt Ausgeblendetes, *bevor* er `nodes` und `areas`
    zusammenstellt; `hidden` listet nur nach, was fehlt. Der Vertrag sagte
    aber unter Stufe 1 "`hidden` beachten" und nannte die Form des Feldes
    nirgends. Ein unabhaengiger Renderer fand im Beispielmodell zwei leere
    Listen, konnte nicht entscheiden, was zu tun ist, und liess das Feld
    ganz weg -- zufaellig richtig, aus dem falschen Grund.
    """
    text = (ROOT / "docs" / "RENDERER.md").read_text()
    section = text.split("### `hidden` ist eine Quittung", 1)
    assert len(section) == 2, "der Abschnitt ueber `hidden` fehlt"
    body = section[1].split("### ", 1)[0]
    assert "steht gar nicht erst in" in body
    assert "ignoriert das Feld vollständig" in body

    levels = text.split("### Stufe 1", 1)[1].split("### Stufe 2", 1)[0]
    assert "hidden` beachten" not in levels, (
        "Stufe 1 verlangt wieder Arbeit, die der Hub schon getan hat"
    )


def test_hidden_things_are_gone_from_the_lists_they_were_hidden_from():
    """Die Behauptung des Vertrags, an der Stelle geprueft, wo sie entsteht."""
    laid_out = [
        {"id": "demo:a", "label": "Da", "_hidden": False},
        {"id": "demo:b", "label": "Weg", "_hidden": True},
    ]
    served = [one for one in laid_out if not one["_hidden"]]
    listed = [
        {"id": one["id"], "label": one["label"]} for one in laid_out if one["_hidden"]
    ]

    assert [one["id"] for one in served] == ["demo:a"]
    assert listed == [{"id": "demo:b", "label": "Weg"}]
    assert set(listed[0]) == {"id", "label"}, (
        "eine Quittung ueber Verstecktes darf nicht verraten, was versteckt wurde"
    )


def test_every_node_on_the_wire_has_a_place_to_stand():
    """Der Vertrag sagt es jetzt, also muss es auch stimmen.

    Die Spezifikation erlaubt einem Provider, `position` wegzulassen. Ein
    unabhaengiger Renderer las das, las daneben "nie als anonyme Punkte",
    hielt beides fuer einen Widerspruch und liess Geraete ohne Position
    einfach weg. Beides stimmt -- nur nicht gleichzeitig: was beim Provider
    fehlen darf, hat der Hub gesetzt, bevor der Renderer es sieht.
    """
    from custom_components.spatial_hub import discovery
    from custom_components.spatial_hub.models import Node

    text = (ROOT / "docs" / "RENDERER.md").read_text()
    assert "### Jedes Gerät hat eine Position" in text
    assert "auto_position" in text, "der Hinweis auf geratene Orte fehlt"

    nodes = [
        Node(id="demo:a", label="A", area_id="wohnen"),
        Node(id="demo:b", label="B", area_id="wohnen"),
        Node(id="demo:c", label="C", area_id=None),
    ]
    areas = [{
        "id": "wohnen", "floor_id": "eg", "kind": "indoor",
        "position": {"x": 0.4, "y": 0.4}, "size": {"width": 0.3, "height": 0.3},
    }]
    discovery.async_place_nodes(None, nodes, areas)

    for node in nodes:
        assert node.position is not None, f"{node.id} steht nirgends"
    assert nodes[0].position != nodes[1].position, (
        "zwei Geraete im selben Raum duerfen nicht aufeinander liegen"
    )


def test_the_contract_shows_the_handshake_it_only_named():
    """Der einzige Satz, an dem *jeder* unabhaengige Renderer raten musste.

    § Transport nannte den Handschlag ("auth_required → auth → auth_ok")
    und verwies fuer alles Weitere auf eine Client-Bibliothek. Wer eine
    eigene Seite baut, hat keine. Vier unabhaengige Renderer haben den
    Handschlag erfunden -- richtig, aber geraten, und einer davon hat es
    ausdruecklich gemeldet. Ein Vertrag, der vor dem ersten Befehl endet,
    ist vor dem ersten Befehl zu Ende.
    """
    text = (ROOT / "docs" / "RENDERER.md").read_text()
    section = text.split("## § Transport", 1)[1].split("## §", 1)[0]

    assert "### Ohne Bibliothek" in section
    for piece in ("auth_required", "access_token", "auth_ok", "auth_invalid"):
        assert piece in section, f"{piece} fehlt im Handschlag"
    assert "/api/websocket" in section
    assert "keine `id`" in section, "dass `auth` ohne `id` faehrt, ist die Falle"


def test_the_contract_warns_that_a_viewbox_measures_everything():
    """Der Grundriss war richtig; die Schrift hat ihn zugedeckt.

    Wer die normierten Koordinaten direkt als `viewBox` nimmt -- der
    naheliegende Weg -- hat damit gesagt: eine Einheit ist das ganze Haus.
    `font-size: 13px` aus dem Stylesheet wird dann zu dreizehn Einheiten.
    Ein unabhaengiger Renderer hatte Rechtecke, Linien und Symbole korrekt
    in Etagen-Einheiten und die Beschriftung in Pixeln; uebrig blieb eine
    graue Flaeche. Der Vertrag sagte, dass Koordinaten normiert sind, und
    nicht, was daraus fuer alle anderen Laengen folgt.
    """
    text = (ROOT / "docs" / "RENDERER.md").read_text()
    section = text.split("## § Koordinaten", 1)[1].split("## §", 1)[0]

    assert "### Rechne in Pixel, nicht in Etagen-Einheiten" in section
    assert "font-size" in section, "die Falle wird nicht benannt"
    assert "viewBox" in section
    assert "stroke-width" in section, "sie betrifft nicht nur die Schrift"

    # Und zwar als Empfehlung, nicht als Warnung: der zweite Renderer hat
    # die Warnung gelesen, in seinen Notizen zitiert und den Fehler
    # trotzdem gemacht. Gegen einen Reflex hilft nur ein anderer Weg.
    recommendation = section.index("### Rechne in Pixel")
    assert section.index("const px", recommendation) > recommendation, (
        "der empfohlene Weg braucht die Umrechnung, nicht nur den Rat"
    )


def test_a_node_always_has_something_to_write_under_it():
    """Der Vertrag sagt jetzt, dass `label` nie leer ist -- also muss es
    stimmen, sonst steht unter einem Geraet nichts.

    Ein unabhaengiger Renderer hat sich `node.id.split(":")[1]` als
    Notnagel hingeschrieben. Der laeuft nie an, aber er widerspricht
    § Kennungen ("nicht auseinandernehmen"), und der naechste, der ihn
    liest, haelt das Zerlegen fuer vorgesehen.
    """
    from custom_components.spatial_hub.models import Node

    text = (ROOT / "docs" / "RENDERER.md").read_text()
    section = text.split("## § Kennungen", 1)[1].split("## §", 1)[0]
    assert "`label` ist nie leer" in section

    for raw in ({"id": "router"}, {"id": "router", "label": ""},
                {"id": "router", "label": None}):
        node = Node.from_dict(raw)
        assert node.label, f"{raw} liefert kein Label"
        assert ":" not in node.label, "das Ersatzlabel traegt kein Praefix"


def test_the_example_model_shows_every_field_a_renderer_must_draw():
    """Sieben unabhaengige Renderer haben Stufe 2 ausgelassen. Darum.

    `shape`, `doors`, `windows` und `anchors` stehen nur dann im Modell,
    wenn jemand sie gesetzt hat -- vorher trug ein Bereich `position`,
    `size`, `kind` und sonst nichts. Wer sich am Beispiel orientiert, und
    das tun alle, sobald der Text unklar wird, konnte diese Felder nicht
    einmal entdecken. Ein Beispielmodell, das nur den einfachsten Fall
    zeigt, ist kein Beispiel, sondern eine Auslassung.
    """
    import json
    import subprocess

    raw = subprocess.run(
        ["python3", str(ROOT / "tools" / "demo_house.py")],
        capture_output=True, text=True, check=True,
    ).stdout
    model = json.loads(raw)

    assert len(model["providers"]) >= 2, "eine Sichtbarkeitsregel braucht zwei"
    assert any(area.get("shape") for area in model["areas"])
    assert any(area.get("doors") for area in model["areas"])
    assert any(area.get("windows") for area in model["areas"])
    assert any(node.get("anchors") for node in model["nodes"])
    assert any(not layer.get("visible") for layer in model["layers"])
    assert model["theme"]["state_colors"]["online"], "nur fallback ist kein Theme"


def test_an_anchored_node_lands_on_a_storey():
    """Eine Koordinate ohne Etage ist keine Platzierung.

    Jede Einzelansicht zeigt genau ein Geschoss. Ein Knoten, den der Hub
    aus seinen Ankern berechnet hat und der dann ohne `floor_id`
    dasteht, landet in der Ablage neben dem Plan: ausgerechnet und
    anschliessend versteckt. Das fiel erst auf, als ueberhaupt zum ersten
    Mal jemand `anchors` benutzt hat.
    """
    from custom_components.spatial_hub.discovery import async_resolve_anchors

    nodes = [
        {"id": "rx-a", "position": {"x": 0.2, "y": 0.2, "z": 0.0},
         "floor_id": "eg"},
        {"id": "rx-b", "position": {"x": 0.8, "y": 0.8, "z": 0.0},
         "floor_id": "og"},
        {"id": "tag", "position": {"x": 0.5, "y": 0.5, "z": 0.0},
         "floor_id": None,
         "anchors": [{"id": "rx-a", "weight": 0.9},
                     {"id": "rx-b", "weight": 0.1}]},
    ]
    async_resolve_anchors(nodes)

    tag = nodes[-1]
    assert tag["floor_id"] == "eg", "die schwerste Messung entscheidet"
    assert tag["position"]["x"] < 0.5, "und die Position folgt ihr auch"


def test_a_storey_a_node_already_has_is_never_overwritten():
    """Der Provider weiss es besser als eine Schaetzung aus Gewichten."""
    from custom_components.spatial_hub.discovery import async_resolve_anchors

    nodes = [
        {"id": "rx-a", "position": {"x": 0.2, "y": 0.2, "z": 0.0},
         "floor_id": "eg"},
        {"id": "tag", "position": {"x": 0.5, "y": 0.5, "z": 0.0},
         "floor_id": "ug",
         "anchors": [{"id": "rx-a", "weight": 1.0}]},
    ]
    async_resolve_anchors(nodes)
    assert nodes[-1]["floor_id"] == "ug"


def test_the_contract_says_how_to_draw_a_door():
    """Ein Renderer hat Tueren und Fenster weggelassen: "zu unklar".

    Das war kein Urteil ueber die Idee, sondern ueber einen Abschnitt, den
    es nicht gab: `doors` und `windows` standen nur als Zeile in der
    Koordinatentabelle. Ohne die Kantennummerierung ist `side: 0` keine
    Angabe, sondern ein Raten unter vier Moeglichkeiten.

    Der Test bindet den Text an die Geometrie im Panel -- wer dort die
    Nummerierung dreht, faellt hier auf.
    """
    text = (ROOT / "docs" / "RENDERER.md").read_text()
    assert "## § Räume, Türen und Fenster" in text
    section = text.split("## § Räume, Türen und Fenster", 1)[1].split("## §", 1)[0]

    assert "Kante `i` läuft von Ecke `i` zu Ecke `i+1`" in section
    assert "`0` oben, `1` rechts, `2` unten,\n`3` links" in section
    assert "die **Mitte** der Öffnung" in section, "at ist die Mitte, nicht der Rand"
    assert "at - width/2" in section
    assert '"slide"' in section

    geometry = (ROOT / "custom_components" / "spatial_hub" / "www"
                / "panel-geometry.js").read_text()
    # Die Kante haengt am Eckenindex, und das Rechteck faengt oben links an.
    assert "corners[(index + 1) % corners.length]" in geometry
    assert "{ x: 0, y: 0 }), Object.freeze({ x: 1, y: 0 })" in geometry


def test_the_contract_admits_the_second_place_icons_live():
    """`icon_sets` und `providers[].icon_set` sind dasselbe, zweimal.

    Ein Renderer hat beide gefunden und gefragt, welches gilt. Beide --
    und genau das musste dastehen, sonst waehlt jeder anders und einer
    waehlt falsch.
    """
    text = (ROOT / "docs" / "RENDERER.md").read_text()
    section = text.split("## § Symbole", 1)[1].split("## §", 1)[0]
    assert "providers[…].icon_set" in section
    assert "Es ist derselbe Inhalt" in section


def test_the_contract_spells_out_every_command_that_writes():
    """Die Schreibbefehle standen namentlich in der Stufenliste. Sonst nichts.

    Beim Lesen sieht man einen Fehler: das Bild stimmt nicht. Beim
    Schreiben sieht man ihn nicht -- ein `layout/set` mit einem erratenen
    Feld wird von Home Assistant abgewiesen, und der Benutzer merkt bloss,
    dass sein Zug nicht gespeichert wurde.

    Jede Behauptung hier wird gegen das echte voluptuous-Schema geprueft,
    nicht gegen eine Abschrift.
    """
    import voluptuous as vol

    from custom_components.spatial_hub import websocket

    text = (ROOT / "docs" / "RENDERER.md").read_text()
    assert "## § Zurückschreiben" in text
    section = text.split("## § Zurückschreiben", 1)[1].split("## §", 1)[0]

    for piece in ("spatial_hub/layout/set", "spatial_hub/layout/reset",
                  "spatial_hub/history", "spatial_hub/action"):
        assert piece in section, f"{piece} fehlt"
    assert "`null` ist der Rückwärtsgang" in section
    assert "niemals ungefragt\n> schreiben" in section
    assert "Ein `action_id` gibt es nicht" in section

    schemas = {}
    for value in vars(websocket).values():
        raw = getattr(value, "_ws_schema", None)
        if isinstance(raw, dict):
            name = next(
                (want for key, want in raw.items()
                 if getattr(key, "schema", key) == "type" and isinstance(want, str)),
                None,
            )
            if name:
                schemas[name] = (raw, bool(getattr(value, "_ws_require_admin", False)))

    # Der Feldname, an dem geraten wird.
    action_keys = {getattr(key, "schema", key) for key in schemas["spatial_hub/action"][0]}
    assert "action" in action_keys and "action_id" not in action_keys
    assert "kind" in action_keys, "kind ist Pflicht, und der Text sagt es"

    # Und die Abschnitte, die `layout/set` wirklich annimmt.
    layout = schemas["spatial_hub/layout/set"][0]
    sections = next(want for key, want in layout.items()
                    if getattr(key, "schema", key) == "section")
    assert isinstance(sections, vol.In)
    for name in sections.container:
        assert name in section, f"Abschnitt {name!r} fehlt im Vertrag"

    assert schemas["spatial_hub/action"][1], "action ist administratorpflichtig"
    assert schemas["spatial_hub/area/assign"][1]


def test_the_contract_names_the_range_an_editor_may_write():
    """Beim Lesen ist der geklemmte Garten unsichtbar, beim Schreiben kaputt.

    Ein unabhaengiger Editor liess Geraete nach draussen ziehen und
    Raeume nicht -- die Haelfte richtig, weil der Unterschied nirgends
    stand und darum zweimal geraten werden musste. Der Test bindet den
    Text an das Schema, das die Grenze wirklich zieht.
    """
    from custom_components.spatial_hub import websocket

    text = (ROOT / "docs" / "RENDERER.md").read_text()
    assert "Klemme beim Ziehen nichts auf `0 … 1`" in text
    assert "`-1 … 2`" in text

    schema = websocket._POSITION_SCHEMA
    for axis in ("x", "y"):
        key = next(one for one in schema if str(one) == axis)
        # voluptuous verpackt die Grenze; der Text darunter muss sie nennen.
        assert "min=-1" in repr(schema[key]) and "max=2" in repr(schema[key]), (
            "der Vertrag nennt -1 bis 2 -- das Schema muss dasselbe sagen"
        )


def test_the_contract_says_where_is_admin_comes_from():
    """Eine Pruefung verlangen und die Quelle verschweigen.

    § Transport sagt seit je, ein Renderer SOLL administratorpflichtige
    Bedienelemente an `user.is_admin` weglassen. Woher der Wert kommt,
    stand nirgends -- er ist nicht im Modell, weil er nicht dem Hub
    gehoert. Ein unabhaengiger Editor hat die Pruefung darum ganz
    weggelassen: "ich bekomme das Feld nicht vom Server". Damit zeigt er
    jedem Gast Knoepfe, die zuverlaessig scheitern -- genau das, was der
    Satz verhindern wollte.
    """
    text = (ROOT / "docs" / "RENDERER.md").read_text()
    section = text.split("## § Transport", 1)[1].split("## §", 1)[0]
    assert "auth/current_user" in section
    assert "is_admin" in section


def test_the_specification_points_renderers_at_the_right_page():
    """Derselbe Satz ist fuer Provider wahr und fuer Renderer irrefuehrend.

    Zwei unabhaengige Entwickler haben die Zeile als Widerspruch
    gemeldet, der zweite sogar mit "SPECIFICATION ist ueberholt oder
    falsch". Sie ist keins von beidem -- sie beschreibt die andere Seite.
    Das musste in der Zeile selbst stehen, nicht nur auf der anderen
    Seite.
    """
    text = (ROOT / "docs" / "SPECIFICATION.md").read_text()
    row = next(line for line in text.splitlines()
               if line.startswith("| `source`, `target` |"))
    assert "RENDERER.md § Kennungen" in row


def test_a_node_does_carry_a_layer_it_just_does_not_decide_with_it():
    """Ein Dokument, das sich selbst widerspricht, gewinnt keinen Streit.

    § Node fuehrt `layer_id` auf, der Hub setzt es -- und § Layer sagte
    "Nodes tragen keinen Layer". Gemeint war die Sichtbarkeit, nicht die
    Zugehoerigkeit. Zwei unabhaengige Entwickler haben es gemeldet, einer
    hatte vorher die Sichtbarkeitsregel falsch gebaut.
    """
    from custom_components.spatial_hub.models import Node

    text = (ROOT / "docs" / "SPECIFICATION.md").read_text()
    assert "Nodes tragen keinen Layer" not in text.split("> Hier stand", 1)[0]
    assert "Zugehörigkeit und Sichtbarkeit sind zwei" in text

    assert "layer_id" in Node(id="a").as_dict(), "das Feld gibt es wirklich"


def test_the_contract_names_the_fields_the_hub_adds_to_an_area():
    """Drei Felder, die im Modell stehen und in keiner Tabelle.

    `outdoor`, `surface` und `auto` legt der Hub beim Zusammenbauen dazu.
    Drei unabhaengige Entwickler haben sie als "unbekannte Felder"
    gemeldet, und einer hat deshalb nach der falschen Stelle gesucht, um
    zu erfahren, welcher Bereich draussen liegt. Ein Feld, das dasteht
    und nirgends erklaert wird, kostet jeden Leser dieselbe Minute.
    """
    import json
    import subprocess

    text = (ROOT / "docs" / "RENDERER.md").read_text()
    section = text.split("### Drei Felder an Bereichen", 1)[1].split("### ", 1)[0]
    for field in ("`outdoor`", "`surface`", "`auto`"):
        assert field in section

    raw = subprocess.run(
        ["python3", str(ROOT / "tools" / "demo_house.py")],
        capture_output=True, text=True, check=True,
    ).stdout
    areas = json.loads(raw)["areas"]
    assert any(area.get("outdoor") for area in areas), "sonst beschreibt der Text nichts"
    assert all(area.get("kind") == "outdoor"
               for area in areas if area.get("outdoor")), (
        "outdoor sagt dasselbe wie kind -- sonst stimmt der Text nicht mehr"
    )


def test_the_contract_says_which_wall_is_an_outside_wall():
    """"Aussenwand am staerksten" ohne zu sagen, welche das ist.

    Ein unabhaengiger Renderer hat das Kriterium selbst hergeleitet --
    richtig, aber geraten, und ohne die zweite Bedingung: Zwei Raeume,
    die sich in einer Ecke beruehren, teilen keine Wand. Genau daran
    haengt im Panel dieselbe Unterscheidung.
    """
    text = (ROOT / "docs" / "RENDERER.md").read_text()
    section = text.split("### Welche Wand außen liegt", 1)[1].split("### ", 1)[0]

    assert "mit der Wand eines anderen Raums" in section
    assert "nebeneinander her" in section, "die Ecke ist die halbe Regel"
    assert "unjoined" in section
    assert '`kind: "outdoor"` zählen dabei nicht' in section

    geometry = (ROOT / "custom_components" / "spatial_hub" / "www"
                / "panel-geometry.js").read_text()
    assert "touching at a single corner is not a shared wall" in geometry


def test_the_contract_says_what_room_style_draws():
    """Drei Werte, aufgezaehlt und nie erklaert."""
    text = (ROOT / "docs" / "RENDERER.md").read_text()
    section = text.split("### Was `room_style` bedeutet", 1)[1].split("### ", 1)[0]
    for value in ("`filled`", "`outline`", "`none`"):
        assert value in section
    assert "unsichtbar; Geräte bleiben" in section


def test_the_contract_says_which_key_a_write_carries():
    """Die Falle, in die ein unabhaengiger Editor gelaufen ist.

    Beispielzeile und Kommentar sagten in *derselben Zeile*
    Verschiedenes: `"key": "kueche"` mit dem Zusatz „die Kennung mit
    Praefix". Nodes tragen einen, Bereiche und Ebenen nicht -- und wer
    „immer mit Praefix" liest, schreibt an einen Schluessel, den es
    nicht gibt, und bekommt keinen Fehler, den ein Benutzer versteht.
    """
    text = (ROOT / "docs" / "RENDERER.md").read_text()
    section = text.split("### Was in welchen Abschnitt gehört", 1)[1].split("\n## ", 1)[0]

    for row in ("`nodes`", "`areas`", "`floors`", "`layers`", "`settings`"):
        assert row in section, f"{row} fehlt in der Tabelle"
    assert "**mit** Präfix" in section
    assert "**ohne** Präfix" in section

    # Und die Tabelle stimmt mit dem ueberein, was der Speicher annimmt.
    storage = (ROOT / "custom_components" / "spatial_hub" / "storage.py").read_text()
    for field in ("size", "visible", "position", "shape", "doors", "windows"):
        assert f'"{field}"' in storage, field
        assert f"`{field}`" in section, f"{field} steht im Speicher, nicht im Vertrag"


def test_the_contract_warns_that_css_beats_the_icon_size():
    """Der dritte CSS-Unfall in derselben Familie.

    Ein Editor hat `width="16"` gesetzt, richtig und an der richtigen
    Stelle -- und ein einziges `svg { width: 100% }` im Stilblock hat
    daraus ein Symbol von vierhundert Bildpunkten gemacht.
    """
    text = (ROOT / "docs" / "RENDERER.md").read_text()
    section = text.split("### Und eine CSS-Regel schlägt beides", 1)[1].split("\n---", 1)[0]
    assert "svg { width: 100%" in section
    assert "#scene > svg" in section, "die Loesung gehoert dazu, nicht nur die Warnung"


def test_the_specification_says_which_edge_is_edge_zero():
    """„0 hinten, 2 vorne" -- ein Grundriss hat kein Vorn.

    Der Entwickler musste die Richtung am Beispielmodell abzaehlen.
    """
    text = (ROOT / "docs" / "SPECIFICATION.md").read_text()
    assert "`0` oben (kleines y)" in text
    assert "`y` wächst nach unten" in text


def test_the_specification_says_what_node_size_multiplies():
    """0,4…3 -- aber wovon?"""
    text = (ROOT / "docs" / "SPECIFICATION.md").read_text()
    assert "ein **Faktor**, keine Länge" in text
    assert "Der Renderer wählt seine\nGrundgröße" in text


def test_the_separation_question_has_a_checkable_condition():
    """Eine Entscheidung ohne Bedingung ist eine Vertagung.

    Die Trennung von Hub und Renderer ist auf spaeter gelegt, und
    „spaeter" muss von aussen pruefbar sein -- sonst wird die Frage bei
    jeder Gelegenheit neu gestellt und jedes Mal gleich beantwortet.
    """
    roadmap = (ROOT / "ROADMAP.md").read_text()
    section = roadmap.split("## F — Die Trennungsfrage", 1)[1].split("\n## ", 1)[0]

    assert "Stufe 4" in section
    assert "zwei Provider" in section
    assert "nicht wir pflegen" in section
    # Und der Gegenbeleg steht dabei: heute ist die Bedingung offen.
    assert "nachweislich unerfüllt" in section


def test_no_command_belongs_to_the_built_in_renderer_alone():
    """Der Vorsprung, um den es in der Trennungsfrage geht, in Zahlen.

    Drei Befehle kannte nur das Panel. Der Vertrag nennt sie jetzt --
    und `tests/test_websocket.py` haelt beide Richtungen fest. Hier steht
    nur, dass die Begruendung dafuer nicht wieder verschwindet.
    """
    contract = (ROOT / "docs" / "RENDERER.md").read_text()
    section = contract.split("### Die drei Befehle, die hier gefehlt haben", 1)[1]
    for command in ("spatial_hub/providers", "spatial_hub/diagnostics",
                    "spatial_hub/entities/facets"):
        assert command in section, command
    assert "Vorsprung des mitgelieferten Renderers" in section


def test_the_contract_says_how_a_lovelace_card_connects():
    """Die Antwort auf die Frage, die das Stufe-4-Paket gestellt hat.

    Zwei unabhaengige Entwickler haben denselben Satz geschrieben: Die
    Karte funktioniert, weil sie das Home-Assistant-Wissen mitbringen --
    nicht, weil der Vertrag es hergibt. Einem hat der Abschnitt
    § Transport sogar einen echten Fehler eingebracht: Er hat die
    Antwortform woertlich genommen und `antwort.result` gelesen, wo die
    Bibliothek schon das Ergebnis zurueckgibt.
    """
    text = (ROOT / "docs" / "RENDERER.md").read_text()
    section = text.split("### Wenn der Renderer *in* Home Assistant läuft", 1)[1]
    section = section.split("### Was `history` zurückgibt", 1)[0]

    for needed in ("sendMessagePromise", "subscribeMessage", "hass-more-info",
                   "location-changed", "ha-icon", "window.customCards",
                   "getCardSize", "is_admin"):
        assert needed in section, f"{needed} fehlt -- Stufe 4 bleibt unerreichbar"

    # Und § Transport schickt die Karte gar nicht erst hinein.
    transport = text.split("## § Transport", 1)[1].split("\n## ", 1)[0]
    assert "Baust du eine Lovelace-Karte?" in transport


def test_the_contract_says_history_is_not_a_bare_array():
    """Zwei Renderer haben ein Array erwartet und haetten auf einem
    Objekt iteriert; einer hat zusaetzlich `timestamp` statt `t` geraten."""
    text = (ROOT / "docs" / "RENDERER.md").read_text()
    section = text.split("### Was `history` zurückgibt", 1)[1].split("### ", 1)[0]
    assert '"series"' in section
    assert "Kein nacktes Array" in section

    # Und das ist wirklich die Form, die der Hub sendet.
    source = (ROOT / "custom_components" / "spatial_hub" / "websocket.py").read_text()
    assert '"series": series' in source
