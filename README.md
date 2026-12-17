# KitchenSync — Quick-Commerce Storefront & Stateful Agentic Meal Prep AI

**KitchenSync** is a full-stack Indian 10-minute quick-commerce grocery application integrated with a **LangGraph + Groq multi-agent meal prep planner**, a **deterministic INR pricing & SKU pack-rounding engine**, and a closed-loop **Order-to-Pantry Ledger & Surplus Rescue System**.

Instead of treating AI meal planning as disconnected chat text, KitchenSync connects **generative culinary reasoning** directly to **live cart state, retail pack inventory, pantry expiry tracking, and real-time SSE execution visibility**.

---

## Key Engineering Highlights

| Area | What Was Built & Why It Matters |
| :--- | :--- |
| **Neuro-Symbolic Agent Pipeline** | Separates creative culinary planning (`MenuArchitect`, `RecipePrepAgent`, `BudgetRefiner`, `BatchPrepStrategist`, `MealSwapper` via `ChatGroq`) from deterministic financial, unit, and inventory math (`CostAuditor`, `pricing_tools.py`, `pantry_ledger.py`, `cart_matcher.py`) so the LLM never hallucinates INR totals or pack quantities. |
| **Bounded Self-Correction Loop** | `cost_auditor` audits `net_checkout_cost_inr` against the user's INR budget; if over budget, a conditional `LangGraph` edge routes to `budget_refiner` (up to `max_budget_retries = 3`) to swap the top 5 costliest dishes and re-audit automatically. |
| **Concurrent Day Generation** | `recipe_prep_agent` fans out per-day recipe scaling and step-by-step instructions concurrently using `asyncio.gather` gated by `asyncio.Semaphore(4)` to reduce end-to-end plan latency. |
| **Resilient Structured Outputs** | `invoke_structured` (`app/agents/llm.py`) combines Groq `json_mode` + Pydantic v2 schema validation with fallback markdown-fence extraction (`extract_json_block`) and error-feedback retries (`last_error` injected into follow-up prompts). |
| **Live SSE Agent Observability** | `POST /api/plans/generate` streams `node_started`, `node_completed`, `budget_audit`, `plan_completed`, and `error` events over `text/event-stream` (`AgentTimeline.tsx`). |
| **Closed-Loop Pantry & Waste Rescue** | Checkout auto-credits `pantry_inventory` with category shelf-life heuristics (`3–180` days). `pantry_inspector` flags perishables expiring within `72` hours for Day 1–2 rescue, and `Mark Cooked` executes idempotent stock deductions via `cooked_meals`. |
| **Testability via Dependency Injection** | `build_planner_graph(llm_factory=..., pantry_loader=...)` decouples LLM and DB I/O, enabling deterministic unit & integration testing of graph routing, malformed JSON recovery, and pantry diffs (`13` passing backend `pytest` cases without live API calls). |

---

## System & Multi-Agent Architecture

### 1. Closed-Loop Application Flow

```mermaid
flowchart LR
    UI["Next.js 15 Storefront & Planner UI"] -- "Cart / Pantry Items (preferred_ingredients)" --> API["FastAPI REST + SSE"]
    API --> Graph["LangGraph Multi-Agent Pipeline"]
    Graph -- "Reads expiring (<=72h) & staple stock" --> PantryDB[("SQLite: pantry_inventory")]
    Graph -- "Matches canonical names -> INR rates" --> PriceData["99 Curated INR Prices + Fallbacks"]
    API -- "1-Click Cart Match & Pack Rounding" --> CartEngine["cart_matcher.py (99 Retail SKUs)"]
    CartEngine -- "Checkout credits shelf-life stock" --> PantryDB
    UI -- "Mark Cooked (idempotent per plan/meal)" --> PantryDB
```

### 2. LangGraph Meal-Prep Pipeline (`backend/app/agents/graph.py`)

