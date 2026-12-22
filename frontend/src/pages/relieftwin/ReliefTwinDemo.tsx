// TEMPORARY demo page for the ReliefTwin 15 s simulation clip. Route: /relieftwin  (?capture=1 for frame capture)
// Mirrors the platform's light theme (header, sidebar, StatCards, badges) and plays a deterministic simulated crisis.
import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  Activity, AlertTriangle, Bell, Bot, CheckCircle2, ClipboardList, Clock, CloudRain, Droplets, Gauge, LayoutDashboard, MapPin,
  Menu, Moon, Search, ShieldCheck, Sparkles, Sun, TrendingUp, Truck, Users, XCircle,
} from "lucide-react";
import { Badge, Card, CardTitle, Progress, StatCard } from "@/components/ui";
import { cn } from "@/lib/utils";
import {
  CAMPS, DETECT_TICK, DISRUPT_TICK, DISRUPTED_ROUTE, FCFS_PLAN, L_PER_PERSON_DAY, NODES, ROUTES, RT_PLAN, SURGE_TICK, TICKS,
  hoursToEmpty, needPerTick, nodeById, routeById, simulate, type Camp, type Route,
} from "./sim";

const DURATION = 15;
// time warp: slow down the moments that matter (surge + plan, disruption)
const KNOTS: [number, number][] = [[0.4, 0], [2.6, 14], [5.4, 22], [7.0, 38], [9.0, 44], [11.2, 72]];
const tickAt = (t: number) => {
  if (t <= KNOTS[0][0]) return 0;
  for (let i = 1; i < KNOTS.length; i++) {
    const [t0, k0] = KNOTS[i - 1], [t1, k1] = KNOTS[i];
    if (t <= t1) return k0 + ((t - t0) / (t1 - t0)) * (k1 - k0);
  }
  return TICKS;
};
const tOfTick = (k: number) => {
  for (let i = 1; i < KNOTS.length; i++) {
    const [t0, k0] = KNOTS[i - 1], [t1, k1] = KNOTS[i];
    if (k <= k1) return t0 + ((k - k0) / (k1 - k0)) * (t1 - t0);
  }
  return KNOTS[KNOTS.length - 1][0];
};
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const ease = (x: number) => { const v = clamp01(x); return v < 0.5 ? 4 * v * v * v : 1 - Math.pow(-2 * v + 2, 3) / 2; };
const fade = (t: number, a: number, b = Infinity, d = 0.4) => clamp01((t - a) / d) * (1 - clamp01((t - b) / d));
const fmt = (n: number) => Math.round(n).toLocaleString("en-US");
const fmtL = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(2)}M L` : `${Math.round(n / 1000)}k L`);

const COL = { green: "#16a34a", amber: "#f97316", red: "#dc2626", blue: "#2563eb", purple: "#9333ea", refugee: "#f59e0b" };
const hteColor = (h: number) => (h < 10 ? COL.red : h < 18 ? COL.amber : COL.green);
const hteTone = (h: number) => (h < 10 ? "red" : h < 18 ? "amber" : "green");

function routeGeom(r: Route) {
  const a = nodeById(r.from), b = nodeById(r.to);
  const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
  const cx = (a.x + b.x) / 2 + (-dy / len) * r.bend, cy = (a.y + b.y) / 2 + (dx / len) * r.bend;
  const at = (f: number) => ({ x: (1 - f) ** 2 * a.x + 2 * (1 - f) * f * cx + f * f * b.x, y: (1 - f) ** 2 * a.y + 2 * (1 - f) * f * cy + f * f * b.y });
  return { d: `M${a.x},${a.y} Q${cx},${cy} ${b.x},${b.y}`, at };
}
const GEOM = Object.fromEntries(ROUTES.map((r) => [r.id, routeGeom(r)]));

const NAV = [
  { key: "overview", label: "Overview", icon: LayoutDashboard },
  { key: "camps", label: "Camps & Stock", icon: Droplets },
  { key: "risk", label: "Need & Risk", icon: TrendingUp },
  { key: "supply", label: "Supply & Routes", icon: Truck },
  { key: "decisions", label: "Decision Center", icon: ClipboardList },
  { key: "arena", label: "Strategy Arena", icon: Gauge },
  { key: "copilot", label: "Copilot", icon: Bot },
  { key: "health", label: "System Health", icon: Activity },
  { key: "audit", label: "Audit", icon: ShieldCheck },
];
const PAGES: Record<string, [string, string]> = {
  overview: ["Operations Overview", "Live relief network · Cox's Bazar camps · all data is simulated"],
  risk: ["Need & Risk", "Forecast hours-to-empty for every camp"],
  decisions: ["Decision Center", "Optimiser plans, pre-flight checks and approvals"],
  supply: ["Supply & Routes", "Route status, disruptions and automatic reroutes"],
  arena: ["Strategy Arena", "Same crisis, same seed: first-come-first-served vs optimised plan"],
};

export default function ReliefTwinDemo() {
  const capture = typeof window !== "undefined" && new URLSearchParams(window.location.search).has("capture");
  const [t, setT] = useState(0);
  useEffect(() => {
    document.documentElement.classList.remove("dark");
    if (capture) { (window as unknown as { __setT: (v: number) => void }).__setT = (v) => setT(v); return; }
    let raf = 0; const t0 = performance.now();
    const loop = () => { setT(((performance.now() - t0) / 1000) % (DURATION + 1)); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [capture]);

  const rt = useMemo(() => simulate(RT_PLAN), []);
  const fcfs = useMemo(() => simulate(FCFS_PLAN), []);
  const tick = tickAt(t), ti = Math.floor(tick), frac = tick - ti;
  const f0 = rt.frames[ti], f1 = rt.frames[Math.min(TICKS, ti + 1)];
  const stockOf = (id: string) => f0.stock[id] + (f1.stock[id] - f0.stock[id]) * frac;
  const hte = (c: Camp) => hoursToEmpty(c, stockOf(c.id), tick);
  const surged = tick >= SURGE_TICK, disrupted = tick >= DISRUPT_TICK;
  const popNow = (c: Camp) => c.pop * (surged ? c.surge : 1);
  const pop = CAMPS.reduce((s, c) => s + popNow(c), 0);
  const newArrivals = CAMPS.reduce((s, c) => s + c.pop * (c.surge - 1), 0);
  const inTransit = rt.plan.filter((p) => tick >= p.depart && tick < p.depart + routeById(p.route).travel);
  const delivered = f0.delivered + (f1.delivered - f0.delivered) * frac;
  const nayapara = CAMPS[0], balukhali = CAMPS[2];

  const totalNeed = (c: Camp) => { let s = 0; for (let k = 1; k <= TICKS; k++) s += needPerTick(c, k); return s / L_PER_PERSON_DAY; };
  const worst = (run: typeof rt) => Math.min(...CAMPS.map((c) => 1 - run.frames[TICKS].unmetByCamp[c.id] / totalNeed(c)));
  const kpi = {
    fUnmet: fcfs.frames[TICKS].unmetPD, rUnmet: rt.frames[TICKS].unmetPD,
    fFail: fcfs.frames[TICKS].convoys.filter((c) => c.status === "FAILED").length, rFail: rt.frames[TICKS].convoys.filter((c) => c.status === "FAILED").length,
    fWorst: worst(fcfs), rWorst: worst(rt),
  };
  const detect = { nay: hoursToEmpty(nayapara, rt.frames[DETECT_TICK].stock.adre, DETECT_TICK), bal: hoursToEmpty(balukhali, rt.frames[DETECT_TICK].stock.metche, DETECT_TICK) };
  const surgeConvoys = rt.plan.filter((p) => p.tag === "surge");
  const surgeQty = surgeConvoys.reduce((s, p) => s + p.qty, 0);
  const rerouted = rt.plan.filter((p) => p.route === "r-adre-n" && p.depart <= tick).length;
  const safe = CAMPS.filter((c) => hte(c) >= 18).length;

  const tSurge = tOfTick(SURGE_TICK), tPlan = tOfTick(17), tApprove = tOfTick(19.5), tDis = tOfTick(DISRUPT_TICK);
  const P = { risk: tSurge, decisions: tPlan, supply: tDis, recovery: 9.2, arena: 11.2, end: 13.6 };
  const page = t < P.risk ? "overview" : t < P.decisions ? "risk" : t < P.supply ? "decisions" : t < P.recovery ? "supply" : t < P.arena ? "overview" : "arena";

  // ---- stat strips, one per phase, crossfading ----
  const strips: { a: number; b: number; cards: ReactNode[] }[] = [
    { a: -1, b: P.risk, cards: [
      <StatCard key="1" icon={<Users />} color="bg-blue-500" value={fmt(pop)} label="People in camps" sub="5 camps · Ukhia & Teknaf" />,
      <StatCard key="2" icon={<Droplets />} color="bg-teal-500" value={fmtL(delivered)} label="Water delivered" sub="since start of run" />,
      <StatCard key="3" icon={<Truck />} color="bg-purple-500" value={inTransit.length} label="Convoys en route" sub="routine schedule" />,
      <StatCard key="4" icon={<CheckCircle2 />} color="bg-green-500" value="100%" label="Need covered" sub="all camps within plan" progress={100} /> ] },
    { a: P.risk, b: P.decisions, cards: [
      <StatCard key="1" icon={<Users />} color="bg-orange-500" value={`+${fmt(newArrivals)}`} label="New arrivals" sub="crossed the Naf river" delta="surge" deltaGood={false} />,
      <StatCard key="2" icon={<Clock />} color="bg-red-500" value={`${hte(nayapara).toFixed(0)} h`} label="Nayapara water left" sub="at surged demand" />,
      <StatCard key="3" icon={<Clock />} color="bg-red-500" value={`${hte(balukhali).toFixed(0)} h`} label="Balukhali water left" sub="at surged demand" />,
      <StatCard key="4" icon={<AlertTriangle />} color="bg-rose-500" value="2" label="Critical alerts" sub="stockout forecast" /> ] },
    { a: P.decisions, b: P.supply, cards: [
      <StatCard key="1" icon={<ClipboardList />} color="bg-indigo-500" value="D-0417" label="Plan proposed" sub="MILP optimiser (CBC)" />,
      <StatCard key="2" icon={<Truck />} color="bg-orange-500" value={surgeConvoys.length} label="Surge convoys" sub={`${fmtL(surgeQty)} water`} />,
      <StatCard key="3" icon={<CheckCircle2 />} color="bg-green-500" value="4 / 4" label="Pre-flight checks" sub="capacity · stock · fleet · route" />,
      <StatCard key="4" icon={<ShieldCheck />} color={t >= tApprove ? "bg-green-500" : "bg-orange-500"} value={t >= tApprove ? "Approved" : "Staged"} label="Operator review" sub={t >= tApprove ? "dispatched to field" : "critical: human in the loop"} /> ] },
    { a: P.supply, b: P.recovery, cards: [
      <StatCard key="1" icon={<CloudRain />} color="bg-red-500" value="1" label="Route disrupted" sub="landslide · Teknaf road" delta="DISRUPTED" deltaGood={false} />,
      <StatCard key="2" icon={<Truck />} color="bg-purple-500" value={rerouted} label="Convoys rerouted" sub="via Ukhia corridor" />,
      <StatCard key="3" icon={<XCircle />} color="bg-green-500" value="0" label="Shipments lost" sub="no convoy sent on a closed road" />,
      <StatCard key="4" icon={<Droplets />} color="bg-teal-500" value={fmtL(delivered)} label="Water delivered" sub="since start of run" /> ] },
    { a: P.recovery, b: P.arena, cards: [
      <StatCard key="1" icon={<CheckCircle2 />} color="bg-green-500" value={`${safe} / 5`} label="Camps safe" sub="18 h+ of water on hand" progress={(safe / 5) * 100} />,
      <StatCard key="2" icon={<Users />} color="bg-blue-500" value={fmt(pop)} label="People supplied" sub="incl. new arrivals" />,
      <StatCard key="3" icon={<Droplets />} color="bg-teal-500" value={fmtL(delivered)} label="Water delivered" sub="since start of run" />,
      <StatCard key="4" icon={<XCircle />} color="bg-green-500" value={fmt(rt.frames[ti].unmetPD)} label="Unmet person-days" sub="nobody went without" /> ] },
    { a: P.arena, b: 99, cards: [
      <StatCard key="1" icon={<XCircle />} color="bg-red-500" value={fmt(kpi.fUnmet)} label="Unmet person-days · FCFS" sub="first-come-first-served" />,
      <StatCard key="2" icon={<CheckCircle2 />} color="bg-green-500" value={fmt(kpi.rUnmet)} label="Unmet person-days · Optimised" sub="same crisis, same seed" />,
      <StatCard key="3" icon={<Truck />} color="bg-orange-500" value={`${kpi.fFail} → ${kpi.rFail}`} label="Failed shipments" sub="FCFS → Optimised" />,
      <StatCard key="4" icon={<Users />} color="bg-blue-500" value={`${(kpi.fWorst * 100).toFixed(0)}% → ${(kpi.rWorst * 100).toFixed(0)}%`} label="Worst-off camp coverage" sub="FCFS → Optimised" /> ] },
  ];

  const feed = [
    { a: 0, tone: "green", icon: <CheckCircle2 className="size-4 text-green-600" />, title: "Routine schedule auto-approved", body: "All checks passed · 5 camps within plan" },
    { a: tOfTick(DETECT_TICK), tone: "red", icon: <AlertTriangle className="size-4 text-red-600" />, title: "Early warning · forecast",
      body: `Nayapara runs out of water in ${detect.nay.toFixed(0)} h · Balukhali in ${detect.bal.toFixed(0)} h` },
    { a: tPlan, tone: t >= tApprove ? "green" : "amber", icon: <ClipboardList className="size-4 text-indigo-600" />, title: `Plan D-0417 · ${t >= tApprove ? "approved by operator" : "staged for review"}`,
      body: `${surgeConvoys.length} surge convoys · ${fmtL(surgeQty)} · arrivals land before stock runs out` },
    { a: tPlan + 0.5, tone: "purple", icon: <Sparkles className="size-4 text-purple-600" />, title: "Gemini explanation",
      body: `"Nayapara covers ${detect.nay.toFixed(0)} h at surged demand; the first convoy lands in 9 h."` },
    { a: tDis + 0.2, tone: "purple", icon: <Truck className="size-4 text-purple-600" />, title: "Auto-replan · route failure", body: "Nayapara convoys moved to the Ukhia corridor · 0 lost" },
    { a: 9.4, tone: "green", icon: <CheckCircle2 className="size-4 text-green-600" />, title: "All camps recovering", body: "Stock rebuilding at Nayapara and Balukhali" },
  ].filter((f) => t >= f.a).reverse().slice(0, 3);

  const pipeline = Array.from({ length: 12 }, (_, i) => ({ route: i % 2 ? "r-entry" : "r-hubs", f: (t * 0.25 + i / 12) % 1 }));
  const refugees = Array.from({ length: 60 }, (_, i) => {
    const target = i % 3 === 0 ? balukhali : nayapara;
    const p = (t - tSurge - (i % 20) * 0.1) / 2.2;
    const sy = target.y + ((i * 37) % 140) - 70;
    return { p, x: 960 - (960 - target.x - 10) * ease(p), y: sy + (target.y - sy) * ease(p), alive: p > 0 && p < 1 };
  });

  const toasts = [
    { a: tSurge, b: tSurge + 2.6, col: COL.amber, title: "Need surge", body: `${fmt(newArrivals)} new arrivals cross the Naf river into Nayapara and Balukhali` },
    { a: tDis, b: tDis + 2.4, col: COL.red, title: "Route disrupted", body: "Monsoon landslide blocks the Cox's Bazar–Teknaf road · rerouting via Ukhia" },
  ];

  const simDate = new Date(Date.UTC(2026, 5, 12, ti));
  return (
    <div className="flat-ui h-screen flex flex-col bg-page overflow-hidden text-foreground">
      {/* flat enterprise styling: zero radius, no floating shadows (status dots stay round) */}
      <style>{`.flat-ui *:not(.keep-round){border-radius:0!important}.flat-ui *{box-shadow:none!important}`}</style>
      <header className="h-16 bg-card border-b flex items-center justify-between px-6 shrink-0 gap-4">
        <div className="h-8 px-2 flex items-center shrink-0"><Menu className="size-4" /></div>
        <div className="flex-1 max-w-xl mr-4 relative">
          <Search className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <div className="w-full pl-10 pr-4 h-10 rounded-md bg-muted/50 text-sm flex items-center text-muted-foreground">Search camps, hubs, routes, decisions...</div>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex flex-col items-end text-xs">
            <span className="font-medium tabular">Tick {ti} / {TICKS}</span>
            <span className="text-muted-foreground tabular">{simDate.toISOString().slice(0, 16).replace("T", " ")}</span>
          </div>
          <Badge tone="green">RUNNING</Badge>
          <Badge tone={disrupted && t < P.recovery ? "amber" : "green"}>{disrupted && t < P.recovery ? "REPLANNING" : "NORMAL"}</Badge>
          <Badge tone="purple">SIMULATED DATA</Badge>
          <div className="flex items-center gap-1 bg-muted/50 rounded-lg p-1">
            <div className="h-7 w-7 rounded-md flex items-center justify-center bg-background shadow-sm"><Sun className="size-4" /></div>
            <div className="h-7 w-7 rounded-md flex items-center justify-center"><Moon className="size-4" /></div>
          </div>
          <div className="h-8 w-8 rounded-md flex items-center justify-center relative">
            <Bell className="size-4" />
            {surged && t < P.recovery && <span className="keep-round absolute -top-1 -right-1 h-5 min-w-5 px-1 rounded-full bg-destructive text-white text-xs flex items-center justify-center">{disrupted ? 3 : 2}</span>}
          </div>
          <div className="flex items-center gap-2">
            <div className="keep-round h-8 w-8 rounded-full bg-muted flex items-center justify-center text-xs font-semibold">OP</div>
            <div><p className="text-sm font-medium">operator</p><p className="text-xs text-muted-foreground">Ukhia field office</p></div>
          </div>
        </div>
      </header>

      <div className="flex flex-1 min-h-0">
        <aside className="w-72 bg-sidebar border-r border-sidebar-border flex flex-col shrink-0">
          <div className="p-4 border-b border-sidebar-border"><h2 className="font-semibold">Navigation</h2><p className="text-xs text-sidebar-foreground/60">Monitor and act on the relief network</p></div>
          <nav className="flex-1 p-2 space-y-1">
            {NAV.map((n) => {
              const active = n.key === page;
              return (
                <div key={n.key} className={cn("flex items-center gap-2 h-11 px-3 rounded-md text-sm font-medium", active ? "bg-primary text-primary-foreground shadow-md" : "")}>
                  <n.icon className="size-4" /><span className="flex-1">{n.label}</span>
                  {n.key === "decisions" && t >= tPlan && t < tApprove && <span className="h-5 min-w-5 px-1 rounded-md bg-destructive text-white text-xs flex items-center justify-center">1</span>}
                  {n.key === "supply" && disrupted && t < P.recovery && <Badge tone="red">1 active</Badge>}
                </div>
              );
            })}
          </nav>
          <div className="p-4">
            <div className="rounded-lg bg-sidebar-accent p-3 text-xs">
              <div className="flex items-center gap-2 font-medium mb-1"><span className="keep-round h-2 w-2 rounded-full bg-green-500" />System Status</div>
              <p className="text-sidebar-foreground/70">Healthy · forecast, optimiser and AI online</p>
              <p className="text-sidebar-foreground/50 mt-1">SSE connected · decision cycle every tick</p>
            </div>
          </div>
        </aside>

        <main className="flex-1 p-6 flex flex-col gap-4 min-w-0">
          {/* page header, crossfading with the active page */}
          <div className="relative h-[60px] shrink-0">
            {Object.entries(PAGES).map(([k, [title, sub]]) => (
              <div key={k} className="absolute inset-0" style={{ opacity: k === page ? 1 : 0, transition: "none" }}>
                <h1 className="text-3xl font-bold">{title}</h1><p className="text-muted-foreground mt-1">{sub}</p>
              </div>
            ))}
          </div>

          {/* phase stats */}
          <div className="relative h-[112px] shrink-0">
            {strips.map((s, i) => {
              const o = fade(t, s.a, s.b, 0.35);
              if (o <= 0) return null;
              return <div key={i} className="absolute inset-0 grid grid-cols-4 gap-0 bg-card border divide-x" style={{ opacity: o, transform: `translateY(${(1 - o) * 10}px)` }}>{s.cards}</div>;
            })}
          </div>

          <div className="flex-1 min-h-0 grid grid-cols-[1fr_340px] gap-0 border bg-card">
            <Card className="min-h-0 p-4 gap-2 relative overflow-hidden border-r">
              <CardTitle icon={<MapPin className="text-blue-600" />} right={<span className="text-xs text-muted-foreground">Cox's Bazar district · positions approximate · simulated</span>}>Relief Network Map</CardTitle>
              <MapSvg t={t} tick={tick} inTransit={inTransit} hte={hte} popNow={popNow} disrupted={disrupted} pipeline={pipeline} refugees={refugees} tDis={tDis} toasts={toasts} plan={rt.plan} />
              {/* arena comparison overlay */}
              {t > P.arena && (
                <div className="absolute inset-0 flex items-center justify-center bg-white/55" style={{ opacity: fade(t, P.arena, 99, 0.5) }}>
                  <div className="bg-card rounded-xl shadow-lg border p-5 w-[520px] space-y-4" style={{ transform: `translateY(${(1 - ease((t - P.arena) / 0.6)) * 16}px)` }}>
                    <div><h3 className="font-semibold">Same crisis · 72 hours · two strategies</h3><p className="text-xs text-muted-foreground">Simulated replay with identical events and seed</p></div>
                    {[
                      { label: "Unmet person-days of water", f: kpi.fUnmet, r: kpi.rUnmet, max: kpi.fUnmet, show: (v: number) => fmt(v) },
                      { label: "Failed shipments", f: kpi.fFail, r: kpi.rFail, max: Math.max(1, kpi.fFail), show: (v: number) => fmt(v) },
                      { label: "Worst-off camp coverage", f: kpi.fWorst, r: kpi.rWorst, max: 1, show: (v: number) => `${(v * 100).toFixed(0)}%` },
                    ].map((m, i) => {
                      const g = ease((t - P.arena - 0.3 - i * 0.25) / 0.8);
                      return (
                        <div key={m.label} className="space-y-1.5">
                          <p className="text-sm font-medium">{m.label}</p>
                          {([["First-come-first-served", m.f, "bg-red-500", "text-red-600"], ["Optimised plan", m.r, "bg-green-500", "text-green-600"]] as const).map(([n, v, bar, txt]) => (
                            <div key={n} className="flex items-center gap-3 text-xs">
                              <span className="w-40 text-muted-foreground">{n}</span>
                              <div className="flex-1 h-2 rounded-full bg-muted overflow-hidden"><div className={cn("h-full rounded-full", bar)} style={{ width: `${Math.max(2, 100 * clamp01(v / m.max) * g)}%` }} /></div>
                              <span className={cn("w-16 text-right font-semibold tabular", txt)}>{m.show(i === 2 ? v : v * g)}</span>
                            </div>
                          ))}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </Card>

            <div className="flex flex-col gap-0 min-h-0 divide-y">
              <Card className="p-4 gap-2">
                <CardTitle icon={<Droplets className="text-blue-600" />} right={<span className="text-xs text-muted-foreground">hours of water</span>}>Camps (5)</CardTitle>
                {CAMPS.map((c) => {
                  const h = hte(c);
                  return (
                    <div key={c.id} className="border-t px-1 py-2 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-sm flex items-center gap-1"><MapPin className="size-3.5" />{c.name}</span>
                        <Badge tone={hteTone(h)}>{h.toFixed(0)} h</Badge>
                      </div>
                      <div className="flex items-center gap-2 text-xs">
                        <span className="w-24 text-muted-foreground tabular">{fmt(popNow(c))} ppl</span>
                        <Progress value={(h / 36) * 100} className="h-1.5" bar={h < 10 ? "bg-red-500" : h < 18 ? "bg-orange-500" : "bg-green-500"} />
                      </div>
                    </div>
                  );
                })}
              </Card>
              <Card className="p-4 gap-2 flex-1 min-h-0 overflow-hidden" style={{ borderTop: "1px solid var(--border)" }}>
                <CardTitle icon={<Activity className="text-blue-600" />}>Decision feed</CardTitle>
                {feed.map((f) => (
                  <div key={f.title.slice(0, 12)} className="border-t px-1 py-2" style={{ opacity: fade(t, f.a, Infinity, 0.35) }}>
                    <div className="flex items-center gap-2 text-sm font-medium">{f.icon}<span className="flex-1 truncate">{f.title}</span></div>
                    <p className="text-xs text-muted-foreground mt-0.5">{f.body}</p>
                  </div>
                ))}
              </Card>
            </div>
          </div>
        </main>
      </div>

      {/* intro */}
      {t < 1.6 && (
        <div className="fixed inset-0 flex items-center justify-center pointer-events-none" style={{ opacity: 1 - fade(t, 1.1, Infinity, 0.5) }}>
          <div className="bg-card/95 rounded-xl shadow-lg border px-10 py-6 text-center">
            <h2 className="text-3xl font-bold">Cox's Bazar, Bangladesh · {fmt(CAMPS.reduce((s, c) => s + c.pop, 0))} people in 5 camps</h2>
            <p className="text-muted-foreground mt-2">72 simulated hours of water logistics, played forward in 15 seconds</p>
          </div>
        </div>
      )}
      {/* end card */}
      {t > P.end && (
        <div className="fixed inset-0 flex items-end justify-center pb-16 pointer-events-none" style={{ opacity: fade(t, P.end, Infinity, 0.5) }}>
          <div className="bg-card rounded-xl shadow-lg border px-10 py-6 text-center">
            <h2 className="text-3xl font-bold">Simulate the crisis. <span className="text-blue-600">Test the plan.</span> Then send the trucks.</h2>
            <p className="text-muted-foreground mt-2">Digital twin + decision engine for relief logistics · all data simulated</p>
          </div>
        </div>
      )}
    </div>
  );
}

interface MapProps {
  t: number; tick: number; inTransit: typeof RT_PLAN; hte: (c: Camp) => number; popNow: (c: Camp) => number; disrupted: boolean;
  pipeline: { route: string; f: number }[]; refugees: { p: number; x: number; y: number; alive: boolean }[]; tDis: number;
  toasts: { a: number; b: number; col: string; title: string; body: string }[]; plan: typeof RT_PLAN;
}

function MapSvg({ t, tick, inTransit, hte, popNow, disrupted, pipeline, refugees, tDis, toasts, plan }: MapProps) {
  return (
    <svg viewBox="0 0 1000 620" className="w-full flex-1 min-h-0" preserveAspectRatio="xMidYMid meet" style={{ fontFamily: "inherit" }}>
      <defs>
        <pattern id="mm" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="12" stroke="#e2e8f0" strokeWidth="4" /></pattern>
        <pattern id="grid" width="50" height="50" patternUnits="userSpaceOnUse"><path d="M50 0H0V50" fill="none" stroke="#eef1f5" strokeWidth="1" /></pattern>
        <filter id="soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
      </defs>
      <rect width="1000" height="620" fill="#f8fafc" />
      <rect width="1000" height="620" fill="url(#grid)" />
      {/* Bay of Bengal */}
      <path d="M0,0 L270,0 C300,120 320,240 380,360 C430,460 500,540 560,620 L0,620 Z" fill="#dbeafe" />
      <text x="120" y="400" fill="#93b4e6" fontSize="22" fontWeight="700" letterSpacing="4">BAY OF BENGAL</text>
      {/* Myanmar */}
      <path d="M840,0 C820,150 800,300 760,420 C730,500 700,560 680,620 L1000,620 L1000,0 Z" fill="#f1f5f9" />
      <path d="M840,0 C820,150 800,300 760,420 C730,500 700,560 680,620 L1000,620 L1000,0 Z" fill="url(#mm)" />
      <path d="M840,0 C820,150 800,300 760,420 C730,500 700,560 680,620" fill="none" stroke="#94a3b8" strokeWidth="1.5" strokeDasharray="8 6" />
      <path d="M800,300 C780,380 760,430 735,480 C712,530 698,575 685,620" fill="none" stroke="#93c5fd" strokeWidth="9" strokeLinecap="round" />
      <text x="770" y="560" fill="#60a5fa" fontSize="13" fontWeight="600" transform="rotate(-62 770 560)">Naf river</text>
      <text x="900" y="300" fill="#94a3b8" fontSize="20" fontWeight="700" letterSpacing="4" textAnchor="middle" transform="rotate(90 900 300)">MYANMAR</text>
      <text x="560" y="110" fill="#cbd5e1" fontSize="34" fontWeight="800" letterSpacing="8">BANGLADESH</text>

      {/* routes */}
      {ROUTES.map((r) => {
        const g = GEOM[r.id];
        const isDis = r.id === DISRUPTED_ROUTE && disrupted;
        const active = inTransit.some((p) => p.route === r.id) || r.id === "r-entry" || r.id === "r-hubs";
        const reroute = r.id === "r-adre-n" && disrupted;
        return (
          <g key={r.id}>
            <path d={g.d} fill="none" stroke="#e2e8f0" strokeWidth="9" strokeLinecap="round" />
            {isDis
              ? <path d={g.d} fill="none" stroke={COL.red} strokeWidth="3.5" strokeDasharray="9 8" opacity={0.65 + 0.35 * Math.sin(t * 7)} />
              : <path d={g.d} fill="none" stroke={reroute ? COL.purple : COL.blue} strokeWidth={active ? 3 : 1.8} strokeOpacity={active ? 0.85 : 0.3}
                  strokeDasharray="12 10" strokeDashoffset={-t * 60} strokeLinecap="round" />}
          </g>
        );
      })}
      {disrupted && (() => {
        const p = GEOM[DISRUPTED_ROUTE].at(0.55); const o = clamp01((t - tDis) / 0.3);
        return (
          <g opacity={o} transform={`translate(${p.x},${p.y})`}>
            <circle r={24 + 5 * Math.sin(t * 6)} fill={COL.red} opacity="0.12" />
            <circle r="14" fill="#fff" stroke={COL.red} strokeWidth="2.5" />
            <path d="M-6,-6 L6,6 M6,-6 L-6,6" stroke={COL.red} strokeWidth="3" strokeLinecap="round" />
            <text x="-22" y="4" textAnchor="end" fill={COL.red} fontSize="12" fontWeight="700">LANDSLIDE</text>
          </g>
        );
      })()}

      {pipeline.map((p, i) => { const q = GEOM[p.route].at(p.f); return <circle key={i} cx={q.x} cy={q.y} r="2.5" fill={COL.blue} opacity="0.6" />; })}
      {refugees.filter((r) => r.alive).map((r, i) => <circle key={i} cx={r.x} cy={r.y} r="3" fill={COL.refugee} opacity={0.9 - r.p * 0.5} />)}

      {NODES.map((n) => (
        <g key={n.id} transform={`translate(${n.x},${n.y})`}>
          <rect x="-13" y="-13" width="26" height="26" rx="6" fill="#fff" stroke={COL.blue} strokeWidth="2" transform="rotate(45)" />
          <text y="4" textAnchor="middle" fill={COL.blue} fontSize="10" fontWeight="800">{n.kind === "entry" ? "IN" : "W"}</text>
          <text x="-24" y="4" textAnchor="end" fill="#334155" fontSize="13" fontWeight="600">{n.name}</text>
        </g>
      ))}

      {CAMPS.map((c) => {
        const h = hte(c); const col = hteColor(h);
        const r = 12 + Math.sqrt(popNow(c)) / 20;
        const circ = 2 * Math.PI * (r + 6);
        const ages = plan.filter((p) => routeById(p.route).to === c.id).map((p) => tick - (p.depart + routeById(p.route).travel)).filter((x) => x >= 0 && x < 2);
        const age = ages.length ? Math.min(...ages) : -1;
        return (
          <g key={c.id} transform={`translate(${c.x},${c.y})`}>
            {h < 10 && <circle r={r + 16 + 4 * Math.sin(t * 8)} fill={col} opacity="0.12" />}
            {age >= 0 && <circle r={r + 6 + age * 20} fill="none" stroke={COL.blue} strokeWidth="2.5" opacity={1 - age / 2} />}
            <circle r={r + 6} fill="none" stroke="#e2e8f0" strokeWidth="4" />
            <circle r={r + 6} fill="none" stroke={col} strokeWidth="4" strokeDasharray={`${circ * clamp01(h / 36)} ${circ}`} transform="rotate(-90)" strokeLinecap="round" />
            <circle r={r} fill="#fff" stroke={col} strokeWidth="1.5" />
            <circle r={r} fill={col} opacity="0.1" />
            <text y="5" textAnchor="middle" fill="#0f172a" fontSize="14" fontWeight="700" className="tabular">{Math.round(h)}h</text>
            <text x={r + 14} y="-2" fill="#0f172a" fontSize="14" fontWeight="700">{c.name}</text>
            <text x={r + 14} y="14" fill="#64748b" fontSize="11">{fmt(popNow(c))} people</text>
          </g>
        );
      })}

      {inTransit.map((p) => {
        const r = routeById(p.route); const f = (tick - p.depart) / r.travel; const pt = GEOM[p.route].at(f); const nx = GEOM[p.route].at(Math.min(1, f + 0.02));
        const ang = (Math.atan2(nx.y - pt.y, nx.x - pt.x) * 180) / Math.PI;
        const col = p.tag === "surge" ? COL.amber : p.route === "r-adre-n" ? COL.purple : COL.blue;
        return (
          <g key={p.id}>
            {[0.05, 0.1].map((d, i) => { const q = GEOM[p.route].at(Math.max(0, f - d)); return <circle key={i} cx={q.x} cy={q.y} r={4 - i * 1.3} fill={col} opacity={0.35 - i * 0.12} />; })}
            <g transform={`translate(${pt.x},${pt.y}) rotate(${ang})`} filter="url(#soft)">
              <rect x="-11" y="-6" width="16" height="12" rx="2.5" fill={col} />
              <rect x="6" y="-5" width="6" height="10" rx="1.5" fill={col} opacity="0.75" />
            </g>
            {(p.tag || p.qty >= 400000) && <text x={pt.x} y={pt.y - 13} textAnchor="middle" fill={col} fontSize="11" fontWeight="700">{fmtL(p.qty)}</text>}
          </g>
        );
      })}

      {toasts.map((e) => {
        const o = fade(t, e.a, e.b, 0.35); if (o <= 0) return null;
        return (
          <g key={e.title} opacity={o} transform={`translate(450,${58 - (1 - o) * 10})`}>
            <rect width="535" height="52" fill="#fff" stroke="#e2e8f0" />
            <rect width="5" height="52" fill={e.col} />
            <text x="20" y="21" fill={e.col} fontSize="12" fontWeight="800" letterSpacing="1.5">{e.title.toUpperCase()}</text>
            <text x="20" y="40" fill="#0f172a" fontSize="13">{e.body}</text>
          </g>
        );
      })}

      <g transform="translate(16,535)">
        {[[COL.blue, "Routine convoy"], [COL.amber, "Surge convoy"], [COL.purple, "Rerouted convoy"], [COL.refugee, "New arrivals"]].map(([c, l], i) => (
          <g key={l} transform={`translate(0,${i * 20})`}>
            <rect width="14" height="10" rx="2" y="-8" fill={c} /><text x="22" y="1" fill="#475569" fontSize="12">{l}</text>
          </g>
        ))}
      </g>
    </svg>
  );
}
