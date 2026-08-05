/**
 * Der Wandgraph: Ecken, Wandstuecke, und die Raeume dazwischen.
 *
 * Bisher war ein Raum ein Kasten, und seine Waende wurden aus ihm
 * abgeleitet. Waende gab es als Sache nicht. Damit war dreierlei nicht
 * erreichbar, und keins davon ist eine Kleinigkeit:
 *
 *   - **Geschlossenheit.** Dass zwei Raeume sich eine Wand teilen, hat der
 *     Renderer nachtraeglich *erkannt* -- an gleichen Koordinaten. Zwei
 *     Kaesten, die um ein Tausendstel danebenliegen, sind zwei Waende mit
 *     einem Spalt, und niemand sieht den Spalt, bevor er im Bild steht.
 *   - **Eine frei stehende Wand.** Eine Mauer, die in den Raum ragt und
 *     nirgends ankommt, hatte im Modell keinen Ort. Es gab nichts, was
 *     sie haette sein koennen.
 *   - **Ein Umbau.** Eine Wand verschieben hiess: zwei Kaesten anfassen
 *     und hoffen, dass sie sich einig bleiben.
 *
 * Hier sind Waende deshalb erster Buerger. Eine `Ecke` ist ein Punkt, ein
 * `Wandstueck` verbindet zwei Ecken, und ein Raum ist eine **Flaeche**
 * zwischen ihnen -- nicht seine eigene Kontur, sondern das, was die
 * Waende umschliessen. Geschlossenheit ist damit keine Pruefung mehr,
 * sondern die Datenstruktur: eine Flaeche *ist* ein geschlossener Umlauf,
 * sonst waere sie keine.
 *
 * Das Kind zieht weiter Kaesten -- `planOf` baut den Graphen daraus. Wer
 * mehr will, fasst die Waende selbst an. Beide arbeiten danach an
 * demselben Ding.
 *
 * Reine Funktionen ueber Zahlen. Kein DOM, kein Panel, kein Zustand.
 */

/** Zwei Punkte gelten als derselbe, wenn sie naeher beieinander liegen als
 *  das. Ein Zehntel der Rasterweite: naeher kann niemand zielen, und was
 *  naeher ist, war als dieselbe Ecke gemeint. */
const WELD = 0.002;

const key = (x, y) =>
  `${Math.round(x / WELD)}:${Math.round(y / WELD)}`;

/** Ein leerer Plan. */
const emptyPlan = () => ({ corners: new Map(), walls: new Map() });

/** Eine Ecke -- oder die, die schon da ist.
 *
 *  Zusammengeschweisst und nicht danebengesetzt: zwei Waende, die auf
 *  denselben Punkt zeigen, muessen dieselbe Ecke meinen, sonst ist der
 *  Grundriss an dieser Stelle offen, ohne dass man es sieht.
 */
const addCorner = (plan, x, y) => {
  const id = key(x, y);
  if (!plan.corners.has(id)) plan.corners.set(id, { id, x, y });
  return plan.corners.get(id);
};

/** Ein Wandstueck zwischen zwei Ecken.
 *
 *  Eine Wand hat keine Richtung -- die Wand von A nach B ist die von B
 *  nach A. Deshalb traegt sie einen Schluessel aus beiden Enden, sortiert:
 *  zwei Raeume, die dieselbe Wand ziehen, ziehen sie einmal.
 */
const addWall = (plan, from, to, extra = {}) => {
  if (from.id === to.id) return null;
  const id = [from.id, to.id].sort().join("|");
  if (!plan.walls.has(id)) {
    // Die Kennung zuletzt: `extra` ist oft ein Stueck einer geteilten
    // Wand und traegt deren alte Kennung mit. Zuerst gesetzt wuerde sie
    // ueberschrieben -- und eine Wand, die ihren eigenen Namen nicht
    // kennt, laesst sich nicht mehr loeschen, wenn sie geteilt wird.
    plan.walls.set(id, { ...extra, id, from: from.id, to: to.id });
  }
  return plan.walls.get(id);
};

