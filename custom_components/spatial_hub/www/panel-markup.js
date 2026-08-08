/**
 * Zeichnung ohne Zustand: SVG-Bausteine, die nur ihre Argumente lesen.
 *
 * Der Renderer ist ein Custom Element mit viel Zustand -- Kamera, Auswahl,
 * das gerade Gezogene. Das hier ist der Teil, der davon nichts wissen
 * muss: gib ihm einen Raum und eine Projektion, und es gibt dir die
 * Formen zurueck. Genau deshalb steht es hier und nicht in der Klasse.
 *
 * Ein Raum wird in *beiden* Ansichten aus derselben Kontur gebaut. Dass
 * die Wolke einmal eine Wolke und einmal ein Rechteck war, kam daher,
 * dass es zwei Stellen gab, die dasselbe zeichnen wollten. Eine Funktion,
 * die die Projektion als Argument nimmt, kann es nur noch einmal geben.
 *
 * Kein Build, kein Bundle: Der Browser laedt das als ES-Modul direkt.
 */

import {
  STACK,
  centreOf,
  shapeOf,
  CLOUD_PATH,
  insetOf,
  wallsOf,
  capsOf,
  swingsOf,
  slidesOf,
  isSliding,
  windowsOf,
  sillsOf,
  stairsOf,
  deckingOf,
  AREA_KIND,
  kindOf,
  doorsOf,
  windowsOfArea,
  openingsOf,
  isStairs,
  sideName,
} from "./panel-geometry.js";

const escapeHtml = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        char
      ],
  );

/** Der Name eines Raumes, wie er in einer Bauzeichnung steht.
 *
 *  Versalien -- und in JavaScript, nicht in CSS: "text-transform" gilt
 *  fuer SVG-Text erst seit kurzem und nicht ueberall.
 *
 *  Umgebrochen, wenn er lang ist. "Wohnzimmer / Esszimmer" in einer Zeile
 *  ist breiter als das Zimmer, das er benennt -- er lag quer ueber der
 *  Wand und im Nachbarraum. Gebrochen wird am Schraegstrich, sonst in der
 *  Mitte der Wortfolge: beides sind Stellen, an denen ein Mensch auch
 *  umbrechen wuerde, und keine Silbentrennung, die raten muesste.
 */
/** `size` steht hier und nicht im Stylesheet, weil hier gerechnet wird:
 *  ob ein Name in sein Zimmer passt, haengt an seiner Groesse. Zwei
 *  Zahlen, die zueinander stimmen muessen, sind eine Zahl zu viel.
 *  `glyph` ist die mittlere Zeichenbreite in Versalien samt Sperrung --
 *  gemessen an Roboto, und grosszuegig genug, dass ein Name lieber etwas
 *  zu klein als einen Buchstaben zu breit gerechnet wird. */
const LABEL = { wrap: 13, line: 1.15, size: 11, glyph: 0.72, room: 0.86 };

/** Wie stark ein Name schrumpfen muss, damit er in sein Zimmer passt.
 *
 *  Ohne das stand "TREPPE" quer ueber dem WC nebenan: ein Name, der
 *  breiter ist als sein Raum, benennt zwei Raeume und keinen davon. Nach
 *  unten begrenzt, denn unter einem Drittel ist es kein Text mehr,
 *  sondern eine Struktur -- so kleine Zimmer bleiben lieber unbeschriftet
 *  lesbar als beschriftet unleserlich.
 */
const labelFit = (name, width) => {
  if (!(width > 0)) return 1;
  const longest = Math.max(
    ...roomLabelLines(String(name || "")).map((line) => line.length),
    1,
  );
  const needed = longest * LABEL.size * LABEL.glyph;
  return Math.min(1, Math.max(0.34, (width * LABEL.room) / needed));
};

const roomLabelLines = (name) => {
  const text = String(name || "").toLocaleUpperCase("de");
  if (text.length <= LABEL.wrap) return [text];
  const slash = text.indexOf("/");
  const words = text.split(/\s+/).filter(Boolean);
  let lines;
  if (slash > 0) {
    lines = [text.slice(0, slash + 1).trim(), text.slice(slash + 1).trim()];
  } else if (words.length > 1) {
    // Dort trennen, wo die beiden Haelften am gleichmaessigsten werden.
    let best = 1;
    let evenness = Infinity;
    for (let cut = 1; cut < words.length; cut += 1) {
      const left = words.slice(0, cut).join(" ").length;
      const right = words.slice(cut).join(" ").length;
      if (Math.abs(left - right) < evenness) {
        evenness = Math.abs(left - right);
        best = cut;
      }
    }
    lines = [words.slice(0, best).join(" "), words.slice(best).join(" ")];
  } else {
    lines = [text];
  }
  return lines;
};

