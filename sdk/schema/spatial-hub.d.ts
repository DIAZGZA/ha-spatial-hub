/**
 * Spatial Hub — Typen für Renderer.
 *
 * Abschrift von `model.schema.json`, das eine Abschrift von
 * `docs/SPECIFICATION.md` ist. Wo sie sich widersprechen, gilt die Prosa:
 * Diese Datei sagt, welche Felder es gibt, nicht was sie bedeuten. Die
 * Kommentare hier sind Merkzettel, kein Vertrag — jeder zeigt auf den
 * Abschnitt, in dem es wirklich steht.
 *
 * Keine Abhängigkeit, kein Build. Eine Datei danebenlegen genügt:
 *
 *     import type { SpatialModel } from "./spatial-hub";
 *     const model: SpatialModel = message.result;
 */

/** Normalisierte Etagen-Koordinaten, keine Pixel. § Position */
export interface Position {
  x: number;
  y: number;
  /** Freie Höhe. Ein 2D-Renderer darf sie ignorieren. */
  z?: number;
}

export interface Point {
  x: number;
  y: number;
}

/** Mindestens drei Punkte. */
export type Polygon = Point[];

/** `position` ist die **Mitte** dieses Kastens, nicht seine Ecke. */
export interface Size {
  width: number;
  height: number;
}

/** Achsenparalleles Rechteck, von der linken oberen Ecke aus. */
export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Eine Tür oder ein Fenster: keine eigene Form, sondern eine Lücke in der
 * Wand. Kastenlokal — gerechnet gegen die `size` des Bereichs. § Türen
 */
export interface Opening {
  /**
   * Index der Kante in der Kontur, in derselben Reihenfolge, in der sie
   * läuft: Kante `i` führt von Ecke `i` zu Ecke `i+1`. Ohne `shape` sind
   * das die vier Kanten des Rechtecks: 0 hinten, 1 rechts, 2 vorne,
   * 3 links.
   */
  side: number;
  /** Die **Mitte** der Öffnung auf dieser Kante, 0…1. */
  at: number;
  /** Anteil der Kante. Erreicht nie 1. */
  width: number;
  /** Nur bei Türen: `slide` bekommt keinen Schwenkbogen. */
  kind?: "swing" | "slide";
}

/** Nähe statt Ort. Der Hub macht daraus einen Punkt. § Anchor */
export interface Anchor {
  id: string;
  /** Relativ und einheitenlos; größer heißt näher. */
  weight?: number;
}

export interface Action {
  id: string;
  label?: string;
  icon?: string;
  /** Verlangt eine Rückfrage vor dem Ausführen. */
  confirm?: boolean;
}

/**
 * Was ein Gerät gerade sagt. Ohne `unit` und `device_class` ist `"2.4"`
 * eine Zahl und keine Angabe. Eine Auswahl MUSS an `device_class`
 * hängen und **nie** am Namen einer Integration.
 */
export interface EntityState {
  entity_id: string;
  name?: string;
  state?: string | null;
  unit?: string | null;
  device_class?: string | null;
  /** Ist- und Solltemperatur einer `climate`-Entität. */
  current?: number | null;
  target?: number | null;
}

/**
 * Diese fünf SOLL ein Renderer von sich aus einfärben können — jeder
 * andere String ist trotzdem erlaubt und bedeutet etwas.
 */
export type KnownState = "online" | "offline" | "on" | "off" | "unknown";
export type NodeState = KnownState | (string & {});

export type EdgeQuality = "good" | "fair" | "poor" | "unknown";

/** Ein Ding, das irgendwo sitzt. § Node */
export interface SpatialNode {
  /** Auf der Leitung **mit** Präfix: `provider:eigene_id`. § Kennungen */
  id: string;
  label?: string;
  area_id?: string | null;
  floor_id?: string | null;
  position?: Position | null;
  state?: NodeState;
  icon?: string;
  /** CSS-Farbe; überschreibt die Zustandsfarbe. Leer heißt: keine. */
  color?: string;
  entity_id?: string | null;
  device_id?: string | null;
  actions?: Action[];
  anchors?: Anchor[];
  entities?: EntityState[];
  /** Vom Hub gesetzt. **Die Sichtbarkeit hängt hieran**, nicht an `layer_id`. */
  provider_id?: string;
  /** Zugehörigkeit, nicht Sichtbarkeit. § Ebenen */
  layer_id?: string;
  scale?: number;
  rotation?: number;
  label_offset?: Point | null;
  metadata?: Record<string, unknown>;
}

