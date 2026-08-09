/**
 * Was ein fremder Renderer aus dem Vertrag mitgenommen hat -- statisch
 * geprueft, bevor er ueberhaupt laeuft.
 *
 * Das ersetzt kein Bild. `tools/preview_renderer.mjs` zeigt, wie es
 * aussieht; hier stehen nur die Fehler, die man einer Datei ansieht --
 * und zwar genau die, die unabhaengige Entwickler wirklich gemacht
 * haben. Jeder Punkt unten ist einmal passiert:
 *
 *   * nach `metadata.provider_id` gegriffen, weil das Feld dort stand,
 *     bevor der Vertrag es nach oben zog
 *   * die Koordinaten auf 0…1 geklemmt -- und damit den Garten
 *     abgeschnitten, den Aussenbereiche absichtlich bewohnen
 *   * gegen `hidden` gefiltert, obwohl der Hub das laengst getan hat
 *   * Befehle erfunden, die es nicht gibt
 *   * die Kennung am Doppelpunkt zerlegt, um an ein Label zu kommen
 *   * die Sichtbarkeit an `layer_id` gehaengt statt an `provider_id`
 *
 *     node tools/check_renderer.mjs examples/kimi_renderer/index.html
 *
 * Rueckgabe 0, wenn nichts offen ist. Ein FEHL ist eine Behauptung ueber
 * eine Textstelle, kein Urteil ueber den Renderer: Wer einen falschen
 * Treffer findet, hat einen Fehler in diesem Pruefer gefunden, und der
 * ist hier schon zweimal vorgekommen.
 */
import { readFileSync } from "node:fs";

const files = process.argv.slice(2).filter((one) => !one.startsWith("--"));
const quiet = process.argv.includes("--quiet");

if (files.length === 0) {
  console.error("usage: check_renderer.mjs <renderer.html> [...]");
  process.exit(2);
}

/**
 * Kommentare zaehlen nicht. Ein Hinweis *ueber* einen Fehler ist keiner
 * -- und ein Renderer, der die Falle in einem Kommentar benennt, hat sie
 * gelesen und nicht gebaut.
 */
