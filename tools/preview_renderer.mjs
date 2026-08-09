/**
 * Einen fremden Renderer ansehen, ohne Home Assistant zu starten.
 *
 * Ein Beispiel, das niemand laufen sieht, ist eine Behauptung. Hier
 * bekommt es einen gefaelschten WebSocket vorgesetzt, der sich wie Home
 * Assistant verhaelt -- `auth_required`, `auth_ok`, dann das Modell aus
 * `tools/demo_house.py` -- und danach wird abfotografiert, was dabei
 * herauskommt.
 *
 * Gefaelscht ist dabei nur die Leitung. Das Modell ist echt: es kommt
 * durch den echten Hub, mit denselben Feldern, die eine Installation
 * liefert. Was hier falsch aussieht, sieht dort auch falsch aus.
 *
 *     python3 tools/demo_house.py > /tmp/m.json
 *     node tools/preview_renderer.mjs examples/chatgpt_renderer/index.html \
 *          /tmp/m.json bild.png
 */
import { chromium } from "playwright";
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const flags = process.argv.slice(2).filter((one) => one.startsWith("--"));
const [page_path, model_path, out, floor, log] =
  process.argv.slice(2).filter((one) => !one.startsWith("--"));
if (!page_path || !model_path || !out) {
  console.error(
    "usage: preview_renderer.mjs <index.html> <model.json> <out.png> [etage] [protokoll] [--drag]",
  );
  process.exit(2);
}

// `--drag` zieht ein Geraet ueber den Plan, bevor abfotografiert wird.
//
// Ohne das ist die Schreibseite unpruefbar: Ein Editor, der nie
// angefasst wird, sendet nie etwas, und ein leeres Protokoll sieht
// genauso aus wie ein fehlerfreies. Gezogen wird mit echten
// Zeigerereignissen -- nicht mit einem Haken, den ein Renderer eigens
// fuer den Prueftisch einbauen muesste.
const drag = flags.includes("--drag");

const model = JSON.parse(readFileSync(model_path, "utf8"));

// Derselbe Weg wie in `shots.mjs`: der Browser liegt hier, und ihn
// herunterladen zu wollen ist in einer abgeschotteten Umgebung genau
// der Fehlschlag, den niemand debuggen will.
const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM_PATH
    || "/opt/pw-browsers/chromium-1194/chrome-linux/chrome",
});
const page = await browser.newPage({ viewportSize: { width: 1440, height: 960 } });

// Der gefaelschte Socket wird *vor* dem Dokument eingesetzt, sonst haette
// der Renderer den echten schon in der Hand.
await page.addInitScript((payload) => {
  class FakeSocket {
    static OPEN = 1;
    constructor() {
      this.readyState = 1;
      this.listeners = {};
      // Home Assistant meldet sich zuerst, nicht der Client -- aber
      // erst, nachdem der Aufrufer seine Handler setzen konnte. `onopen`
      // gehoert dazu: wer dort sendet, sendet sonst ins Leere.
      setTimeout(() => {
        for (const fn of this.listeners.open || []) fn({ type: "open" });
        if (typeof this.onopen === "function") this.onopen({ type: "open" });
        this.emit({ type: "auth_required" });
      }, 10);
    }
    // Beide Wege, und das ist keine Bequemlichkeit.
    //
    // `addEventListener("message", …)` und `socket.onmessage = …` sind
    // dieselbe API, und beide sind ueblich. Der Prueftisch kannte nur
    // den ersten -- und hat damit einen voellig richtigen Renderer
    // abgewiesen, der den zweiten benutzte. Ein Werkzeug, das nur eine
    // von zwei gueltigen Schreibweisen versteht, misst den Renderer
    // nicht, sondern sich selbst.
    addEventListener(kind, fn) { (this.listeners[kind] ||= []).push(fn); }
    removeEventListener(kind, fn) {
      this.listeners[kind] = (this.listeners[kind] || []).filter((one) => one !== fn);
    }
    emit(message) {
      const event = { data: JSON.stringify(message), type: "message" };
      for (const fn of this.listeners.message || []) fn(event);
      if (typeof this.onmessage === "function") this.onmessage(event);
    }
    send(raw) {
      const message = JSON.parse(raw);
      if (message.type === "auth") {
        setTimeout(() => this.emit({ type: "auth_ok" }), 5);
        return;
      }
      // Mitschreiben, was der Renderer sagt -- nicht nur, was er zeigt.
      //
      // Ein Bild beweist das Lesen. Die Schreibseite hat kein Bild: ein
      // `layout/set` mit einem falschen Feld sieht auf dem Schirm genau
      // so aus wie ein richtiges, weil der gefaelschte Hub jedem Befehl
      // zustimmt. Hier landet er im Protokoll und wird danach gegen das
      // echte Schema geprueft.
      (window.__sent ||= []).push(message);
      // Jede andere Anfrage bekommt dieselbe Antwortform wie echt.
      const result = message.type === "spatial_hub/model" ? payload : null;
      setTimeout(
        () => this.emit({ id: message.id, type: "result", success: true, result }),
        5,
      );
    }
    close() { this.readyState = 3; }
  }
  window.WebSocket = FakeSocket;
}, model);

