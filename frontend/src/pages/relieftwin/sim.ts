// ReliefTwin demo world (SIMULATED DATA). Deterministic tick model: 1 tick = 1 simulated hour.
// Camps consume water (Sphere: 15 L/person/day); convoys depart if their route is open and land after travel ticks.

export const TICKS = 72;
export const SURGE_TICK = 14;
export const DETECT_TICK = 16;
export const DISRUPT_TICK = 38;
export const L_PER_PERSON_DAY = 15;

export interface Node { id: string; name: string; x: number; y: number; kind: "entry" | "hub" | "camp" }
export interface Camp extends Node { pop: number; stock0: number; cap: number; surge: number }
export interface Route { id: string; from: string; to: string; travel: number; bend: number }
export interface Convoy { id: string; route: string; depart: number; qty: number; tag?: "surge" | "reroute" }

export const NODES: Node[] = [
  { id: "entry", name: "Chattogram port", x: 360, y: 45, kind: "entry" },
  { id: "abeche", name: "Cox's Bazar warehouse", x: 385, y: 225, kind: "hub" },
  { id: "farhub", name: "Ukhia hub", x: 560, y: 255, kind: "hub" },
];

export const CAMPS: Camp[] = [
  { id: "adre", name: "Nayapara", x: 650, y: 540, kind: "camp", pop: 62000, stock0: 820000, cap: 1800000, surge: 1.7 },
  { id: "farchana", name: "Kutupalong", x: 690, y: 190, kind: "camp", pop: 38000, stock0: 700000, cap: 1200000, surge: 1 },
  { id: "metche", name: "Balukhali", x: 695, y: 345, kind: "camp", pop: 41000, stock0: 560000, cap: 1200000, surge: 1.5 },
  { id: "ourang", name: "Jamtoli", x: 585, y: 420, kind: "camp", pop: 35000, stock0: 600000, cap: 1000000, surge: 1 },
  { id: "abou", name: "Shamlapur", x: 505, y: 485, kind: "camp", pop: 22000, stock0: 450000, cap: 800000, surge: 1 },
];

export const ROUTES: Route[] = [
  { id: "r-entry", from: "entry", to: "abeche", travel: 6, bend: 25 },
  { id: "r-hubs", from: "abeche", to: "farhub", travel: 5, bend: -15 },
  { id: "r-adre", from: "abeche", to: "adre", travel: 9, bend: 70 },
  { id: "r-adre-n", from: "farhub", to: "adre", travel: 8, bend: -35 },
  { id: "r-farchana", from: "farhub", to: "farchana", travel: 4, bend: -20 },
  { id: "r-abou", from: "abeche", to: "abou", travel: 6, bend: 25 },
  { id: "r-metche", from: "farhub", to: "metche", travel: 9, bend: 20 },
  { id: "r-ourang", from: "farhub", to: "ourang", travel: 7, bend: 15 },
];
export const DISRUPTED_ROUTE = "r-adre";

export const nodeById = (id: string): Node => [...NODES, ...CAMPS].find((n) => n.id === id)!;
export const routeById = (id: string) => ROUTES.find((r) => r.id === id)!;
export const campRoute: Record<string, string> = {
  adre: "r-adre", farchana: "r-farchana", metche: "r-metche", ourang: "r-ourang", abou: "r-abou",
};

export const needPerTick = (c: Camp, tick: number) =>
  (c.pop * (tick >= SURGE_TICK ? c.surge : 1) * L_PER_PERSON_DAY) / 24;

const routeOpen = (route: string, tick: number) => !(route === DISRUPTED_ROUTE && tick >= DISRUPT_TICK);

// Routine schedule: every 12 ticks per camp, sized to the pre-crisis need. Same for both policies.
function routine(scale: (camp: Camp, depart: number) => number, routeFor: (camp: Camp, depart: number) => string): Convoy[] {
  const out: Convoy[] = [];
  CAMPS.forEach((c, i) => {
    for (let d = i * 2; d < TICKS; d += 12) {
      out.push({ id: `${c.id}-${d}`, route: routeFor(c, d), depart: d, qty: Math.round((needPerTick(c, 0) * 12 * scale(c, d)) / 20000) * 20000 });
    }
  });
  return out;
}

// FCFS / static plan: keeps the pre-crisis schedule and keeps using the main Adré road.
export const FCFS_PLAN: Convoy[] = routine(() => 1, (c) => campRoute[c.id]);

// ReliefTwin: detects the surge, forecasts time-to-empty, sends surge convoys, scales the schedule
// to forecast need, and reroutes Adré via the northern corridor once the wadi floods the main road.
export const RT_PLAN: Convoy[] = [
  ...routine(
    (c, d) => (d >= DETECT_TICK ? c.surge * 1.05 : 1),
    (c, d) => (c.id === "adre" && d >= DISRUPT_TICK ? "r-adre-n" : campRoute[c.id]),
  ),
  { id: "surge-adre-1", route: "r-adre", depart: 17, qty: 520000, tag: "surge" },
  { id: "surge-metche-1", route: "r-metche", depart: 18, qty: 300000, tag: "surge" },
  { id: "surge-adre-2", route: "r-adre", depart: 27, qty: 300000, tag: "surge" },
  { id: "reroute-adre", route: "r-adre-n", depart: 39, qty: 360000, tag: "reroute" },
];

export interface ConvoyState extends Convoy { status: "SCHEDULED" | "IN_TRANSIT" | "DELIVERED" | "FAILED"; arrive: number }

export interface WorldAt {
  stock: Record<string, number>;
  unmetPD: number; // cumulative unmet person-days
  unmetByCamp: Record<string, number>;
  delivered: number;
  convoys: ConvoyState[];
}

export interface Run { frames: WorldAt[]; plan: Convoy[] }

export function simulate(plan: Convoy[]): Run {
  const stock: Record<string, number> = Object.fromEntries(CAMPS.map((c) => [c.id, c.stock0]));
  const unmetByCamp: Record<string, number> = Object.fromEntries(CAMPS.map((c) => [c.id, 0]));
  let unmet = 0;
  let delivered = 0;
  const conv: ConvoyState[] = plan.map((p) => ({ ...p, status: "SCHEDULED", arrive: p.depart + routeById(p.route).travel }));
  const frames: WorldAt[] = [];
  const snap = () => frames.push({ stock: { ...stock }, unmetPD: unmet, unmetByCamp: { ...unmetByCamp }, delivered, convoys: conv.map((c) => ({ ...c })) });
  snap();
  for (let t = 1; t <= TICKS; t++) {
    for (const c of conv) {
      if (c.status === "SCHEDULED" && c.depart <= t) c.status = routeOpen(c.route, t) ? "IN_TRANSIT" : "FAILED";
      if (c.status === "IN_TRANSIT" && c.arrive <= t) {
        const camp = routeById(c.route).to;
        const room = CAMPS.find((x) => x.id === camp)!.cap - stock[camp];
        const q = Math.min(c.qty, Math.max(0, room));
        stock[camp] += q;
        delivered += q;
        c.status = "DELIVERED";
      }
    }
    for (const camp of CAMPS) {
      const need = needPerTick(camp, t);
      const served = Math.min(need, stock[camp.id]);
      stock[camp.id] -= served;
      const pd = (need - served) / L_PER_PERSON_DAY;
      unmet += pd;
      unmetByCamp[camp.id] += pd;
    }
    snap();
  }
  return { frames, plan };
}

export const hoursToEmpty = (camp: Camp, stock: number, tick: number) => stock / needPerTick(camp, tick);
