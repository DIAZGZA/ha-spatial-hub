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

    Und er muss auf dem Weg hinterlegt sein, den Home Assistant wirklich
    anbietet -- durch Erben und Ueberschreiben von `_async_migrate_func`.
    Hier stand einmal ein Argument `async_migrate_func=`, das es an
    `Store` nie gegeben hat; der Test sah gruen aus, weil er den Stub
    fragte, und die Integration startete in einer echten Installation
    nicht.
    """
    from custom_components.spatial_hub.const import (
        STORAGE_MINOR_VERSION,
        STORAGE_VERSION,
    )
    from homeassistant.helpers.storage import Store

    store = LayoutStore(hass)
    assert isinstance(store._store, Store), (
        "der Migrationsweg haengt am Erben, nicht an einem Argument"
    )
    assert type(store._store)._async_migrate_func is not Store._async_migrate_func, (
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


def test_the_store_stub_accepts_no_more_than_the_real_class():
    """Ein Stub darf weniger koennen, aber nie mehr annehmen.

    Das ist der Fehler hinter dem Fehler. Der Hub uebergab `Store` ein
    Argument `async_migrate_func=`, das die echte Klasse nicht kennt. Die
    Testsuite blieb gruen -- alle 489 --, weil der Stub es entgegennahm,
    und die Integration startete in einer echten Installation gar nicht
    erst: `TypeError` in der ersten Zeile, die den Store anfasst.

    Was ein Stub zusaetzlich durchgehen laesst, ist genau die Menge der
    Fehler, die er verstecken kann. Hier ist deshalb festgehalten, welche
    Argumente `Store` wirklich hat. Wer dem Stub eines hinzufuegt, muss
    diese Liste anfassen und dabei nachsehen, ob es das Original auch
    gibt.
    """
    import inspect

    from homeassistant.helpers.storage import Store

    accepted = set(inspect.signature(Store.__init__).parameters) - {"self"}
    assert accepted <= {
        "hass", "version", "key", "private", "atomic_writes",
        "encoder", "minor_version", "read_only",
    }, f"unbekannte Store-Argumente: {accepted}"
    assert "async_migrate_func" not in accepted, (
        "dieses Argument gibt es an Store nicht und hat es nie gegeben"
    )
