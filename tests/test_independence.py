"""Die wichtigste Architekturregel, maschinell geprueft.

Der Hub kennt keine Integration, und der Renderer erst recht nicht. Das
steht in der README, in der Spezifikation und in einem halben Dutzend
Kommentaren -- und war bisher trotzdem nur eine Absprache. Eine Regel,
an die sich alle erinnern muessen, ist eine Regel, die irgendwann jemand
vergisst: es reicht ein ``if provider == "zigbee"`` an einer Stelle, an
der es gerade schnell gehen musste, und die Trennung, die das ganze
Projekt traegt, hat ein Loch.

Geprueft wird **Code, nicht Text**. Der Unterschied ist der ganze Punkt:

    # Der Hub weiss nichts von Powerline, UniFi oder Shelly.   <- richtig
    if node.provider_id == "powerline":                        <- falsch

Ein Kommentar, der eine Integration beim Namen nennt, um die Regel zu
erklaeren, ist kein Verstoss -- er ist die Regel. Ein Zeichenketten-
Vergleich im Code ist einer, auch wenn er in derselben Datei steht.
Deshalb werden Kommentare und Docstrings entfernt und alles andere --
Bezeichner *und* Zeichenketten -- durchsucht: ``"zigbee"`` als Literal
ist genau die Form, in der so ein Verstoss auftritt.

Der Test ist heute gruen. Genau deshalb wird er jetzt eingezogen: eine
Regel, die noch niemand gebrochen hat, laesst sich ohne Aufraeumen
festschreiben, und ab dann kann sie nicht mehr beilaeufig brechen.
"""

from __future__ import annotations

import ast
import re
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
HUB = ROOT / "custom_components" / "spatial_hub"

# Integrationen, Protokolle und Hersteller. Keine Vollstaendigkeit
# moeglich -- aber wer eine neue Sonderbehandlung einbaut, baut sie fast
# sicher fuer eine von diesen, denn es sind die, fuer die es Adapter
# gibt.
FORBIDDEN = (
    "zigbee", "zwave", "z-wave", "zha", "deconz", "zigbee2mqtt",
    "matter", "thread", "openthread",
    "bluetooth", "bthome", "esphome", "espeasy",
    "powerline", "unifi", "shelly", "tasmota", "tuya", "hue", "ikea",
    "sonoff", "fritzbox", "homematic", "knx", "modbus", "mqtt",
)

# "thread" ist auch ein englisches Wort, und im Renderer laeuft kein
# Thread. Trotzdem drin: taucht es dort in *Code* auf, will es fast
# sicher das Protokoll sein, und der eine Fehlalarm ist billiger als die
# eine Sonderbehandlung, die durchrutscht.
# Grenze sind Buchstaben, nicht \b: der Unterstrich ist fuer \b ein
# Wortzeichen, also waere `zigbee_nodes` durchgerutscht -- und ein
# Bezeichner ist genau die Form, in der eine Sonderbehandlung anfaengt.
# Das hat der Waechter-Test unten beim ersten Lauf gefangen, was der
# beste Beweis dafuer ist, dass es ihn braucht.
_WORD = re.compile(
    r"(?<![A-Za-z])("
    + "|".join(re.escape(word) for word in FORBIDDEN)
    + r")(?![A-Za-z])",
    re.IGNORECASE,
)


def _python_code(source: str) -> str:
    """Der Quelltext ohne Kommentare und ohne Docstrings.

    Ueber den Syntaxbaum statt ueber Zeilen: ein ``#`` in einer
    Zeichenkette ist kein Kommentar, und eine Zeichenkette am Anfang
    einer Funktion ist kein Wert, sondern Prosa.
    """
    tree = ast.parse(source)
    docstrings: set[int] = set()
    for node in ast.walk(tree):
        if isinstance(
            node, (ast.Module, ast.ClassDef, ast.FunctionDef, ast.AsyncFunctionDef)
        ):
            body = getattr(node, "body", [])
            if (
                body
                and isinstance(body[0], ast.Expr)
                and isinstance(body[0].value, ast.Constant)
                and isinstance(body[0].value.value, str)
            ):
                docstrings.add(id(body[0].value))

    pieces: list[str] = []
    for node in ast.walk(tree):
        if isinstance(node, ast.Constant) and isinstance(node.value, str):
            if id(node) not in docstrings:
                pieces.append(node.value)
        elif isinstance(node, ast.Name):
            pieces.append(node.id)
        elif isinstance(node, ast.Attribute):
            pieces.append(node.attr)
        elif isinstance(node, ast.arg):
            pieces.append(node.arg)
        elif isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
            pieces.append(node.name)
        elif isinstance(node, ast.keyword) and node.arg:
            pieces.append(node.arg)
    return "\n".join(pieces)