/** Die Waende, die an dieser Ecke haengen. */
const wallsAt = (plan, cornerId) =>
  [...plan.walls.values()].filter(
    (wall) => wall.from === cornerId || wall.to === cornerId,
  );

/** Das andere Ende. */
const otherEnd = (wall, cornerId) =>
  wall.from === cornerId ? wall.to : wall.from;

// ── Aus Kaesten wird ein Graph ────────────────────────────

/** Der Grundriss einer Etage, aus ihren Raeumen gebaut.
 *
 *  Das ist der Weg fuer alle, die nie eine Wand anfassen wollen: Kaesten
 *  ziehen, und der Graph entsteht von selbst. Beruehrende Kaesten teilen
 *  sich dabei wirklich eine Wand und nicht nur zufaellig dieselbe
 *  Koordinate -- die Ecken werden verschweisst, und ein Wandstueck, das
 *  zweimal vorkaeme, gibt es genau einmal.
 */
const planOf = (rooms, outline = null) => {
  const plan = emptyPlan();
  const boxes = (rooms || []).filter((room) => room && room.position && room.size);
  for (const room of boxes) {
    const { x, y } = room.position;
    const half = { x: room.size.width / 2, y: room.size.height / 2 };
    const corners = [
      addCorner(plan, x - half.x, y - half.y),
      addCorner(plan, x + half.x, y - half.y),
      addCorner(plan, x + half.x, y + half.y),
      addCorner(plan, x - half.x, y + half.y),
    ];
    for (let index = 0; index < 4; index += 1) {
      addWall(plan, corners[index], corners[(index + 1) % 4], {
        rooms: new Set(),
      });
    }
    for (let index = 0; index < 4; index += 1) {
      const wall = addWall(plan, corners[index], corners[(index + 1) % 4]);
      if (wall && wall.rooms) wall.rooms.add(room.id);
    }
  }
  if (outline && outline.length >= 3) {
    const corners = outline.map((point) => addCorner(plan, point.x, point.y));
    for (let index = 0; index < corners.length; index += 1) {
      addWall(plan, corners[index], corners[(index + 1) % corners.length], {
        outer: true,
        rooms: new Set(),
      });
    }
  }
  return planarize(plan);
};

// ── Planar machen ─────────────────────────────────────────

/** Liegt der Punkt auf der Strecke -- zwischen den Enden, nicht auf ihnen? */
const onSegment = (a, b, point) => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = Math.hypot(dx, dy);
  if (length < WELD) return false;
  // Abstand von der Geraden, und wie weit entlang.
  const across = Math.abs((point.x - a.x) * dy - (point.y - a.y) * dx) / length;
  if (across > WELD) return false;
  const along = ((point.x - a.x) * dx + (point.y - a.y) * dy) / (length * length);
  return along > WELD / length && along < 1 - WELD / length;
};

/** Der Schnittpunkt zweier Strecken, oder nichts.
 *
 *  Nur ein echter Schnitt im Inneren beider: Beruehrungen an den Enden
 *  sind bereits Ecken, und die parallelen Faelle sind hier keine -- zwei
 *  Waende aufeinander sind eine Wand und werden beim Schweissen zu einer.
 */
const crossing = (a1, a2, b1, b2) => {
  const d1x = a2.x - a1.x;
  const d1y = a2.y - a1.y;
  const d2x = b2.x - b1.x;
  const d2y = b2.y - b1.y;
  const denominator = d1x * d2y - d1y * d2x;
  if (Math.abs(denominator) < 1e-12) return null;
  const t = ((b1.x - a1.x) * d2y - (b1.y - a1.y) * d2x) / denominator;
  const u = ((b1.x - a1.x) * d1y - (b1.y - a1.y) * d1x) / denominator;
  const inner = (value) => value > 1e-9 && value < 1 - 1e-9;
  if (!inner(t) || !inner(u)) return null;
  return { x: a1.x + d1x * t, y: a1.y + d1y * t };
};

