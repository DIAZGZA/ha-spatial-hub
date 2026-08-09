"""Contract tests for the independent Stufe-2 renderer.

Der zweite fremde Renderer im Repo, und der erste, der einen Grundriss
zeichnet statt nur Kaesten. Er wurde nicht repariert -- was hier steht,
haelt fest, was er kann, damit es niemand versehentlich wegnimmt, und
was er dem Vertrag beigebracht hat.
"""

from __future__ import annotations

import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RENDERER = ROOT / "examples" / "kimi_renderer" / "index.html"
README = ROOT / "examples" / "kimi_renderer" / "README.md"


def _source() -> str:
    return RENDERER.read_text()


def test_renderer_exists_and_is_standalone():
    source = _source()
    assert "spatial_hub/model" in source
    assert "custom_components" not in source
    assert "spatial-hub-panel" not in source
    assert "<script src=" not in source, "keine fremde Bibliothek"


def test_a_display_only_renderer_uses_only_model_and_subscribe():
    commands = set(re.findall(r"spatial_hub/[a-z/]+", _source()))
    assert commands == {"spatial_hub/model", "spatial_hub/subscribe"}


def test_renderer_does_not_persist_access_tokens():
    source = _source().lower()
    assert "localstorage" not in source
    assert "sessionstorage" not in source


def test_renderer_does_not_know_any_integration_by_name():
    source = _source().lower()
    for forbidden in ("powerline", "unifi", "shelly", "zigbee", "fritz",
                      "blueprint", "classic", "neon", "paper"):
        assert forbidden not in source


def test_visibility_hangs_on_the_provider_not_on_the_layer():
    """Die Regel aus § Ebenen, die einen frueheren Entwickler gekostet hat.

    Er befolgt sie: die Ebenen werden auf eine Sichtbarkeit *pro Provider*
    eingedampft, und ein Node fragt danach -- nicht nach seinem `layer_id`.
    """
    source = _source()
    assert "providerVis" in source
    assert "layer.provider_id" in source
    assert "node.layer_id" not in source, "layer_id blendet nicht aus"


def test_the_garden_is_not_clipped_away():
    """Der Fehler des ersten fremden Renderers, hier nicht wiederholt."""
    source = _source()
    assert "outdoor_margin" in source, "der Rand wird gemessen, nicht geraten"
    assert "Math.min(1, node.position" not in source


def test_the_floor_plan_is_a_floor_plan():
    """Das, was ihn vom ersten fremden Renderer unterscheidet.

    Raumkonturen, Tueren mit Schwenkbogen, Fenster als echte Oeffnung,
    und Waende, die aussen staerker sind als innen.
    """
    source = _source()
    for feature in ("area.shape", "doors", "windows", "floor.plot"):
        assert feature in source, f"{feature} wird nicht gezeichnet"


def test_the_example_says_what_it_cannot_do():
    """Ein Beispiel, das seine Luecken verschweigt, wird als Vorlage
    benutzt und vererbt sie weiter."""
    readme = README.read_text()
    assert "Was er nicht tut" in readme
    for gap in ("Keine Kamera", "Keine Animation", "Virtuelle Bereiche"):
        assert gap in readme, f"die Luecke {gap} steht nicht dabei"


def test_what_he_had_to_guess_is_written_down():
    """Seine Notizen liegen daneben, unveraendert.

    Der Wert dieses Ausstellungsstuecks liegt nicht im Renderer, sondern
    in der Liste dessen, was er raten musste -- zwei Punkte daraus sind
    jetzt Vertrag.
    """
    notes = (ROOT / "examples" / "kimi_renderer" / "NOTIZEN.md").read_text()
    assert "Was ich raten musste" in notes
    contract = (ROOT / "docs" / "RENDERER.md").read_text()
    assert "Welche Wand außen liegt" in contract
    assert "Was `room_style` bedeutet" in contract
