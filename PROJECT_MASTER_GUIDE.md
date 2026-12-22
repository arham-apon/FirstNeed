# Project Master Guide

Welcome! This guide explains the whole project to someone who has never seen it before. You do not need to know anything about fuel, AI or servers to start.

**How to read it:** go from top to bottom. The early sections use simple words and stories. The later sections go file by file. If you meet a strange word, check [Section 2](#2-before-you-start-prerequisite-knowledge-and-jargon) or the [glossary](#12-master-glossary).

**How it was made:** everything here comes from reading the code. The project was *not* run while writing this guide. Where the code and the project's own documents disagree, this guide follows the code and says so.

## Contents

1. [Welcome and big picture](#1-welcome-and-big-picture-overview)
2. [Prerequisite knowledge and jargon](#2-before-you-start-prerequisite-knowledge-and-jargon)
3. [Tools, libraries and settings](#3-tools-libraries-and-settings)
4. [The whole system at a glance](#4-the-whole-system-at-a-glance)
5. [Map of the repository](#5-map-of-the-repository)
6. [How everything flows, end to end](#6-how-everything-flows-end-to-end)
7. [Folder-by-folder deep dive](#7-folder-by-folder-and-file-by-file-deep-dive)
8. [Where data lives](#8-where-data-lives)
9. [Menu of endpoints](#9-menu-of-endpoints-and-public-interfaces)
10. [Safety, errors, logging and tests](#10-safety-errors-logging-and-tests)
11. [Reading path and how to run it](#11-your-beginner-reading-path-and-how-to-run-it)
12. [Master glossary](#12-master-glossary)

---

## 1. Welcome and Big Picture Overview

### What is this project?

Imagine a small country with 2 big fuel warehouses and 4 petrol stations. Cars keep buying fuel, so the stations slowly run empty. Someone must keep asking: *which station needs fuel, how much, from which warehouse, and by which road?*

This project is a computer system that answers those questions all day long. It watches the fuel levels, predicts what will run out, plans deliveries, and sends the orders. When it is unsure, it can hold an order for a human to review.

**The fuel is not real.** The stations, roads and problems live inside a *simulator* (a pretend world in a program). It was supplied by the organisers of a hackathon, a coding competition called BUP CSE FEST 2026. This project is the "brain" plugged into that pretend world.

### Who uses it?

- **An operator:** a person watching a dashboard. They can approve, change or reject deliveries and ask an AI assistant questions.
- **Hackathon judges:** they can cause trouble (close a road, make demand jump, break the connection) and see how the system copes.

### The master analogy

> **Think of this whole system as a busy restaurant delivery office.**

| In the office | In this project | Its job |
|---|---|---|
| The city outside | `simulator-api` | Where things really happen |
| The lookout | `ingestion` service | Watches the city and writes down what it sees |
| The filing cabinet | PostgreSQL database | Keeps all the notes |
| The office bell | Redis | Rings when something new is filed |
| The weather forecaster | `forecast` service | Predicts who will run out, and when |
| The manager | `decision` service | Plans deliveries and gives the orders |
| The explainer | `cognitive` service | Turns decisions into plain sentences |
| The receptionist | `gateway` service | The one desk that visitors talk to |
| The lobby screen | `frontend` | Shows everything to the operator |

We will return to this office again and again.

### What is built, and what is not?

**Built (the code exists and is connected):** reading the simulator, storing its state, forecasting, planning, automatic and manual approval, sending and cancelling deliveries, AI explanations, an AI assistant ("copilot"), monitoring dashboards, and a web interface.

**Missing or unfinished:**

- There is no `README` and no automated build-and-test pipeline (CI).
- The original build plan (`instructions and context/AGENT_BUILD_SPEC.md`) asked for chaos scripts, demo scripts, an API document, and resilience and load-test reports. They are not in the repository.
- The `gateway` service has no tests. Its test folder holds only an empty `__init__.py`.
- There is a `forecasts` database table, but no code ever writes to it.
- There is no login system.

Section 10 lists the smaller surprises.

---

## 2. Before You Start: Prerequisite Knowledge and Jargon

You don't need to memorise this. Read it once, then come back when needed.

### Words from the fuel world

| Term | What it is | Everyday analogy | How this project uses it |
|---|---|---|---|
| **Depot** | A big fuel warehouse | A wholesale store | There are 2: `depot-gazipur` and `depot-patiya` |
| **Station** | A place that sells fuel | A corner shop | There are 4: Mirpur, Tongi, Karnaphuli and Cox's Bazar |
| **Route** | A direct road from one depot to one station | A bus line with no stops | There are 6. Tongi and Cox's Bazar have only **one** each, so they have no backup |
| **Fuel type** | The kind of fuel | Flavours | `DIESEL`, `PETROL`, `OCTANE` |
| **Pair** | One station plus one fuel | One shelf in one shop | 4 stations × 3 fuels = **12 pairs**, each handled separately |
| **Tick** | One step of pretend time | One turn in a board game | 1 tick = 15 pretend minutes, so 96 ticks = 1 pretend day |
| **Allocation** | One fuel delivery order | A delivery slip | The main thing we send to the simulator |
| **In flight** | Ordered but not arrived yet | A parcel in the post | Counted so we don't order twice |
| **Stockout** | A tank runs empty | An empty shelf | The main thing we try to prevent |
| **Ullage** | Empty space left in a tank | Room left in a glass | We never plan to fill a tank above 98% |
| **Service level** | Fuel served ÷ fuel wanted | Share of happy customers | The overall score. 1.0 is perfect |

### Words from the software world

| Term | What it is | Everyday analogy | How this project uses it |
|---|---|---|---|
| **Service** | A program that keeps running and does one job | One employee | There are 5 Python services |
| **Microservices** | Splitting a system into small services | A team of specialists | If the AI explainer stops, deliveries continue |
| **API** | A list of requests a program accepts | A restaurant menu | Every service has one |
| **Endpoint** | One item on that menu | One dish | For example `GET /api/overview` |
| **HTTP** | The language used for web requests | The post office rules | Services use it to talk to each other |
| **GET / POST** | "Give me something" / "do something" | Asking vs ordering | `POST /v1/allocations` creates a delivery |
| **Status code** | A number saying how a request went | A thumbs up or down | 200 = fine, 404 = not found, 409 = conflict, 503 = unavailable |
| **JSON** | A text format for data | A labelled form | `{"tick": 40}` |
| **SSE** (Server-Sent Events) | A connection where the server keeps sending news | A radio broadcast | The simulator announces each tick this way |
| **WebSocket** | A connection where both sides can talk | A phone call | The gateway pushes updates to the browser |
| **Database** | Organised storage that survives restarts | A filing cabinet | PostgreSQL |
| **Migration** | A script that changes the database's structure | Instructions for adding a drawer | Two of them, in `backend/infra/db/versions/` |
| **Event bus** | A shared channel for short messages | An office bell | A Redis stream called `fsp:events` |
| **Async / await** | A way for Python to do other work while waiting | A cook who chops while water boils | Used in every service |
| **Docker container** | A sealed box holding a program and all it needs | A packed lunchbox | Each service runs in one |
| **Docker Compose** | A tool that starts many containers together | An orchestra conductor | `docker-compose.yml` starts 12 |
| **Environment variable** | A setting given to a program from outside | A sticky note on the lunchbox | Kept in a `.env` file |

### Ideas that make the system reliable

| Term | What it is | Everyday analogy | How this project uses it |
|---|---|---|---|
| **Retry with backoff** | Try again, waiting longer each time | Redialling a busy number, less and less often | `sim_client.py` |
| **Jitter** | A random extra wait | People leaving a stadium at different times | Stops everything retrying at the same instant |
| **Idempotency key** | A unique ID that makes repeats safe | An order number: "Order 55? We already have it" | Every delivery uses `fsp-<decision id>` |
| **Circuit breaker** | A switch that stops calling something broken | The fuse box at home | Protects us from slow AI and forecast calls |
| **Fallback** | Plan B | A torch in a power cut | Every smart part has a simple backup |
| **Stale data** | Data that may be out of date | Yesterday's newspaper | Automatic sending pauses |
| **Snapshot** | A saved picture of one moment | A photograph | Fuel levels are saved for every tick we sync |

### Words from the AI and maths world

| Term | What it is | Everyday analogy | How this project uses it |
|---|---|---|---|
| **Machine learning model** | A program that learns patterns from past data | A shopkeeper who knows Fridays are busy | Predicts fuel demand |
| **Ridge regression** | A simple, cautious prediction method | Drawing a sensible line through dots | One small model for each of the 12 pairs |
| **Sigma (σ)** | A measure of uncertainty | "About 200, give or take 20" | Used to work out the chance of running out |
| **MAE** | The average size of the prediction mistakes | "Usually off by 4 litres" | Decides whether a new model is better |
| **MILP** | Maths that finds the best plan that obeys all the rules | Packing a suitcase perfectly | Chooses the delivery sizes |
| **Heuristic** | A simple rule of thumb | "Refill when it looks low" | The backup planner |
| **LLM** | An AI that writes text | A well-read assistant | Google Gemini writes the explanations |
| **Jev** | An AI service that gives quick, structured judgments | A triage nurse | Scores how urgent and how safe each plan is |
| **Grounding** | Checking AI text against known facts | A fact-checker | Text with invented numbers is thrown away |

---

## 3. Tools, Libraries and Settings

### Tools grouped by job

| Job | Tools | What they do here |
|---|---|---|
| **The language** | Python 3.12 | All backend code |
| **The waiters** (API layer) | FastAPI, Uvicorn | FastAPI defines the endpoints. Uvicorn is the program that serves them |
| **The form checker** | Pydantic | Rejects data with missing or impossible values |
| **The memory** | PostgreSQL 16, SQLAlchemy, asyncpg | The database, and the libraries used to talk to it |
| **The cabinet builder** | Alembic | Runs the migrations |
| **The office bell** | Redis 7 | Carries short messages between services |
| **The messenger** | httpx | Sends HTTP requests |
| **The forecaster** | scikit-learn, pandas, NumPy, joblib | Train, run and save the prediction models |
| **The planner** | PuLP with the CBC solver | Solves the "best plan" maths |
| **The quick judge** | `typesafe-sdk` (Jev) | An outside AI service that scores proposals |
| **The writer** | LangChain with Google Gemini | An outside AI service that writes text |
| **The security cameras** | Prometheus, Grafana, cAdvisor | Collect numbers, draw charts, measure the containers |
| **The diary** | structlog | Writes logs as JSON |
| **The testers** | pytest, respx, fakeredis, Locust | Tests, fake network, fake Redis, load testing |
| **The screen** | React, Vite, nginx | The frontend |

Exact Python versions are pinned in `backend/constraints.txt`. Each service lists what it needs in its own `pyproject.toml`.

### How settings work

1. You copy `.env.example` to `.env` in the repository root and fill it in.
2. `docker-compose.yml` hands those values to the containers.
3. Each service reads them through the `Settings` class in `backend/shared/fsp_shared/config.py`.

`.env` is listed in `.gitignore`, so your secrets are not committed by accident.

### Settings you must provide

| Setting | Meaning |
|---|---|
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` | Database name and login. Compose builds the `DATABASE_URL` from them |
| `GRAFANA_ADMIN_PASSWORD` | Password for the Grafana admin user |
| `TYPESAFE_API_KEY` | Key for Jev. It must exist, but **may be empty**. Empty means simple rules are used |
| `GEMINI_API_KEY` | Key for Gemini. It must exist, but **may be empty**. Empty means template text is used |
| `DATABASE_URL` | Full database address. Required by the code, but Compose sets it for you |

### Settings that change behaviour

| Setting | Code default | Plain meaning |
|---|---|---|
| `SIMULATION_SPEED` | 8 | Ticks per real second. Only the simulator container uses it. Set 1 for a calm demo |
| `TICK_MINUTES` | 15 | Pretend minutes per tick. Services learn the live value from the simulator |
| `SIMULATOR_START_MODE` | `paused` | Whether pretend time starts frozen |
| `DECISION_INTERVAL_TICKS` | 4 | Plan every 4 ticks |
| `AUTO_APPROVE_NOUL_MIN` | 0.85 | How sure Jev must be that a plan is safe |
| `AUTO_APPROVE_URGENCY_MAX` | 4.5 | Plans this urgent or more go to review |
| `STAGED_AUTO_APPROVE_AFTER_TICKS` | 2 | Approve waiting plans after this many ticks. `0` means always wait for a human |
| `STAGED_DECISION_TTL_TICKS` | 16 | Throw away waiting plans older than this |
| `MIN_LOT_LITERS` | 500 | Smallest delivery worth planning |
| `ROUTE_CAP_MODE` | `per_route_per_cycle` | Whether a road's limit covers the whole plan or each delivery |
| `DEPOT_CONSTRAINT_DERATE` | 0.5 | A troubled depot is treated as having half its loading speed |
| `HORIZON_TICKS` | 24 | How far ahead to look |
| `SYNC_MAX_HZ` | 4 | At most 4 simulator reads per second |
| `SNAPSHOT_RETENTION_TICKS` | 2000 | How much snapshot history to keep |
| `JEV_TIMEOUT_MS` / `GEMINI_TIMEOUT_MS` | 600 / 3000 | How long to wait for the AI services |
| `BREAKER_FAILURE_THRESHOLD` / `BREAKER_OPEN_SECONDS` | 5 / 30 | After 5 failures in a row, stop calling for 30 seconds |
| `SIM_HTTP_TIMEOUT_S` | 3.0 | How long to wait for the simulator |
| `DEMO_CONTROLS` | `false` (the example file sets `true`) | Allows run, pause and crisis buttons |
| `GEMINI_MODEL`, `JEV_MODEL` | see the file | Which AI models to use |
| `CHAOS_BAD_AI_KEYS` | `false` | Uses a wrong key on purpose, to test the backups |
| `AUTONOMOUS_DISPATCH` | `true` | Not in `.env.example`. See the warning in [Section 10](#10-safety-errors-logging-and-tests) |
| `MODEL_DIR` | `/models` | Where trained models are saved |
| `LOG_LEVEL` | `INFO` | How chatty the logs are |

Names ending in `_HOST_PORT` change which port appears on your computer. Service addresses such as `FORECAST_URL` have working defaults for Docker.

---

## 4. The Whole System at a Glance

```mermaid
flowchart TD
    UI["Frontend (browser)"]
    GW["gateway :8080"]
    ING["ingestion :8101"]
    FC["forecast :8102"]
    DEC["decision :8103"]
    COG["cognitive :8104"]
    SIM["simulator-api :8000"]
    PG[("PostgreSQL")]
    RD[("Redis event bus")]
    JEV["Jev (outside AI)"]
    GEM["Gemini (outside AI)"]

    SIM -->|"1. news and state"| ING
    ING -->|"2. saves snapshots"| PG
    ING -->|"3. rings the bell"| RD
    RD -->|"4. wakes"| FC
    RD -->|"4. wakes"| DEC
    PG -->|"reads state"| FC
    DEC -->|"5. asks for forecasts"| FC
    DEC <-->|"6. state and decisions"| PG
    DEC -->|"7. asks for a judgment"| JEV
    DEC -->|"8. sends deliveries"| SIM
    DEC -->|"9. asks for text"| COG
    COG --> GEM
    COG <--> PG
    GW --> PG
    GW --> DEC
    GW --> COG
    GW --> FC
    RD -->|"live updates"| GW
    UI <-->|"10. REST and WebSocket"| GW
```

### Walking through the arrows

1. The simulator announces a new tick. `ingestion` hears it and asks for the full details.
2. `ingestion` saves those details in PostgreSQL.
3. It then posts a short "state updated" message to Redis.
4. `forecast` and `decision` hear the message and wake up.
5. `decision` asks `forecast` how much fuel each station will need.
6. `decision` reads the latest state and later saves its decisions.
7. It asks Jev, "is this plan urgent, and is it safe?"
8. Approved deliveries go to the simulator.
9. For plans waiting for review, it asks `cognitive` for a written explanation.
10. The browser talks only to `gateway`, which gathers what the screen needs.

Two arrows are left out to keep the picture readable. The gateway also asks `ingestion` for its status, and talks to the simulator for health checks and demo buttons.

### Why is it organised like this?

The style is **event-driven microservices with a shared database**. In plain words: small specialists share one filing cabinet and ring a bell when something changes.

- **Failures stay small.** If the explainer dies, the planner keeps working.
- **Clear ownership.** Only `ingestion` copies the world into the database. Only `decision` creates and cancels deliveries.
- **One front desk.** The browser needs to know only the gateway. This pattern is called a *backend-for-frontend* (BFF).

There is a trade-off. Because services share database tables, changing a table can affect several of them at once.

### Where does the frontend end?

The frontend is everything in `frontend/`. It calls the gateway's `/api/...` addresses and the `/ws` WebSocket. Everything after the gateway is backend.

---

## 5. Map of the Repository

```
FirstNeed/
├── PROJECT_MASTER_GUIDE.md      This guide
├── docker-compose.yml           Starts all 12 containers together
├── .env.example                 Template for your settings
├── backend/
│   ├── services/
│   │   ├── ingestion/           The lookout: simulator -> database
│   │   ├── forecast/            The forecaster: machine learning
│   │   ├── decision/            The manager: plans and sends deliveries
│   │   ├── cognitive/           The explainer: Gemini text and copilot
│   │   └── gateway/             The receptionist: API for the browser
│   ├── shared/fsp_shared/       Toolbox used by every service
│   ├── infra/
│   │   ├── db/                  Migrations (database structure)
│   │   ├── prometheus/          What to measure, when to warn
│   │   └── grafana/             Dashboards
│   ├── scripts/analysis/        Tools for studying the demand model
│   ├── tests/                   Live-system and load tests
│   ├── constraints.txt          Exact library versions
│   ├── pytest.ini               Test settings
│   └── fetch_world_state.py     Prints the simulator's state
├── frontend/                    React web interface (talks only to the gateway)
├── docs/                        Architecture, decisions, model report, data
├── instructions and context/    Original task, simulator guide, Jev guide
└── ok.txt                       Contains only the word "beta"; nothing uses it
```

Each service has the same shape: `app/` (code), `tests/`, `Dockerfile` (how to pack it) and `pyproject.toml` (what it needs).

> **Note:** some files in `docs/` still use the older paths without `backend/`. If you see `services/decision/...`, read it as `backend/services/decision/...`.

### If you want to find X, look in Y

| I want to... | Look in |
|---|---|
| See how the simulator is read | `backend/services/ingestion/app/sync.py` |
| See how the plan is calculated | `backend/services/decision/app/planner/milp.py` |
| See the main decision loop | `backend/services/decision/app/loop.py` |
| Change who approves what | `backend/services/decision/app/triage/policy.py` |
| Change a safety check | `backend/services/decision/app/validator.py` |
| See how demand is predicted | `backend/services/forecast/app/model.py` |
| Change the AI's instructions | `SYSTEM` in `explain.py`, `incident.py` or `copilot.py` under `backend/services/cognitive/app/` |
| Add an API endpoint for the screen | `backend/services/gateway/app/routers/` |
| Add a setting | `backend/shared/fsp_shared/config.py` and `.env.example` |
| Change a database table | A new file in `backend/infra/db/versions/`, plus `models.py` and `HEAD_REVISION` in `db.py` |
| See stations, routes and capacities | `backend/shared/fsp_shared/world_constants.py` |

---

## 6. How Everything Flows, End to End

We will follow one example through several flows: **Tongi is running low on diesel.** The numbers are made up, but they are worked out with the project's real formulas.

### Flow 1: Starting the system

**The story:** you type one command and 12 boxes start. The database must be ready before anyone can use it, so the others wait for `ingestion` to build the tables.

```mermaid
sequenceDiagram
    participant You
    participant C as Docker Compose
    participant PG as PostgreSQL
    participant ING as ingestion
    participant O as other services
    You->>C: docker compose up
    C->>PG: start
    PG-->>C: healthy
    C->>ING: start
    C->>O: start
    ING->>PG: run migrations 0001 and 0002
    O->>PG: is the schema at 0002?
    PG-->>O: yes
    O->>O: start background tasks
```

1. **Compose starts PostgreSQL and waits until it is healthy.** The rule is `depends_on` in `docker-compose.yml`.
2. **`ingestion` creates the tables.** `Runtime._migrate_with_retry` in `backend/services/ingestion/app/main.py` tries up to 30 times.
   - *Before:* an empty database. *After:* 16 tables, plus Alembic's own version table.
3. **The other services wait.** `wait_for_schema` in `backend/shared/fsp_shared/db.py` checks every second until the version is `0002`. They give up after 180 seconds.
4. **Each service starts its background tasks.** For example, `decision` first finishes any deliveries left half-sent by a crash, then starts listening to Redis.
5. **Nothing moves yet.** The simulator starts paused. Someone must press "run".

### Flow 2: One tick of news arrives

**The story:** the simulator says, "It is now tick 40!" The lookout does not trust the short message alone. It goes and looks at everything, files a snapshot, then rings the bell.

```mermaid
sequenceDiagram
    participant SIM as simulator
    participant SW as StreamWorker
    participant EP as EventProcessor
    participant SC as SyncCoordinator
    participant SY as Syncer
    participant PG as PostgreSQL
    participant RD as Redis
    SIM-->>SW: simulation.tick (tick 40)
    SW->>EP: put in queue
    EP->>SC: request_tick
    SC->>SY: tick_sync (at most 4 per second)
    SY->>SIM: 7 GET requests at once
    SIM-->>SY: full state
    SY->>PG: save snapshots in one transaction
    SY->>RD: state.updated
```

1. **The message arrives.** `StreamWorker.run` (`stream_worker.py`) puts it in a queue and goes straight back to listening.
   - *Data:* `{"tick": 40, "sim_time": "2026-01-01T10:00:00"}`
   - *Why hurry?* The simulator drops listeners that fall more than 200 messages behind.
2. **It is sorted.** `EventProcessor.handle` sees a tick and asks for a sync.
3. **Requests are grouped.** `SyncCoordinator.run` (`workers.py`) allows at most 4 syncs per second. Eight ticks may become four syncs. That is fine, because each sync reads the newest state.
4. **Everything is read.** `Syncer._do_tick_sync` (`sync.py`) asks for the instance, depots, stations, routes, events, allocations and metrics.
5. **It is saved.** Functions in `store.py` write it all together.
   - *Before (from the simulator):* `{"id": "station-tongi", "inventory": {"DIESEL": 3000, ...}, ...}`
   - *After (one row per fuel):* `tick=40, station_id=station-tongi, fuel_type=DIESEL, inventory=3000`
6. **The bell rings.** Redis receives `{"tick": 40, "stale": false}`.

**What if something fails?** If one of the four key reads (instance, depots, stations, routes) fails, nothing is saved and it tries again shortly. If the live stream is down for more than 5 seconds, `poll_fallback` checks the tick every half second instead.

### Flow 3: The system decides to send fuel (the main flow)

**The story:** the manager reads the file, asks the forecaster, makes a plan, double-checks it, gets a quick second opinion, and sends the truck.

```mermaid
sequenceDiagram
    participant RD as Redis
    participant DE as DecisionEngine
    participant PG as PostgreSQL
    participant FC as forecast
    participant ML as planner
    participant V as validator
    participant J as Jev
    participant EX as Executor
    participant SIM as simulator
    RD-->>DE: state.updated (every 4th tick)
    DE->>PG: load_world
    DE->>FC: GET /forecast
    FC-->>DE: 12 forecasts
    DE->>ML: solve_milp
    ML-->>DE: proposals
    DE->>V: shrink_and_validate
    DE->>J: triage
    J-->>DE: urgency and safety
    DE->>PG: save decision
    DE->>EX: execute if approved
    EX->>PG: status COMMITTING
    EX->>SIM: POST /v1/allocations
    SIM-->>EX: created
    EX->>PG: status COMMITTED
```

1. **Wake up.** `Runtime._on_tick` in `backend/services/decision/app/main.py` counts ticks. After 4, it starts `DecisionEngine.run_cycle`. New crises also trigger it at once. If a cycle is already running, the new request is skipped.

2. **Load the world.** `load_world` in `world.py` reads the newest snapshots.
   - *Data:* Tongi has **3,000 L** of diesel in an 18,000 L tank. It is 10:00.

3. **Get the forecast.** `ForecastClient.get` in `forecasts.py` waits at most half a second.
   - Tongi's diesel demand is 14,000 L per day. At a busy hour that means `14,000 × 15/1440 × 1.55 ≈ 226 L` per tick.
   - `3,000 ÷ 226 ≈ 13.3`, so the tank is empty **within 14 ticks**, or 3.5 pretend hours.

4. **Look for trouble.** `detect` in `detect.py` creates alerts, for example for low stock or a closed road.

5. **Work out the need.** `build_context` in `planner/context.py`:
   - Fastest delivery takes 3 ticks: 1 to depart and 2 on the road.
   - Stock left when it arrives: `3,000 − 3 × 226 ≈ 2,322 L`.
   - Target level, enough for 35 ticks: `35 × 226 ≈ 7,911 L`.
   - Need: `7,911 − 2,322 ≈ 5,590 L`.
   - The chance of running out is almost 100%, so this pair gets the top priority weight, 1000.

6. **Make the plan.** `solve_milp` in `planner/milp.py` balances all 12 pairs at once. Suppose nobody else needs this road. The answer is rounded down to a multiple of 10: **5,580 L** by `route-gazipur-tongi`. That is under the road's 6,500 L limit.

7. **Check the plan.** `shrink_and_validate` in `validator.py` repeats the simulator's own rules, plus a stricter "don't overfill" rule.

8. **Get a second opinion.** `JevTriage.triage` in `triage/jev.py` returns something like urgency 3 of 5, safe 0.93, confidence 0.8.

9. **Approve or hold.** `gate` in `triage/policy.py` says `AUTO_APPROVED`, because 0.93 ≥ 0.85, 3 < 4.5 and 0.8 ≥ 0.4.

10. **Send it.** `Executor.execute` in `executor.py` first marks the row `COMMITTING`, then sends:

    ```json
    {
      "idempotency_key": "fsp-<decision id>",
      "source_depot_id": "depot-gazipur",
      "destination_station_id": "station-tongi",
      "route_id": "route-gazipur-tongi",
      "fuel_type": "DIESEL",
      "quantity": 5580
    }
    ```

    *Before:* `status = AUTO_APPROVED`. *After:* `status = COMMITTED`, with the simulator's delivery number saved.

11. **The truck drives.** It departs at tick 41 and arrives at tick 43. Later syncs see the delivery change from `PENDING` to `IN_TRANSIT` to `ARRIVED`.

**Why mark it `COMMITTING` before sending?** Imagine the program crashes just after sending. On restart it finds that row and sends again *with the same key*. The simulator replies, "I already have that one", so no second truck leaves.

### Flow 4: A human reviews a decision

**The story:** Jev was not sure, so the plan waits on the manager's desk. The explainer writes a note. The operator reads it and presses Approve.

```mermaid
sequenceDiagram
    participant DE as decision
    participant COG as cognitive
    participant GEM as Gemini
    participant PG as PostgreSQL
    participant UI as Browser
    participant GW as gateway
    participant SIM as simulator
    DE->>PG: save as STAGED_REVIEW
    DE->>COG: POST /explain
    COG->>GEM: facts plus instructions
    GEM-->>COG: written explanation
    COG->>COG: check every number
    COG->>PG: save explanation
    UI->>GW: POST approve
    GW->>DE: approve with operator name
    DE->>DE: check again on fresh data
    DE->>SIM: POST /v1/allocations
```

1. **The plan is held.** `gate` returned `STAGED_REVIEW`. Its fuel is *reserved*, so later plans don't order it again.
2. **An explanation is requested** in the background by `DecisionEngine.request_explanation`. Planning does not wait for it.
3. **Gemini writes; the code checks.** `explain` in `backend/services/cognitive/app/explain.py` sends a list of facts. Then `grounding.check` compares every number and place name with those facts.
   - *Good:* "Risk falls from 72% to 19%" when the facts say 0.72 and 0.19.
   - *Bad:* "Send 9000 L" when the facts say 6,500. The text is rejected and a safe template is used.
4. **The operator acts.** The browser sends `POST /api/decisions/{id}/approve`, perhaps with a new quantity: `{"qty": 5000, "note": "keep some in reserve"}`.
5. **The gateway forwards it** and adds the name from the `X-Operator` header.
6. **It is checked again.** `DecisionEngine.approve` reloads the world. If a road closed meanwhile, the answer is 409 with the reason.
7. **It is sent**, exactly as in Flow 3.

> **Important:** by default nobody has long to review. Waiting plans at least 2 ticks old are approved automatically at the next planning cycle. Cycles normally run every 4 ticks, and at 8 ticks per second that is about **half a real second**. For real human review, set `STAGED_AUTO_APPROVE_AFTER_TICKS=0`, or slow the simulation down.

### Flow 5: The system teaches itself to predict

**The story:** once a pretend day, the forecaster studies its notes and builds a new model. The new one takes over only if it beats the old one in a test.

```mermaid
sequenceDiagram
    participant TL as train loop
    participant TR as Trainer
    participant PG as PostgreSQL
    participant M as fit_pair
    participant D as models folder
    TL->>TR: should_retrain?
    TR->>PG: load demand history
    TR->>M: train 12 models
    M-->>TR: models and their errors
    TR->>TR: compare with the active version
    TR->>D: save .joblib file
    TR->>PG: record in model_registry
```

1. **Is it time?** `_train_loop` in `backend/services/forecast/app/main.py` checks every 2 seconds. Training needs at least 96 rows per pair and runs every 96 ticks.
2. **Load history.** `load_training_inputs` in `trainer.py` reads `demand_observations`.
   - *Data:* `tick=39, station-tongi, DIESEL, demand_liters=221.4`
3. **Build clues.** `build_training_frame` in `features.py` turns each row into 9 numbers, such as the hour of day and recent demand.
4. **Practise and test.** `fit_pair` in `model.py` learns from the older 80% and is tested on the newest 20%. It tries 8 levels of caution (called *alpha*) and keeps the best.
5. **Compare.** `compare_with_active` tests the old and new versions on the same recent data.
6. **Save.** The file name looks like `ridge-t400-1767225600000.joblib`. It is recorded even if it loses, but only a winner becomes active.

Until enough data exists, forecasts come from a fixed formula. They are labelled `BASELINE_FALLBACK`.

---

## 7. Folder-by-Folder and File-by-File Deep Dive

We begin with the shared toolbox, because everyone uses it. Then we visit each service in the order that data travels.

### 7.1 `backend/shared/fsp_shared/`: the shared toolbox

- **In simple words:** code that several services need, written once.
- **Analogy:** the tool cupboard everyone in the office shares.
- **Why it exists:** without it, five services would each have their own slightly different copy of the same code.
- **If deleted:** no backend service could start.
- **Who calls it:** all five services. It calls the simulator, PostgreSQL and Redis for them.

#### `config.py`: the settings reader
`Settings` lists every setting with its type and default. Secrets have no default on purpose, so a service with a missing secret stops immediately instead of limping along. `get_settings()` reads them once and remembers them.

#### `world_constants.py`: the fact sheet
Fixed facts: depots, stations, routes, daily demand and busy hours.
- `baseline_demand(...)` is the demand formula: `daily litres × tick length × hour factor × region factor × spike multiplier`.
- `SINGLE_ROUTE_STATIONS` is worked out from the routes. It contains Tongi and Cox's Bazar.

Live stock levels are not taken from here. The demand tables are, because the simulator does not share them.

#### `schemas.py`: the forms
Pydantic classes describing valid data: `Instance`, `Depot`, `Station`, `Route`, `Allocation`, `PairForecast` and more. For example, a station must list all three fuels and no amount may be negative. `AllocationRequest` checks our own orders before we send them. `BusEventType` lists the message names used on Redis.

#### `sim_client.py`: the careful phone operator
`SimClient` is the only code that talks to the simulator's API.
- `_request(...)` sends a request and retries on 502, 503, 504, timeouts and lost connections. Reads get 4 tries, new deliveries get 5. Other errors are not retried, because repeating a wrong request will not fix it.
- `post_allocation(...)` sends a delivery. Every retry uses the same body and key.
- `parse_sim_error(...)` understands the simulator's three different error shapes.
- `probe_state()` answers `UP`, `DEGRADED` or `DOWN`.
- It also notices the header `X-Simulator-Stale: true`, which means "this data may be old".
- Methods starting with `admin_` control the simulator. Only tests, analysis scripts and the demo buttons use them.

#### `sse.py`: the radio receiver
`SSEParser.feed(line)` builds messages from lines of text. `stream_events(...)` keeps the connection open. It gives up after 45 seconds of total silence, because the simulator sends a "still here" line every 15 seconds.

#### `breaker.py`: the fuse box
`CircuitBreaker` has three states:
1. **CLOSED:** normal, calls go through.
2. **OPEN:** too many failures, so calls are refused at once.
3. **HALF_OPEN:** after the waiting time, one test call is allowed. Success closes the breaker; failure opens it again.

*Example:* Jev times out 5 times in a row. For the next 30 seconds we don't call it, so planning stays fast.

#### `bus.py`: the office bell
`Bus.publish(...)` adds a message to the Redis stream `fsp:events`, which keeps roughly the last 10,000. `Bus.listen(...)` gives each service its own bookmark, so `forecast` and `decision` both see every message.

#### `db.py` and `migrate.py`: cabinet access
- `make_engine(...)` creates database connections and tests them before use.
- `session_scope(...)` saves everything together, or nothing if there is an error.
- `wait_for_schema(...)` waits until the tables are ready.
- `upgrade_head(...)` in `migrate.py` runs the migrations.

#### `models.py`: table descriptions
One Python class per table. A test compares them with the migrations so they don't drift apart.

#### `demand.py`: demand knowledge
`spike_multiplier(...)` finds how much a crisis multiplies demand. `baseline_horizon(...)` makes a forecast using only the formula. One detail matters: an event's last tick **is included**.

#### `risk.py`: the "will it run out?" calculator
`compute_risk(...)` walks forward tick by tick, subtracting demand and adding arrivals. It returns the time to empty and the **highest** chance of running out at any point ahead.

*Example:* 1,000 L in stock and 300 L per tick gives 700, 400, 100, −200. The tank is empty at step 4.

#### The small helpers
- `timeutil.py` converts ticks and times. Times without a timezone are treated as UTC.
- `exceptions.py` names the kinds of failure, such as `SimTransportError` for "could not reach it".
- `logging.py` makes every log line JSON and adds the service name.
- `metrics.py` counts and times requests, and adds a `/metrics` page to each service.

---

### 7.2 `backend/services/ingestion/`: the lookout

- **In simple words:** copies the simulator's world into our database.
- **Analogy:** a lookout with a radio and a notebook.
- **If deleted:** the tables would not be created, and every other service would be blind.
- **Called by:** the gateway asks for its status. **Calls:** simulator, PostgreSQL, Redis.

| File | What it does |
|---|---|
| `app/main.py` | Entry point. `build_runtime` creates the parts and `Runtime.start` launches five background tasks. It defines `/health`, `/status` and `/sync/full` |
| `app/stream_worker.py` | `StreamWorker` listens and reconnects forever. `EventProcessor` decides what each message means |
| `app/workers.py` | `SyncCoordinator` limits how often we sync. `poll_fallback` is plan B when the radio dies. `health_probe` checks the simulator every 2 seconds |
| `app/sync.py` | `Syncer`, the heart of this service (below) |
| `app/demand_backfill.py` | `DemandSyncer` copies demand history: up to 2,000 rows per station at startup, then only recent rows |
| `app/store.py` | All database writes. Most are *upserts*: insert the row, or update it if it already exists |
| `app/state.py` | `IngestionState` remembers what is happening now. `SafeBus` publishes without crashing if Redis is down |
| `app/metrics.py` | The numbers this service reports |

**`Syncer` in more detail:**
- `tick_sync()` reads and saves the main state (Flow 2).
- `slow_sync()` fetches supply deliveries and demand history, about every 8 ticks.
- `on_invalid_payload()` refuses broken data, keeps the last good data and raises an alert, at most once every 30 seconds per endpoint.
- `_update_stale()` raises one alert when data becomes stale and announces when it recovers.
- `handle_reset()` clears the copied tables when the simulator restarts. Decisions and the audit log are kept.

**Tricky bit:** if the tick goes *backwards* (say, from 500 to 3), the code understands that the simulator was reset.

---

### 7.3 `backend/services/forecast/`: the forecaster

- **In simple words:** predicts demand and the chance of running out.
- **Analogy:** a weather forecaster, but for fuel.
- **If deleted:** `decision` would use the simple formula instead. The system would keep working.
- **Called by:** `decision`, `cognitive`, `gateway`. **Calls:** PostgreSQL and Redis.

| File | What it does |
|---|---|
| `app/main.py` | Entry point and endpoints. Three loops: refresh the state, listen to Redis, check for training |
| `app/state.py` | `StateCache.refresh()` keeps a fresh copy of the world in memory, so answers are fast |
| `app/features.py` | Turns history into clues for the model |
| `app/model.py` | Trains, runs, saves and loads the models |
| `app/trainer.py` | Decides when to train and which version is active |
| `app/forecaster.py` | `Forecaster.forecast_json()` builds the answer and remembers it until something changes |
| `app/metrics.py` | The numbers this service reports |

**The 9 clues in `features.py`:** hour of day (as two numbers, so 23:00 and 00:00 are close), two moving averages of recent demand, the recent change, the spike multiplier, whether a spike is active, the formula's answer, and the hour factor.

**Three clever ideas in `model.py`:**
1. **It learns only the correction.** The model predicts how far reality differs from the formula. With little to learn, it simply returns the formula.
2. **Spikes are handled separately.** Past demand is divided by the spike multiplier, and the prediction is multiplied by it. So a planned 1.8× spike shows up at once, even if the model has never seen one.
3. **It predicts step by step.** The guess for tick 41 helps predict tick 42, and so on.

**How good is it?** `docs/MODEL_REPORT.md` says it beats "same as last time" on all 12 pairs, and roughly ties with the formula. That is expected, because the simulator itself uses that formula plus random noise.

---

### 7.4 `backend/services/decision/`: the manager

- **In simple words:** decides which deliveries to make, then sends them.
- **Analogy:** the manager who plans the trucks and signs the orders.
- **If deleted:** no fuel would ever be sent, and stations would run dry.
- **Called by:** `gateway` and `cognitive`. **Calls:** PostgreSQL, Redis, `forecast`, `cognitive`, Jev, simulator.

#### `app/main.py`: entry point
Creates everything and defines the endpoints. Its background loops:
- `_bus_loop` listens to Redis. New ticks and crises start planning.
- `_poll_loop` checks the database every second if Redis is down.
- `_reconcile_loop` retries unfinished deliveries every 5 seconds.

#### `app/loop.py`: the brain
`DecisionEngine._cycle` runs the whole recipe: load, approve old waiting plans, expire, forecast, detect, plan, check, triage, gate, send, cancel, announce. With `dry_run=True` it only shows what it *would* do.
- `build_facts(...)` collects the numbers that explain a decision.
- `approve`, `reject` and `manual` handle operator actions.
- `mode()` reports `NORMAL`, `DEGRADED` (stale data) or `FALLBACK` (using a plan B).

#### `app/world.py`: the picture on the desk
`load_world(...)` builds one `World` object from the database. `World.station_in_flight(...)` adds deliveries on the road to reserved plans, so nothing is counted twice.

#### `app/forecasts.py`: asking the forecaster
`ForecastClient.get(...)` never fails. If the service is slow, down or more than 8 ticks behind, it uses `local_forecasts(...)`.

#### `app/planner/`: making the plan
- **`context.py`** works out the need for each pair. Weights are 1000 (urgent), 300 (some risk) or 100 (calm).
- **`milp.py`** finds the best plan. It tries hard to avoid unmet need, and lightly prefers shorter trips and keeping some fuel in the depots. It obeys limits on depot stock, loading speed, road size, minimum delivery and tank space. It has 1 second to finish.
- **`heuristic.py`** is the backup. It handles the most urgent pair first, uses the shortest open road, and fills towards 90%.

#### `app/validator.py`: the safety inspector
`validate(...)` returns `OK` or the first problem found, such as `ROUTE_DISRUPTED`.

The extra rule here is `ULLAGE_WITH_IN_FLIGHT`. The simulator looks only at what is in the tank now. We also count trucks already on the way.

*Example:* a 15,000 L tank holds 11,000 L, with 1,000 L arriving. Adding 3,000 L gives 15,000, which is above 98% (14,700). It is refused.

`shrink_and_validate(...)` tries once with a smaller amount if size is the only problem.

#### `app/triage/`: the second opinion
- **`jev.py`** asks Jev three questions: how urgent (1–5), what kind of crisis, and is it safe without a human? If Jev is unavailable, `deterministic_urgency(...)` uses the time to empty instead.
- **`policy.py`** makes the final call. Rules are checked in this order:

| Situation | Result |
|---|---|
| Data is stale | Hold for review |
| Jev is unavailable | Approve, since the safety checks already passed |
| Simple forecast and risk below 50% | Approve |
| Jev says safe, not critical, and is confident | Approve |
| Anything else | Hold for review |

#### The other files
- **`executor.py`** sends deliveries safely (Flow 3, step 10). `reconcile` retries unfinished ones.
- **`cancel.py`**: `cancel_doomed` cancels deliveries that have not left yet if their road is closed or about to close.
- **`detect.py`** creates alerts. `AnomalyTracker` notices demand far above the forecast twice in a row.
- **`whatif.py`**: `run_whatif` answers "what would happen if...?" on a copy of the world. It never sends anything.
- **`repo.py`** saves decisions, alerts and audit rows. `transition(...)` changes a status only if it still has the expected old value, so two clicks cannot approve twice.
- **`metrics.py`** holds the numbers this service reports.

#### The life of a decision

```mermaid
stateDiagram-v2
    [*] --> AUTO_APPROVED
    [*] --> STAGED_REVIEW
    STAGED_REVIEW --> OPERATOR_APPROVED: human approves
    STAGED_REVIEW --> AUTO_APPROVED: waited long enough
    STAGED_REVIEW --> REJECTED: human rejects
    STAGED_REVIEW --> EXPIRED: too old
    AUTO_APPROVED --> COMMITTING
    OPERATOR_APPROVED --> COMMITTING
    COMMITTING --> COMMITTED: simulator accepts
    COMMITTING --> SIM_REJECTED: a check or the simulator refuses
    COMMITTED --> CANCELLED: road closed before departure
```

1. A new decision starts as approved or waiting.
2. A waiting one can be approved, rejected or expire.
3. An approved one becomes `COMMITTING` while it is being sent.
4. It ends as `COMMITTED` or `SIM_REJECTED`.
5. A committed one can still be cancelled before the truck leaves.

Two details are left out of the picture. A manual order can start directly as `OPERATOR_APPROVED`. And if a depot is too busy, a decision goes back to an approved status and is tried again.

---

### 7.5 `backend/services/cognitive/`: the explainer

- **In simple words:** uses Gemini to write explanations and answer questions.
- **Analogy:** a helpful assistant who may talk about the orders but may not sign them.
- **If deleted:** deliveries continue. You lose the written explanations, incident reports and chat.
- **Called by:** `decision` and `gateway`. **Calls:** Gemini, PostgreSQL, `forecast`, `decision`.

| File | What it does |
|---|---|
| `app/main.py` | Entry point with `/explain`, `/incident` and `/copilot/chat` |
| `app/llm.py` | `GeminiLLM` wraps every Gemini call with a time limit and a circuit breaker. `probe()` tests the model at startup and tries others if it is gone |
| `app/explain.py` | Writes an explanation. `template_narrative` is the no-AI version |
| `app/incident.py` | Writes a short crisis report. `template_brief` is the no-AI version |
| `app/copilot.py` | `Copilot.chat` lets Gemini use up to about 6 tools per question, within 20 seconds. Chats are kept in memory and lost on restart |
| `app/tools.py` | `ToolBox` holds the 10 tools the copilot may use. Nine only read or simulate. `propose_allocation` creates a plan waiting for review |
| `app/grounding.py` | The fact-checker. It rejects unknown numbers and place names |
| `app/schemas.py` | The shape Gemini must fill in |
| `app/metrics.py` | The numbers this service reports |

**Good to know:** grounding is used for explanations and incident reports. Copilot chat answers are **not** checked this way. They rely on instructions and tool results, so treat them with more care.

---

### 7.6 `backend/services/gateway/`: the receptionist

- **In simple words:** the single door between the browser and the backend.
- **Analogy:** a receptionist who fetches things from every department for you.
- **If deleted:** planning would continue, but the screen would have no data.
- **Called by:** the frontend. **Calls:** PostgreSQL, Redis, the four other services, Prometheus and the simulator.

| File | What it does |
|---|---|
| `app/main.py` | Creates the app, adds the routers, and defines `/health` and `/ws` |
| `app/runtime.py` | `Runtime` holds the connections. `call()` turns failures into a tidy result. `cached()` keeps answers for about a second, so ten open tabs don't cause ten times the work |
| `app/ws.py` | `Hub` forwards Redis messages to every browser. State updates are limited to 2 per second |
| `app/display.py` | Friendly names: `station-tongi` becomes `Tongi` |
| `app/routers/state.py` | Read-only pages: overview, stations, depots, routes, supply, events, alerts, forecasts. It also marks alerts as seen |
| `app/routers/decisions.py` | Passes approve, reject, manual, explain, what-if and "run a cycle" on to the right service |
| `app/routers/copilot.py` | Passes chat messages on. If the copilot is down, it returns a polite message instead of an error |
| `app/routers/health.py` | `components()` checks ten parts at once and reports Healthy, Degraded or Down |
| `app/routers/audit.py` | Lists the audit log and AI calls |
| `app/routers/demo.py` | Buttons to run, pause or reset the simulator and cause crises. Works only if `DEMO_CONTROLS=true` |

---

### 7.7 `backend/infra/`: the building services

- **In simple words:** the database structure and the monitoring setup.
- **If deleted:** the database could not be created, and the monitoring would not start properly.

| Path | What it does |
|---|---|
| `db/versions/0001_initial_schema.py` | Creates all 16 tables |
| `db/versions/0002_supply_first_seen.py` | Remembers each supply delivery's first quantity and date, so later cuts and delays can be noticed |
| `db/env.py`, `db/alembic.ini`, `db/script.py.mako` | Alembic's own setup and its template for new migrations |
| `prometheus/prometheus.yml` | Collect numbers from every service every 5 seconds |
| `prometheus/alerts.yml` | Five warning rules, such as `ServiceDown` and `LowServiceLevel`. They show in Prometheus, but nothing sends messages |
| `grafana/build_dashboards.py` | Generates the five dashboard files in `grafana/dashboards/` |
| `grafana/provisioning/` | Tells Grafana where its data and dashboards are |

### 7.8 `backend/scripts/analysis/`: the science lab

- **`verify_demand_generator.py`** resets the simulator, runs 480 ticks and compares real demand with the formula.
- **`build_model_report.py`** writes `docs/MODEL_REPORT.md` from saved results.

Nothing breaks at runtime without them. You would lose the proof behind the forecasting choices.

### 7.9 Other backend files

- **`backend/tests/`** holds the live-system tests and the load test. See Section 10.
- **`backend/fetch_world_state.py`** prints the simulator's current state. Add `--save` to write it to `world_state.json`.
- **Each `Dockerfile`** builds in two stages, so the final box is smaller, and runs as a normal user instead of an administrator.

### 7.10 `frontend/`

The React interface calls the gateway's `/api/...` endpoints and listens on `/ws`. The separate "ReliefTwin" page is a demo that makes no API calls in its own code.

---

## 8. Where Data Lives

### The database

```mermaid
erDiagram
    SIM_TICKS ||..o{ STATION_SNAPSHOTS : "same tick"
    SIM_TICKS ||..o{ DEPOT_SNAPSHOTS : "same tick"
    SIM_TICKS ||..o{ ROUTE_SNAPSHOTS : "same tick"
    SIM_TICKS ||..o| SIM_METRICS : "same tick"
    DECISIONS |o..o| SIM_ALLOCATIONS : "idempotency_key"
    SIM_EVENTS ||..o{ INCIDENTS : "sim_event_id"

    SIM_TICKS {
        int tick PK
        timestamptz sim_time
        boolean stale
    }
    STATION_SNAPSHOTS {
        bigint id PK
        int tick
        text station_id
        text fuel_type
        float inventory
    }
    DEPOT_SNAPSHOTS {
        bigint id PK
        int tick
        text depot_id
        text fuel_type
        float inventory
    }
    ROUTE_SNAPSHOTS {
        bigint id PK
        int tick
        text route_id
        text status
    }
    SIM_METRICS {
        int tick PK
        float service_level
    }
    DECISIONS {
        uuid decision_id PK
        text idempotency_key UK
        text status
        float quantity
        jsonb facts
        int sim_allocation_id
    }
    SIM_ALLOCATIONS {
        int id PK
        text idempotency_key UK
        text status
        float quantity
    }
    SIM_EVENTS {
        int id PK
        text type
        int start_tick
        int end_tick
    }
    INCIDENTS {
        bigint id PK
        int sim_event_id
        jsonb brief
    }
```

**Reading the diagram:**

1. One tick has many station, depot and route snapshots, and at most one metrics row.
2. A decision that was sent matches one simulator allocation through its key.
3. A crisis event can have incident reports.
4. The dotted lines matter: these links exist only by matching values. The database has **no foreign keys** (rules that enforce links).

### Every table in plain English

| Table | What it represents | Created or changed when | Deleted when |
|---|---|---|---|
| `sim_ticks` | "We looked at the world at this moment" | Every sync | Reset, or too old |
| `station_snapshots` | Fuel in each station tank | Every sync, 12 rows | Reset, or too old |
| `depot_snapshots` | Fuel in each depot | Every sync, 6 rows | Reset, or too old |
| `route_snapshots` | Whether each road is open | Every sync, 6 rows | Reset, or too old |
| `sim_metrics` | The score so far | Every sync | Reset, or too old |
| `demand_observations` | How much customers wanted and got | Slow sync | Reset |
| `supply_arrivals` | Fuel coming to the depots | Slow sync | Reset |
| `sim_events` | Crises | Every sync | Reset |
| `sim_allocations` | The simulator's delivery list | Every sync, and live messages | Reset |
| `decisions` | Our plans and what happened to them | Planning and operator actions | Never |
| `alerts` | Warnings | When trouble is noticed | Never |
| `incidents` | Written crisis reports | When a crisis starts | Never |
| `audit_log` | Who did what, and when | Important actions | Never |
| `ai_calls` | Every logged AI request: speed and success | Jev and Gemini calls | Never |
| `model_registry` | Trained model versions | After training | Never |
| `forecasts` | Meant for saved forecasts | **Nothing writes to it** | Reset |

"Too old" means more than 2,000 ticks ago. "Reset" means the simulator restarted.

### Important fields in `decisions`

- `facts`: every number behind the decision, as JSON.
- `jev`: the AI's judgment.
- `explanation`: the written text and whether it came from `GEMINI` or a `TEMPLATE`.
- `system_origin`: how it came about. `SYSTEM1_AUTO` is the normal path, `HEURISTIC_FALLBACK` used a backup, `SYSTEM2_OVERRIDE` was edited by a human or proposed by the copilot, and `OPERATOR_MANUAL` was created by hand.

### Other places data lives

| Place | What is there | Survives a restart? |
|---|---|---|
| Redis stream `fsp:events` | Recent short messages | Not guaranteed. No storage volume is set up |
| `models` Docker volume | Trained model files | Yes |
| `pgdata` Docker volume | The whole database | Yes, until you run `docker compose down -v` |
| Memory of each service | Latest state, short caches, copilot chats | No |

---

## 9. Menu of Endpoints and Public Interfaces

> **No endpoint requires a login.** The operator's name comes from the `X-Operator` header, and the server trusts whatever it says.

FastAPI also creates an interactive menu for each service. For the gateway it is at `http://localhost:8080/docs`.

### Gateway (port 8080): what the browser uses

**Reading state** (`backend/services/gateway/app/routers/state.py`)

| Endpoint | What you get |
|---|---|
| `GET /api/overview` | Current tick, score, counts and system mode |
| `GET /api/stations` | Each station's fuel, risk and time to empty |
| `GET /api/depots` | Each depot's stock and next supply |
| `GET /api/routes` | Each road's status and disruptions |
| `GET /api/supply` | Fuel coming to the depots |
| `GET /api/events` | Crises. Filter with `?status=ACTIVE` |
| `GET /api/allocations` | Deliveries. Options: `status`, `limit` |
| `GET /api/alerts` | Warnings. Options: `open_only`, `limit` |
| `POST /api/alerts/{alert_id}/ack` | Mark one warning as seen |
| `POST /api/alerts/ack-all` | Mark all as seen |
| `GET /api/incidents` | Crisis reports |
| `GET /api/forecasts` | Predictions, plus history for one pair |
| `GET /api/metrics/history` | The score over time |

**Decisions** (`routers/decisions.py`)

| Endpoint | What it does |
|---|---|
| `GET /api/decisions` | List decisions. Options: `status`, `limit` |
| `GET /api/decisions/{decision_id}` | One decision |
| `POST /api/decisions/{decision_id}/approve` | Approve, with optional changes |
| `POST /api/decisions/{decision_id}/reject` | Reject |
| `POST /api/decisions/manual` | Create your own. It waits for review unless `staged` is `false` |
| `POST /api/decisions/{decision_id}/explain` | Ask for a written explanation |
| `POST /api/whatif` | Simulate without sending |
| `POST /api/cycle/run` | Run a planning cycle. `dry_run` is `true` unless you change it |
| `GET /api/decision/status` | Mode, breakers and last cycle |

**Everything else**

| Endpoint | What it does | File |
|---|---|---|
| `POST /api/copilot/chat` | Ask the assistant | `routers/copilot.py` |
| `GET /api/health/components` | Health of ten parts | `routers/health.py` |
| `GET /api/audit` | Audit log | `routers/audit.py` |
| `GET /api/ai-calls` | AI call log and summary | `routers/audit.py` |
| `POST /api/demo/{action}` | `run`, `pause`, `step`, `reset` or `toggle` | `routers/demo.py` |
| `POST /api/demo/events` | Cause a crisis | `routers/demo.py` |
| `GET` or `POST /api/demo/faults` | List or cause connection problems | `routers/demo.py` |
| `POST /api/demo/faults/clear` | Stop those problems | `routers/demo.py` |
| `WS /ws` | Live updates | `main.py`, `ws.py` |

**Example: what if I send 5,000 L to Tongi?**

```json
POST /api/whatif
{"station_id": "station-tongi", "fuel_type": "DIESEL", "qty": 5000, "route_id": "route-gazipur-tongi"}
```

The answer looks like this (shortened, with example values):

```json
{
  "tick": 40,
  "proposals": [{"station_id": "station-tongi", "qty": 5000, "validator": "OK"}],
  "pairs": [{"station_id": "station-tongi", "fuel_type": "DIESEL",
             "stockout_risk_before": 1.0, "stockout_risk_after": 0.0,
             "t_empty_before": 14, "t_empty_after": null}],
  "note": "simulation only - nothing was dispatched"
}
```

**Example: chatting with the copilot**

```json
POST /api/copilot/chat
{"session_id": "demo", "message": "Which station is most at risk?"}
```

The answer contains `answer`, `tool_calls` (what it looked up) and `source` (`GEMINI` or `UNAVAILABLE`).

**Example: a live WebSocket message**

```json
{"type": "state.updated", "payload": {"tick": 40, "stale": false}}
```

### Internal services

All five services also have `GET /health` and `GET /metrics`.

| Service | Endpoints | File |
|---|---|---|
| ingestion (8101) | `GET /status`, `POST /sync/full` | `backend/services/ingestion/app/main.py` |
| forecast (8102) | `GET` or `POST /forecast`, `POST /train`, `GET /models` | `backend/services/forecast/app/main.py` |
| decision (8103) | `GET /status`, `POST /cycle/run` (here `dry_run` is **`false`** by default), `POST /whatif`, `GET /decisions`, `GET /decisions/{id}`, `POST /decisions/{id}/approve`, `POST /decisions/{id}/reject`, `POST /decisions/manual` | `backend/services/decision/app/main.py` |
| cognitive (8104) | `POST /explain`, `POST /incident`, `POST /copilot/chat` | `backend/services/cognitive/app/main.py` |

### The simulator (port 8000)

We did not write this one. We read `/v1/...`, create deliveries with `POST /v1/allocations`, cancel them with `POST /v1/allocations/{id}/cancel`, and listen to `/v1/stream`. Its control page is `http://localhost:8000/admin`. The full manual is in `instructions and context/`.

---

## 10. Safety, Errors, Logging and Tests

### What happens when something goes wrong?

| Problem | What the system does |
|---|---|
| Simulator answers 503 or is slow | Tries again with growing, random waits |
| Live stream breaks | Reconnects and re-reads everything. After 5 seconds it also polls |
| Data is marked stale | Raises an alert and pauses automatic approval |
| Data is malformed | Refuses it, keeps the last good data, raises an alert |
| `forecast` is down | Uses the formula |
| The MILP planner fails | Uses the rule-of-thumb planner |
| Jev is down | Uses time-to-empty for urgency and keeps going |
| Gemini is down | Uses template text. The copilot says it is unavailable |
| Redis is down | `decision` and `forecast` check the database instead |
| `decision` crashes mid-send | On restart, resends with the same key |

Errors reach API users as a status code and a `detail` message. For example, 409 with `pre-flight failed on fresh state: ROUTE_DISRUPTED`.

### Security in easy words

**What is good**
- Secrets come from `.env`, not from the code.
- Input is checked by Pydantic, and database values are passed separately from the SQL text. That blocks a common attack called SQL injection.
- PostgreSQL and Redis are reachable only from your own computer.
- The AI assistant has no tool that sends fuel directly.

**What is missing**
- There is no login. Anyone who can reach the ports can approve deliveries.
- The service ports are not limited to your own computer, so others on your network may reach them.
- Operator names in the audit log can be faked.
- Grafana can be viewed without a password.

This is reasonable for a local hackathon demo. It would not be safe on the public internet.

### Logging and monitoring

- **Logs** are JSON lines with the service name, and often the tick and decision ID.
- **Audit log** records decisions and operator actions in the database.
- **Metrics** are numbers over time, collected by Prometheus and drawn by Grafana.

### Tests

| Where | What is checked | Needs |
|---|---|---|
| `backend/shared/tests/` | Retries, breaker, SSE, risk maths, settings, database structure | Mostly nothing. Database tests need PostgreSQL |
| `backend/services/ingestion/tests/` | Syncing, stale and broken data, resets, reconnecting | Many need PostgreSQL |
| `backend/services/forecast/tests/` | Clues, models, training rules, the API | Some need PostgreSQL |
| `backend/services/decision/tests/` | Safety checks, both planners, approval rules, what-if | Nothing extra |
| `backend/services/cognitive/tests/` | The fact-checker and templates | Nothing extra |
| `backend/tests/integration/` | The real running system | The full stack |
| `backend/tests/load/locustfile.py` | Behaviour with many users | The full stack and Locust |

For most test files, this summary comes from the test names and setup code, not from studying every line.

Tests that need a database are skipped unless you set `TEST_DATABASE_URL`.

> **Warning:** some of these tests **erase the whole database** they are pointed at, and the live tests reset the simulator. Never point them at data you want to keep.

**What looks untested:** the gateway, the executor and crash recovery, cancelling, most of `detect.py`, the full decision cycle, the copilot, and the frontend. "Untested" means no automated test was found, not that it is broken.

### Quirks and possible bugs worth knowing

These came from reading the code. They have not been confirmed by running it.

1. **A long simulator outage can reject a delivery.** Comments in `executor.py` say that after repeated 503s a decision stays `COMMITTING` and is retried. But `SimClient` reports a final 503 as `SimAPIError`, and the executor turns that into `SIM_REJECTED`. Only timeouts and lost connections stay `COMMITTING`. A later cycle can plan a new delivery.
2. **`AUTONOMOUS_DISPATCH=false` does not fully stop automatic sending.** It holds new plans for review, but the waiting-time rule still approves them. Set `STAGED_AUTO_APPROVE_AFTER_TICKS=0` as well.
3. **Copilot proposals can be sent without a human.** The documents say a human must approve them. The same waiting-time rule applies to them too.
4. **`COVER_TICKS` does nothing.** The planner uses a fixed value of 32 in `planner/context.py`.
5. **`ROUTE_CAP_MODE=per_allocation` looks unfinished.** A comment says large amounts are split into several deliveries, but no code does that. They are cut to one delivery's size.
6. **The demand check miscounts one tick.** `verify_demand_generator.py` leaves a spike's last tick in its "normal" data. That probably explains why the report calls Tongi "a little noisier than documented".
7. **The default Gemini model may be retired.** `docs/DECISIONS.md` says `gemini-2.0-flash` returns "not found". The startup check then tries other models.
8. **Some leftovers are unused:** the `forecasts` table, the statuses `PROPOSED` and `SUPERSEDED` as saved values, the token columns in `ai_calls`, and a few helper functions such as `recent_alert_keys`.
9. **Port numbers differ between documents.** `docs/ARCHITECTURE.md` lists ports 18101–18104. Without changes in `.env`, Compose uses 8101–8104.

---

## 11. Your Beginner Reading Path and How to Run It

### Start here: the first 5 files

1. **`docker-compose.yml`**: see all the parts and how they connect.
2. **`backend/shared/fsp_shared/world_constants.py`**: meet the depots, stations and roads.
3. **`backend/services/ingestion/app/sync.py`**: see how the world gets into the database. Focus on `_do_tick_sync`.
4. **`backend/services/decision/app/loop.py`**: the heart of the project. Read `_cycle` next to Flow 3.
5. **`backend/services/decision/app/triage/policy.py`**: short and clear. It decides what is approved.

Next, try `validator.py`, `planner/heuristic.py` (easier than `milp.py`) and `backend/services/decision/tests/test_core.py`. Tests are great teachers, because each one is a small example.

### Run it with Docker

> These commands were checked against the project's configuration files, but **not run** for this guide. They are written for Windows PowerShell.

You need Docker Desktop, and internet access for the first build. Run everything from the repository root.

**1. Create your settings file**

```powershell
Copy-Item .env.example .env
```

Open `.env` and change the two passwords. Change the password inside `DATABASE_URL` too, so it matches. You can leave both AI keys empty.

**2. Build and start everything**

```powershell
docker compose up -d --build
```

`-d` means "in the background" and `--build` means "build the boxes first".

**3. Check that everything is running**

```powershell
docker compose ps
```

**4. Start pretend time**

```powershell
Invoke-RestMethod -Method Post http://localhost:8000/admin/run
```

**5. Look around**

| Page | Address |
|---|---|
| Operator screen | http://localhost:3000 |
| Gateway API menu | http://localhost:8080/docs |
| Simulator controls | http://localhost:8000/admin |
| Grafana | http://localhost:3001 |
| Prometheus | http://localhost:9090 |

**Useful commands**

| Command | What it does |
|---|---|
| `docker compose logs -f decision-svc` | Watch the manager think. Press Ctrl+C to stop watching |
| `docker compose down` | Stop everything, keep the data |
| `docker compose down -v` | Stop everything and **delete all data** |

**If a port is refused on Windows:** some systems reserve ports 8081–8180. Add lines such as `INGESTION_HOST_PORT=18101` to `.env`, as the comments at the end of `.env.example` explain.

### Run a small set of tests

The decision tests need no database. You need Python 3.12 or newer. Run these one at a time:

```powershell
cd backend
```

```powershell
python -m venv .venv
```

```powershell
.venv\Scripts\Activate.ps1
```

```powershell
pip install -c constraints.txt -e "./shared[dev]" -e "./services/decision[dev]"
```

```powershell
cd services/decision
```

```powershell
python -m pytest
```

These create a private Python environment, install the shared toolbox and the decision service, then run its tests.

**Tip:** test one service at a time, each in its own environment. All five services name their code folder `app`, so installing several together makes them clash.

### Three safe first experiments

1. Set `SIMULATION_SPEED=1` in `.env`, run `docker compose up -d` again, then start pretend time again (step 4), because the simulator restarts paused. Watch the system in slow motion.
2. Use the what-if endpoint. It never sends anything.
3. Cause a `route_disruption` for `route-gazipur-tongi` from the simulator page. Then look for the "NO ALTERNATE PATH" alert.

---

## 12. Master Glossary

| Term | Simple meaning |
|---|---|
| **Alembic** | The tool that applies database structure changes |
| **Alert** | A warning saved for the operator |
| **Allocation** | One fuel delivery order in the simulator |
| **Alpha** | A dial for how cautious a ridge model is |
| **API** | The set of requests a program accepts |
| **Async** | Doing other work while waiting for something slow |
| **Audit log** | A permanent record of who did what |
| **Backfill** | Loading older history that was missed |
| **Backoff** | Waiting longer after each failed try |
| **Baseline** | A simple prediction used for comparison or as a backup |
| **BFF** | Backend-for-frontend: one server made for the screen |
| **Burn rate** | How fast fuel is being used, in litres per hour |
| **cAdvisor** | A tool that measures each container's CPU and memory |
| **CBC** | The program that solves the planning maths |
| **CI** | Automatic building and testing after each code change |
| **Circuit breaker** | A switch that stops calls to something that keeps failing |
| **Container** | A sealed box holding a program and all it needs |
| **Copilot** | The AI assistant that answers operator questions |
| **CORS** | A browser rule about which websites may call an API |
| **Cycle** | One full round of planning |
| **Decision** | One planned delivery, with its reasons and status |
| **Degraded** | Working, but not at full quality |
| **Demand** | How much fuel customers want |
| **Depot** | A large fuel warehouse |
| **Derate** | To lower a limit on purpose |
| **Dispatch** | To send a delivery |
| **Docker Compose** | A tool that starts many containers together |
| **Dry run** | A rehearsal that changes nothing |
| **Endpoint** | One address in an API |
| **Environment variable** | A setting given to a program from outside |
| **Event** | A crisis in the simulator, such as a closed road |
| **Event bus** | A shared channel for short messages |
| **EWMA** | An average that gives recent values more weight |
| **Facts** | The calculated numbers behind a decision |
| **Fallback** | The plan B when something fails |
| **FastAPI** | The Python library used to build the APIs |
| **Fault** | A connection problem caused on purpose for testing |
| **Feature** | One clue given to a prediction model |
| **Foreign key** | A database rule that enforces a link between tables |
| **Gate** | The rule that approves a plan or holds it |
| **Gemini** | Google's text-writing AI |
| **Grafana** | A tool that draws charts from metrics |
| **Grounding** | Checking AI text against known facts |
| **Heuristic** | A simple rule of thumb |
| **Horizon** | How far ahead we look |
| **Idempotency key** | A unique ID that makes sending twice safe |
| **In flight** | Ordered but not yet arrived |
| **Incident** | A written report about a crisis |
| **Ingestion** | Bringing outside data into the system |
| **Inventory** | The amount of fuel in stock |
| **Jev** | An outside AI service for quick, structured judgments |
| **Jitter** | A random extra wait that avoids crowds |
| **JSON** | A common text format for data |
| **LangChain** | A library for building with text AIs |
| **LLM** | An AI that reads and writes text |
| **Locust** | A tool that pretends to be many users |
| **MAE** | The average size of prediction mistakes |
| **Metric** | A measured number tracked over time |
| **Microservice** | A small program with one clear job |
| **Migration** | A script that changes the database structure |
| **MILP** | Maths that finds the best plan within strict rules |
| **Mode** | The health of decision-making: NORMAL, DEGRADED or FALLBACK |
| **Noul** | Jev's name for a yes-or-no answer given as a probability |
| **Operator** | The person watching and controlling the system |
| **Origin** | How a decision came about |
| **Pair** | One station combined with one fuel |
| **Polling** | Asking again and again for news |
| **PostgreSQL** | The database that stores everything |
| **Pre-flight** | The safety check just before sending |
| **Prometheus** | A tool that collects metrics |
| **Pydantic** | A Python library that checks data |
| **Reconciler** | A background job that finishes half-done deliveries |
| **Redis** | A fast store, used here for messages |
| **Reserved** | Set aside for a plan that has not been sent yet |
| **REST** | A common style for web APIs |
| **Ridge regression** | A simple, cautious prediction method |
| **Router** | A file that groups related endpoints |
| **Schema** | The agreed shape of data or tables |
| **Service level** | The share of wanted fuel that was served |
| **Sigma (σ)** | How uncertain a prediction is |
| **Simulator** | The pretend fuel world |
| **Snapshot** | A saved picture of one moment |
| **SSE** | A one-way stream of news from a server |
| **Staged** | Waiting for review |
| **Stale** | Possibly out of date |
| **Stockout** | Running out of fuel |
| **System 1 / System 2** | This project's names for quick AI judgment (Jev) and slower AI writing (Gemini) |
| **Tick** | One step of pretend time, 15 minutes by default |
| **Triage** | Quickly judging how urgent something is |
| **TTL** | How long something is kept before it expires |
| **Ullage** | The empty space left in a tank |
| **Upsert** | Insert a row, or update it if it already exists |
| **Uvicorn** | The program that runs a FastAPI app |
| **Validator** | The code that checks a plan against the rules |
| **Volume** | Docker storage that survives restarts |
| **WebSocket** | A two-way live connection to the browser |
| **What-if** | A simulated answer to "what would happen if...?" |

---

**You made it!** The one idea to remember is this: *watch the world, write it down, predict, plan, check, then act, and always have a plan B.* Every file in this project serves one of those steps.