/** Waende, die sich kreuzen, an ihrem Kreuzungspunkt teilen -- und Ecken,
 *  die mitten auf einer Wand liegen, in sie einbinden.
 *
 *  Das ist die Bedingung, unter der der Graph ueberhaupt Flaechen hat:
 *  zwei Waende, die sich kreuzen, ohne dort eine Ecke zu haben, sind im
 *  Bild ein Kreuz und im Graphen zwei Dinge, die nichts voneinander
 *  wissen. Ein Raum, der an so einer Stelle vorbeilaeuft, ist dann keine
 *  geschlossene Flaeche, sondern ein Umlauf ins Nichts.
 */
const planarize = (plan) => {
  let changed = true;
  let rounds = 0;
  while (changed && rounds < 12) {
    changed = false;
    rounds += 1;
    const walls = [...plan.walls.values()];
    for (let i = 0; i < walls.length && !changed; i += 1) {
      const a = walls[i];
      const a1 = plan.corners.get(a.from);
      const a2 = plan.corners.get(a.to);
      // Erst die Ecken, die mitten auf dieser Wand liegen.
      for (const corner of plan.corners.values()) {
        if (corner.id === a.from || corner.id === a.to) continue;
        if (onSegment(a1, a2, corner)) {
          plan.walls.delete(a.id);
          addWall(plan, a1, corner, { ...a, rooms: a.rooms });
          addWall(plan, corner, a2, { ...a, rooms: a.rooms });
          changed = true;
          break;
        }
      }
      if (changed) break;
      for (let j = i + 1; j < walls.length; j += 1) {
        const b = walls[j];
        if (!plan.walls.has(b.id)) continue;
        const b1 = plan.corners.get(b.from);
        const b2 = plan.corners.get(b.to);
        const hit = crossing(a1, a2, b1, b2);
        if (!hit) continue;
        const middle = addCorner(plan, hit.x, hit.y);
        plan.walls.delete(a.id);
        plan.walls.delete(b.id);
        addWall(plan, a1, middle, { ...a, rooms: a.rooms });
        addWall(plan, middle, a2, { ...a, rooms: a.rooms });
        addWall(plan, b1, middle, { ...b, rooms: b.rooms });
        addWall(plan, middle, b2, { ...b, rooms: b.rooms });
        changed = true;
        break;
      }
    }
  }
  return plan;
};

// ── Flaechen ──────────────────────────────────────────────

const angleOf = (from, to) => Math.atan2(to.y - from.y, to.x - from.x);

/** Die Flaechen des Grundrisses, als Umlaeufe von Ecken.
 *
 *  Der uebliche Weg ueber Halbkanten: jede Wand wird in beide Richtungen
 *  gelaufen, und an jeder Ecke geht es mit der naechsten Kante im
 *  Uhrzeigersinn weiter. Jeder Umlauf schliesst sich zwangslaeufig --
 *  daher die Zusage, um die es hier geht.
 *
 *  Die aeussere Flaeche kommt mit umgekehrtem Umlaufsinn heraus und wird
 *  weggelassen: sie ist nicht der Garten, sie ist "alles andere".
 *
 *  Eine frei stehende Wand liegt in der Flaeche, in der sie steht, und
 *  wird auf dem Weg hin und zurueck ablaufen -- eine Flaeche mit einem
 *  Sporn. Das ist kein Fehler, sondern genau das, was eine Wand ist, die
 *  in den Raum ragt.
 */
