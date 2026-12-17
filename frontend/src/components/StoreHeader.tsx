"use client";

import React from "react";
import { ChevronDown, Search, ShoppingCart } from "lucide-react";

export type AppMode = "store" | "planner";

interface StoreHeaderProps {
  mode: AppMode;
  onModeChange: (mode: AppMode) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  cartCount: number;
  cartTotal: number;
  onOpenCart: () => void;
  pantryCount: number;
  onOpenPantry: () => void;
}

export default function StoreHeader({
  mode,
  onModeChange,
  searchQuery,
  onSearchChange,
  cartCount,
  cartTotal,
  onOpenCart,
  pantryCount,
  onOpenPantry,
}: StoreHeaderProps) {
  return (
    <header className="sticky top-0 z-30 bg-white border-b border-[#EEEEEE]">
      <div className="max-w-[1280px] mx-auto px-4 lg:px-6 h-[86px] flex items-center justify-between gap-4 lg:gap-7">
        {/* Blinkit-style Wordmark + Delivery Promise */}
        <div className="flex items-center gap-6 shrink-0">
          <button
            type="button"
            onClick={() => onModeChange("store")}
            className="text-[28px] sm:text-[32px] font-black tracking-[-0.04em] leading-none cursor-pointer select-none"
          >
            <span className="text-[#F8CB46]">Kitchen</span>
            <span className="text-[#0C831F]">Sync</span>
          </button>

          <div className="hidden md:block h-11 w-px bg-[#EEEEEE]" />

          <div className="hidden md:block leading-tight">
            <div className="text-[17px] font-extrabold text-[#1C1C1C]">
              Delivery in 10 minutes
            </div>
            <div className="text-[13px] text-[#666666] flex items-center gap-1 mt-0.5">
              <span>Kochi, Kerala</span>
              <ChevronDown className="w-3.5 h-3.5 text-[#1C1C1C]" />
            </div>
          </div>
        </div>

        {/* Blinkit Search Input */}
        <div className="flex-1 max-w-[540px] relative">
          <Search className="w-4 h-4 text-[#1C1C1C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            placeholder='Search "milk", "atta", "paneer", "matta rice"'
            value={searchQuery}
            onChange={(e) => {
              onSearchChange(e.target.value);
              if (mode !== "store") onModeChange("store");
            }}
            className="w-full h-11 rounded-xl border border-[#EEEEEE] bg-[#F8F8F8] pl-10 pr-4 text-[14px] text-[#1C1C1C] placeholder:text-[#828282] focus:bg-white focus:border-[#D4D4D4] focus:outline-none"
          />
        </div>

        {/* Right Actions: Clean text links + Green Cart Button */}
        <div className="flex items-center gap-4 sm:gap-5 shrink-0">
          <button
            type="button"
            onClick={onOpenPantry}
            className="text-[14px] font-medium text-[#1C1C1C] hover:text-[#0C831F] transition cursor-pointer whitespace-nowrap"
          >
            Pantry{pantryCount > 0 ? ` (${pantryCount})` : ""}
          </button>

          <button
            type="button"
            onClick={() => onModeChange(mode === "store" ? "planner" : "store")}
            className={`text-[14px] font-medium transition cursor-pointer whitespace-nowrap ${
              mode === "planner"
                ? "text-[#0C831F] font-bold underline underline-offset-4"
                : "text-[#1C1C1C] hover:text-[#0C831F]"
            }`}
          >
            {mode === "store" ? "Meal Planner" : "Back to Store"}
          </button>

          <button
            type="button"
            onClick={onOpenCart}
            className="h-12 min-w-[112px] rounded-lg bg-[#0C831F] hover:bg-[#096918] text-white px-4 flex items-center justify-center gap-2.5 transition cursor-pointer"
          >
            <ShoppingCart className="w-5 h-5 stroke-[2.2]" />
            {cartCount > 0 ? (
              <div className="text-left leading-tight">
                <div className="text-[13px] font-bold">
                  {cartCount} {cartCount === 1 ? "item" : "items"}
                </div>
                <div className="text-[13px] font-bold">₹{cartTotal.toFixed(0)}</div>
              </div>
            ) : (
              <span className="text-[14px] font-bold">My Cart</span>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