const roomLabel = (name) => {
  const lines = roomLabelLines(name);
  // Um eine halbe Zeile nach oben gerueckt, damit der Block als Ganzes
  // dort steht, wo vorher die eine Zeile stand.
  return lines
    .map(
      (line, index) =>
        `<text class="room-label" font-size="${LABEL.size}" y="${(
          (index - (lines.length - 1) / 2) * LABEL.line
        ).toFixed(2)}em">${escapeHtml(line)}</text>`,
    )
    .join("");
};

/** Wo der Name steht und wie gross er sein darf.
 *
 *  Die Breite des Raumes wird an seiner projizierten Kontur gemessen, an
 *  der schmalsten Stelle: die Flucht macht die Hinterkante schmaler, und
 *  ein Name, der vorne passt, laege hinten schon in der Wand.
 */
const labelSpot = (corners, area) => {
  const middle = centreOf(corners);
  const back = Math.min(...corners.map((corner) => corner.y));
  const xs = corners.map((corner) => corner.x);
  const width = Math.max(...xs) - Math.min(...xs);
  return {
    x: middle.x,
    y: middle.y - (middle.y - back) * 0.55,
    fit: labelFit(area && area.name, width),
  };
};

/** Ein Raum als Zeichnung: Boden, Waende, Mauerkrone, Stufen, Name.
 *
 *  `project` bildet einen Punkt des Grundrisses auf das Bild ab -- flach
 *  in der Einzelansicht, in der Flucht im Stapel. `floor` ist die Etage,
 *  auf der der Raum steht (fuer die Frage, ob ein Aussenbereich Rasen
 *  oder Balkon ist), `counterScale` haelt die Beschriftung lesbar,
 *  waehrend die Kamera zoomt.
 */
/** Fenster und Tuerbogen einer Raumkontur.
 *
 *  Das Fenster sitzt in der Luecke, die es selbst geschlagen hat: die
 *  Mauer laeuft duenner weiter, in ihrer Mitte die Scheibe. Der Bogen
 *  liegt auf der Mauerkrone, damit ihn nicht das naechste Stueck Wand
 *  verschluckt.
 */
const fittingsOf = (
  { corners, crown, doors, windows, lift = STACK.rise },
  keep = () => true,
) =>
  // Erst die Bruestung -- sie steht in der Wandebene und muss unter der
  // Mauerkrone liegen, sonst haette das Fenster keinen Unterbau. Flach
  // gibt es keine Wandebene und damit auch keine Bruestung: im Grundriss
  // ist ein Fenster ein Strich in der Mauer, sonst nichts.
  (lift ? sillsOf(corners, windows, lift * 0.45, "window-sill", keep) : "") +
  windowsOf(crown, windows, STACK.wall, "window", keep) +
  swingsOf(crown, doors, "door", keep) +
  slidesOf(crown, doors, "door", keep);