const facesOf = (plan) => {
  const outgoing = new Map();
  for (const corner of plan.corners.keys()) outgoing.set(corner, []);
  for (const wall of plan.walls.values()) {
    outgoing.get(wall.from).push({ wall, from: wall.from, to: wall.to });
    outgoing.get(wall.to).push({ wall, from: wall.to, to: wall.from });
  }
  for (const [cornerId, edges] of outgoing) {
    const here = plan.corners.get(cornerId);
    edges.sort(
      (a, b) =>
        angleOf(here, plan.corners.get(a.to)) -
        angleOf(here, plan.corners.get(b.to)),
    );
  }
  const seen = new Set();
  const faces = [];
  const idOf = (edge) => `${edge.from}>${edge.to}`;
  for (const edges of outgoing.values()) {
    for (const start of edges) {
      if (seen.has(idOf(start))) continue;
      const cycle = [];
      let edge = start;
      let guard = 0;
      while (!seen.has(idOf(edge)) && guard < 4096) {
        seen.add(idOf(edge));
        cycle.push(edge);
        guard += 1;
        // Zurueck, dann die naechste Kante im Uhrzeigersinn.
        const here = plan.corners.get(edge.to);
        const siblings = outgoing.get(edge.to);
        const backwards = angleOf(here, plan.corners.get(edge.from));
        let next = siblings[0];
        let best = Infinity;
        for (const candidate of siblings) {
          let turn =
            backwards - angleOf(here, plan.corners.get(candidate.to));
          if (turn <= 1e-9) turn += Math.PI * 2;
          if (turn < best) {
            best = turn;
            next = candidate;
          }
        }
        edge = next;
      }
      if (cycle.length >= 3) faces.push(cycle);
    }
  }
  return faces
    .map((cycle) => ({
      corners: cycle.map((edge) => plan.corners.get(edge.from)),
      walls: cycle.map((edge) => edge.wall),
      area: signedArea(cycle.map((edge) => plan.corners.get(edge.from))),
    }))
    // Die aeussere Flaeche laeuft andersherum. Und ein Umlauf ohne
    // Flaecheninhalt ist ein Sporn und kein Raum: eine frei stehende Wand,
    // die hin und zurueck abgelaufen wurde.
    .filter((face) => face.area > 1e-9);
};

const signedArea = (corners) => {
  let sum = 0;
  for (let index = 0; index < corners.length; index += 1) {
    const a = corners[index];
    const b = corners[(index + 1) % corners.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return sum / 2;
};

// ── Die Zusage ────────────────────────────────────────────

/** Was an diesem Grundriss nicht stimmt -- als Liste, nicht als Ja/Nein.
 *
 *  Ein "ist kaputt" hilft niemandem. Was hilft, ist die Stelle: welche
 *  Ecke, welche Wand.
 *
 *  Eine Wand mit einem losen Ende ist dabei **kein** Fehler. Genau das
 *  ist die Wand, die in den Raum ragt -- sie wird gemeldet, damit der
 *  Editor sie kennzeichnen kann, aber sie macht den Grundriss nicht
 *  ungueltig. Ein Grundriss, der frei stehende Waende verbietet, ist
 *  einer, in dem eine Kueche keine Theke haben darf.
 */
const checkPlan = (plan) => {
  const loose = [];
  const stray = [];
  for (const corner of plan.corners.values()) {
    const attached = wallsAt(plan, corner.id);
    if (attached.length === 0) stray.push(corner.id);
    else if (attached.length === 1) loose.push(corner.id);
  }
  const crossings = [];
  const walls = [...plan.walls.values()];
  for (let i = 0; i < walls.length; i += 1) {
    for (let j = i + 1; j < walls.length; j += 1) {
      const hit = crossing(
        plan.corners.get(walls[i].from), plan.corners.get(walls[i].to),
        plan.corners.get(walls[j].from), plan.corners.get(walls[j].to),
      );
      if (hit) crossings.push([walls[i].id, walls[j].id]);
    }
  }
  return { loose, stray, crossings, closed: crossings.length === 0 };
};

// ── Vom Graphen zur Zeichnung ─────────────────────────────

const pointOn = (a, b, t) => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
});

/** Wie weit entlang der Strecke dieser Punkt liegt -- und liegt er
 *  ueberhaupt darauf? `null`, wenn nicht. */
const paramOf = (a, b, point, tolerance = WELD) => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = Math.hypot(dx, dy);
  if (length < tolerance) return null;
  const across = Math.abs((point.x - a.x) * dy - (point.y - a.y) * dx) / length;
  if (across > tolerance) return null;
  const along = ((point.x - a.x) * dx + (point.y - a.y) * dy) / (length * length);
  if (along < -tolerance || along > 1 + tolerance) return null;
  return Math.min(1, Math.max(0, along));
};

