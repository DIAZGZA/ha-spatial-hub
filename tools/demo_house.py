"""Ein Demohaus, durch den echten Hub gedreht, als Modell auf stdout.

Für die Bilder in der README. Kein von Hand geschriebenes JSON: Dieses
Skript startet den wirklichen :class:`SpatialHub` mit den wirklichen
Registry-Stubs aus ``tests/``, sodass das Auflösen der Etagen, das Raten
der Bereichsart, die automatische Anordnung und das Setzen der Nodes
dieselben sind, die auch im Haus laufen. Ein Bild, das aus einem
handgeschriebenen Modell entsteht, zeigt, was jemand malen wollte; dieses
zeigt, was der Hub tut.

    python3 tools/demo_house.py > /tmp/demo.json
    node tools/shots.mjs /tmp/demo.json docs/images

Das Haus ist bewusst klein und aufgeräumt: fünf bis sechs Bereiche je
Etage, ein gutes Dutzend Geräte. Ein echtes Haus mit dreißig Bereichen
belastet den Renderer mehr, aber ein Bild, auf dem sich die Beschriftungen
überlagern, wirbt für nichts.

Die Icons kommen als eigener Zeichensatz des Providers mit, nicht als
``mdi:``-Name. Auf dem Bild steht dann wirklich, was der Renderer zeichnet,
und nicht das, was das Icon-Element von Home Assistant daraus gemacht
hätte -- das gibt es hier nämlich nicht.
"""

from __future__ import annotations

import asyncio
import json
import sys
from pathlib import Path

HUB = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(HUB), str(HUB / "tests")]

import conftest  # noqa: F401,E402  - installs the Home Assistant stubs
from conftest import FakeArea, FakeFloor  # noqa: E402
from homeassistant.core import HomeAssistant  # noqa: E402
from homeassistant.helpers import area_registry as ar  # noqa: E402
from homeassistant.helpers import floor_registry as fr  # noqa: E402

from custom_components.spatial_hub.const import (  # noqa: E402
    API_VERSION,
    CURRENT_SDK_VERSION,
    DATA_PROVIDERS,
)
from custom_components.spatial_hub.hub import SpatialHub  # noqa: E402
from custom_components.spatial_hub.storage import LayoutStore  # noqa: E402

FLOORS = [
    FakeFloor("ug", "Untergeschoss", level=-1),
    FakeFloor("eg", "Erdgeschoss", level=0),
    FakeFloor("og", "Obergeschoss", level=1),
]

AREAS = [
    FakeArea("wohnzimmer", "Wohnzimmer", "eg"),
    FakeArea("kueche", "Küche", "eg"),
    FakeArea("esszimmer", "Esszimmer", "eg"),
    FakeArea("diele", "Diele", "eg"),
    FakeArea("wc", "Gäste-WC", "eg"),
    FakeArea("terrasse", "Terrasse", "eg"),
    FakeArea("schlafzimmer", "Schlafzimmer", "og"),
    FakeArea("kinderzimmer", "Kinderzimmer", "og"),
    FakeArea("bad", "Bad", "og"),
    FakeArea("arbeitszimmer", "Arbeitszimmer", "og"),
    FakeArea("balkon", "Balkon", "og"),
    FakeArea("keller", "Keller", "ug"),
    FakeArea("heizraum", "Heizraum", "ug"),
    FakeArea("waschkueche", "Waschküche", "ug"),
]