/** Eine Beziehung zwischen zwei Nodes. § Edge */
export interface SpatialEdge {
  id?: string;
  /** Node-ID, auf der Leitung **mit** Präfix. */
  source: string;
  target: string;
  label?: string;
  value?: number | null;
  quality?: EdgeQuality;
  color?: string;
  width?: number;
  directed?: boolean;
  /** Die Konvention für Schätzungen. */
  dashed?: boolean;
  animated?: boolean;
  actions?: Action[];
  provider_id?: string;
  layer_id?: string;
  metadata?: Record<string, unknown>;
}

/**
 * Genau vier, eine Aufzählung und kein freier String. Ein Gerät ist kein
 * Zimmer, und die Cloud ist kein Gerät. § Area Type
 */
export type AreaKind = "indoor" | "outdoor" | "service" | "virtual";

export interface Area {
  id: string;
  name?: string;
  floor_id?: string | null;
  icon?: string;
  kind: AreaKind;
  /** Doppelung von `kind === "outdoor"`. Wer `kind` liest, braucht es nicht. */
  outdoor?: boolean;
  /** Bodenbelag als Zeichenhinweis, z. B. `lawn`, `deck`, `gravel`. */
  surface?: string;
  /** Die Art wurde aus dem Namen geraten, nicht bestätigt. */
  auto?: boolean;
  /** Die **Mitte** des Kastens. */
  position?: Position | null;
  size?: Size | null;
  /** Kontur in Koordinaten des **eigenen** Kastens: 0,0 links oben. */
  shape?: Polygon | null;
  doors?: Opening[];
  windows?: Opening[];
  /** Typischerweise eine `data:`-URL. Der Hub liest sie nie. */
  background?: string | null;
  /** Bereiche, mit denen dieser sich **keine** Wand teilt. Schlägt die Geometrie. */
  unjoined?: string[];
  in_sandwich?: boolean;
  single_only?: boolean;
}

export interface Floor {
  id: string;
  name?: string;
  level?: number | null;
  icon?: string;
  /** Das Erdgeschoss. Außenbereiche hängen hier. */
  ground?: boolean;
  /** Bauflucht. Außenbereiche zählen nicht mit; `null` heißt: keine Innenräume. */
  outline?: Box | null;
  has_outdoor?: boolean;
  /** Wie weit das Fenster dieser Etage über 0…1 hinausgeht. Derzeit 0,28. */
  outdoor_margin?: number;
  /** `null` heißt **kein** Grundstück, nicht „unbekannt". */
  plot?: Polygon | null;
  /** Wie breit das Haus in Wirklichkeit ist. Fehlt es, zeigt ein Renderer keine Maße. */
  metres?: number | null;
}

export interface Layer {
  id: string;
  name?: string;
  icon?: string;
  z_index?: number;
  opacity?: number;
  /** Nutzerentscheidung, wird gespeichert. */
  visible?: boolean;
  provider_id?: string;
}

/** Vom Nutzer zusammengestellt, quer zu den Providern. */
export interface CustomLayer {
  id: string;
  name?: string;
  icon?: string;
  domains?: string[];
  device_classes?: string[];
  topology?: boolean;
  z_index?: number;
}

/** Ein fehlendes Feld ist `false`. */
export interface Capabilities {
  nodes?: boolean;
  edges?: boolean;
  history?: boolean;
  animation?: boolean;
  popup?: boolean;
  actions?: boolean;
  custom_icons?: boolean;
}

export interface IconEntry {
  svg?: string;
  default_color?: string;
}

/** Schlüssel → Symbol. Als Schlüssel SOLLEN MDI-Namen dienen. § Icon */
export type IconSet = Record<string, IconEntry>;

