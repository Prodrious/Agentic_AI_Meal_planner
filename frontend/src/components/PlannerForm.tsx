"use client";

import React, { useState } from "react";
import { CuisineStyle, DietType, MealPlanRequest } from "@/types/mealPlan";
import { ChefHat, IndianRupee, Users, CalendarDays, Utensils, Sparkles } from "lucide-react";

interface PlannerFormProps {
  onSubmit: (req: MealPlanRequest) => void;
  isGenerating: boolean;
}

const CUISINES: {
  id: CuisineStyle;
  label: string;
  subtitle: string;
  accent: string;
}[] = [
  {
    id: "kerala",
    label: "Kerala Style",
    subtitle: "Appam, Puttu, Kadala, Thoran, Matta Rice & Coconut Curries",
    accent: "border-emerald-600 bg-emerald-50/70 text-emerald-950",
  },
  {
    id: "north_indian",
    label: "North Indian",
    subtitle: "Roti, Dal Tadka, Rajma, Chole, Paneer & Homestyle Curries",
    accent: "border-amber-600 bg-amber-50/70 text-amber-950",
  },
  {
    id: "south_indian",
    label: "South Indian",
    subtitle: "Idli, Dosa, Sambar, Pongal, Rasam, Poriyal & Chutney",
    accent: "border-orange-600 bg-orange-50/70 text-orange-950",
  },
];