# Ein Zeichensatz, wie ihn ein Provider mitliefert: fertiges SVG, das der
# Renderer unveraendert einsetzt. Absichtlich schlicht -- es geht um das
# Haus, nicht um die Symbole.
ICONS = {
    "demo:adapter": {
        "svg": (
            '<svg viewBox="0 0 24 24">'
            '<rect x="5" y="4" width="14" height="16" rx="3" fill="none"'
            ' stroke="currentColor" stroke-width="1.8"/>'
            '<circle cx="9" cy="8.5" r="1.1" fill="currentColor"/>'
            '<circle cx="15" cy="8.5" r="1.1" fill="currentColor"/>'
            '<rect x="8" y="12" width="8" height="5" rx="1.4"'
            ' fill="currentColor" opacity="0.25"/></svg>'
        )
    },
    "demo:sensor": {
        "svg": (
            '<svg viewBox="0 0 24 24">'
            '<circle cx="12" cy="12" r="7.4" fill="none"'
            ' stroke="currentColor" stroke-width="1.8"/>'
            '<path d="M12 7.6V12l3 2.2" fill="none" stroke="currentColor"'
            ' stroke-width="1.8" stroke-linecap="round"/></svg>'
        )
    },
    "demo:light": {
        "svg": (
            '<svg viewBox="0 0 24 24">'
            '<path d="M12 3.4a5.6 5.6 0 0 0-3.2 10.2v2.2h6.4v-2.2A5.6 5.6 0'
            ' 0 0 12 3.4z" fill="none" stroke="currentColor"'
            ' stroke-width="1.8" stroke-linejoin="round"/>'
            '<path d="M10 18.6h4" stroke="currentColor" stroke-width="1.8"'
            ' stroke-linecap="round"/></svg>'
        )
    },
}

# (id, Beschriftung, Bereich, Icon, Zustand)
NODES = [
    ("cco", "Adapter Keller", "keller", "demo:adapter", "online"),
    ("pl-wohn", "Adapter Wohnzimmer", "wohnzimmer", "demo:adapter", "online"),
    ("pl-buero", "Adapter Arbeitszimmer", "arbeitszimmer", "demo:adapter", "online"),
    ("pl-kind", "Adapter Kinderzimmer", "kinderzimmer", "demo:adapter", "offline"),
    ("t-wohn", "Thermostat", "wohnzimmer", "demo:sensor", "online"),
    ("t-bad", "Thermostat", "bad", "demo:sensor", "online"),
    ("t-schlaf", "Thermostat", "schlafzimmer", "demo:sensor", "online"),
    ("t-heiz", "Heizung", "heizraum", "demo:sensor", "online"),
    ("l-esszimmer", "Esstischlampe", "esszimmer", "demo:light", "online"),
    ("l-kueche", "Küchenlicht", "kueche", "demo:light", "online"),
    ("l-terrasse", "Terrassenlicht", "terrasse", "demo:light", "offline"),
    ("l-diele", "Dielenlicht", "diele", "demo:light", "online"),
    ("w-wasch", "Waschmaschine", "waschkueche", "demo:sensor", "online"),
]

# Die Kanten gehen sternfoermig vom Adapter im Keller aus -- der Fall, fuer
# den die Hausansicht ueberhaupt da ist: eine Verbindung, die zwei
# Stockwerke verbindet, ist in keiner Einzelansicht zu sehen.
EDGES = [
    ("cco", "pl-wohn", "good"),
    ("cco", "pl-buero", "fair"),
    ("cco", "pl-kind", "poor"),
]


# Ein zweiter Provider, und zwar nicht der Vollstaendigkeit halber.
#
# Solange nur einer da war, konnte ein Renderer die Sichtbarkeitsregel
# ("ein Node ist sichtbar, wenn *irgendeine* Ebene seines Providers
# sichtbar ist") gar nicht falsch verstehen -- es gab nichts, wogegen sie
# sich haette entscheiden koennen. Sieben unabhaengige Renderer haben sie
# darum auch nie gepruegt. Mit zweien wird sie zum ersten Mal sichtbar,
# und dasselbe gilt fuer das Praefix: `mesh:tag-1` und `demo:cco` stehen
# jetzt nebeneinander im selben Modell.
MESH_ICONS = {
    "mesh:tag": {
        "svg": (
            '<svg viewBox="0 0 24 24">'
            '<path d="M12 21.2 4.6 9.8a8.6 8.6 0 1 1 14.8 0z" fill="none"'
            ' stroke="currentColor" stroke-width="1.7"'
            ' stroke-linejoin="round"/>'
            '<circle cx="12" cy="9.4" r="2.6" fill="currentColor"/></svg>'
        )
    },
}

