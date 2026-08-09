"""Der Pruefer fuer fremde Renderer, selbst geprueft.

`tools/check_renderer.mjs` sagt einem fremden Entwickler, was er falsch
gemacht hat. Ein Pruefer, der irrt, ist schlimmer als keiner: Er schickt
jemanden los, einen Fehler zu beheben, den es nicht gibt, und dieser hier
hat zweimal genau das getan. Deshalb steht jeder Punkt hier zweimal --
einmal an einem Text, der ihn ausloesen MUSS, und einmal an einem, der
ihn nicht ausloesen darf.
"""

from __future__ import annotations

import re
import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
TOOL = ROOT / "tools" / "check_renderer.mjs"

pytestmark = pytest.mark.skipif(shutil.which("node") is None, reason="node fehlt")


def _run(source: str, tmp_path: Path) -> tuple[int, str]:
    page = tmp_path / "renderer.html"
    page.write_text(source)
    done = subprocess.run(
        ["node", str(TOOL), str(page)], capture_output=True, text=True
    )
    return done.returncode, done.stdout


CLEAN = """
<script type="module">
  const visible = (node) =>
    layers.some((l) => l.provider_id === node.provider_id && l.visible);
  socket.send(JSON.stringify({type: "spatial_hub/model"}));
  socket.send(JSON.stringify({type: "spatial_hub/subscribe"}));
  const margin = floor.outdoor_margin ?? 0;
  const px = (p) => ({x: (p.x + margin) * scale, y: (p.y + margin) * scale});
</script>
"""


def test_a_clean_renderer_passes(tmp_path):
    code, out = _run(CLEAN, tmp_path)
    assert code == 0, out
    assert "alles sauber" in out


@pytest.mark.parametrize(
    ("snippet", "expected"),
    [
        ("const p = node.metadata.provider_id;", "liest provider_id"),
        ("const x = Math.min(1, Math.max(0, node.position.x));", "klemmt Koordinaten"),
        ("if (node.layer_id === layer.id) draw(node);", "Sichtbarkeit"),
        ("const gone = new Set(model.hidden.nodes);", "hidden"),
        ('send({type: "spatial_hub/geometry"});', "Befehle"),
        ('const name = node.id.split(":")[1];', "Doppelpunkt"),
        ('const brand = "powerline";', "Integration"),
        ('localStorage.setItem("k", JSON.stringify({url, token}));', "Zugriffstoken"),
        ("const margin = 0.28;", "Aussenrand"),
    ],
)
def test_each_mistake_is_caught(snippet, expected, tmp_path):
    code, out = _run(f"<script>{snippet}</script>", tmp_path)
    assert code == 1, out
    assert any(
        line.startswith("FEHL") and expected in line for line in out.splitlines()
    ), out


@pytest.mark.parametrize(
    "snippet",
    [
        # Ein Parameter *entlang* einer Wandkante, keine Koordinate.
        # Hier lag der Pruefer laenger falsch als der Renderer.
        "const t = Math.max(0, Math.min(1, at - width / 2));",
        # Eine Mindest-Strichstaerke ist kein Klemmen auf 0…1.
        "const stroke = Math.max(0.003, edge.width / 100);",
        # Die Adresse zu merken ist Bequemlichkeit, kein Token.
        'localStorage.setItem("k", JSON.stringify({url}));',
        # 0.28 als Rueckfall neben dem echten Feld ist richtig.
        "const margin = floor.outdoor_margin ?? 0.28;",
        # Ein Kommentar *ueber* die Falle ist keine Falle.
        "// niemals node.id.split(':') -- label ist nie leer",
    ],
)
def test_what_only_looks_like_a_mistake(snippet, tmp_path):
    code, out = _run(f"<script>{CLEAN}{snippet}</script>", tmp_path)
    assert code == 0, out


@pytest.mark.parametrize(
    "example",
    ["chatgpt_renderer", "kimi_renderer", "second_renderer"],
)
def test_every_renderer_in_this_repo_is_clean(example):
    """Die drei Beispiele muessen halten, was der Pruefer verlangt.

    Am `second_renderer` hat er beim ersten Lauf ein langlebiges
    Zugriffstoken im localStorage gefunden -- in unserem eigenen
    Beispiel, nachdem er zwei fremde geprueft hatte.
    """
    page = ROOT / "examples" / example / "index.html"
    done = subprocess.run(
        ["node", str(TOOL), str(page)], capture_output=True, text=True
    )
    assert done.returncode == 0, done.stdout


def test_the_checker_knows_every_command_the_hub_registers():
    """Der Pruefer lag beim ersten Editor falsch: `layout/reset` gab es
    fuer ihn nicht, obwohl es den Befehl gibt.

    Die Liste kommt jetzt aus `websocket.py`. Dieser Test haelt fest,
    dass sie das auch bleibt -- eine Liste von Hand geht wieder schief,
    beim naechsten Befehl, den jemand hinzufuegt.
    """
    tool = TOOL.read_text()
    assert "websocket.py" in tool, "die Liste steht wieder von Hand da"

    websocket = (ROOT / "custom_components" / "spatial_hub" / "websocket.py").read_text()
    commands = set(re.findall(r'f"\{DOMAIN\}/([\w/]+)"', websocket))
    assert "layout/reset" in commands


@pytest.mark.parametrize("command", ["layout/set", "layout/reset", "action", "history"])
def test_a_stufe_drei_command_is_not_an_invention(command, tmp_path):
    """Ein Editor darf schreiben. Der Pruefer ist fuer Stufe 1 gebaut
    worden und hat das eine Weile nicht gewusst."""
    code, out = _run(f'<script>send({{type: "spatial_hub/{command}"}});</script>', tmp_path)
    assert not any(
        line.startswith("FEHL") and "Befehle" in line for line in out.splitlines()
    ), out


def test_an_icon_without_its_own_size_is_caught(tmp_path):
    """Der falsche Freispruch, der einen Renderer mit Symbolen von
    vierhundert Bildpunkten durchgewinkt hat.

    Geprueft wurde „irgendwo im Code steht width". Ein <svg> ohne eigene
    Breite nimmt sich aber seinen ganzen Elternkasten -- und die Groesse
    muss an der Einsetzstelle stehen, nicht irgendwo.
    """
    bad = """<script>
      const markup = model.icon_sets[node.provider_id][node.icon].svg;
      holder.innerHTML = markup;
      holder.setAttribute("transform", "translate(-14 -14) scale(1.16)");
      shape.setAttribute("width", 40);
    </script>"""
    code, out = _run(bad, tmp_path)
    assert code == 1, out
    assert any(
        line.startswith("FEHL") and "Groesse" in line for line in out.splitlines()
    ), out


def test_an_icon_sized_at_the_spot_passes(tmp_path):
    good = """<script>
      const markup = model.icon_sets[node.provider_id][node.icon].svg;
      holder.innerHTML = markup;
      const drawing = holder.firstElementChild;
      drawing.setAttribute("width", 18);
      drawing.setAttribute("height", 18);
    </script>"""
    code, out = _run(CLEAN + good, tmp_path)
    assert code == 0, out
