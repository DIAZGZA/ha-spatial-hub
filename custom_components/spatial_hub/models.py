"""The spatial data model -- the vocabulary every provider speaks.

The hub knows nothing about Powerline, UniFi or Shelly. It knows Layers,
Nodes, Edges, Actions and Popups. Providers hand over plain dicts (so they
never have to import this package) and the hub normalises them here.

Normalisation is deliberately forgiving: an unknown key lands in
``metadata`` rather than raising, and a malformed node is dropped instead
of taking the whole layer down with it. A provider having a bad day must
not blank the user's floor plan.
"""

from __future__ import annotations

import math
from dataclasses import dataclass, field
from typing import Any, Final

from .const import (
    DEFAULT_LAYER_OPACITY,
    DEFAULT_Z_INDEX,
    QUALITY_UNKNOWN,
    STATE_UNKNOWN,
)


class SpatialError(ValueError):
    """A provider payload could not be understood."""


def _str(value: Any, default: str = "") -> str:
    return str(value) if value not in (None, "") else default


def _float_or_none(value: Any) -> float | None:
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


@dataclass(slots=True)
class Position:
    """A point on the floor plan, in normalised 0..1 floor coordinates.

    Normalised rather than pixels so the same model renders at any canvas
    size, on any renderer (SVG, Canvas, 3D). ``z`` is free-form height for
    renderers that support it; 2D renderers ignore it.
    """

    x: float
    y: float
    z: float = 0.0

    @classmethod
    def from_dict(cls, data: Any) -> Position | None:
        if not isinstance(data, dict):
            return None
        x, y = _float_or_none(data.get("x")), _float_or_none(data.get("y"))
        if x is None or y is None:
            return None
        return cls(x=x, y=y, z=_float_or_none(data.get("z")) or 0.0)

    def as_dict(self) -> dict[str, float]:
        return {"x": self.x, "y": self.y, "z": self.z}


# A node may name at most this many anchors. Beyond a handful the extra
# ones move the answer by less than the noise that produced them, and the
# cap is what stops a misbehaving provider from handing the hub a list of
# ten thousand to average on every refresh.
MAX_ANCHORS: Final = 16


@dataclass(slots=True)
class Anchor:
    """One thing a node says it is near, and how strongly.

    This is the whole of the mechanism: a provider that cannot know a
    position but *can* measure proximity says who it is near, and the hub
    -- which is the only side that knows where anything was actually
    placed -- turns that into a point.

    ``weight`` is relative and unitless on purpose. A Bluetooth adapter
    derives it from RSSI, a Zigbee one from LQI, a powerline one from link
    rate; none of them has to agree with the others about what a "1" means,
    because only the proportions within one node's own list are ever used.
    Higher means nearer.
    """

    id: str
    weight: float = 1.0

    @classmethod
    def from_dict(cls, data: Any) -> Anchor | None:
        if not isinstance(data, dict):
            return None
        anchor_id = _str(data.get("id"))
        if not anchor_id:
            return None

        # Absent and unreadable are not the same thing, and the difference
        # matters more here than anywhere else in this file. Weights are
        # *relative*: a provider handing over 0.004 and 0.001 has said
        # "three times nearer". Quietly reading a broken weight as the
        # default 1.0 would drop a value 250 times larger than either into
        # that average and pin the node to whichever anchor was malformed.
        # So a stated weight that cannot be read costs the anchor.
        raw = data.get("weight")
        if raw is None:
            weight = 1.0
        elif (weight := _float_or_none(raw)) is None:
            return None

        # Zero or negative is not "very far away", it is a bug -- and
        # averaging with it would drag the answer somewhere nobody
        # measured. Same for an infinity that arrived as a division.
        if weight <= 0 or not math.isfinite(weight):
            return None
        return cls(id=anchor_id, weight=weight)

    def as_dict(self) -> dict[str, Any]:
        return {"id": self.id, "weight": self.weight}


