/**
 * The renderer's decisions, without a browser.
 *
 * Everything here is about *what* gets drawn -- which nodes belong to the
 * floor you are looking at, which layer switches off which provider, where
 * an edge ends up. The pixels are CSS's problem; these are the parts that
 * can be wrong in a way nobody notices.
 *
 * Run: node --test tests/test_panel_logic.mjs
 */

import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/** Alles, was der Renderer ist, als ein Text.
 *
 *  Ein gutes Dutzend Tests sucht eine Regel oder eine Formel im Quelltext,
 *  statt sie nachzurechnen -- bei CSS geht es nicht anders. Sie haben
 *  vorher die eine Panel-Datei gelesen, und genau das ist beim Zerlegen
 *  kaputtgegangen: Die Regeln waren noch da, nur eine Datei weiter.
 *
 *  Deshalb hier alle drei zusammen. Ein Test soll pruefen, *dass* der
 *  Renderer etwas tut, nicht, in welcher Datei es steht -- sonst kostet
 *  jedes Verschieben eine Runde roter Tests, die nichts gefunden haben.
 */
const rendererSource = () =>
  ["spatial-hub-panel.js", "panel-styles.js", "panel-geometry.js",
   "panel-colour.js", "panel-markup.js"]
    .map((file) => readFileSync(
      join(here, "..", "custom_components", "spatial_hub", "www", file),
      "utf8",
    ))
    .join("\n");

// The module defines a custom element at import time; give it the two
// browser globals it touches and nothing more.
globalThis.HTMLElement = class {
  attachShadow() {
    return { append() {}, childElementCount: 0 };
  }
  addEventListener() {}
};
globalThis.customElements = { define() {} };
globalThis.window = { addEventListener() {}, removeEventListener() {},
                      confirm: () => true, prompt: () => "Fläche" };

const here = dirname(fileURLToPath(import.meta.url));
const { SpatialHubPanel, HA_COLOURS, joinsOf, drawsTheWall } = await import(
  pathToFileURL(
    join(here, "..", "custom_components", "spatial_hub", "www",
         "spatial-hub-panel.js"),
  ).href
);

/** Die reinen Bausteine direkt, ohne Panel drumherum. Genau dafuer sind
 *  sie ausgelagert: eine Kurve zu pruefen soll kein Custom Element
 *  brauchen. */
const { metresAcross, metresDeep, GRID_STEP, magnetTo, roomFits, boxOf } =
  await import(
  pathToFileURL(
    join(here, "..", "custom_components", "spatial_hub", "www",
         "panel-geometry.js"),
  ).href
);

const { planOf, facesOf, checkPlan, planarize, addCorner, addWall, emptyPlan } =
  await import(
    pathToFileURL(
      join(here, "..", "custom_components", "spatial_hub", "www",
           "panel-plan.js"),
    ).href
  );

const markup = await import(
  pathToFileURL(
    join(here, "..", "custom_components", "spatial_hub", "www",
         "panel-markup.js"),
  ).href
);

const { sparklineHtml, doorsHtml, cornerHandlesHtml, roomLabelLines,
        labelFit } = await import(
  pathToFileURL(
    join(here, "..", "custom_components", "spatial_hub", "www",
         "panel-markup.js"),
  ).href
);

const at = (x, y) => ({ x, y, z: 0 });

const node = (id, extra = {}) => ({
  id,
  label: id,
  area_id: null,
  floor_id: "eg",
  position: at(0.5, 0.5),
  state: "online",
  icon: "",
  color: "",
  entity_id: null,
  actions: [],
  metadata: {},
  ...extra,
});

const edge = (source, target, extra = {}) => ({
  id: `${source}__${target}`,
  source,
  target,
  label: "",
  value: null,
  quality: "good",
  color: "",
  width: 2,
  directed: false,
  dashed: false,
  animated: false,
  actions: [],
  metadata: {},
  ...extra,
});

const theme = (overrides = {}) => ({
  preset: "auto",
  accent: "",
  surface: "",
  ink: "",
  state_colors: { online: "", offline: "", unknown: "" },
  quality_colors: { good: "", fair: "", poor: "", unknown: "" },
  node_shape: "circle",
  node_size: 1,
  labels: "always",
  edge_style: "straight",
  room_style: "outline",
  ...overrides,
});

const model = (overrides = {}) => ({
  api_version: 1,
  hidden: { nodes: [], areas: [] },
  theme: theme(),
  custom_layers: [],
  floors: [
    { id: "eg", name: "Erdgeschoss", level: 0, icon: "" },
    { id: "og", name: "Obergeschoss", level: 1, icon: "" },
  ],
  areas: [
    { id: "wohnzimmer", name: "Wohnzimmer", floor_id: "eg",
      position: at(0.25, 0.5), size: { width: 0.4, height: 0.4 }, auto: true },
  ],
  layers: [
    { id: "a_layer", name: "A", z_index: 10, opacity: 1, visible: true,
      provider_id: "a" },
  ],
  nodes: [node("a:one"), node("a:two", { position: at(0.8, 0.2) })],
  edges: [edge("a:one", "a:two")],
  providers: [
    { id: "a", name: "A", icon: "", version: "1.0",
      capabilities: { nodes: true, edges: true, history: true, actions: true } },
  ],
  icon_sets: {},
  ...overrides,
});

/** A panel wired to a model, with no DOM behind it. */
// Most tests here are about one storey at a time. The panel now opens on
// the stacked view of the whole house, so a test that means "the detail
// view" has to say so -- pass floor:null for the stack.
function panel(data = model(), { admin = true, edit = false,
                                 what = "rooms", floor = "eg" } = {}) {
  const instance = new SpatialHubPanel();
  instance._floorId = floor === null ? "__all__" : floor;
  instance._model = data;
  instance._edit = edit;
  // Editing is two modes now. Rooms is the default, so a test that drags a
  // device says so -- the same way a user has to.
  instance._editWhat = what;
  instance._written = [];
  instance._hass = {
    user: { is_admin: admin },
    callWS: async () => ({}),
  };
  instance._setLayout = (section, key, values) => {
    instance._written.push([section, key, values]);
  };
  return instance;
}

/** A pointer event carrying only what the drag code reads. */
const pointer = (x, y, { shift = false, target = null } = {}) => ({
  clientX: x,
  clientY: y,
  shiftKey: shift,
  button: 0,
  preventDefault() {},
  composedPath: () => target || [],
});

/** A stand-in for one positioned element on the stage. */
function element(attributes = {}, offset = {}) {
  return {
    style: {},
    classList: { contains: (name) => name === attributes._class },
    offsetLeft: offset.left || 0,
    offsetTop: offset.top || 0,
    getAttribute: (name) =>
      name in attributes ? attributes[name] : null,
  };
}

const stage = () => {
  const el = element({ _class: "stage" });
  el.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1000, height: 1000 });
  return el;
};

// ── What belongs on screen ─────────────────────────────────

test("only the selected floor is drawn", () => {
  const view = panel(
    model({ nodes: [node("a:down"), node("a:up", { floor_id: "og" })] }),
  );
  assert.deepEqual(view._visibleNodes.map((n) => n.id), ["a:down"]);

  view._floorId = "og";
  assert.deepEqual(view._visibleNodes.map((n) => n.id), ["a:up"]);
});

test("a node with no floor waits in the tray, not somewhere in the rooms", () => {
  // Dropped into the plan it was the worst of both: it looked assigned,
  // and it sat on top of a grid that was measured without it.
  const view = panel(model({ nodes: [node("a:homeless", { floor_id: null })] }));
  assert.deepEqual(view._visibleNodes, [], "never drawn among the rooms");
  assert.deepEqual(view._floorlessNodes.map((n) => n.id), ["a:homeless"]);

  view._floorId = "og";
  assert.deepEqual(
    view._floorlessNodes.map((n) => n.id),
    ["a:homeless"],
    "the tray is the same on every storey -- the fix is not per floor",
  );
  assert.match(view._trayHtml(), /a:homeless/);
});

test("the tray disappears once everything has a room", () => {
  const view = panel(model());
  assert.deepEqual(view._floorlessNodes, []);
  assert.equal(view._trayHtml(), "", "an empty strip is furniture, not information");
});

test("hiding a provider empties its share of the tray too", () => {
  const data = model({ nodes: [node("a:homeless", { floor_id: null })] });
  data.layers[0].visible = false;
  assert.deepEqual(panel(data)._floorlessNodes, []);
});

test("hiding a layer hides the provider that produced it", () => {
  const data = model();
  data.layers[0].visible = false;
  const view = panel(data);
  assert.deepEqual(view._visibleNodes, []);
  assert.deepEqual(view._visibleEdges, []);
});

test("a provider is not half-hidden when only one of its layers is off", () => {
  const data = model();
  data.layers.push({ id: "a_second", name: "A2", z_index: 20, opacity: 1,
                     visible: true, provider_id: "a" });
  data.layers[0].visible = false;
  const view = panel(data);
  assert.equal(view._visibleNodes.length, 2, "nodes carry no layer of their own");
});

test("an edge whose node is not on this floor is dropped, not drawn into nowhere", () => {
  const view = panel(
    model({
      nodes: [node("a:one"), node("a:two", { floor_id: "og" })],
      edges: [edge("a:one", "a:two")],
    }),
  );
  assert.deepEqual(view._visibleEdges, []);
});

test("a node without a position is never drawn", () => {
  const view = panel(model({ nodes: [node("a:nowhere", { position: null })] }));
  assert.deepEqual(view._visibleNodes, []);
});

test("areas of other floors stay on their floor", () => {
  const data = model();
  data.areas.push({ id: "bad", name: "Bad", floor_id: "og",
                    position: at(0.5, 0.5), size: { width: 0.3, height: 0.3 } });
  const view = panel(data);
  assert.deepEqual(view._visibleAreas.map((a) => a.id), ["wohnzimmer"]);
});

test("an area belonging to no floor is not smeared across every floor", () => {
  // Caught in a browser, not here: the hub gives such areas a storey of
  // their own, and its grid was measured for that storey alone. Drawn on
  // the real floors as well, it lands on top of their rooms.
  const data = model();
  data.floors.push({ id: "_unassigned", name: "Ohne Etage", level: null,
                     unassigned: true });
  data.areas.push({ id: "keller", name: "Keller", floor_id: "_unassigned",
                    position: at(0.5, 0.5), size: { width: 0.9, height: 0.9 } });
  const view = panel(data);
  assert.deepEqual(view._visibleAreas.map((a) => a.id), ["wohnzimmer"]);
});

test("the unassigned storey shows its own areas", () => {
  const data = model();
  data.floors.push({ id: "_unassigned", name: "Ohne Etage", level: null,
                     unassigned: true });
  data.areas.push({ id: "keller", name: "Keller", floor_id: "_unassigned",
                    position: at(0.5, 0.5), size: { width: 0.9, height: 0.9 } });
  const view = panel(data);
  view._floorId = "_unassigned";
  assert.deepEqual(view._visibleAreas.map((a) => a.id), ["keller"]);
});

// ── Geometry and styling ───────────────────────────────────

/** Die Zahlen aus einem `d`-Attribut. */
const pathOf = (html) => {
  const found = /\sd="([^"]+)"/.exec(html);
  assert.ok(found, `kein Pfad in ${html}`);
  return (found[1].match(/-?[\d.]+/g) || []).map(Number);
};

test("edges are laid out in the 0..1000 viewBox the svg declares", () => {
  const view = panel();
  // Die Knoten liegen auf 500,500 und 800,200. Die Linie faengt *neben*
  // ihnen an und nicht in ihrer Mitte: ein Punkt hat einen Radius, und
  // eine Linie, die darin beginnt, verschwindet darunter -- die
  // Pfeilspitze einer gerichteten Kante gleich mit.
  const [x1, y1, x2, y2] = pathOf(view._edgeHtml(view._visibleEdges[0]));

  assert.ok(x1 > 500 && x1 < 560, `faengt bei ${x1} an statt kurz nach 500`);
  assert.ok(y1 < 500 && y1 > 440, `faengt bei ${y1} an statt kurz nach 500`);
  assert.ok(x2 < 800 && x2 > 740, `hoert bei ${x2} auf statt kurz vor 800`);
  assert.ok(y2 > 200 && y2 < 260, `hoert bei ${y2} auf statt kurz vor 200`);

  // Und beide Enden gleich weit -- sonst haengt die Linie an einem Knoten
  // und steckt im anderen.
  const head = Math.hypot(x1 - 500, y1 - 500);
  const tail = Math.hypot(x2 - 800, y2 - 200);
  assert.ok(Math.abs(head - tail) < 1, `${head} vorn, ${tail} hinten`);
});

test("zwei Kanten zwischen denselben Knoten liegen nicht aufeinander", () => {
  // Genau das versprach der alte Kommentar an der gebogenen Kante -- und
  // genau das tat sie nicht: Die Woelbung war fuer beide dieselbe, also
  // lagen sie exakt uebereinander.
  const data = model({
    edges: [edge("a:one", "a:two", { id: "hin" }),
            edge("a:one", "a:two", { id: "her" }),
            edge("a:two", "a:one", { id: "zurueck" })],
  });
  const view = panel(data);
  const lanes = geometry.lanesOf(view._visibleEdges);
  const drawn = view._visibleEdges.map((one) =>
    view._edgeHtml(one, lanes.get(one.id)));

  assert.equal(new Set(drawn.map((html) => /\sd="([^"]+)"/.exec(html)[1])).size,
    3, "drei Kanten, aber nicht drei Wege");

  // Und zwar wirklich auf verschiedenen Seiten, nicht nur mit
  // verschiedenen Zahlen. Gemessen im Bild und nicht relativ zur Kante:
  // Die Gegenrichtung laeuft andersherum, also dreht sich mit ihr auch
  // jede Seitenangabe, die sich auf ihre eigene Richtung bezieht.
  const apexOf = (html) => {
    const numbers = pathOf(html);
    if (numbers.length === 4) {
      const [x1, y1, x2, y2] = numbers;
      return { x: (x1 + x2) / 2, y: (y1 + y2) / 2 };
    }
    const [x1, y1, cx, cy, x2, y2] = numbers;
    return { x: (x1 + 2 * cx + x2) / 4, y: (y1 + 2 * cy + y2) / 4 };
  };
  const apexes = drawn.map(apexOf);
  const middle = apexes.find((_, index) => lanes.get(
    view._visibleEdges[index].id) === 0);
  assert.ok(middle, "keine Kante in der Mitte");

  const away = apexes
    .filter((point) => point !== middle)
    .map((point) => ({ x: point.x - middle.x, y: point.y - middle.y }));
  assert.equal(away.length, 2);
  const dot = away[0].x * away[1].x + away[0].y * away[1].y;
  assert.ok(dot < 0,
    `beide Bogen liegen auf derselben Seite (${JSON.stringify(away)})`);
});

test("eine lange Verbindung holt nicht masslos aus", () => {
  // Die Woelbung war ein fester Anteil der Laenge. Quer durch den
  // Grundriss lief eine Kante damit als weiter Bogen durch drei fremde
  // Zimmer, waehrend eine kurze fast gerade blieb.
  const bulge = (from, to) => {
    const path = geometry.edgePath({ from, to, curved: true });
    const [x1, y1, cx, cy, x2, y2] = (path.d.match(/-?[\d.]+/g) || []).map(Number);
    // Der Scheitel einer quadratischen Kurve liegt auf halbem Weg zum
    // Steuerpunkt.
    const apex = { x: (x1 + 2 * cx + x2) / 4, y: (y1 + 2 * cy + y2) / 4 };
    const mid = { x: (x1 + x2) / 2, y: (y1 + y2) / 2 };
    return Math.hypot(apex.x - mid.x, apex.y - mid.y);
  };

  const near = bulge({ x: 0, y: 0 }, { x: 200, y: 0 });
  const far = bulge({ x: 0, y: 0 }, { x: 4000, y: 0 });
  assert.ok(near > 5, `eine kurze Kante biegt sich gar nicht (${near})`);
  assert.ok(far <= geometry.EDGE.bowMax + 1,
    `eine lange Kante holt ${far} weit aus`);
  assert.ok(far / near < 20 * (4000 / 200) / 20,
    "die Woelbung waechst weiter linear mit der Laenge");
});

test("die Woelbung steht senkrecht auf dem Schirm, nicht im Koordinatenraum", () => {
  // Die Normale wurde in Rahmenkoordinaten gebildet. Ist die Buehne
  // breiter als hoch, steht sie damit schief auf der Linie -- und je
  // laenger die Kante, desto sichtbarer.
  const from = { x: 0, y: 0 };
  const to = { x: 400, y: 400 };
  const squash = 0.5;
  const path = geometry.edgePath({ from, to, curved: true, squash });
  const [x1, y1, cx, cy, x2, y2] = (path.d.match(/-?[\d.]+/g) || []).map(Number);

  // Auf dem Schirm gerechnet -- dort ist eine y-Einheit `squash` hoch.
  const chord = { x: x2 - x1, y: (y2 - y1) * squash };
  const out = {
    x: cx - (x1 + x2) / 2,
    y: (cy - (y1 + y2) / 2) * squash,
  };
  const dot = chord.x * out.x + chord.y * out.y;
  const size = Math.hypot(chord.x, chord.y) * Math.hypot(out.x, out.y);
  // Die Toleranz ist die Genauigkeit, mit der der Pfad geschrieben wird
  // -- eine Nachkommastelle. Schaerfer zu pruefen hiesse, die Rundung zu
  // pruefen.
  assert.ok(Math.abs(dot / size) < 1e-3,
    `die Woelbung steht ${(Math.acos(dot / size) * 180 / Math.PI).toFixed(1)}° zur Linie`);
});

test("edge colour comes from the shared quality vocabulary", () => {
  const view = panel();
  const qualities = { good: HA_COLOURS.good, fair: HA_COLOURS.fair,
                      poor: HA_COLOURS.poor };
  for (const [quality, colour] of Object.entries(qualities)) {
    const html = view._edgeHtml({ ...view._visibleEdges[0], quality });
    assert.ok(html.includes(colour), `${quality} should render as ${colour}`);
  }
});

test("a provider's own colour beats the quality default", () => {
  const view = panel();
  const html = view._edgeHtml({ ...view._visibleEdges[0], color: "#abcdef" });
  assert.match(html, /stroke="#abcdef"/);
});