page.on("pageerror", (e) => console.error(`[pageerror] ${e.message}`));
await page.goto(pathToFileURL(page_path).href);
await page.fill("#url", "http://demo.local:8123");
await page.fill("#token", "demo-token");
await page.click("#connect");
// Gewartet wird darauf, dass wirklich etwas gezeichnet ist -- nicht
// darauf, dass ein Element "sichtbar" heisst. Eine Buehne, die unter dem
// Falz steht, ist gezeichnet und trotzdem nicht im Bild.
await page.waitForFunction(
  () => document.getElementById("scene").childElementCount > 0,
  null, { timeout: 8000 },
);
// Eine bestimmte Etage, falls genannt -- der Garten liegt nicht im Keller.
if (floor) {
  await page.click(`button[data-floor="${floor}"]`);
  await page.waitForTimeout(150);
}
// Ein Geraet auswaehlen, damit der Inspektor auf dem Bild etwas zeigt.
//
// Und wenn das nicht geht, ist das Bild trotzdem faellig. Ein Renderer,
// dessen Grundriss steht, dessen Symbol aber unter einer SVG-Flaeche
// liegt, hat einen Klickfehler -- kein Zeichenfehler. Den Prueftisch
// daran sterben zu lassen hiesse, ein fertiges Haus wegzuwerfen, weil
// eine Klinke klemmt.
const first = await page.$(".node");
if (first) {
  try {
    await first.click({ timeout: 2000 });
  } catch {
    console.error("[hinweis] .node liess sich nicht anklicken — Bild ohne Auswahl");
  }
}
// Ziehen, falls verlangt -- nach der Auswahl, weil manche Editoren erst
// beim ausgewaehlten Gegenstand einen Anfasser zeigen.
if (drag) {
  const target = await page.$(".node");
  if (!target) {
    console.error("[hinweis] kein .node zum Ziehen gefunden");
  } else {
    const box = await target.boundingBox();
    if (!box) {
      console.error("[hinweis] .node hat keine Flaeche — nichts zu ziehen");
    } else {
      const from = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      // In mehreren Schritten: ein einzelner Sprung sieht fuer viele
      // Zieh-Implementierungen wie gar keine Bewegung aus.
      for (const step of [0.25, 0.5, 0.75, 1]) {
        await page.mouse.move(from.x + 90 * step, from.y + 60 * step);
        await page.waitForTimeout(30);
      }
      await page.mouse.up();
      await page.waitForTimeout(200);
    }
  }
}

await page.waitForTimeout(200);

await page.screenshot({ path: out, fullPage: true });
console.log(out);

if (log) {
  const sent = await page.evaluate(() => window.__sent || []);
  writeFileSync(log, JSON.stringify(sent, null, 1));
  console.log(log);
}
await browser.close();
