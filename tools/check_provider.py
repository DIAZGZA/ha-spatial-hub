"""Einen fremden Provider laufen lassen, ohne Home Assistant zu starten.

Fuer Renderer gibt es `preview_renderer.mjs`: man sieht, was jemand
gebaut hat, statt es zu glauben. Fuer die andere Haelfte des Vertrags
gab es nichts -- und das ist die Haelfte, in der ein Missverstaendnis
teurer ist. Ein Renderer, der etwas falsch versteht, zeichnet es falsch;
ein Provider, der etwas falsch versteht, gibt es dem Hub, und der rechnet
damit weiter.

Hier wird die Integration wirklich geladen: ihr `async_setup_entry` laeuft
gegen ein Home-Assistant-Doppel, die Anmeldung landet im echten
`hass.data["spatial_hub_providers"]`, und der **echte** Registry-Code holt
die Daten ab. Was hier auffaellt, faellt in einer Installation auch auf.

    python3 tools/check_provider.py pfad/zur/integration

Der Pfad ist der Ordner mit `__init__.py` und `manifest.json` -- also das,
was der Entwickler nach `custom_components/` kopieren wuerde.
"""

from __future__ import annotations

import asyncio
import importlib.util
import json
import sys
import types
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "tests"))

import conftest  # noqa: E402  -- setzt die Home-Assistant-Doppel ein

from custom_components.spatial_hub.registry import (  # noqa: E402
    ProviderError,
    async_load_providers,
)

core = sys.modules["homeassistant.core"]


def _stub_update_coordinator() -> None:
    """`DataUpdateCoordinator` nachreichen, weil jede Integration ihn hat.

    Der Prueftisch der Tests braucht ihn nie -- der Hub importiert ihn
    nicht. Eine fremde Integration schon, und zwar fast immer: er ist der
    uebliche Weg, an Daten zu kommen. Er hier zu fehlen hiesse, jeden
    ehrlichen Provider an der Tuer abzuweisen und den Fehler bei ihm zu
    suchen.
    """
    name = "homeassistant.helpers.update_coordinator"
    if name in sys.modules:
        return
    module = types.ModuleType(name)

    class DataUpdateCoordinator:
        # `DataUpdateCoordinator[dict[str, Any]]` ist die uebliche
        # Schreibweise in Home Assistant, und ein Doppel ohne das weist
        # eine voellig richtige Integration schon beim Import ab --
        # mit einem Fehler, der wie ihr Fehler aussieht.
        def __class_getitem__(cls, _item):
            return cls

        def __init__(self, hass, logger=None, *, name="", update_interval=None,
                     update_method=None, **_kwargs) -> None:
            self.hass = hass
            self.name = name
            self.update_interval = update_interval
            self.update_method = update_method
            self.data = None
            self._listeners: list = []

        def async_add_listener(self, listener, context=None):
            self._listeners.append(listener)
            return lambda: self._listeners.remove(listener)

        async def _async_update_data(self):
            return self.data

        async def async_config_entry_first_refresh(self):
            await self.async_refresh()

        async def async_refresh(self):
            self.data = (
                await self.update_method()
                if self.update_method
                else await self._async_update_data()
            )
            for listener in list(self._listeners):
                listener()

        async def async_request_refresh(self):
            await self.async_refresh()

    class UpdateFailed(Exception):
        pass

    module.DataUpdateCoordinator = DataUpdateCoordinator
    module.UpdateFailed = UpdateFailed
    module.CoordinatorEntity = object
    sys.modules[name] = module
    sys.modules["homeassistant.helpers"].update_coordinator = module


