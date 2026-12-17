"use client";

import React, { useState } from "react";
import Image from "next/image";
import { PantryItem } from "@/types/mealPlan";
import { X, Trash2, Plus, ChevronRight } from "lucide-react";

interface PantryDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  pantry: PantryItem[];
  onUpsertItem: (name: string, quantity: number, unit: string) => Promise<void>;
  onDeleteItem: (canonicalIngredient: string) => Promise<void>;
  onPlanWithPantry: (ingredients: string[]) => void;
}

function formatExpiryLabel(isoDate: string): { text: string; urgent: boolean } {
  const diffMs = new Date(isoDate).getTime() - Date.now();
  const days = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
  if (days <= 0) return { text: "Use today", urgent: true };
  if (days <= 3) return { text: `Use within ${days}d`, urgent: true };
  if (days <= 14) return { text: `Fresh ~${days}d`, urgent: false };
  return { text: "Pantry staple", urgent: false };
}

export default function PantryDrawer({
  isOpen,
  onClose,
  pantry,
  onUpsertItem,
  onDeleteItem,
  onPlanWithPantry,
}: PantryDrawerProps) {
  const [name, setName] = useState("");
  const [qty, setQty] = useState("500");
  const [unit, setUnit] = useState("g");
  const [isSaving, setIsSaving] = useState(false);

  if (!isOpen) return null;

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setIsSaving(true);
    try {
      await onUpsertItem(name.trim(), Math.max(1, Number(qty) || 100), unit);
      setName("");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/45 animate-backdrop-in">
      <div className="w-full max-w-[420px] bg-[#F5F7FD] h-full flex flex-col shadow-2xl animate-drawer-in">
        <div className="bg-white px-5 py-4 border-b border-[#EEEEEE] flex items-center justify-between">
          <div>
            <h3 className="text-[17px] font-extrabold text-[#1C1C1C]">Home Pantry</h3>
            <p className="text-[11px] text-[#666666]">
              Auto-updated from orders &amp; cooked meals
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close pantry"
            className="p-1 text-[#1C1C1C] hover:bg-[#F5F5F5] rounded-md cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {/* Manual Add Form */}
          <form
            onSubmit={handleAdd}
            className="rounded-xl bg-white border border-[#EEEEEE] p-3.5 space-y-2.5"
          >
            <div className="text-xs font-bold text-[#1C1C1C]">Add existing kitchen item</div>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="e.g. onion, matta rice, curd"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="flex-1 h-9 rounded-lg border border-[#E0E0E0] bg-[#F8F8F8] px-2.5 text-xs focus:bg-white focus:border-[#0C831F] focus:outline-none"
              />
              <input
                type="number"
                min={1}
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                className="w-16 h-9 rounded-lg border border-[#E0E0E0] bg-[#F8F8F8] px-2 text-xs font-semibold focus:bg-white focus:border-[#0C831F] focus:outline-none"
              />
              <select
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                className="h-9 rounded-lg border border-[#E0E0E0] bg-[#F8F8F8] px-1.5 text-xs font-semibold focus:outline-none"
              >
                <option value="g">g</option>
                <option value="kg">kg</option>
                <option value="ml">ml</option>
                <option value="l">l</option>
                <option value="pcs">pcs</option>
                <option value="bunch">bunch</option>
              </select>
              <button
                type="submit"
                disabled={isSaving || !name.trim()}
                className="h-9 px-3 rounded-lg bg-[#0C831F] hover:bg-[#096918] text-white text-xs font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" />
                Add
              </button>
            </div>
          </form>

          {pantry.length === 0 ? (
            <div className="rounded-xl bg-white border border-[#E8E8E8] py-12 px-6 text-center space-y-2">
              <p className="text-sm font-bold text-[#1C1C1C]">Your pantry ledger is empty</p>
              <p className="text-xs text-[#666666]">
                Place an order in Quick Store or add items above—cooked meals will
                automatically deduct ingredients from here.
              </p>
            </div>
          ) : (
            <>
              <button
                type="button"
                onClick={() =>
                  onPlanWithPantry(pantry.map((p) => p.canonical_ingredient))
                }
                className="w-full rounded-xl bg-white border border-[#EEEEEE] hover:border-[#0C831F] p-3.5 flex items-center justify-between text-left transition cursor-pointer"
              >
                <div>
                  <div className="text-[13px] font-bold text-[#1C1C1C]">
                    Plan meals using {pantry.length} pantry items
                  </div>
                  <div className="text-[11px] text-[#666666]">
                    Prioritize what you already have at home
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-[#0C831F]" />
              </button>

              <div className="rounded-xl bg-white border border-[#EEEEEE] divide-y divide-[#F2F2F2]">
                {pantry.map((item) => {
                  const expiry = formatExpiryLabel(item.estimated_expiry_at);
                  return (
                    <div
                      key={item.canonical_ingredient}
                      className="p-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="h-12 w-12 rounded-lg border border-[#EEEEEE] bg-white p-1 shrink-0 flex items-center justify-center">
                          <Image
                            src={item.image_url || "/images/products/pantry.jpg"}
                            alt={item.display_name}
                            width={40}
                            height={40}
                            className="h-9 w-9 object-contain"
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="text-[13px] font-bold text-[#1C1C1C] truncate">
                            {item.display_name}
                          </div>
                          <div className="text-[11px] text-[#666666]">
                            <strong className="text-[#1C1C1C]">
                              {item.remaining_qty} {item.unit}
                            </strong>{" "}
                            •{" "}
                            {item.last_order_id
                              ? `Order #${item.last_order_id}`
                              : "Manual"}
                          </div>
                          <div
                            className={`text-[10px] font-semibold mt-0.5 ${
                              expiry.urgent ? "text-amber-700" : "text-[#0C831F]"
                            }`}
                          >
                            {expiry.text}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => onDeleteItem(item.canonical_ingredient)}
                        aria-label={`Remove ${item.display_name}`}
                        className="text-[#999999] hover:text-rose-600 p-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