```mermaid
flowchart TD
    Start(["MealPlanRequest + Home Pantry"]) --> PantryInspector
    PantryInspector["1. pantry_inspector (Tool)<br/>Partitions <=72h expiring items & staples"] --> MenuArchitect
    MenuArchitect["2. menu_architect (Groq)<br/>Designs regional outline prioritizing pantry & cart items"] --> RecipePrep
    RecipePrep["3. recipe_prep_agent (Groq + Semaphore(4))<br/>Concurrent per-day scaling & 4–6 prep steps"] --> CostAuditor
    CostAuditor["4. cost_auditor (Deterministic)<br/>Unit normalization, INR pricing & pantry diff"] --> Check{"net_checkout_cost_inr <= budget_inr?"}
    Check -- "No & retry_count < max_retries (3)" --> BudgetRefiner["5. budget_refiner (Groq)<br/>Replaces 1–3 costliest meals"]
    BudgetRefiner --> CostAuditor
    Check -- "Yes or max retries reached" --> BatchPrep["6. batch_prep_strategist (Groq)<br/>Make-ahead prep & fridge/freezer storage guide"]
    BatchPrep --> End(["Persist MealPlanResponse in SQLite & emit SSE"])
```

---

## Implemented Features

### 1. Quick-Commerce Grocery Storefront (Blinkit-Inspired UI)
- **99 Seeded Retail SKUs & Local Photography**: Covers `produce`, `protein`, `dairy`, `grains`, `spices_oils`, and `pantry` with brand names, retail pack labels (`500 g`, `1 kg`, `500 ml`, `6 pieces`, `1 bunch`), MRP vs. selling price discounts, and `86` local assets (`6` category tiles, `67` product packshots, and `13` regional dish photos under `frontend/public/images/`).
- **Aisle Shelves & Search**: Horizontal scrollable aisle shelves, `see all` category filtering, instant search across product names, canonical ingredients, and brands, plus bundled `@fontsource/nunito` typography paired with the `"Okra"` quick-commerce font stack.
- **Persistent Cart & 1-Click Checkout**: SQLite-backed cart (`cart_items`) with `+ ADD` / `- qty +` steppers, MRP savings breakdown, 1-click order placement (`10 mins` ETA), and recent order history.

### 2. Agentic Regional Meal Prep Planner
- **Planning Controls**:
  - Total budget in **INR ₹** (with quick presets)
  - Duration (`1–30` days), household size (`1–20` people), and meals per day (`1–5` slots)
  - Dietary mode: `Pure Veg` (`veg`) or `Non-Veg Included` (`non_veg`)
  - Cuisine style: `North Indian` (`north_indian`) or `South Indian` (`south_indian`, including Kerala, Tamil, Karnataka & Andhra staples)
- **Per-Meal & Plan Controls**:
  - Day tabs, **Recipe** slide-over drawer with per-ingredient retail pack steppers and step-by-step instructions
  - Single-meal **Swap** (`swap_single_meal` agent) with optional natural-language preference notes, re-auditing the entire grocery list and pantry savings
  - Batch Prep & Storage guide and saved plan history (plus an out-of-the-box sample South Indian plan in `frontend/src/lib/defaultPlan.ts`)

### 3. Bidirectional Store ↔ Meal Planner Integration
- **Planner → Cart**: `match_ingredients_to_skus` resolves free-text recipe ingredients via longest-match alias indexing (`_ALIAS_INDEX`), converts culinary units (`cup`, `tbsp`, `tsp`, `pinch`, `pcs`, `bunch`, `g`, `kg`, `ml`, `l`) into SKU pack units, and rounds up cleanly to whole retail packs.
- **Cart / Pantry → Planner**: **Plan meals with these items** inside `CartDrawer` and `PantryDrawer` injects selected items into `MealPlanRequest.preferred_ingredients` so `MenuArchitect` builds dishes around what you already want or own.

