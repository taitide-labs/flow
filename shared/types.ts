export type BreakpointId = "mobile" | "tablet" | "desktop" | "wide";

export interface BreakpointSpec {
  id: BreakpointId;
  label: string;
  shortLabel: string;
  width: number;
  height: number;
  defaultChrome: DeviceChrome;
}

export type DeviceChrome = "mobile" | "desktop" | "browser" | "none";

export const BREAKPOINTS: Record<BreakpointId, BreakpointSpec> = {
  mobile: {
    id: "mobile",
    label: "Mobile",
    shortLabel: "390",
    width: 390,
    height: 844,
    defaultChrome: "mobile",
  },
  tablet: {
    id: "tablet",
    label: "Tablet",
    shortLabel: "768",
    width: 768,
    height: 1024,
    defaultChrome: "browser",
  },
  desktop: {
    id: "desktop",
    label: "Desktop",
    shortLabel: "1280",
    width: 1280,
    height: 800,
    defaultChrome: "desktop",
  },
  wide: {
    id: "wide",
    label: "Wide Web",
    shortLabel: "1440",
    width: 1440,
    height: 900,
    defaultChrome: "browser",
  },
};

export const BREAKPOINT_ORDER: BreakpointId[] = ["mobile", "tablet", "desktop", "wide"];

export type ScreenShellMode = "shared" | "raw";

export interface FlowScreenMeta {
  id: string;
  title: string;
  route?: string;
  description?: string;
  file: string;
  breakpoint: BreakpointId;
  deviceChrome: DeviceChrome;
  shell: ScreenShellMode;
  x: number;
  y: number;
}

export interface FlowScreen extends FlowScreenMeta {
  html: string;
}

export type RadiusScale = "sharp" | "balanced" | "soft";
export type DensityScale = "compact" | "comfortable";

export interface DesignTokens {
  name: string;
  mode: "light" | "dark";
  accent: string;
  accentName: string;
  neutralTint: "zinc" | "slate" | "stone";
  radius: RadiusScale;
  density: DensityScale;
  fontSans: string;
  fontMono: string;
  palette: {
    bg: string;
    surface: string;
    surfaceSubtle: string;
    border: string;
    text: string;
    textMuted: string;
    accent: string;
    accentSoft: string;
    accentFg: string;
    success: string;
    warning: string;
    danger: string;
  };
}

export type EventNodeKind = "command" | "event" | "read_model" | "automation";
export type SlicePattern = "state_change" | "state_view" | "automation" | "translation";

export interface EventField {
  name: string;
  type: string;
  required?: boolean;
  note?: string;
}

export interface GwtSpec {
  id: string;
  title: string;
  given: string[];
  when: string;
  then: string[];
  status: "proposed" | "approved" | "rejected";
}

export interface DomBinding {
  screenId: string;
  flowId: string;
  role: "trigger" | "view";
  label?: string;
}

export interface EventSlice {
  id: string;
  order: number;
  title: string;
  pattern: SlicePattern;
  screenIds: string[];
}

export interface EventNode {
  id: string;
  sliceId: string;
  kind: EventNodeKind;
  title: string;
  summary: string;
  aggregate?: string;
  fields: EventField[];
  gwt: GwtSpec[];
  domBindings: DomBinding[];
  terms: string[];
}

export interface EventEdge {
  id: string;
  from: string;
  to: string;
  label?: string;
  kind: "triggers" | "emits" | "projects" | "automates";
}

export interface EventModel {
  x: number;
  y: number;
  slices: EventSlice[];
  nodes: EventNode[];
  edges: EventEdge[];
}

export type CommentCategory = "decision" | "change" | "question";
export type CommentStatus = "open" | "resolved";

export interface CommentMessage {
  id: string;
  author: "human" | "agent";
  authorName: string;
  body: string;
  createdAt: string;
}

export interface FlowComment {
  id: string;
  targetType: "dom" | "event_node" | "screen";
  screenId?: string;
  flowId?: string;
  selector?: string;
  elementTag?: string;
  elementText?: string;
  /** Anchor position within screen viewport when element rect isn't resolved yet (0..1) */
  anchorX?: number;
  anchorY?: number;
  eventNodeId?: string;
  category: CommentCategory;
  status: CommentStatus;
  messages: CommentMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface GlossaryTerm {
  id: string;
  term: string;
  aliases: string[];
  context: string;
  definition: string;
  linkedNodeIds: string[];
}

export interface FlowProjectConfig {
  id: string;
  name: string;
  summary: string;
  updatedAt: string;
  designSystemPosition: { x: number; y: number };
  screens: FlowScreenMeta[];
}

export interface FlowWorkspace {
  project: FlowProjectConfig;
  tokens: DesignTokens;
  screens: FlowScreen[];
  model: EventModel;
  comments: FlowComment[];
  glossary: GlossaryTerm[];
}

export interface IframeDomRect {
  x: number;
  y: number;
  width: number;
  height: number;
  visible: boolean;
}

export interface HoveredDomInfo {
  screenId: string;
  selector: string;
  flowId?: string;
  commandId?: string;
  viewId?: string;
  tag: string;
  text: string;
  rect: IframeDomRect;
}