const roomPolygon = (
  { project, floor, counterScale, borrowed, withLabel = true,
    withFittings = true, withWalls = true, lift = STACK.rise },
  area,
  keep = () => true,
) => {
  const width = (area.size && area.size.width) || 0.3;
  const height = (area.size && area.size.height) || 0.3;
  const x0 = area.position.x - width / 2;
  const y0 = area.position.y - height / 2;
  // The same outline the single-floor view clips to, projected. The two
  // views disagreeing about the shape of a room is the bug that made
  // the cloud a rectangle in the house view, and a niche visible on one
  // tab only would be the same bug wearing a different hat.
  const corners = shapeOf(area)
    .map((point) => [x0 + point.x * width, y0 + point.y * height])
    .map(([x, y]) => project(x, y));
  const points = corners.map((point) => `${point.x},${point.y}`).join(" ");
  // Der Raumname im Raum, wie in jedem Grundriss -- aber nicht in
  // seiner Mitte, sondern im hinteren Drittel.
  //
  // In der Mitte stand er genau dort, wo auch die Geraete stehen: die
  // Automatik setzt ein Geraet ohne eigene Angabe in die Raummitte, und
  // dessen Beschriftung haengt darunter. Auf dem ersten Bild fuer die
  // README las man deshalb "Adapter Arbeitszimmer" quer durch das Wort
  // "Arbeitszimmer". Nach hinten geschoben teilen sich beide den Raum:
  // der Name des Raumes hinten, was darin steht davor.
  //
  // Die Verschiebung geht nach oben statt auf einen festen Punkt im
  // Raumkasten, damit sie fuer jede Kontur gilt und nicht nur fuer das
  // Rechteck. Die hintere Kante ist im Bild waagerecht -- die Schraege
  // des Sandwiches verschiebt nur x --, also liegt alles zwischen Mitte
  // und dieser Kante sicher noch im Raum.
  const label = labelSpot(corners, area);

  // A virtual area is a cloud here too. It was a cloud on its own tab
  // and a rectangle in the house view, so the two views disagreed about
  // what the thing *is* -- and the house view is the one people open.
  // Walls, and only for rooms. A garden has no walls, and a cloud has
  // neither -- standing a terrace up on 26 units of masonry would say
  // the exact opposite of what a terrace is.
  //
  // Three parts, in the order you would see them: the floor inside the
  // room, the outside faces of the walls standing on it, and the top of
  // the masonry as a band with two edges. The band is what makes this
  // read as a plan rather than as a grey rectangle with a line round it.
  // Ein Balkon und ein Garten sind beide "outdoor", aber nicht dasselbe
  // Ding: der eine haengt am Haus, der andere liegt darum herum. Das
  // Modell kennt keinen eigenen Typ dafuer, also gilt hier dieselbe
  // Regel wie beim Rasen weiter oben -- Erdgeschoss ist Grundstueck,
  // alles darueber haengt am Bau. Ein Gelaender um den Rasen waere
  // genau das, wovor der Kommentar direkt darueber warnt.
      const outdoor = kindOf(area) === AREA_KIND.OUTDOOR;
  const deck = outdoor && !(floor && floor.ground);
  // Was draussen unter den Fuessen liegt. Ein Garten und eine Einfahrt
  // sind beide "aussen" und trotzdem nicht dasselbe: das eine ist Rasen,
  // das andere ist gepflastert, und in einem Grundriss ist genau das der
  // Unterschied, an dem man die Stelle wiedererkennt.
  const surface = outdoor
    ? ` surface-${String(area.surface || "lawn").replace(/[^a-z]/g, "")}`
    : "";
  const service = kindOf(area) === AREA_KIND.SERVICE;
  let shape = `<polygon class="room ${deck ? "deck" : ""}${surface}${
    service ? " service" : ""
  }" points="${points}"/>`;
  if (service) {
    // Ein Geraet steht im Raum, es *ist* keiner. Also keine Mauer, sondern
    // ein Gehaeuse: dieselbe Kontur ein Stueck nach innen versetzt, wie es
    // eine Bauzeichnung fuer einen Einbau tut. Zwei Linien statt eines
    // Bandes -- die zweite sagt "hier steht etwas", die Mauer wuerde
    // sagen "hier hoert der Raum auf", und das waere falsch.
    shape += `<polygon class="service-inlay" points="${insetOf(
      corners, Math.max(3, STACK.wall * 0.7),
    ).map((corner) => `${corner.x.toFixed(1)},${corner.y.toFixed(1)}`)
      .join(" ")}"/>`;
    // Und Hoehe, solange die Zeichnung welche hat: Ein Schrank im Raum
    // steht darin und liegt nicht darauf.
    if (lift) shape += wallsOf(corners, lift * 0.55, "service-body");
  }
  if (withWalls && kindOf(area) === AREA_KIND.INDOOR) {
    // Tueren und Fenster sind Luecken, keine eigenen Formen: die Wand
    // hoert davor auf und faengt dahinter wieder an. Deshalb wissen Wand
    // und Mauerkrone davon, und sonst nichts im Bild.
    // Eigene Oeffnungen -- und die des Nachbarn, dessen gemeinsame Wand
    // dieser Raum zeichnet. Eine Tuer gehoert der Wand, nicht dem Raum,
    // der sie eingetragen hat: wer die Wand malt, malt auch ihre Loecher.
    const lent = borrowed || {};
    const doors = [...doorsOf(area, corners.length), ...(lent.doors || [])];
    const windows = [
      ...windowsOfArea(area, corners.length),
      ...(lent.windows || []),
    ];
    const openings = [...openingsOf(area, corners.length), ...doors, ...windows]
      .filter((opening, index, all) => all.indexOf(opening) === index);
    const crown = corners.map((corner) => ({
      x: corner.x,
      y: corner.y - lift,
    }));
    // Die Wandflaeche gibt es nur schraeg. Flach faellt sie weg und die
    // Mauerkrone *ist* die Wand -- ein Band mit zwei Kanten um den Raum,
    // Luecken an den Tueren, genau wie es ein Grundriss zeichnet. Mit
    // `lift = 0` waere die Flaeche ohnehin null Einheiten hoch: ein
    // Polygon ohne Hoehe, das nichts zeigt und trotzdem im Bild steht.
    shape += (lift ? wallsOf(corners, lift, "room-wall", keep, openings) : "") +
      capsOf(crown, STACK.wall, "room-cap", keep, openings);
    // Fenster und Tuerbogen koennen auch getrennt kommen: im Bild werden
    // sie zuletzt gezeichnet, sonst deckt die Aussenwand des Hauses sie
    // zu -- und die sitzt genau dort, wo die Fenster sind.
    if (withFittings) {
      shape += fittingsOf({ corners, crown, doors, windows, lift }, keep);
    }
  }
  // Stufen. In der Referenzzeichnung ist die Treppe das, was einen
  // Grundriss auf den ersten Blick als Grundriss lesbar macht.
  //
  // Auf Hoehe der Mauerkrone und nach den Waenden gezeichnet, nicht auf
  // dem Rohboden davor: der Raum ist oben offen, aber seine vordere
  // Wandflaeche ist undurchsichtig und deckt alles zu, was auf der
  // Bodenplatte liegt -- die Stufen waren gezeichnet und trotzdem nicht
  // zu sehen. Quer zur langen Seite, denn dorthin laeuft eine Treppe.
  if (isStairs(area)) {
    shape += stairsOf(
      { project, x0, y0, width, height, lift },
      STACK.treads,
    );
  }
  // A balcony stands on the house, it does not stand inside it: a
  // railing you can see over instead of a wall you can't is the one
  // thing that says "outside" in a drawing made of nothing but lines.
  //
  // Und ein Belag darunter: eine leere Flaeche mit einem Gelaender darum
  // sieht aus wie ein Loch im Bild, kein Balkon.
  if (deck) {
    // Das Gelaender steht, also gibt es das nur schraeg. Flach bekommt
    // der Balkon eine Kante um den Belag -- im Grundriss ist ein
    // Gelaender ein Strich, kein Zaun.
    shape += deckingOf({ project, x0, y0, width, height }) +
      (lift
        ? wallsOf(corners, lift * 0.35, "deck-rail", keep)
        : capsOf(corners, STACK.wall * 0.6, "deck-rail-flat", keep));
  }
  if (kindOf(area) === AREA_KIND.VIRTUAL) {
    // Der Grundriss steht in der Flucht, also steht die Wolke mit
    // darin: zwei Kanten des projizierten Raumes sind die Achsen, an
    // denen sie gezeichnet wird. Damit gilt das auch weiter, seit die
    // Flanken nicht mehr parallel laufen.
    const origin = project(x0, y0);
    const alongX = project(x0 + width, y0);
    const alongY = project(x0, y0 + height);
    const across = { x: alongX.x - origin.x, y: alongX.y - origin.y };
    const deep = { x: alongY.x - origin.x, y: alongY.y - origin.y };
    // Eingepasst, nicht gezogen -- aber auch nicht kleingerechnet.
    //
    // Die Wolkenebene liegt flach, ihre Kaesten sind also viel breiter als
    // tief. Wer die Vorlage stur auf die Kastenkanten abbildet, bekommt
    // dort einen Streifen von sieben zu eins: ein Fleck, kein Zeichen. Wer
    // sie umgekehrt streng verhaeltnistreu hineinlegt, bekommt eine Wolke
    // von der Hoehe des flachen Kastens und nur einem Drittel seiner
    // Breite -- verloren in der Flaeche, die ihr gehoert.
    //
    // Also eine Grenze statt einer Regel: Die Wolke darf ihren Kasten
    // ausnutzen, bis sie `STRETCH` mal so lang gezogen ist wie ihre
    // Vorlage. Was danach noch an Kasten kommt, bleibt frei.
    const STRETCH = 2.5;
    const perX = Math.hypot(across.x, across.y) / 100;
    const perY = Math.hypot(deep.x, deep.y) / 60;
    const unit = Math.min(perX, perY) || perX || perY;
    const fitX = perX > 0 ? Math.min(1, (unit * STRETCH) / perX) : 1;
    const fitY = perY > 0 ? Math.min(1, (unit * STRETCH) / perY) : 1;
    const start = {
      x: origin.x + across.x * (1 - fitX) / 2 + deep.x * (1 - fitY) / 2,
      y: origin.y + across.y * (1 - fitX) / 2 + deep.y * (1 - fitY) / 2,
    };
    const matrix = [
      (across.x / 100) * fitX, (across.y / 100) * fitX,
      (deep.x / 60) * fitY, (deep.y / 60) * fitY,
      start.x, start.y,
    ]
      .map((value) => value.toFixed(4))
      .join(",");
    shape = `<path class="stack-cloud" transform="matrix(${matrix})"
      d="${CLOUD_PATH}"/>`;
  }

  // Die Beschriftung kann auch getrennt kommen: im Bild wird sie zuletzt
  // gezeichnet, sonst malt die Vorderwand des Hauses sie zu.
  return withLabel ? `${shape}${roomLabelHtml(
    { counterScale },
    area,
    label,
  )}` : shape;
};