### 4. Order-to-Pantry Ledger & Zero-Waste Consumption
- **Auto-Credit on Checkout**: Confirmed orders convert pack sizes into clean pantry units (`g`, `ml`, `pcs`, `bunch`) and insert/increment `pantry_inventory` with estimated expiry windows:
  - `3` days: fresh meat & seafood (`chicken`, `fish`, `prawns`, `mutton`)
  - `5` days: short-life produce & fresh dairy (`curry leaves`, `spinach`, `tomato`, `milk`, `curd`, `idli dosa batter`, `bread`, etc.)
  - `7` days: `paneer`, `tofu`
  - `14` days: `eggs` & longer-life produce (`onion`, `potato`, `carrot`, etc.)
  - `30` days: other dairy staples; `180` days: grains, spices, oils & dry pantry
- **Pantry Diff & Net Checkout Budget**: `compute_pantry_diff` compares consolidated plan groceries against live kitchen stock, calculates INR savings (`estimated_savings_inr`), and powers **Order Missing** / **Skip Owned Items** in `GroceryListPanel.tsx`.
- **Idempotent Consumption Tracking**: Clicking **Mark Cooked** writes `(plan_id, meal_id)` to `cooked_meals`, deducts scaled recipe quantities from `pantry_inventory`, and warns on items expiring within `72` hours.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Agent Orchestration & LLM** | `LangGraph` (`>=0.2.50`), `langchain-groq` (`>=0.2.1`), `langchain-core` (`>=0.3.15`), Groq `llama-3.3-70b-versatile` (configurable via `GROQ_MODEL`) |
| **Backend API & Validation** | `FastAPI` (`>=0.115.0`), `Uvicorn`, `Pydantic v2` (`>=2.9.0`), `pydantic-settings` (`>=2.6.0`), Server-Sent Events (`StreamingResponse`) |
| **Persistence** | `SQLite` via `aiosqlite` (`>=0.20.0`) with repository pattern (`PlanRepository`, `StoreRepository`, `PantryRepository`) |
| **Frontend** | `Next.js` (`^15.1.6`, App Router), `React` (`^19.0.0`), `TypeScript` (`^5.7.2`), `Tailwind CSS v4` (`^4.0.0`), `lucide-react`, `@fontsource/nunito` |
| **Testing & Tooling** | `pytest`, `pytest-asyncio`, `httpx`, `tsc`, `next lint` (ESLint 9) |

---

## Repository Structure

