"""Was ein fremder Renderer *sagt*, gegen das echte Schema halten.

Ein Bild beweist das Lesen. Fuer die Schreibseite gibt es kein Bild: ein
`layout/set` mit einem erfundenen Feld sieht auf dem Schirm genauso aus
wie ein richtiges, weil im Prueftisch ein gefaelschter Hub jedem Befehl
zustimmt. In einer Installation weist ihn Home Assistant ab, und der
Benutzer sieht, dass sein Zug nicht gespeichert wurde -- ohne zu erfahren,
warum.

`preview_renderer.mjs <seite> <modell> <bild> <etage> <protokoll>`
schreibt jeden gesendeten Befehl mit. Dieses Skript prueft ihn hier gegen
die **wirklichen** voluptuous-Schemata aus `websocket.py` -- dieselben,
die im Haus urteilen. Nicht gegen eine Abschrift davon.

    python3 tools/check_writes.py protokoll.json
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "tests"))

import conftest  # noqa: F401,E402  -- setzt die Home-Assistant-Doppel ein
import voluptuous as vol  # noqa: E402

from custom_components.spatial_hub import websocket  # noqa: E402


def _schemas() -> dict[str, tuple[object, bool]]:
    """Jeden Befehl mit seinem Schema, so wie er registriert wurde.

    Das Doppel in `conftest` haengt das Schema als `_ws_schema` an die
    Funktion und merkt sich `require_admin` -- beides genau das, was die
    echten Dekoratoren tun. Damit steht hier nie eine Abschrift, sondern
    immer das, was gerade wirklich gilt.
    """
    found: dict[str, tuple[object, bool]] = {}
    for value in vars(websocket).values():
        raw = getattr(value, "_ws_schema", None)
        if not isinstance(raw, dict):
            continue
        name = next(
            (want for key, want in raw.items()
             if getattr(key, "schema", key) == "type" and isinstance(want, str)),
            None,
        )
        if name:
            found[name] = (
                vol.Schema(raw, extra=vol.PREVENT_EXTRA),
                bool(getattr(value, "_ws_require_admin", False)),
            )
    return found


def main() -> int:
    if len(sys.argv) != 2:
        print(__doc__)
        return 2

    log = json.loads(Path(sys.argv[1]).read_text())
    known = _schemas()
    if not known:
        print("FEHL  kein einziges Schema gefunden -- der Prueftisch ist kaputt")
        return 2

    bad = 0
    seen: dict[str, int] = {}
    for message in log:
        name = message.get("type", "")
        seen[name] = seen.get(name, 0) + 1
        entry = known.get(name)
        if entry is None:
            print(f"FEHL  {name!r} gibt es nicht. Bekannt: {', '.join(sorted(known))}")
            bad += 1
            continue
        schema, admin = entry
        try:
            # Die `id` gehoert dem Rahmen von Home Assistant, nicht dem
            # Befehl -- sie steht in keinem der Schemata hier.
            schema({key: value for key, value in message.items() if key != "id"})
        except vol.Invalid as error:
            print(f"FEHL  {name}: {error}")
            bad += 1
            continue
        note = "  (nur fuer Administratoren)" if admin else ""
        print(f"  ok  {name}{note}")

    print()
    for name, count in sorted(seen.items()):
        print(f"{count:4}x  {name}")
    print("\nalles gueltig" if not bad else f"\n{bad} Befehl(e) wuerden abgewiesen")
    return 1 if bad else 0


if __name__ == "__main__":
    raise SystemExit(main())