export default function PlannerForm({ onSubmit, isGenerating }: PlannerFormProps) {
  const [budgetInr, setBudgetInr] = useState<number>(1500);
  const [days, setDays] = useState<number>(3);
  const [people, setPeople] = useState<number>(2);
  const [mealsPerDay, setMealsPerDay] = useState<number>(3);
  const [dietType, setDietType] = useState<DietType>("veg");
  const [cuisineStyle, setCuisineStyle] = useState<CuisineStyle>("kerala");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit({
      budget_inr: Math.max(50, Number(budgetInr) || 500),
      days: Math.min(30, Math.max(1, Number(days) || 1)),
      people: Math.min(20, Math.max(1, Number(people) || 1)),
      meals_per_day: Math.min(5, Math.max(1, Number(mealsPerDay) || 3)),
      diet_type: dietType,
      cuisine_style: cuisineStyle,
    });
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-6 shadow-sm space-y-6"
    >
      <div className="flex items-center justify-between border-b border-stone-100 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-xl bg-amber-600 text-white flex items-center justify-center">
            <ChefHat className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-semibold text-stone-900 text-base">
              Configure Your Meal Prep
            </h2>
            <p className="text-xs text-stone-500">
              Agents plan dishes, scale recipes, and audit every rupee in INR
            </p>
          </div>
        </div>
      </div>

      {/* Numeric Inputs Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Budget */}
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-stone-600 flex items-center gap-1.5">
            <IndianRupee className="w-3.5 h-3.5 text-amber-600" />
            Total Budget (INR ₹)
          </label>
          <input
            type="number"
            min={50}
            step={50}
            required
            value={budgetInr}
            onChange={(e) => setBudgetInr(Number(e.target.value))}
            className="w-full rounded-xl border border-stone-200 bg-stone-50/50 px-3.5 py-2.5 text-sm font-semibold text-stone-900 focus:border-amber-600 focus:bg-white focus:outline-none"
          />
          <div className="flex gap-1.5 pt-0.5">
            {[800, 1500, 3000].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setBudgetInr(preset)}
                className="text-[11px] px-2 py-0.5 rounded-md border border-stone-200 text-stone-600 hover:bg-amber-50 hover:border-amber-300 transition"
              >
                ₹{preset}
              </button>
            ))}
          </div>
        </div>

        {/* Custom Days */}
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-stone-600 flex items-center gap-1.5">
            <CalendarDays className="w-3.5 h-3.5 text-amber-600" />
            Custom Days (1–30)
          </label>
          <input
            type="number"
            min={1}
            max={30}
            required
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            className="w-full rounded-xl border border-stone-200 bg-stone-50/50 px-3.5 py-2.5 text-sm font-semibold text-stone-900 focus:border-amber-600 focus:bg-white focus:outline-none"
          />
          <div className="flex gap-1.5 pt-0.5">
            {[1, 3, 5, 7].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDays(d)}
                className="text-[11px] px-2 py-0.5 rounded-md border border-stone-200 text-stone-600 hover:bg-amber-50 hover:border-amber-300 transition"
              >
                {d}d
              </button>
            ))}
          </div>
        </div>

        {/* Number of People */}
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-stone-600 flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-amber-600" />
            Number of People
          </label>
          <input
            type="number"
            min={1}
            max={20}
            required
            value={people}
            onChange={(e) => setPeople(Number(e.target.value))}
            className="w-full rounded-xl border border-stone-200 bg-stone-50/50 px-3.5 py-2.5 text-sm font-semibold text-stone-900 focus:border-amber-600 focus:bg-white focus:outline-none"
          />
          <p className="text-[11px] text-stone-400">
            Ingredients scale automatically
          </p>
        </div>

        {/* Meals Per Day */}
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-stone-600 flex items-center gap-1.5">
            <Utensils className="w-3.5 h-3.5 text-amber-600" />
            Meals Per Day
          </label>
          <select
            value={mealsPerDay}
            onChange={(e) => setMealsPerDay(Number(e.target.value))}
            className="w-full rounded-xl border border-stone-200 bg-stone-50/50 px-3.5 py-2.5 text-sm font-semibold text-stone-900 focus:border-amber-600 focus:bg-white focus:outline-none"
          >
            <option value={1}>1 Meal / day (Main)</option>
            <option value={2}>2 Meals / day (Lunch & Dinner)</option>
            <option value={3}>3 Meals / day (B, L, D)</option>
            <option value={4}>4 Meals / day (+ Snack)</option>
            <option value={5}>5 Meals / day (Full)</option>
          </select>
          <p className="text-[11px] text-stone-400">
            {days * mealsPerDay} total meals planned
          </p>
        </div>
      </div>

      {/* Diet + Cuisine Style */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Veg / Non-Veg Toggle */}
        <div className="lg:col-span-4 space-y-2">
          <label className="text-xs font-medium text-stone-600 block">
            Dietary Preference
          </label>
          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-stone-100 border border-stone-200">
            <button
              type="button"
              onClick={() => setDietType("veg")}
              className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition ${
                dietType === "veg"
                  ? "bg-white text-emerald-700 shadow-sm border border-emerald-200"
                  : "text-stone-600 hover:text-stone-900"
              }`}
            >
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-600 inline-block" />
              Pure Veg
            </button>
            <button
              type="button"
              onClick={() => setDietType("non_veg")}
              className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition ${
                dietType === "non_veg"
                  ? "bg-white text-rose-700 shadow-sm border border-rose-200"
                  : "text-stone-600 hover:text-stone-900"
              }`}
            >
              <span className="h-2.5 w-2.5 rounded-full bg-rose-600 inline-block" />
              Non-Veg Included
            </button>
          </div>
        </div>

        {/* Single Cuisine Style */}
        <div className="lg:col-span-8 space-y-2">
          <label className="text-xs font-medium text-stone-600 block">
            Food Style (Select One)
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {CUISINES.map((c) => {
              const selected = cuisineStyle === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCuisineStyle(c.id)}
                  className={`text-left rounded-xl border p-3 transition ${
                    selected
                      ? `${c.accent} ring-2 ring-amber-500/20`
                      : "border-stone-200 bg-white hover:border-stone-300"
                  }`}
                >
                  <div className="text-sm font-semibold">{c.label}</div>
                  <div className="text-[11px] text-stone-600 mt-0.5 leading-snug">
                    {c.subtitle}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-stone-100">
        <div className="text-xs text-stone-500">
          Target average:{" "}
          <span className="font-semibold text-stone-800">
            ₹{Math.round(budgetInr / Math.max(1, days * mealsPerDay))} / meal
          </span>{" "}
          ({people} {people === 1 ? "person" : "people"})
        </div>
        <button
          type="submit"
          disabled={isGenerating}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-600 px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-amber-700 disabled:opacity-60 disabled:cursor-not-allowed transition cursor-pointer"
        >
          <Sparkles className="w-4 h-4" />
          {isGenerating ? "Agents Planning Your Meals..." : "Generate Agentic Meal Plan"}
        </button>
      </div>
    </form>
  );
}
