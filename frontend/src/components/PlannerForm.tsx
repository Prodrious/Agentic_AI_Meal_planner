"use client";

import React, { useState } from "react";
import Image from "next/image";
import {
  CuisineStyle,
  DietType,
  MealPlanRequest,
  PantryItem,
  ProductSKU,
} from "@/types/mealPlan";
import { findSkuForIngredient } from "@/lib/skuMatch";
import { Check, Minus, Plus, Sparkles, Users, Utensils, X } from "lucide-react";

interface PlannerFormProps {
  onSubmit: (req: MealPlanRequest) => void;
  isGenerating: boolean;
  cartIngredients?: string[];
  onClearCartIngredients?: () => void;
  products?: ProductSKU[];
  pantry?: PantryItem[];
}

const CUISINES: {
  id: CuisineStyle;
  label: string;
  subtitle: string;
  image: string;
}[] = [
  {
    id: "north_indian",
    label: "North Indian",
    subtitle: "Roti, Dal Tadka, Rajma & Paneer",
    image: "/images/dishes/roti_dal_sabzi.jpg",
  },
  {
    id: "south_indian",
    label: "South Indian",
    subtitle: "Idli, Dosa, Appam, Puttu, Sambar & Matta Rice",
    image: "/images/dishes/dosa_idli_sambar.jpg",
  },
];

