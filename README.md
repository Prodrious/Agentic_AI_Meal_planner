# RasoiDash — Quick Commerce Grocery Store & Agentic Indian Meal Prep Planner

**RasoiDash** is a full-stack 10-minute Indian quick-commerce grocery storefront integrated with a stateful **LangGraph + Groq** multi-agent meal prep planner, a **Home Pantry Ledger**, and a **Zero-Waste Consumption & Rescue System**.

Built with **FastAPI**, **LangGraph**, **Groq**, **SQLite (`aiosqlite`)**, **Next.js 15 (App Router)**, **TypeScript**, and **Tailwind CSS v4**.

---

## Implemented Features

### 1. Quick Commerce Grocery Storefront (Blinkit-Style UI)
- **99 Retail SKUs & Dedicated Studio Photography**: Seeded Indian grocery catalog covering `produce`, `protein`, `dairy`, `grains`, `spices_oils`, and `pantry` with brand titles, retail pack sizes (`500 g`, `1 kg`, `500 ml`, `6 pieces`, `1 bunch`), MRP vs. selling price discounts, and `64` unique local product/category images under `frontend/public/images/`.
- **Aisle Shelves & Live Filtering**: Horizontal scrollable aisle shelves with `see all`, 6 category photo tiles, and live search across product names, canonical ingredients, and brands.
- **Persistent Cart & 1-Click Checkout**: SQLite-backed cart with `+ ADD` / `- qty +` steppers, MRP savings breakdown, 1-click instant order confirmation (`10 mins` ETA), and recent order history.

### 2. Agentic AI Meal Prep Planner (LangGraph + Groq)
- **Configurable Inputs**:
  - Total budget in **INR ₹** (with quick presets)
  - **Custom days** (`1–30` days)
  - **Household size** (`1–20` people, ingredients scale automatically)
  - **Meals per day** (`1–5` slots)
  - **Dietary preference**: `Pure Veg` or `Non-Veg Included`
  - **Regional Cuisine Style**: `Kerala`, `North Indian`, or `South Indian`
- **Stateful Multi-Agent Pipeline** streamed live over Server-Sent Events (`SSE`):
  1. **`pantry_inspector`**: Reads `pantry_inventory` and separates urgent items expiring within `72` hours from shelf-stable staples.
  2. **`menu_architect`**: Designs a varied, regional menu outline prioritizing cart/pantry items and expiring ingredients on Day 1–2.
  3. **`recipe_prep_agent`**: Runs concurrent per-day Groq structured JSON calls (`asyncio.gather`) to generate scaled ingredient lists and step-by-step preparation instructions (`How to Prepare`).
  4. **`cost_auditor`**: Deterministically normalizes units (`g`/`kg`, `ml`/`l`, `tbsp`/`tsp`/`cup`, `pcs`, `bunch`), aggregates groceries, prices items via `CURATED_PRICES`, and computes gross vs. net out-of-pocket cost.
  5. **`budget_refiner`**: Autonomous conditional retry loop (up to `3` iterations) that replaces the costliest dishes with budget-friendly regional alternatives if net spend exceeds your budget.
  6. **`batch_prep_strategist`**: Creates make-ahead prep schedules with fridge/freezer storage methods and shelf life.
- **Interactive Plan Controls**: Day tabs, **Recipe** slide-over drawer with per-ingredient cart steppers, single-meal **Swap** with optional preference notes, and SQLite plan history.

### 3. Two-Way Store ↔ Meal Planner Integration
- **Meal Planner → Cart**:
  - **Add All Groceries to Cart** / **Order Missing** (skips items checked off as owned in your kitchen and uses net remaining quantities when partially covered by pantry).
  - **`+ Cart` on Meal Cards & Recipe Drawer**: Converts recipe quantities to retail pack sizes via `match_ingredients_to_skus` (rounding up cleanly to whole packs).
- **Cart / Pantry → Meal Planner**:
  - **Plan meals with these items** inside both `CartDrawer` and `PantryDrawer` sends those ingredients into `MenuArchitect` (`preferred_ingredients`).

### 4. Order-to-Pantry Ledger & Consumption Agent
- **Auto-Credit on Checkout**: Every confirmed order automatically credits purchased pack quantities into SQLite `pantry_inventory` with category-based shelf-life estimates (`3` days for fresh meat/fish, `5` days for leafy produce/dairy, `14–180` days for staples).
- **Consumption Tracking (`Mark Cooked`)**: Clicking **Mark Cooked** on a meal card records `(plan_id, meal_id)` in `cooked_meals`, deducts scaled recipe quantities from `pantry_inventory`, and surfaces low-stock / use-soon alerts.
- **Pantry Diff & Rescue Audit**: **Shoppable Grocery List** displays `In pantry` indicators and a 1-click **Skip Owned Items** button showing estimated INR savings; **Use Home Pantry** lets the LangGraph pipeline deduct pantry savings when validating your budget.

