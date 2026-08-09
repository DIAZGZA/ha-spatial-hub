"""Die Schemata sind eine Abschrift, und Abschriften verrotten.

Vier unabhaengige fremde Entwickler haben nach maschinenlesbaren Typen
gefragt -- das ist die Schwelle, ab der ein Wunsch ein Mangel ist. Was
sie bekommen, ist eine Abschrift von `docs/SPECIFICATION.md`, und eine
Abschrift ist genau so lange etwas wert, wie jemand nachhaelt, dass sie
noch stimmt.

Diese Datei ist dieses Jemand. Sie prueft drei Richtungen:

* das Schema gegen das echte Modell, das der Hub liefert
* das Schema gegen die Feldnamen, die in der Spezifikation stehen
* die TypeScript-Typen gegen das Schema

Was nur in einer der drei Quellen steht, faellt hier auf.
"""

from __future__ import annotations

import json
import re
import subprocess
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
SCHEMA_DIR = ROOT / "sdk" / "schema"
MODEL_SCHEMA = SCHEMA_DIR / "model.schema.json"
PROVIDER_SCHEMA = SCHEMA_DIR / "provider.schema.json"
TYPES = SCHEMA_DIR / "spatial-hub.d.ts"

jsonschema = pytest.importorskip(
    "jsonschema", reason="pip install -r requirements_test.txt"
)


def _schema(path: Path) -> dict:
    return json.loads(path.read_text())


def _demo_model() -> dict:
    """Das Demo-Haus, durch den echten Hub gebaut.

    Kein Fixture von Hand: Was hier geprueft wird, soll dasselbe sein,
    das ein Renderer auf der Leitung sieht.
    """
    out = subprocess.run(
        [sys.executable, str(ROOT / "tools" / "demo_house.py")],
        capture_output=True,
        check=True,
    )
    return json.loads(out.stdout)


def _validator(path: Path):
    schema = _schema(path)
    jsonschema.Draft202012Validator.check_schema(schema)
    return jsonschema.Draft202012Validator(schema)


# ── Die Schemata sind ueberhaupt Schemata ────────────────────────────


def test_both_schemas_are_valid_json_schema():
    for path in (MODEL_SCHEMA, PROVIDER_SCHEMA):
        _validator(path)


# ── Richtung 1: gegen das echte Modell ───────────────────────────────


def test_the_demo_house_validates_against_the_model_schema():
    """Der Lauf, der zaehlt.

    Das Demo-Haus enthaelt beide Provider, drei Etagen, Aussenbereiche,
    ein L-foermiges Zimmer, Tueren, Fenster, geankerte Knoten und zwei
    Symbolsaetze -- wenn das Schema hier haelt, haelt es.
    """
    errors = sorted(_validator(MODEL_SCHEMA).iter_errors(_demo_model()),
                    key=lambda err: list(err.path))
    assert not errors, "\n".join(
        f"{list(err.path)}: {err.message}" for err in errors[:10]
    )


def test_a_bare_list_of_entity_ids_is_valid_provider_data():
    """Der einfachste Provider, den es gibt: fuenf Zeilen, eine Liste."""
    validator = _validator(PROVIDER_SCHEMA)
    validator.validate(["light.kitchen", "switch.coffee_machine"])


def test_edges_in_a_bare_list_are_rejected():
    """`return nodes + edges` -- der Fehler, den ein fremder Provider
    stillschweigend gemacht hat und der sieben Phantomgeraete erzeugte.

    Der Hub warnt inzwischen darueber. Das Schema sagt es vorher.
    """
    validator = _validator(PROVIDER_SCHEMA)
    with pytest.raises(jsonschema.ValidationError):
        validator.validate([{"id": "a"}, {"source": "a", "target": "b"}])


def test_a_provider_cannot_claim_a_provider_id():
    """Ein Provider kann seinen eigenen Namen nicht faelschen -- das ist
    eine Regel des Hubs, und das Schema sagt sie mit."""
    validator = _validator(PROVIDER_SCHEMA)
    with pytest.raises(jsonschema.ValidationError):
        validator.validate({"nodes": [{"id": "a", "provider_id": "acme"}]})