export interface Provider {
  id: string;
  name?: string;
  icon?: string;
  version?: string;
  capabilities?: Capabilities;
  layers?: Layer[];
  icon_set?: IconSet;
  /** MUSS ein Pfad innerhalb dieser Instanz sein; alles andere wird verworfen. */
  panel_url?: string;
}

/** Eine Fläche ohne Bereich dahinter. */
export interface FreeShape {
  id: string;
  floor_id?: string | null;
  name?: string;
  color?: string;
  points: Polygon;
}

export interface ThemeFallback {
  accent?: string;
  state_colors?: Record<string, string>;
  quality_colors?: Record<string, string>;
}

/**
 * Färbt das **gemeinsame Vokabular** und nie eine einzelne Integration.
 * Aufgelöst wird im Hub — ein zweiter Renderer bekommt dieselben Farben,
 * ohne ein Preset nachzubauen. Ein leerer Farbwert heißt *erben*. § Theme
 */
export interface Theme {
  preset?: "auto" | "classic" | "blueprint" | "neon" | "paper";
  accent?: string;
  surface?: string;
  ink?: string;
  state_colors?: Record<string, string>;
  quality_colors?: Record<string, string>;
  node_shape?: "circle" | "rounded" | "square";
  node_size?: number;
  labels?: "always" | "hover" | "never";
  edge_style?: "straight" | "curved";
  /** Nur für Kanten **ohne** eigene `width`. */
  edge_width?: number;
  /** `filled` Fläche und Rand · `outline` nur Rand · `none` kein Raumkörper. */
  room_style?: "outline" | "filled" | "none";
  /** Bewegt Außenwände, Innenwände und Etagenplatten **gemeinsam**. */
  house_weight?: number;
  snap_reach?: number;
  fallback?: ThemeFallback;
}

/** Eine Quittung: der Hub hat es bereits herausgenommen. */
export interface Hidden {
  nodes?: string[];
  areas?: string[];
}

/** Was `spatial_hub/model` liefert. */
export interface SpatialModel {
  api_version: number;
  floors: Floor[];
  areas: Area[];
  layers: Layer[];
  nodes: SpatialNode[];
  edges: SpatialEdge[];
  providers: Provider[];
  theme: Theme;
  shapes?: FreeShape[];
  /** `provider_id` → Symbolsatz. Derselbe Inhalt wie `providers[].icon_set`. */
  icon_sets?: Record<string, IconSet>;
  hidden?: Hidden;
  custom_layers?: CustomLayer[];
  /**
   * Wahr, solange niemand die eigenen Ebenen angefasst hat. Nie
   * eingerichtet und auf nichts eingerichtet sind verschiedene
   * Antworten.
   */
  custom_layers_are_default?: boolean;
}

/*
 * Hier stand einmal `user?: { is_admin?: boolean }`, und das war falsch:
 * Der Hub liefert es nicht und weiß es nicht. `is_admin` kommt von Home
 * Assistant selbst, mit `{"type": "auth/current_user"}` direkt nach
 * `auth_ok` — siehe RENDERER.md § Transport.
 *
 * Ein unabhängiger Editor hat den Widerspruch gemeldet: Das Schema
 * versprach ein Feld, das die Prosa ausdrücklich verneint, und er hat
 * beide Wege eingebaut, um sicherzugehen. Genau davor warnt die README
 * daneben — wo Prosa und Schema sich widersprechen, gilt die Prosa, und
 * das Schema ist falsch abgeschrieben.
 */

/*
 * Die einzige Sichtbarkeitsregel, als Erinnerung. Ein Provider verschwindet
 * vom Plan, wenn **alle** seine Ebenen unsichtbar sind — nie halb, nie
 * geraten, und `layer_id` blendet nichts aus:
 *
 *     const visible = (node: SpatialNode, layers: Layer[]) =>
 *       layers.some((l) => l.provider_id === node.provider_id && l.visible);
 *
 * Hier steht bewusst keine `declare function`: Diese Datei liefert Typen
 * und keinen Code, und ein Name, hinter dem nichts liegt, ist ein
 * Linkfehler, der erst beim Bauen auffällt.
 */