def _stub_typing() -> None:
    """`homeassistant.helpers.typing` -- reine Typaliase, aber sie fehlen.

    Eine Integration schreibt `from homeassistant.helpers.typing import
    ConfigType` in die erste Zeile. Ohne dieses Modul faellt sie beim
    Import um, und der Prueftisch wuerde daraus "kaputter Provider"
    machen. Er waere dann nur ein Test seiner selbst.
    """
    name = "homeassistant.helpers.typing"
    if name in sys.modules:
        return
    module = types.ModuleType(name)
    for alias in ("ConfigType", "DiscoveryInfoType", "ServiceDataType",
                  "StateType", "EventType", "UNDEFINED", "UndefinedType"):
        setattr(module, alias, Any)
    sys.modules[name] = module
    sys.modules["homeassistant.helpers"].typing = module


_stub_update_coordinator()
_stub_typing()


class _Entry:
    """Gerade genug ConfigEntry, dass eine Anmeldung durchgeht."""

    def __init__(self, domain: str) -> None:
        self.domain = domain
        self.entry_id = domain
        self.data: dict = {}
        self.options: dict = {}
        self.unloads: list = []

    def async_on_unload(self, remove) -> None:
        self.unloads.append(remove)


def _load(folder: Path):
    """Die Integration als Paket importieren, wie Home Assistant es taete.

    Als Paket, nicht als einzelne Datei: `from .spatial_hub_provider import …`
    ist genau die Zeile, die im Vertrag steht, und sie muss funktionieren.
    """
    name = folder.name
    spec = importlib.util.spec_from_file_location(
        name, folder / "__init__.py", submodule_search_locations=[str(folder)]
    )
    if spec is None or spec.loader is None:
        raise SystemExit(f"{folder}/__init__.py laesst sich nicht laden")
    module = importlib.util.module_from_spec(spec)
    sys.modules[name] = module
    spec.loader.exec_module(module)
    return module


async def _run(folder: Path) -> int:
    hass = core.HomeAssistant()
    hass.states = conftest.FakeStates()
    hass.bus = conftest.FakeBus()

    module = _load(folder)
    if not hasattr(module, "async_setup_entry"):
        print("FEHL  kein async_setup_entry -- Home Assistant wuerde nichts laden")
        return 1

    domain = folder.name
    manifest = folder / "manifest.json"
    if manifest.exists():
        domain = json.loads(manifest.read_text()).get("domain", domain)

    await module.async_setup_entry(hass, _Entry(domain))

    raw = hass.data.get("spatial_hub_providers") or {}
    if not raw:
        print("FEHL  nichts angemeldet -- hass.data['spatial_hub_providers'] ist leer")
        return 1

    print(f"angemeldet: {', '.join(sorted(raw))}\n")

    # Ab hier laeuft der Hub, nicht mehr das Beispiel.
    try:
        providers = async_load_providers(hass)
    except ProviderError as error:
        print(f"FEHL  der Hub weist die Anmeldung ab: {error}")
        return 1

    bad = 0
    for provider in providers.values():
        result = await provider.async_fetch()
        print(f"── {provider.id} ({provider.name})")
        print(f"   Ebenen    {[layer.id for layer in provider.layers]}")
        print(f"   Knoten    {len(result.nodes)}")
        print(f"   Kanten    {len(result.edges)}")
        for note in result.warnings:
            print(f"   HINWEIS   {note}")
            bad += 1
        for node in result.nodes[:4]:
            print(
                f"   · {node.id}  label={node.label!r}"
                f"  area={node.area_id!r}  state={node.state!r}"
                f"  provider_id={node.provider_id!r}  layer_id={node.layer_id!r}"
            )
        if len(result.nodes) > 4:
            print(f"   · … {len(result.nodes) - 4} weitere")
        print()

    return 1 if bad else 0


def main() -> int:
    if len(sys.argv) != 2:
        print(__doc__)
        return 2
    folder = Path(sys.argv[1]).resolve()
    if not (folder / "__init__.py").exists():
        print(f"{folder} hat kein __init__.py")
        return 2
    return asyncio.run(_run(folder))


if __name__ == "__main__":
    raise SystemExit(main())
