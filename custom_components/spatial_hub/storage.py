"""Persistence for everything the *user* decided.

Providers own their data; the hub owns the arrangement. A provider never
learns that the user dragged its node two metres to the left -- that lives
here and is re-applied to every refresh.

Stored shape::

    {
        "nodes":  {"<node_id>": {"position": {...}, "icon": ..., "scale": ...}},
        "layers": {"<layer_id>": {"visible": bool, "z_index": int, ...}},
        "floors": {"<floor_id>": {"background": "data:...", "aspect": 1.4}},
        "areas":  {"<area_id>": {"position": {...}}},
        "settings": {"view": {"theme": {...}, "custom_layers": [...]}},
    }
"""

from __future__ import annotations

from typing import Any

from homeassistant.core import HomeAssistant
from homeassistant.helpers.storage import Store

from .const import STORAGE_KEY, STORAGE_MINOR_VERSION, STORAGE_VERSION

# Keys the user may set per section. Anything else is rejected so a buggy
# card cannot grow .storage without bound.
_NODE_KEYS = {"position", "icon", "color", "scale", "rotation", "label_offset",
              "hidden"}
_LAYER_KEYS = {"visible", "z_index", "opacity"}
# `outline` is the storey's outer walls. The hub derives one from the rooms
# on the floor, which is right often enough to need no editor at all -- but
# a house whose terrace sits under the roof, or whose attic is narrower than
# its rooms suggest, has a building line the rooms cannot show. Stating one
# says so, and clearing it goes back to the guess.
# `kind` says a "floor" is not a storey at all: Home Assistant has floors
# and nothing else, so a garden or a network diagram gets put where floors
# go. Marking it here dissolves it -- outdoors into the ring around the
# ground floor, virtual onto its own plane above the roof.
# `plot` is the property the house stands on: a polygon in floor
# coordinates, drawn under everything and reaching well past the walls.
# Nothing in Home Assistant knows a plot boundary, so unlike `outline`
# there is nothing to derive it from -- it exists only once drawn.
# `metres` is how wide the house is in the real world. Nothing needs it:
# the whole editor works by eye, and a plan drawn by dragging is a valid
# plan. It exists for the people who know their house to the centimetre
# and want the drawing to say so -- one number, and every other length on
# the storey is measured against it.
_FLOOR_KEYS = {"background", "aspect", "name", "order", "in_sandwich",
               "outline", "kind", "plot", "metres"}
# `kind` is what an area *is* (room, garden, cloud); the two sandwich
# flags are where it may be drawn. Both are the user's to decide.
# `shape` is the room's own outline inside its box, in box-local
# coordinates, so a niche or a wall offset survives moving and resizing.
# `doors` are the openings in this room's walls, box-local like `shape`:
# which edge, where along it, and how wide as a fraction of that edge. A
# door drawn in metres would move the moment the room is resized.
# `windows` are measured the same way and kept apart from the doors,
# because the drawing treats them differently: a door gets a swing arc,
# a window keeps its sill.
# `background` is a picture inside this one room's box -- a floor plan
# scan of just that room, a photo of the furniture, whatever helps somebody
# recognise it at a glance. Same idea as a floor's `background`, just
# scoped to the box instead of the whole storey.
_AREA_KEYS = {"position", "size", "color", "hidden", "kind", "in_sandwich",
              "single_only", "shape", "unjoined", "doors", "windows",
              "background"}
# View-wide settings rather than one item's arrangement. One key, "view".
# `custom_shapes` is the user's own drawn annotations -- a hallway, a
# decorative outline -- with no counterpart in Home Assistant's area
# registry, so they live as a list here rather than an override of
# anything a provider sent.
_SETTINGS_KEYS = {"theme", "custom_layers", "custom_shapes"}

_SECTIONS = {
    "nodes": _NODE_KEYS,
    "layers": _LAYER_KEYS,
    "floors": _FLOOR_KEYS,
    "areas": _AREA_KEYS,
    "settings": _SETTINGS_KEYS,
}


