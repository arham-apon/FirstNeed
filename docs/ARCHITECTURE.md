# How the Fuel Supply Operations Platform works

_All data is simulated (BUP CSE FEST 2026 hackathon simulator). Nothing here touches real fuel infrastructure._

## 1. The big picture

The hackathon gives us a **simulator**: a small virtual fuel network (2 depots, 4 stations, 6 routes, 3 fuels).
It only *executes* what it is told. It produces demand, consumes fuel, moves shipments and applies crises.
It never decides anything.

Our platform is the **brain** around it. It runs a closed loop:

```
Observe → Detect → Predict → Decide → Simulate → Act → Monitor → Recover
```

- **Observe:** read the world over REST and SSE.
- **Detect:** raise alerts for low stock, disrupted routes, spikes and delays.
- **Predict:** forecast demand and the stockout risk per station and fuel.
- **Decide:** an optimiser plans shipments, an AI triages them, and a policy approves or stages them.
- **Simulate:** a what-if engine shows each plan's impact before anything is sent.
- **Act:** `POST /v1/allocations`, the only thing we ever write to the simulator.
- **Monitor / Recover:** dashboards, alerts, circuit breakers, fallbacks.

## 2. Architecture

```
                         ┌──────────────────────────────────┐
                         │  simulator-api  :8000 (given)    │
                         │  REST /v1/*   SSE /v1/stream     │
                         │  admin /admin/* (tests/demo)     │
                         └──────▲──────────────┬────────────┘
             POST /v1/allocations│              │ GET + SSE
             (+ cancel)          │              ▼
┌────────────────────────────────┴──┐   ┌──────────────────────┐
│ decision-svc :8103                │   │ ingestion-svc :8101  │
│  MILP planner (PuLP/CBC)          │   │  SSE reader + REST   │
│  (s,S) heuristic fallback         │   │  sync -> Postgres    │
│  pre-flight validator             │   │  publishes events    │
│  Jev triage  (TypeSafe, System 1) │   └──────┬───────────────┘
│  gating policy + executor/outbox  │          │ writes
│  cancel doomed, what-if           │          ▼
└───┬──────────────▲────────────────┘   ┌──────────────┐   ┌────────────┐
    │ HTTP         │ HTTP               │ PostgreSQL 16│   │ Redis      │
    ▼              │                    │ (all state)  │   │ (event bus)│
┌───────────────┐ ┌┴──────────────────┐ └──────▲───────┘   └────▲───────┘
│ forecast-svc  │ │ cognitive-svc     │        │ read            │ pub/sub
│ :8102         │ │ :8104             │        │                 │
│ scikit-learn  │ │ Gemini via        │ ┌──────┴─────────────────┴──┐
│ Ridge models  │ │ LangChain         │ │ gateway-svc :8080 (BFF)   │
│ risk, T_empty │ │ (System 2)        │ │ REST + WebSocket for UI   │
└───────────────┘ └───────────────────┘ └──────────────┬────────────┘
                                                       ▼
                                          frontend :3000 (React + Vite)

Prometheus :9090 ← /metrics of every service · Grafana :3001 · cAdvisor :18081
```

| Service | Port (host) | Job |
|---|---|---|
| `simulator-api` | 8000 | Provided image. The world. We never modify it. |
| `ingestion-svc` | 18101 | Only service that reads the simulator. Keeps Postgres in sync and publishes change events to Redis. Runs DB migrations. |
| `forecast-svc` | 18102 | ML: demand forecasts, burn rate, time-to-empty, stockout probability. |
| `decision-svc` | 18103 | Plans, validates, triages, approves and sends allocations. Only service that writes to the simulator. |
| `cognitive-svc` | 18104 | LLM: explanations, incident briefs, operator copilot. |
| `gateway-svc` | 8080 | Backend-for-frontend: REST + WebSocket for the UI, health console, demo controls. |
| `frontend` | 3000 | Operator UI. |
| `postgres` / `redis` | 55432 / 6379 | Storage / internal event bus. |
| `prometheus` / `grafana` / `cadvisor` | 9090 / 3001 / 18081 | Metrics, dashboards, container CPU/RAM. |

Host ports 18101–18104 and 18081 avoid a Windows-reserved port range on the dev machine. Inside Docker the services use
8101–8104. Shared code (simulator client, SSE parser, circuit breaker, DB models, logging, metrics) lives in
`shared/fsp_shared` and is installed into every service image.