/** Die Einbauten eines Raumes, ohne den Raum: Fenster und Tuerbogen.
 *
 *  Getrennt aus demselben Grund wie der Name: die Aussenwand des Hauses
 *  wird nach den Raeumen gezeichnet, und ein Fenster sitzt genau in ihr.
 *  Beim Raum gezeichnet lag jedes Fenster einer Aussenwand hinter der
 *  Wand, in der es steckt.
 */
const roomFittingsHtml = (
  { project, borrowed, lift = STACK.rise },
  area,
  keep = () => true,
) => {
  if (kindOf(area) !== AREA_KIND.INDOOR) return "";
  const width = (area.size && area.size.width) || 0.3;
  const height = (area.size && area.size.height) || 0.3;
  const x0 = area.position.x - width / 2;
  const y0 = area.position.y - height / 2;
  const corners = shapeOf(area)
    .map((point) => [x0 + point.x * width, y0 + point.y * height])
    .map(([x, y]) => project(x, y));
  const lent = borrowed || {};
  return fittingsOf(
    {
      corners,
      // Auf der Mauerkrone -- und flach *ist* die Krone die Wand. Mit
      // fest verdrahteten 26 Einheiten Hoehe schwebte im Grundriss jeder
      // Tuerbogen und jedes Fenster ueber seiner Wand: gezeichnet war es
      // richtig, es lag nur nicht dort, wo die Wand ist.
      crown: corners.map((corner) => ({ x: corner.x, y: corner.y - lift })),
      lift,
      doors: [...doorsOf(area, corners.length), ...(lent.doors || [])],
      windows: [
        ...windowsOfArea(area, corners.length),
        ...(lent.windows || []),
      ],
    },
    keep,
  );
};

