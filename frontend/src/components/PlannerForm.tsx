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
import { X } from "lucide-react";

interface PlannerFormProps {
  onSubmit: (req: MealPlanRequest) => void;
  isGenerating: boolean;
  cartIngredients?: string[];
  onClearCartIngredients?: () => void;
  products?: ProductSKU[];
  pantry?: PantryItem[];
}

const CUISINES: { id: CuisineStyle; label: string; subtitle: string }[] = [
  {
    id: "kerala",
    label: "Kerala",
    subtitle: "Appam, Puttu, Kadala, Thoran & Matta Rice",
  },
  {
    id: "north_indian",
    label: "North Indian",
    subtitle: "Roti, Dal Tadka, Rajma, Chole & Paneer",
  },
  {
    id: "south_indian",
    label: "South Indian",
    subtitle: "Idli, Dosa, Sambar, Pongal & Poriyal",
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
  const [cuisineStyle, setCuisineStyle] = useState<CuisineStyle>("kerala");
  const [usePantry, setUsePantry] = useState<boolean>(true);

  const expiringPantryCount = pantry.filter((item) => {
    const diffMs = new Date(item.estimated_expiry_at).getTime() - Date.now();
    return diffMs <= 72 * 3600 * 1000;
  }).length;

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
      className="rounded-2xl border border-[#ECEAE4] bg-white p-5 shadow-[0_1px_4px_rgba(0,0,0,0.03)] space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EEEEEE] pb-3.5">
        <div>
          <h1 className="text-[20px] font-extrabold text-[#1C1C1C]">
            Shop by Meal Plan
          </h1>
          <p className="text-[13px] text-[#666666] mt-0.5">
            Build a regional menu within your budget and add missing groceries to your
            10-minute cart.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {pantry.length > 0 && (
            <label className="inline-flex items-center gap-2 rounded-lg border border-[#E8E8E8] bg-[#F8F8F8] px-3 py-1.5 text-xs font-semibold text-[#1C1C1C] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={usePantry}
                onChange={(e) => setUsePantry(e.target.checked)}
                className="accent-[#0C831F] h-3.5 w-3.5"
              />
              <span>
                Use Home Pantry ({pantry.length}
                {expiringPantryCount > 0 ? ` • ${expiringPantryCount} expiring soon` : ""})
              </span>
            </label>
          )}
          <div className="text-xs text-[#666666] bg-[#F8F8F8] border border-[#EEEEEE] rounded-lg px-3 py-1.5">
            Est.{" "}
            <strong className="text-[#1C1C1C]">
              ₹{Math.round(budgetInr / Math.max(1, days * mealsPerDay))}
            </strong>{" "}
            / meal • <strong className="text-[#1C1C1C]">{days * mealsPerDay}</strong>{" "}
            total meals
          </div>
        </div>
      </div>

      {cartIngredients.length > 0 && (
        <div className="rounded-lg border border-[#0C831F]/25 bg-[#F7FFF9] p-3 flex items-center justify-between gap-3">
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
              <span className="font-bold">Cooking with cart items:</span>{" "}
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

      {/* Compact single-row controls */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-3">
        <div className="space-y-1">
          <label className="text-xs font-semibold text-[#1C1C1C] block">
            Budget (₹)
          </label>
          <input
            type="number"
            min={50}
            step={50}
            required
            value={budgetInr}
            onChange={(e) => setBudgetInr(Number(e.target.value))}
            className="w-full h-10 rounded-lg border border-[#E0E0E0] bg-[#F8F8F8] px-3 text-sm font-bold text-[#1C1C1C] focus:border-[#0C831F] focus:bg-white focus:outline-none"
          />
          <div className="flex gap-1">
            {[800, 1500, 3000].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setBudgetInr(preset)}
                className="text-[11px] px-1.5 py-0.5 rounded border border-[#EEEEEE] text-[#666666] hover:border-[#0C831F] hover:text-[#0C831F] cursor-pointer"
              >
                ₹{preset}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1">
          <label className="text-xs font-semibold text-[#1C1C1C] block">
            Days (1–30)
          </label>
          <input
            type="number"
            min={1}
            max={30}
            required
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            className="w-full h-10 rounded-lg border border-[#E0E0E0] bg-[#F8F8F8] px-3 text-sm font-bold text-[#1C1C1C] focus:border-[#0C831F] focus:bg-white focus:outline-none"
          />
          <div className="flex gap-1">
            {[1, 3, 5, 7].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDays(d)}
                className="text-[11px] px-1.5 py-0.5 rounded border border-[#EEEEEE] text-[#666666] hover:border-[#0C831F] hover:text-[#0C831F] cursor-pointer"
              >
                {d}d
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1">
          <label className="text-xs font-semibold text-[#1C1C1C] block">
            People
          </label>
          <input
            type="number"
            min={1}
            max={20}
            required
            value={people}
            onChange={(e) => setPeople(Number(e.target.value))}
            className="w-full h-10 rounded-lg border border-[#E0E0E0] bg-[#F8F8F8] px-3 text-sm font-bold text-[#1C1C1C] focus:border-[#0C831F] focus:bg-white focus:outline-none"
          />
        </div>

        <div className="space-y-1">
          <label className="text-xs font-semibold text-[#1C1C1C] block">
            Meals / day
          </label>
          <select
            value={mealsPerDay}
            onChange={(e) => setMealsPerDay(Number(e.target.value))}
            className="w-full h-10 rounded-lg border border-[#E0E0E0] bg-[#F8F8F8] px-3 text-sm font-bold text-[#1C1C1C] focus:border-[#0C831F] focus:bg-white focus:outline-none"
          >
            <option value={1}>1 meal</option>
            <option value={2}>2 meals</option>
            <option value={3}>3 meals</option>
            <option value={4}>4 meals</option>
            <option value={5}>5 meals</option>
          </select>
        </div>

        <div className="space-y-1 col-span-2 sm:col-span-4 lg:col-span-1">
          <label className="text-xs font-semibold text-[#1C1C1C] block">
            Preference
          </label>
          <div className="grid grid-cols-2 gap-1.5 h-10">
            <button
              type="button"
              onClick={() => setDietType("veg")}
              className={`rounded-lg text-xs font-bold border transition cursor-pointer ${
                dietType === "veg"
                  ? "border-[#0C831F] bg-[#F7FFF9] text-[#0C831F]"
                  : "border-[#E8E8E8] bg-white text-[#666666]"
              }`}
            >
              Veg
            </button>
            <button
              type="button"
              onClick={() => setDietType("non_veg")}
              className={`rounded-lg text-xs font-bold border transition cursor-pointer ${
                dietType === "non_veg"
                  ? "border-[#0C831F] bg-[#F7FFF9] text-[#0C831F]"
                  : "border-[#E8E8E8] bg-white text-[#666666]"
              }`}
            >
              Non-Veg
            </button>
          </div>
        </div>
      </div>

      {/* Cuisine Selection + Generate CTA */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
        <div className="lg:col-span-9 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {CUISINES.map((c) => {
            const selected = cuisineStyle === c.id;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setCuisineStyle(c.id)}
                className={`text-left rounded-lg border p-3 transition cursor-pointer ${
                  selected
                    ? "border-[#0C831F] bg-[#F7FFF9]"
                    : "border-[#E8E8E8] bg-white hover:border-[#CCCCCC]"
                }`}
              >
                <div className="text-[13px] font-bold text-[#1C1C1C]">{c.label}</div>
                <div className="text-[11px] text-[#666666] mt-0.5 leading-snug">
                  {c.subtitle}
                </div>
              </button>
            );
          })}
        </div>

        <button
          type="submit"
          disabled={isGenerating}
          className="lg:col-span-3 rounded-lg bg-[#0C831F] hover:bg-[#096918] px-5 py-3 text-sm font-bold text-white transition cursor-pointer disabled:opacity-60"
        >
          {isGenerating ? "Building Menu..." : "Generate Meal Plan"}
        </button>
      </div>
    </form>
  );
}