def _javascript_code(source: str) -> str:
    """Derselbe Gedanke fuer JavaScript, ohne Parser.

    Kommentare fallen weg, Zeichenketten bleiben: ``"zigbee"`` als
    Literal ist genau die Form, in der ein Verstoss auftritt. Der Scanner
    muss dafuer wissen, wo eine Zeichenkette anfaengt -- ein ``//`` in
    einer URL ist kein Kommentar.
    """
    out: list[str] = []
    index = 0
    end = len(source)
    while index < end:
        char = source[index]
        if char in "\"'`":
            quote = char
            out.append(char)
            index += 1
            while index < end:
                if source[index] == "\\":
                    out.append(source[index : index + 2])
                    index += 2
                    continue
                out.append(source[index])
                if source[index] == quote:
                    index += 1
                    break
                index += 1
            continue
        if char == "/" and index + 1 < end and source[index + 1] == "/":
            while index < end and source[index] != "\n":
                index += 1
            continue
        if char == "/" and index + 1 < end and source[index + 1] == "*":
            index = source.find("*/", index + 2)
            index = end if index < 0 else index + 2
            continue
        out.append(char)
        index += 1
    return "".join(out)


def _offences(path: Path, code: str) -> list[str]:
    return [
        f"{path.relative_to(ROOT)}: {word}"
        for word in {match.group(1).lower() for match in _WORD.finditer(code)}
    ]


def test_the_renderer_names_no_integration_in_its_code():
    """Der Renderer zeichnet Knoten, nicht Zigbee-Knoten.

    Er bekommt vom Hub ein Symbol, eine Farbe, einen Namen und eine
    Guete. Was diese Guete bedeutet -- LQI, RSSI, Verbindungsrate -- ist
    genau die Frage, die er nicht stellen darf, denn die Antwort waere
    fuer jede Integration eine andere, und dann waere er keiner mehr,
    sondern acht.
    """
    offences: list[str] = []
    for path in sorted((HUB / "www").glob("*.js")):
        offences += _offences(path, _javascript_code(path.read_text()))
    assert not offences, "Integrationen im Renderer-Code: " + ", ".join(offences)


def test_the_hub_names_no_integration_in_its_code():
    """Und der Hub genauso wenig.

    Er kennt Provider, Ebenen, Knoten, Kanten, Bereiche und Etagen. Was
    einen Provider fuellt, geht ihn nichts an -- sonst muesste jede neue
    Integration hier eine Zeile bekommen, und genau das soll nie wieder
    noetig sein.
    """
    offences: list[str] = []
    for path in sorted(HUB.glob("*.py")):
        offences += _offences(path, _python_code(path.read_text()))
    assert not offences, "Integrationen im Hub-Code: " + ", ".join(offences)


def test_the_check_would_actually_catch_something():
    """Ein Waechter, der nie etwas faengt, ist nicht bewiesen wachsam.

    Beide Faelle: der Vergleich mit einer Zeichenkette und der
    Bezeichner. Und der Gegenbeweis dazu -- derselbe Name im Kommentar
    und im Docstring bleibt erlaubt, sonst koennte dieses Repository
    seine eigene Regel nicht mehr aufschreiben.
    """
    assert _WORD.search(_python_code('if provider == "zigbee":\n    pass\n'))
    assert _WORD.search(_python_code("zigbee_nodes = []\n"))
    assert not _WORD.search(_python_code('"""Nichts von Zigbee."""\n# auch nicht Matter\n'))

    assert _WORD.search(_javascript_code('if (id === "zigbee") return;'))
    assert not _WORD.search(_javascript_code("// nichts von Zigbee\n/* und nicht Matter */"))
    # Und "matters" ist ein englisches Wort, kein Protokoll.
    assert not _WORD.search(_javascript_code("const x = 1; // the one time it matters"))
    assert not _WORD.search(_python_code("matters = 1\n"))


@pytest.mark.parametrize("name", ["www", "."])
def test_there_is_something_to_check(name):
    """Falls die Dateien einmal woanders liegen, faellt es hier auf."""
    folder = HUB / name
    found = list(folder.glob("*.js")) + list(folder.glob("*.py"))
    assert found, f"nichts gefunden in {folder}"