/** Wo der Name eines Raumes steht -- als eigenes Stueck Zeichnung.
 *
 *  Getrennt, weil die Reihenfolge im Bild eine andere ist als die
 *  Reihenfolge im Raum: erst alle Raeume, dann die Vorderwand des Hauses,
 *  und ganz zuletzt die Namen. Stand der Name beim Raum, verschwand er
 *  hinter der Wand davor -- ausgerechnet in den vorderen Zimmern, die dem
 *  Betrachter am naechsten sind.
 */
const roomLabelHtml = ({ counterScale }, area, label) =>
  `<g data-at-x="${label.x}" data-at-y="${label.y}"
       transform="translate(${label.x},${label.y}) scale(${
         (counterScale * (label.fit === undefined ? 1 : label.fit)).toFixed(3)
       })">${roomLabel(area.name)}</g>`;

/** Wo die Beschriftung eines Raumes sitzt, ohne ihn zu zeichnen. */
const roomLabelAt = ({ project }, area) => {
  const width = (area.size && area.size.width) || 0.3;
  const height = (area.size && area.size.height) || 0.3;
  const x0 = area.position.x - width / 2;
  const y0 = area.position.y - height / 2;
  const corners = shapeOf(area)
    .map((point) => [x0 + point.x * width, y0 + point.y * height])
    .map(([x, y]) => project(x, y));
  return labelSpot(corners, area);
};

/** Tueren und Fenster auf dem Plan, zum Anfassen.
 *
 *  Eine Oeffnung hat keine eigene Kennung -- ihre Stelle in der Liste
 *  ist ihre Kennung. Der Griff sitzt in Kastenkoordinaten des Raumes,
 *  genau wie eine Ecke: auf der Wand, an der die Oeffnung liegt, an der
 *  Stelle, an der sie liegt. Ziehen verschiebt sie die Wand entlang,
 *  klicken nimmt sie weg. Zahlen braucht dafuer niemand.
 */
const openingHandlesHtml = (area, kind, openings, picked = -1) => {
  const id = escapeHtml(area.id);
  const shape = shapeOf(area);
  const word = kind === "door" ? "Tür" : "Fenster";
  return openings
    .map((opening, index) => {
      const here = shape[Number(opening.side) % shape.length];
      const next = shape[(Number(opening.side) + 1) % shape.length];
      if (!here || !next) return "";
      const at = Number(opening.at);
      const x = here.x + (next.x - here.x) * at;
      const y = here.y + (next.y - here.y) * at;
      return `<span class="opening-grip ${kind} ${picked === index ? "on" : ""}"
          style="left:${(x * 100).toFixed(2)}%;top:${(y * 100).toFixed(2)}%"
          data-opening-area="${id}" data-opening-kind="${kind}"
          data-opening-index="${index}"
          title="Ziehen verschiebt sie"
          ><button class="opening-drop" data-opening-drop="${id}"
                   data-opening-kind="${kind}" data-opening-index="${index}"
                   title="${escapeHtml(word)} entfernen">×</button></span>`;
    })
    .join("");
};

/** Die Ecken einer Raumkontur zum Anfassen: ziehen, entfernen, eine
 *  neue dazwischensetzen. */
