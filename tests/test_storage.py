"""Was der Nutzer selbst gemacht hat, und wie es Fassungen ueberlebt.

Provider besitzen ihre Daten, der Hub besitzt die Anordnung -- und die
Anordnung ist das Einzige in diesem Repository, das niemand
wiederherstellen kann, wenn sie verlorengeht. Ein Geraet meldet sich neu
an, eine Etage kommt aus der Registry zurueck; dass die Kueche links
unten liegt und die Terrasse zwei Meter breit ist, hat ein Mensch
entschieden, einmal, mit der Maus.

Deshalb steht hier nicht nur, dass gespeichert wird, sondern was mit
einer Datei passiert, die aus einer anderen Fassung stammt.
"""

from __future__ import annotations

import pytest

from custom_components.spatial_hub.storage import LayoutStore


@pytest.fixture
def hass():
    from homeassistant.core import HomeAssistant

    return HomeAssistant()


async def test_an_old_layout_is_carried_forward_rather_than_dropped(hass):
    """Der Weg fuer den Tag, an dem eine Fassung wirklich bricht.

    Heute ist er ein Durchreichen: es hat nie eine Version vor dieser
    gegeben, und alles seither war zusaetzlich -- ein alter Eintrag ohne
    `doors` ist ein gueltiger neuer Eintrag ohne Tueren. Geprueft wird
    trotzdem, und zwar nicht die Funktion allein, sondern dass der Store
    sie ueberhaupt kennt: ein Migrationsweg, den niemand aufruft, faellt
    erst an dem Tag auf, an dem er gebraucht wird.
    """
    from custom_components.spatial_hub.const import (
        STORAGE_MINOR_VERSION,
        STORAGE_VERSION,
    )

    store = LayoutStore(hass)
    assert store._store.async_migrate_func is not None, (
        "ohne hinterlegten Weg wird eine alte Datei kommentarlos verworfen"
    )
    assert store._store.version == STORAGE_VERSION
    assert store._store.minor_version == STORAGE_MINOR_VERSION

    # Eine Datei aus der Zeit vor Tueren, Fenstern und Grundstueck.
    store._store.preload = {
        "areas": {"wohnzimmer": {"position": {"x": 0.3, "y": 0.5}}},
    }
    store._store.stored_minor_version = 1
    await store.async_load()

    assert store.get("areas", "wohnzimmer") == {"position": {"x": 0.3, "y": 0.5}}


async def test_a_layout_from_a_newer_version_is_left_alone(hass):
    """Wer zurueckrollt, hat die Datei einer neueren Fassung liegen.

    Sie wegzuwerfen waere das Schlimmste, was hier passieren kann: die
    Anordnung ist das Einzige in diesem Repository, das der Nutzer selbst
    gemacht hat. Also stehenlassen, auch wenn Schluessel darin stehen,
    die diese Fassung nicht kennt.
    """
    store = LayoutStore(hass)
    store._store.preload = {
        "areas": {"kueche": {"position": {"x": 0.1, "y": 0.2}, "aus_der_zukunft": 7}},
    }
    store._store.stored_version = 99
    store._store.stored_minor_version = 99
    await store.async_load()

    assert store.get("areas", "kueche")["position"] == {"x": 0.1, "y": 0.2}
    assert store.get("areas", "kueche")["aus_der_zukunft"] == 7