@dataclass(slots=True)
class Action:
    """Something the user can trigger on a node or edge.

    The hub does not execute the action itself -- it forwards it to the
    owning provider, which decides what "toggle" means for its hardware.
    """

    id: str
    label: str = ""
    icon: str = ""
    confirm: bool = False

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> Action | None:
        action_id = _str(data.get("id"))
        if not action_id:
            return None
        return cls(
            id=action_id,
            label=_str(data.get("label"), action_id),
            icon=_str(data.get("icon")),
            confirm=bool(data.get("confirm")),
        )

    def as_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "label": self.label,
            "icon": self.icon,
            "confirm": self.confirm,
        }


@dataclass(slots=True)
class Node:
    """A thing that sits somewhere: an adapter, a lamp, a bed, a sensor."""

    id: str
    label: str = ""
    area_id: str | None = None
    floor_id: str | None = None
    position: Position | None = None
    state: str = STATE_UNKNOWN
    icon: str = ""
    color: str = ""
    entity_id: str | None = None
    # The Home Assistant device behind this node, when there is one. The
    # hub fills it in from the entity; a provider that knows better may
    # state it itself. Renderers use it to open the device page.
    device_id: str | None = None
    actions: list[Action] = field(default_factory=list)
    # "I do not know where I am, but I am near these, in this proportion."
    # The hub turns that into a position using wherever those nodes
    # actually sit -- which is where the *user* put them. See
    # ``discovery.async_resolve_anchors``.
    anchors: list[Anchor] = field(default_factory=list)
    metadata: dict[str, Any] = field(default_factory=dict)
    # Wer diesen Eintrag geliefert hat, und auf welcher Ebene er liegt.
    #
    # Beides setzt der Hub bei der Anmeldung, nicht der Provider -- er
    # kann seinen eigenen Namen nicht faelschen. Sie standen bisher nur
    # in `metadata`, und das war eine Falle: `metadata` ist ausdruecklich
    # freier Raum fuer den Provider, also sucht dort niemand nach einer
    # Angabe, die der Vertrag zusagt. Ein fremder Renderer schrieb
    # `node.provider_id`, wie es im Vertrag steht, bekam `undefined`, und
    # nichts war mehr sichtbar -- die Sichtbarkeitsregel haengt genau
    # daran. In `metadata` stehen sie weiterhin, damit niemand bricht,
    # der sie dort gefunden hat.
    provider_id: str = ""
    layer_id: str = ""


    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> Node:
        node_id = _str(data.get("id"))
        if not node_id:
            raise SpatialError("node without id")
        actions = [
            action
            for raw in data.get("actions") or []
            if isinstance(raw, dict) and (action := Action.from_dict(raw))
        ]
        return cls(
            id=node_id,
            label=_str(data.get("label"), node_id),
            area_id=_str(data.get("area_id")) or None,
            floor_id=_str(data.get("floor_id")) or None,
            position=Position.from_dict(data.get("position")),
            state=_str(data.get("state"), STATE_UNKNOWN),
            icon=_str(data.get("icon")),
            color=_str(data.get("color")),
            entity_id=_str(data.get("entity_id")) or None,
            device_id=_str(data.get("device_id")) or None,
            actions=actions,
            anchors=[
                anchor
                for raw in data.get("anchors") or []
                if (anchor := Anchor.from_dict(raw)) is not None
            ][:MAX_ANCHORS],
            metadata=dict(data.get("metadata") or {}),
        )

    def as_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "label": self.label,
            "area_id": self.area_id,
            "floor_id": self.floor_id,
            "position": self.position.as_dict() if self.position else None,
            "state": self.state,
            "icon": self.icon,
            "color": self.color,
            "entity_id": self.entity_id,
            "device_id": self.device_id,
            "actions": [action.as_dict() for action in self.actions],
            "anchors": [anchor.as_dict() for anchor in self.anchors],
            "provider_id": self.provider_id,
            "layer_id": self.layer_id,
            "metadata": self.metadata,
        }