const cornerHandlesHtml = (area) => {
  const id = escapeHtml(area.id);
  const shape = shapeOf(area);
  const at = (point) =>
    `left:${(point.x * 100).toFixed(2)}%;top:${(point.y * 100).toFixed(2)}%`;
  // Eine ganze Wand zum Anfassen, nicht nur ihre Enden.
  //
  // Bei einem L-Raum ist die Abschlusswand des kurzen Schenkels eine
  // Strecke zwischen zwei Ecken. Wer sie verschieben will, musste bisher
  // beide Ecken einzeln ziehen und traf dabei nie genau dieselbe Strecke
  // -- aus dem rechten Winkel wurde eine Schraege. Hier wandern beide
  // Enden gemeinsam, und die beiden anschliessenden Waende werden dabei
  // laenger oder kuerzer: genau das, was ein L laenger zieht.
  //
  // Nur waagerecht und senkrecht. Eine schraege Wand hat keine Richtung,
  // in die sie "einfach" ausweicht, und raten waere schlechter als nichts.
  const grips = shape
    .map((point, index) => {
      const next = shape[(index + 1) % shape.length];
      const flat = Math.abs(point.y - next.y) < 0.001;
      const upright = Math.abs(point.x - next.x) < 0.001;
      if (flat === upright) return "";
      const span = flat
        ? `left:${(Math.min(point.x, next.x) * 100).toFixed(2)}%;` +
          `top:${(point.y * 100).toFixed(2)}%;` +
          `width:${(Math.abs(next.x - point.x) * 100).toFixed(2)}%`
        : `left:${(point.x * 100).toFixed(2)}%;` +
          `top:${(Math.min(point.y, next.y) * 100).toFixed(2)}%;` +
          `height:${(Math.abs(next.y - point.y) * 100).toFixed(2)}%`;
      return `<span class="wall-grip ${flat ? "flat" : "upright"}"
          style="${span}" data-edge-area="${id}" data-edge-index="${index}"
          data-edge-axis="${flat ? "y" : "x"}"
          title="Diese Wand verschieben"></span>`;
    })
    .join("");
  const corners = shape
    .map(
      (point, index) => `<span class="corner" style="${at(point)}"
          data-corner-area="${id}" data-corner-index="${index}"
          title="Ecke ziehen"
          ><button class="corner-drop" data-corner-drop="${id}"
                   data-corner-index="${index}"
                   title="Diese Ecke entfernen">×</button></span>`,
    )
    .join("");
  // Only worth offering while there is still a corner to spare: below
  // three points there is no polygon left to draw.
  const adders = shape
    .map((point, index) => {
      const next = shape[(index + 1) % shape.length];
      const middle = { x: (point.x + next.x) / 2, y: (point.y + next.y) / 2 };
      return `<span class="corner add" style="${at(middle)}"
          data-corner-add="${id}" data-corner-index="${index}"
          title="Hier eine neue Ecke setzen">+</span>`;
    })
    .join("");
  return grips + corners + adders;
};


/** Die Oeffnungen eines Raumes als Bedienelemente.
 *
 *  Tueren und Fenster teilen sich diese Liste, weil sie sich dieselben
 *  drei Angaben teilen: welche Kante, wo darauf, wie breit. Was sie
 *  unterscheidet, entscheidet die Zeichnung -- ein Bogen oder eine
 *  Bruestung -- und nicht das Formular.
 */
const OPENINGS = {
  door: {
    title: "Türen",
    one: "Tür",
    note: `Schneller geht es auf dem Plan: oben in der Werkzeugleiste auf
           das Tür-Symbol, dann auf die Wand klicken — dort ist sie. Hier
           stehen dieselben Türen als Zahlen, für den Fall, dass es genau
           stimmen soll. Angaben als Anteil der Wand, damit die Tür bleibt,
           wo sie ist, wenn der Raum größer wird.`,
    empty: "Noch keine Tür.",
  },
  window: {
    title: "Fenster",
    one: "Fenster",
    note: `Schneller geht es auf dem Plan: oben in der Werkzeugleiste auf
           das Fenster-Symbol, dann auf die Wand klicken. Hier stehen
           dieselben Fenster als Zahlen, gemessen wie eine Tür, als Anteil
           der Wand.`,
    empty: "Noch kein Fenster.",
  },
};