## 3. How the simulation runs

- **Ticks.** Time moves in ticks. One tick = 15 simulated minutes (`TICK_MINUTES`), so 96 ticks = one simulated day.
- **Speed.** `SIMULATION_SPEED` in `.env` sets ticks per wall-clock second. It is our setting, not the hackathon's. It
  is read when the simulator container starts: `docker compose up -d --force-recreate simulator-api`. 1 = calm demo,
  8 = default and fast.
- **Start/stop.** The simulator starts **paused**. `POST /admin/run`, `/admin/pause`, `/admin/step` (exactly one tick)
  and `/admin/reset` control it, or use the console at `http://localhost:8000/admin`.
- **Each tick the simulator:**
  - generates demand per station and fuel, using the formula below;
  - serves it from the tank, recording any shortfall as unmet demand;
  - departs PENDING allocations and lands arriving ones;
  - lands depot supply arrivals;
  - starts or ends crisis events;
  - emits `simulation.tick` on SSE.
- **Demand.** `demand = daily_volume × tick/1440 × hour_factor × region_factor × spike_multiplier × noise`. The noise is
  uniform ±`noise`. We verified this empirically (see `MODEL_REPORT.md`).
- **Crises and faults.** Organizers inject crises (demand spikes, route disruptions, outages, depot constraints,
  shipment delays, supply shortfalls) and API faults (latency, 503s, stale data, SSE drops) through `/admin`. We
  only ever *read* them.
- **Score.** `service_level = served / (served + unmet)` from `GET /v1/metrics`.

### One cycle of the loop

1. **ingestion-svc** receives `simulation.tick` over SSE. It re-reads instance, depots, stations, routes, events,
   allocations and metrics over REST, at most 4×/s. It writes a snapshot for that tick to Postgres and publishes
   `state.updated` on Redis.
   - Every 8 ticks it also pulls supply arrivals and demand history.
   - If SSE is down for more than 5 s, it polls `/v1/instance` every 500 ms instead.
   - Responses marked stale are stored but flagged; invalid payloads are rejected and raise an alert.
2. **forecast-svc** wakes on `state.updated` and refreshes its in-memory world from Postgres.
3. **decision-svc** runs a cycle every `DECISION_INTERVAL_TICKS` (4). It also runs immediately on a new or changed
   event, or a failed allocation. Each cycle:
   - loads the latest snapshot;
   - auto-approves staged proposals nobody reviewed within `STAGED_AUTO_APPROVE_AFTER_TICKS`, then expires old ones;
   - asks forecast-svc for 24-tick forecasts, falling back to the local formula if forecast-svc is down;
   - raises alerts (low stock, imminent stockout, bottleneck / no alternate path, regional risk, supply delay or
     shortfall, outage, demand anomaly);
   - **plans** with the MILP, falling back to the heuristic if the solver fails;
   - **validates** each proposal exactly as the simulator would, plus a stricter ullage rule;
   - **triages** with Jev;
   - **gates** each proposal to AUTO_APPROVED or STAGED_REVIEW;
   - **executes** approved ones;
   - cancels PENDING allocations whose route just got disrupted.
4. **Executor.** It sends `POST /v1/allocations` with idempotency key `fsp-<decision_id>`. The row is marked
   COMMITTING *before* the POST, and a reconciler retries with the same key, so a crash or 503 can never double-ship.
5. Staged proposals get an explanation from **cognitive-svc** asynchronously. The gateway pushes updates to the UI
   over WebSocket, where an operator can simulate, approve, edit or reject.

## 4. Where the models and LLMs sit

| Layer | What | Where | Used for | If it's down |
|---|---|---|---|---|
| **ML forecasting** | scikit-learn `StandardScaler + Ridge`, one model per station×fuel (12) | `services/forecast/app/model.py`, artifacts in the `models` volume, registry in `model_registry` | Demand per tick → burn rate, time-to-empty, stockout probability | decision-svc uses the documented formula locally (`BASELINE_FALLBACK`) |
| **Optimisation** | MILP in PuLP/CBC (coverage, depot stock, dispatch capacity, route cap, min lot, ullage, depot reserve) | `services/decision/app/planner/milp.py` | Fuel volumes and routes (the only source of numbers we ship) | (s,S) heuristic `planner/heuristic.py` |
| **System 1 AI** | TypeSafe **Jev** (`typesafe-sdk`): urgency score, crisis class, auto-approve probability | `services/decision/app/triage/jev.py` | Fast typed judgment per proposal, which feeds the gate | Deterministic urgency; dispatch continues (`HEURISTIC_FALLBACK`) |
| **System 2 AI** | **Gemini** (`gemini-flash-lite-latest`) via LangChain | `services/cognitive/app/` (`explain.py`, `incident.py`, `copilot.py`) | Narratives for decisions, incident briefs, operator copilot | Template explanations; copilot says it's unavailable |