function strip(source) {
  return source
    .replace(/<!--[\s\S]*?-->/g, (hit) => hit.replace(/[^\n]/g, " "))
    .replace(/\/\*[\s\S]*?\*\//g, (hit) => hit.replace(/[^\n]/g, " "))
    .replace(/^\s*\/\/.*$/gm, "");
}

/**
 * Welche Befehle es gibt -- aus `websocket.py`, nicht aus dem Gedaechtnis.
 *
 * Hier stand eine Liste von Hand, und sie hat `layout/reset` nicht
 * gekannt: Der erste Editor, der geprueft wurde, bekam ein FEHL fuer
 * einen Befehl, den es sehr wohl gibt. Ein Pruefer, der einen richtigen
 * Renderer beschuldigt, kostet mehr, als er einbringt -- also fragt er
 * jetzt die Stelle, die es wirklich weiss.
 */
function knownCommands() {
  const here = new URL(".", import.meta.url).pathname;
  const source = readFileSync(`${here}../custom_components/spatial_hub/websocket.py`, "utf8");
  const found = [...source.matchAll(/f?"\{DOMAIN\}\/([\w/]+)"/g)].map((hit) => hit[1]);
  if (found.length === 0) throw new Error("keine Befehle in websocket.py gefunden");
  return new Set(found);
}

function lines(code, regex) {
  const found = [];
  code.split("\n").forEach((line, index) => {
    if (new RegExp(regex.source, regex.flags.replace("g", "")).test(line)) {
      found.push(index + 1);
    }
  });
  return found;
}

const checks = [
  {
    name: "liest provider_id vom Node, nicht aus metadata",
    run: (code) => {
      const detour = lines(code, /metadata\s*[.[]\s*["']?provider_id/g);
      if (detour.length) {
        return { ok: false, note: `metadata-Umweg in Zeile ${detour.join(", ")}` };
      }
      return { ok: true, note: /\.provider_id\b/.test(code) ? "" : "erwaehnt provider_id nicht" };
    },
  },
  {
    name: "klemmt Koordinaten nicht auf 0…1",
    run: (code) => {
      // Nur, wenn im selben Ausdruck eine Koordinate steht. `Math.max(0,
      // Math.min(1, t))` auf einem Parameter *entlang* einer Wandkante
      // ist richtig, und dieser Pruefer lag darauf schon einmal falsch.
      const suspects = lines(
        code,
        /Math\.(?:min|max)\s*\(\s*[01](?![.\d])[\s\S]{0,60}?(?:position|\bpos\b|\.x\b|\.y\b)/g,
      );
      return suspects.length
        ? { ok: false, note: `Zeile ${suspects.join(", ")} -- Aussenbereiche liegen ausserhalb 0…1` }
        : { ok: true, note: "" };
    },
  },
  {
    name: "haengt die Sichtbarkeit an den Provider, nicht an die Ebene",
    run: (code) => {
      const wrong = lines(code, /(?:node|item|thing)\.layer_id\s*(?:===?|!==?)/g);
      if (wrong.length) {
        return { ok: false, note: `Zeile ${wrong.join(", ")} -- layer_id blendet nichts aus` };
      }
      if (!/layer/i.test(code)) return { ok: true, note: "kennt keine Ebenen" };
      return {
        ok: /provider_id/.test(code),
        note: /provider_id/.test(code) ? "" : "filtert Ebenen ohne provider_id",
      };
    },
  },
  {
    name: "filtert nicht gegen hidden",
    run: (code) => {
      // `hidden` ist keine Filterliste, sondern eine Quittung: Der Hub
      // hat das Ausgeblendete bereits aus `nodes` und `areas` entfernt.
      const hit = lines(code, /hidden\s*[.[]\s*["']?(?:nodes|areas)/g);
      return hit.length
        ? { ok: false, note: `Zeile ${hit.join(", ")} -- der Hub hat das schon getan` }
        : { ok: true, note: "" };
    },
  },
  {
    name: "benutzt nur Befehle, die es gibt",
    run: (code) => {
      const known = knownCommands();
      const used = [...new Set([...code.matchAll(/spatial_hub\/([\w/]+)/g)].map((m) => m[1]))];
      const unknown = used.filter((one) => !known.has(one));
      return unknown.length
        ? { ok: false, note: `erfunden: ${unknown.join(", ")}` }
        : { ok: true, note: used.join(", ") || "keine" };
    },
  },
  {
    name: "zerlegt die Kennung nicht am Doppelpunkt",
    run: (code) => {
      // `label` ist nie leer -- der Hub fuellt es. Wer die id zerlegt,
      // um an einen Namen zu kommen, baut auf einem Praefix auf, das
      // eine Domain und kein Format ist.
      const hit = lines(code, /\.split\s*\(\s*["']:["']/g);
      return hit.length
        ? { ok: false, note: `Zeile ${hit.join(", ")} -- label ist nie leer` }
        : { ok: true, note: "" };
    },
  },
  {
    name: "zwingt Provider-Symbolen eine Groesse auf",
    run: (code) => {
      if (!/icon_sets?\b/.test(code)) return { ok: true, note: "benutzt keine icon_sets" };
      // Nicht "irgendwo im Code steht width" -- das hat einen Renderer
      // mit Symbolen von vierhundert Bildpunkten durchgewinkt. Gesucht
      // wird die Groesse *an der Einsetzstelle*: Ein <svg> ohne eigene
      // Breite nimmt sich seinen ganzen Elternkasten.
      const injections = [...code.matchAll(/\.innerHTML\s*=/g)];
      const loose = [];
      for (const hit of injections) {
        const after = code.slice(hit.index, hit.index + 500);
        const before = code.slice(Math.max(0, hit.index - 200), hit.index);
        const isIcon = /icon/i.test(before) || /icon/i.test(after.slice(0, 80));
        if (!isIcon) continue;
        // Beides, nicht eines. Eine gesetzte Breite ohne Hoehe laesst
        // das Symbol in einer Richtung weiterhin den Elternkasten
        // fuellen -- und ein einzelnes `width` irgendwo in der Naehe
        // war genau der Grund, warum dieser Punkt einmal falsch
        // freigesprochen hat.
        const has = (name) =>
          new RegExp(`(?:setAttribute\\s*\\(\\s*["']|style\\.)${name}`).test(after)
          || new RegExp(`\\b${name}\\s*[:=]\\s*["']?\\d`).test(after);
        const sized = has("width") && has("height");
        if (!sized) {
          loose.push(code.slice(0, hit.index).split("\n").length);
        }
      }
      return loose.length
        ? { ok: false, note: `Zeile ${loose.join(", ")} -- Symbol ohne eigene Groesse` }
        : { ok: true, note: "" };
    },
  },
  {
    name: "kennt keine Integration beim Namen",
    run: (code) => {
      const names = ["powerline", "unifi", "shelly", "zigbee", "fritz", "tasmota", "tpms"];
      const found = names.filter((one) => new RegExp(`["'\`]?\\b${one}\\b`, "i").test(code));
      return found.length
        ? { ok: false, note: `nennt ${found.join(", ")}` }
        : { ok: true, note: "" };
    },
  },
  {
    name: "speichert kein Zugriffstoken",
    run: (code) => {
      // Die Adresse zu merken ist Bequemlichkeit. Ein langlebiges Token
      // im Speicher der Herkunft liegt dort, bis es jemand wegnimmt --
      // gesucht wird deshalb die Stelle, an der beides zusammenkommt.
      const hit = lines(code, /(?:local|session)Storage[\s\S]{0,80}?token|token[\s\S]{0,80}?(?:local|session)Storage\s*\.\s*setItem/gi);
      return hit.length
        ? { ok: false, note: `Zeile ${hit.join(", ")}` }
        : { ok: true, note: "" };
    },
  },
  {
    name: "haelt den Aussenrand nicht fuer eine Konstante",
    run: (code) => {
      // 0,28 ist der heutige Wert von `outdoor_margin`, nicht das
      // Format. Wer ihn abschreibt, zeichnet morgen falsch.
      const hard = lines(code, /0\.28\b/g);
      if (!hard.length) return { ok: true, note: "" };
      return /outdoor_margin/.test(code)
        ? { ok: true, note: `0.28 in Zeile ${hard.join(", ")}, aber als Rueckfall` }
        : { ok: false, note: `0.28 fest verdrahtet in Zeile ${hard.join(", ")}` };
    },
  },
];

let failed = 0;

for (const file of files) {
  const source = readFileSync(file, "utf8");
  const code = strip(source);
  if (files.length > 1) console.log(`\n── ${file}`);

  let open = 0;
  for (const check of checks) {
    const { ok, note } = check.run(code, source);
    if (!ok) open += 1;
    if (!ok || !quiet) {
      console.log(`${ok ? "  ok" : "FEHL"}  ${check.name}${note ? `  — ${note}` : ""}`);
    }
  }
  if (open) failed += 1;
  console.log(open === 0 ? "\nalles sauber" : `\n${open} Punkt(e) offen`);
}

process.exit(failed === 0 ? 0 : 1);