export default function PlannerForm({
  onSubmit,
  isGenerating,
  cartIngredients = [],
  onClearCartIngredients,
  products = [],
  pantry = [],
}: PlannerFormProps) {
  const [budgetInr, setBudgetInr] = useState<number>(1500);
  const [days, setDays] = useState<number>(3);
  const [people, setPeople] = useState<number>(2);
  const [mealsPerDay, setMealsPerDay] = useState<number>(3);
  const [dietType, setDietType] = useState<DietType>("veg");
  const [cuisineStyle, setCuisineStyle] = useState<CuisineStyle>("south_indian");
  const [usePantry, setUsePantry] = useState<boolean>(true);

  const expiringPantryCount = pantry.filter((item) => {
    const diffMs = new Date(item.estimated_expiry_at).getTime() - Date.now();
    return diffMs <= 72 * 3600 * 1000;
  }).length;

  const totalMeals = Math.max(1, days * mealsPerDay);
  const perMealEst = Math.round((Number(budgetInr) || 0) / totalMeals);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit({
      budget_inr: Math.max(50, Number(budgetInr) || 500),
      days: Math.min(30, Math.max(1, Number(days) || 1)),
      people: Math.min(20, Math.max(1, Number(people) || 1)),
      meals_per_day: Math.min(5, Math.max(1, Number(mealsPerDay) || 3)),
      diet_type: dietType,
      cuisine_style: cuisineStyle,
      preferred_ingredients: cartIngredients,
      use_pantry: usePantry,
    });
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl border border-[#ECEAE4] bg-white shadow-[0_4px_20px_rgba(0,0,0,0.03)] overflow-hidden"
    >
      {/* Top Warm Editorial Header */}
      <div className="bg-[#FAF8F3]/75 border-b border-[#EFECE6] px-5 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-[10.5px] font-extrabold tracking-[0.09em] uppercase text-[#0B7D1E]">
            10-Min Grocery Meal Planner
          </div>
          <h1 className="text-[20px] font-extrabold text-[#1C1C1C] tracking-tight mt-0.5">
            Shop by Meal Plan
          </h1>
          <p className="text-[12.5px] text-[#6E6B63] mt-0.5">
            Build a regional menu within your budget and add missing groceries straight to cart.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {pantry.length > 0 && (
            <button
              type="button"
              onClick={() => setUsePantry((v) => !v)}
              className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
                usePantry
                  ? "border-[#0B7D1E] bg-[#EEF8F0] text-[#0B7D1E]"
                  : "border-[#E5E2D9] bg-white text-[#6E6B63] hover:text-[#1C1C1C]"
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  usePantry ? "bg-[#0B7D1E]" : "bg-[#CCCCCC]"
                }`}
              />
              <span>
                Use Home Pantry ({pantry.length}
                {expiringPantryCount > 0 ? ` · ${expiringPantryCount} expiring` : ""})
              </span>
            </button>
          )}

          <div className="rounded-xl border border-[#E5E2D9] bg-white px-3.5 py-2 flex items-center gap-2 text-xs">
            <span className="text-[#6E6B63]">Est.</span>
            <strong className="text-[#1C1C1C] font-extrabold">
              ₹{perMealEst}
            </strong>
            <span className="text-[#6E6B63]">/ meal</span>
            <span className="text-[#D5D1C8]">•</span>
            <strong className="text-[#0B7D1E] font-extrabold">
              {totalMeals} meals
            </strong>
          </div>
        </div>
      </div>

      <div className="p-5 sm:p-6 space-y-5">
        {cartIngredients.length > 0 && (
          <div className="rounded-xl border border-[#0B7D1E]/25 bg-[#F4FBF5] p-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex -space-x-2 shrink-0">
                {cartIngredients.slice(0, 4).map((name) => {
                  const sku = findSkuForIngredient(name, products);
                  return (
                    <div
                      key={name}
                      className="h-8 w-8 rounded-full border border-[#E8E8E8] bg-white p-0.5 overflow-hidden"
                    >
                      <Image
                        src={sku?.image_url || "/images/products/pantry.jpg"}
                        alt={name}
                        width={28}
                        height={28}
                        className="w-full h-full object-contain rounded-full"
                      />
                    </div>
                  );
                })}
              </div>
              <div className="text-xs text-[#1C1C1C] truncate">
                <span className="font-bold text-[#0B7D1E]">Cooking with selected items:</span>{" "}
                <span className="text-[#4F4F4F] capitalize">
                  {cartIngredients.join(", ")}
                </span>
              </div>
            </div>
            {onClearCartIngredients && (
              <button
                type="button"
                onClick={onClearCartIngredients}
                aria-label="Clear cart ingredients"
                className="text-[#666666] hover:text-[#1C1C1C] p-1 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        )}

        {/* Controls Grid: Budget, Days, People, Meals/Day, Diet */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3.5 items-end">
          {/* Budget */}
          <div className="lg:col-span-3 space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-extrabold uppercase tracking-[0.06em] text-[#6E6B63]">
                Total Budget
              </label>
              <div className="flex items-center gap-1">
                {[800, 1500, 3000].map((preset) => {
                  const active = budgetInr === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setBudgetInr(preset)}
                      className={`text-[10.5px] font-bold px-2 py-0.5 rounded-md transition cursor-pointer ${
                        active
                          ? "bg-[#0B7D1E] text-white"
                          : "bg-[#FAF8F3] text-[#6E6B63] hover:text-[#1C1C1C] border border-[#EAE6DD]"
                      }`}
                    >
                      ₹{preset}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="h-11 rounded-xl border border-[#E5E2D9] bg-[#FAF8F3] focus-within:border-[#0B7D1E] focus-within:bg-white px-3 flex items-center gap-1.5 transition">
              <span className="text-sm font-extrabold text-[#0B7D1E]">₹</span>
              <input
                type="number"
                min={50}
                step={50}
                required
                value={budgetInr}
                onChange={(e) => setBudgetInr(Number(e.target.value))}
                className="w-full bg-transparent text-sm font-extrabold text-[#1C1C1C] focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
              />
            </div>
          </div>

          {/* Days */}
          <div className="lg:col-span-3 space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-extrabold uppercase tracking-[0.06em] text-[#6E6B63]">
                Days (1–30)
              </label>
              <div className="flex items-center gap-1">
                {[1, 3, 5, 7].map((d) => {
                  const active = days === d;
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDays(d)}
                      className={`text-[10.5px] font-bold px-2 py-0.5 rounded-md transition cursor-pointer ${
                        active
                          ? "bg-[#0B7D1E] text-white"
                          : "bg-[#FAF8F3] text-[#6E6B63] hover:text-[#1C1C1C] border border-[#EAE6DD]"
                      }`}
                    >
                      {d}d
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="h-11 rounded-xl border border-[#E5E2D9] bg-[#FAF8F3] px-2 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setDays((d) => Math.max(1, d - 1))}
                aria-label="Decrease days"
                className="h-7 w-7 rounded-lg bg-white border border-[#E5E2D9] flex items-center justify-center text-[#1C1C1C] hover:border-[#0B7D1E] active:scale-90 transition cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  min={1}
                  max={30}
                  required
                  value={days}
                  onChange={(e) => setDays(Number(e.target.value))}
                  className="w-10 text-center bg-transparent text-sm font-extrabold text-[#1C1C1C] focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                />
                <span className="text-xs font-semibold text-[#6E6B63]">
                  {days === 1 ? "day" : "days"}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setDays((d) => Math.min(30, d + 1))}
                aria-label="Increase days"
                className="h-7 w-7 rounded-lg bg-white border border-[#E5E2D9] flex items-center justify-center text-[#1C1C1C] hover:border-[#0B7D1E] active:scale-90 transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* People */}
          <div className="lg:col-span-2 space-y-1.5">
            <label className="text-[11px] font-extrabold uppercase tracking-[0.06em] text-[#6E6B63] flex items-center gap-1">
              <Users className="w-3 h-3 text-[#0B7D1E]" />
              People
            </label>
            <div className="h-11 rounded-xl border border-[#E5E2D9] bg-[#FAF8F3] px-2 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setPeople((p) => Math.max(1, p - 1))}
                aria-label="Decrease people"
                className="h-7 w-7 rounded-lg bg-white border border-[#E5E2D9] flex items-center justify-center text-[#1C1C1C] hover:border-[#0B7D1E] active:scale-90 transition cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="text-sm font-extrabold text-[#1C1C1C] tabular-nums">
                {people}
              </span>
              <button
                type="button"
                onClick={() => setPeople((p) => Math.min(20, p + 1))}
                aria-label="Increase people"
                className="h-7 w-7 rounded-lg bg-white border border-[#E5E2D9] flex items-center justify-center text-[#1C1C1C] hover:border-[#0B7D1E] active:scale-90 transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Meals / day */}
          <div className="lg:col-span-2 space-y-1.5">
            <label className="text-[11px] font-extrabold uppercase tracking-[0.06em] text-[#6E6B63] flex items-center gap-1">
              <Utensils className="w-3 h-3 text-[#0B7D1E]" />
              Meals / day
            </label>
            <div className="h-11 rounded-xl border border-[#E5E2D9] bg-[#FAF8F3] p-1 grid grid-cols-5 gap-1">
              {[1, 2, 3, 4, 5].map((m) => {
                const active = mealsPerDay === m;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMealsPerDay(m)}
                    className={`rounded-lg text-xs font-extrabold transition cursor-pointer ${
                      active
                        ? "bg-white text-[#0B7D1E] shadow-xs border border-[#0B7D1E]/30"
                        : "text-[#6E6B63] hover:text-[#1C1C1C]"
                    }`}
                  >
                    {m}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Dietary Preference */}
          <div className="lg:col-span-2 space-y-1.5">
            <label className="text-[11px] font-extrabold uppercase tracking-[0.06em] text-[#6E6B63] block">
              Diet
            </label>
            <div className="h-11 rounded-xl border border-[#E5E2D9] bg-[#FAF8F3] p-1 grid grid-cols-2 gap-1">
              <button
                type="button"
                onClick={() => setDietType("veg")}
                className={`rounded-lg text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  dietType === "veg"
                    ? "bg-white text-[#0B7D1E] shadow-xs border border-[#0B7D1E]/30"
                    : "text-[#6E6B63] hover:text-[#1C1C1C]"
                }`}
              >
                <span className="h-2 w-2 rounded-full bg-[#0C831F]" />
                Veg
              </button>
              <button
                type="button"
                onClick={() => setDietType("non_veg")}
                className={`rounded-lg text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  dietType === "non_veg"
                    ? "bg-white text-rose-700 shadow-xs border border-rose-300"
                    : "text-[#6E6B63] hover:text-[#1C1C1C]"
                }`}
              >
                <span className="h-2 w-2 rounded-full bg-rose-600" />
                Non-Veg
              </button>
            </div>
          </div>
        </div>

        {/* Regional Cuisine Photo Cards + Primary Generate CTA */}
        <div className="space-y-2">
          <div className="text-[11px] font-extrabold uppercase tracking-[0.06em] text-[#6E6B63]">
            Regional Cuisine Style
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
            <div className="lg:col-span-9 grid grid-cols-1 sm:grid-cols-2 gap-3">
              {CUISINES.map((c) => {
                const selected = cuisineStyle === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setCuisineStyle(c.id)}
                    className={`group relative text-left rounded-2xl border p-2.5 flex items-center gap-3 transition-all duration-200 active:scale-[0.98] cursor-pointer ${
                      selected
                        ? "border-[#0B7D1E] bg-[#F4FBF5] ring-1 ring-[#0B7D1E]/20 shadow-xs"
                        : "border-[#EAE6DD] bg-white hover:border-[#D3CEC3] hover:-translate-y-0.5 hover:shadow-sm"
                    }`}
                  >
                    <div className="relative w-12 h-12 rounded-xl overflow-hidden shrink-0 bg-[#FAF8F3]">
                      <Image
                        src={c.image}
                        alt={c.label}
                        fill
                        sizes="48px"
                        className="object-cover transition-transform duration-300 ease-out group-hover:scale-110"
                      />
                    </div>
                    <div className="min-w-0 flex-1 pr-4">
                      <div className="text-[13.5px] font-extrabold text-[#1C1C1C]">
                        {c.label}
                      </div>
                      <div className="text-[11px] text-[#6E6B63] mt-0.5 leading-snug line-clamp-2">
                        {c.subtitle}
                      </div>
                    </div>
                    {selected && (
                      <span className="animate-pop-in absolute top-2.5 right-2.5 h-4 w-4 rounded-full bg-[#0B7D1E] text-white flex items-center justify-center">
                        <Check className="w-2.5 h-2.5 stroke-[3]" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <button
              type="submit"
              disabled={isGenerating}
              className="lg:col-span-3 rounded-2xl bg-[#0B7D1E] hover:bg-[#096918] hover:-translate-y-0.5 active:scale-[0.98] px-5 py-3.5 text-sm font-extrabold text-white shadow-[0_4px_14px_rgba(11,125,30,0.22)] hover:shadow-[0_8px_22px_rgba(11,125,30,0.3)] flex items-center justify-center gap-2 transition-all duration-200 cursor-pointer disabled:opacity-60 disabled:hover:translate-y-0"
            >
              <Sparkles className={`w-4 h-4 ${isGenerating ? "animate-spin" : ""}`} />
              <span>{isGenerating ? "Building Menu..." : "Generate Meal Plan"}</span>
            </button>
          </div>
        </div>
      </div>
    </form>
  );
}