@dataclass(slots=True)
class Edge:
    """A relationship between two nodes: a link, a flow, a pipe, a trail."""

    id: str
    source: str
    target: str
    label: str = ""
    value: float | None = None
    quality: str = QUALITY_UNKNOWN
    color: str = ""
    width: float = 2.0
    directed: bool = False
    dashed: bool = False
    animated: bool = False
    actions: list[Action] = field(default_factory=list)
    metadata: dict[str, Any] = field(default_factory=dict)
    # Wie beim Node, und aus demselben Grund: vom Hub gesetzt, im
    # Vertrag zugesagt, also auch dort, wo der Vertrag hinzeigt.
    provider_id: str = ""
    layer_id: str = ""

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> Edge:
        source, target = _str(data.get("source")), _str(data.get("target"))
        if not source or not target:
            raise SpatialError("edge without source/target")
        # A line from a node to itself has no length, and a renderer that
        # normalises the direction to place an arrow divides by zero. The
        # NaN then lands in a path attribute and takes the drawing with it.
        if source == target:
            raise SpatialError(f"edge from {source} to itself")
        edge_id = _str(data.get("id"), f"{source}__{target}")
        actions = [
            action
            for raw in data.get("actions") or []
            if isinstance(raw, dict) and (action := Action.from_dict(raw))
        ]
        return cls(
            id=edge_id,
            source=source,
            target=target,
            label=_str(data.get("label")),
            value=_float_or_none(data.get("value")),
            quality=_str(data.get("quality"), QUALITY_UNKNOWN),
            color=_str(data.get("color")),
            width=_float_or_none(data.get("width")) or 2.0,
            directed=bool(data.get("directed")),
            dashed=bool(data.get("dashed")),
            animated=bool(data.get("animated")),
            actions=actions,
            metadata=dict(data.get("metadata") or {}),
        )

    def as_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "source": self.source,
            "target": self.target,
            "label": self.label,
            "value": self.value,
            "quality": self.quality,
            "color": self.color,
            "width": self.width,
            "directed": self.directed,
            "dashed": self.dashed,
            "animated": self.animated,
            "actions": [action.as_dict() for action in self.actions],
            "provider_id": self.provider_id,
            "layer_id": self.layer_id,
            "metadata": self.metadata,
        }


@dataclass(slots=True)
class Layer:
    """One provider's slice of the floor plan, toggleable on its own."""

    id: str
    name: str = ""
    icon: str = ""
    z_index: int = DEFAULT_Z_INDEX
    opacity: float = DEFAULT_LAYER_OPACITY
    visible: bool = True
    provider_id: str = ""

    @classmethod
    def from_dict(cls, data: dict[str, Any], provider_id: str = "") -> Layer:
        layer_id = _str(data.get("id"))
        if not layer_id:
            raise SpatialError("layer without id")
        return cls(
            id=layer_id,
            name=_str(data.get("name"), layer_id),
            icon=_str(data.get("icon")),
            z_index=int(_float_or_none(data.get("z_index")) or DEFAULT_Z_INDEX),
            opacity=_float_or_none(data.get("opacity")) or DEFAULT_LAYER_OPACITY,
            visible=bool(data.get("visible", True)),
            provider_id=provider_id or _str(data.get("provider_id")),
        )

    def as_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "name": self.name,
            "icon": self.icon,
            "z_index": self.z_index,
            "opacity": self.opacity,
            "visible": self.visible,
            "provider_id": self.provider_id,
        }


@dataclass(slots=True)
class Capabilities:
    """What a provider can do, in its own words.

    The hub switches features on from this instead of asking "is this
    Powerline?". A provider that never grows history simply says so and no
    history UI appears for its layer.
    """

    nodes: bool = True
    edges: bool = False
    history: bool = False
    animation: bool = False
    popup: bool = False
    actions: bool = False
    custom_icons: bool = False

    @classmethod
    def from_dict(cls, data: Any) -> Capabilities:
        if not isinstance(data, dict):
            return cls()
        known = {
            "nodes",
            "edges",
            "history",
            "animation",
            "popup",
            "actions",
            "custom_icons",
        }
        return cls(**{key: bool(value) for key, value in data.items() if key in known})

    def as_dict(self) -> dict[str, bool]:
        return {
            "nodes": self.nodes,
            "edges": self.edges,
            "history": self.history,
            "animation": self.animation,
            "popup": self.popup,
            "actions": self.actions,
            "custom_icons": self.custom_icons,
        }