async def async_migrate(
    old_major_version: int,
    old_minor_version: int,
    old_data: dict[str, Any],
) -> dict[str, Any]:
    """Alte Anordnungen auf die heutige Fassung heben.

    Heute gibt es nichts zu tun -- es hat nie eine Version vor dieser
    gegeben --, und trotzdem steht die Funktion hier. Das ist Absicht.

    Alles, was seit Version 1 dazugekommen ist -- Kontur, Tueren,
    Fenster, Grundstueck, Umriss, Farben, eigene Ebenen, eigene Formen,
    Servicebereiche, Schaechte --, war *zusaetzlich*: ein alter Eintrag
    ohne diese Schluessel ist ein gueltiger neuer Eintrag, dem sie
    fehlen, und die Vorgaben greifen. Deshalb haelt Version 1.

    Der erste Tag, an dem das nicht mehr stimmt -- ein Feld, das anders
    heisst, eine Zahl, die anders gemeint ist -- ist ein schlechter Tag,
    um sich zu ueberlegen, wie Migration ueberhaupt aussehen soll. Wer
    dann hier ankommt, findet die Stelle, den Weg und einen Test, der
    beweist, dass der Weg begangen wird. Er muss nur noch einen Zweig
    schreiben.

    Home Assistant ruft das mit der Version auf, die auf der Platte
    stand. Eine *hoehere* als die eigene kommt vor -- wer zurueckrollt,
    hat die Datei einer neueren Fassung liegen --, und dann ist Nichtstun
    das einzig Richtige: fremde Schluessel bleiben unangetastet stehen,
    statt dass die aeltere Fassung sie wegwirft.
    """
    return old_data


class LayoutStorageStore(Store):
    """`Store`, der den Migrationsweg oben kennt.

    Home Assistant nimmt den Weg **nicht** als Argument entgegen. Es gibt
    kein `async_migrate_func=`; wer migrieren will, erbt und ueberschreibt
    `_async_migrate_func`. Das stand hier jahrelang anders, und die
    Testsuite hat es nicht gesehen, weil ihr Stub das Argument
    entgegennahm -- ein Stub, der mehr annimmt als das Original, prueft
    den Stub und nicht das Programm.
    """

    async def _async_migrate_func(
        self,
        old_major_version: int,
        old_minor_version: int,
        old_data: dict[str, Any],
    ) -> dict[str, Any]:
        return await async_migrate(
            old_major_version, old_minor_version, old_data
        )


class LayoutStore:
    """In-memory layout with debounced write-through to .storage."""

    def __init__(self, hass: HomeAssistant) -> None:
        # Der Migrationsweg haengt am Store und nicht am Ladecode: so
        # bekommt ihn jeder Leser zu sehen, der wissen will, was mit
        # einer alten Datei passiert -- und nicht erst der, der danach
        # sucht.
        self._store: Store = LayoutStorageStore(
            hass,
            STORAGE_VERSION,
            STORAGE_KEY,
            minor_version=STORAGE_MINOR_VERSION,
        )
        self._data: dict[str, dict[str, dict[str, Any]]] = {
            section: {} for section in _SECTIONS
        }

    async def async_load(self) -> None:
        stored = await self._store.async_load() or {}
        for section in _SECTIONS:
            value = stored.get(section)
            if isinstance(value, dict):
                self._data[section] = value

    @property
    def data(self) -> dict[str, dict[str, dict[str, Any]]]:
        return self._data

    def section(self, name: str) -> dict[str, dict[str, Any]]:
        return self._data.get(name, {})

    def get(self, section: str, key: str) -> dict[str, Any]:
        return self._data.get(section, {}).get(key, {})

    def update(self, section: str, key: str, values: dict[str, Any]) -> None:
        """Merge user-set values into one entry, dropping unknown keys.

        A value of ``None`` clears the override so the provider's own value
        (or the auto-placement) takes over again -- that is how "reset" is
        expressed without a second command.
        """
        allowed = _SECTIONS.get(section)
        if allowed is None:
            raise ValueError(f"unknown layout section: {section}")

        entry = dict(self._data[section].get(key, {}))
        for name, value in values.items():
            if name not in allowed:
                continue
            if value is None:
                entry.pop(name, None)
            else:
                entry[name] = value

        if entry:
            self._data[section][key] = entry
        else:
            self._data[section].pop(key, None)
        self._schedule_save()

    def remove(self, section: str, key: str) -> None:
        if self._data.get(section, {}).pop(key, None) is not None:
            self._schedule_save()

    def _schedule_save(self) -> None:
        self._store.async_delay_save(lambda: self._data, 2)