---

## Multi-Agent Workflow

```mermaid
flowchart TD
    Start(["MealPlanRequest + Home Pantry"]) --> PantryInspector
    PantryInspector["1. Pantry Inspector<br/>Flags expiring (<=72h) & surplus items"] --> MenuArchitect
    MenuArchitect["2. Menu Architect (Groq)<br/>Designs regional menu using pantry & cart items"] --> RecipePrep
    RecipePrep["3. Recipe & Prep Agent (Groq)<br/>Concurrent per-day scaling & prep steps"] --> CostAuditor
    CostAuditor["4. Cost & Budget Auditor (Tools)<br/>Prices in INR + deducts pantry savings"] --> Check{"Net Cost <= Budget?"}
    Check -- "No (retries < 3)" --> BudgetRefiner["5. Budget Refiner (Groq)<br/>Swaps costliest meals"]
    BudgetRefiner --> CostAuditor
    Check -- "Yes (or max retries)" --> BatchPrep["6. Batch Prep Strategist (Groq)<br/>Make-ahead & storage guide"]
    BatchPrep --> End(["Persist to SQLite & Stream SSE"])
```

---

## Project Structure

```text
Food_planner/
├── backend/
│   ├── .env.example
│   ├── pyproject.toml
│   ├── requirements.txt
│   ├── app/
│   │   ├── main.py                      # FastAPI app, CORS & lifespan DB init
│   │   ├── config.py                    # Settings via pydantic-settings
│   │   ├── agents/
│   │   │   ├── __init__.py
│   │   │   ├── state.py                 # LangGraph PlannerState TypedDict
│   │   │   ├── prompts.py               # Regional cuisine & agent system prompts
│   │   │   ├── llm.py                   # Groq factory, json_mode & retry parser
│   │   │   ├── pantry_inspector.py      # PantryInspector agent node
│   │   │   ├── menu_architect.py        # MenuArchitect agent node
│   │   │   ├── recipe_prep_agent.py     # Concurrent per-day RecipePrep agent node
│   │   │   ├── cost_auditor.py          # CostAuditor node & pantry-diff helper
│   │   │   ├── budget_refiner.py        # BudgetRefiner agent node
│   │   │   ├── batch_prep_strategist.py # BatchPrepStrategist agent node
│   │   │   ├── meal_swapper.py          # Single-meal swap agent
│   │   │   └── graph.py                 # LangGraph wiring & SSE streaming
│   │   ├── api/
│   │   │   ├── routes.py                # Meal planner & health endpoints
│   │   │   └── store_routes.py          # Store, cart, checkout & pantry endpoints
│   │   ├── data/
│   │   │   ├── ingredient_prices.py     # Curated Indian INR baseline prices & aliases
│   │   │   └── catalog_seed.py          # Retail SKU generator & image mappings
│   │   ├── db/
│   │   │   ├── database.py              # SQLite schema & SKU seeding
│   │   │   └── repository.py            # PlanRepository, StoreRepository, PantryRepository
│   │   ├── models/
│   │   │   └── schemas.py               # Pydantic v2 schemas
│   │   └── tools/
│   │       ├── pricing_tools.py         # Unit conversion, pricing & plan audit
│   │       ├── cart_matcher.py          # Ingredient-to-SKU pack rounding
│   │       └── pantry_ledger.py         # Pantry diff, inspection & consumption summary
│   └── tests/
│       ├── test_pricing_tools.py
│       ├── test_pantry_ledger.py
│       ├── test_store_and_cart.py
│       ├── test_agent_graph.py
│       └── test_api.py
└── frontend/
    ├── next.config.ts                   # Isolated dev (.next) & build (.next-build) dirs
    ├── package.json
    ├── public/images/
    │   ├── categories/                  # 6 aisle category tiles
    │   └── products/                    # Studio white-background product photos
    └── src/
        ├── app/
        │   ├── layout.tsx
        │   ├── page.tsx                 # Unified Storefront, Planner, Cart & Pantry orchestration
        │   ├── not-found.tsx
        │   └── globals.css
        ├── components/
        │   ├── StoreHeader.tsx          # Blinkit-style header, search & cart pill
        │   ├── StorefrontView.tsx       # Promo banner, category tiles, shelves & product cards
        │   ├── CartDrawer.tsx           # Slide-over cart, bill details & 1-click checkout
        │   ├── PantryDrawer.tsx         # Home Pantry inventory, manual add & expiry badges
        │   ├── MealPlannerWorkspace.tsx # Unified planner workspace, tabs & summary bar
        │   ├── PlannerForm.tsx          # Meal prep inputs, pantry toggle & cart chips
        │   ├── AgentTimeline.tsx        # Live LangGraph SSE progress tracker
        │   ├── MealPlanView.tsx         # Day tabs, shoppable meal cards, Swap & Mark Cooked
        │   ├── RecipeDrawer.tsx         # Scaled ingredients with cart steppers & prep steps
        │   ├── GroceryListPanel.tsx     # Pantry Diff, checkoffs & shoppable grocery grid
        │   ├── BatchPrepGuide.tsx       # Make-ahead prep & storage tasks
        │   └── SavedPlansSidebar.tsx    # Horizontal saved plans strip
        ├── lib/
        │   ├── api.ts                   # SSE & REST client
        │   └── skuMatch.ts              # Client-side ingredient-to-SKU lookup
        └── types/
            └── mealPlan.ts              # TypeScript interfaces mirroring backend schemas
```

