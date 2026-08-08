"""Contract tests for the independent Spatial Explorer example."""

from __future__ import annotations

import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RENDERER = ROOT / "examples" / "chatgpt_renderer" / "index.html"


def _source() -> str:
    return RENDERER.read_text()


def _script() -> str:
    source = _source()
    match = re.search(r"<script type=\"module\">(.*?)</script>", source, re.S)
    assert match
    return match.group(1)


def test_renderer_exists_and_is_standalone():
    source = _source()
    assert "spatial_hub/model" in source
    assert "custom_components" not in source
    assert "spatial-hub-panel" not in source


def test_read_only_renderer_uses_only_model_and_subscribe():
    commands = set(re.findall(r'spatial_hub/[a-z/]+', _script()))
    assert commands == {"spatial_hub/model", "spatial_hub/subscribe"}


def test_renderer_does_not_persist_access_tokens():
    source = _script().lower()
    assert "localstorage" not in source
    assert "sessionstorage" not in source


def test_renderer_does_not_know_provider_names_or_theme_presets():
    source = _script().lower()
    for forbidden in ("powerline", "unifi", "shelly", "zigbee", "fritz", "blueprint", "classic", "neon", "paper"):
        assert forbidden not in source


def test_renderer_uses_normalized_positions_and_resolved_theme():
    source = _script()
    assert "node.position.x" in source
    assert "node.position.y" in source
    assert "model.theme" in source
    assert "theme.fallback" in source


# ── Was beim Ansehen auffiel, und hier bleiben soll ──────────────────
#
# Die fünf Tests oben stammen vom Autor des Renderers und waren grün,
# während drei sichtbare Fehler im Bild standen. Das ist keine Schwäche
# der Tests -- es ist die Grenze dessen, was eine Textprüfung über eine
# Zeichnung sagen kann. Die drei unten halten die Reparaturen fest.


def test_the_ring_does_not_cover_the_colour():
    """Jedes Geraet war ein weisser Kreis.

    Der helle Ring wurde nach dem farbigen Kern gezeichnet und hat ihn
    zugedeckt: die Legende zeigte fuenf Zustandsfarben, der Plan nicht
    eine einzige.
    """
    script = _script()
    ring = script.index('class="node-ring"')
    body = script.index("${body}")
    assert ring < body, "der Ring gehoert hinter den Kern, nicht darueber"
    assert "fill: none" in _source().split(".node-ring")[1][:80]


def test_the_placeholder_really_disappears():
    """`display:grid` schlaegt `hidden`, also stand "Connect to a Spatial
    Hub to begin" quer ueber dem fertigen Grundriss."""
    assert ".empty[hidden] { display: none; }" in _source()


def test_the_garden_is_not_clipped_away():
    """Der wichtigste der drei.

    Die Koordinaten wurden auf 0…1 begrenzt. Das Haus liegt dort --
    Aussenbereiche liegen absichtlich *ausserhalb*, und die Terrasse
    verschwand oberhalb der Zeichenflaeche, waehrend ihr Licht an die
    Oberkante geklemmt mitten im Esszimmer sass.

    `docs/RENDERER.md` warnt unter § Koordinaten woertlich davor -- und
    wurde geschrieben, nachdem dieser Renderer fertig war. Dass ein
    unabhaengiger Entwickler genau in die Falle lief, ist der Beleg,
    dass der Satz dort gebraucht wird.
    """
    script = _script()
    assert "Math.min(1," not in script, "hier wurde wieder geklemmt"
    assert "frameOf" in script, "der Ausschnitt wird gemessen, nicht geraten"
    # Und der Vertrag sagt es weiterhin.
    contract = (ROOT / "docs" / "RENDERER.md").read_text()
    assert "schneidet den Garten ab" in contract


def test_the_example_says_what_it_cannot_do():
    """Ein Beispiel, das seine Luecken verschweigt, wird als Vorlage
    benutzt und vererbt sie weiter."""
    readme = (ROOT / "examples" / "chatgpt_renderer" / "README.md").read_text()
    assert "Was er nicht tut" in readme
    for gap in ("area.shape", "Ebenen-Sichtbarkeit", "icon_sets"):
        assert gap in readme, f"die Luecke {gap} steht nicht dabei"