def test_the_example_providers_produce_valid_data():
    """Die beiden Beispiele im Repo sind auch Belege, wenn sie schweigen."""
    sys.path.insert(0, str(ROOT / "sdk"))
    from spatial_hub_provider import action, edge, node  # noqa: PLC0415

    payload = {
        "nodes": [
            node("cco", label="Adapter", area_id="kueche", state="online",
                 icon="mdi:lan-connect",
                 actions=[action("led_off", label="LED aus", confirm=True)]),
            node("tag", label="Tag", anchors=[{"id": "cco", "weight": 0.8}]),
        ],
        "edges": [edge(source="cco", target="tag", quality="good", value=0.0)],
    }
    _validator(PROVIDER_SCHEMA).validate(payload)


def test_zero_survives_into_the_schema():
    """`value=0.0` ist eine Messung und kein fehlendes Feld.

    Der Shim hat es einmal weggefiltert. Wenn er rueckfaellt, steht hier
    ein Node ohne `value` und der Test merkt es nicht -- deshalb wird
    hier auf die Anwesenheit geprueft, nicht nur auf Gueltigkeit.
    """
    sys.path.insert(0, str(ROOT / "sdk"))
    from spatial_hub_provider import edge  # noqa: PLC0415

    built = edge(source="a", target="b", value=0.0, width=0.0)
    assert built["value"] == 0.0
    assert built["width"] == 0.0
    _validator(PROVIDER_SCHEMA).validate({"edges": [built]})


# ── Richtung 2: gegen die Spezifikation ──────────────────────────────


def _fields_of_section(heading: str) -> set[str]:
    """Die Feldnamen aus der Tabelle unter einer Ueberschrift.

    Die Spezifikation fuehrt jedes Feld in einer Markdown-Tabelle, deren
    erste Spalte der Name in Backticks ist. Mehr Struktur braucht es
    nicht -- und mehr Struktur haette den Nebeneffekt, dass jemand die
    Prosa nach dem Parser richtet statt nach dem Leser.
    """
    text = (ROOT / "docs" / "SPECIFICATION.md").read_text()
    start = text.index(heading) + len(heading)
    rest = text[start:]
    # Bis zur naechsten Ueberschrift jeden Ranges: die Unterabschnitte
    # gehoeren anderen Dingen. Unter `## § Anchor` steht ab
    # `### Wie gross ein Bereich ist` der Bereich, nicht mehr der Anker.
    ends = [pos for pos in (rest.find("\n## "), rest.find("\n### ")) if pos > 0]
    table = rest[: min(ends)] if ends else rest
    names: set[str] = set()
    for row in re.findall(r"^\|\s*`([^`]+)`", table, re.M):
        names.update(part.strip() for part in row.split(","))
    return names


def _properties(schema: dict, name: str) -> set[str]:
    return set(schema["$defs"][name]["properties"])


@pytest.mark.parametrize(
    ("heading", "definition"),
    [
        ("## § Node", "Node"),
        ("## § Edge", "Edge"),
        ("## § Layer", "Layer"),
        ("## § Anchor", "Anchor"),
    ],
)
def test_every_field_the_specification_names_exists_in_the_schema(heading, definition):
    """Der Test, der die Abschrift ehrlich haelt.

    Wer ein Feld in die Spezifikation schreibt und das Schema vergisst,
    faellt hier auf -- und das ist der wahrscheinlichste Weg, auf dem
    die beiden auseinanderlaufen.
    """
    schema = _schema(MODEL_SCHEMA)
    missing = _fields_of_section(heading) - _properties(schema, definition)
    assert not missing, f"{definition} kennt {sorted(missing)} nicht"


def test_the_hub_added_fields_are_in_the_schema_too():
    """Was der Hub ergaenzt, steht nicht in der Feldtabelle des Providers,
    sondern im Absatz darunter -- und ein Renderer liest genau das."""
    node = _properties(_schema(MODEL_SCHEMA), "Node")
    for field in ("provider_id", "entities", "scale", "rotation", "label_offset"):
        assert field in node, field


