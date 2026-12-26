import { AvoidLib, type Avoid, type ShapeRef } from "libavoid-js";
import { computeEventBoardLayout, filterModelForPlatform } from "./eventLayout.js";
import type { EventModel, FlowScreen, PlatformId, RoutePoint } from "./types.js";

const PIN_TOP = 1;
const PIN_BOTTOM = 2;
const PIN_LEFT = 3;
const PIN_RIGHT = 4;

const HORIZONTAL_PIN_RATIOS = [0.5, 0.35, 0.65, 0.2, 0.8] as const;
const VERTICAL_PIN_RATIOS = [0.5, 0.3, 0.7] as const;

let avoidReady: Promise<Avoid> | null = null;

function getAvoid(): Promise<Avoid> {
  if (AvoidLib.avoidLib) return Promise.resolve(AvoidLib.avoidLib);
  if (!avoidReady) {
    avoidReady = AvoidLib.load().then(() => AvoidLib.getInstance());
  }
  return avoidReady;
}

function roundCoord(value: number): number {
  return Math.round(value * 10) / 10;
}

function simplifyOrthogonalRoute(raw: readonly { x: number; y: number }[]): RoutePoint[] {
  const deduped: RoutePoint[] = [];
  for (const pt of raw) {
    const p: RoutePoint = { x: roundCoord(pt.x), y: roundCoord(pt.y) };
    const prev = deduped[deduped.length - 1];
    if (!prev || Math.hypot(p.x - prev.x, p.y - prev.y) > 0.2) {
      deduped.push(p);
    }
  }
  if (deduped.length <= 2) return deduped;

  const cleaned: RoutePoint[] = [deduped[0]];
  for (let i = 1; i < deduped.length - 1; i++) {
    const a = cleaned[cleaned.length - 1];
    const b = deduped[i];
    const c = deduped[i + 1];
    const sameX = Math.abs(a.x - b.x) < 0.2 && Math.abs(b.x - c.x) < 0.2;
    const sameY = Math.abs(a.y - b.y) < 0.2 && Math.abs(b.y - c.y) < 0.2;
    if (!sameX && !sameY) {
      cleaned.push(b);
    }
  }
  cleaned.push(deduped[deduped.length - 1]);
  return cleaned;
}

function attachShapePins(Avoid: Avoid, shape: ShapeRef): void {
  HORIZONTAL_PIN_RATIOS.forEach((fx, idx) => {
    const cost = idx === 0 ? 0 : idx <= 2 ? 4 : 8;
    shape
      .addPin({
        classId: PIN_TOP,
        x: fx,
        y: 0,
        directions: Avoid.ConnDirFlag.ConnDirUp,
      })
      .setConnectionCost(cost);
    shape
      .addPin({
        classId: PIN_BOTTOM,
        x: fx,
        y: 1,
        directions: Avoid.ConnDirFlag.ConnDirDown,
      })
      .setConnectionCost(cost);
  });

  VERTICAL_PIN_RATIOS.forEach((fy, idx) => {
    const cost = idx === 0 ? 6 : 12;
    shape
      .addPin({
        classId: PIN_LEFT,
        x: 0,
        y: fy,
        directions: Avoid.ConnDirFlag.ConnDirLeft,
      })
      .setConnectionCost(cost);
    shape
      .addPin({
        classId: PIN_RIGHT,
        x: 1,
        y: fy,
        directions: Avoid.ConnDirFlag.ConnDirRight,
      })
      .setConnectionCost(cost);
  });

  const fallbacks: readonly [number, number, number, number][] = [
    [PIN_TOP, 0.5, 0, Avoid.ConnDirFlag.ConnDirUp],
    [PIN_BOTTOM, 0.5, 1, Avoid.ConnDirFlag.ConnDirDown],
    [PIN_LEFT, 0, 0.5, Avoid.ConnDirFlag.ConnDirLeft],
    [PIN_RIGHT, 1, 0.5, Avoid.ConnDirFlag.ConnDirRight],
  ];

  for (const [classId, x, y, directions] of fallbacks) {
    const pin = shape.addPin({ classId, x, y, directions });
    pin.setExclusive(false);
    pin.setConnectionCost(100);
  }
}