test("an unknown state gets the accent colour instead of being forced offline", () => {
  const view = panel();
  const html = view._nodeHtml(node("a:x", { state: "heating" }));
  assert.match(html, /--node-color:var\(--fp-accent/);
  assert.doesNotMatch(html, /error-color/);
});

test("a provider icon set is rendered inline", () => {
  const data = model({
    icon_sets: { a: { spinner: { svg: "<svg id='mine'></svg>",
                                 default_color: "#123456" } } },
    nodes: [node("a:one", { icon: "spinner" })],
  });
  const html = panel(data)._nodeHtml(data.nodes[0]);
  assert.match(html, /<svg id='mine'>/);
  assert.match(html, /--node-color:#123456/);
});

// ── Escaping ───────────────────────────────────────────────

test("provider text cannot inject markup", () => {
  const evil = "<img src=x onerror=alert(1)>";
  const view = panel();
  const html = view._nodeHtml(node("a:one", { label: evil }));
  assert.doesNotMatch(html, /<img/);
  assert.match(html, /&lt;img/);
});

test("metadata keys and values are escaped in the popup", () => {
  const data = model();
  data.nodes[0].metadata = { "<b>k</b>": "<script>x</script>" };
  const view = panel(data);
  view._selected = { kind: "node", id: "a:one" };
  const html = view._popupHtml();
  assert.doesNotMatch(html, /<script>/);
  assert.doesNotMatch(html, /<b>k<\/b>/);
});

// ── Popup contents ─────────────────────────────────────────

test("the popup offers actions only to admins", () => {
  const data = model();
  data.nodes[0].actions = [{ id: "reboot", label: "Neustart", icon: "",
                             confirm: true }];
  const view = panel(data);
  view._selected = { kind: "node", id: "a:one" };

  assert.match(view._popupHtml(), /data-action="reboot"/);

  view._hass = { user: { is_admin: false } };
  const html = view._popupHtml();
  assert.doesNotMatch(html, /data-action="reboot"/);
  assert.match(html, /Administratorrechte/);
});

test("history is offered only where the provider says it has any", () => {
  const data = model();
  const view = panel(data);
  view._selected = { kind: "node", id: "a:one" };
  assert.match(view._popupHtml(), /data-history/);

  data.providers[0].capabilities.history = false;
  assert.doesNotMatch(view._popupHtml(), /data-history/);
});

test("auto_position is housekeeping and stays out of the popup", () => {
  const data = model();
  data.nodes[0].metadata = { auto_position: true, tx_rate: 560 };
  const view = panel(data);
  view._selected = { kind: "node", id: "a:one" };
  const html = view._popupHtml();
  assert.doesNotMatch(html, /auto.position/i);
  assert.match(html, /Tx rate/);
});

test("a selected item that vanished mid-refresh closes quietly", () => {
  const view = panel();
  view._selected = { kind: "node", id: "a:gone" };
  assert.equal(view._popupHtml(), "");
});

test("a flat history draws no misleading curve", () => {
  assert.match(sparklineHtml([{ value: 5 }]), /Zu wenig Verlauf/);
  assert.match(sparklineHtml([{ value: 1 }, { value: 2 }]), /<polyline/);
});

test("a constant series does not divide by zero", () => {
  const html = sparklineHtml([{ value: 7 }, { value: 7 }, { value: 7 }]);
  assert.doesNotMatch(html, /NaN/);
});

// ── The empty house ────────────────────────────────────────

test("the house is drawn before any provider exists", () => {
  const data = model({ providers: [], nodes: [], edges: [] });
  // Ansehen ist die Bauzeichnung, Bearbeiten die flache Buehne -- die
  // Raeume allein sind in beiden schon das Zuhause.
  assert.match(panel(data)._stageHtml(), /class="room/,
               "the areas alone are already your home");
  assert.match(panel(data, { edit: true })._stageHtml(), /class="area/,
               "and the same rooms are there to be dragged");
  assert.match(panel(data)._stageHtml(), /erscheint sie hier von selbst/,
               "and it says what comes next");
});

test("nothing at all says so instead of showing a blank rectangle", () => {
  const view = panel(model({ providers: [], nodes: [], edges: [], areas: [] }));
  assert.match(view._stageHtml(), /Noch nichts zu zeichnen/);
});

test("unplaced areas get a tray and a way back onto the plan", () => {
  const data = model();
  data.areas[0].position = null;
  data.areas[0].unplaced = true;
  const view = panel(data);
  const html = view._sidebarHtml();
  assert.match(html, /Nicht platziert/);
  assert.match(html, /data-place-area="wohnzimmer"/);
});


// ── Edit mode ──────────────────────────────────────────────

test("only an admin is offered the pencil", () => {
  assert.match(panel()._headerHtml(), /data-toggle-edit/);
  assert.doesNotMatch(panel(model(), { admin: false })._headerHtml(),
                      /data-toggle-edit/);
});

test("editing tools appear only in edit mode", () => {
  const view = panel();
  assert.doesNotMatch(view._headerHtml(), /data-floor-dialog/);
  view._edit = true;
  assert.match(view._headerHtml(), /data-floor-dialog/);
  assert.match(view._headerHtml(), /data-reset-floor/);
});

test("areas grow a grip and a hide button only while editing", () => {
  const view = panel();
  assert.doesNotMatch(view._areasHtml(), /data-resize-area/);
  view._edit = true;
  const html = view._areasHtml();
  assert.match(html, /data-resize-area="wohnzimmer"/);
  assert.match(html, /data-hide-area="wohnzimmer"/);
});

test("dragging a node writes its position once, on release", () => {
  const view = panel(model(), { edit: true, what: "icons" });
  const target = element({ "data-node": "a:one" });
  const board = stage();
  view._onPointerDown(pointer(0, 0, { target: [target, board] }));

  view._onPointerMove(pointer(300, 700));
  assert.deepEqual(view._written, [], "nothing is persisted mid-drag");
  assert.equal(target.style.left, "30%", "but it does follow the pointer");

  view._onPointerUp();
  assert.deepEqual(view._written, [
    ["nodes", "a:one", { position: { x: 0.3, y: 0.7 } }],
  ]);
});

test("dragging snaps to the grid, and Shift lets go of it", () => {
  const view = panel(model(), { edit: true, what: "icons" });
  const target = element({ "data-node": "a:one" });
  view._onPointerDown(pointer(0, 0, { target: [target, stage()] }));

  view._onPointerMove(pointer(313, 487));
  view._onPointerUp();
  assert.deepEqual(view._written[0][2].position, { x: 0.32, y: 0.48 });

  view._written = [];
  view._onPointerDown(pointer(0, 0, { target: [target, stage()] }));
  view._onPointerMove(pointer(313, 487, { shift: true }));
  view._onPointerUp();
  assert.deepEqual(view._written[0][2].position, { x: 0.313, y: 0.487 });
});

test("a drag never leaves the floor plan", () => {
  const view = panel(model(), { edit: true, what: "icons" });
  const target = element({ "data-node": "a:one" });
  view._onPointerDown(pointer(0, 0, { target: [target, stage()] }));
  view._onPointerMove(pointer(-500, 4000, { shift: true }));
  view._onPointerUp();
  assert.deepEqual(view._written[0][2].position, { x: 0, y: 1 });
});

test("dragging a wall moves that wall and leaves the opposite one alone", () => {
  const view = panel(model(), { edit: true });
  const area = element({ "data-area": "wohnzimmer" }, { left: 250, top: 500 });
  // The south-east corner: the north and west walls must not move.
  const grip = element({ "data-resize-area": "wohnzimmer",
                         "data-resize-edge": "se" });
  view._onPointerDown(pointer(0, 0, { target: [grip, area, stage()] }));

  view._onPointerMove(pointer(600, 800));
  view._onPointerUp();

  const [[section, key, values]] = view._written;
  const wall = (value) => Number(value.toFixed(4));
  assert.equal(section, "areas");
  assert.equal(key, "wohnzimmer");
  // Started as 0.4 x 0.4 centred on (0.25, 0.5): left 0.05, top 0.3.
  assert.equal(wall(values.position.x - values.size.width / 2), 0.05, "west wall stayed");
  assert.equal(wall(values.position.y - values.size.height / 2), 0.3, "north wall stayed");
  assert.equal(wall(values.position.x + values.size.width / 2), 0.6, "east wall followed");
  assert.equal(wall(values.position.y + values.size.height / 2), 0.8, "south wall followed");
});

test("a west handle widens the room to the left", () => {
  const view = panel(model(), { edit: true });
  const area = element({ "data-area": "wohnzimmer" }, { left: 250, top: 500 });
  const grip = element({ "data-resize-area": "wohnzimmer",
                         "data-resize-edge": "w" });
  view._onPointerDown(pointer(0, 0, { target: [grip, area, stage()] }));
  view._onPointerMove(pointer(0, 500));
  view._onPointerUp();

  const values = view._written[0][2];
  assert.equal(Number((values.position.x + values.size.width / 2).toFixed(4)), 0.45,
               "east wall stayed");
  assert.ok(values.size.width > 0.4, "and the room got wider");
});

test("an area cannot be resized into nothing", () => {
  const view = panel(model(), { edit: true });
  const area = element({ "data-area": "wohnzimmer" }, { left: 250, top: 500 });
  const grip = element({ "data-resize-area": "wohnzimmer" });
  view._onPointerDown(pointer(0, 0, { target: [grip, area, stage()] }));
  view._onPointerMove(pointer(0, 0));
  view._onPointerUp();
  const { width, height } = view._written[0][2].size;
  assert.ok(width > 0 && height > 0, "still grabbable afterwards");
});

test("nothing drags while not editing", () => {
  const view = panel();
  const target = element({ "data-node": "a:one" });
  view._onPointerDown(pointer(0, 0, { target: [target, stage()] }));
  assert.equal(view._drag, null);
});

test("the click that ends a drag does not open a popup", () => {
  const view = panel(model(), { edit: true });
  view._render = () => {};
  view._dragged = true;
  view._onClick(pointer(0, 0, {
    target: [element({ "data-node": "a:one" })],
  }));
  assert.equal(view._selected, null);
});

// ── Getting things back ────────────────────────────────────

test("hidden things are listed with a way back", () => {
  const view = panel(model({
    hidden: { nodes: [{ id: "a:gone", label: "Verschwunden" }],
              areas: [{ id: "keller", name: "Keller" }] },
  }));
  const html = view._sidebarHtml();
  assert.match(html, /data-show-node="a:gone"/);
  assert.match(html, /data-show-area="keller"/);
});

test("nothing hidden means no tray at all", () => {
  assert.equal(panel()._hiddenTrayHtml(), "");
});

test("un-hiding clears the override rather than writing a false", () => {
  const view = panel();
  view._render = () => {};
  view._onClick(pointer(0, 0, {
    target: [element({ "data-show-node": "a:gone" })],
  }));
  assert.deepEqual(view._written, [["nodes", "a:gone", { hidden: null }]], (
    "null restores the automatic behaviour; false would pin it"
  ));
});

// ── Sliders ────────────────────────────────────────────────

test("a slider persists on release, not on every tick", () => {
  const view = panel(model(), { edit: true });
  const slider = { value: "2", getAttribute: (n) =>
    n === "data-node-scale" ? "a:one" : null };

  view._onInput({ target: slider }, false);
  assert.deepEqual(view._written, [], "dragging a slider is not fifty writes");

  view._onInput({ target: slider }, true);
  assert.deepEqual(view._written, [["nodes", "a:one", { scale: 2 }]]);
});

test("the node edit panel shows what is stored", () => {
  const view = panel(model(), { edit: true });
  const html = view._editPanelHtml("node", "a:one",
                                   { ...view._model.nodes[0], scale: 1.5, rotation: 90 });
  assert.match(html, /value="1.5"/);
  assert.match(html, /value="90"/);
  assert.match(html, /data-hide-node="a:one"/);
});

test("an oversized background is refused before it is uploaded", () => {
  const view = panel(model(), { edit: true });
  view._render = () => {};
  view._readBackground({ size: 9 * 1024 * 1024 });
  assert.match(view._error, /zu groß/);
  assert.deepEqual(view._written, []);
});


// ── Themes ─────────────────────────────────────────────────

test("an empty theme colour means Home Assistant's own theme", () => {
  const view = panel();
  assert.match(view._stateColour("online"), /--success-color/);
  assert.match(view._qualityColour("poor"), /--error-color/);
  assert.equal(view._themeVars, "", "nothing is forced onto the page");
});

test("the hub's colours win over the built-in fallbacks", () => {
  const view = panel(model({
    theme: theme({ state_colors: { online: "#00ff00", offline: "", unknown: "" },
                   quality_colors: { good: "#abc123" } }),
  }));
  assert.equal(view._stateColour("online"), "#00ff00");
  assert.equal(view._qualityColour("good"), "#abc123");
  assert.match(view._stateColour("offline"), /--error-color/,
               "an empty one still inherits");
});

test("a provider's own colour still beats the theme", () => {
  const view = panel(model({
    theme: theme({ state_colors: { online: "#00ff00" } }),
  }));
  assert.match(view._nodeHtml(node("a:x", { color: "#123456" })),
               /--node-color:#123456/);
});

test("a themed word an integration invented is not honoured as a state", () => {
  const view = panel(model({ theme: theme({ state_colors: { online: "#00ff00" } }) }));
  assert.match(view._stateColour("heating"), /--fp-accent/,
               "unknown words fall back; they are not looked up per integration");
});

test("accent, surface and ink reach the page as variables", () => {
  const view = panel(model({
    theme: theme({ accent: "#ff0000", surface: "#111111", ink: "#eeeeee" }),
  }));
  assert.match(view._themeVars, /--fp-accent:#ff0000/);
  assert.match(view._themeVars, /--fp-surface:#111111/);
  assert.match(view._themeVars, /--fp-ink:#eeeeee/);
});

test("the theme's node size multiplies the user's own scale", () => {
  const view = panel(model({ theme: theme({ node_size: 2 }) }));
  assert.match(view._nodeHtml(node("a:x", { scale: 1.5 })), /--node-scale:3/);
});

test("shape, label and room choices reach the stage", () => {
  // Die Klassen haengen an der Buehne, und die Buehne ist der Editor.
  const view = panel(model({
    theme: theme({ node_shape: "square", labels: "hover", room_style: "filled" }),
  }), { edit: true });
  const html = view._stageHtml();
  assert.match(html, /shape-square/);
  assert.match(html, /labels-hover/);
  assert.match(html, /rooms-filled/);
});

test("gerade bleibt gerade, gebogen bekommt einen Scheitel", () => {
  const straight = panel();
  const flat = straight._edgeHtml(straight._visibleEdges[0]);
  assert.match(flat, /\sd="M [\d.-]+ [\d.-]+ L [\d.-]+ [\d.-]+"/,
    "eine einzelne gerade Kante ist eine Strecke");

  const curved = panel(model({ theme: theme({ edge_style: "curved" }) }));
  const html = curved._edgeHtml(curved._visibleEdges[0]);
  assert.match(html, /<path/);
  assert.match(html, /\sd="M [\d.-]+ [\d.-]+ Q [\d.-]+ [\d.-]+ [\d.-]+ [\d.-]+"/);
  assert.match(html, /fill="none"/, "an unfilled curve, not a blob");
});

test("both edge styles keep what a renderer must not lose", () => {
  for (const style of ["straight", "curved"]) {
    const view = panel(model({ theme: theme({ edge_style: style }) }));
    const html = view._edgeHtml({
      ...view._visibleEdges[0], dashed: true, directed: true, label: "5 Mbit",
    });
    assert.match(html, /data-edge=/, `${style}: still clickable`);
    assert.match(html, /stroke-dasharray/, `${style}: still dashed`);
    assert.match(html, /marker-end/, `${style}: still directed`);
    assert.match(html, /5 Mbit/, `${style}: still labelled`);
  }
});

test("picking a preset sends the preset alone", () => {
  const view = panel(model(), { edit: true });
  view._render = () => {};
  view._onClick(pointer(0, 0, { target: [element({ "data-preset": "neon" })] }));
  assert.deepEqual(view._written, [
    ["settings", "view", { theme: { preset: "neon" } }],
  ], "anything else would overrule what the preset decided");
});

test("tweaking one control keeps everything else on screen", () => {
  const view = panel(model({ theme: theme({ preset: "neon", node_shape: "square" }) }),
                     { edit: true });
  view._setTheme({ labels: "never" });

  const written = view._written[0][2].theme;
  assert.equal(written.labels, "never");
  assert.equal(written.preset, "neon");
  assert.equal(written.node_shape, "square", "the rest is pinned, not lost");
});

test("the palette is offered only while editing", () => {
  const view = panel();
  assert.doesNotMatch(view._headerHtml(), /data-theme-dialog/);
  view._edit = true;
  assert.match(view._headerHtml(), /data-theme-dialog/);
});

test("the dialog offers a colour per word of the vocabulary", () => {
  const view = panel(model(), { edit: true });
  const html = view._themeDialogHtml();
  for (const word of ["online", "offline", "unknown"]) {
    assert.match(html, new RegExp(`data-state-color="${word}"`));
  }
  for (const word of ["good", "fair", "poor", "unknown"]) {
    assert.match(html, new RegExp(`data-quality-color="${word}"`));
  }
  assert.match(html, /data-reset-theme/, "and a way back to the default");
});


// ── Custom layers ──────────────────────────────────────────

test("custom layers are an editing concern, not a viewing one", () => {
  const view = panel(model({ custom_layers: [{ id: "l1", name: "Lichter" }] }));
  assert.equal(view._customLayersHtml(), "");
  view._edit = true;
  assert.match(view._customLayersHtml(), /data-edit-layer="l1"/);
  assert.match(view._customLayersHtml(), /data-new-layer/);
});

test("a new layer gets an id that cannot collide with an existing one", () => {
  const view = panel(model({ custom_layers: [{ id: "l1", name: "A" }] }),
                     { edit: true });
  view._render = () => {};
  view._facets = { domains: [], labels: [], device_classes: [] };
  view._openLayerDialog(null);

  assert.ok(view._layerDialog._isNew);
  assert.notEqual(view._layerDialog.id, "l1");
});

test("editing a layer starts from a copy, so cancelling really cancels", () => {
  const stored = { id: "l1", name: "Lichter", domains: ["light"] };
  const view = panel(model({ custom_layers: [stored] }), { edit: true });
  view._render = () => {};
  view._facets = { domains: [], labels: [], device_classes: [] };
  view._openLayerDialog("l1");

  view._layerDialog.name = "Etwas anderes";
  view._layerDialog = null;

  assert.equal(stored.name, "Lichter");
});

test("a facet chip toggles rather than only adding", () => {
  const view = panel(model(), { edit: true });
  view._render = () => {};
  view._layerDialog = { id: "l1", name: "A", domains: [] };

  const chip = element({ "data-facet": "domains", "data-value": "light" });
  view._onClick(pointer(0, 0, { target: [chip] }));
  assert.deepEqual(view._layerDialog.domains, ["light"]);

  view._onClick(pointer(0, 0, { target: [chip] }));
  assert.deepEqual(view._layerDialog.domains, []);
});

test("saving writes the whole list, with the empty criteria dropped", () => {
  const view = panel(model({ custom_layers: [{ id: "other", name: "Andere" }] }),
                     { edit: true });
  view._layerDialog = {
    id: "l1", name: "Lichter", domains: ["light"], areas: [], labels: [],
    _isNew: true,
  };
  view._saveLayer();

  const [[section, key, values]] = view._written;
  assert.equal(section, "settings");
  assert.equal(key, "view");
  assert.deepEqual(values.custom_layers, [
    { id: "other", name: "Andere" },
    { id: "l1", name: "Lichter", domains: ["light"] },
  ]);
  assert.equal(view._layerDialog, null, "the dialog closes on save");
});

test("an unnamed layer still gets a name rather than an empty row", () => {
  const view = panel(model(), { edit: true });
  view._layerDialog = { id: "l1", name: "", domains: ["light"], _isNew: true };
  view._saveLayer();
  assert.equal(view._written[0][2].custom_layers[0].name, "Eigene Ebene");
});

test("editing replaces the layer instead of duplicating it", () => {
  const view = panel(model({ custom_layers: [{ id: "l1", name: "Alt" }] }),
                     { edit: true });
  view._layerDialog = { id: "l1", name: "Neu", domains: ["light"] };
  view._saveLayer();

  const written = view._written[0][2].custom_layers;
  assert.equal(written.length, 1);
  assert.equal(written[0].name, "Neu");
});

test("deleting removes only that layer", () => {
  const view = panel(model({
    custom_layers: [{ id: "l1", name: "A" }, { id: "l2", name: "B" }],
  }), { edit: true });
  view._layerDialog = { id: "l1", name: "A" };
  view._deleteLayer();

  assert.deepEqual(view._written[0][2].custom_layers, [{ id: "l2", name: "B" }]);
});

test("entity lists are typed as text and stored as a list", () => {
  const view = panel(model(), { edit: true });
  view._layerDialog = { id: "l1", name: "A" };
  view._onInput({ target: {
    value: " sensor.a , light.b ,, ",
    getAttribute: (n) => (n === "data-layer-field" ? "entities" : null),
  } }, false);

  assert.deepEqual(view._layerDialog.entities, ["sensor.a", "light.b"]);
  assert.deepEqual(view._written, [], "typing is not a round trip per keystroke");
});

test("the dialog offers the facets the house actually has", () => {
  const view = panel(model(), { edit: true });
  view._facets = {
    domains: [{ value: "light", count: 12 }],
    labels: [{ value: "security", count: 3 }],
    device_classes: [],
  };
  view._layerDialog = { id: "l1", name: "A", domains: ["light"] };
  const html = view._layerDialogHtml();

  assert.match(html, /data-value="light"/);
  assert.match(html, /data-value="security"/);
  assert.match(html, /data-facet="areas"/, "and the areas from the model");
  assert.match(html, /chip on" data-facet="domains"\s+data-value="light"/,
               "what is already selected shows as selected");
});

test("the topology checkbox survives a round trip through the dialog", () => {
  // The rule is stored, not a list -- so an option that quietly fails to
  // save reads as "the feature does not work".
  const view = panel();
  view._layerDialog = { id: "l", name: "Lichter", _isNew: true };
  view._writeCustomLayers = (layers) => (view._written = layers);

  view._onInput({
    target: { dataset: { layerToggle: "topology" }, checked: true,
              getAttribute: (name) =>
                name === "data-layer-toggle" ? "topology" : null },
  }, true);
  view._saveLayer();

  assert.equal(view._written[0].topology, true);
});

test("an unticked box is left out rather than stored as false", () => {
  const view = panel();
  view._layerDialog = { id: "l", name: "Lichter", _isNew: true };
  view._writeCustomLayers = (layers) => (view._written = layers);

  view._saveLayer();

  assert.ok(!("topology" in view._written[0]));
});

test("a word Home Assistant has no opinion about uses the hub's fallback", () => {
  // `on` and `off` are as common as online/offline and mean something
  // else. Keeping a private table here is what made every light draw in
  // the same colour whether it was on or not.
  const data = model();
  data.theme.fallback = {
    state_colors: { on: "#fbc02d", off: "#78909c" },
    quality_colors: {},
  };
  const view = panel(data);

  assert.equal(view._stateColour("on"), "#fbc02d");
  assert.equal(view._stateColour("off"), "#78909c");
});

test("the user's own colour still beats the fallback", () => {
  const data = model();
  data.theme.state_colors = { ...data.theme.state_colors, on: "#123456" };
  data.theme.fallback = { state_colors: { on: "#fbc02d" }, quality_colors: {} };
  const view = panel(data);

  assert.equal(view._stateColour("on"), "#123456");
});

test("inside Home Assistant its own theme still wins over the fallback", () => {
  // Otherwise installing the hub would start arguing with the theme the
  // user already chose, which `auto` exists to avoid.
  const data = model();
  data.theme.fallback = { state_colors: { online: "#ff0000" }, quality_colors: {} };
  const view = panel(data);

  assert.equal(view._stateColour("online"), HA_COLOURS.online);
});

// ── The house as a whole ───────────────────────────────────

test("the panel opens on the whole house, not on one storey", () => {
  const view = panel(model(), { floor: null });
  assert.equal(view._stacked, true);
});

test("a house with one storey has nothing to stack", () => {
  const data = model();
  data.floors = [data.floors[0]];
  const view = panel(data, { floor: null });
  assert.equal(view._stacked, false, "a single floor is just the floor");
});

test("an edge between two storeys is drawn, not dropped", () => {
  // The reason the stacked view exists at all. In the per-floor view such
  // an edge has no second end to attach to and is correctly discarded --
  // which meant it was invisible everywhere.
  const data = model({
    nodes: [node("a:down"), node("a:up", { floor_id: "og" })],
    edges: [edge("a:down", "a:up", { quality: "good" })],
  });
  const flat = panel(data, { floor: "eg" });
  const stacked = panel(data, { floor: null });

  assert.equal(flat._visibleEdges.length, 0);
  assert.equal(stacked._visibleEdges.length, 1);
  assert.match(stacked._stackHtml(), /class="stack-edge across/);
});

test("storeys are drawn top down, the way a section is read", () => {
  const view = panel(model(), { floor: null });
  assert.deepEqual(view._stackFloors.map((f) => f.id), ["og", "eg"]);
});

test("the same point on a higher storey is drawn higher up, and a step over", () => {
  const view = panel(model(), { floor: null });
  const upper = view._project(0, 0.5, 0.5);
  const lower = view._project(1, 0.5, 0.5);

  assert.ok(upper.y < lower.y, "the storeys would sit on top of each other");
  // Not the same x. Dead-aligned, the upper outline lands exactly on the
  // lower one and only the gap tells them apart; offset, every storey
  // shows a corner of its own and the stack reads as one building taken
  // apart rather than four drawings in a pile.
  assert.ok(lower.x > upper.x, "the storeys stand exactly above each other");
});

test("both flanks of a storey lean inwards, not both to the right", () => {
  // Dieser Test hat einmal nur die linke Wand geprueft -- und deshalb
  // einen kompletten Umbau der Projektion nicht bemerkt: von der
  // Parallelverschiebung (nach hinten rutscht alles gleich weit nach
  // rechts) zur Flucht (die Hinterkante ist schmaler). Auf der linken
  // Flanke tun beide dasselbe, naemlich nach rechts. Der Unterschied
  // steht rechts, und dort sah niemand hin.
  const view = panel(model(), { floor: null });
  const backLeft = view._project(0, 0, 0);
  const frontLeft = view._project(0, 0, 1);
  const backRight = view._project(0, 1, 0);
  const frontRight = view._project(0, 1, 1);

  assert.ok(backLeft.x > frontLeft.x, "die linke Wand weicht nach innen");
  assert.ok(backRight.x < frontRight.x, "die rechte Wand weicht nach innen");
});

test("the back edge of a storey is narrower than its front edge", () => {
  // Das ist die Perspektive in einem Satz. Bei einer Parallelverschiebung
  // waeren beide exakt gleich breit, und das Haus wirkt gekippt statt
  // gesehen: man blickt auf die eine Aussenwand von aussen und auf die
  // andere von innen, was kein Standpunkt ist, den jemand einnehmen kann.
  const view = panel(model(), { floor: null });
  const front = view._project(0, 1, 1).x - view._project(0, 0, 1).x;
  const back = view._project(0, 1, 0).x - view._project(0, 0, 0).x;

  assert.ok(back < front, "die Hinterkante ist nicht schmaler");
  assert.ok(back > front * 0.6, "so stark ist es kein Grundriss mehr");
});

test("the front edge keeps the full width, so nothing is drawn past it", () => {
  // Die Flucht zieht nach innen. Damit ist die Vorderkante die breiteste
  // Stelle der Zeichnung -- und `_stackWidth` darf keinen Zuschlag mehr
  // dafuer machen, wie sie ihn fuer die alte Verschiebung brauchte.
  const view = panel(model(), { floor: null });
  const widest = Math.max(
    ...view._stackFloors.flatMap((_floor, plane) =>
      [0, 1].flatMap((y) => [0, 1].map((x) => view._project(plane, x, y).x)),
    ),
  );
  assert.ok(widest <= view._stackWidth, "die Zeichnung laeuft aus dem Bild");
});

test("many storeys get more drawing, not less air between them", () => {
  // They used to be squeezed into a fixed 1000-unit box: six floors and
  // the spacing collapsed below a storey's own depth, so every floor was
  // drawn through the one under it. That was the porridge.
  const data = model();
  data.floors = ["a", "b", "c", "d", "e", "f"].map((id, level) => ({
    id, name: id.toUpperCase(), level, icon: "",
  }));
  const view = panel(data, { floor: null });

  const height = view._stackHeight;
  assert.ok(view._project(5, 1, 1).y <= height, "the bottom storey is off-canvas");
  assert.match(view._stackHtml(), new RegExp(
    `viewBox="0 0 ${Math.round(view._stackWidth)} ${Math.round(height)}"`));

  // Two neighbours must not interleave: the step from one storey's back
  // edge to the next one's has to clear the whole storey in between.
  // Gemessen statt geraten -- die Tiefe kommt aus dem Grundriss, und eine
  // hier hingeschriebene Zahl waere ab dem naechsten Haus falsch.
  const storey = view._project(0, 0, 1).y - view._project(0, 0, 0).y;
  const step = view._project(1, 0, 0).y - view._project(0, 0, 0).y;
  assert.ok(step > storey, `storeys ${step} apart is less than one storey deep`);

  // Und nicht mehr als ein Spalt: „zwischen den Etagen sollten maximal
  // 30 Pixel Luft sein". Eine gesprengte Axonometrie zeigt die Fuge, mit
  // der man zwei Platten auseinanderhaelt, und nicht eine leere Etage.
  assert.ok(step - storey <= 30 + 1e-6,
    `${(step - storey).toFixed(1)} Einheiten Luft zwischen zwei Etagen`);
});

test("a node on no storey at all lands in the tray, not silently missing", () => {
  const data = model({ nodes: [node("a:lost", { floor_id: null })] });
  const view = panel(data, { floor: null });

  // Not on a storey it does not belong to -- in the strip underneath,
  // which is the same answer the single-floor view gives.
  assert.doesNotMatch(view._stackHtml(), /a:lost/);
  assert.match(view._trayHtml(), /a:lost/);
});

test("„ohne Etage\" ist kein Stockwerk", () => {
  // Unten im Stapel war sie eine Aussage ueber das Haus: ein Geschoss
  // unter dem Keller, mit Bodenplatte und Aussenwand, in dem ein Zimmer
  // liegt. „Ohne Etage" heisst aber, dass niemand weiss, wo der Raum
  // hingehoert -- das ist keine Antwort darauf, wie das Haus aussieht.
  const data = model();
  data.floors = [
    { id: "eg", name: "EG", level: 0, icon: "" },
    { id: "og", name: "OG", level: 1, icon: "" },
    { id: "_unassigned", name: "Ohne Etage", level: null, unassigned: true },
  ];
  data.areas = [
    { id: "keller", name: "Keller", floor_id: "_unassigned",
      position: at(0.5, 0.5), size: { width: 0.3, height: 0.3 } },
  ];
  const view = panel(data, { floor: null });

  assert.deepEqual(view._stackFloors.map((f) => f.id), ["og", "eg"]);
  assert.doesNotMatch(view._stackHtml(), /Ohne Etage/,
    "die Etage wird trotzdem gezeichnet");

  // Aber erreichbar bleibt sie: als eigener Reiter, nicht als Stockwerk.
  assert.ok(view._floors.some((floor) => floor.id === "_unassigned"),
    "die Etage ist ganz verschwunden statt nur aus der Zeichnung");
});

test("der Platz waehrend eines Bildes aendert nichts am Bild", () => {
  // `_frame` und `_widestFloor` lesen jeden Bereich jeder Etage, und
  // `_project` fragt beide je Punkt -- an diesem Haus 1191 Aufrufe je
  // Bild. Alle liefern dasselbe, also wird es einmal gerechnet. Das darf
  // sich nur in der Zeit auswirken und in nichts sonst: `_stackBody` ist
  // dieselbe Zeichnung ohne den Platz.
  const data = model({
    floors: [
      { id: "eg", name: "Erdgeschoss", level: 0, icon: "", has_outdoor: true },
      { id: "og", name: "Obergeschoss", level: 1, icon: "" },
    ],
    areas: [
      { id: "wohnen", name: "Wohnen", floor_id: "eg",
        position: at(0.3, 0.5), size: { width: 0.4, height: 0.5 },
        doors: [{ side: 1, at: 0.5, width: 0.3 }] },
      { id: "garten", name: "Garten", floor_id: "eg", kind: "outdoor",
        position: at(0.5, 1.4), size: { width: 1.2, height: 0.6 } },
      { id: "bad", name: "Bad", floor_id: "og",
        position: at(0.3, 0.5), size: { width: 0.4, height: 0.5 } },
    ],
  });

  const view = panel(data, { floor: null });
  assert.equal(view._stackHtml(), view._stackBody());

  const single = panel(data, { floor: "eg" });
  assert.equal(single._stageHtml(), single._stageBody());
});

test("der Platz ueberlebt kein Bild -- ein gezogener Garten wirkt sofort", () => {
  // Ein Zwischenspeicher ueber die Zeit waere hier falsch: Wer den Garten
  // nach hinten zieht, aendert genau die Zahl, die dort stuende, und die
  // Zeichnung waere einen Zug hinterher.
  const data = model({
    floors: [{ id: "eg", name: "EG", level: 0, icon: "", has_outdoor: true },
             { id: "og", name: "OG", level: 1, icon: "" }],
    areas: [
      { id: "garten", name: "Garten", floor_id: "eg", kind: "outdoor",
        position: at(0.5, 1.2), size: { width: 1.0, height: 0.4 } },
    ],
  });
  const view = panel(data, { floor: null });

  const before = geometry.spanY(view._frame);
  data.areas[0].position = at(0.5, 3.0);
  const after = geometry.spanY(view._frame);

  assert.ok(after > before,
    `der Rahmen ist bei ${after} geblieben statt mitzuwachsen`);
});

test("die Geraete einer nicht gezeigten Etage landen in der Ablage", () => {
  // Sonst waeren sie genau das, was die Ablage verhindern soll: nicht auf
  // dem Plan, nicht darunter, einfach weg.
  const data = model();
  data.floors = [
    { id: "eg", name: "EG", level: 0, icon: "" },
    { id: "og", name: "OG", level: 1, icon: "" },
    { id: "_unassigned", name: "Ohne Etage", level: null, unassigned: true },
  ];
  data.nodes = [node("a:one"), node("a:lost", { floor_id: "_unassigned" })];
  const view = panel(data, { floor: null });

  assert.doesNotMatch(view._stackHtml(), /a:lost/);
  assert.match(view._trayHtml(), /a:lost/);

  // In der Einzelansicht gilt das nicht: dort ist eine andere Etage nicht
  // heimatlos, sondern woanders.
  const single = panel(data, { floor: "eg" });
  assert.doesNotMatch(single._trayHtml(), /a:lost/);
});

test("a crowded storey hides its labels until you point at one", () => {
  const data = model({
    nodes: Array.from({ length: 12 }, (_, i) => node(`a:n${i}`)),
  });
  const view = panel(data, { floor: null });

  assert.match(view._stackHtml(), /stack-node[^"]*crowded/);
});

test("a storey with a handful of nodes keeps its labels", () => {
  const data = model({ nodes: [node("a:one"), node("a:two")] });
  const view = panel(data, { floor: null });

  assert.ok(!/crowded/.test(view._stackHtml()));
});

// ── Clustering: a room with too many devices to draw separately ─────

test("a room past the threshold collapses into one badge", () => {
  const data = model({
    nodes: Array.from({ length: 5 }, (_, i) =>
      node(`a:n${i}`, { area_id: "wohnzimmer" })),
  });
  const view = panel(data);
  const { singles, clusters } = view._nodeGroups;
  assert.deepEqual(singles, []);
  assert.equal(clusters.length, 1);
  assert.equal(clusters[0].length, 5);
  assert.match(view._nodesHtml(), /class="node cluster/);
  assert.match(view._nodesHtml(), /cluster-count">5</);
});

test("a handful of devices in one room stay as separate icons", () => {
  const data = model({
    nodes: [
      node("a:one", { area_id: "wohnzimmer" }),
      node("a:two", { area_id: "wohnzimmer" }),
      node("a:three", { area_id: "wohnzimmer" }),
    ],
  });
  const view = panel(data);
  const { singles, clusters } = view._nodeGroups;
  assert.equal(singles.length, 3);
  assert.equal(clusters.length, 0);
  assert.doesNotMatch(view._nodesHtml(), /node cluster/);
});

test("devices with no room never cluster, however many there are", () => {
  const data = model({
    nodes: Array.from({ length: 6 }, (_, i) => node(`a:n${i}`, { area_id: null })),
  });
  const view = panel(data);
  assert.equal(view._nodeGroups.clusters.length, 0);
  assert.equal(view._nodeGroups.singles.length, 6);
});

test("arranging icons pulls a cluster back apart", () => {
  const data = model({
    nodes: Array.from({ length: 5 }, (_, i) =>
      node(`a:n${i}`, { area_id: "wohnzimmer" })),
  });
  const view = panel(data, { what: "icons" });
  view._edit = true;
  assert.equal(view._nodeGroups.clusters.length, 0, "a hidden device is one you cannot drag");
  assert.equal(view._nodeGroups.singles.length, 5);
});

test("searching pulls a cluster back apart too", () => {
  const data = model({
    nodes: Array.from({ length: 5 }, (_, i) =>
      node(`a:n${i}`, { area_id: "wohnzimmer", label: `Lampe ${i}` })),
  });
  const view = panel(data);
  view._search = "lampe 3";
  assert.equal(view._nodeGroups.clusters.length, 0);
});

test("opening a cluster lists every device inside it, closing it selects one", () => {
  const data = model({
    nodes: Array.from({ length: 4 }, (_, i) =>
      node(`a:n${i}`, { area_id: "wohnzimmer", label: `Ding ${i}` })),
  });
  const view = panel(data);
  const areaId = view._nodeGroups.clusters[0][0].area_id;
  view._clusterOpen = areaId;
  const html = view._nodesHtml();
  for (let i = 0; i < 4; i += 1) {
    assert.match(html, new RegExp(`Ding ${i}`));
  }
  assert.match(html, /data-close-cluster="1"/);
});

// ── Icons: what a device looks like ────────────────────────

test("a device is drawn with the icon Home Assistant gave it", () => {
  const view = panel(model({ nodes: [node("a:lamp", { icon: "mdi:lightbulb" })] }));
  const html = view._nodeHtml(view._visibleNodes[0]);
  assert.match(html, /icon="mdi:lightbulb"/);
  assert.doesNotMatch(html, /circle-medium/, "never an anonymous dot");
});

test("a provider's own icon set wins over Home Assistant's icon", () => {
  const data = model({
    nodes: [node("a:one", { icon: "mdi:lightbulb" })],
    icon_sets: { a: { "mdi:lightbulb": { svg: "<svg id='own'></svg>" } } },
  });
  assert.match(panel(data)._nodeHtml(data.nodes[0]), /id='own'/);
});

test("a node with no icon anywhere falls back to its provider's", () => {
  const data = model({ nodes: [node("a:mystery")] });
  data.providers[0].icon = "mdi:lan";
  assert.match(panel(data)._nodeHtml(data.nodes[0]), /icon="mdi:lan"/);
});

test("the house view draws the same icons as a single floor", () => {
  const view = panel(model({ nodes: [node("a:lamp", { icon: "mdi:lightbulb" })] }),
                     { floor: null });
  assert.match(view._stackHtml(), /icon="mdi:lightbulb"/);
});

// ── The garden is not a storey ─────────────────────────────

const withGarden = () =>
  model({
    floors: [
      { id: "eg", name: "Erdgeschoss", level: 0, icon: "",
        has_outdoor: true, outdoor_margin: 0.28 },
      { id: "og", name: "Obergeschoss", level: 1, icon: "" },
    ],
    areas: [
      { id: "wohnzimmer", name: "Wohnzimmer", floor_id: "eg", kind: "indoor",
        position: at(0.5, 0.5), size: { width: 0.4, height: 0.4 } },
      { id: "garten", name: "Garten", floor_id: "eg", kind: "outdoor",
        outdoor: true, position: at(0.5, 1.14), size: { width: 0.9, height: 0.22 } },
    ],
    nodes: [],
    edges: [],
  });

test("a floor with a garden is drawn through a wider window", () => {
  const view = panel(withGarden());
  const frame = view._frame;
  assert.equal(frame.min, -0.28);
  assert.equal(Number(frame.span.toFixed(4)), 1.56);
});

test("the garden sits outside the house but on the same floor", () => {
  const html = panel(withGarden())._areasHtml();
  const garden = html.match(/<div class="area[\s\S]*?data-area="garten"[\s\S]*?">/)[0];
  // 1.14 in a -0.28..1.28 window is beyond the 0..1 house, which is the
  // whole point: it surrounds the ground floor rather than stacking on it.
  assert.match(garden, /top:9[0-9.]+%/);
  assert.match(garden, /class="area outdoor /);
});

test("a floor without a garden is drawn exactly as before", () => {
  const view = panel();
  // Vier Raender, alle null: das Haus fuellt das Fenster, in beiden
  // Achsen. Der Rahmen fuehrt die Achsen seit dem Grundstueck je
  // Himmelsrichtung getrennt.
  assert.deepEqual(view._frame, { min: 0, span: 1, minY: 0, spanY: 1 });
  assert.match(view._areasHtml(), /left:25%/);
});

test("300m of garden behind the house does not put 300m in front of it", () => {
  // Gemeldet als "ich kann das Grundstueck nicht einfach nach rechts
  // erweitern, obwohl ich hinterm Haus 300m Garten habe". Der Rand war
  // eine einzige Zahl fuer alle vier Seiten: was hinten gebraucht wurde,
  // kam vorne, links und rechts genauso dazu -- und das Haus schrumpfte
  // in der Mitte eines fast leeren Bildes.
  const view = panel(model({
    floors: [{ id: "eg", name: "Erdgeschoss", level: 0, icon: "",
               has_outdoor: true, outdoor_margin: 0.28 }],
    areas: [
      { id: "wohnzimmer", name: "Wohnzimmer", floor_id: "eg", kind: "indoor",
        position: at(0.5, 0.5), size: { width: 0.4, height: 0.4 } },
      // Ein tiefer Garten hinter dem Haus, sonst nichts.
      { id: "garten", name: "Garten", floor_id: "eg", kind: "outdoor",
        outdoor: true, position: at(0.5, 2.2), size: { width: 0.9, height: 2.2 } },
    ],
  }));
  const frame = view._frame;

  // Hinten ist Platz ...
  assert.ok(frame.minY + frame.spanY > 3, "der Garten passt nicht ins Bild");
  // ... vorne, links und rechts bleibt es bei der Schuerze.
  assert.equal(frame.min, -0.28, "links wuchs mit, ohne Grund");
  assert.equal(Number(frame.span.toFixed(4)), 1.56, "rechts wuchs mit");
  assert.equal(frame.minY, -0.28, "vorne wuchs mit");
});

test("a lopsided plot leaves the rooms square", () => {
  // Sobald der Rahmen nicht mehr quadratisch ist, muss die Buehne sein
  // Seitenverhaeltnis uebernehmen -- sonst rechnen die Raeume in Prozent
  // von etwas Falschem und ein quadratisches Zimmer wird zum Rechteck.
  const data = model({
    floors: [{ id: "eg", name: "Erdgeschoss", level: 0, icon: "", aspect: 1,
               has_outdoor: true, outdoor_margin: 0.28,
               plot: [{ x: -0.28, y: -0.28 }, { x: 1.28, y: -0.28 },
                      { x: 1.28, y: 3 }, { x: -0.28, y: 3 }] }],
  });
  const view = panel(data, { edit: true });
  const frame = view._frame;
  const stage = view._stageHtml();

  const ratio = frame.span / frame.spanY;
  assert.ok(ratio < 0.6, "der Rahmen ist gar nicht schief");
  assert.match(stage, new RegExp(`aspect-ratio:${ratio.toFixed(4)}`),
               "die Buehne folgt dem Rahmen nicht");
});

test("dragging in the garden keeps the coordinates outside the house", () => {
  const view = panel(withGarden(), { edit: true });
  const area = element({ "data-area": "garten" });
  view._onPointerDown(pointer(0, 0, { target: [area, stage()] }));
  // The very bottom of a 1000px stage, in a -0.28..1.28 window.
  view._onPointerMove(pointer(500, 1000, { shift: true }));
  view._onPointerUp();
  assert.equal(view._written[0][2].position.y, 1.28);
});

// ── The sandwich, and what may appear in it ────────────────

test("an area kept out of the sandwich still shows on its own floor", () => {
  const data = withGarden();
  data.areas[1].in_sandwich = false;
  const view = panel(data, { floor: null });
  assert.deepEqual(view._visibleAreas.map((area) => area.id), ["wohnzimmer"]);

  view._floorId = "eg";
  assert.deepEqual(view._visibleAreas.map((area) => area.id),
                   ["wohnzimmer", "garten"]);
});

test("a floor kept out of the sandwich takes its nodes with it", () => {
  const data = model({ nodes: [node("a:up", { floor_id: "og" })] });
  data.floors[1].in_sandwich = false;
  const view = panel(data, { floor: null });
  assert.deepEqual(view._stackFloors.map((floor) => floor.id), ["eg"]);
  assert.deepEqual(view._visibleNodes, []);
});

// ── The camera ─────────────────────────────────────────────

test("zooming keeps the point under the cursor where it was", () => {
  const view = panel();
  view._root = { querySelector: () => null };
  view._zoomBy(2, { x: 100, y: 100 });
  assert.equal(view._view.zoom, 2);
  assert.equal(view._view.x, -100, "the anchor did not slide away");
});

test("zoom stops at the ends instead of vanishing", () => {
  const view = panel();
  view._root = { querySelector: () => null };
  for (let step = 0; step < 40; step += 1) view._zoomBy(2);
  assert.ok(view._view.zoom <= 6);
  for (let step = 0; step < 80; step += 1) view._zoomBy(0.5);
  assert.ok(view._view.zoom >= 0.4);
});

test("fit-to-screen is always the way back", () => {
  const view = panel();
  view._root = { querySelector: () => null };
  view._view = { zoom: 4, x: -800, y: 300 };
  view._fitToScreen();
  assert.deepEqual(view._view, { zoom: 1, x: 0, y: 0 });
});

test("the camera exposes its zoom so nodes can keep their screen size", () => {
  let canvasStyle = "";
  const view = panel();
  view._root = {
    querySelector(selector) {
      if (selector !== ".canvas") return null;
      return {
        style: {
          set transform(value) {
            canvasStyle = value;
          },
          setProperty(name, value) {
            canvasStyle += `;${name}:${value}`;
          },
        },
      };
    },
  };
  view._zoomBy(2, { x: 100, y: 100 });
  assert.match(canvasStyle, /--camera-zoom:2/);
});

test("node markup counter-scales with the camera", () => {
  const source = rendererSource();
  assert.match(source, /var\(--node-scale,1\) \* min\(1, 1 \/ var\(--camera-zoom,1\)\)/);
});

test("counter-scaling never makes a marker bigger than it is", () => {
  // Zoomed out to see the whole house, symmetrical counter-scaling blew
  // every label up to full size over a plan drawn at half -- twenty
  // devices came out as one smear of overlapping words.
  const view = panel(model(), { floor: null });

  view._view.zoom = 4;
  assert.equal(view._counterScale, 0.25, "zoomed in it does its job");
  view._view.zoom = 0.5;
  assert.equal(view._counterScale, 1, "zoomed out it stops, it does not invert");
  view._view.zoom = 1;
  assert.equal(view._counterScale, 1);
});

test("the stacked view scales its markers about their own anchor", () => {
  const source = rendererSource();
  // translate first, then scale: the marker grows around the spot it
  // marks instead of drifting away from it the deeper the camera goes.
  assert.match(source, /translate\(\$\{x\},\$\{y\}\) scale\(\$\{counter\}\)/);
  assert.doesNotMatch(
    source,
    /scale:calc\(1 \/ var\(--camera-zoom, 1\)\)/,
    "the CSS scale property composes the other way round, and browsers " +
      "disagree about where a group's middle is -- that was the drift",
  );
});

test("a provider's own icon is never nested raw into the drawing", () => {
  const source = rendererSource();
  // A bare <svg> with no width is a nested viewport and defaults to the
  // whole drawing -- one device covered the entire house.
  assert.doesNotMatch(source, /<g class="stack-icon"[^>]*>\$\{custom\.svg\}/);
  assert.match(source, /class="stack-icon">\$\{inner\}<\/foreignObject>/);
});

test("the canvas is not frozen onto a bitmap layer", () => {
  const source = rendererSource();
  // will-change:transform rasterises the plan once and then only stretches
  // that bitmap, which is what made the icons blurry on the way in.
  assert.doesNotMatch(source, /\.canvas \{[^}]*will-change:transform/);
});

test("the floor tabs claim the free space themselves", () => {
  const source = rendererSource();
  // "flex:1 1 auto" allein war diese Zeile einmal, und so wurde die
  // Leiste auf einem Telefon exakt null Pixel breit: sie nimmt sich
  // freien Platz, gibt aber auch ihren eigenen her, wenn keiner da ist.
  // Die Untergrenze ist die fehlende Haelfte -- und sie steht in
  // "min-width", nicht in der Basis: eine Basis darf unterschritten
  // werden, eine Mindestbreite nicht. Genau daran waren die Etagen auf
  // einem vollen, breiten Kopf trotzdem abgeschnitten.
  // Und sie nimmt sich keinen freien Platz mehr: seit der Kopf zwei
  // Zeilen hat, stehen die Etagen rechts und die Werkzeuge links. Was
  // bleibt, ist die Untergrenze -- eine Basis darf unterschritten
  // werden, eine Mindestbreite nicht.
  assert.match(source, /\.tabs \{[^}]*flex:0 1 auto/);
  assert.match(source, /\.tabs \{[^}]*min-width:min\(100%, 240px\)/);
  assert.match(source, /\.spacer \{[^}]*flex:1 1 auto/,
               "der Abstandshalter schiebt die Etagen nach rechts");
});

// ── Search ─────────────────────────────────────────────────

test("searching dims what does not match instead of hiding it", () => {
  const view = panel();
  view._search = "one";
  assert.deepEqual([...view._matches], ["a:one"]);
  assert.match(view._nodeHtml(view._model.nodes[0]), /found/);
  assert.match(view._nodeHtml(view._model.nodes[1]), /dimmed/);
  assert.equal(view._visibleNodes.length, 2, "and everything is still drawn");
});

test("no search means no opinion", () => {
  assert.equal(panel()._matches, null);
});

// ── Undo ───────────────────────────────────────────────────

test("a drag can be taken back", async () => {
  const view = panel(model(), { edit: true, what: "icons" });
  const written = [];
  view._setLayout = SpatialHubPanel.prototype._setLayout;
  view._hass.callWS = async (message) => {
    written.push([message.section, message.key, message.values]);
    return {};
  };
  view._render = () => {};

  const target = element({ "data-node": "a:one" });
  view._onPointerDown(pointer(0, 0, { target: [target, stage()] }));
  view._onPointerMove(pointer(320, 480, { shift: true }));
  view._onPointerUp();
  await Promise.resolve();
  await view._undoStep();

  assert.deepEqual(written[0][2].position, { x: 0.32, y: 0.48 });
  assert.deepEqual(written[1][2].position, { x: 0.5, y: 0.5, z: 0 },
                   "back where it was");

  await view._redoStep();
  assert.deepEqual(written[2][2].position, { x: 0.32, y: 0.48 });
});

// ── The popup ──────────────────────────────────────────────

test("the popup opens in the middle, over the plan", () => {
  const view = panel();
  view._selected = { kind: "node", id: "a:one" };
  assert.match(view._popupHtml(), /class="popup centred"/);
});

test("the popup offers every door back into Home Assistant", () => {
  const data = model({
    nodes: [node("a:one", {
      entity_id: "light.kitchen",
      device_id: "dev1",
      entities: [{ entity_id: "light.kitchen", name: "Kitchen", state: "on" }],
    })],
    edges: [],
  });
  data.providers[0].panel_url = "/powerline";
  const view = panel(data);
  view._selected = { kind: "node", id: "a:one" };
  const html = view._popupHtml();
  assert.match(html, /data-more-info="light.kitchen"/, "more-info");
  assert.match(html, /\/config\/devices\/device\/dev1/, "the device page");
  assert.match(html, /data-toggle-entities/, "its entities");
  assert.match(html, /data-settings="light.kitchen"/, "settings");
  assert.match(html, /data-navigate="\/powerline"/, "the provider's own view");
});

test("a node with nothing behind it gets no dead links", () => {
  const view = panel();
  view._selected = { kind: "node", id: "a:one" };
  const html = view._popupHtml();
  assert.doesNotMatch(html, /data-navigate/);
  assert.doesNotMatch(html, /data-toggle-entities/);
});

test("the legend starts folded away", () => {
  const view = panel();

  assert.equal(view._legendOpen, false, "the house comes first, not its index");
  const closed = view._legendHtml();
  assert.match(closed, /data-legend/, "and there is a way to open it");
  assert.equal(
    /class="dock"/.test(closed), false,
    "nothing of the legend is rendered while it is closed",
  );

  view._legendOpen = true;
  assert.match(view._legendHtml(), /class="dock"/);
});

test("clicking the legend toggle opens and closes it", () => {
  const view = panel();
  let renders = 0;
  view._render = () => { renders += 1; };
  const toggle = {
    getAttribute: (name) => (name === "data-legend" ? "" : null),
  };
  const click = { composedPath: () => [toggle] };

  view._onClick(click);
  assert.equal(view._legendOpen, true);
  view._onClick(click);
  assert.equal(view._legendOpen, false);
  assert.equal(renders, 2, "each toggle redraws once");
});

/** A panel with a viewport of a known size and a canvas of another. */
function framed(view, { viewport = 1000, canvas = 1000 } = {}) {
  view._root = {
    querySelector(selector) {
      if (selector === ".canvas") {
        return {
          offsetWidth: canvas,
          offsetHeight: canvas,
          style: { setProperty() {} },
          getBoundingClientRect: () => ({ left: 0, top: 0 }),
        };
      }
      if (selector === ".viewport") {
        return {
          clientWidth: viewport,
          clientHeight: viewport,
          getBoundingClientRect: () => ({
            left: 0, top: 0, width: viewport, height: viewport,
          }),
        };
      }
      return null;
    },
  };
  return view;
}

test("the plan cannot be shoved out of the window", () => {
  const view = framed(panel());
  view._view = { zoom: 2, x: 0, y: 0 };

  // A drag far past the left edge: the plan's right edge may not come
  // inside the viewport, so x stops at viewport - scaled = -1000.
  view._view.x = -99999;
  view._view.y = -99999;
  view._applyCamera();
  assert.equal(view._view.x, -1000);
  assert.equal(view._view.y, -1000);

  // And the other way: the plan's top-left may not leave the corner.
  view._view.x = 99999;
  view._view.y = 99999;
  view._applyCamera();
  assert.equal(view._view.x, 0);
  assert.equal(view._view.y, 0);
});

test("a plan smaller than the window is centred in it", () => {
  // Drawn at 55 % in the top-left corner of a wide monitor it looks like
  // a rendering accident -- and there is nothing the user can do, because
  // there is no direction left to drag.
  const view = framed(panel(), { viewport: 1000, canvas: 1000 });
  view._view = { zoom: 0.5, x: -400, y: 900 };
  view._applyCamera();

  assert.equal(view._view.x, 250, "half the slack on either side");
  assert.equal(view._view.y, 250);
});

test("panning within the plan is left alone", () => {
  const view = framed(panel());
  view._view = { zoom: 2, x: -250, y: -600 };
  view._applyCamera();

  assert.deepEqual(view._view, { zoom: 2, x: -250, y: -600 });
});

test("zooming out from a corner pulls the plan back into view", () => {
  // Zoom in hard, drag to the far corner, then zoom out: without a clamp
  // the plan is left stranded off-screen with nothing on the stage.
  const view = framed(panel());
  view._view = { zoom: 4, x: -3000, y: -3000 };
  view._applyCamera();
  assert.equal(view._view.x, -3000, "still legal at 4x");

  view._zoomBy(0.25);
  assert.ok(view._view.x >= -0, "back against the edge once it fits");
  assert.ok(view._view.y >= -0);
});

test("no layout yet means nothing to clamp against", () => {
  const view = framed(panel(), { viewport: 0, canvas: 0 });
  view._view = { zoom: 1, x: -5000, y: 4000 };
  view._applyCamera();

  assert.deepEqual(view._view, { zoom: 1, x: -5000, y: 4000 },
    "guessing before first paint would be worse than waiting");
});

test("the floor tabs stay on one line however many storeys there are", () => {
  // A house with a dozen floors used to wrap the header into four rows,
  // so the tabs moved under the user between one render and the next.
  const source = rendererSource();
  const tabs = source.slice(source.indexOf(".tabs {"));
  assert.match(tabs.slice(0, 240), /flex-wrap:nowrap/, "one line, always");
  assert.match(tabs.slice(0, 240), /overflow-x:auto/, "and reachable sideways");
  assert.match(tabs, /\.tab \{[^}]*white-space:nowrap/s,
    "a floor name is not broken across lines either");
});

/** Ein Reiter in einer Leiste, die sich merkt, wohin sie geschoben wird. */
const tabStrip = ({ offsetLeft, offsetWidth = 100, scrollLeft = 0,
                    clientWidth = 300 }) => {
  let calledScrollIntoView = false;
  const strip = { scrollLeft, clientWidth, scrollWidth: 900 };
  const tab = {
    offsetLeft, offsetWidth, parentElement: strip,
    scrollIntoView: () => { calledScrollIntoView = true; },
  };
  return {
    strip,
    root: { querySelector: (s) => (s === ".tab.on" ? tab : null) },
    get yanked() { return calledScrollIntoView; },
  };
};

test("the selected floor is scrolled back into view", () => {
  // Rechts draußen: die Leiste schiebt so weit, dass der Reiter gerade
  // hineinpasst -- nicht weiter.
  const right = tabStrip({ offsetLeft: 500, offsetWidth: 100, clientWidth: 300 });
  const view = panel();
  view._root = right.root;
  view._revealCurrentTab();
  assert.equal(right.strip.scrollLeft, 300, "600 breit minus 300 Fenster");

  // Links draußen: an die linke Kante des Reiters.
  const left = tabStrip({ offsetLeft: 40, scrollLeft: 200, clientWidth: 300 });
  view._root = left.root;
  view._revealCurrentTab();
  assert.equal(left.strip.scrollLeft, 40);

  // Schon sichtbar: gar nichts anfassen.
  const seen = tabStrip({ offsetLeft: 50, offsetWidth: 100, clientWidth: 300 });
  view._root = seen.root;
  view._revealCurrentTab();
  assert.equal(seen.strip.scrollLeft, 0, "kein Ruck ohne Anlass");
});

test("showing the current floor never scrolls the page", () => {
  // Das hier ist der eigentliche Fehler, nicht die Leiste.
  //
  // `scrollIntoView` schiebt *jeden* scrollbaren Vorfahren, die Seite
  // eingeschlossen. Der Aufruf lief bei jedem Render. Im Hausmodus liegt
  // die Legende unter der Falz: Man scrollte hinunter, irgendein Provider
  // meldete neue Daten, es wurde neu gezeichnet -- und die Seite sprang
  // nach oben. Ohne Klick und ohne erkennbaren Anlass, und mit jedem
  // weiteren Provider häufiger.
  const out = tabStrip({ offsetLeft: 500, offsetWidth: 100, clientWidth: 300 });
  const view = panel();
  view._root = out.root;
  view._revealCurrentTab();

  assert.equal(out.yanked, false,
    "die Leiste bewegt sich, die Seite bleibt, wo der Nutzer sie hatte");
  assert.doesNotMatch(
    rendererSource(), /scrollIntoView\(\{\s*block:/,
    "kein scrollIntoView mit block: mehr im Renderer -- das ist die Achse, "
    + "die dem Nutzer gehört",
  );
});

test("no tab strip yet is not an error", () => {
  const view = panel();
  view._root = { querySelector: () => null };
  view._revealCurrentTab();
});

// ── Layer opacity ──────────────────────────────────────────

test("turning a layer down actually fades what it drew", () => {
  // The slider wrote its value into the layout and the value came back
  // in the model, and then nothing read it -- so it did nothing at all.
  const data = model();
  data.layers[0].opacity = 0.3;
  const view = panel(data);

  assert.equal(view._providerOpacity("a:one"), 0.3);
  assert.match(view._nodeHtml(view._visibleNodes[0]), /--layer-opacity:0\.3/);
  assert.match(view._edgeHtml(view._visibleEdges[0]), /--layer-opacity:0\.3/);
});

test("a layer nobody touched stays solid", () => {
  const view = panel();
  assert.equal(view._providerOpacity("a:one"), 1);
});

test("a provider is as solid as its clearest visible layer", () => {
  // Same shape as hiding: a provider disappears when *every* layer is
  // hidden, so it fades only when every layer is turned down.
  const data = model();
  data.layers[0].opacity = 0.2;
  data.layers.push({ id: "a_second", name: "A2", z_index: 20, opacity: 0.9,
                     visible: true, provider_id: "a" });
  const view = panel(data);

  assert.equal(view._providerOpacity("a:one"), 0.9);
});

test("a hidden layer does not drag its provider's opacity down", () => {
  const data = model();
  data.layers[0].opacity = 0.9;
  data.layers.push({ id: "a_second", name: "A2", z_index: 20, opacity: 0.1,
                     visible: false, provider_id: "a" });
  const view = panel(data);

  assert.equal(view._providerOpacity("a:one"), 0.9,
    "an invisible layer has no say in how solid the visible ones are");
});

test("an item whose provider has no layers is drawn normally", () => {
  const view = panel(model({ layers: [] }));
  assert.equal(view._providerOpacity("a:one"), 1);
  assert.equal(view._providerOpacity("nobody:x"), 1);
});

test("layer opacity and the search dimming multiply", () => {
  const source = rendererSource();
  // Inline opacity would beat a class outright, so a dimmed node in a
  // faded layer has to come out fainter than either on its own.
  assert.match(source, /\.node\.dimmed \{ opacity:calc\(var\(--layer-opacity,1\) \* \.25\)/);
  assert.match(source,
    /\.stack-node\.dimmed \{ opacity:calc\(var\(--layer-opacity,1\) \* \.25\)/);
});

test("the stacked view fades with the same rule", () => {
  const data = model();
  data.layers[0].opacity = 0.4;
  const view = panel(data, { floor: null });
  const html = view._stackHtml();

  assert.match(html, /--layer-opacity:0\.4/);
});

// ── Building alignment: the other storeys' outer walls ─────

const withOutlines = () =>
  model({
    floors: [
      { id: "eg", name: "Erdgeschoss", level: 0, icon: "",
        outline: { x: 0.1, y: 0.1, width: 0.8, height: 0.8 } },
      { id: "og", name: "Obergeschoss", level: 1, icon: "",
        outline: { x: 0.2, y: 0.2, width: 0.6, height: 0.6 } },
    ],
  });

test("the other storeys' walls appear while editing a floor", () => {
  const view = panel(withOutlines(), { edit: true, floor: "eg" });

  assert.deepEqual(view._ghostFloors().map((f) => f.id), ["og"],
    "the floor being edited is not its own ghost");
  const html = view._ghostsHtml();
  assert.match(html, /class="ghost"/);
  assert.match(html, /Obergeschoss/, "a line nobody can name is not a hint");
});

test("nothing haunts the plan outside edit mode", () => {
  const view = panel(withOutlines(), { edit: false, floor: "eg" });

  assert.deepEqual(view._ghostFloors(), [],
    "clutter over a plan nobody is changing");
});

test("the stacked view needs no ghosts -- it already stacks", () => {
  const view = panel(withOutlines(), { edit: true, floor: null });

  assert.deepEqual(view._ghostFloors(), []);
});

test("a floor with no building line casts no ghost", () => {
  const data = withOutlines();
  data.floors[1].outline = null;
  const view = panel(data, { edit: true, floor: "eg" });

  assert.deepEqual(view._ghostFloors(), [],
    "a storey with only a garden has no walls to line up against");
});

test("the cloud and the homeless storey are not part of the building", () => {
  const data = withOutlines();
  data.floors.push(
    { id: "_virtual", name: "Virtuell", virtual: true,
      outline: { x: 0, y: 0, width: 1, height: 1 } },
    { id: "_unassigned", name: "Ohne Etage", unassigned: true,
      outline: { x: 0, y: 0, width: 1, height: 1 } },
  );
  const view = panel(data, { edit: true, floor: "eg" });

  assert.deepEqual(view._ghostFloors().map((f) => f.id), ["og"]);
});

test("the ghosts can be switched off, and the button knows when to appear", () => {
  const view = panel(withOutlines(), { edit: true, floor: "eg" });
  assert.equal(view._ghosts, true, "on by default: the drift is the point");
  assert.equal(view._ghostFloorCount, 1);

  view._ghosts = false;
  assert.equal(view._ghostsHtml(), "");

  // A single-storey house has nothing to line up against, so no button.
  const alone = panel(
    model({ floors: [{ id: "eg", name: "Erdgeschoss", level: 0,
                       outline: { x: 0, y: 0, width: 1, height: 1 } }] }),
    { edit: true, floor: "eg" },
  );
  assert.equal(alone._ghostFloorCount, 0);
});

test("clicking the ghost toggle flips it", () => {
  const view = panel(withOutlines(), { edit: true, floor: "eg" });
  view._render = () => {};
  const toggle = {
    getAttribute: (name) => (name === "data-toggle-ghosts" ? "" : null),
  };

  view._onClick({ composedPath: () => [toggle] });
  assert.equal(view._ghosts, false);
  view._onClick({ composedPath: () => [toggle] });
  assert.equal(view._ghosts, true);
});

test("a ghost is placed through the same window as the rooms", () => {
  // With a garden the frame widens past 0..1; a building line drawn in
  // raw percentages would sit somewhere else than the rooms it describes.
  const data = withOutlines();
  data.areas[0].kind = "outdoor";
  const view = panel(data, { edit: true, floor: "eg" });
  const frame = view._frame;
  const html = view._ghostsHtml();

  const expected = ((0.2 - frame.min) / frame.span) * 100;
  assert.match(html, new RegExp(`left:${expected}%`));
});

// ── The building around the storeys ────────────────────────

test("nothing is drawn across the storeys any more", () => {
  // Translucent walls, a roof, corner posts: each of them spanned the
  // whole picture and lay over the plan. What holds the house together
  // now is the walls of the storeys themselves.
  const html = panel(model(), { floor: null })._stackHtml();

  assert.doesNotMatch(html, /shell-wall|shell-post|shell-roof/);
  assert.match(html, /shell-face/, "but every storey has its own outer wall");
  assert.match(html, /shell-cap/, "and that wall has two sides");
});

test("the outer wall is split around the rooms", () => {
  // All four faces in front and the back wall paints over the plan; all
  // four behind and the rooms sit on a slab shaped like a house instead
  // of standing inside one.
  const html = panel(model(), { floor: null })._stackHtml();
  const plane = html.slice(html.indexOf('<g class="plane">'));

  assert.ok(plane.indexOf("shell-face") < plane.indexOf("room-wall"),
            "the back wall is behind the rooms");
  assert.ok(plane.lastIndexOf("shell-face") > plane.indexOf("room-wall"),
            "the front wall is in front of them");
});

test("a storey stands on a slab instead of being a sheet of paper", () => {
  const view = panel(model(), { floor: null });
  const html = view._stackHtml();

  // One band per edge of the outline, and it hangs *below* the storey.
  const sides = [...html.matchAll(/class="storey-side" points="([^"]+)"/g)];
  assert.equal(sides.length, 8, "four edges on each of the two storeys");
  const [x0, y0, , , , y2] = sides[0][1]
    .split(/[ ,]/)
    .map(Number);
  assert.ok(y2 > y0, "the slab hangs down, it does not float up");
  assert.equal(typeof x0, "number");
});

test("a room has standing walls, a garden does not", () => {
  const data = model({
    areas: [
      { id: "wohnen", name: "Wohnen", floor_id: "eg", kind: "indoor",
        position: { x: 0.3, y: 0.4 }, size: { width: 0.3, height: 0.3 } },
      { id: "terrasse", name: "Terrasse", floor_id: "eg", kind: "outdoor",
        position: { x: 0.8, y: 0.4 }, size: { width: 0.2, height: 0.2 } },
    ],
  });
  const view = panel(data, { floor: null });

  const room = view._roomPolygon(0, data.areas[0]);
  const terrace = view._roomPolygon(0, data.areas[1]);

  assert.equal((room.match(/room-wall/g) || []).length, 4);
  assert.doesNotMatch(terrace, /room-wall/, "a terrace is not a room with a roof off");
});

test("rooms are drawn back to front, or the storey turns inside out", () => {
  // With height, whoever is drawn last is in front. Storage order is not
  // depth order, so the sandwich has to sort.
  const data = model({
    areas: [
      { id: "vorne", name: "Vorne", floor_id: "eg", kind: "indoor",
        position: { x: 0.5, y: 0.8 }, size: { width: 0.3, height: 0.2 } },
      { id: "hinten", name: "Hinten", floor_id: "eg", kind: "indoor",
        position: { x: 0.5, y: 0.2 }, size: { width: 0.3, height: 0.2 } },
    ],
  });
  const html = panel(data, { floor: null })._stackHtml();

  assert.ok(
    html.indexOf("HINTEN") < html.indexOf("VORNE"),
    "the room at the back is painted first",
  );
});

test("a single storey is a house too", () => {
  // It used to get no body at all, because a shell around one sheet said
  // nothing that the sheet did not. Walls are not a shell -- a bungalow
  // has them.
  //
  // Aber flach: bei einem Stockwerk ist die Zeichnung ein Grundriss, und
  // dort ist die Aussenwand ein Band um das Haus und keine Flaeche, die
  // man von der Seite ansieht. Die Wand ist da, sie steht nur nicht.
  const data = model({
    floors: [{ id: "eg", name: "Erdgeschoss", level: 0, icon: "" }],
  });
  const html = panel(data, { floor: null })._stackHtml();

  assert.match(html, /shell-cap/, "a bungalow has an outer wall");
  assert.doesNotMatch(html, /shell-face/,
                      "and no standing face -- this is a plan, seen from above");
});

test("the wall is hung off the house, never off the garden", () => {
  // The apron reaches outside 0..1. A wall that followed it would put the
  // front door somewhere in the lawn.
  const view = panel(
    model({
      floors: [
        { id: "eg", name: "Erdgeschoss", level: 0, icon: "", has_outdoor: true },
        { id: "og", name: "Obergeschoss", level: 1, icon: "" },
      ],
    }),
    { floor: null },
  );
  const html = view._stackHtml();

  assert.equal((html.match(/class="shell-face"/g) || []).length, 8,
               "four faces on each of the two storeys");
  const house = view._project(0, 0, 0);
  assert.ok(html.includes(`points="${house.x},${house.y} `),
            "a face starts on the building line, not on the lawn");
});

test("only the ground floor gets grass, a balcony upstairs just gets a room", () => {
  // has_outdoor is true on both storeys -- eg for the garden, og for a
  // balcony -- but only eg is the actual ground. The balcony still has to
  // be editable and drawn as a room; it must not turn the whole first
  // floor into a second lawn.
  const data = model({
    floors: [
      { id: "eg", name: "Erdgeschoss", level: 0, icon: "",
        has_outdoor: true, outdoor_margin: 0.28, ground: true },
      { id: "og", name: "Obergeschoss", level: 1, icon: "",
        has_outdoor: true, outdoor_margin: 0.28 },
    ],
    areas: [
      { id: "garten", name: "Garten", floor_id: "eg", kind: "outdoor",
        position: at(1.15, 0.5), size: { width: 0.2, height: 0.6 } },
      { id: "balkon", name: "Balkon", floor_id: "og", kind: "outdoor",
        position: at(1.15, 0.5), size: { width: 0.2, height: 0.3 } },
    ],
  });
  const html = panel(data, { floor: null })._stackHtml();
  const planes = html.split('class="plane').slice(1);
  // Der Etagenname steht in Versalien im Rand, wie in einer
  // Schnittzeichnung -- danach wird hier gesucht.
  const eg = planes.find((plane) => plane.includes("ERDGESCHOSS"));
  const og = planes.find((plane) => plane.includes("OBERGESCHOSS"));

  assert.match(eg, /class="apron"/, "the ground floor gets the field");
  assert.doesNotMatch(og, /class="apron"/, "the storey above does not");
  assert.match(og, /BALKON/, "the balcony is still drawn as a room");
});

test("a balcony gets a railing to see over, not a wall to hide behind", () => {
  // Ein Zimmer muss mit im Modell stehen: ohne eines gaebe es ohnehin
  // keine einzige room-wall und die letzte Zusicherung waere geschenkt.
  const data = model({
    areas: [
      { id: "wohnzimmer", name: "Wohnzimmer", floor_id: "og",
        position: at(0.3, 0.5), size: { width: 0.4, height: 0.6 } },
      { id: "balkon", name: "Balkon", floor_id: "og", kind: "outdoor",
        position: at(0.85, 0.5), size: { width: 0.2, height: 0.6 } },
    ],
  });
  const html = panel(data, { floor: null })._stackHtml();

  // Der Belag steht mit in der Klasse: ein Balkon ist gepflastert, ein
  // Rasen nicht -- draussen ist nicht gleich draussen.
  assert.match(html, /class="room deck surface-\w+"/,
               "the deck floor is marked as one");
  assert.match(html, /class="deck-rail"/, "a low rail stands on it");
  assert.match(html, /class="room-wall"/, "the room next to it still has walls");
  // Vier Wandflaechen, und zwar die des Wohnzimmers: haette der Balkon
  // welche beigesteuert, stuenden hier acht.
  assert.equal((html.match(/class="room-wall"/g) || []).length, 4,
               "the balcony contributed no masonry of its own");
});

const walled = (area) =>
  ((panel(model({ areas: [area] }), { floor: null })._stackHtml()
    .match(/class="room-wall"/g)) || []).length;

const roomWith = (doors) => ({
  id: "r", name: "Raum", floor_id: "eg",
  position: at(0.5, 0.5), size: { width: 0.4, height: 0.4 }, doors,
});

test("a door is a gap in a wall, not a wall with a door drawn on it", () => {
  // Vier Wandflaechen ohne Tuer. Eine Tuer mitten in einer Wand laesst
  // links und rechts je ein Stueck stehen -- also fuenf.
  assert.equal(walled(roomWith(undefined)), 4, "no doors, four walls");
  assert.equal(walled(roomWith([{ side: 0, at: 0.5, width: 0.2 }])), 5,
               "a door in the middle leaves a wall either side");
});

test("a door at the very end of a wall leaves only one stretch", () => {
  // Am Anfang der Kante gibt es kein Stueck davor, das stehen bleiben
  // koennte -- sonst stuende dort eine Wand der Laenge null.
  assert.equal(walled(roomWith([{ side: 0, at: 0, width: 0.2 }])), 4,
               "flush with the corner, so nothing before it");
  assert.equal(walled(roomWith([{ side: 0, at: 1, width: 0.2 }])), 4,
               "and the same at the other corner");
});

test("two doors that touch are one opening, not two", () => {
  // Ueberlappende Oeffnungen duerfen kein Wandstueck negativer Laenge
  // zwischen sich erzeugen.
  assert.equal(
    walled(roomWith([
      { side: 0, at: 0.4, width: 0.2 },
      { side: 0, at: 0.5, width: 0.2 },
    ])),
    5,
    "one merged gap, so one wall either side",
  );
  // Und in verkehrter Reihenfolge dasselbe: gespeichert wird in der
  // Reihenfolge, in der jemand sie angelegt hat, und das ist keine.
  assert.equal(
    walled(roomWith([
      { id: "b", side: 0, at: 0.5, width: 0.2 },
      { id: "a", side: 0, at: 0.4, width: 0.2 },
    ])),
    5,
    "the order they were stored in must not matter",
  );
});

test("a door on a wall that does not exist is left out, not guessed", () => {
  for (const door of [
    { side: 9, at: 0.5, width: 0.2 },
    { side: -1, at: 0.5, width: 0.2 },
    { side: 1.5, at: 0.5, width: 0.2 },
    { side: 0, at: 0.5, width: 0 },
    { side: 0, at: "irgendwo", width: 0.2 },
  ]) {
    assert.equal(walled(roomWith([door])), 4,
                 `nonsense is dropped: ${JSON.stringify(door)}`);
  }
});

test("a doorway goes through the masonry, not just its outside face", () => {
  // Wand und Mauerkrone muessen dieselbe Luecke haben. Nur die Aussenseite
  // zu unterbrechen liesse eine Tuer entstehen, ueber der die Krone
  // durchlaeuft -- das waere ein Fenster, und zwar ein zugemauertes.
  const html = panel(model({ areas: [roomWith([{ side: 0, at: 0.5, width: 0.2 }])] }),
                     { floor: null })._stackHtml();
  assert.equal((html.match(/class="room-wall"/g) || []).length, 5, "wall split");
  assert.equal((html.match(/class="room-cap"/g) || []).length, 5, "crown split too");
});

test("the outer shell of the house is unaffected by a room's doors", () => {
  // wallsOf zeichnet auch die Aussenwaende. Die kennen keine Tueren und
  // duerfen von dieser Aenderung nichts merken.
  const html = panel(model({ areas: [roomWith([{ side: 0, at: 0.5, width: 0.2 }])] }),
                     { floor: null })._stackHtml();
  assert.equal((html.match(/class="shell-face"/g) || []).length, 8,
               "four faces on each of the two storeys, as before");
});

/** Der Raumdialog, offen, mit einem Raum darin. */
const withDialog = (doors) => {
  const area = { id: "r", name: "Raum", floor_id: "eg",
                 position: at(0.5, 0.5), size: { width: 0.4, height: 0.4 },
                 doors };
  const view = panel(model({ areas: [area] }));
  view._areaDialog = "r";
  return view;
};

/** Was `_setDoors` zuletzt schreiben wollte. */
const written = (view) => {
  const last = view._written[view._written.length - 1];
  return last && last[2].doors;
};

test("the dialog offers a door per wall, and only for rooms", () => {
  assert.match(withDialog()._areaDialogHtml(), /data-door-add="0"/);
  assert.match(withDialog()._areaDialogHtml(), /data-door-add="3"/);
  assert.doesNotMatch(withDialog()._areaDialogHtml(), /data-door-add="4"/,
                      "a rectangle has four walls, not five");

  // Ein Garten hat keine Waende, in die eine Luecke passen koennte.
  const garden = { id: "g", name: "Garten", floor_id: "eg", kind: "outdoor",
                   position: at(1.2, 0.5), size: { width: 0.2, height: 0.4 } };
  const view = panel(model({ areas: [garden] }));
  view._areaDialog = "g";
  assert.doesNotMatch(view._areaDialogHtml(), /data-door-add/,
                      "no doors in a garden");
});

test("adding a door puts it in the middle of the wall you picked", () => {
  const view = withDialog();
  view._onClick({ composedPath: () => [element({ "data-door-add": "2" })] });
  assert.deepEqual(written(view), [{ side: 2, at: 0.5, width: 0.2 }]);
});

test("a second door is added, not swapped for the first", () => {
  const view = withDialog([{ side: 0, at: 0.3, width: 0.2 }]);
  view._onClick({ composedPath: () => [element({ "data-door-add": "1" })] });
  assert.deepEqual(written(view), [
    { side: 0, at: 0.3, width: 0.2 },
    { side: 1, at: 0.5, width: 0.2 },
  ]);
});

test("removing a door takes out the one that was clicked", () => {
  const view = withDialog([
    { side: 0, at: 0.3, width: 0.2 },
    { side: 1, at: 0.4, width: 0.2 },
    { side: 2, at: 0.5, width: 0.2 },
  ]);
  view._onClick({ composedPath: () => [element({ "data-door-remove": "1" })] });
  assert.deepEqual(written(view), [
    { side: 0, at: 0.3, width: 0.2 },
    { side: 2, at: 0.5, width: 0.2 },
  ]);
});

test("a slider writes when it is let go, not on every pixel", () => {
  const drag = (committed) => {
    const view = withDialog([{ side: 0, at: 0.3, width: 0.2 }]);
    const input = element({ "data-door-field": "at", "data-door": "0" });
    input.value = "0.75";
    view._onInput({ composedPath: () => [input], target: input }, committed);
    return view;
  };
  assert.equal(drag(false)._written.length, 0, "still dragging, nothing saved");
  assert.deepEqual(written(drag(true)), [{ side: 0, at: 0.75, width: 0.2 }],
                   "let go, and the new position is stored");
});

test("a staircase is drawn as steps, by whatever the user called it", () => {
  const stair = (id, name, icon = "") => ({
    id, name, icon, floor_id: "eg",
    position: at(0.5, 0.5), size: { width: 0.1, height: 0.4 },
  });
  const treads = (area) =>
    ((panel(model({ areas: [area] }), { floor: null })._stackHtml()
      .match(/class="tread"/g)) || []).length;

  // Acht Striche fuer neun Stufen: die Kanten sind die Wandenden.
  assert.equal(treads(stair("t", "Treppe")), 8, "German, plainly");
  assert.equal(treads(stair("t", "Treppenhaus")), 8, "and as a compound");
  assert.equal(treads(stair("t", "Stairs")), 8, "English too");
  assert.equal(treads(stair("t", "Diele", "mdi:stairs")), 8,
               "or said with the icon rather than the name");
  assert.equal(treads(stair("t", "Wohnzimmer")), 0, "a living room is not one");
});

test("a garden called Treppe still gets no steps", () => {
  // Aussen und Virtuell haben keine Stufen -- eine Gartentreppe ist
  // Gelaende, kein Bauteil, und die Wolke schon gar nicht.
  const outside = {
    id: "gt", name: "Treppe", floor_id: "eg", kind: "outdoor",
    position: at(1.15, 0.5), size: { width: 0.1, height: 0.4 },
  };
  const html = panel(model({ areas: [outside] }), { floor: null })._stackHtml();
  assert.doesNotMatch(html, /class="tread"/, "no steps outdoors");
});

test("the lawn is not a balcony: no railing around the garden", () => {
  // Erdgeschoss-Aussenflaeche ist Grundstueck, kein Anbau. Ein Gelaender
  // um den Rasen sagt das Gegenteil von dem, was ein Garten ist.
  const data = model({
    floors: [
      { id: "eg", name: "Erdgeschoss", level: 0, icon: "", ground: true,
        has_outdoor: true, outdoor_margin: 0.28 },
    ],
    areas: [
      { id: "garten", name: "Garten", floor_id: "eg", kind: "outdoor",
        position: at(1.15, 0.5), size: { width: 0.2, height: 0.6 } },
    ],
  });
  const html = panel(data, { floor: null })._stackHtml();

  assert.doesNotMatch(html, /class="deck-rail"/, "no railing round the lawn");
  assert.doesNotMatch(html, /class="room deck"/, "and it is not a deck either");
  assert.match(html, /GARTEN/, "the garden is still drawn");
});

test("the cloud gets no walls", () => {
  // The internet has no masonry, and a homeless storey is not a storey.
  const data = model({
    floors: [
      { id: "eg", name: "Erdgeschoss", level: 0, icon: "" },
      { id: "_virtual", name: "Virtuell", level: 900, virtual: true },
    ],
  });
  const html = panel(data, { floor: null })._stackHtml();

  assert.equal((html.match(/class="shell-face"/g) || []).length, 4,
               "one real storey, one set of walls");
});

test("the walls never swallow a click meant for a device", () => {
  // Masonry is decoration here. A node under a wall must still be the
  // thing the click lands on.
  const source = rendererSource();
  assert.match(source,
    /\.room-wall, \.room-cap, \.shell-face, \.shell-cap, \.storey-side \{[\s]*pointer-events:none/);
});

test("there is no roof, in the markup or in the stylesheet", () => {
  // "lass das dach weg! das sieht schrecklich aus!" -- and it was: four
  // long lines across the top storey, the one floor people look at most.
  const view = panel(model(), { floor: null });
  assert.doesNotMatch(view._stackHtml(), /roof/i);
  assert.doesNotMatch(view._headerHtml(), /roof/i);

  const source = rendererSource();
  assert.doesNotMatch(source, /shell-roof|data-toggle-roof/);
});


test("a cloud never swallows the grip that resizes it", () => {
  const source = rendererSource();
  assert.match(source, /\.area\.virtual \.cloud \{[^}]*pointer-events:none/);
});

// ── Rooms that are not rectangles ─────────────────────────

const shaped = (points) =>
  model({
    areas: [
      { id: "wohnzimmer", name: "Wohnzimmer", floor_id: "eg",
        position: at(0.5, 0.5), size: { width: 0.4, height: 0.4 },
        shape: points, auto: false },
    ],
  });

// An L: the bottom-right quarter bitten out of the box.
const L_SHAPE = [
  { x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 0.5 },
  { x: 0.5, y: 0.5 }, { x: 0.5, y: 1 }, { x: 0, y: 1 },
];

test("an L-shaped room is drawn as an L, not as its box", () => {
  const view = panel(shaped(L_SHAPE));
  const html = view._areasHtml();

  assert.match(html, /class="area-fill"/);
  assert.match(html, /clip-path:polygon\(/);
  // The step in the wall really is in the markup, not just a class name.
  assert.match(html, /50\.00% 50\.00%/);
});

test("an ordinary room stays an ordinary box", () => {
  // No shape is not "a rectangle drawn the long way round": nothing extra
  // gets rendered at all, so nothing extra can go wrong on the floors
  // nobody has edited.
  const html = panel(model())._areasHtml();

  assert.equal(html.includes("area-fill"), false);
  assert.equal(html.includes("clip-path"), false);
});

test("a stored outline nobody can read falls back to the box", () => {
  // A plan that refuses to draw because one corner arrived as a string is
  // a worse outcome than a room that is briefly a rectangle again.
  for (const broken of [null, [], [{ x: 0, y: 0 }], "square",
                        [{ x: "a", y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }]]) {
    const html = panel(shaped(broken))._areasHtml();
    assert.equal(html.includes("clip-path"), false);
  }
});

test("the clip goes on the fill, never on the box itself", () => {
  // Clipping the box would clip its own handles away and make an
  // L-shaped room the one room nobody can edit.
  const view = panel(shaped(L_SHAPE), { edit: true });
  const html = view._areasHtml();
  const box = html.slice(0, html.indexOf("area-fill"));

  assert.equal(box.includes("clip-path"), false);
  assert.match(html, /data-resize-area/);
});

test("the house view draws the same outline the floor view does", () => {
  // The two views disagreeing about the shape of a room is the bug that
  // made a cloud a rectangle in the house view.
  const view = panel(shaped(L_SHAPE), { floor: null });
  const svg = view._roomPolygon(0, view._model.areas[0]);

  // Six corners on the polygon, not four.
  const points = svg.match(/points="([^"]+)"/)[1].trim().split(/\s+/);
  assert.equal(points.length, 6);
});

// ── Editing corners ───────────────────────────────────────

test("corner mode replaces the wall handles rather than joining them", () => {
  // Both sit in the same places and would fight over every pointer press.
  const view = panel(model(), { edit: true });
  assert.match(view._areaHandlesHtml(view._model.areas[0]), /data-resize-area/);

  view._corners = true;
  const html = view._areaHandlesHtml(view._model.areas[0]);
  assert.equal(html.includes("data-resize-area"), false);
  assert.match(html, /data-corner-area/);
});

test("a plain room already has four corners to grab", () => {
  // Nothing to drag before anything has been decided is no editor at all.
  const view = panel(model(), { edit: true });
  view._corners = true;
  const html = view._areaHandlesHtml(view._model.areas[0]);

  assert.equal((html.match(/data-corner-area/g) || []).length, 4,
               "four corners to grab");
  assert.equal((html.match(/data-corner-add/g) || []).length, 4,
               "four wall midpoints to add one with");
  assert.equal((html.match(/data-corner-drop/g) || []).length, 4,
               "and a visible × on each, because Alt+click is not a button");
});

test("removing a corner is a button, not a hidden key combination", () => {
  // Alt+click cannot be seen, cannot be guessed, and on a tablet cannot
  // be pressed at all -- three good reasons it was not the answer.
  const view = panel(model(), { edit: true });
  view._corners = true;
  const html = view._areaHandlesHtml(view._model.areas[0]);

  assert.doesNotMatch(html, /Alt\+Klick/, "the × replaced it in the tooltip");
  assert.match(html, /data-corner-drop="wohnzimmer"/);
});

test("adding a corner splits the wall it sits on", () => {
  const view = panel(model(), { edit: true });
  view._addCorner("wohnzimmer", 0);
  const [section, key, values] = view._written[0];

  assert.equal(section, "areas");
  assert.equal(key, "wohnzimmer");
  assert.equal(values.shape.length, 5);
  // Inserted *after* its wall's first corner, so the winding survives.
  assert.deepEqual(values.shape[1], { x: 0.5, y: 0 });
});

test("the last corner removed hands the room back to the wall handles", () => {
  // Below four there is nothing left to shape, and a triangle nobody
  // asked for is worse than the rectangle they started with.
  const view = panel(model(), { edit: true });
  view._dropCorner("wohnzimmer", 2);

  assert.deepEqual(view._written[0][2], { shape: null });
});

test("a room with corners to spare just loses the one", () => {
  const view = panel(shaped(L_SHAPE), { edit: true });
  view._dropCorner("wohnzimmer", 2);

  assert.equal(view._written[0][2].shape.length, 5);
});

test("undoing a corner edit restores no shape, not a rectangle", () => {
  // Clearing the shape is how a room goes back to being an ordinary box,
  // and an explicit four-corner rectangle is not the same thing.
  const view = panel(model(), { edit: true });
  assert.deepEqual(view._shapeBefore(view._model.areas[0]), { shape: null });
});

// ── The plot ──────────────────────────────────────────────

const plotted = (plot) =>
  model({
    floors: [
      { id: "eg", name: "Erdgeschoss", level: 0, icon: "", has_outdoor: true,
        plot },
      { id: "og", name: "Obergeschoss", level: 1, icon: "" },
    ],
  });

test("no plot is drawn until somebody draws one", () => {
  // Home Assistant knows rooms, and a room is inside a building. Nothing
  // in it says where the land ends, so there is nothing to derive.
  assert.equal(panel(model())._plotHtml(), "");
  assert.equal(panel(model())._plot, null);
});

test("a plot is drawn under everything on its floor", () => {
  const square = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];
  const html = panel(plotted(square))._plotHtml();

  assert.match(html, /class="plot"/);
  assert.match(html, /clip-path:polygon\(/);
});

test("the first plot reaches past the walls, into the garden", () => {
  // A plot the size of the house is a house, and says nothing.
  const view = panel(plotted(null));
  const first = view._defaultPlot();

  assert.equal(first.length, 4);
  assert.ok(first[0].x < 0, "the near corner sits outside the building");
  assert.ok(first[2].x > 1, "and the far one on the other side of it");
});

test("drawing a plot turns corner editing on with it", () => {
  // A plot nobody can reshape is a rectangle, which is not the point.
  const view = panel(plotted(null), { edit: true });
  view._togglePlot();

  assert.equal(view._written[0][0], "floors");
  assert.equal(view._corners, true);
  assert.equal(view._written[0][2].plot.length, 4);
});

test("a plot is cleared by the same button that drew it", () => {
  const square = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];
  const view = panel(plotted(square), { edit: true });
  view._togglePlot();

  assert.deepEqual(view._written[0][2], { plot: null });
});

test("a plot corner is stored in floor coordinates, not box ones", () => {
  // The plot is the one outline with nothing around it to be relative to.
  const square = [{ x: -0.2, y: -0.2 }, { x: 1.2, y: -0.2 },
                  { x: 1.2, y: 1.2 }, { x: -0.2, y: 1.2 }];
  const view = panel(plotted(square), { edit: true });
  view._addPlotCorner(0);

  assert.deepEqual(view._written[0][2].plot[1], { x: 0.5, y: -0.2 });
});

test("a plot cannot be whittled below a boundary", () => {
  const triangle = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }];
  const view = panel(plotted(triangle), { edit: true });
  view._dropPlotCorner(1);

  assert.deepEqual(view._written[0][2], { plot: null });
});

// ── Custom shapes: no Home Assistant area behind them ────────

const withShapes = (shapes) => model({ shapes });

test("no shapes on a floor that never got one", () => {
  assert.equal(panel(model())._shapesHtml(), "");
  assert.deepEqual(panel(model())._shapes, []);
});

test("a shape only shows up on the floor it was drawn on", () => {
  const data = withShapes([
    { id: "flur", floor_id: "eg", name: "Flur", color: "",
      points: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }] },
    { id: "andere", floor_id: "og", name: "Anderswo", color: "",
      points: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }] },
  ]);
  const view = panel(data);
  assert.deepEqual(view._shapes.map((s) => s.id), ["flur"]);

  view._floorId = "og";
  assert.deepEqual(view._shapes.map((s) => s.id), ["andere"]);
});

test("drawing a new shape drops straight into reshaping it", () => {
  const view = panel(model(), { edit: true });
  view._addShape();

  assert.equal(view._written[0][0], "settings");
  assert.equal(view._written[0][1], "view");
  const written = view._written[0][2].custom_shapes;
  assert.equal(written.length, 1);
  assert.equal(written[0].name, "Fläche");
  assert.equal(written[0].points.length, 4);
  assert.equal(view._shapeEdit, written[0].id);
  assert.equal(view._corners, true);
});

test("a shape is drawn as its own polygon, named and configurable", () => {
  const data = withShapes([
    { id: "flur", floor_id: "eg", name: "Flur", color: "#112233",
      points: [{ x: 0.1, y: 0.1 }, { x: 0.4, y: 0.1 }, { x: 0.4, y: 0.9 },
               { x: 0.1, y: 0.9 }] },
  ]);
  const html = panel(data)._shapesHtml();
  assert.match(html, /data-shape="flur"/);
  assert.match(html, /clip-path:polygon\(/);
  assert.match(html, /background:#112233/);
  assert.match(html, /Flur/);
});

test("reshaping is only offered while arranging rooms", () => {
  const data = withShapes([
    { id: "flur", floor_id: "eg", name: "Flur", color: "",
      points: [{ x: 0.1, y: 0.1 }, { x: 0.4, y: 0.1 }, { x: 0.4, y: 0.9 }] },
  ]);
  const view = panel(data, { edit: false });
  assert.doesNotMatch(view._shapesHtml(), /shape-config/);
});

test("a shape corner is added at the midpoint, in floor coordinates", () => {
  const data = withShapes([
    { id: "flur", floor_id: "eg", name: "Flur", color: "",
      points: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }] },
  ]);
  const view = panel(data, { edit: true });
  view._addShapeCorner("flur", 0);

  const written = view._written[0][2].custom_shapes[0];
  assert.deepEqual(written.points[1], { x: 0.5, y: 0 });
  assert.equal(written.points.length, 4);
});

test("a shape below three corners is deleted rather than left broken", () => {
  const data = withShapes([
    { id: "flur", floor_id: "eg", name: "Flur", color: "",
      points: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }] },
  ]);
  const view = panel(data, { edit: true });
  view._dropShapeCorner("flur", 1);

  assert.deepEqual(view._written[0][2].custom_shapes, []);
});

test("deleting a shape clears whatever was pointed at it", () => {
  const data = withShapes([
    { id: "flur", floor_id: "eg", name: "Flur", color: "",
      points: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }] },
  ]);
  const view = panel(data, { edit: true });
  view._shapeEdit = "flur";
  view._shapeDialog = "flur";
  view._deleteShape("flur");

  assert.equal(view._shapeEdit, null);
  assert.equal(view._shapeDialog, null);
  assert.deepEqual(view._written[0][2].custom_shapes, []);
});

test("renaming and recolouring a shape keeps its points untouched", () => {
  const points = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }];
  const data = withShapes([
    { id: "flur", floor_id: "eg", name: "Flur", color: "", points },
  ]);
  const view = panel(data, { edit: true });
  view._renameShape("flur", { name: "Diele", color: "#ff0000" });

  const written = view._written[0][2].custom_shapes[0];
  assert.equal(written.name, "Diele");
  assert.equal(written.color, "#ff0000");
  assert.deepEqual(written.points, points);
});

// ── Clouds over the roof ──────────────────────────────────

const withSky = () =>
  model({
    floors: [
      { id: "eg", name: "Erdgeschoss", level: 0, icon: "", has_outdoor: true },
      { id: "og", name: "Obergeschoss", level: 1, icon: "" },
      { id: "sky", name: "Netz", level: 9, icon: "", virtual: true },
    ],
    areas: [
      { id: "wohnzimmer", name: "Wohnzimmer", floor_id: "eg",
        position: at(0.25, 0.5), size: { width: 0.4, height: 0.4 } },
      { id: "lan", name: "LAN", floor_id: "sky", kind: "virtual",
        position: at(0.5, 0.5), size: { width: 0.3, height: 0.2 } },
    ],
  });

test("the sky is drawn first, whatever order the floors arrived in", () => {
  // A cloud plane that inherits its position from a floor list ends up
  // between two storeys, and the internet is not on the first floor.
  const view = panel(withSky(), { floor: null });

  assert.equal(view._stackFloors[0].id, "sky");
});

test("the clouds float clear of the roof without leaving a storey of nothing", () => {
  const view = panel(withSky(), { floor: null });

  assert.ok(view._project(0, 0.5, 0.5).y < view._project(1, 0.5, 0.5).y,
    "sky above the top storey");

  // Gemessen wird von Kante zu Kante, nicht von Mitte zu Mitte: eine
  // flache Wolke rueckt ihre Mitte naeher heran, ohne dass dazwischen
  // irgendetwas enger wuerde.
  const overRoof = view._project(1, 0.5, 0).y - view._project(0, 0.5, 1).y;
  const storey = view._project(1, 0.5, 1).y - view._project(1, 0.5, 0).y;

  assert.ok(overRoof > 0, "die Wolke liegt auf dem Dach");
  // Luft ja -- aber keine ganze leere Etage. Genau die war der Grund,
  // warum vom Haus im Bild kaum etwas uebrig blieb.
  assert.ok(overRoof < storey,
    `${overRoof} ueber dem Dach ist mehr als ein ganzes Stockwerk (${storey})`);
});

test("eine Wolke bleibt eine Wolke, auch auf einer flachen Ebene", () => {
  const view = panel(withSky(), { floor: null });
  const matrix = /class="stack-cloud" transform="matrix\(([^)]+)\)"/
    .exec(view._stackHtml());
  assert.ok(matrix, "keine Wolke gezeichnet");
  const [a, b, c, d] = matrix[1].split(",").map(Number);

  // Die beiden Spalten der Matrix bilden die 100x60 grosse Vorlage ab.
  // Ihr Verhaeltnis ist, wie stark die Wolke gezogen wird -- 1 waere
  // verhaeltnistreu.
  const perX = Math.hypot(a, b);
  const perY = Math.hypot(c, d);
  assert.ok(perX > 0 && perY > 0, "auf nichts zusammengefallen");

  const pulled = Math.max(perX / perY, perY / perX);
  assert.ok(pulled <= 2.5 + 1e-3,
    `um das ${pulled.toFixed(2)}-fache gezogen -- das ist ein Streifen`);

  // Und andersherum: sie darf ihren Kasten auch nutzen. Streng
  // verhaeltnistreu blieb auf der flachen Ebene eine Wolke uebrig, die
  // ein Drittel ihrer Breite einnahm und sonst nichts.
  const box = /class="stack-cloud"/.test(view._stackHtml());
  assert.ok(box, "keine Wolke im Bild");
  assert.ok(pulled > 1.2,
    `nur ${pulled.toFixed(2)}-fach -- die Wolke laesst ihren Kasten leer`);
});

test("the sky stays inside the drawing it floats in", () => {
  // Lifting the clouds without making room for them puts them off the
  // top of the canvas, where nobody scrolls.
  const view = panel(withSky(), { floor: null });

  assert.ok(view._project(0, 0.5, 0) .y > 0, "not off the top edge");
});

test("the sky plane is sky, not a storey with clouds painted on it", () => {
  const view = panel(withSky(), { floor: null });
  const html = view._stackHtml();
  const sky = html.slice(html.indexOf('class="plane virtual"'));
  const plane = sky.slice(0, sky.indexOf("</g>"));

  assert.equal(plane.includes('class="storey"'), false);
  assert.equal(plane.includes('class="apron"'), false);
});

test("a cloud gets the same room around the house that a garden does", () => {
  // Squeezed into the footprint, a cloud reads as a room on the top floor.
  const view = panel(withSky(), { floor: "sky" });

  assert.ok(view._frame.min < 0);
  assert.ok(view._frame.span > 1);
});

// ── Ein Redraw mitten im Ziehen ────────────────────────────

test("a refresh never rebuilds the plan out of a hand that is holding it", () => {
  // The reported symptom: the room stops dead after about a second and is
  // suddenly invisible until the button comes up. That second is the hub
  // pushing an update -- the redraw replaces the held element, every
  // further move writes to a node that is no longer in the document, and
  // the plan only agrees again on release.
  const view = panel(model(), { edit: true });
  let drawn = 0;
  view._renderShell = () => { drawn += 1; };
  view._root = { setAttribute() {}, innerHTML: "", querySelector: () => null,
                 style: { setProperty() {} } };
  view._fitted = true;
  view._applyCamera = () => {};
  view._revealCurrentTab = () => {};

  const target = element({ "data-area": "wohnzimmer" });
  view._onPointerDown(pointer(0, 0, { target: [target, stage()] }));
  view._render();

  assert.equal(drawn, 0, "not while a room is being dragged");

  view._onPointerMove(pointer(300, 700));
  assert.equal(target.style.left, "30%", "so the room keeps following");
});

test("what arrived during the drag is drawn the moment it ends", () => {
  // Deferred, never dropped: a plan that silently ignored an update would
  // be a worse bug than the one being fixed.
  const view = panel(model(), { edit: true });
  let drawn = 0;
  view._renderShell = () => { drawn += 1; };
  view._root = { setAttribute() {}, innerHTML: "", querySelector: () => null,
                 style: { setProperty() {} } };
  view._fitted = true;
  view._applyCamera = () => {};
  view._revealCurrentTab = () => {};

  view._onPointerDown(pointer(0, 0, {
    target: [element({ "data-area": "wohnzimmer" }), stage()],
  }));
  view._render();
  view._onPointerMove(pointer(300, 700));
  view._onPointerUp();

  assert.equal(drawn, 1, "exactly once, after the hand let go");
});

// ── Zwei Bearbeiten-Modi ───────────────────────────────────

test("rooms mode leaves the devices where they are", () => {
  const view = panel(model(), { edit: true, what: "rooms" });
  view._onPointerDown(pointer(0, 0, {
    target: [element({ "data-node": "a:one" }), stage()],
  }));

  assert.equal(view._drag, null, "a dot is not what this mode moves");
});

test("device mode leaves the walls where they are", () => {
  const view = panel(model(), { edit: true, what: "icons" });
  view._onPointerDown(pointer(0, 0, {
    target: [element({ "data-area": "wohnzimmer" }), stage()],
  }));

  assert.equal(view._drag, null, "a room is not what this mode moves");
});

test("the devices are out of the way while the rooms are being drawn", () => {
  const view = panel(model(), { edit: true, what: "rooms" });
  assert.match(view._stageHtml(), /editing-rooms/);
  const icons = panel(model(), { edit: true, what: "icons" });
  assert.match(icons._stageHtml(), /editing-icons/);
});

test("rooms mode is the one with the wall tools", () => {
  const rooms = panel(model(), { edit: true, what: "rooms" });
  assert.match(rooms._headerHtml(), /data-toggle-corners/);
  const icons = panel(model(), { edit: true, what: "icons" });
  assert.doesNotMatch(icons._headerHtml(), /data-toggle-corners/);
});

// ── Das Grundstück ist so groß wie der Garten ──────────────

test("the plot can be grown past the walls, and the view grows with it", () => {
  // Everybody's garden is a different size. A boundary that stopped at a
  // fixed apron would either hit an invisible wall or be drawn outside
  // the picture.
  const view = panel(model(), { edit: true });
  view._floor.plot = [
    { x: -0.2, y: -0.2 }, { x: 1.2, y: -0.2 },
    { x: 1.2, y: 1.2 }, { x: -0.2, y: 1.2 },
  ];
  const before = view._frame.span;

  view._scalePlot(1.5);
  const [, , values] = view._written[0];
  view._floor.plot = values.plot;

  assert.ok(values.plot.every((point) => point.x < -0.3 || point.x > 1.3),
            "every corner moved outwards");
  assert.ok(view._frame.span > before, "and the window opened up for it");
});

test("shrinking the plot is the same press the other way", () => {
  const view = panel(model(), { edit: true });
  view._floor.plot = [
    { x: -0.5, y: -0.5 }, { x: 1.5, y: -0.5 }, { x: 1.5, y: 1.5 },
  ];
  view._scalePlot(0.5);
  const [, , values] = view._written[0];

  assert.ok(Math.abs(values.plot[0].x - 0.1667) < 0.01, "halved around its middle");
});

test("a plot keeps its shape when it changes size", () => {
  const view = panel(model(), { edit: true });
  view._floor.plot = [
    { x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 0.5 }, { x: 0, y: 0.5 },
  ];
  view._scalePlot(2);
  const [, , values] = view._written[0];
  const width = values.plot[1].x - values.plot[0].x;
  const height = values.plot[2].y - values.plot[1].y;

  assert.ok(Math.abs(width / height - 2) < 0.01,
            "twice as wide as it is tall, before and after");
});

// ── Meter, für die die es genau wollen ─────────────────────

test("nothing asks for a number until somebody wants numbers", () => {
  const view = panel(model(), { edit: true });
  assert.equal(view._metersHtml(), "", "the editor works by eye");
  assert.doesNotMatch(view._areasHtml(), /area-dim/);
});

test("expert mode measures everything against one number", () => {
  const view = panel(model(), { edit: true });
  view._meters = true;
  view._floor.metres = 10;

  assert.match(view._metersHtml(), /value="10"/);
  // Every room is measured against that one number, in metres.
  assert.match(view._areasHtml(), /class="area-dim">\d+,\d × \d+,\d m</);
});

test("a house with no stated width still measures something sane", () => {
  const view = panel(model(), { edit: true });
  view._meters = true;

  assert.match(view._metersHtml(), /value="12"/, "twelve metres, not zero");
});

// ── Wie deutlich das Haus da ist ───────────────────────────

test("the house has a dial rather than a decision", () => {
  const view = panel(model(), { edit: true });
  view._model.theme = { ...view._model.theme, house_weight: 0.4 };

  assert.match(view._themeVars, /--fp-house:0\.4/);
});

test("an untouched dial forces nothing onto the page", () => {
  const view = panel(model(), { edit: true });
  assert.doesNotMatch(view._themeVars, /--fp-house/);
});

test("a stored zero cannot erase the house", () => {
  const view = panel(model(), { edit: true });
  view._model.theme = { ...view._model.theme, house_weight: 0 };

  assert.match(view._themeVars, /--fp-house:0\.2/, "clamped, not obeyed");
});

// ── Die Kopfzeile auf einem Telefon ────────────────────────

/** The panel's stylesheet, read from the source it ships. */
const styleSheet = () => {
  const source = rendererSource();
  const start = source.indexOf("const STYLES = `");
  assert.ok(start > 0, "the stylesheet moved");
  return source.slice(start, source.indexOf("`;", start));
};

test("the storey tabs can never be squeezed to nothing", () => {
  // Measured in a real browser at 390px: the tab strip was exactly 0
  // pixels wide, so the header appeared to start with the search box.
  // The storeys were not hidden -- they had no width. Everything else in
  // that row refuses to shrink, so the strip must either keep a usable
  // width or take a line of its own.
  const style = styleSheet();

  assert.match(style, /\.tabs\s*{[^}]*min-width:min\(100%, 240px\)/,
               "wide enough to hold a storey name, and not negotiable");
  assert.match(style, /\.bar \{[^}]*flex-wrap:wrap/,
               "and a bar that gives it its own line rather than crushing it");
});

test("the tab strip is the first thing in the header, wrapped or not", () => {
  const style = styleSheet();
  assert.match(style, /\.tabs\s*{[^}]*order:-1/,
               "so a wrapped header still starts with the storeys");
});

// ── Ein Bildschirm, der doppelt so hoch wie breit ist ──────

test("the legend follows the plan instead of sinking to the bottom", () => {
  // Measured on a 373×910 window: the plan ended at 485px and the legend
  // started at 866px -- 381 empty pixels in between, because `main` was
  // told to take all the leftover height and the plan sat at its top.
  const style = styleSheet();

  // Inzwischen andersherum: der Plan *soll* in den freien Platz hinein
  // wachsen -- er ist der Arbeitsplatz und nicht ein Bild darin. Die
  // Luecke zur Legende entsteht damit gar nicht erst, weil nichts mehr
  // uebrig bleibt, das dazwischen leer stehen koennte.
  assert.match(style, /\nmain \{[^}]*flex:1 1 auto/,
               "the plan takes the whole frame");
  assert.match(style, /\.viewport \{[^}]*flex:1 1 auto/,
               "und der Ausschnitt darin auch");
});

test("the frame is measured, not guessed", () => {
  const style = styleSheet();
  // "100vh" ist das Browserfenster, nicht das Panel: Home Assistants
  // Kopfzeile, die eigene Kopfzeile, Banner und Legende stehen alle noch
  // davor. Die Hoehe des Ausschnitts kommt deshalb aus "_sizeFrame".
  assert.doesNotMatch(style, /\.viewport \{[^}]*100vh/,
                      "the plan is not sized against the browser window");
  // Und der Rahmen nimmt *nicht* mehr die Form der Zeichnung an: das
  // war ein Rahmen um eine Karte, mit leerem Rand ringsherum. Die Form
  // hat die Buehne darin; der Ausschnitt hat den Platz.
  assert.doesNotMatch(style, /\.viewport \{[^}]*aspect-ratio:var\(--frame-aspect/,
                      "no letterbox around the plan");
  assert.match(style, /\.viewport \{[^}]*width:100%/,
               "the frame is as wide as there is room");
  // Eine feste Mindestbreite war auf einem Telefon im Hochformat breiter
  // als der Bildschirm: der Grundriss ragte heraus, bevor ihn jemand
  // angefasst hatte.
  assert.doesNotMatch(style, /\.canvas \{[^}]*clamp\(/,
                      "the drawing has no fixed minimum width any more");
});

/** Ein Panel in einem Fenster, mit allem, was `_sizeFrame` misst.
 *
 *  `loose` ist der gemeldete Fall: Irgendein Behaelter ueber dem Panel
 *  hat keine feste Hoehe, damit loest sich `height:100%` auf, und der
 *  Koerper ist genauso hoch wie sein Inhalt.
 */
function windowed(view, { screen = 800, plan = 1400, below = 120,
                          loose = false } = {}) {
  const style = {};
  const viewport = {
    style,
    offsetHeight: plan,
    clientWidth: 1400,
    clientHeight: plan,
    getBoundingClientRect: () => ({
      top: 100, bottom: 100 + plan, left: 0, width: 1400, height: plan,
    }),
  };
  const content = plan + below;
  const body = {
    // Ohne feste Hoehe ist der Koerper so hoch wie sein Inhalt -- und
    // damit sagt er nichts mehr darueber, wie viel Platz da ist.
    clientHeight: loose ? content : screen - 100,
    scrollHeight: content,
    getBoundingClientRect: () => ({ bottom: 100 + content }),
  };
  view._root = {
    querySelector: (selector) =>
      ({ ".viewport": viewport, ".body": body,
         main: { clientWidth: 1400 } }[selector] || null),
  };
  view._isPhone = () => false;
  const had = globalThis.window.innerHeight;
  globalThis.window.innerHeight = screen;
  view._sizeFrame();
  globalThis.window.innerHeight = had;
  return Number.parseInt(style.height, 10);
}

test("der Rahmen bleibt im Fenster, auch ohne Hoehe von oben", () => {
  // Gemeldet: „der Frame, in dem der Renderer läuft, ist einfach viel zu
  // groß, nur die Breite passt, aber die Legende ist immer aus dem Bild;
  // man muss runterscrollen, aber runterscrollen ist reinzoomen."
  //
  // Der Koerper wurde gemessen, und das setzt voraus, dass er eine Hoehe
  // *hat*. Loest sich die Kette aus `height:100%` irgendwo darueber auf,
  // ist er so hoch wie sein Inhalt: `scrollHeight` gleich `clientHeight`,
  // und die Rechnung ergibt genau die Hoehe, die der Ausschnitt schon
  // hatte. Ein Festpunkt, der sich selbst bestaetigt.
  const loose = windowed(panel(), { screen: 800, plan: 1400, loose: true });
  assert.ok(loose <= 800, `${loose}px hoch in einem 800px hohen Fenster`);

  // Und die Legende steht darunter, also muss sie auch noch hineinpassen.
  assert.ok(loose <= 800 - 120,
    `${loose}px lassen der Legende keine 120px`);

  // Im gesunden Fall aendert sich nichts: Dort sagt der Koerper dasselbe,
  // und das Fenster ist nur die zweite Meinung.
  const sound = windowed(panel(), { screen: 800, plan: 560, loose: false });
  assert.equal(sound, 580, "der gemessene Koerper entscheidet weiterhin");

  // Und die Hoehe ist ein Deckel, kein Vorschlag: der Ausschnitt steht
  // mit `flex:1 1 auto` in einer Spalte, die selbst waechst -- ohne
  // `max-height` schoebe freier Platz im Elter ihn wieder hinaus.
  assert.match(styleSheet(), /\.viewport \{[^}]*flex:1 1 auto/);
  const style = {};
  seenStyle(panel(), style);
  assert.equal(style.maxHeight, style.height,
    "die gemessene Hoehe steht nicht als Deckel da");
});

/** Die Stile, die `_sizeFrame` wirklich setzt. */
function seenStyle(view, style) {
  const viewport = {
    style,
    offsetHeight: 1400,
    getBoundingClientRect: () => ({ top: 100, bottom: 1500 }),
  };
  view._root = {
    querySelector: (selector) =>
      ({ ".viewport": viewport,
         ".body": { clientHeight: 1520, scrollHeight: 1520,
                    getBoundingClientRect: () => ({ bottom: 1620 }) },
         main: { clientWidth: 1400 } }[selector] || null),
  };
  view._isPhone = () => false;
  const had = globalThis.window.innerHeight;
  globalThis.window.innerHeight = 800;
  view._sizeFrame();
  globalThis.window.innerHeight = had;
}

test("both views hand their shape to the frame", () => {
  assert.match(panel()._stageHtml(), /--frame-aspect:[0-9.]+/,
               "a single storey");
  const house = panel(model(), { floor: null });
  assert.equal(house._stacked, true);
  assert.match(house._stageHtml(), /--frame-aspect:[0-9.]+/,
               "the whole house");
});

test("a new frame re-fits a camera nobody has touched", () => {
  const view = framed(panel(), { viewport: 400, canvas: 1000 });
  view._model = view._model || { areas: [], providers: [] };
  view._onFrameResize();
  const fitted = view._view.zoom;
  assert.ok(fitted < 1, "the plan is fitted into the smaller frame");

  // Wer selbst gezoomt hat, behaelt seinen Ausschnitt.
  view._zoomBy(2, null);
  const chosen = view._view.zoom;
  view._onFrameResize();
  assert.equal(view._view.zoom, chosen, "a hand-set camera survives a resize");
});

const screen = (innerWidth, innerHeight) => ({
  addEventListener() {}, removeEventListener() {}, confirm: () => true,
  innerWidth, innerHeight,
});

/** Baut ein Panel so, als stuende es auf diesem Bildschirm. */
const onScreen = (width, height, build = (view) => view) => {
  const previous = globalThis.window;
  try {
    globalThis.window = screen(width, height);
    return build(new SpatialHubPanel());
  } finally {
    globalThis.window = previous;
  }
};

test("a tall screen opens the legend rather than leaving half of it empty", () => {
  // A square plan on a tall narrow window can only be as wide as the
  // window, so the lower half is going spare. Filling it with the layers
  // and the providers beats filling it with nothing.
  //
  // Nicht auf dem Telefon: dort fuellt der Plan seit dem Vollbild den
  // ganzen Schirm, und die Legende liegt als Blatt darueber. Offen zu
  // starten hiesse da, ein Stueck Haus zuzudecken, bevor es jemand
  // gesehen hat.
  assert.equal(onScreen(800, 1600, (view) => view._legendOpen), true,
               "a tall tablet has room under the plan");
  assert.equal(onScreen(1400, 900, (view) => view._legendOpen), false,
               "on a normal screen the house still comes first");
  assert.equal(onScreen(373, 910, (view) => view._legendOpen), false,
               "on a phone the plan gets the screen");
});

// ── Vollbild auf dem Telefon ──────────────────────────────

test("a phone starts without any bars, a monitor keeps them", () => {
  assert.equal(onScreen(373, 910, (view) => view._bars), false);
  assert.equal(onScreen(1400, 900, (view) => view._bars), true);
  // Ein Panel neben offener Seitenleiste ist genauso schmal wie ein
  // Telefon und hat dasselbe Platzproblem -- die Breite entscheidet,
  // nicht das Geraet.
  assert.equal(onScreen(720, 900, (view) => view._bars), false);
});

test("the phone's only bar is the button that brings the bars back", () => {
  onScreen(373, 910, (view) => {
    assert.match(view._barsButtonHtml(), /data-bars/);
    assert.match(view._shellClasses(), /\bphone\b/);
    assert.match(view._shellClasses(), /\bbare\b/,
                 "no bars means the shell says so, and the stylesheet listens");

    view._bars = true;
    assert.doesNotMatch(view._shellClasses(), /\bbare\b/);
  });

  // Auf dem Monitor gibt es den Knopf nicht: dort sind die Leisten das
  // Werkzeug und kein Platzproblem.
  assert.equal(onScreen(1400, 900, (v) => v._barsButtonHtml()), "");
});

test("the plan gets the whole phone, not a card with margins around it", () => {
  const style = styleSheet();
  // "dvh" und nicht nur "vh": mit der ein- und ausfahrenden Adressleiste
  // ist "vh" zu hoch, und genau die Leiste, die weg sollte, kommt als
  // Scrollbalken zurueck.
  assert.match(style, /\.app\.phone \{[^}]*height:100dvh/);
  assert.match(style, /\.app\.phone \.body \{[^}]*padding:0/);
  assert.match(style, /\.app\.phone \.viewport \{[^}]*max-height:none/);
});

// ── Das Legendenblatt ─────────────────────────────────────

test("the legend can be pushed away downwards when a room needs the room", () => {
  onScreen(373, 910, () => {
    const view = panel();
    view._legendOpen = true;
    assert.match(view._legendHtml(), /data-legend-grab/);
  });

  // Auf dem Monitor steht die Legende unter dem Plan und nimmt ihm
  // nichts weg -- ein Griff waere dort eine Geste ohne Wirkung.
  onScreen(1400, 900, () => {
    const view = panel();
    view._legendOpen = true;
    assert.doesNotMatch(view._legendHtml(), /data-legend-grab/);
  });
});

/** Eine Ziehgeste auf dem Blatt, von oben nach unten, in Millisekunden. */
const dragSheet = (view, { by, ms = 400, height = 400 }) => {
  const sheet = { offsetHeight: height, style: {} };
  view._legendOpen = true;
  view._onSheetDown({ pointerId: 1, clientY: 100, target: {},
                      preventDefault() {} }, sheet);
  const started = view._sheet.time;
  view._onSheetMove({ pointerId: 1, clientY: 100 + by, preventDefault() {} });
  view._sheet.time = started - ms;
  view._onSheetUp();
  return sheet;
};

test("a short tug springs back, a real pull closes the sheet", () => {
  const view = onScreen(373, 910);
  view._render = () => {};

  dragSheet(view, { by: 40 });
  assert.equal(view._legendOpen, true, "40 of 400 is a wobble, not a decision");

  dragSheet(view, { by: 200 });
  assert.equal(view._legendOpen, false, "half the sheet is unmistakable");
});

test("a quick flick down closes the sheet without dragging it all the way", () => {
  // Ein Blatt, das nur bei genau der richtigen Zugweite schliesst, fuehlt
  // sich kaputt an. Ein schneller Wisch meint immer "weg damit".
  const view = onScreen(373, 910);
  view._render = () => {};

  dragSheet(view, { by: 90, ms: 120 });
  assert.equal(view._legendOpen, false);
});

test("dragging the sheet writes to the element, never through a re-render", () => {
  // Ein Neuaufbau mitten in der Bewegung ersetzt genau das Element, das
  // der Finger haelt -- dieselbe Falle wie beim Ziehen eines Raumes.
  const view = onScreen(373, 910);
  let renders = 0;
  view._render = () => { renders += 1; };
  view._legendOpen = true;

  const sheet = { offsetHeight: 400, style: {} };
  view._onSheetDown({ pointerId: 1, clientY: 100, target: {},
                      preventDefault() {} }, sheet);
  view._onSheetMove({ pointerId: 1, clientY: 160, preventDefault() {} });

  assert.equal(sheet.style.transform, "translateY(60px)");
  assert.equal(renders, 0);
});

test("the sheet only goes down: upwards there is nothing behind it", () => {
  const view = onScreen(373, 910);
  view._render = () => {};
  view._legendOpen = true;

  const sheet = { offsetHeight: 400, style: {} };
  view._onSheetDown({ pointerId: 1, clientY: 300, target: {},
                      preventDefault() {} }, sheet);
  view._onSheetMove({ pointerId: 1, clientY: 120, preventDefault() {} });

  assert.equal(sheet.style.transform, "translateY(0px)");
});

test("the widest storey sets the window, not the first one with a garden", () => {
  // A balcony upstairs and a drawn plot downstairs: taking the first
  // storey that has anything outdoors crops the garden out of its own
  // picture, because a balcony's apron is narrow and a plot is not.
  const data = model({
    floors: [
      { id: "eg", name: "Erdgeschoss", level: 0, icon: "", has_outdoor: true,
        plot: [{ x: -2, y: -2 }, { x: 3, y: -2 }, { x: 3, y: 3 }, { x: -2, y: 3 }] },
      { id: "og", name: "Obergeschoss", level: 1, icon: "", has_outdoor: true },
    ],
  });
  const view = panel(data, { floor: null });

  assert.equal(view._widestFloor.id, "eg");
  assert.ok(view._frame.span > 4, "the plot is drawn outside the window");
});

// ── Shared walls ──────────────────────────────────────────────────────

const twoRooms = (extra = {}) =>
  model({
    floors: [{ id: "eg", name: "Erdgeschoss", level: 0, icon: "" }],
    areas: [
      { id: "kueche", name: "Küche", floor_id: "eg", kind: "indoor",
        position: { x: 0.3, y: 0.5 }, size: { width: 0.2, height: 0.4 } },
      { id: "bad", name: "Bad", floor_id: "eg", kind: "indoor",
        position: { x: 0.5, y: 0.5 }, size: { width: 0.2, height: 0.4 },
        ...extra },
    ],
  });

test("two rooms that touch share the wall between them", () => {
  const data = twoRooms();
  const html = panel(data, { floor: null })._stackHtml();

  // Four walls each would be eight. One of them is shared, so seven --
  // otherwise two walls are drawn in the same place and the partition
  // comes out twice as thick as every other one.
  //
  // Gezaehlt wird die Mauerkrone: eine Etage ist ein flacher Grundriss,
  // und dort *ist* die Krone die Wand. Die stehende Wandflaeche gibt es
  // nur im Stapel -- geteilt wird sie dort nach derselben Regel, siehe
  // "the wall is hung off the house".
  assert.equal((html.match(/class="room-cap"/g) || []).length, 7);
  assert.doesNotMatch(html, /class="room-wall"/, "a plan has no elevation");
});

test("rooms that only meet at a corner do not share anything", () => {
  const data = model({
    floors: [{ id: "eg", name: "Erdgeschoss", level: 0, icon: "" }],
    areas: [
      { id: "a", name: "A", floor_id: "eg", kind: "indoor",
        position: { x: 0.3, y: 0.3 }, size: { width: 0.2, height: 0.2 } },
      { id: "b", name: "B", floor_id: "eg", kind: "indoor",
        position: { x: 0.5, y: 0.5 }, size: { width: 0.2, height: 0.2 } },
    ],
  });

  assert.equal(joinsOf(data.areas).size, 0, "a point is not a wall");
});

test("a wall can be broken apart, and the break holds from both sides", () => {
  const fromMine = twoRooms();
  fromMine.areas[0].unjoined = ["bad"];
  const fromTheirs = twoRooms({ unjoined: ["kueche"] });

  for (const data of [fromMine, fromTheirs]) {
    assert.equal(joinsOf(data.areas).size, 0);
    // Der Graph zeichnet die Stelle einmal -- an derselben Stelle liegt
    // nun einmal eine Stelle -- aber als das, was sie ist: eine Trennwand
    // zwischen zwei Wohnungen, doppelt so dick und benannt. Zwei Waende
    // mit einem Spalt dazwischen waeren gelogen; dort ist kein Spalt.
    const flat = panel(data, { floor: "eg" })._stageHtml();
    assert.match(flat, /class="room-cap party"/,
                 "die Trennwand sagt im Bild nicht, dass sie eine ist");
    const shared = panel(twoRooms(), { floor: "eg" })._stageHtml();
    assert.doesNotMatch(shared, /class="room-cap party"/,
                        "und eine gewoehnliche Zimmerwand ist keine");
  }
});

test("the room in front draws the shared wall, not the one behind", () => {
  // Rooms are painted back to front. A wall drawn with the room behind
  // has the front room's floor painted over its foot.
  const back = { id: "b", position: { y: 0.2 } };
  const front = { id: "a", position: { y: 0.8 } };
  assert.equal(drawsTheWall(front, back), true);
  assert.equal(drawsTheWall(back, front), false);
});

test("a garden, a cloud and a niche have no wall to share", () => {
  for (const kind of ["outdoor", "virtual"]) {
    const data = twoRooms();
    data.areas[1].kind = kind;
    assert.equal(joinsOf(data.areas).size, 0, kind);
  }
  const shaped = twoRooms({
    shape: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 0.5 }, { x: 0, y: 1 }],
  });
  assert.equal(joinsOf(shaped.areas).size, 0, "a niche has no side called right");
});

test("dragging a room pulls its wall onto the neighbour's", () => {
  const view = panel(twoRooms(), { edit: true, floor: "eg" });
  const lines = view._wallLines("bad");
  const event = { shiftKey: false };

  // Küche runs 0.2 … 0.4. A room whose left wall lands at 0.41 is nearly
  // against it -- "nearly" is the difference between two rooms and one
  // shared wall, so it lands exactly.
  assert.equal(view._wallPull([0.41, 0.61], "x", event, lines), 0.4 - 0.41);
  // Shift is the escape hatch, here as everywhere else.
  assert.equal(view._wallPull([0.41, 0.61], "x", { shiftKey: true }, lines), 0);
  // Out of reach, nothing happens.
  assert.equal(view._wallPull([0.8, 1], "x", event, lines), 0);
});

test("a room never snaps to its own walls", () => {
  const view = panel(twoRooms(), { edit: true, floor: "eg" });
  assert.ok(!view._wallLines("bad").x.includes(0.6), "0.6 is Bad's own wall");
  assert.ok(view._wallLines("bad").x.includes(0.4), "0.4 is the Küche's");
});

test("clicking a room shows the marks on its shared walls", () => {
  const view = panel(twoRooms(), { edit: true, floor: "eg" });
  assert.equal(view._joinMarksHtml(view._model.areas[1]), "", "not until asked");

  view._joinArea = "bad";
  const marks = view._joinMarksHtml(view._model.areas[1]);
  assert.match(marks, /data-join-area="bad"/);
  assert.match(marks, /data-join-other="kueche"/);
  assert.match(marks, /join-mark left on/, "a red × on the wall it shares");
  assert.doesNotMatch(marks, /join-mark right/, "and nothing on the free walls");
});

test("a broken wall offers to be joined again", () => {
  // Without the +, breaking a join once is a decision nobody can undo.
  const view = panel(twoRooms({ unjoined: ["kueche"] }), { edit: true, floor: "eg" });
  view._joinArea = "bad";
  const marks = view._joinMarksHtml(view._model.areas[1]);

  assert.match(marks, /join-mark left off/);
  assert.match(marks, /\+<\/button>/);
});

// ── Dragging a device into another room ───────────────────────────────

const twoRoomHouse = (nodeExtra = {}) =>
  model({
    floors: [{ id: "eg", name: "Erdgeschoss", level: 0, icon: "" }],
    areas: [
      { id: "kueche", name: "Küche", floor_id: "eg", kind: "indoor",
        position: { x: 0.3, y: 0.5 }, size: { width: 0.2, height: 0.4 } },
      { id: "bad", name: "Bad", floor_id: "eg", kind: "indoor",
        position: { x: 0.7, y: 0.5 }, size: { width: 0.2, height: 0.4 } },
    ],
    nodes: [
      node("esp:board", {
        area_id: "kueche", position: at(0.3, 0.5),
        entity_id: "sensor.temperatur", ...nodeExtra,
      }),
    ],
  });

/** The panel under test, wired to a fake Home Assistant.
 *
 *  `_render` is stubbed: these tests are about which command goes over
 *  the wire, and the test harness has no shadow root to draw into.
 */
const movingPanel = (data, answer) => {
  const view = panel(data, { edit: true, floor: "eg" });
  view._render = () => {};
  view._hass = spyHass(answer);
  return view;
};

const spyHass = (answer = {}) => {
  const calls = [];
  return {
    calls,
    user: { is_admin: true },
    callWS: async (message) => {
      calls.push(message);
      return { scope: "device", target: "board", before: "kueche",
               after: message.area_id, ...answer };
    },
    connection: { subscribeMessage: async () => () => {} },
  };
};

test("a dot dropped in another room says which room that is", () => {
  const view = panel(twoRoomHouse(), { edit: true, floor: "eg" });

  assert.equal(view._areaAt(0.7, 0.5, "eg").id, "bad");
  assert.equal(view._areaAt(0.3, 0.5, "eg").id, "kueche");
  assert.equal(view._areaAt(0.95, 0.95, "eg"), null, "between rooms is no room");
});

test("overlapping rooms: the smaller one wins", () => {
  // A hallway drawn under a stairwell. The smaller room is always the
  // more specific answer.
  const data = twoRoomHouse();
  data.areas.push({
    id: "flur", name: "Flur", floor_id: "eg", kind: "indoor",
    position: { x: 0.5, y: 0.5 }, size: { width: 1, height: 1 },
  });
  const view = panel(data, { edit: true, floor: "eg" });

  assert.equal(view._areaAt(0.3, 0.5, "eg").id, "kueche");
  assert.equal(view._areaAt(0.05, 0.05, "eg").id, "flur");
});

test("dragging a device across a wall moves it in Home Assistant", async () => {
  const view = movingPanel(twoRoomHouse());

  await view._moveIntoArea(view._model.nodes[0], 0.7, 0.5);

  assert.deepEqual(view._hass.calls, [{
    type: "spatial_hub/area/assign",
    entity_id: "sensor.temperatur",
    area_id: "bad",
  }]);
  assert.equal(view._moved.room, "Bad");
});

test("dropping a device back in its own room changes nothing", async () => {
  // Every nudge inside a room would otherwise be a write to the registry.
  const view = movingPanel(twoRoomHouse());

  await view._moveIntoArea(view._model.nodes[0], 0.32, 0.52);

  assert.deepEqual(view._hass.calls, []);
  assert.equal(view._moved, null);
});

test("a node with no entity cannot be moved anywhere", async () => {
  // Nothing to write to: the provider gave a dot and no way back to
  // Home Assistant. Better to leave the plan alone than to guess.
  const view = movingPanel(twoRoomHouse({ entity_id: null }));

  await view._moveIntoArea(view._model.nodes[0], 0.7, 0.5);
  assert.deepEqual(view._hass.calls, []);
});

test("a guest cannot rearrange the house", async () => {
  const view = movingPanel(twoRoomHouse());
  view._hass.user.is_admin = false;

  await view._moveIntoArea(view._model.nodes[0], 0.7, 0.5);
  assert.deepEqual(view._hass.calls, []);
});

test("the move is announced, and the way back is in the announcement", async () => {
  const view = movingPanel(twoRoomHouse());
  await view._moveIntoArea(view._model.nodes[0], 0.7, 0.5);

  const html = view._stageHtml();
  assert.match(html, /banner moved/);
  assert.match(html, /mit allen Entitäten des Geräts/);
  assert.match(html, /data-undo-move/);

  view._hass.calls.length = 0;
  await view._undoMove();
  assert.deepEqual(view._hass.calls, [{
    type: "spatial_hub/area/assign",
    entity_id: "sensor.temperatur",
    area_id: "kueche",
    scope: "device",
  }]);
  assert.equal(view._moved, null);
});

test("an entity pulled out of its device is announced as just itself", async () => {
  const view = movingPanel(twoRoomHouse(),
                           { scope: "entity", target: "sensor.temperatur" });
  await view._moveIntoArea(view._model.nodes[0], 0.7, 0.5);

  assert.match(view._stageHtml(), /nur diese Entität/);
});

test("wall grips keep their screen size instead of growing with the zoom", () => {
  const source = rendererSource();
  // Same counter-scale the device icons use: the grips live inside the
  // canvas the camera scales, so at 600 % an untouched 16px dot covered
  // the wall it was there to place.
  assert.match(
    source,
    /\.corner, \.handle \{ --grip-counter:min\(1, 1 \/ var\(--camera-zoom,1\)\); \}/,
  );
  assert.match(source, /\.corner \{[^}]*transform:scale\(var\(--grip-counter\)\)/s);
  assert.match(source, /\.handle \{[^}]*transform:scale\(var\(--grip-counter\)\)/s);
  // Hovering must not throw the counter away -- that was a grip that
  // jumped back to full size the moment the pointer arrived.
  assert.match(
    source,
    /\.corner:hover \{ transform:scale\(calc\(var\(--grip-counter\) \* 1\.15\)\); \}/,
  );
});

test("a grip is drawn small and hit large", () => {
  const source = rendererSource();
  const size = (selector) =>
    Number(
      new RegExp(`\\${selector} \\{[^}]*width:(\\d+)px`, "s").exec(source)[1],
    );
  assert.ok(size(".corner") <= 10, "the corner dot is still a blob");
  assert.ok(size(".handle") <= 9, "the wall grip is still a blob");
  // The invisible target around it grew as the dot shrank.
  assert.match(source, /\.corner::before \{[^}]*width:56px/s);
  assert.match(source, /\.handle::before \{[^}]*inset:-16px/s);
});

test("the house is one stack, however wide the window gets", () => {
  // Es gab hier einmal zwei Spalten, damit ein breiter Monitor nicht
  // links und rechts leer bleibt. Das hat aus vier Etagen vier Platten in
  // einem Raster gemacht, und ein Raster ist kein Haus: nebeneinander
  // liest man als zwei Gebaeude, untereinander als Stockwerke. Gegen
  // leeren Rand hilft der Zoom.
  const data = model();
  data.floors = ["a", "b", "c", "d", "e", "f"].map((id, level) => ({
    id, name: id.toUpperCase(), level, icon: "",
  }));
  const view = panel(data, { floor: null });
  view._root = { querySelector: () => ({ clientWidth: 2400 }) };

  // Jede Etage liegt unter der vorigen und nur um den Versatz weiter
  // rechts -- keine springt zurueck nach oben.
  for (let at = 1; at < data.floors.length; at += 1) {
    const above = view._project(at - 1, 0, 0);
    const here = view._project(at, 0, 0);
    assert.ok(here.y > above.y, `Etage ${at} steht nicht unter der vorigen`);
    assert.ok(here.x - above.x < 40, `Etage ${at} ist in eine Spalte gerutscht`);
  }

  // Und die Zeichnung ist so breit wie ein Stapel, nicht wie zwei.
  // Zwei Spalten waren gut 2000 breit; ein Stapel ist es nie.
  assert.ok(view._stackWidth < 1400, "so breit wird ein einzelner Stapel nie");
});

test("the stack is a line drawing, not four grey plates", () => {
  // Vorlage ist eine Schnittzeichnung: schwarze Flaechen, weisse Linien.
  // Vorher war jede Flaeche mit einem blaugrauen Schleier gefuellt, und
  // sechzehn davon uebereinander ergaben Grau auf Grau.
  const style = styleSheet();

  // Waende fuellen sich mit dem Hintergrund, damit sie einander wirklich
  // verdecken -- nicht mit einem Grauton, der sich aufsummiert.
  for (const part of ["room-wall", "room-cap", "shell-face", "shell-cap"]) {
    assert.match(style, new RegExp(`\\.${part} \\{[^}]*fill:var\\(--fp-[a-z-]+, var\\(--fp-surface`),
                 `${part} malt noch einen eigenen Grauton`);
  }
  // Der Boden im Raum bleibt der Hintergrund.
  assert.match(style, /\.stack \.room \{[^}]*fill:none/);
});

test("every storey says its name, in the margin and out of the plan", () => {
  const data = model({
    floors: [{ id: "kg", name: "Keller", level: -1, icon: "" },
             { id: "eg", name: "EG", level: 0, icon: "" }],
  });
  const view = panel(data, { floor: null });
  const html = view._stackHtml();

  // Versalien, wie in einer Schnittzeichnung.
  assert.match(html, /KELLER/);

  // Und links neben der Etage, nicht auf ihr: der Name steht weiter
  // links als der linkeste Punkt der Platte. Vorher wurde er am Bildrand
  // abgeschnitten, weil es dort keinen Rand gab.
  const leftmost = view._project(0, 0, 1).x;
  // Die *letzte* Verschiebung vor dem Etagennamen ist seine eigene.
  // Davor stehen inzwischen die Raumnamen, und ein Fenster von 300
  // Zeichen erwischte deren Verschiebung statt dieser.
  const before = html.slice(0, html.indexOf("storey-name"));
  const name = /translate\((-?[\d.]+),/.exec(
    before.slice(before.lastIndexOf("<g ")),
  );
  assert.ok(Number(name[1]) < leftmost, "der Name klebt an der Platte");
  assert.ok(Number(name[1]) > 0, "der Name faellt aus dem Bild");
});

test("the plan is centred once, not twice into the right-hand half", () => {
  // Gemeldet als "es kann nur die rechte Seite des Bildschirms benutzt
  // werden, das Modell schiebt sich immer wieder dorthin". Die Zeichnung
  // wurde zweimal zentriert: die Box per "margin-inline:auto" um den
  // halben Rest der *ungezoomten* Breite, und der Inhalt per translate um
  // den halben Rest der *gezoomten*. Beides addiert sich, und weil jeder
  // Klick neu klemmt, kam es nach jedem Schieben zurueck.
  const style = styleSheet();
  assert.doesNotMatch(style, /\.canvas \{[^}]*margin-inline:auto/,
                      "die Box zentriert sich wieder selbst");

  // Und die Kamera zentriert weiterhin: kleiner als das Fenster heisst
  // Mitte, egal wo die Ansicht vorher stand.
  const view = panel();
  view._root = {
    querySelector: (selector) =>
      selector === ".canvas"
        ? { offsetWidth: 1280, offsetHeight: 800 }
        : { clientWidth: 1990, clientHeight: 900 },
  };
  view._view = { zoom: 0.78, x: 700, y: 0 };
  view._clampView({ offsetWidth: 1280, offsetHeight: 800 });
  assert.equal(Math.round(view._view.x), Math.round((1990 - 1280 * 0.78) / 2));
});

test("fit-to-screen fills the window instead of parking the plan in a corner", () => {
  const view = panel();
  view._root = {
    querySelector: (selector) =>
      selector === ".canvas"
        ? { offsetWidth: 400, offsetHeight: 300, style: { setProperty() {} } }
        : { clientWidth: 1600, clientHeight: 900, getBoundingClientRect: () => ({}) },
  };
  view._fitToScreen();
  // 900/300 = 3 is the tighter axis; 0.9 of it keeps a margin.
  assert.equal(view._view.zoom, 2.7);
  assert.ok(view._view.zoom > 1, "a small plan used to stay small");
});

// ── Das Menue unter der rechten Maustaste ──────────────────

/** Ein Rechtsklick auf etwas, das die Menuelogik erkennen kann. */
const rightClick = (view, target, { x = 100, y = 100 } = {}) => {
  let prevented = false;
  view._render = () => {};
  view._onContextMenu({
    clientX: x,
    clientY: y,
    composedPath: () => target,
    preventDefault: () => { prevented = true; },
  });
  return prevented;
};

const ids = (view) =>
  view._menuItems().filter((item) => !item.separator).map((item) => item.id);

test("the right button offers what you clicked on, not one menu for everything", () => {
  const view = panel(model(), { edit: true });

  rightClick(view, [element({ "data-area": "wohnzimmer" }), stage()]);
  assert.deepEqual(view._menu.kind, "area");
  assert.ok(ids(view).includes("area-hide"));

  // Ein Geraet steht *im* Raum. Wer darauf klickt, meint das Geraet.
  rightClick(view, [
    element({ "data-node": "a:one" }),
    element({ "data-area": "wohnzimmer" }),
    stage(),
  ]);
  assert.equal(view._menu.kind, "node");

  rightClick(view, [stage()]);
  assert.equal(view._menu.kind, "plan");
});

test("outside the plan the browser keeps its own menu", () => {
  const view = panel(model(), { edit: true });
  // Eine Leiste ist keine Buehne: kopieren und untersuchen bleiben dort.
  assert.equal(rightClick(view, [element({ "data-toggle": "diagnostics" })]),
               false, "nothing was prevented");
  assert.equal(view._menu, null);
});

test("a right click is the way into editing, not a dead end", () => {
  const view = panel(model(), { edit: false });
  rightClick(view, [element({ "data-area": "wohnzimmer" }), stage()]);
  assert.deepEqual(ids(view), ["edit-on"]);

  view._onClick({ composedPath: () => [element({ "data-menu": "edit-on" })] });
  assert.equal(view._edit, true);
  assert.equal(view._menu, null, "the menu closes behind itself");
});

test("a guest is not offered a pencil they cannot pick up", () => {
  const view = panel(model(), { admin: false, edit: false });
  rightClick(view, [element({ "data-area": "wohnzimmer" }), stage()]);
  assert.deepEqual(ids(view), [], "no menu for someone who may not edit");
  assert.equal(view._menuHtml(), "", "and no empty bubble either");
});

test("the room menu shows which kind the room already is", () => {
  const view = panel(model(), { edit: true });
  rightClick(view, [element({ "data-area": "wohnzimmer" }), stage()]);
  const on = view._menuItems().filter((item) => item.on).map((item) => item.id);
  assert.deepEqual(on, ["kind-indoor"], "a room is a room until told otherwise");
});

test("picking a kind writes it, with the old one to fall back on", () => {
  const view = panel(model(), { edit: true });
  rightClick(view, [element({ "data-area": "wohnzimmer" }), stage()]);
  view._onClick({
    composedPath: () => [element({ "data-menu": "kind-outdoor" })],
  });
  const [section, key, values] = view._written[0];
  assert.equal(section, "areas");
  assert.equal(key, "wohnzimmer");
  assert.deepEqual(values, { kind: "outdoor" });
});

test("rooms and devices are two modes, and the menu says so", () => {
  const rooms = panel(model(), { edit: true, what: "rooms" });
  rightClick(rooms, [element({ "data-node": "a:one" }), stage()]);
  assert.deepEqual(ids(rooms), ["edit-icons"],
                   "no device actions while walls are being dragged");

  const icons = panel(model(), { edit: true, what: "icons" });
  rightClick(icons, [element({ "data-area": "wohnzimmer" }), stage()]);
  assert.deepEqual(ids(icons), ["edit-rooms"]);
});

test("the menu never offers to delete or duplicate a room", () => {
  // Bereiche gehoeren dem Register von Home Assistant. Ein Loeschen hier
  // waere ein Loeschen ueberall -- der Hub platziert, er verwaltet nicht.
  const view = panel(model(), { edit: true });
  rightClick(view, [element({ "data-area": "wohnzimmer" }), stage()]);
  for (const id of ids(view)) {
    assert.doesNotMatch(id, /delete|remove|duplicate/,
                        `the menu offered "${id}"`);
  }
  assert.ok(ids(view).includes("area-hide"),
            "the honest version of the same wish is there");
});

test("a click beside the menu closes it and does nothing else", () => {
  const view = panel(model(), { edit: true });
  rightClick(view, [element({ "data-area": "wohnzimmer" }), stage()]);
  let rendered = 0;
  view._render = () => { rendered += 1; };
  // Daneben liegt eine Schaltfläche, die sonst sofort etwas täte.
  view._onClick({
    composedPath: () => [element({ "data-hide-area": "wohnzimmer" }), stage()],
  });
  assert.equal(view._menu, null);
  assert.equal(view._written.length, 0,
               "the button underneath fired through the menu");
  assert.equal(rendered, 1);
  assert.equal(view._areaDialog, null);
});

test("the menu stays inside the window instead of hanging out of it", () => {
  const view = panel(model(), { edit: true });
  const room = { innerWidth: 800, innerHeight: 600 };
  const before = globalThis.window;
  globalThis.window = { ...before, ...room };
  try {
    rightClick(view, [element({ "data-area": "wohnzimmer" }), stage()],
               { x: 790, y: 590 });
    const html = view._menuHtml();
    const left = Number(/left:(-?\d+)px/.exec(html)[1]);
    const top = Number(/top:(-?\d+)px/.exec(html)[1]);
    assert.ok(left + 230 <= 800, `menu ran off the right edge at ${left}`);
    assert.ok(top < 590, `menu ran off the bottom at ${top}`);
  } finally {
    globalThis.window = before;
  }
});

test("the empty plan offers what belongs to the whole storey", () => {
  const view = panel(model(), { edit: true });
  rightClick(view, [stage()]);
  assert.deepEqual(ids(view), ["plot-toggle", "shape-new", "floor-reset"]);
  // Ohne gezeichnetes Grundstueck heisst der Eintrag anders herum.
  const item = view._menuItems().find((entry) => entry.id === "plot-toggle");
  assert.match(item.label, /zeichnen/);
});

/** Ein Finger, der irgendwo aufsetzt. */
const finger = (x, y, target = []) => ({
  touches: [{ clientX: x, clientY: y }],
  composedPath: () => target,
  preventDefault() {},
});

const held = async () =>
  new Promise((resolve) =>
    setTimeout(resolve, SpatialHubPanel.PRESS.time + 20),
  );

test("holding a finger still opens the same menu as the right button", async () => {
  const view = panel(model(), { edit: true });
  view._render = () => {};
  view._onTouchStart(finger(120, 220, [element({ "data-area": "wohnzimmer" }),
                                       stage()]));
  assert.equal(view._menu, null, "not before the time is up");
  await held();
  assert.deepEqual(
    { kind: view._menu.kind, id: view._menu.id, x: view._menu.x },
    { kind: "area", id: "wohnzimmer", x: 120 },
  );
});

test("a finger that travels is panning, not asking for a menu", async () => {
  const view = panel(model(), { edit: true });
  view._render = () => {};
  view._onTouchStart(finger(100, 100, [stage()]));
  view._onTouchMove(finger(100, 140));
  await held();
  assert.equal(view._menu, null);

  // Ein bisschen Wackeln darf sein: eine Hand haelt nicht auf das Pixel
  // genau still, und ein Menue, das daran scheitert, gibt es nicht.
  const steady = panel(model(), { edit: true });
  steady._render = () => {};
  steady._onTouchStart(finger(100, 100, [stage()]));
  steady._onTouchMove(finger(103, 102));
  await held();
  assert.ok(steady._menu, "three pixels of hand is still holding still");
});

test("lifting the finger early is a tap, and taps do not open menus", async () => {
  const view = panel(model(), { edit: true });
  view._render = () => {};
  view._onTouchStart(finger(100, 100, [stage()]));
  view._onTouchEnd();
  await held();
  assert.equal(view._menu, null);
});

test("two fingers are a pinch, and a pinch cancels the wait", async () => {
  const view = panel(model(), { edit: true });
  view._render = () => {};
  view._view = { zoom: 1, x: 0, y: 0 };
  view._onTouchStart(finger(100, 100, [stage()]));
  view._onTouchStart({
    touches: [{ clientX: 100, clientY: 100 }, { clientX: 200, clientY: 100 }],
    composedPath: () => [stage()],
  });
  await held();
  assert.equal(view._menu, null, "zooming must not drop a menu on the plan");
  assert.ok(view._pinch);
});

test("the menu takes the room back off the hook it was hanging on", async () => {
  // Ein Finger auf einem Raum startet einen Zug. Bleibt er liegen, war
  // kein Zug gemeint -- und beim Loslassen darf der Raum nicht springen.
  const view = panel(model(), { edit: true });
  view._render = () => {};
  view._onTouchStart(finger(100, 100, [element({ "data-area": "wohnzimmer" }),
                                       stage()]));
  view._drag = { mode: "area", key: "wohnzimmer" };
  await held();
  assert.equal(view._drag, null);
  assert.ok(view._menu);
});

test("the current kind is marked, not just tinted", () => {
  // Farbe allein sagt einem Teil der Leute nichts. Das Häkchen schon.
  const view = panel(model(), { edit: true });
  rightClick(view, [element({ "data-area": "wohnzimmer" }), stage()]);
  const html = view._menuHtml();
  assert.equal((html.match(/menu-tick/g) || []).length, 1,
               "exactly one entry is the current one");
});

// ── Einrasten an der Flucht des Hauses ─────────────────────

/** Zwei Etagen, die untere mit einer bekannten Aussenkante. */
const withGhost = ({ ghosts = true } = {}) => {
  const view = panel(
    model({
      floors: [
        { id: "eg", name: "Erdgeschoss", level: 0, icon: "",
          outline: { x: 0.1, y: 0.2, width: 0.6, height: 0.5 } },
        { id: "og", name: "Obergeschoss", level: 1, icon: "" },
      ],
      areas: [
        { id: "schlafen", name: "Schlafen", floor_id: "og",
          position: at(0.5, 0.5), size: { width: 0.3, height: 0.3 } },
      ],
    }),
    { edit: true, floor: "og" },
  );
  view._ghosts = ghosts;
  return view;
};

test("a wall can land on the outline of the floor below, not just on a neighbour", () => {
  const view = withGhost();
  const lines = view._wallLines("schlafen");
  assert.ok(lines.x.includes(0.1) && lines.x.includes(0.7),
            "the left and right of the floor below are places to land");
  assert.ok(lines.y.includes(0.2) && lines.y.includes(0.7));
});

test("a line nobody can see does not pull", () => {
  // Derselbe Knopf, der die Konturen einblendet, macht sie anziehend.
  // Sonst ruckelt der Raum an etwas, das gar nicht da ist.
  const view = withGhost({ ghosts: false });
  assert.deepEqual(view._wallLines("schlafen"), { x: [], y: [] });
});

test("the storey being edited does not pull on itself", () => {
  const view = withGhost();
  // Das Obergeschoss hat keine eigene Kontur in diesem Modell -- aber
  // haette es eine, waere sie aus den Raeumen abgeleitet, die man gerade
  // zieht. Ein Raum, der sich an seiner eigenen Aussenkante festhaelt,
  // kommt nicht mehr los.
  view._model.floors[1].outline = { x: 0.35, y: 0.35, width: 0.3, height: 0.3 };
  const lines = view._wallLines("schlafen");
  assert.ok(!lines.x.includes(0.35), "the current floor is not its own magnet");
});

test("a room pulled against the house line says which storey it met", () => {
  const view = withGhost();
  // Genau auf der linken Aussenkante des Erdgeschosses.
  assert.deepEqual(
    view._flushFloors({ left: 0.1, right: 0.4, top: 0.4, bottom: 0.44 }),
    ["eg"],
  );
  // Daneben ist daneben: fast eingerastet ist nicht eingerastet.
  assert.deepEqual(
    view._flushFloors({ left: 0.13, right: 0.4, top: 0.4, bottom: 0.44 }),
    [],
  );
});

test("nothing lights up while the contours are switched off", () => {
  const view = withGhost({ ghosts: false });
  assert.deepEqual(
    view._flushFloors({ left: 0.1, right: 0.4, top: 0.4, bottom: 0.44 }),
    [],
  );
});

test("letting go puts the highlight away", () => {
  const view = withGhost();
  const marks = [];
  view._root = {
    querySelectorAll: () => [
      { getAttribute: () => "eg",
        classList: { toggle: (_name, on) => marks.push(on) } },
    ],
  };
  view._showFlush({ left: 0.1, right: 0.4, top: 0.4, bottom: 0.44 });
  view._onPointerUp();
  assert.deepEqual(marks, [true, false]);
});

test("dragged roughly at the house line, the room lands exactly on it", () => {
  const drag = (shift) => {
    const view = withGhost();
    const target = element({ "data-area": "schlafen" });
    view._onPointerDown(pointer(0, 0, { target: [target, stage()] }));
    // Der Raum ist 0.3 breit; seine linke Wand landet knapp neben der
    // Aussenkante des Erdgeschosses bei 0.1.
    view._onPointerMove(pointer(268, 500, { shift }));
    view._onPointerUp();
    const written = view._written[view._written.length - 1][2];
    return written.position.x - 0.3 / 2;
  };
  assert.equal(Number(drag(false).toFixed(4)), 0.1,
               "the left wall sits on the outline below");
  assert.notEqual(Number(drag(true).toFixed(4)), 0.1,
                  "Shift still turns every magnet off");
});

test("a storey called Untergeschoss keeps its U", () => {
  // Der Rand links war eine feste Zahl und reichte fuer "EG". Home
  // Assistant schlaegt aber "Erdgeschoss" vor, und das wurde vorne
  // abgeschnitten -- sichtbar nur auf einem Bild, nie in einem Test.
  const stack = (names) =>
    panel(
      model({
        floors: names.map((name, i) => ({ id: `f${i}`, name, level: i })),
        areas: names.map((_name, i) => ({
          id: `a${i}`, name: "Raum", floor_id: `f${i}`,
          position: at(0.5, 0.5), size: { width: 0.4, height: 0.4 },
        })),
      }),
      { floor: null },
    );

  const short = stack(["EG", "OG"]);
  const long = stack(["Untergeschoss", "Erdgeschoss"]);
  // Der Name steht rechtsbuendig vor der Platte; was links davon liegt,
  // muss ins Bild passen.
  const room = (view) => view._project(0, 0, 1).x - 34;
  assert.ok(room(long) > room(short),
            "a longer name gets more room, not the same");
  assert.ok(room(long) >= "Untergeschoss".length * 23,
            "and enough of it for the whole word");
  assert.equal(room(short), 150 - 34, "short names keep the old look");
});

test("the drawing grows with the gutter instead of cutting it off", () => {
  const wide = panel(
    model({
      floors: [{ id: "f0", name: "Dachgeschoss links", level: 1 },
               { id: "f1", name: "EG", level: 0 }],
      areas: [{ id: "a0", name: "Raum", floor_id: "f0",
                position: at(0.5, 0.5), size: { width: 0.4, height: 0.4 } },
              { id: "a1", name: "Raum", floor_id: "f1",
                position: at(0.5, 0.5), size: { width: 0.4, height: 0.4 } }],
    }),
    { floor: null },
  );
  // Die rechte Kante des Hauses muss innerhalb des Bildes bleiben.
  assert.ok(wide._project(0, 1, 0).x < wide._stackWidth,
            "the house ran off the right edge while the name got its room");
});

test("the room's name gets out of the way of what is in the room", () => {
  // Beides stand in der Mitte: die Automatik setzt ein Geraet ohne eigene
  // Angabe in die Raummitte, und der Raumname stand dort auch. Auf dem
  // ersten Bild fuer die README lag "Adapter Arbeitszimmer" quer ueber
  // "Arbeitszimmer".
  const view = panel(
    model({
      areas: [{ id: "r", name: "Wohnzimmer", floor_id: "eg",
                position: at(0.5, 0.5), size: { width: 0.6, height: 0.6 } }],
      nodes: [node("a:lamp", { area_id: "r", position: at(0.5, 0.5) })],
    }),
    { floor: null },
  );
  const svg = view._stackHtml();
  const nameY = Number(/translate\([\d.-]+,([\d.-]+)\)[^>]*>\s*<text class="room-label"/
    .exec(svg)[1]);
  const plane = view._stackFloors.findIndex((floor) => floor.id === "eg");
  const middle = view._project(plane, 0.5, 0.5).y;
  const back = view._project(plane, 0.5, 0.2).y;
  assert.ok(nameY < middle, "the name is still sitting on the devices");
  assert.ok(nameY >= back, "and it has not climbed out through the back wall");
});

test("a flat gets its drawing, not a column with one word in it", () => {
  // Die Spalte links ist dazu da, Stockwerke untereinander lesbar zu
  // machen. Bei einem gibt es nichts zu sortieren -- und eine Wohnung ist
  // ein Haus mit einer Etage, also ist das kein Randfall, sondern jede
  // Etagenwohnung. Der Name „Untergeschoss" hat dort ein Drittel der
  // Bildbreite an eine Spalte verloren, in der ein Wort steht.
  const long = { id: "ug", name: "Untergeschoss", level: 0, icon: "" };
  const alone = panel(model({ floors: [long] }), { floor: null });
  const stacked = panel(
    model({ floors: [long, { id: "og", name: "Obergeschoss", level: 1, icon: "" }] }),
    { floor: null },
  );

  assert.ok(alone._oneStorey, "eine Etage ist eine Etage");
  assert.ok(!stacked._oneStorey);
  assert.ok(alone._nameGutter < stacked._nameGutter / 3,
    "die Spalte steht immer noch da");

  // Und das gewonnene Feld geht an die Zeichnung, nicht an den Rand.
  const share = (view) => {
    const front = view._project(0, 1, 1).x - view._project(0, 0, 1).x;
    return front / view._stackWidth;
  };
  assert.ok(share(alone) > share(stacked),
    "das Haus hat nichts vom kleineren Rand");
  assert.ok(share(alone) > 0.85, "immer noch zu viel Luft daneben");
});

test("the lone storey's name sits above the drawing, not beside it", () => {
  const view = panel(model({ floors: [{ id: "eg", name: "Erdgeschoss", level: 0, icon: "" }] }),
                     { floor: null });
  const markup = view._stackHtml();

  // Ueber der Mauerkrone, sonst laege der Name auf der Rueckwand.
  assert.match(markup, /class="storey-name alone"/);
  const top = Math.min(
    ...[0, 1].map((x) => view._project(0, x, 0).y - 26),
  );
  // Die letzte data-at-y *vor* der Beschriftung -- Knoten tragen
  // dieselbe Angabe, und die erste im Dokument ist nicht diese.
  const before = markup.slice(0, markup.indexOf('class="storey-name alone"'));
  const all = [...before.matchAll(/data-at-y="([-\d.]+)"/g)];
  const at = Number(all[all.length - 1][1]);
  assert.ok(at < top, "der Name liegt auf der Zeichnung statt darueber");
  assert.ok(at > 0, "und faellt oben aus dem Bild");
});

test("one storey stands on nothing; a stack stands on slabs", () => {
  // Die Bodenplatte trennt Etagen voneinander -- vier Zeichnungen
  // uebereinander werden dadurch vier Stockwerke eines Hauses. Steht dort
  // nur eine, gibt es nichts zu trennen, und was bleibt, ist eine Wanne:
  // ein Sockel mit dicker Vorderkante unter einem Grundriss, der auf gar
  // nichts steht. Eine Bauzeichnung zeichnet den Boden nicht.
  const floors = [
    { id: "eg", name: "Erdgeschoss", level: 0, icon: "" },
    { id: "og", name: "Obergeschoss", level: 1, icon: "" },
  ];
  const alone = panel(model({ floors: [floors[0]] }), { floor: null });
  const stacked = panel(model({ floors }), { floor: null });
  const count = (markup, what) => (markup.match(new RegExp(what, "g")) || []).length;

  assert.equal(count(alone._stackHtml(), 'class="storey"'), 0, "die Wanne ist noch da");
  assert.equal(count(alone._stackHtml(), "storey-side"), 0);

  assert.equal(count(stacked._stackHtml(), 'class="storey"'), 2,
    "im Stapel traegt jede Etage eine Platte");
  assert.ok(count(stacked._stackHtml(), "storey-side") >= 8);

  // Die Aussenwand bleibt in beiden Faellen: sie ist das, was den
  // Grundriss zu einem Stockwerk macht, und nicht die Platte darunter.
  // Allein flach als Band, im Stapel als stehende Flaeche.
  assert.ok(count(alone._stackHtml(), "shell-cap") >= 1);
  assert.ok(count(stacked._stackHtml(), "shell-face") >= 4);
});

// ── Die reinen Bausteine, ohne Panel drumherum ─────────────
//
// Ausgelagert, damit sie einzeln pruefbar sind: die Rechnungen unten
// entscheiden, wo im Bild etwas landet und welche Farbe es bekommt, und
// keine davon brauchte je ein Custom Element. In der Panel-Klasse waren
// sie zwischen 5000 Zeilen Interaktion nur ueber die fertige Zeichnung
// zu erreichen.

const geometry = await import(
  pathToFileURL(
    join(here, "..", "custom_components", "spatial_hub", "www",
         "panel-geometry.js"),
  ).href
);
const colour = await import(
  pathToFileURL(
    join(here, "..", "custom_components", "spatial_hub", "www",
         "panel-colour.js"),
  ).href
);

const FRAME = { min: 0, span: 1 };

test("die Flucht zieht beide Flanken nach innen, nicht beide nach rechts", () => {
  const floors = [{ id: "eg" }];
  const at = (x, y) =>
    geometry.projectOnto({ frame: FRAME, gutter: 150, floors, index: 0 }, x, y);
  // Hinten ist schmaler als vorne -- das ist die ganze Flucht.
  const frontWidth = at(1, 1).x - at(0, 1).x;
  const backWidth = at(1, 0).x - at(0, 0).x;
  assert.ok(backWidth < frontWidth, "die Hinterkante ist schmaler");
  // Und zwar von der Mitte aus: die linke Kante weicht nach rechts,
  // die rechte nach links. Gleichsinnig waere das Haus gekippt.
  assert.ok(at(0, 0).x > at(0, 1).x, "die linke Wand weicht nach rechts");
  assert.ok(at(1, 0).x < at(1, 1).x, "die rechte Wand weicht nach links");
});

// ── Was ein Gerät gerade sagt ─────────────────────────────

const TPMS = [
  { entity_id: "sensor.rad_vl_druck", name: "Druck", state: "2.4",
    unit: "bar", device_class: "pressure" },
  { entity_id: "sensor.rad_vl_temp", name: "Temperatur", state: "18.5",
    unit: "°C", device_class: "temperature" },
  { entity_id: "sensor.rad_vl_batterie", name: "Batterie", state: "87",
    unit: "%", device_class: "battery" },
  { entity_id: "sensor.rad_vl_signal", name: "Signal", state: "-71",
    unit: "dBm", device_class: "signal_strength" },
  { entity_id: "update.rad_vl_firmware", name: "Firmware", state: "off" },
];

const VALVE = [
  { entity_id: "climate.bad", name: "Heizkörper Bad", state: "heat",
    unit: "°C", current: 21.4, target: 23 },
  { entity_id: "sensor.bad_batterie", name: "Batterie", state: "62",
    unit: "%", device_class: "battery" },
];

test("ein Reifendrucksensor zeigt Druck und Temperatur, nicht die Firmware", () => {
  const found = markup.readingsOf(TPMS);
  assert.deepEqual(found.map((one) => one.label),
    ["Druck", "Temperatur", "Batterie", "Signal"]);

  // Was keine Messgroesse ist, faellt raus -- ein Geraet hat mehr
  // Diagnose-Entitaeten, als in ein Kaertchen passt.
  assert.ok(!found.some((one) => one.id.startsWith("update.")));

  // Und die Reihenfolge ist eine Aussage: Niemand faehrt mit der Maus
  // ueber einen Reifendrucksensor, um die Batterie zu sehen.
  assert.ok(found.findIndex((one) => one.label === "Druck") <
            found.findIndex((one) => one.label === "Batterie"));
});

test("ein Heizkörperventil zeigt Soll und Ist, nicht \"heat\"", () => {
  // Im Zustand steht "heat". Die Zahlen, um die es geht, stehen daneben --
  // und die eingestellte ist die interessantere, weil sie die ist, die
  // jemand eingestellt hat.
  const found = markup.readingsOf(VALVE);
  assert.deepEqual(found.slice(0, 2).map((one) => one.label), ["Soll", "Ist"]);
  assert.equal(markup.readingText(found[0]), "23 °C");
  assert.equal(markup.readingText(found[1]), "21,4 °C");
});

test("ein Messwert wird hingeschrieben, nicht ausgerechnet", () => {
  // "23.500000000000004 °C" ist kein Messwert, das ist ein
  // Gleitkommafehler mit Einheit.
  assert.equal(markup.readingText({ value: 23.500000000000004, unit: "°C" }),
    "23,5 °C");
  assert.equal(markup.readingText({ value: 1013.25, unit: "hPa" }), "1013 hPa");
  assert.equal(markup.readingText({ value: 87, unit: "%" }), "87 %");
  assert.equal(markup.readingText({ value: 2.4 }), "2,4");
});

test("das Kärtchen bleibt leer, wenn es nichts zu sagen gäbe", () => {
  // Ein leerer Kasten, der nach einer Sekunde aufgeht, ist schlimmer als
  // keiner.
  assert.equal(
    markup.hoverCardHtml({ id: "a:x", label: "Ding", state: "unknown" }, []),
    "");
  // Ohne Messwerte bleibt der Zustand -- der sagt wenigstens, ob es lebt.
  assert.match(
    markup.hoverCardHtml({ id: "a:x", label: "Ding", state: "offline" }, []),
    /offline/);
});

test("das Kärtchen geht erst beim Verweilen auf, nicht beim Überfahren", () => {
  const view = panel();
  view._isPhone = () => false;
  const move = (x, y, id) => ({
    clientX: x, clientY: y,
    composedPath: () => (id
      ? [{ getAttribute: (name) => (name === "data-node" ? id : null) }]
      : []),
  });

  view._onPeekMove(move(10, 10, "a:one"));
  assert.ok(view._peek, "kein Warten gestartet");
  assert.equal(view._peekOpen, undefined, "sofort aufgegangen");

  // Ein Ruck von zwei Pixeln ist Handzittern und keine neue Absicht: die
  // Sekunde darf davon nicht endlos zurueckgesetzt werden.
  const started = view._peek.timer;
  view._onPeekMove(move(12, 11, "a:one"));
  assert.equal(view._peek.timer, started, "die Sekunde faengt von vorn an");

  // Weg vom Knoten heisst weg.
  view._onPeekMove(move(400, 400, null));
  assert.equal(view._peek, null);
});

test("auf dem Telefon gibt es kein Verweilen", () => {
  // Ein Finger, der eine Sekunde liegen bleibt, meint „gedrückt halten",
  // und das ist schon vergeben.
  const view = panel();
  view._isPhone = () => true;
  view._onPeekMove({
    clientX: 10, clientY: 10,
    composedPath: () => [{ getAttribute: () => "a:one" }],
  });
  assert.equal(view._peek, undefined);
});

// ── Strichstärke und Legende ──────────────────────────────

test("die Strichstärke lässt sich von 1 bis 15 stellen", () => {
  assert.equal(geometry.edgeWidth({ edge_width: 7 }), 7);
  assert.equal(geometry.edgeWidth({}), 2, "ohne Angabe die Voreinstellung");
  // Nie null: Eine Linie ohne Breite ist eine geloeschte Zeichnung mit
  // einem Regler drei Dialoge entfernt.
  assert.equal(geometry.edgeWidth({ edge_width: 0 }), 1);
  assert.equal(geometry.edgeWidth({ edge_width: 99 }), 15);
  assert.equal(geometry.edgeWidth({ edge_width: "dick" }), 2);

  const view = panel(model({ theme: theme({ edge_width: 9 }) }));
  assert.match(view._edgeHtml({ ...view._visibleEdges[0], width: 0 }),
    /stroke-width="9"/);
  // Eine Kante, die ihre eigene Breite mitbringt, behaelt sie.
  assert.match(view._edgeHtml({ ...view._visibleEdges[0], width: 4 }),
    /stroke-width="4"/);

  // Und der Regler steht im Theme-Dialog, mit genau dieser Spanne.
  const dialog = panel();
  dialog._themeDialog = true;
  const html = dialog._themeDialogHtml();
  assert.match(html, /data-theme-edge-width/);
  assert.match(html, /min="1" max="15"/);
});

test("die Legende sagt, was die Linien bedeuten", () => {
  const view = panel();
  const legend = view._edgeLegendHtml();
  // Die vier Aussagen einer Verbindung, und keine davon ist
  // selbsterklaerend -- gestrichelt hat schon jeder fuer „kaputt"
  // gehalten.
  assert.match(legend, /geschätzt/);
  assert.match(legend, /Pfeil/);
  assert.match(legend, /marker-end/);
  assert.match(legend, /stroke-dasharray/);
  // Und mit den Farben des Themes, nicht mit hingeschriebenen.
  assert.ok(legend.includes(view._qualityColour("poor")));
  // Die Legende zeigt sie auch wirklich an.
  assert.match(view._sidebarHtml(), /Verbindungen<\/h3>/);
});

// ── Service: ein Ding im Raum, das keiner ist ─────────────

const withPrinter = () =>
  model({
    floors: [{ id: "eg", name: "Werkstatt", level: 0, icon: "" }],
    areas: [
      { id: "werkstatt", name: "Werkstatt", floor_id: "eg",
        position: at(0.5, 0.5), size: { width: 0.8, height: 0.8 } },
      { id: "ender", name: "Ender 3 Pro", floor_id: "eg", kind: "service",
        icon: "mdi:printer-3d",
        position: at(0.35, 0.45), size: { width: 0.14, height: 0.14 } },
    ],
  });

test("ein Servicebereich darf in dem Raum liegen, in dem er steht", () => {
  // Genau dafuer ist er da. Die Leitplanke gegen Ueberlappung meint
  // Zimmer, die einander schneiden -- ein Drucker, der in der Werkstatt
  // steht, ist keine Ueberschneidung, sondern der Normalfall.
  const data = withPrinter();
  const [room, printer] = data.areas;

  assert.equal(
    geometry.roomFits(geometry.boxOf(printer), printer, [room]), true,
    "der Drucker darf nicht in seine eigene Werkstatt");

  // Aus dem Haus darf er trotzdem nicht -- sonst stuende er im Garten.
  const outside = { ...printer, position: at(1.6, 0.5) };
  assert.equal(
    geometry.roomFits(geometry.boxOf(outside), outside, [room]), false);

  // Und ein Zimmer bleibt ein Zimmer: zwei davon uebereinander sind
  // weiterhin verboten.
  const second = { ...room, id: "zweit" };
  assert.equal(
    geometry.roomFits(geometry.boxOf(second), second, [room]), false);
});

test("ein Servicebereich wird nach dem Raum gezeichnet, nicht davor", () => {
  // Sonst malt der Raum ihn mit seinem eigenen Boden zu -- die Kaesten
  // stehen in Speicherreihenfolge uebereinander.
  // Die Kaesten gibt es nur im Editor -- angesehen wird auch eine
  // einzelne Etage als Zeichnung, nicht als HTML-Buehne.
  const view = panel(withPrinter(), { floor: "eg", edit: true });
  const html = view._stageHtml();
  assert.ok(html.indexOf('data-area="ender"') >
            html.indexOf('data-area="werkstatt"'),
    "der Drucker steht vor seiner Werkstatt im Markup");
  assert.match(html, /class="area[^"]*\bservice\b/);

  // Im Haus dieselbe Regel, und dort auch gegen die Tiefensortierung:
  // Der Drucker liegt weiter hinten als die Werkstattmitte.
  const house = panel(withPrinter(), { floor: null });
  const stack = house._stackHtml();
  assert.ok(stack.indexOf("Ender 3 Pro") > stack.indexOf("Werkstatt"));
});

test("ein Servicebereich bekommt ein Gehaeuse, keine Mauer", () => {
  // Eine Mauer sagt „hier hoert der Raum auf". Das ist die eine Aussage,
  // die bei einem Einbau falsch waere.
  const house = panel(withPrinter(), { floor: null });
  const stack = house._stackHtml();
  assert.match(stack, /class="service-inlay"/, "keine zweite Linie innen");
  assert.match(stack, /class="room [^"]*service"/);

  // Und die Werkstatt bekommt weiterhin ihre.
  assert.match(stack, /class="room-cap"/, "dem Zimmer fehlt die Mauer");
});

test("ein Geraet auf dem Drucker gehoert dem Drucker, nicht der Werkstatt", () => {
  // Der kleinere Bereich gewinnt, und genau das macht die Zusammenfassung
  // brauchbar: Was man auf den Drucker zieht, landet beim Drucker.
  const view = panel(withPrinter(), { floor: "eg" });
  assert.equal(view._areaAt(0.35, 0.45, "eg").id, "ender");
  assert.equal(view._areaAt(0.8, 0.8, "eg").id, "werkstatt");
});

test("die Bereichsarten heissen, was sie sind", () => {
  const view = panel(withPrinter(), { floor: "eg" });
  view._areaDialog = "ender";
  const html = view._areaDialogHtml();
  assert.match(html, /Service \(lokal\)/);
  assert.match(html, /Virtuell \(Cloud\)/);
  assert.match(html, /data-area-kind="service"/);
});

test("die Wolken liegen flach und direkt ueber dem Dach", () => {
  const sky = { id: "sky", virtual: true };
  const floors = [sky, { id: "og" }, { id: "eg" }, { id: "ug" }];
  const { rows } = geometry.rowsOf(floors);

  // Flach: eine Wolkenebene ist viel duenner als ein Stockwerk. Sonst ist
  // sie ein Dachgeschoss mit Wetter darauf.
  assert.ok(rows[0].depth < rows[1].depth / 2,
    `Wolke ${rows[0].depth} ist so tief wie ein Stockwerk ${rows[1].depth}`);

  // Direkt darueber: die Luft zwischen Wolke und Dach darf mehr sein als
  // zwischen zwei Stockwerken -- aber keine ganze Etage.
  const overRoof = rows[1].top - (rows[0].top + rows[0].depth);
  const betweenStoreys = rows[2].top - (rows[1].top + rows[1].depth);
  assert.ok(overRoof > betweenStoreys, "die Wolke klebt am Dach");
  assert.ok(overRoof < rows[1].depth,
    `${overRoof} ueber dem Dach ist mehr als ein ganzes Stockwerk`);
});

test("dem Haus gehoeren mindestens 65 Prozent der Bildhoehe", () => {
  const storeys = (count) =>
    ["a", "b", "c", "d", "e", "f"].slice(0, count).map((id) => ({ id }));

  for (const count of [1, 2, 3, 6]) {
    const floors = [{ id: "sky", virtual: true }, ...storeys(count)];
    const { rows, height } = geometry.rowsOf(floors);
    const house = rows.slice(1).reduce((sum, row) => sum + row.depth, 0);
    assert.ok(house / height >= 0.65 - 1e-9,
      `${count} Stockwerke bekommen nur ${(house / height * 100).toFixed(1)} %`);
  }

  // Und es ist eine Untergrenze, keine Zielgroesse: ein hohes Haus wird
  // nicht kuenstlich auf 65 Prozent heruntergedrueckt.
  const many = geometry.rowsOf([{ id: "sky", virtual: true }, ...storeys(6)]);
  const tall = many.rows.slice(1).reduce((sum, row) => sum + row.depth, 0);
  assert.ok(tall / many.height > 0.65, "die Zusage ist ein Boden, kein Deckel");
});

test("die Wolken belegen hoechstens ein Fuenftel des Bildes", () => {
  const storeys = (count) =>
    ["a", "b", "c", "d", "e", "f"].slice(0, count).map((id) => ({ id }));

  // Der Bungalow ist der Fall, der es bricht: mit einem einzigen
  // Stockwerk sind die 65 Prozent muehelos erfuellt, und die Wolke belegt
  // trotzdem ein Fuenftel, weil nichts sonst da ist, was Platz braucht.
  for (const count of [1, 2, 3, 6]) {
    const sky = { id: "sky", virtual: true };
    const { rows, height } = geometry.rowsOf([sky, ...storeys(count)]);
    // Die Wolkenebene samt der Luft, die nur ihretwegen darunter steht.
    const zone = rows[1].top - rows[0].top;
    assert.ok(zone / height <= 0.2 + 1e-9,
      `${count} Stockwerke: Wolken auf ${(zone / height * 100).toFixed(1)} %`);
  }
});

test("eine Etage mehr macht die Zeichnung hoeher, nicht enger", () => {
  const one = geometry.stackHeight([{ id: "eg" }]);
  const two = geometry.stackHeight([{ id: "eg" }, { id: "og" }]);
  assert.ok(two > one, "das Bild waechst mit dem Haus");
});

test("Shift schaltet das Raster ab, nicht die Grenzen", () => {
  assert.equal(geometry.snapTo(0.313, FRAME), 0.32);
  assert.equal(geometry.snapTo(0.313, FRAME, true), 0.313);
  assert.equal(geometry.snapTo(4, FRAME, true), 1, "ausserhalb ist kein Ort");
  assert.equal(geometry.snapTo(-4, FRAME, true), 0);
});

test("eine Wand in Reichweite gewinnt gegen das Raster", () => {
  // 0.5 ist ein Rasterpunkt, 0.507 waere darauf zurueckgefallen.
  assert.equal(geometry.magnetTo(0.507, [0.51], FRAME), 0.51);
  // Zu weit weg: das Raster entscheidet wieder.
  assert.equal(geometry.magnetTo(0.507, [0.9], FRAME), 0.5);
  // Shift schaltet auch den Magneten ab.
  assert.equal(geometry.magnetTo(0.507, [0.51], FRAME, true), 0.507);
});

test("eine kleinere Zeichnung wird mittig festgenagelt, keine grosse", () => {
  // Groesser als das Fenster: kein Spalt an beiden Enden.
  assert.deepEqual(geometry.panRange(1000, 2000, 1), [-1000, 0]);
  // Kleiner: beide Grenzen gleich, also genau in der Mitte.
  const [low, high] = geometry.panRange(1000, 400, 1);
  assert.equal(low, high);
  // Noch kein Layout: raten waere schlechter als nichts tun.
  assert.equal(geometry.panRange(0, 400, 1), null);
});

test("das Theme schlaegt Home Assistant schlaegt den Fallback des Hubs", () => {
  const theme = {
    state_colors: { online: "rebeccapurple" },
    fallback: { state_colors: { eigen: "teal" } },
  };
  assert.equal(colour.stateColour(theme, "online"), "rebeccapurple");
  assert.equal(colour.stateColour(theme, "offline"), colour.HA_COLOURS.offline);
  assert.equal(colour.stateColour(theme, "eigen"), "teal");
  assert.equal(colour.stateColour(theme, "nie gehoert"), colour.STATE_SPARE);
});

test("ein Provider ist so deutlich wie seine klarste sichtbare Ebene", () => {
  const layers = [
    { provider_id: "a", opacity: 0.2 },
    { provider_id: "a", opacity: 0.8 },
    { provider_id: "a", opacity: 1, visible: false },
    { provider_id: "b", opacity: 0.1 },
  ];
  assert.equal(colour.providerOpacity(layers, "a:eins"), 0.8);
  // Kein Wort dazu heisst voll da, nicht unsichtbar.
  assert.equal(colour.providerOpacity(layers, "c:eins"), 1);
});


// ── Die Bauzeichnung: was einen Grundriss lesbar macht ─────

/** Eine Etage mit einem Raum, der Oeffnungen hat. */
const withOpenings = (extra = {}) =>
  model({
    floors: [{ id: "eg", name: "EG", level: 0, icon: "", aspect: 1.6 }],
    areas: [
      {
        id: "wohnzimmer", name: "Wohnzimmer", floor_id: "eg", kind: "indoor",
        position: at(0.5, 0.5), size: { width: 0.6, height: 0.6 },
        ...extra,
      },
    ],
  });

test("a door is a swing, not just a gap", () => {
  // Eine Luecke allein sagt nur, dass die Wand aufhoert -- ein Durchgang
  // und eine Tuer saehen gleich aus. Blatt und Bogen sagen, wo sie
  // haengt und wohin sie aufgeht.
  const view = panel(withOpenings({
    doors: [{ side: 2, at: 0.5, width: 0.2 }],
  }), { floor: "eg" });
  const html = view._stageHtml();

  assert.match(html, /class="door-arc"/, "no swing");
  assert.match(html, /class="door-leaf"/, "no leaf");
  // Der Bogen ist abgetastet und keine SVG-Ellipse: die Projektion
  // schert das Bild, und eine gescherte Ellipse braucht Halbachsen und
  // Drehwinkel, die hier niemand hat.
  const arc = /class="door-arc" points="([^"]+)"/.exec(html);
  assert.ok(arc[1].split(" ").length > 6, "the arc is a corner, not a curve");
});

test("a window keeps its sill, or it is a doorway", () => {
  const view = panel(withOpenings({
    windows: [{ side: 2, at: 0.5, width: 0.25 }],
  }), { floor: "eg" });
  const html = view._stageHtml();

  assert.match(html, /class="window-glass"/, "no glass");
  // Flach ist die Wand ein Band von oben gesehen: das Fenster ist
  // duenneres Mauerwerk mit einer Scheibe darin. Eine Bruestung waere
  // die Wand *von der Seite* -- die gibt es nur im Stapel.
  assert.match(html, /class="window-band"/, "no masonry beside the glass");
  assert.doesNotMatch(html, /class="window-sill"/,
                      "eine Bruestung sieht man im Grundriss nicht");
  assert.doesNotMatch(html, /class="door-arc"/, "and it does not swing");

  // Und im Stapel steht sie: dort sieht man die Wand von der Seite.
  const upstairs = withOpenings({ windows: [{ side: 2, at: 0.5, width: 0.25 }] });
  upstairs.floors = [
    { id: "eg", name: "EG", level: 0, icon: "", aspect: 1.6 },
    { id: "og", name: "OG", level: 1, icon: "", aspect: 1.6 },
  ];
  assert.match(panel(upstairs, { floor: null })._stackHtml(),
               /class="window-sill"/);
});

test("a door in a shared wall belongs to the wall, not to the room", () => {
  // Von zwei Raeumen an derselben Wand zeichnet nur einer sie. Die Tuer
  // des anderen war damit unsichtbar: eingetragen in einer Wand, die
  // niemand malt.
  const data = model({
    floors: [{ id: "eg", name: "EG", level: 0, icon: "", aspect: 1.6 }],
    areas: [
      { id: "hinten", name: "Hinten", floor_id: "eg", kind: "indoor",
        position: at(0.5, 0.25), size: { width: 0.5, height: 0.5 },
        // Die Vorderkante des hinteren Raumes ist die Hinterkante des
        // vorderen -- und der vordere zeichnet sie.
        doors: [{ side: 2, at: 0.5, width: 0.2 }] },
      { id: "vorne", name: "Vorne", floor_id: "eg", kind: "indoor",
        position: at(0.5, 0.75), size: { width: 0.5, height: 0.5 } },
    ],
  });
  const html = panel(data, { floor: "eg" })._stageHtml();

  assert.match(html, /class="door-arc"/, "the neighbour's door vanished");
});

test("stairs are a run with a direction, not a hatch", () => {
  const data = model({
    floors: [{ id: "eg", name: "EG", level: 0, icon: "", aspect: 1.6 }],
    areas: [
      { id: "treppe", name: "Treppe", floor_id: "eg", kind: "indoor",
        position: at(0.5, 0.5), size: { width: 0.2, height: 0.5 } },
    ],
  });
  const html = panel(data, { floor: "eg" })._stageHtml();

  assert.match(html, /class="stair-run"/, "no run");
  assert.match(html, /class="tread"/, "no steps");
  assert.match(html, /class="stair-way"/, "which way is up?");
});

test("a balcony is something you stand on", () => {
  const data = model({
    floors: [{ id: "og", name: "OG", level: 1, icon: "", aspect: 1.6,
               has_outdoor: true }],
    areas: [
      { id: "balkon", name: "Balkon", floor_id: "og", kind: "outdoor",
        position: at(1.2, 0.5), size: { width: 0.3, height: 0.4 } },
    ],
  });
  const html = panel(data, { floor: "og" })._stageHtml();

  assert.match(html, /class="deck-seam"/, "an empty deck is a hole in the picture");
  // Flach ist das Gelaender ein Strich um den Belag: ein Zaun, den man
  // von der Seite sieht, gehoert in die Schraegansicht. Gesagt wird
  // dasselbe -- hier hoert das Haus auf und man steht trotzdem noch.
  assert.match(html, /class="deck-rail-flat"/, "and it still has a railing");
});

test("a room name that is wider than its room is broken and shrunk", () => {
  assert.deepEqual(roomLabelLines("Bad"), ["BAD"]);
  assert.deepEqual(
    roomLabelLines("Wohnzimmer / Esszimmer"),
    ["WOHNZIMMER /", "ESSZIMMER"],
    "broken at the slash, where a person would break it",
  );
  // Und wenn es immer noch nicht passt, wird der Name kleiner statt
  // breiter als sein Zimmer: "TREPPE" lag sonst quer ueber dem WC.
  assert.equal(labelFit("Bad", 400), 1, "a name that fits is not shrunk");
  assert.ok(labelFit("Wohnzimmer / Esszimmer", 40) < 1, "and one that does not, is");
  assert.ok(labelFit("Wohnzimmer / Esszimmer", 1) >= 0.34, "but never to nothing");
});

test("the drawing is as deep as the house is deep", () => {
  // Vorher eine feste Tiefe fuer jedes Haus: ein langgestrecktes
  // Reihenhaus wurde zum Quadrat gestaucht. Ein Zimmer, das im Grundriss
  // quadratisch ist, kam als Rechteck heraus.
  const flat = panel(model({
    floors: [{ id: "eg", name: "EG", level: 0, icon: "", aspect: 3 }],
  }), { floor: "eg" });
  const deep = panel(model({
    floors: [{ id: "eg", name: "EG", level: 0, icon: "", aspect: 1 }],
  }), { floor: "eg" });

  const depthOf_ = (view) => view._project(0, 0, 1).y - view._project(0, 0, 0).y;
  assert.ok(depthOf_(flat) < depthOf_(deep), "both houses are drawn alike");
  // Die Breite bleibt: das Haus fuellt die Zeichnung, die Tiefe folgt.
  assert.equal(
    Math.round(flat._project(0, 1, 0).x - flat._project(0, 0, 0).x),
    Math.round(deep._project(0, 1, 0).x - deep._project(0, 0, 0).x),
  );
});

test("one storey is drawn like the house, and edited flat", () => {
  const data = model();
  const looking = panel(data, { floor: "eg" });
  assert.equal(looking._solo, true);
  assert.match(looking._stageHtml(), /class="stack"/,
               "a single floor is a drawing, not a board of boxes");

  const editing = panel(data, { floor: "eg", edit: true });
  assert.equal(editing._solo, false);
  assert.match(editing._stageHtml(), /class="stage/,
               "and dragging happens where a pixel is a plan point");
});

test("windows are added, moved and removed like doors", () => {
  const view = panel(withOpenings(), { floor: "eg", edit: true });
  view._areaDialog = "wohnzimmer";
  const area = view._model.areas[0];

  view._onClick({ composedPath: () => [element({ "data-window-add": "2" })] });
  const [section, id, values] = view._written[view._written.length - 1];
  assert.equal(section, "areas");
  assert.equal(id, "wohnzimmer");
  assert.deepEqual(values.windows, [{ side: 2, at: 0.5, width: 0.2 }]);

  area.windows = values.windows;
  view._onInput(
    { composedPath: () => [element({ "data-window": "0",
                                     "data-window-field": "width" })],
      target: { getAttribute: (name) => (
        { "data-window": "0", "data-window-field": "width" }[name] ?? null),
        value: "0.4" } },
    true,
  );
  assert.equal(
    view._written[view._written.length - 1][2].windows[0].width, 0.4,
    "the slider writes the whole list back",
  );

  view._onClick({ composedPath: () => [element({ "data-window-remove": "0" })] });
  assert.deepEqual(view._written[view._written.length - 1][2].windows, []);
});

test("the editor offers windows as well as doors", () => {
  const html = doorsHtml({
    id: "x", name: "X", kind: "indoor",
    position: { x: 0.5, y: 0.5 }, size: { width: 0.4, height: 0.4 },
  });
  assert.match(html, /<h3>Türen<\/h3>/);
  assert.match(html, /<h3>Fenster<\/h3>/);
  assert.match(html, /data-window-add="0"/);
});


// ── Der Maßstab: was dransteht, muss stimmen ───────────────

const measured = (aspect) =>
  model({
    floors: [{ id: "eg", name: "EG", level: 0, icon: "", aspect,
               metres: 12 }],
    areas: [
      { id: "kueche", name: "Küche", floor_id: "eg", kind: "indoor",
        position: at(0.5, 0.5), size: { width: 0.4, height: 0.5 } },
    ],
  });

test("a room's depth is measured against the depth of the house", () => {
  // Der Fehler, der lange im Bild stand: die Tiefe wurde mit der
  // *Breite* des Hauses multipliziert, als waere es quadratisch. Bei
  // einem Haus im Standardverhaeltnis war jede Tiefenangabe damit um
  // sechzig Prozent zu gross.
  const view = panel(measured(2), { edit: true });
  view._meters = true;

  // 12 m breit, halb so tief: 6 m. Der Raum nimmt 0,4 der Breite und
  // 0,5 der Tiefe ein -- 4,8 m auf 3,0 m.
  assert.match(view._areasHtml(), /class="area-dim">4,8 × 3,0 m</);
});

test("the same room, in a house of another shape, is another room", () => {
  const view = panel(measured(1), { edit: true });
  view._meters = true;
  // Quadratisches Haus: 12 m tief, also 0,5 davon = 6,0 m.
  assert.match(view._areasHtml(), /class="area-dim">4,8 × 6,0 m</);
});

test("the plot is measured the same way as the rooms", () => {
  const data = measured(2);
  data.floors[0].plot = [
    { x: -0.25, y: -0.5 }, { x: 1.25, y: -0.5 },
    { x: 1.25, y: 1.5 }, { x: -0.25, y: 1.5 },
  ];
  const view = panel(data, { edit: true });
  view._meters = true;

  // 1,5 Hausbreiten quer = 18 m, 2 Haustiefen tief = 12 m.
  assert.match(view._metersHtml(), /Grundstück 18,0 × 12,0 m/);
});

test("the depth is typed in metres, and stored as the ratio", () => {
  // Vorher gab es die Tiefe nur als Regler "Seitenverhaeltnis" von 0,5
  // bis 3 -- eine Zahl, die niemand an seinem Haus nachmessen kann.
  const view = panel(measured(2), { edit: true });
  view._meters = true;
  assert.match(view._metersHtml(), /value="6"[^>]*data-house-depth/,
               "twelve metres wide at 2:1 is six metres deep");

  view._onInput(
    { composedPath: () => [element({ "data-house-depth": "1" })],
      target: { getAttribute: (name) =>
        (name === "data-house-depth" ? "1" : null), value: "8" } },
    true,
  );
  const [section, id, values] = view._written[view._written.length - 1];
  assert.equal(section, "floors");
  assert.equal(id, "eg");
  assert.ok(Math.abs(values.aspect - 12 / 8) < 1e-9,
            "twelve wide and eight deep is three to two");
});

test("the flat plan is a true plan: one scale for both axes", () => {
  // Die Buehne bekommt das Seitenverhaeltnis von Haus mal Rahmen. Genau
  // das macht sie massstaeblich: ein Meter quer ist so lang wie ein
  // Meter in die Tiefe. Stimmte das nicht, waere jede Bemassung daneben,
  // egal wie richtig sie gerechnet ist.
  const view = panel(measured(2.5), { edit: true });
  const frame = view._frame;
  const ratio = Number(
    /aspect-ratio:([0-9.]+)/.exec(view._stageHtml())[1],
  );
  // Pixel je Meter, quer und in die Tiefe, an einer Buehne von 1000px.
  const wide = 1000;
  const high = wide / ratio;
  const perMetreX = (wide / frame.span) / metresAcross(1, view._floor);
  const perMetreY = (high / (frame.spanY ?? frame.span)) /
    metresDeep(1, view._floor);
  assert.ok(Math.abs(perMetreX / perMetreY - 1) < 1e-9,
            "the plan is stretched in one direction");
});


// ── Was jemand gezeichnet hat, bleibt gezeichnet ───────────

const drawnOn = () => {
  const data = model({
    floors: [{ id: "eg", name: "EG", level: 0, icon: "", aspect: 1.6,
               has_outdoor: true, outdoor_margin: 0.2,
               plot: [{ x: -0.2, y: -0.2 }, { x: 1.2, y: -0.2 },
                      { x: 1.2, y: 1.2 }, { x: -0.2, y: 1.2 }] }],
    areas: [
      { id: "wohnzimmer", name: "Wohnzimmer", floor_id: "eg", kind: "indoor",
        position: at(0.5, 0.5), size: { width: 0.5, height: 0.5 } },
    ],
  });
  data.shapes = [{
    id: "einfahrt", floor_id: "eg", name: "Einfahrt", color: "",
    points: [{ x: -0.15, y: 1.0 }, { x: 0.4, y: 1.0 },
             { x: 0.4, y: 1.15 }, { x: -0.15, y: 1.15 }],
  }];
  return data;
};

test("a drawn plot survives the move to the drawing", () => {
  // Gezogen wird im flachen Editor, angesehen in der Bauzeichnung. Bis
  // hierher war das Grundstueck nur im Werkzeug zu sehen, mit dem es
  // entstanden ist -- also fast nie.
  const html = panel(drawnOn(), { floor: "eg" })._stageHtml();
  assert.match(html, /class="plane-plot"/, "the plot vanished");
});

test("a shape somebody drew is in the picture, with its name", () => {
  const html = panel(drawnOn(), { floor: "eg" })._stageHtml();
  assert.match(html, /class="plane-shape"/);
  assert.match(html, /class="plane-shape-name">\s*Einfahrt/);
});

test("a room in the drawing can still be pointed at", () => {
  // Die gezeichnete Kontur ist eine Linie, und eine Linie trifft man
  // nicht: ohne eine eigene Trefferflaeche liess sich in der
  // Bauzeichnung kein Raum mehr auswaehlen und kein Raummenue oeffnen.
  const view = panel(drawnOn(), { floor: "eg" });
  const html = view._stageHtml();
  assert.match(html, /class="room-hit"[^>]*data-area="wohnzimmer"/s);

  const target = element({ "data-area": "wohnzimmer" });
  assert.deepEqual(view._menuFor([target]), { kind: "area", id: "wohnzimmer" });
});

test("a device on top of a room still means the device", () => {
  // Die Trefferflaeche darf nicht das schlucken, was auf ihr steht.
  const view = panel(drawnOn(), { floor: "eg" });
  const node = element({ "data-node": "a:x" });
  const room = element({ "data-area": "wohnzimmer" });
  assert.deepEqual(view._menuFor([node, room]), { kind: "node", id: "a:x" });
});

// ── Flach ist flach ────────────────────────────────────────
//
// Die Flucht ist die Aussage "mehrere Stockwerke uebereinander". Eine
// Etage macht diese Aussage nicht, und was ohne sie bliebe, ist eine
// schiefe Zeichnung: keine rechten Winkel, Aussenwaende als Baender
// quer durchs Bild, Geraete auf einer Mauerkrone statt im Raum. Ein
// Grundriss ist von oben gesehen -- deshalb heisst er so.

test("a single floor is drawn straight, the stack in perspective", () => {
  const twoFloors = model({
    floors: [
      { id: "eg", name: "Erdgeschoss", level: 0, icon: "" },
      { id: "og", name: "Obergeschoss", level: 1, icon: "" },
    ],
  });
  const alone = panel(twoFloors, { floor: "eg" });
  const stack = panel(twoFloors, { floor: null });

  // Die Hinterkante genauso breit wie die Vorderkante: das ist die
  // Definition von "keine Flucht", und sie haelt in beide Richtungen.
  const width = (view, y) =>
    view._project(0, 1, y).x - view._project(0, 0, y).x;
  assert.equal(width(alone, 0).toFixed(6), width(alone, 1).toFixed(6),
               "a plan has no vanishing point");
  assert.ok(width(stack, 0) < width(stack, 1),
            "and the stack still has one");

  // Und rechte Winkel bleiben rechte Winkel: die Vorderkante ist
  // waagerecht, die Flanke senkrecht.
  assert.equal(alone._project(0, 0, 0).y.toFixed(6),
               alone._project(0, 1, 0).y.toFixed(6));
  assert.equal(alone._project(0, 0, 0).x.toFixed(6),
               alone._project(0, 0, 1).x.toFixed(6));
});

test("a square room is square on a floor, and squashed in the stack", () => {
  // Flach ist das Bild ein Grundriss: ein Zimmer, das quadratisch ist,
  // ist im Bild quadratisch. Die Stauchung gehoert in die Schraege --
  // dort wird kuerzer, was vom Betrachter wegfuehrt.
  const data = model({
    floors: [
      { id: "eg", name: "EG", level: 0, icon: "", aspect: 1 },
      { id: "og", name: "OG", level: 1, icon: "" },
    ],
    areas: [],
  });
  const alone = panel(data, { floor: "eg" });
  const across = alone._project(0, 1, 0).x - alone._project(0, 0, 0).x;
  const deep = alone._project(0, 0, 1).y - alone._project(0, 0, 0).y;
  assert.equal(Math.round(across), Math.round(deep),
               "a house as deep as it is wide is drawn that way");

  const stack = panel(data, { floor: null });
  assert.ok(
    stack._project(0, 0, 1).y - stack._project(0, 0, 0).y < deep,
    "the stack squashes what leads away from the viewer",
  );
});

test("a plan draws walls as bands, not as standing faces", () => {
  const data = model({
    floors: [
      { id: "eg", name: "EG", level: 0, icon: "" },
      { id: "og", name: "OG", level: 1, icon: "" },
    ],
  });

  const flat = panel(data, { floor: "eg" })._stageHtml();
  assert.match(flat, /class="room-cap"/, "the wall is there");
  assert.doesNotMatch(flat, /class="room-wall"/, "it just does not stand up");
  assert.doesNotMatch(flat, /class="shell-face"/);
  assert.doesNotMatch(flat, /class="window-sill"/,
                      "a sill is a face of a wall, and there is no face");

  const stack = panel(data, { floor: null })._stackHtml();
  assert.match(stack, /class="room-wall"/, "and in the stack it does");
});

test("every floor is drawn through the same window", () => {
  // Vorher rahmte sich jede Etage selbst: das Erdgeschoss mit
  // Grundstueck kam klein heraus, das Obergeschoss ohne fuellte das
  // Blatt, und die Wolkenebene mit ihrem einen Bereich nahm den ganzen
  // Bildschirm ein. Drei Etagen desselben Hauses in drei Groessen --
  // und beim Umschalten sprang der Massstab.
  const data = model({
    floors: [
      { id: "eg", name: "EG", level: 0, icon: "", has_outdoor: true },
      { id: "og", name: "OG", level: 1, icon: "" },
    ],
    areas: [
      { id: "wohnzimmer", name: "Wohnzimmer", floor_id: "eg", kind: "indoor",
        position: at(0.5, 0.5), size: { width: 0.4, height: 0.4 } },
      { id: "garten", name: "Garten", floor_id: "eg", kind: "outdoor",
        position: at(1.2, 0.5), size: { width: 0.3, height: 0.9 } },
      { id: "bad", name: "Bad", floor_id: "og", kind: "indoor",
        position: at(0.5, 0.5), size: { width: 0.4, height: 0.4 } },
    ],
  });

  const eg = panel(data, { floor: "eg" });
  const og = panel(data, { floor: "og" });
  assert.deepEqual(og._frame, eg._frame,
                   "the upper floor sees the same ground as the lower one");

  // Und damit ist ein Bildpunkt auf beiden Etagen derselbe Ort: wer oben
  // eine Wand ueber die von unten legen will, kann sie treffen.
  assert.deepEqual(og._project(0, 0.5, 0.5), eg._project(0, 0.5, 0.5));
});

test("the drawn grid is the grid things snap to", () => {
  // Ein gezeichnetes Raster, das anders steht als das, worauf gefangen
  // wird, ist schlimmer als keins: man zielt auf eine Linie und landet
  // daneben, ohne zu verstehen warum. Vorher waren es feste 4 % der
  // Buehne, waehrend `snapTo` auf 2 % der *Hausbreite* rastete -- bei
  // einem Haus mit Garten hatte keine gezeichnete Linie eine Entsprechung.
  const data = model({
    floors: [
      { id: "eg", name: "EG", level: 0, icon: "", has_outdoor: true },
      { id: "og", name: "OG", level: 1, icon: "" },
    ],
    areas: [
      { id: "wohnzimmer", name: "Wohnzimmer", floor_id: "eg", kind: "indoor",
        position: at(0.5, 0.5), size: { width: 0.4, height: 0.4 } },
      { id: "garten", name: "Garten", floor_id: "eg", kind: "outdoor",
        position: at(1.2, 0.5), size: { width: 0.3, height: 0.9 } },
    ],
  });
  const view = panel(data, { floor: "eg", edit: true });
  const html = view._stageHtml();

  const step = /--grid-x:([\d.]+)%/.exec(html);
  assert.ok(step, "die Buehne sagt nicht, wie weit ihr Raster ist");
  assert.equal(
    Number(step[1]).toFixed(3),
    ((GRID_STEP / view._frame.span) * 100).toFixed(3),
    "die gezeichnete Linie steht dort, wo eingerastet wird",
  );

  // Und auf jeder Etage dieselbe Strecke: der Rahmen ist einer fuer alle.
  const upstairs = panel(data, { floor: "og", edit: true })._stageHtml();
  assert.equal(/--grid-x:([\d.]+)%/.exec(upstairs)[1], step[1]);
  assert.equal(
    /aspect-ratio:([\d.]+)/.exec(upstairs)[1],
    /aspect-ratio:([\d.]+)/.exec(html)[1],
    "und dieselbe Buehnenform, sonst ist der Editor pro Reiter anders gross",
  );
});

test("a dragged wall lands on the neighbour's wall, not near it", () => {
  // Das ist es, was gleich grosse Zimmer ueberhaupt erst zumutbar macht:
  // grob hinschieben, exakt landen -- ohne eine Zahl einzutippen.
  const lines = { x: [0.4], y: [] };
  const frame = { min: 0, span: 1 };
  assert.equal(magnetTo(0.415, lines.x, frame), 0.4, "close enough is exact");
  // Ausser Reichweite faellt es auf das Raster zurueck, und nicht
  // irgendwohin.
  assert.equal(magnetTo(0.51, lines.x, frame).toFixed(2), "0.52");
  // Shift schaltet beides ab -- Magnet wie Raster.
  assert.equal(magnetTo(0.415, lines.x, frame, true), 0.415);
});

// ── Der Schacht ────────────────────────────────────────────

const withShaft = () =>
  model({
    floors: [
      { id: "eg", name: "EG", level: 0, icon: "" },
      { id: "og", name: "OG", level: 1, icon: "" },
    ],
    shapes: [
      { id: "kamin", floor_id: "eg", name: "Schornstein", color: "",
        shaft: true,
        points: [{ x: 0.45, y: 0.4 }, { x: 0.55, y: 0.4 },
                 { x: 0.55, y: 0.5 }, { x: 0.45, y: 0.5 }] },
      { id: "flur", floor_id: "eg", name: "Flur", color: "#8899aa",
        points: [{ x: 0.1, y: 0.1 }, { x: 0.3, y: 0.1 }, { x: 0.3, y: 0.3 }] },
    ],
  });

test("a shaft stands on every floor, a drawn area on its own", () => {
  // Ein Schornstein, der im Erdgeschoss steht und im Obergeschoss nicht,
  // ist kein Schornstein, sondern ein Loch in der Zeichnung.
  const data = withShaft();
  const downstairs = panel(data, { floor: "eg" })._stageHtml();
  const upstairs = panel(data, { floor: "og" })._stageHtml();

  assert.match(downstairs, /class="plane-shaft"/);
  assert.match(upstairs, /class="plane-shaft"/, "der Schacht hoert oben auf");
  assert.match(downstairs, /class="plane-shape"/, "die Flaeche fehlt unten");
  assert.doesNotMatch(upstairs, /class="plane-shape"/,
                      "eine gezeichnete Flaeche gehoert ihrer Etage");
});

test("a shaft is masonry, not a coloured patch", () => {
  const data = withShaft();
  data.shapes[0].color = "#ff0000";
  const html = panel(data, { floor: "eg" })._stageHtml();

  // Die Schraffur macht die Aussage: hier ist Masse und kein Raum. Eine
  // eigene Farbe wuerde dagegen sagen "markierter Bereich".
  assert.doesNotMatch(html, /class="plane-shaft"[^>]*fill:#ff0000/,
                      "Mauerwerk ist Mauerwerk");
});

test("a shaft survives the round trip through the store", () => {
  const view = panel(withShaft(), { floor: "eg", edit: true });
  view._renameShape("flur", { shaft: true });

  const [, , values] = view._written[view._written.length - 1];
  const written = values.custom_shapes.find((shape) => shape.id === "flur");
  assert.equal(written.shaft, true, "sonst ist der Schacht nach dem Neuladen weg");
  const kamin = values.custom_shapes.find((shape) => shape.id === "kamin");
  assert.equal(kamin.shaft, true, "und der andere bleibt einer");
});

// ── Leitplanken ────────────────────────────────────────────

test("a room does not walk through its neighbour, or out of the house", () => {
  const wohnzimmer = {
    id: "wohnzimmer", name: "Wohnzimmer", floor_id: "eg", kind: "indoor",
    position: at(0.25, 0.5), size: { width: 0.5, height: 1 },
  };
  const kueche = {
    id: "kueche", name: "Küche", floor_id: "eg", kind: "indoor",
    position: at(0.75, 0.5), size: { width: 0.5, height: 1 },
  };
  const garten = {
    id: "garten", name: "Garten", floor_id: "eg", kind: "outdoor",
    position: at(1.2, 0.5), size: { width: 0.3, height: 1 },
  };
  const box = (area) => ({
    left: area.position.x - area.size.width / 2,
    right: area.position.x + area.size.width / 2,
    top: area.position.y - area.size.height / 2,
    bottom: area.position.y + area.size.height / 2,
  });

  // Wand an Wand: das ist das Ziel und keine Ueberschneidung.
  assert.equal(roomFits(box(wohnzimmer), wohnzimmer, [kueche]), true);

  // Einen Schritt weiter nach rechts, und es laege im Nachbarn.
  const through = { ...box(wohnzimmer), left: 0.1, right: 0.6 };
  assert.equal(roomFits(through, wohnzimmer, [kueche]), false);

  // Und aus dem Haus hinaus geht auch nicht -- ein Zimmer neben dem Haus
  // ist kein Zimmer.
  const outside = { left: 1.05, right: 1.4, top: 0.2, bottom: 0.6 };
  assert.equal(roomFits(outside, wohnzimmer, []), false);

  // Fuer den Garten gilt beides nicht: er liegt draussen, das ist seine
  // ganze Aufgabe.
  assert.equal(roomFits(box(garten), garten, [kueche]), true);
});

test("the drag stops at the wall instead of sliding over it", () => {
  const data = model({
    floors: [{ id: "eg", name: "EG", level: 0, icon: "" }],
    areas: [
      { id: "a", name: "A", floor_id: "eg", kind: "indoor",
        position: at(0.25, 0.5), size: { width: 0.5, height: 1 } },
      { id: "b", name: "B", floor_id: "eg", kind: "indoor",
        position: at(0.75, 0.5), size: { width: 0.5, height: 1 } },
    ],
  });
  const view = panel(data, { floor: "eg", edit: true });

  assert.equal(
    view._roomMayLie({ left: 0, right: 0.5, top: 0, bottom: 1 }, "a"),
    true,
    "an seinem Platz darf es liegen",
  );
  assert.equal(
    view._roomMayLie({ left: 0.3, right: 0.8, top: 0, bottom: 1 }, "a"),
    false,
    "im Nachbarn nicht",
  );
});

// ── Der Wandgraph ──────────────────────────────────────────
//
// Der Kern des neuen Wandmodells, noch ohne Editor darauf: Waende sind
// eigene Dinge, Raeume sind die Flaechen dazwischen. Geschlossenheit ist
// damit keine Pruefung mehr, sondern die Datenstruktur -- ein Umlauf, der
// sich nicht schliesst, ist keine Flaeche und kommt gar nicht erst vor.

const box = (id, x, y, width, height) => ({
  id, position: { x, y }, size: { width, height },
});

test("two rooms side by side share one wall, not two", () => {
  const plan = planOf([box("a", 0.25, 0.5, 0.5, 1), box("b", 0.75, 0.5, 0.5, 1)]);

  // Sechs Ecken und sieben Waende: acht waeren zwei Waende an derselben
  // Stelle, und genau das war der alte Zustand.
  assert.equal(plan.corners.size, 6);
  assert.equal(plan.walls.size, 7);

  const faces = facesOf(plan);
  assert.equal(faces.length, 2, "zwei Zimmer sind zwei Flaechen");
  for (const face of faces) {
    assert.equal(face.area.toFixed(3), "0.500");
  }
  assert.deepEqual(checkPlan(plan).crossings, [], "nichts kreuzt sich");
});

test("a wall that sticks into the room is allowed, and known", () => {
  // Das war im Kastenmodell schlicht nicht darstellbar: eine Mauer, die
  // in den Raum ragt und nirgends ankommt, hatte keinen Ort.
  const plan = planOf([box("a", 0.5, 0.5, 1, 1)]);
  const foot = addCorner(plan, 0.5, 0);
  const tip = addCorner(plan, 0.5, 0.4);
  addWall(plan, foot, tip, {});
  planarize(plan);

  const faces = facesOf(plan);
  assert.equal(faces.length, 1, "der Raum bleibt ein Raum");
  assert.equal(faces[0].area.toFixed(3), "1.000",
               "eine Wand darin nimmt ihm keine Flaeche");

  const report = checkPlan(plan);
  assert.deepEqual(report.loose, [tip.id],
                   "genau ein loses Ende: die Spitze der Wand");
  assert.equal(report.closed, true, "und der Grundriss bleibt gueltig");
});

test("a wall growing out of another one gets a corner where they meet", () => {
  // Sonst ist es im Bild ein Anschluss und im Graphen nichts: zwei Dinge,
  // die nichts voneinander wissen, und ein Raum, der an der Stelle ins
  // Nichts laeuft.
  const plan = planOf([box("a", 0.5, 0.5, 1, 1)]);
  const before = plan.walls.size;
  addWall(plan, addCorner(plan, 0.3, 0), addCorner(plan, 0.3, 0.5), {});
  planarize(plan);

  assert.ok(plan.walls.size > before + 1,
            "die getroffene Wand wurde geteilt");
  assert.ok(
    [...plan.corners.values()].some(
      (corner) => corner.x.toFixed(2) === "0.30" && corner.y.toFixed(2) === "0.00",
    ),
    "und an der Stossstelle steht eine Ecke",
  );
});

test("two walls that cross are cut at the crossing", () => {
  const plan = emptyPlan();
  addWall(plan, addCorner(plan, 0, 0.5), addCorner(plan, 1, 0.5), {});
  addWall(plan, addCorner(plan, 0.5, 0), addCorner(plan, 0.5, 1), {});
  planarize(plan);

  assert.equal(plan.walls.size, 4, "aus zwei Waenden werden vier Stuecke");
  assert.deepEqual(checkPlan(plan).crossings, [],
                   "danach kreuzt sich nichts mehr");
});

test("corners that mean the same point are one corner", () => {
  // Zwei Kaesten, die um ein Tausendstel danebenliegen, waren im alten
  // Modell zwei Waende mit einem Spalt -- und den Spalt sieht niemand,
  // bevor er im Bild steht.
  const plan = planOf([
    box("a", 0.25, 0.5, 0.5, 1),
    box("b", 0.7505, 0.5, 0.4990, 1),
  ]);

  assert.equal(plan.corners.size, 6, "die krumme Kante ist dieselbe Kante");
  assert.equal(facesOf(plan).length, 2);
});

test("a window is thinner masonry with glass in it, not a hole", () => {
  // Als Luecke gezeichnet sah eine Wand mit Fenster aus wie eine Wand,
  // die aufhoert -- ein Loch im Haus. Ein Loch ist eine Tuer.
  const data = model({
    floors: [{ id: "eg", name: "EG", level: 0, icon: "" }],
    areas: [
      { id: "wohnzimmer", name: "Wohnzimmer", floor_id: "eg", kind: "indoor",
        position: at(0.5, 0.5), size: { width: 0.6, height: 0.6 },
        windows: [{ side: 0, at: 0.5, width: 0.3 }],
        doors: [{ side: 2, at: 0.5, width: 0.2 }] },
    ],
  });
  const html = panel(data, { floor: "eg" })._stageHtml();

  assert.match(html, /class="window-band"/, "das Fenster hat kein Mauerwerk");
  assert.match(html, /class="window-glass"/, "und keine Scheibe");

  // Die Tuer dagegen unterbricht die Wand wirklich: ohne sie waere die
  // Vorderwand ein Stueck, mit ihr sind es zwei.
  const withoutDoor = { ...data, areas: [{ ...data.areas[0], doors: [] }] };
  const runs = (markup) => (markup.match(/class="room-cap"/g) || []).length;
  assert.ok(
    runs(html) > runs(panel(withoutDoor, { floor: "eg" })._stageHtml()),
    "eine Tuer laesst links und rechts je ein Stueck Wand stehen",
  );
});

test("an opening can be given in metres, and is stored as a share", () => {
  // Ein Regler von 0,05 bis 0,9 sagt niemandem, ob die Tuer 90 cm hat.
  // Gespeichert bleibt trotzdem der Anteil der Wand: sonst gaebe es zwei
  // Zahlen fuer dieselbe Tuer, und wer die Wand verschiebt, muesste die
  // Tuer hinterherpflegen.
  const data = model({
    floors: [{ id: "eg", name: "EG", level: 0, icon: "", metres: 10,
               aspect: 1 }],
    areas: [
      { id: "wohnzimmer", name: "Wohnzimmer", floor_id: "eg", kind: "indoor",
        position: at(0.5, 0.5), size: { width: 0.5, height: 0.5 },
        doors: [{ side: 0, at: 0.5, width: 0.2 }] },
    ],
  });
  const view = panel(data, { floor: "eg", edit: true });
  view._meters = true;
  view._areaDialog = "wohnzimmer";

  // Die hintere Wand ist eine halbe Hausbreite lang: 5 m.
  assert.deepEqual(view._sideMetres(data.areas[0]), [5, 5, 5, 5]);

  const field = {
    value: "0.9",
    getAttribute: (name) =>
      ({ "data-door": "0", "data-door-field": "width-metres" })[name] ?? null,
  };
  view._onInput({ target: field }, true);
  const [, , values] = view._written[view._written.length - 1];
  assert.equal(values.doors[0].width.toFixed(3), "0.180",
               "90 cm auf 5 m Wand sind 0,18 der Wand");
});

test("a sliding door runs along the wall instead of swinging into it", () => {
  // Ein Bogen ist die Aussage "hier braucht es Platz zum Aufschlagen".
  // Bei einer Schiebetuer ist die falsch -- wer eine einbaut, tut das
  // meistens genau deshalb.
  const withDoor = (kind) =>
    model({
      floors: [{ id: "eg", name: "EG", level: 0, icon: "" }],
      areas: [
        { id: "wohnzimmer", name: "Wohnzimmer", floor_id: "eg", kind: "indoor",
          position: at(0.5, 0.5), size: { width: 0.6, height: 0.6 },
          doors: [{ side: 0, at: 0.4, width: 0.2, ...(kind ? { kind } : {}) }] },
      ],
    });

  const swinging = panel(withDoor(), { floor: "eg" })._stageHtml();
  assert.match(swinging, /class="door-arc"/, "ohne Angabe bleibt es eine Drehtuer");
  assert.doesNotMatch(swinging, /class="door-panel"/);

  const sliding = panel(withDoor("slide"), { floor: "eg" })._stageHtml();
  assert.match(sliding, /class="door-panel"/, "das Blatt fehlt");
  assert.match(sliding, /class="door-rail"/, "und die Schiene");
  assert.doesNotMatch(sliding, /class="door-arc"/,
                      "eine Schiebetuer schlaegt nicht auf");

  // Die Luecke in der Wand bleibt dieselbe: durchgehen kann man durch
  // beide, und der Graph schneidet sie gleich.
  const gaps = (markup) => (markup.match(/class="room-cap"/g) || []).length;
  assert.equal(gaps(sliding), gaps(swinging));
});

test("the kind of a door survives editing another door in the room", () => {
  // Geschrieben wird immer die ganze Liste -- ohne dass "kind" die
  // Buchhaltung ueberlebt, faellt die Schiebetuer beim naechsten
  // Handgriff auf Drehtuer zurueck.
  const data = model({
    floors: [{ id: "eg", name: "EG", level: 0, icon: "" }],
    areas: [
      { id: "wohnzimmer", name: "Wohnzimmer", floor_id: "eg", kind: "indoor",
        position: at(0.5, 0.5), size: { width: 0.6, height: 0.6 },
        doors: [
          { side: 0, at: 0.3, width: 0.2, kind: "slide" },
          { side: 2, at: 0.5, width: 0.2 },
        ] },
    ],
  });
  const view = panel(data, { floor: "eg", edit: true });
  view._areaDialog = "wohnzimmer";

  view._onInput({
    target: {
      value: "0.6",
      getAttribute: (name) =>
        ({ "data-door": "1", "data-door-field": "at" })[name] ?? null,
    },
  }, true);

  const [, , values] = view._written[view._written.length - 1];
  assert.equal(values.doors[0].kind, "slide", "die Schiebetuer ist keine mehr");
  assert.equal(values.doors[1].at, 0.6);
});

test("dragging a shared wall moves both rooms, not neither", () => {
  // Seit die Raeume das Haus fuellen, stand der Nachbar an jeder
  // Zwischenwand -- und die Leitplanke hielt den Zug an. Eine Wand liess
  // sich damit gar nicht mehr bewegen: man kam nur noch an die Ecken.
  //
  // Eine geteilte Wand gehoert beiden Raeumen. Sie zu ziehen heisst:
  // einer wird groesser, der andere kleiner. Das ist dieselbe Bewegung,
  // nur von zwei Seiten aus beschrieben.
  const data = model({
    floors: [{ id: "eg", name: "EG", level: 0, icon: "" }],
    areas: [
      { id: "links", name: "Links", floor_id: "eg", kind: "indoor",
        position: at(0.25, 0.5), size: { width: 0.5, height: 1 } },
      { id: "rechts", name: "Rechts", floor_id: "eg", kind: "indoor",
        position: at(0.75, 0.5), size: { width: 0.5, height: 1 } },
    ],
  });
  const view = panel(data, { floor: "eg", edit: true });

  assert.deepEqual(view._wallPartners("links", "e"), [{ id: "rechts", edge: "w" }],
                   "die rechte Wand des linken Raumes ist die linke des rechten");
  assert.deepEqual(view._wallPartners("links", "w"), [],
                   "an der Aussenwand haengt niemand");

  // Und die Kante wandert wirklich mit.
  const rechts = data.areas[1];
  assert.deepEqual(view._withEdgeAt(rechts, "w", 0.6), {
    left: 0.6, right: 1, top: 0, bottom: 1,
  });
});

test("the search box takes no room until it is used", () => {
  // Die Etagen sind die erste Frage; suchen tut man danach. Das
  // Suchfeld war trotzdem immer 120px breit -- auf einem schmalen Panel
  // nahm es der Reiterleiste die halbe Zeile, und die letzten Etagen
  // lagen darunter.
  const style = styleSheet();

  assert.match(style, /\.search input \{[^}]*width:0/,
               "zugeklappt ist es die Lupe");
  assert.match(
    style,
    /\.search:focus-within input, \.search input:not\(:placeholder-shown\) \{\s*width:120px/,
    "und macht sich auf, wenn jemand hineintippt oder etwas darin steht",
  );
  // Und es darf schrumpfen, statt die Reiter zu verdraengen.
  assert.match(style, /\.search \{[^}]*flex:0 1 auto/);
  assert.match(style, /\.search \{[^}]*min-width:0/);
});

test("a flat window fills its height with the plan, not with black", () => {
  // Telefon im Querformat, halbhohes Panel: dort ist Hoehe das Knappe
  // und Breite das, was im Ueberfluss da ist. Der Plan bekam sein
  // Seitenverhaeltnis trotzdem aus der Breite und wurde zu einem
  // Streifen in der Mitte, links und rechts schwarz.
  const style = styleSheet();
  const short = style.slice(style.indexOf("@media (max-height: 640px)"));
  assert.ok(short, "kein Fall fuer ein flaches Fenster");

  // Der Ausschnitt fuellt inzwischen ohnehin beide Achsen; was im
  // flachen Fenster bleibt, ist alles daneben kleiner zu machen.
  assert.match(short, /\.viewport \{[^}]*width:100%/);
  assert.match(short, /main \{[^}]*min-height:0/,
               "sonst gibt der Kasten die Hoehe nicht her");
  assert.match(short, /\.legend\.open \{[^}]*overflow-y:auto/,
               "die Legende rollt, statt den Plan nach oben zu schieben");
});

// ── Die Kopfzeile ──────────────────────────────────────────

test("the header keeps the everyday things and hands building its own bar", () => {
  // Vorher stand alles in einer Zeile: Etagen, Suche, Zoom -- und beim
  // Bearbeiten ein Dutzend Werkzeuge dazu. Die Zeile war damit immer zu
  // voll, und was nachgab, waren ausgerechnet die Etagen.
  const looking = panel(model(), { floor: "eg" });
  const editing = panel(model(), { floor: "eg", edit: true });

  const bars = (view) =>
    (view._headerHtml().match(/class="bar[^"]*"/g) || []).length;
  assert.equal(bars(looking), 1, "wer nur schaut, braucht kein Werkzeug");
  assert.equal(bars(editing), 2, "und wer baut, bekommt eine eigene Zeile");
  assert.match(editing._headerHtml(), /class="bar tools"/);
});

test("the pencil becomes the tick that puts it away again", () => {
  const looking = panel(model(), { floor: "eg" });
  const editing = panel(model(), { floor: "eg", edit: true });

  assert.match(looking._headerHtml(), /mdi:pencil-outline/);
  assert.doesNotMatch(looking._headerHtml(), /mdi:check/);
  assert.match(editing._headerHtml(), /mdi:check/,
               "derselbe Knopf schliesst, was er geoeffnet hat");
});

test("the tools of a mode live in that mode, not in the way", () => {
  // Undo, Palette, Raster, Grundstueck, Maße: alles Bauwerkzeug. In der
  // Hauptzeile stand es auch dann im Weg, wenn niemand baut.
  const looking = panel(model(), { floor: "eg" })._headerHtml();
  for (const tool of ["data-undo", "data-theme-dialog", "data-toggle-meters",
                      "data-reset-floor"]) {
    assert.ok(!looking.includes(tool), `${tool} steht herum, ohne gebraucht zu werden`);
  }
  const editing = panel(model(), { floor: "eg", edit: true })._headerHtml();
  for (const tool of ["data-undo", "data-theme-dialog", "data-reset-floor"]) {
    assert.ok(editing.includes(tool), `${tool} fehlt beim Bearbeiten`);
  }
});

test("diagnostics sits with the legend, where one looks things up", () => {
  // Sie baut nichts um, sie erklaert, was der Hub gerade sieht -- in der
  // Kopfzeile stand sie zwischen Werkzeugen, mit denen sie nichts zu tun
  // hat. Und sie gilt fuer jeden, nicht nur fuer den, der bearbeiten darf.
  const view = panel(model(), { floor: "eg" });
  assert.doesNotMatch(view._headerHtml(), /data-toggle="diagnostics"/);
  assert.match(view._legendHtml(), /data-toggle="diagnostics"/);

  const guest = panel(model(), { floor: "eg", admin: false });
  assert.match(guest._legendHtml(), /data-toggle="diagnostics"/,
               "auch ohne Bearbeiten-Recht");
});

// ── Draußen ist nicht gleich draußen ───────────────────────

test("a garden and a driveway are both outside and not the same thing", () => {
  const data = model({
    areas: [
      { id: "garten", name: "Garten", floor_id: "eg", kind: "outdoor",
        surface: "lawn", position: at(1.2, 0.5),
        size: { width: 0.3, height: 0.6 } },
      { id: "einfahrt", name: "Einfahrt", floor_id: "eg", kind: "outdoor",
        surface: "paved", position: at(-0.2, 0.5),
        size: { width: 0.3, height: 0.6 } },
    ],
  });
  const html = panel(data, { floor: "eg" })._stageHtml();

  assert.match(html, /surface-lawn/, "der Rasen ist keiner");
  assert.match(html, /surface-paved/, "die Einfahrt ist nicht gepflastert");

  // Und im Stylesheet steht auch ein Unterschied, nicht nur ein Name.
  const style = styleSheet();
  assert.match(style, /\.room\.surface-paved \{[^}]*fill:/);
  assert.match(style, /\.room\.surface-water \{[^}]*fill:/);
});

test("a device is moved by naming the area, not by guessing a floor", () => {
  // Ein Geraet hat keine eigene Etage -- es liegt auf der seines
  // Bereichs. Verschieben heisst deshalb: einem Bereich dort zuweisen.
  const data = model({
    areas: [
      { id: "wohnzimmer", name: "Wohnzimmer", floor_id: "eg", kind: "indoor",
        position: at(0.5, 0.5), size: { width: 0.5, height: 0.5 } },
      { id: "bad", name: "Bad", floor_id: "og", kind: "indoor",
        position: at(0.5, 0.5), size: { width: 0.5, height: 0.5 } },
    ],
  });
  const view = panel(data, { floor: "eg", edit: true });
  view._editWhat = "icons";
  view._menu = { kind: "node", id: "a:one", x: 0, y: 0 };

  const move = view._menuItems().find((item) => item.id === "node-move");
  assert.ok(move, "kein Weg auf eine andere Etage");

  view._moveDialog = "a:one";
  const html = view._moveDialogHtml();
  assert.match(html, /Erdgeschoss/, "die eigene Etage fehlt");
  assert.match(html, /Obergeschoss/, "die andere Etage fehlt");
  assert.match(html, /data-move-to="bad"/);
  assert.match(html, /data-move-to=""/, "und der Weg ins Ablagefach zurueck");
  // Es steht auch dabei, dass Home Assistant das schreibt und nicht wir.
  assert.match(html, /Home Assistant/);
});

test("assigning an area calls the one command that writes it", async () => {
  const data = model();
  const view = panel(data, { floor: "eg", edit: true });
  const calls = [];
  view._hass = { user: { is_admin: true }, callWS: async (msg) => {
    calls.push(msg);
    return {};
  } };
  // Ohne DOM zeichnet nichts; das Zuweisen selbst ist der Gegenstand.
  view._render = () => {};

  await view._assignArea(
    { entity_id: "light.x", area_id: null, label: "X" }, "wohnzimmer",
  );
  assert.deepEqual(calls, [{
    type: "spatial_hub/area/assign",
    entity_id: "light.x",
    area_id: "wohnzimmer",
  }]);
});

test("a device dragged into the tray leaves its area", () => {
  // Der Weg auf eine andere Etage, den ein Kind findet: hier weg, dort
  // wieder hinein. Ein Klick und ein Wisch, statt eines Dialogs.
  const view = panel(model(), { floor: "eg", edit: true });
  view._editWhat = "icons";
  view._render = () => {};

  const assigned = [];
  view._assignArea = async (node, areaId) => {
    assigned.push([node && node.id, areaId]);
  };
  // Das Fach liegt unter dem Plan; getroffen wird es auf dem Bildschirm.
  view._root = {
    querySelector: (what) =>
      what === ".tray"
        ? {
            classList: { toggle() {} },
            getBoundingClientRect: () => ({
              left: 0, right: 200, top: 400, bottom: 460,
              width: 200, height: 60,
            }),
          }
        : null,
  };

  assert.equal(view._overTray({ clientX: 100, clientY: 430 }), true);
  assert.equal(view._overTray({ clientX: 100, clientY: 200 }), false,
               "ueber dem Plan ist nicht ueber dem Fach");
});

test("the tray is there to be dropped into, even when it is empty", () => {
  // Ein Ziel, das erst erscheint, wenn etwas darin liegt, kann niemand
  // treffen.
  const data = model();
  const looking = panel(data, { floor: "eg" });
  assert.equal(looking._trayHtml(), "", "wer nur schaut, braucht kein Fach");

  const sorting = panel(data, { floor: "eg", edit: true });
  sorting._editWhat = "icons";
  assert.match(sorting._trayHtml(), /class="tray empty"/,
               "beim Sortieren ist es das Ziel");
  assert.match(sorting._trayHtml(), /aus\s+seinem Bereich/,
               "und es sagt, was Hineinziehen bedeutet");
});

test("a whole wall can be dragged, not only its corners", () => {
  // Ein L-Raum hat eine Abschlusswand zwischen zwei Ecken. Sie zu
  // verschieben hiess bisher, beide Ecken einzeln zu treffen -- und
  // zwei Ecken treffen nie dieselbe Linie.
  const l = {
    id: "flur",
    shape: [
      { x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 0.5 },
      { x: 0.5, y: 0.5 }, { x: 0.5, y: 1 }, { x: 0, y: 1 },
    ],
  };
  const html = cornerHandlesHtml(l);
  assert.match(html, /class="wall-grip flat"/, "waagerechte Waende");
  assert.match(html, /class="wall-grip upright"/, "senkrechte Waende");
  assert.match(html, /data-edge-axis="y"/);
  assert.match(html, /data-edge-axis="x"/);
  // Jede der sechs Kanten ist achsenparallel, also hat jede einen Griff.
  assert.equal((html.match(/data-edge-area="flur"/g) || []).length, 6);
});

test("a diagonal wall gets no grip it could not honour", () => {
  const wedge = {
    id: "spitz",
    shape: [{ x: 0, y: 0 }, { x: 1, y: 0.4 }, { x: 0.3, y: 1 }],
  };
  const html = cornerHandlesHtml(wedge);
  assert.equal(html.includes("wall-grip"), false,
               "eine Schraege hat keine Richtung, in die sie ausweicht");
});

test("dragging a wall moves both its ends together", () => {
  const view = panel(model(), { floor: "eg", edit: true });
  const area = view._area("wohnzimmer");
  const shape = [
    { x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 0.5 },
    { x: 0.5, y: 0.5 }, { x: 0.5, y: 1 }, { x: 0, y: 1 },
  ];
  area.shape = shape.map((point) => ({ ...point }));
  const box = { left: 0, right: 1, top: 0, bottom: 1 };
  const style = {};
  view._drag = {
    mode: "edge", section: "areas", key: "wohnzimmer", index: 2, axis: "x",
    start: box, frame: view._frame, box: { left: 0, top: 0, width: 100, height: 100 },
    element: { style, parentElement: { querySelector: () => null } },
  };
  // Die rechte Wand des kurzen Schenkels nach links: beide Enden folgen.
  view._onPointerMove({ clientX: 80, clientY: 20, shiftKey: false });
  const moved = view._drag.value.shape;
  assert.equal(moved[2].x, moved[3].x,
               "die Wand bleibt eine Wand und wird keine Schraege");
  assert.ok(moved[2].x < 1, "und sie ist wirklich gewandert");
  // Die anschliessenden Waende passen sich an: ihre anderen Enden
  // stehen still, also werden sie kuerzer.
  assert.equal(moved[1].x, 1, "die Nachbarecke bleibt, wo sie war");
  assert.equal(moved[4].x, 0.5, "und der Schenkel darunter auch");
});

test("a device dropped on nothing stays where it was", async () => {
  // In der Sandwichansicht neben einen Raum gezogen hiess bisher "aus
  // dem Bereich heraus": das Geraet landete unter "Ohne Etage" und war
  // von dort nicht zurueckzuholen.
  const view = panel(model(), { floor: "eg", edit: true });
  view._render = () => {};
  const calls = [];
  view._hass.callWS = async (message) => { calls.push(message); return {}; };
  const node = view._model.nodes[0];
  node.entity_id = "light.x";
  node.area_id = "wohnzimmer";
  await view._moveIntoArea(node, -5, -5);
  assert.deepEqual(calls, [], "danebengegriffen ist kein Befehl");
});

test("a device in the tray can be dragged back onto a floor", async () => {
  // Der Weg hinein war gebaut, der Weg heraus nicht.
  const view = panel(model(), { floor: "eg", edit: true });
  view._editWhat = "icons";
  view._render = () => {};
  const node = view._model.nodes[0];
  node.entity_id = "light.x";
  node.area_id = null;
  node.floor_id = null;
  const calls = [];
  view._hass.callWS = async (message) => { calls.push(message); return {}; };
  const room = view._area("wohnzimmer");
  await view._moveIntoArea(node, room.position.x, room.position.y);
  assert.equal(calls.length, 1, "ein Befehl, und zwar der richtige");
  assert.equal(calls[0].area_id, "wohnzimmer");
});

test("a door is set by pointing at a wall, not by filling in a form", () => {
  // Das Formular lag ueber dem Plan und verdeckte genau die Stelle, um
  // die es ging. Seite, Stelle und Breite als Zahlen einzutippen ist
  // keine Aufgabe, die ein Kind loesen soll.
  const view = panel(model(), { floor: "eg", edit: true });
  view._opening = "door";
  const area = view._area("wohnzimmer");
  const box = boxOf(area);
  // Genau auf die linke Wand, auf halber Hoehe.
  const set = view._placeOpening(box.left, (box.top + box.bottom) / 2);
  assert.equal(set, true, "die Wand wurde getroffen");
  const [section, key, values] = view._written.at(-1);
  assert.equal(section, "areas");
  assert.equal(key, "wohnzimmer");
  assert.equal(values.doors.length, 1);
  assert.equal(values.doors[0].side, 3, "die linke Wand");
  assert.ok(Math.abs(values.doors[0].at - 0.5) < 0.1, "auf halber Hoehe");
  assert.ok(values.doors[0].width > 0 && values.doors[0].width < 0.8,
            "und mit einer Breite, nach der niemand gefragt wurde");
});

test("pointing into the middle of a room sets nothing", () => {
  const view = panel(model(), { floor: "eg", edit: true });
  view._opening = "window";
  const area = view._area("wohnzimmer");
  assert.equal(view._placeOpening(area.position.x, area.position.y), false);
  assert.deepEqual(view._written, [], "eine Tuer braucht eine Wand");
});

test("a door in a long wall is narrower than in a short one", () => {
  // Ein fester Anteil waere im Flur ein Scheunentor und im Wohnzimmer
  // eine Katzenklappe.
  const view = panel(model(), { floor: "eg", edit: true });
  const area = view._area("wohnzimmer");
  const wide = { ...area, size: { width: 0.8, height: 0.4 } };
  const narrow = { ...area, size: { width: 0.2, height: 0.4 } };
  assert.ok(view._openingWidth(wide, 0, 0.95) <
            view._openingWidth(narrow, 0, 0.95));
});

test("an existing door has a grip on the plan", () => {
  const data = model();
  data.areas[0].doors = [{ side: 0, at: 0.5, width: 0.2 }];
  const view = panel(data, { floor: "eg", edit: true });
  view._opening = "door";
  const html = view._areaHandlesHtml(view._area("wohnzimmer"));
  assert.match(html, /class="opening-grip door\s*"/);
  assert.match(html, /data-opening-index="0"/);
  // Und nichts, was den Klick auf die Wand abfangen wuerde.
  assert.equal(html.includes("data-resize-area"), false,
               "acht Griffe ueber der Wand faengen jede Tuer ab");
});

test("dragging a door keeps it on its own wall", () => {
  const data = model();
  data.areas[0].doors = [{ side: 0, at: 0.5, width: 0.2 }];
  const view = panel(data, { floor: "eg", edit: true });
  view._opening = "door";
  const area = view._area("wohnzimmer");
  const style = {};
  view._drag = {
    mode: "opening", section: "areas", key: "wohnzimmer", index: 0,
    kind: "door", start: boxOf(area), frame: view._frame,
    box: { left: 0, top: 0, width: 100, height: 100 },
    element: { style, parentElement: { querySelector: () => null } },
  };
  // Weit ueber das Wandende hinaus gezogen.
  view._onPointerMove({ clientX: 100000, clientY: 0, shiftKey: false });
  const moved = view._drag.value.list[0];
  assert.equal(moved.side, 0, "sie geht nicht um die Ecke");
  assert.ok(moved.at <= 0.9 + 1e-9,
            "und haengt nicht halb neben der Wand");
  assert.ok(moved.at > 0.5, "gewandert ist sie trotzdem");
});

test("tapping a door selects it -- it does not vanish under the finger", () => {
  // Eine Tuer, die auf ein Antippen hin verschwindet, verschwindet auch,
  // wenn man danebengetippt hat.
  const data = model();
  data.areas[0].doors = [
    { side: 0, at: 0.3, width: 0.2 },
    { side: 1, at: 0.5, width: 0.2 },
  ];
  const view = panel(data, { floor: "eg", edit: true });
  view._opening = "door";
  view._render = () => {};
  view._flushRender = () => {};
  view._drag = {
    mode: "opening", section: "areas", key: "wohnzimmer", index: 0,
    kind: "door",
  };
  view._dragged = false;
  view._onPointerUp();
  assert.deepEqual(view._written, [], "angetippt ist nicht weggenommen");
  assert.deepEqual(view._openingPick,
                   { area: "wohnzimmer", kind: "door", index: 0 });
  // Und ausgewaehlt zeigt sie ihr Kreuz.
  const html = view._areaHandlesHtml(view._area("wohnzimmer"));
  assert.match(html, /class="opening-grip door on"/);
  assert.match(html, /data-opening-drop="wohnzimmer"/);
});

test("the cross is what takes a door away", () => {
  const data = model();
  data.areas[0].doors = [
    { side: 0, at: 0.3, width: 0.2 },
    { side: 1, at: 0.5, width: 0.2 },
  ];
  const view = panel(data, { floor: "eg", edit: true });
  view._opening = "door";
  view._render = () => {};
  view._onClick({
    composedPath: () => [
      element({
        "data-opening-drop": "wohnzimmer",
        "data-opening-kind": "door",
        "data-opening-index": "0",
      }),
    ],
  });
  const [, , values] = view._written.at(-1);
  assert.equal(values.doors.length, 1, "eine weg, eine bleibt");
  assert.equal(values.doors[0].side, 1, "und zwar die richtige");
  assert.equal(view._openingPick, null);
});

test("doors and corners never ask the same wall two questions", () => {
  const view = panel(model(), { floor: "eg", edit: true });
  view._render = () => {};
  view._corners = true;
  view._onClick({ composedPath: () => [element({ "data-toggle-opening": "door" })] });
  assert.equal(view._opening, "door");
  assert.equal(view._corners, false, "Ecken treten zurueck");
  view._onClick({ composedPath: () => [element({ "data-toggle-corners": "1" })] });
  assert.equal(view._corners, true);
  assert.equal(view._opening, null, "und umgekehrt");
});

test("the plan fills its frame instead of sitting in it as a card", () => {
  // "Der Editor ist immer noch in Karten, er soll das gesamte Frame
  // ausfuellen, keine Raender, nirgendwo."
  const style = styleSheet();
  assert.doesNotMatch(style, /\.viewport \{[^}]*border-radius:12px/,
                      "keine Kartenecken um den Arbeitsplatz");
  assert.doesNotMatch(style, /\.viewport \{[^}]*margin-inline:auto/,
                      "und keine Raender links und rechts");
  assert.doesNotMatch(style, /\.stage \{[^}]*box-shadow:var\(--ha-card-box-shadow/,
                      "die Buehne ist keine Karte");
  // Was neben der Zeichnung uebrig bleibt, sieht aus wie derselbe Tisch.
  assert.match(style, /\.viewport \{[^}]*background:var\(--fp-surface/);
});

test("there is a way to give the plan the whole screen", () => {
  const view = panel(model(), { floor: "eg" });
  assert.match(view._headerHtml(), /data-fullscreen="1"/,
               "der Knopf steht in der obersten Leiste");
  assert.match(view._headerHtml(), /mdi:fullscreen"/);
});

test("what the browser says about fullscreen is what the button shows", () => {
  // Vollbild endet auch mit Escape und von selbst. Ein Knopf, der dann
  // noch "Vollbild verlassen" anbietet, luegt.
  const view = panel(model(), { floor: "eg" });
  view._render = () => {};
  view._onFrameResize = () => {};
  view._fullscreen = true;
  assert.match(view._headerHtml(), /mdi:fullscreen-exit/);
  assert.match(view._shellClasses(), /\bfullscreen\b/);
  view._onFullscreenChange();
  assert.equal(view._fullscreen, false, "das Dokument hat das letzte Wort");
  assert.doesNotMatch(view._shellClasses(), /\bfullscreen\b/);
});

test("fullscreen is borderless, or it is not fullscreen", () => {
  const style = styleSheet();
  const full = style.slice(style.indexOf(".app.fullscreen"));
  assert.match(full, /\.app\.fullscreen \.body \{[^}]*padding:0/);
  assert.match(full, /\.app\.fullscreen \.viewport \{[^}]*border-radius:0/);
});