```text
Food_planner/
├── backend/
│   ├── .env.example
│   ├── pyproject.toml
│   ├── requirements.txt
│   ├── app/
│   │   ├── main.py                      # FastAPI entry point, CORS & lifespan DB init
│   │   ├── config.py                    # pydantic-settings configuration
│   │   ├── agents/
│   │   │   ├── __init__.py
│   │   │   ├── state.py                 # LangGraph PlannerState TypedDict
│   │   │   ├── prompts.py               # Regional cuisine & agent system prompts
│   │   │   ├── llm.py                   # ChatGroq factory, json_mode & retry parser
│   │   │   ├── pantry_inspector.py      # Pantry expiry & staple inspection node
│   │   │   ├── menu_architect.py        # Regional menu outline agent node
│   │   │   ├── recipe_prep_agent.py     # Concurrent per-day Recipe & Prep node
│   │   │   ├── cost_auditor.py          # Deterministic cost & pantry audit node
│   │   │   ├── budget_refiner.py        # Conditional over-budget meal swap node
│   │   │   ├── batch_prep_strategist.py # Make-ahead batch prep & storage node
│   │   │   ├── meal_swapper.py          # Single-meal swap agent + re-audit
│   │   │   └── graph.py                 # StateGraph wiring & SSE event emitter
│   │   ├── api/
│   │   │   ├── routes.py                # Meal planner, health & SSE endpoints
│   │   │   └── store_routes.py          # Quick store, cart, checkout & pantry APIs
│   │   ├── data/
│   │   │   ├── ingredient_prices.py     # 99 curated INR baseline prices & aliases
│   │   │   └── catalog_seed.py          # 99 seeded retail SKUs & image paths
│   │   ├── db/
│   │   │   ├── database.py              # Async SQLite DDL & idempotent SKU seeding
│   │   │   └── repository.py            # PlanRepository, StoreRepository, PantryRepository
│   │   ├── models/
│   │   │   └── schemas.py               # Pydantic v2 domain, store & pantry schemas
│   │   └── tools/
│   │       ├── pricing_tools.py         # Alias index, unit conversion & plan cost audit
│   │       ├── cart_matcher.py          # Ingredient-to-SKU pack rounding logic
│   │       └── pantry_ledger.py         # Pantry diff, expiry triage & consumption helpers
│   └── tests/
│       ├── test_agent_graph.py          # Graph loop, swap & JSON retry recovery tests
│       ├── test_api.py                  # FastAPI health & meal plan CRUD flow tests
│       ├── test_pantry_ledger.py        # Unit conversion, shelf-life & pantry diff tests
│       ├── test_pricing_tools.py        # Alias matching, pricing & over-budget audit tests
│       └── test_store_and_cart.py       # Catalog seed, pack rounding & checkout flow tests
└── frontend/
    ├── next.config.ts                   # Isolated dev (.next) & build (.next-build) dirs
    ├── package.json
    ├── public/images/
    │   ├── categories/                  # 6 aisle category tiles
    │   ├── dishes/                      # 13 regional dish photos
    │   └── products/                    # 67 product packshots
    └── src/
        ├── app/
        │   ├── globals.css              # Tailwind v4 & Okra/Nunito font theme
        │   ├── layout.tsx               # Root layout bundling @fontsource/nunito weights
        │   ├── not-found.tsx
        │   └── page.tsx                 # Unified Storefront, Planner, Cart & Pantry state
        ├── components/
        │   ├── StoreHeader.tsx          # Quick-commerce header, search, mode switch & cart pill
        │   ├── StorefrontView.tsx       # Banner, category tiles, aisle shelves & SKU cards
        │   ├── CartDrawer.tsx           # Slide-over cart, MRP savings & 1-click checkout
        │   ├── PantryDrawer.tsx         # Live pantry stock, manual upsert & expiry pills
        │   ├── MealPlannerWorkspace.tsx # Unified planner studio, tabs & summary metrics
        │   ├── PlannerForm.tsx          # Meal constraints, pantry toggle & cart chips
        │   ├── AgentTimeline.tsx        # Real-time LangGraph SSE stage indicator
        │   ├── MealPlanView.tsx         # Day tabs, dish cards, Swap & Mark Cooked
        │   ├── RecipeDrawer.tsx         # Scaled ingredients with cart steppers & prep steps
        │   ├── GroceryListPanel.tsx     # Pantry diff, owned-item skips & shoppable grid
        │   ├── BatchPrepGuide.tsx       # Make-ahead prep & storage schedule
        │   └── SavedPlansSidebar.tsx    # Saved plans strip
        ├── lib/
        │   ├── api.ts                   # SSE stream parser & REST client
        │   ├── defaultPlan.ts           # Preloaded 3-day South Indian sample plan
        │   ├── dishImage.ts             # Keyword-to-dish photo resolver
        │   └── skuMatch.ts              # Client-side ingredient-to-SKU lookup
        └── types/
            └── mealPlan.ts              # TypeScript contracts mirroring Pydantic schemas
```

---

## Database Schema (`SQLite` — `meal_planner.db`)

| Table | Purpose |
| :--- | :--- |
| `meal_plans` | Stores generated `MealPlanResponse` payloads (`plan_id`, `cuisine_style`, `diet_type`, `budget_inr`, `budget_status`, `plan_json`) |
| `products` | Seeded 99-SKU grocery catalog (`sku_id`, `canonical_ingredient`, `category`, `pack_size`, `pack_unit`, `mrp_inr`, `price_inr`, `image_url`) |
| `cart_items` | Active shopping cart quantities keyed by `sku_id` |
| `orders` | Confirmed 1-click orders (`order_id`, `total_inr`, `total_savings_inr`, `eta_mins`, `order_json`) |
| `pantry_inventory` | Live kitchen stock (`canonical_ingredient`, `remaining_qty`, `unit`, `source`, `estimated_expiry_at`) |
| `cooked_meals` | Idempotent `(plan_id, meal_id)` ledger preventing duplicate pantry deductions |