export async function routeEventModel(model: EventModel): Promise<Record<string, RoutePoint[]>> {
  const baseModel: EventModel = {
    ...model,
    x: 0,
    y: 0,
    scale: 1,
  };
  const layout = computeEventBoardLayout(baseModel);
  const validEdges = baseModel.edges.filter((e) => layout.nodes[e.from] && layout.nodes[e.to]);
  if (validEdges.length === 0) return {};

  const Avoid = await getAvoid();
  const router = new Avoid.Router(Avoid.RouterFlag.OrthogonalRouting);

  try {
    router.setRoutingParameter(Avoid.RoutingParameter.shapeBufferDistance, 6);
    router.setRoutingParameter(Avoid.RoutingParameter.idealNudgingDistance, 7);
    router.setRoutingParameter(Avoid.RoutingParameter.segmentPenalty, 50);
    router.setRoutingParameter(Avoid.RoutingParameter.crossingPenalty, 200);
    router.setRoutingParameter(Avoid.RoutingParameter.fixedSharedPathPenalty, 150);

    router.setRoutingOption(Avoid.RoutingOption.nudgeOrthogonalSegmentsConnectedToShapes, true);
    router.setRoutingOption(Avoid.RoutingOption.nudgeSharedPathsWithCommonEndPoint, true);
    router.setRoutingOption(Avoid.RoutingOption.nudgeOrthogonalTouchingColinearSegments, true);
    router.setRoutingOption(Avoid.RoutingOption.performUnifyingNudgingPreprocessingStep, true);
    router.setRoutingOption(Avoid.RoutingOption.penaliseOrthogonalSharedPathsAtConnEnds, true);

    const shapes = new Map<string, ShapeRef>();
    for (const [nodeId, box] of Object.entries(layout.nodes)) {
      const shape = router.addShape({
        x: box.x,
        y: box.y,
        width: box.width,
        height: box.height,
      });
      attachShapePins(Avoid, shape);
      shapes.set(nodeId, shape);
    }

    const connectors: { edgeId: string; conn: ReturnType<typeof router.addConnector> }[] = [];
    for (const edge of validEdges) {
      const from = layout.nodes[edge.from];
      const to = layout.nodes[edge.to];
      const fromShape = shapes.get(edge.from);
      const toShape = shapes.get(edge.to);
      if (!from || !to || !fromShape || !toShape) continue;

      const goingDown = to.y > from.y + 8;
      const goingUp = to.y < from.y - 8;
      const sameRow = !goingDown && !goingUp;
      const goingRight = to.x > from.x + 8;

      const srcPin = sameRow
        ? goingRight
          ? PIN_RIGHT
          : PIN_LEFT
        : goingDown
          ? PIN_BOTTOM
          : PIN_TOP;
      const dstPin = sameRow
        ? goingRight
          ? PIN_LEFT
          : PIN_RIGHT
        : goingDown
          ? PIN_TOP
          : PIN_BOTTOM;

      const conn = router.addConnector(
        { shape: fromShape, pin: srcPin },
        { shape: toShape, pin: dstPin },
      );
      connectors.push({ edgeId: edge.id, conn });
    }

    router.processTransaction();

    const routes: Record<string, RoutePoint[]> = {};
    for (const { edgeId, conn } of connectors) {
      const pts = simplifyOrthogonalRoute(conn.displayRoute());
      if (pts.length >= 2) {
        routes[edgeId] = pts;
      }
    }
    return routes;
  } finally {
    router.delete();
  }
}

export async function routeWorkspaceEdges(
  screens: Pick<FlowScreen, "id" | "platform">[],
  model: EventModel,
): Promise<Record<string, Record<string, RoutePoint[]>>> {
  const platforms: PlatformId[] = [];
  for (const s of screens) {
    if (!platforms.includes(s.platform)) platforms.push(s.platform);
  }

  if (platforms.length === 0) {
    return {
      web: await routeEventModel(model),
    };
  }

  const entries = await Promise.all(
    platforms.map(async (platform) => {
      const screenIds = new Set(screens.filter((s) => s.platform === platform).map((s) => s.id));
      const filtered = filterModelForPlatform(model, screenIds);
      const routes = await routeEventModel(filtered);
      return [platform, routes] as const;
    }),
  );

  return Object.fromEntries(entries);
}