# Drei feste Empfaenger und vier Anhaenger ohne eigene Position.
#
# Die Anhaenger messen nur, welchen Empfaengern sie wie nah sind, und der
# Hub rechnet daraus einen Ort. Das ist der Teil der Spezifikation, den
# bisher kein Beispielmodell gezeigt hat -- ein Renderer-Entwickler
# konnte `anchors` nicht einmal entdecken, weil das Feld im Modell fehlt,
# solange niemand es benutzt.
#
# Die Anker nennen *eigene* Knoten, unpraefigiert, so wie der Provider
# sie vergeben hat. Auf einen fremden zu zeigen ist nicht erlaubt: man
# weiss nicht, ob es ihn beim naechsten Abruf noch gibt.
MESH_RECEIVERS = [
    ("rx-diele", "Empfänger Diele", "diele"),
    ("rx-buero", "Empfänger Arbeitszimmer", "arbeitszimmer"),
    ("rx-keller", "Empfänger Keller", "keller"),
]

MESH_TAGS = [
    ("tag-schluessel", "Schlüsselbund", [("rx-diele", 0.9), ("rx-buero", 0.1)]),
    ("tag-rad", "Fahrrad", [("rx-keller", 0.8), ("rx-diele", 0.2)]),
    ("tag-koffer", "Koffer", [("rx-buero", 0.6), ("rx-keller", 0.4)]),
    ("tag-katze", "Katze", [("rx-diele", 0.5), ("rx-buero", 0.5)]),
]


def register(hass) -> None:
    hass.data.setdefault(DATA_PROVIDERS, {})["demo"] = {
        "provider_id": "demo",
        "name": "Demo",
        "icon": "mdi:home-lightning-bolt-outline",
        "api_version": API_VERSION,
        "sdk_version": CURRENT_SDK_VERSION,
        "capabilities": {"nodes": True, "edges": True},
        "layers": [{"id": "demo_layer", "name": "Demo", "z_index": 10}],
        "icon_set": ICONS,
        "data": lambda: {
            "nodes": [
                {
                    "id": node_id,
                    "label": label,
                    "area_id": area,
                    "icon": icon,
                    "state": state,
                }
                for node_id, label, area, icon, state in NODES
            ],
            "edges": [
                {
                    "id": f"{source}__{target}",
                    "source": source,
                    "target": target,
                    "quality": quality,
                    "dashed": True,
                }
                for source, target, quality in EDGES
            ],
        },
    }


def register_mesh(hass) -> None:
    """Der zweite Provider. Zwei Ebenen, damit "irgendeine" etwas heisst."""
    hass.data.setdefault(DATA_PROVIDERS, {})["mesh"] = {
        "provider_id": "mesh",
        "name": "MeshTags",
        "icon": "mdi:tag-multiple-outline",
        "api_version": API_VERSION,
        "sdk_version": CURRENT_SDK_VERSION,
        "capabilities": {"nodes": True, "edges": False},
        "layers": [
            {"id": "mesh_tags", "name": "Anhänger", "z_index": 20},
            {"id": "mesh_spuren", "name": "Spuren", "z_index": 21,
             "visible": False},
        ],
        "icon_set": MESH_ICONS,
        "data": lambda: {
            "nodes": [
                {
                    "id": node_id,
                    "label": label,
                    "area_id": area,
                    "icon": "mesh:tag",
                    "state": "online",
                }
                for node_id, label, area in MESH_RECEIVERS
            ] + [
                {
                    "id": node_id,
                    "label": label,
                    "icon": "mesh:tag",
                    "state": "online",
                    "anchors": [{"id": target, "weight": weight}
                                for target, weight in anchors],
                }
                for node_id, label, anchors in MESH_TAGS
            ],
        },
    }