---

## API & SSE Contract

### Meal Planner Endpoints (`/api`)
- `GET /api/health` — Returns backend status, `groq_configured`, and active `model`
- `POST /api/plans/generate` — Streams `text/event-stream` (`data: <json>\n\n`) from `stream_meal_plan` and persists completed plans. Event types:
  - `node_started`: `{ event, node, message }`
  - `node_completed`: `{ event, node, message }`
  - `budget_audit`: `{ event, total_cost_inr, pantry_savings_inr, net_checkout_cost_inr, budget_inr, budget_delta_inr, within_budget, retry_count, message }`
  - `plan_completed`: `{ event, plan }` (full `MealPlanResponse`)
  - `error`: `{ event, message }`
- `GET /api/plans` — List saved plan summaries
- `GET /api/plans/{plan_id}` — Retrieve a saved meal plan
- `POST /api/plans/{plan_id}/swap-meal` — Swap a single meal and recompute grocery totals & pantry savings
- `DELETE /api/plans/{plan_id}` — Delete a saved meal plan

### Quick Commerce, Cart & Pantry Endpoints (`/api/store`)
- `GET /api/store/products?category=&search=` — Filter/search the 99 seeded retail SKUs
- `GET /api/store/cart` — Retrieve active cart items, subtotal, MRP total, and total savings
- `POST /api/store/cart/items` — Set SKU quantity (`quantity: 0` removes item)
- `DELETE /api/store/cart/items/{sku_id}` / `DELETE /api/store/cart` — Remove single item or clear cart
- `POST /api/store/cart/match-ingredients` — Convert ingredient quantities into rounded retail packs and optionally add to cart
- `POST /api/store/checkout` — Confirm 1-click order (`eta_mins: 10`), clear cart, and auto-credit `pantry_inventory`
- `GET /api/store/orders` — List recent confirmed orders
- `GET /api/store/pantry` — List live home pantry stock
- `POST /api/store/pantry/items` / `DELETE /api/store/pantry/items/{canonical_ingredient}` — Add/update or delete pantry stock
- `POST /api/store/pantry/diff` — Compare a grocery list against pantry stock and return net quantities & INR savings
- `GET /api/store/pantry/cooked/{plan_id}` — List meal IDs already marked cooked for a plan
- `POST /api/store/pantry/consume-meal` — Idempotently mark a meal cooked, deduct pantry ingredients, and return expiry alerts

---

## Local Setup & Run

### 1. Backend (`FastAPI + LangGraph + Groq`)

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
# Add your GROQ_API_KEY in backend\.env
uvicorn app.main:app --reload --port 8000
```

Environment variables (`backend/.env`):

```env
GROQ_API_KEY=your_groq_api_key_here
GROQ_MODEL=llama-3.3-70b-versatile
DATABASE_URL=./meal_planner.db
CORS_ORIGINS=http://localhost:3000
```

### 2. Frontend (`Next.js 15`)

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:3000` (optional API base override: `NEXT_PUBLIC_API_URL`, defaults to `http://localhost:8000`).

---

## Verification & Quality Checks

### Backend (`backend/`)
```powershell
# Run full deterministic test suite (pricing, pantry ledger, store/cart, API & LangGraph graph loop)
.\.venv\Scripts\pytest.exe -v
```
Verified test modules (`13` tests):
- `tests/test_agent_graph.py` — Budget refinement retry loop, single-meal swap, and malformed JSON recovery
- `tests/test_api.py` — Health check and saved plan CRUD endpoints
- `tests/test_pantry_ledger.py` — Unit conversions, category shelf-life heuristics, pantry diff, and expiry triage
- `tests/test_pricing_tools.py` — Longest-match alias resolution, culinary unit conversion, fallback pricing, and over-budget detection
- `tests/test_store_and_cart.py` — 99-SKU seed catalog, pack-size rounding, cart/checkout flow, and cart-preferred planning inputs

### Frontend (`frontend/`)
```powershell
npx tsc --noEmit
npm run lint
npm run build
```