/** Die Seiten eines Raumkastens, in derselben Reihenfolge wie seine
 *  Kontur: hinten, rechts, vorne, links. */
const sidesOf = (room) => {
  const half = { x: room.size.width / 2, y: room.size.height / 2 };
  const corners = [
    { x: room.position.x - half.x, y: room.position.y - half.y },
    { x: room.position.x + half.x, y: room.position.y - half.y },
    { x: room.position.x + half.x, y: room.position.y + half.y },
    { x: room.position.x - half.x, y: room.position.y + half.y },
  ];
  return corners.map((corner, index) => [corner, corners[(index + 1) % 4]]);
};

/** Wo Tueren und Fenster diese Wand durchbrechen -- als Abschnitte
 *  entlang der Wand, 0 an ihrem einen Ende und 1 am anderen.
 *
 *  Die Oeffnungen stehen weiterhin an den Raeumen: eine Tuer gehoert zu
 *  "Kueche, vordere Wand, Mitte bei 0,4". Der Graph kennt die Raeume
 *  nicht, also wird hier uebersetzt -- und zwar auf die Wand, auf der die
 *  Oeffnung wirklich liegt. Genau das ist der Gewinn: eine Tuer zwischen
 *  zwei Zimmern ist ein Loch in *einer* Wand, egal welcher der beiden
 *  Raeume sie eingetragen hat.
 */
const openingsOnWall = (plan, wall, rooms, openingsOf) => {
  const a = plan.corners.get(wall.from);
  const b = plan.corners.get(wall.to);
  const cuts = [];
  for (const room of rooms || []) {
    if (!room.position || !room.size) continue;
    const sides = sidesOf(room);
    for (const [index, [start, end]] of sides.entries()) {
      for (const opening of openingsOf(room, index) || []) {
        const width = Math.min(Math.max(Number(opening.width) || 0, 0), 1);
        const at = Math.min(Math.max(Number(opening.at), 0), 1);
        if (!(width > 0)) continue;
        const from = paramOf(a, b, pointOn(start, end, at - width / 2));
        const to = paramOf(a, b, pointOn(start, end, at + width / 2));
        if (from === null || to === null) continue;
        cuts.push([Math.min(from, to), Math.max(from, to)]);
      }
    }
  }
  return cuts.sort((one, two) => one[0] - two[0]);
};

/** Was von einer Wand uebrig bleibt, wenn die Oeffnungen heraus sind. */
const runsOf = (cuts) => {
  const runs = [];
  let cursor = 0;
  for (const [from, to] of cuts) {
    if (from > cursor) runs.push([cursor, Math.min(from, 1)]);
    cursor = Math.max(cursor, to);
  }
  if (cursor < 1) runs.push([cursor, 1]);
  return runs.filter(([from, to]) => to - from > 0.001);
};

/** Ein Wandstueck als Band: die Strecke, um ihre Dicke verbreitert.
 *
 *  Verbreitert wird um die Mitte und nicht nach innen: eine Wand
 *  zwischen zwei Zimmern gehoert beiden je zur Haelfte, und welches
 *  "innen" waere, ist bei einer geteilten Wand keine Frage mit Antwort.
 */
const bandOf = (a, b, thickness) => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = Math.hypot(dx, dy) || 1;
  const half = thickness / 2;
  const nx = (-dy / length) * half;
  const ny = (dx / length) * half;
  return [
    { x: a.x + nx, y: a.y + ny },
    { x: b.x + nx, y: b.y + ny },
    { x: b.x - nx, y: b.y - ny },
    { x: a.x - nx, y: a.y - ny },
  ];
};

export {
  WELD,
  emptyPlan,
  addCorner,
  addWall,
  wallsAt,
  otherEnd,
  planOf,
  planarize,
  facesOf,
  signedArea,
  checkPlan,
  crossing,
  onSegment,
  pointOn,
  paramOf,
  sidesOf,
  openingsOnWall,
  runsOf,
  bandOf,
};