# Was der Nutzer gezeichnet hat -- und was im Modell fehlte, solange es
# niemand gezeichnet hatte.
#
# `shape`, `doors` und `windows` stehen nur dann im Modell, wenn jemand
# sie gesetzt hat. Vorher trug ein Bereich die Schluessel `position`,
# `size`, `kind` und sonst nichts, und ein Renderer-Entwickler, der sich
# am Beispiel orientiert (und das tun alle, sobald der Text unklar wird),
# konnte diese Felder nicht einmal *entdecken*. Sieben unabhaengige
# Renderer haben Stufe 2 ausgelassen; das hier ist der Grund.
#
# Koordinaten sind box-lokal: 0..1 innerhalb des eigenen Kastens, damit
# eine Nische das Verschieben und Vergroessern des Raumes uebersteht.
LAYOUT = {
    # Ein L: die rechte untere Ecke ist ausgespart.
    "wohnzimmer": {
        "shape": [
            {"x": 0.0, "y": 0.0}, {"x": 1.0, "y": 0.0},
            {"x": 1.0, "y": 0.55}, {"x": 0.45, "y": 0.55},
            {"x": 0.45, "y": 1.0}, {"x": 0.0, "y": 1.0},
        ],
        # side: welche Kante, at: wo darauf, width: wie breit -- beides
        # als Bruchteil dieser Kante, damit nichts in Metern steht.
        "doors": [{"side": 3, "at": 0.35, "width": 0.22}],
        "windows": [{"side": 0, "at": 0.3, "width": 0.3},
                    {"side": 0, "at": 0.72, "width": 0.18}],
    },
    "kueche": {
        "doors": [{"side": 1, "at": 0.5, "width": 0.2}],
        "windows": [{"side": 2, "at": 0.5, "width": 0.34}],
    },
    "diele": {
        "doors": [{"side": 0, "at": 0.5, "width": 0.24},
                  {"side": 2, "at": 0.5, "width": 0.24}],
    },
    "esszimmer": {
        "windows": [{"side": 0, "at": 0.5, "width": 0.4}],
        "doors": [{"side": 3, "at": 0.6, "width": 0.2}],
    },
    "schlafzimmer": {
        "windows": [{"side": 0, "at": 0.45, "width": 0.36}],
        "doors": [{"side": 2, "at": 0.4, "width": 0.22}],
    },
    "bad": {
        "windows": [{"side": 1, "at": 0.4, "width": 0.16}],
        "doors": [{"side": 3, "at": 0.5, "width": 0.2}],
    },
}

# Ein Theme, das etwas sagt.
#
# Bisher waren alle Felder leer und nur `fallback` gefuellt -- was richtig
# ist, aber einem Renderer nie zeigt, dass die oberen Felder ueberhaupt
# gesetzt sein *koennen*. Wer nur das Beispiel kennt, liest die
# Fallback-Ebene und haelt sie fuer die Farben.
THEME = {
    "state_colors": {"online": "#2e7d32", "offline": "#c62828",
                     "on": "#f9a825", "off": "#607d8b"},
    "quality_colors": {"good": "#2e7d32", "fair": "#ef6c00"},
    "room_style": "filled",
    "labels": "hover",
}


async def main() -> None:
    hass = HomeAssistant()
    fr.async_get(hass).floors = FLOORS
    ar.async_get(hass).areas = AREAS
    register(hass)
    register_mesh(hass)

    store = LayoutStore(hass)
    for area_id, values in LAYOUT.items():
        store.update("areas", area_id, values)
    store.update("settings", "view", {"theme": THEME})

    hub = SpatialHub(hass, store)
    model = await hub.async_model()
    json.dump(model, sys.stdout, indent=1, default=str)


asyncio.run(main())