---

## SQLite Database Tables (`meal_planner.db`)

| Table | Purpose |
| :--- | :--- |
| `meal_plans` | Saved meal plans and metadata (`plan_id`, `cuisine_style`, `budget_inr`, `plan_json`) |
| `products` | Seeded 99-SKU quick-commerce catalog (`sku_id`, `pack_size`, `price_inr`, `image_url`) |
| `cart_items` | Active shopping cart quantities |
| `orders` | Confirmed 1-click orders (`order_id`, `total_inr`, `eta_mins`, `order_json`) |
| `pantry_inventory` | Home kitchen stock auto-credited on checkout and deducted on `Mark Cooked` |
| `cooked_meals` | Idempotent `(plan_id, meal_id)` log preventing duplicate pantry deductions |

---

## API Reference

### Meal Planner (`/api`)
- `GET /api/health` — Backend status and Groq configuration check
- `POST /api/plans/generate` — SSE stream running the LangGraph pipeline and persisting the completed plan
- `GET /api/plans` — List saved meal plan summaries
- `GET /api/plans/{plan_id}` — Fetch a saved meal plan
- `POST /api/plans/{plan_id}/swap-meal` — Replace a single meal and re-audit grocery list & pantry savings
- `DELETE /api/plans/{plan_id}` — Delete a saved meal plan

### Quick Store, Cart & Pantry (`/api/store`)
- `GET /api/store/products?category=&search=` — Browse/search retail SKUs
- `GET /api/store/cart` — Fetch active cart with MRP savings
- `POST /api/store/cart/items` — Add or set quantity (`quantity: 0` removes)
- `DELETE /api/store/cart/items/{sku_id}` / `DELETE /api/store/cart` — Remove item or clear cart
- `POST /api/store/cart/match-ingredients` — Match recipe/grocery quantities to retail packs and add to cart
- `POST /api/store/checkout` — Place 1-click order, clear cart, and credit `pantry_inventory`
- `GET /api/store/orders` — List recent confirmed orders
- `GET /api/store/pantry` — List live home pantry inventory
- `POST /api/store/pantry/items` / `DELETE /api/store/pantry/items/{canonical_ingredient}` — Add/update or remove pantry items
- `POST /api/store/pantry/diff` — Compute pantry coverage and INR savings against a grocery list
- `GET /api/store/pantry/cooked/{plan_id}` — List meal IDs already marked cooked for a plan
- `POST /api/store/pantry/consume-meal` — Mark a meal cooked and deduct its ingredients from the pantry

---

## Running Locally

### 1. Backend (FastAPI + LangGraph + Groq)
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
# Edit backend\.env and set your GROQ_API_KEY (and optional GROQ_MODEL)
uvicorn app.main:app --reload --port 8000
```

Environment variables (`backend/.env`):
```env
GROQ_API_KEY=your_groq_api_key_here
GROQ_MODEL=llama-3.3-70b-versatile
DATABASE_URL=./meal_planner.db
CORS_ORIGINS=http://localhost:3000
```

### 2. Frontend (Next.js)
```powershell
cd frontend
npm install
npm run dev
```
Open `http://localhost:3000` in your browser.

---

## Verification & Testing

### Backend (`backend/`)
```powershell
# Run deterministic pricing & pantry ledger unit tests
.\.venv\Scripts\pytest.exe tests/test_pricing_tools.py tests/test_pantry_ledger.py -v

# Run full backend suite (includes async LangGraph, FastAPI & Store tests)
.\.venv\Scripts\pytest.exe -v
```

### Frontend (`frontend/`)
```powershell
npx tsc --noEmit
npm run lint
npm run build
```