const openingsHtml = (area, kind, openings, sideMetres = null) => {
  const words = OPENINGS[kind];
  const sides = shapeOf(area).length;
  // Wie lang die Wand ist, an der die Oeffnung sitzt -- nur im
  // Meter-Modus bekannt. Ohne sie bleibt es beim Regler: ein Anteil der
  // Wand ist immer richtig, nur eben nichts, was jemand nachmisst.
  const metresOn = (side) =>
    sideMetres && sideMetres[side] > 0 ? sideMetres[side] : null;
  const rows = openings
    .map(
      (opening, index) => `
      <div class="door">
        <span class="door-side">${escapeHtml(sideName(Number(opening.side)))}</span>
        <label class="door-slide">
          <span class="muted">Mitte</span>
          <input type="range" min="0" max="1" step="0.01"
                 value="${Number(opening.at)}"
                 data-${kind}="${index}" data-${kind}-field="at">
        </label>
        <label class="door-slide">
          <span class="muted">Breite</span>
          <input type="range" min="0.05" max="0.9" step="0.01"
                 value="${Number(opening.width)}"
                 data-${kind}="${index}" data-${kind}-field="width">
        </label>
        ${
          metresOn(Number(opening.side))
            ? `<label class="door-metres">
                 <input type="number" min="0.2" max="10" step="0.05"
                        value="${(
                          Number(opening.width) * metresOn(Number(opening.side))
                        ).toFixed(2)}"
                        data-${kind}="${index}"
                        data-${kind}-field="width-metres"> m
               </label>`
            : ""
        }
        ${
          kind === "door"
            ? `<label class="door-kind">
                 <input type="checkbox" data-door="${index}"
                        data-door-field="slide"
                        ${isSliding(opening) ? "checked" : ""}>
                 <span class="muted">Schiebetür</span>
               </label>`
            : ""
        }
        <button class="icon-btn" data-${kind}-remove="${index}"
                title="${escapeHtml(words.one)} entfernen">
          <ha-icon icon="mdi:close"></ha-icon>
        </button>
      </div>`,
    )
    .join("");
  const add = Array.from({ length: sides }, (_unused, side) => side)
    .map(
      (side) => `<button class="chip" data-${kind}-add="${side}">
        + ${escapeHtml(sideName(side))}
      </button>`,
    )
    .join("");
  return `
    <h3>${escapeHtml(words.title)}</h3>
    <p class="note">${words.note}</p>
    ${rows ? `<div class="doors">${rows}</div>`
           : `<p class="note">${escapeHtml(words.empty)}</p>`}
    <div class="chips">${add}</div>`;
};

/** Die Tuer- und Fensterliste eines Raumes als Bedienelemente.
 *
 *  Nur fuer Raeume: ein Garten hat keine Waende, in die eine Luecke
 *  passen koennte, und die Wolke erst recht nicht.
 */
const doorsHtml = (area, sideMetres = null) => {
  if (kindOf(area) !== AREA_KIND.INDOOR) return "";
  const sides = shapeOf(area).length;
  return (
    openingsHtml(area, "door", doorsOf(area, sides), sideMetres) +
    openingsHtml(area, "window", windowsOfArea(area, sides), sideMetres)
  );
};


// ── Was ein Geraet gerade sagt ────────────────────────────
//
// Ein Geraet hat oft ein Dutzend Entitaeten, und die meisten davon will
// niemand sehen: Firmware-Version, Signalstaerke, "Letzte Aktualisierung",
// ein Dutzend Diagnose-Schalter. Interessant sind ein bis vier Zahlen, und
// welche das sind, haengt am *Messwert* und nicht am Hersteller -- ein
// Reifendrucksensor ist Druck und Temperatur, ein Heizkoerperventil ist
// Ist- und Solltemperatur, und beides gilt fuer jedes Fabrikat.
//
// Deshalb wird nach `device_class` ausgewaehlt und nicht nach Namen. Das
// ist zugleich das Einzige, was hier ueberhaupt erlaubt ist: Der Hub darf
// keine Integration kennen, und ein Renderer, der auf "tpms" oder "tado"
// prueft, waere genau dieselbe Regelverletzung eine Ebene tiefer.

/** Wie interessant eine Messgroesse ist -- kleiner heisst weiter vorn.
 *
 *  Die Reihenfolge ist eine Aussage darueber, wofuer man ein Geraet
 *  ansieht: Was es *misst*, bevor was es *ueber sich selbst* meldet. Ein
 *  Batteriestand ist wichtig, aber niemand faehrt mit der Maus ueber einen
 *  Reifendrucksensor, um die Batterie zu sehen.
 */
const READING_RANK = Object.freeze({
  pressure: 0,
  temperature: 1,
  humidity: 2,
  co2: 3,
  carbon_dioxide: 3,
  illuminance: 4,
  power: 5,
  current: 6,
  voltage: 7,
  energy: 8,
  moisture: 9,
  speed: 10,
  battery: 20,
  signal_strength: 30,
});

/** Wird diese Entitaet als Messwert gezeigt?
 *
 *  Nur was eine Messgroesse *und* eine Einheit hat, oder ein `climate` mit
 *  seinen beiden Temperaturen. Alles andere ist ein Schalter, ein Text
 *  oder eine Diagnose -- und davon hat ein Geraet mehr, als in einen
 *  Tooltip passt.
 */
