"""Der erste fremde Editor, unrepariert.

Er wurde nicht angefasst -- auch der Fehler nicht, der auf dem Bild zu
sehen ist. Was hier steht, haelt fest, dass er wirklich zurueckschreibt
und dass seine Befehle gueltig sind: Fuer die Schreibseite gibt es kein
Bild, und ein `layout/set` mit einem erfundenen Feld sieht auf dem
Schirm genauso aus wie ein richtiges.
"""

from __future__ import annotations

import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
EDITOR = ROOT / "examples" / "kimi_editor" / "index.html"
README = ROOT / "examples" / "kimi_editor" / "README.md"


def _source() -> str:
    return EDITOR.read_text()


def test_editor_exists_and_is_standalone():
    source = _source()
    assert "spatial_hub/model" in source
    assert "custom_components" not in source
    assert "<script src=" not in source, "keine fremde Bibliothek"


def test_it_writes_back_and_that_is_the_point():
    """Was ihn von jedem anderen Beispiel hier unterscheidet."""
    source = _source()
    for command in ("spatial_hub/layout/set", "spatial_hub/layout/reset"):
        assert command in source, command
    for section in ("'nodes'", "'areas'", "'layers'"):
        assert section in source, f"schreibt nie in {section}"
    assert "size" in source, "Raumgroesse wird nicht gespeichert"


def test_it_never_writes_unasked():
    """Die Regel, ohne die Bearbeiten schadet.

    Ein Editor, der beim Oeffnen einmal alles speichert, was er gerade
    sieht, friert die automatische Anordnung fuer immer ein -- und
    niemand kann daran ablesen, dass das passiert ist.
    """
    source = _source()
    # Gesendet wird im `mouseup`, und erst nach einer echten Bewegung.
    tail = source.split("addEventListener('mouseup'", 1)[1]
    assert "layout/set" in tail
    assert "Math.abs(dx) > 0.001" in tail, "jede Beruehrung wuerde speichern"


def test_it_asks_home_assistant_who_is_admin():
    """Nicht das Modell -- der Hub weiss es nicht und liefert es nicht."""
    source = _source()
    assert "auth/current_user" in source
    assert "model.user" not in source


def test_the_coordinates_are_not_clamped_to_the_house():
    """Beim Lesen waere der Garten nur unsichtbar, beim Schreiben ist er
    kaputt: der Hub nimmt -1 … 2 entgegen."""
    source = _source()
    assert "Math.max(-1, Math.min(2," in source


@pytest.mark.skipif(shutil.which("node") is None, reason="node fehlt")
def test_what_it_sends_is_valid(tmp_path):
    """Der Lauf, der zaehlt: ziehen, mitschreiben, gegen das echte
    Websocket-Schema halten.

    Nicht gegen eine Abschrift davon -- `check_writes.py` benutzt die
    voluptuous-Schemata aus `websocket.py` selbst.
    """
    model = tmp_path / "haus.json"
    model.write_text(
        subprocess.run(
            [sys.executable, str(ROOT / "tools" / "demo_house.py")],
            capture_output=True, check=True,
        ).stdout.decode()
    )
    log = tmp_path / "befehle.json"
    subprocess.run(
        ["node", str(ROOT / "tools" / "preview_renderer.mjs"), str(EDITOR),
         str(model), str(tmp_path / "bild.png"), "eg", str(log), "--drag"],
        capture_output=True, check=True,
    )
    sent = json.loads(log.read_text())
    assert any(m.get("type") == "spatial_hub/model" for m in sent)

    checked = subprocess.run(
        [sys.executable, str(ROOT / "tools" / "check_writes.py"), str(log)],
        capture_output=True, text=True,
    )
    # `auth/current_user` gehoert Home Assistant, nicht dem Hub -- das
    # Werkzeug kennt nur die Befehle des Hubs und meldet es als fremd.
    offending = [
        line for line in checked.stdout.splitlines()
        if line.startswith("FEHL") and "auth/current_user" not in line
    ]
    assert not offending, checked.stdout


def test_the_example_says_what_it_cannot_do():
    readme = README.read_text()
    assert "Was er nicht tut" in readme
    assert "Plakatgröße" in readme, "der sichtbare Fehler wird verschwiegen"
    assert "nicht repariert" in readme


def test_the_five_holes_he_found_are_closed():
    """Sein Lauf hat mehr gefunden als jeder andere. Wenn eine dieser
    Reparaturen zurueckgedreht wird, faellt es hier auf."""
    contract = (ROOT / "docs" / "RENDERER.md").read_text()
    assert "### Was in welchen Abschnitt gehört" in contract
    assert "### Und eine CSS-Regel schlägt beides" in contract

    schema = json.loads((ROOT / "sdk" / "schema" / "model.schema.json").read_text())
    assert "user" not in schema["properties"]

    spec = (ROOT / "docs" / "SPECIFICATION.md").read_text()
    assert "`0` oben (kleines y)" in spec

    sieve = (ROOT / "custom_components" / "spatial_hub" / "svg.py").read_text()
    assert '"viewbox": "viewBox"' in sieve
    assert re.search(r"_CANONICAL_TAGS\s*=", sieve)
