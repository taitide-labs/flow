export type PlatformId = "web" | "mobile" | "desktop";

export type ViewportId = "phone" | "tablet" | "laptop" | "wide";

export type ScreenLayoutMode = "app" | "page";

export type DeviceChrome = "mobile" | "tablet" | "desktop" | "browser" | "none";

export interface ViewportSpec {
  id: ViewportId;
  label: string;
  shortLabel: string;
  width: number;
  height: number;
}

export const VIEWPORTS: Record<ViewportId, ViewportSpec> = {
  phone: {
    id: "phone",
    label: "手机",
    shortLabel: "390",
    width: 390,
    height: 844,
  },
  tablet: {
    id: "tablet",
    label: "平板",
    shortLabel: "768",
    width: 768,
    height: 1024,
  },
  laptop: {
    id: "laptop",
    label: "桌面",
    shortLabel: "1280",
    width: 1280,
    height: 800,
  },
  wide: {
    id: "wide",
    label: "宽屏",
    shortLabel: "1440",
    width: 1440,
    height: 900,
  },
};

export const VIEWPORT_ORDER: ViewportId[] = ["phone", "tablet", "laptop", "wide"];

export const DEFAULT_VIEWPORTS_BY_PLATFORM: Record<PlatformId, ViewportId[]> = {
  web: ["phone", "tablet", "laptop", "wide"],
  mobile: ["phone"],
  desktop: ["laptop"],
};

export function normalizeViewportId(raw?: string): ViewportId {
  if (raw === "phone" || raw === "mobile") return "phone";
  if (raw === "tablet") return "tablet";
  if (raw === "laptop" || raw === "desktop") return "laptop";
  if (raw === "wide") return "wide";
  return "laptop";
}

export function resolveDeviceChrome(
  platform: PlatformId,
  viewport: ViewportId,
  explicit?: DeviceChrome,
): DeviceChrome {
  if (explicit === "none") return "none";
  if (platform === "web") return "browser";
  if (platform === "desktop") return "desktop";
  return viewport === "tablet" ? "tablet" : "mobile";
}

export function normalizeScreenMeta(raw: RawFlowScreenMeta): FlowScreenMeta {
  const platform: PlatformId =
    raw.platform === "web" || raw.platform === "mobile" || raw.platform === "desktop"
      ? raw.platform
      : raw.deviceChrome === "mobile"
        ? "mobile"
        : raw.deviceChrome === "desktop"
          ? "desktop"
          : "web";

  const viewports: ViewportId[] =
    Array.isArray(raw.viewports) && raw.viewports.length > 0
      ? Array.from(new Set(raw.viewports.map((v) => normalizeViewportId(v))))
      : raw.breakpoint
        ? Array.from(
            new Set([
              ...DEFAULT_VIEWPORTS_BY_PLATFORM[platform],
              normalizeViewportId(raw.breakpoint),
            ]),
          )
        : [...DEFAULT_VIEWPORTS_BY_PLATFORM[platform]];

  const requestedDefault = raw.defaultViewport
    ? normalizeViewportId(raw.defaultViewport)
    : raw.breakpoint
      ? normalizeViewportId(raw.breakpoint)
      : viewports[viewports.length - 1];

  const defaultViewport = viewports.includes(requestedDefault) ? requestedDefault : viewports[0];

  const layout: ScreenLayoutMode =
    raw.layout === "app" || raw.layout === "page"
      ? raw.layout
      : platform === "web"
        ? "page"
        : "app";

  return {
    id: raw.id,
    title: raw.title,
    route: raw.route,
    description: raw.description,
    file: raw.file,
    platform,
    viewports,
    defaultViewport,
    layout,
    deviceChrome: raw.deviceChrome,
    shell: raw.shell === "raw" ? "raw" : "shared",
    x: typeof raw.x === "number" ? raw.x : 80,
    y: typeof raw.y === "number" ? raw.y : 0,
  };
}

export type ScreenShellMode = "shared" | "raw";

export interface RawFlowScreenMeta {
  id: string;
  title: string;
  route?: string;
  description?: string;
  file: string;
  platform?: PlatformId;
  viewports?: string[];
  defaultViewport?: string;
  breakpoint?: string;
  layout?: ScreenLayoutMode;
  deviceChrome?: DeviceChrome;
  shell?: ScreenShellMode;
  x?: number;
  y?: number;
}

export interface FlowScreenMeta {
  id: string;
  title: string;
  route?: string;
  description?: string;
  file: string;
  platform: PlatformId;
  viewports: ViewportId[];
  defaultViewport: ViewportId;
  layout: ScreenLayoutMode;
  deviceChrome?: DeviceChrome;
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
}

export interface EventHotspot {
  id: string;
  sliceId: string;
  targetNodeId: string;
  title: string;
  question: string;
  severity: "decision" | "risk" | "question";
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
  scale?: number;
  slices: EventSlice[];
  nodes: EventNode[];
  edges: EventEdge[];
  hotspots?: EventHotspot[];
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
  targetType: "dom" | "event_node" | "hotspot" | "design_system" | "screen";
  screenId?: string;
  flowId?: string;
  selector?: string;
  elementTag?: string;
  elementText?: string;
  anchorX?: number;
  anchorY?: number;
  eventNodeId?: string;
  hotspotId?: string;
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
  designSystemPosition?: { x: number; y: number };
  screens: FlowScreenMeta[];
}

export interface ValidationIssue {
  severity: "error" | "warning";
  file: string;
  message: string;
}

export interface FlowWorkspace {
  project: FlowProjectConfig;
  tokens: DesignTokens;
  screens: FlowScreen[];
  model: EventModel;
  comments: FlowComment[];
  glossary: GlossaryTerm[];
  issues?: ValidationIssue[];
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