const readingsOf = (entities, limit = 4) => {
  const found = [];
  for (const entity of Array.isArray(entities) ? entities : []) {
    if (!entity || !entity.entity_id) continue;
    const rank = READING_RANK[entity.device_class];
    // Ein Heizkoerper meldet als Zustand "heat" oder "off"; die Zahlen,
    // um die es geht, stehen daneben. Zwei Zeilen aus einer Entitaet --
    // und die Solltemperatur ist die interessantere, denn sie ist die,
    // die jemand eingestellt hat.
    if (Number.isFinite(entity.current) || Number.isFinite(entity.target)) {
      if (Number.isFinite(entity.target)) {
        found.push({ id: `${entity.entity_id}:target`, order: -1,
                     label: "Soll", value: entity.target, unit: entity.unit || "°C" });
      }
      if (Number.isFinite(entity.current)) {
        found.push({ id: `${entity.entity_id}:current`, order: -0.5,
                     label: "Ist", value: entity.current, unit: entity.unit || "°C" });
      }
      continue;
    }
    if (rank === undefined || !entity.unit) continue;
    const value = Number(entity.state);
    if (!Number.isFinite(value)) continue;
    found.push({
      id: entity.entity_id,
      order: rank,
      label: entity.name || entity.entity_id,
      value,
      unit: entity.unit,
    });
  }
  // Stabil sortiert: Bei gleichem Rang entscheidet die Reihenfolge, in der
  // Home Assistant die Entitaeten fuehrt, und nicht der Zufall.
  return found
    .map((reading, index) => ({ reading, index }))
    .sort((a, b) => a.reading.order - b.reading.order || a.index - b.index)
    .slice(0, limit)
    .map(({ reading }) => reading);
};

/** Eine Zahl, wie man sie hinschreibt: mit Komma, ohne Rauschen.
 *
 *  Eine Nachkommastelle bei Temperaturen und Druecken, keine bei allem,
 *  was ohnehin ganzzahlig ankommt. "23.500000000000004 °C" ist kein
 *  Messwert, das ist ein Gleitkommafehler mit Einheit.
 */
const readingText = (reading) => {
  const value = Number(reading.value);
  const rounded = Math.abs(value) >= 100 || Number.isInteger(value)
    ? Math.round(value)
    : Math.round(value * 10) / 10;
  const unit = reading.unit ? ` ${reading.unit}` : "";
  return `${String(rounded).replace(".", ",")}${unit}`;
};

/** Was ein Geraet gerade sagt, als Kaertchen.
 *
 *  Ohne Messwerte bleibt der Zustand -- "an", "offline". Der ist immer da
 *  und sagt wenigstens, ob das Ding lebt. Ganz ohne Inhalt kommt gar
 *  nichts: Ein leerer Kasten, der nach einer Sekunde aufgeht, ist
 *  schlimmer als keiner.
 */
const hoverCardHtml = (node, readings) => {
  const rows = readings
    .map(
      (reading) => `<tr><th>${escapeHtml(reading.label)}</th>
        <td>${escapeHtml(readingText(reading))}</td></tr>`,
    )
    .join("");
  const state = node.state && node.state !== "unknown"
    ? `<p class="peek-state">${escapeHtml(node.state)}</p>`
    : "";
  if (!rows && !state) return "";
  return `<div class="peek-head">${escapeHtml(node.label || node.id)}</div>
    ${rows ? `<table class="peek-rows">${rows}</table>` : ""}${state}`;
};

/** Ein Verlauf als Kurve. Zwei Punkte sind das Minimum -- ein einzelner
 *  Messwert ist kein Verlauf, sondern eine Zahl. */
const sparklineHtml = (series) => {
  const points = series
    .map((point) => Number(point.value))
    .filter((value) => Number.isFinite(value));
  if (points.length < 2) {
    return `<p class="note">Zu wenig Verlauf für eine Kurve.</p>`;
  }
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;
  const path = points
    .map(
      (value, index) =>
        `${(index / (points.length - 1)) * 100},${
          30 - ((value - min) / span) * 28
        }`,
    )
    .join(" ");
  return `
    <svg class="spark" viewBox="0 0 100 30" preserveAspectRatio="none">
      <polyline points="${path}" fill="none"
        stroke="var(--primary-color, #03a9f4)" stroke-width="1.5"
        vector-effect="non-scaling-stroke"/>
    </svg>
    <p class="note">${points.length} Punkte · ${min} … ${max}</p>`;
};


export {
  openingsHtml,
  roomFittingsHtml,
  roomLabel,
  roomLabelLines,
  labelFit,
  roomLabelHtml,
  roomLabelAt,
  roomPolygon,
  cornerHandlesHtml,
  openingHandlesHtml,
  doorsHtml,
  sparklineHtml,
  readingsOf,
  readingText,
  hoverCardHtml,
  escapeHtml,
};