Rules:
- **LLMs never produce numbers we ship.** Volumes come only from the MILP or the heuristic.
- **Explanations are grounded.** Gemini only narrates a `facts` JSON computed by code, and every number or entity it
  writes is checked against those facts (`grounding.py`). A failed check falls back to a template.
- **The copilot is read-only.** Its tools read state and run what-ifs. `propose_allocation` only creates a
  STAGED_REVIEW proposal, which a human must approve.

### Training

- The forecast service trains once it has 96 rows per pair, then retrains every 96 ticks.
- A new version is activated only if it beats the active one on the holdout.
- The model learns a residual on top of the calendar formula, and demand spikes are applied as a known multiplier.
  This is why forecasts react to a scheduled spike within 1 tick.

## 5. Approval policy (gate)

| Situation | Result |
|---|---|
| Simulator data is stale | STAGED_REVIEW. Nothing is autonomous, and even the auto-approve timeout is suspended. |
| Jev unavailable / breaker open | AUTO_APPROVED, origin `HEURISTIC_FALLBACK` (deterministic checks already passed) |
| Forecast fell back and risk < 0.5 | AUTO_APPROVED, `HEURISTIC_FALLBACK` |
| Jev: safe ≥ 0.85, urgency < 4.5, confidence ≥ 0.4 | AUTO_APPROVED, `SYSTEM1_AUTO` |
| Otherwise (critical / unsure) | STAGED_REVIEW. Auto-approved after `STAGED_AUTO_APPROVE_AFTER_TICKS` (default 2) if nobody acts; `0` = always wait for a human. |

Staged proposals reserve their quantity, so the planner does not double-order. Every approval re-runs the
validator on fresh state first.

## 6. Resilience in one table

| Failure | What happens |
|---|---|
| Simulator 503 / timeouts | Retries with full-jitter backoff; POST reuses the same key and body (no duplicates) |
| Stale data | Flagged rows, alert, auto-dispatch suspended |
| SSE drop | Reconnect with backoff plus a full REST resync; polling fallback |
| Bad payload | Rejected, last valid data kept, `DATA_INVALID` alert |
| forecast-svc / Jev / Gemini down | Circuit breakers open, and the fallbacks above take over |
| Redis down | decision-svc polls `sim_ticks` instead |
| decision-svc restart | Reconciler resumes COMMITTING rows with their original keys |
| Route disrupted | Route excluded, Mirpur/Karnaphuli rerouted, PENDING on it cancelled, "no alternate path" alert for Tongi/Cox's Bazar |

## 7. Data

Everything is in Postgres (`infra/db/versions`):
- `sim_ticks` and `*_snapshots` (per-tick world state)
- `demand_observations`
- `sim_events`
- `sim_allocations`
- `supply_arrivals`
- `forecasts` and `model_registry`
- `decisions` (proposal → status, `facts`, `jev`, `explanation`)
- `alerts`, `incidents`
- `audit_log`, `ai_calls`

Snapshots are kept for the last 2000 ticks. Decisions and audit are never deleted. `docker compose down -v` wipes
everything.

## 8. Run it

```bash
cp .env.example .env              # then fill GEMINI_API_KEY / TYPESAFE_API_KEY (empty = fallback mode)
docker compose up -d --build
curl -X POST localhost:8000/admin/run
```

| What | URL |
|---|---|
| Operator UI | http://localhost:3000 |
| Gateway API | http://localhost:8080/docs |
| Simulator console | http://localhost:8000/admin |
| Grafana (admin / `GRAFANA_ADMIN_PASSWORD`) | http://localhost:3001 |
| Prometheus | http://localhost:9090 |

More detail: `docs/DECISIONS.md` (every deviation from the spec and why) and `docs/MODEL_REPORT.md` (forecast accuracy).
