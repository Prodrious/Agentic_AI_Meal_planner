# RasoiAgent — Agentic Indian Meal Prep Planner

A full-stack agentic AI meal prep planner powered by **LangGraph + Groq**, **FastAPI**, **SQLite**, and **Next.js**.

## Features
- **Inputs**: Custom INR ₹ budget, custom number of days (1–30), number of people, meals per day (1–5), Veg / Non-Veg toggle, and single regional cuisine style (**Kerala**, **North Indian**, or **South Indian**).
- **Multi-Agent LangGraph Workflow**:
  1. **Menu Architect** designs a varied, regional menu outline.
  2. **Recipe & Prep Agent** scales ingredients for your household and writes step-by-step preparation instructions.
  3. **Cost & Budget Auditor** deterministically normalizes units and prices groceries against a curated Indian INR price database.
  4. **Budget Refiner** autonomously replaces costly dishes if the plan exceeds your INR budget (up to 3 iterations).
  5. **Batch Prep Strategist** generates a make-ahead prep and fridge/freezer storage guide.
- **Interactive UI**: Live SSE agent timeline, "How to Prepare" recipe drawer, swap-single-meal action, checkable categorized grocery list, and SQLite plan history.

## Running Locally

### 1. Backend (FastAPI + LangGraph + Groq)
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
# Add your GROQ_API_KEY in backend\.env
uvicorn app.main:app --reload --port 8000
```

### 2. Frontend (Next.js)
```powershell
cd frontend
npm install
npm run dev
```
Open http://localhost:3000 in your browser.