def test_the_four_area_kinds_are_an_enumeration():
    """Genau vier, und kein freier String."""
    kinds = _schema(MODEL_SCHEMA)["$defs"]["AreaKind"]["enum"]
    assert kinds == ["indoor", "outdoor", "service", "virtual"]
    spec = (ROOT / "docs" / "SPECIFICATION.md").read_text()
    for kind in kinds:
        assert f"`{kind}`" in spec


def test_an_opening_cannot_be_a_whole_wall():
    """`width` erreicht nie 1 -- eine Wand, die vollstaendig Oeffnung ist,
    ist keine Wand mit einer Tuer darin, sondern eine fehlende Wand."""
    opening = _schema(MODEL_SCHEMA)["$defs"]["Opening"]["properties"]["width"]
    assert opening["exclusiveMaximum"] == 1
    assert opening["exclusiveMinimum"] == 0


def test_positions_are_not_clamped_to_the_house():
    """Der Fehler, in den ein fremder Renderer gelaufen ist, darf nicht
    aus Versehen ins Schema wandern: Aussenbereiche liegen absichtlich
    ausserhalb von 0…1."""
    position = _schema(MODEL_SCHEMA)["$defs"]["Position"]["properties"]
    for axis in ("x", "y"):
        assert "minimum" not in position[axis]
        assert "maximum" not in position[axis]


# ── Richtung 3: die TypeScript-Typen gegen das Schema ────────────────


def _interface_fields(name: str) -> set[str]:
    text = TYPES.read_text()
    match = re.search(r"export interface " + name + r"\s*\{(.*?)\n\}", text, re.S)
    assert match, f"interface {name} fehlt"
    body = re.sub(r"/\*.*?\*/", "", match.group(1), flags=re.S)
    return set(re.findall(r"^\s*([A-Za-z_][A-Za-z0-9_]*)\??:", body, re.M))


@pytest.mark.parametrize(
    ("interface", "definition"),
    [
        ("SpatialNode", "Node"),
        ("SpatialEdge", "Edge"),
        ("Area", "Area"),
        ("Floor", "Floor"),
        ("Layer", "Layer"),
        ("Provider", "Provider"),
        ("Theme", "Theme"),
        ("Opening", "Opening"),
        ("Anchor", "Anchor"),
        ("Action", "Action"),
    ],
)
def test_the_typescript_types_carry_the_same_fields(interface, definition):
    """Zwei Abschriften derselben Sache laufen auseinander, sobald
    niemand hinsieht. Hier sieht jemand hin."""
    schema = _properties(_schema(MODEL_SCHEMA), definition)
    types = _interface_fields(interface)
    assert schema == types, (
        f"nur im Schema: {sorted(schema - types)} · "
        f"nur in den Typen: {sorted(types - schema)}"
    )


def test_the_model_interface_is_complete():
    schema = set(_schema(MODEL_SCHEMA)["properties"])
    assert _interface_fields("SpatialModel") == schema


def test_the_types_repeat_the_visibility_rule():
    """Die eine Regel, an der ein unabhaengiger Renderer gescheitert ist.

    Sie steht in RENDERER.md, und sie steht hier nochmal -- weil ein
    Entwickler, der Typen einbindet, oft genau dann nicht mehr liest.
    """
    text = TYPES.read_text()
    assert "l.provider_id === node.provider_id" in text
    assert not re.search(r"^export declare", text, re.M), "Typen liefern keinen Code"


def test_the_schema_does_not_promise_a_user():
    """Das Loch, das ein unabhaengiger Editor im Schema gefunden hat.

    Das Modell trug ein `user.is_admin`, das der Hub nie liefert -- die
    Prosa sagt ausdruecklich, dass es nicht im Modell steht und mit
    `auth/current_user` von Home Assistant selbst kommt. Ein Entwickler
    hat daraufhin beide Wege gebaut, um sicherzugehen.

    Ein Schema, das ein Feld verspricht, das es nicht gibt, ist
    schlimmer als keins: Es liest sich wie die genauere Quelle.
    """
    assert "user" not in _schema(MODEL_SCHEMA)["properties"]
    assert "user" not in _interface_fields("SpatialModel")
    contract = (ROOT / "docs" / "RENDERER.md").read_text()
    assert "auth/current_user" in contract
