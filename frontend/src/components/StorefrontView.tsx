"use client";

import React, { useMemo } from "react";
import Image from "next/image";
import { CartResponse, MealPlanResponse, OrderResponse, ProductSKU } from "@/types/mealPlan";
import { Clock, Minus, Plus, ChevronLeft, ChevronRight } from "lucide-react";

interface StorefrontViewProps {
  products: ProductSKU[];
  isLoading: boolean;
  selectedCategory: string;
  onCategoryChange: (cat: string) => void;
  searchQuery: string;
  cart: CartResponse;
  onUpdateQty: (skuId: string, qty: number) => void;
  onOpenPlanner: () => void;
  recentOrders: OrderResponse[];
  activePlan?: MealPlanResponse | null;
}

const CATEGORY_TILES = [
  {
    id: "produce",
    label: "Vegetables & Fruits",
    image: "/images/categories/produce.jpg",
  },
  {
    id: "dairy",
    label: "Dairy & Paneer",
    image: "/images/categories/dairy.jpg",
  },
  {
    id: "grains",
    label: "Atta, Rice & Dal",
    image: "/images/categories/grains.jpg",
  },
  {
    id: "protein",
    label: "Meat, Fish & Eggs",
    image: "/images/categories/protein.jpg",
  },
  {
    id: "spices_oils",
    label: "Oil & Masalas",
    image: "/images/categories/spices.jpg",
  },
  {
    id: "pantry",
    label: "Pantry Staples",
    image: "/images/categories/pantry.jpg",
  },
];

const SHELF_ORDER = [
  { id: "dairy", title: "Dairy & Paneer" },
  { id: "produce", title: "Vegetables & Fruits" },
  { id: "grains", title: "Atta, Rice & Dal" },
  { id: "protein", title: "Meat, Fish & Eggs" },
  { id: "spices_oils", title: "Oil & Masalas" },
  { id: "pantry", title: "Pantry Staples" },
];

function ProductCard({
  sku,
  qty,
  onUpdateQty,
  fixedWidth = false,
}: {
  sku: ProductSKU;
  qty: number;
  onUpdateQty: (skuId: string, qty: number) => void;
  fixedWidth?: boolean;
}) {
  return (
    <div
      className={`${
        fixedWidth ? "w-[178px] sm:w-[190px] shrink-0" : "w-full"
      } relative bg-white border border-[#E8E8E8] rounded-lg p-3 flex flex-col justify-between hover:shadow-[0_2px_10px_rgba(0,0,0,0.06)] transition`}
    >
      {sku.discount_pct > 0 && (
        <div className="absolute top-0 left-3 z-10 bg-[#256FEF] text-white text-[9px] font-extrabold px-1.5 py-0.5 rounded-b">
          {sku.discount_pct}% OFF
        </div>
      )}

      {/* Clean White Studio Image */}
      <div className="h-[132px] w-full flex items-center justify-center bg-white mb-2 overflow-hidden">
        <Image
          src={sku.image_url || "/images/products/pantry.jpg"}
          alt={sku.name}
          width={126}
          height={126}
          className="h-[120px] w-[120px] object-contain"
        />
      </div>

      {/* Text Body */}
      <div className="flex-1 flex flex-col">
        <div className="inline-flex items-center gap-1 bg-[#F8F8F8] text-[#363636] text-[9px] font-bold uppercase px-1.5 py-0.5 rounded w-fit">
          <Clock className="w-2.5 h-2.5 text-[#363636]" />
          {sku.delivery_mins} MINS
        </div>

        <h3 className="text-[13px] font-semibold text-[#1F1F1F] leading-[18px] line-clamp-2 min-h-[36px] mt-1.5">
          {sku.name}
        </h3>

        <div className="text-[12px] text-[#666666] mt-1">{sku.pack_label}</div>
      </div>

      {/* Price & Blinkit ADD / Stepper */}
      <div className="mt-3 flex items-center justify-between gap-2">
        <div className="leading-tight">
          <div className="text-[13px] font-bold text-[#1F1F1F]">
            ₹{sku.price_inr.toFixed(0)}
          </div>
          {sku.mrp_inr > sku.price_inr && (
            <div className="text-[11px] text-[#828282] line-through">
              ₹{sku.mrp_inr.toFixed(0)}
            </div>
          )}
        </div>

        {qty === 0 ? (
          <button
            type="button"
            onClick={() => onUpdateQty(sku.sku_id, 1)}
            className="h-[32px] w-[68px] rounded-md border border-[#318616] bg-[#F7FFF9] hover:bg-[#318616] text-[#318616] hover:text-white text-[13px] font-bold transition cursor-pointer"
          >
            ADD
          </button>
        ) : (
          <div className="h-[32px] w-[68px] rounded-md bg-[#318616] text-white flex items-center justify-between px-1.5 text-[13px] font-bold">
            <button
              type="button"
              onClick={() => onUpdateQty(sku.sku_id, qty - 1)}
              aria-label={`Decrease ${sku.name}`}
              className="p-0.5 hover:opacity-80 cursor-pointer"
            >
              <Minus className="w-3.5 h-3.5 stroke-[2.5]" />
            </button>
            <span>{qty}</span>
            <button
              type="button"
              onClick={() => onUpdateQty(sku.sku_id, qty + 1)}
              aria-label={`Increase ${sku.name}`}
              className="p-0.5 hover:opacity-80 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export default function StorefrontView({
  products,
  isLoading,
  selectedCategory,
  onCategoryChange,
  searchQuery,
  cart,
  onUpdateQty,
  onOpenPlanner,
  recentOrders,
  activePlan = null,
}: StorefrontViewProps) {
  const qtyBySku = useMemo(
    () => new Map(cart.items.map((item) => [item.sku.sku_id, item.quantity])),
    [cart.items]
  );

  const isFiltering = selectedCategory !== "all" || searchQuery.trim().length > 0;

  const groupedByShelf = useMemo(() => {
    const map: Record<string, ProductSKU[]> = {};
    for (const p of products) {
      map[p.category] = map[p.category] || [];
      map[p.category].push(p);
    }
    return map;
  }, [products]);

  const activeCategoryTitle =
    CATEGORY_TILES.find((c) => c.id === selectedCategory)?.label || "Search Results";

  return (
    <div className="space-y-8 pb-12">
      {/* Main Blinkit-style Promotional Banner */}
      {!isFiltering && (
        <section className="rounded-2xl bg-[#0C831F] overflow-hidden grid grid-cols-1 md:grid-cols-12 items-center">
          <div className="md:col-span-7 p-6 sm:p-9 text-white space-y-3">
            <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight leading-tight">
              Stock up on daily groceries
            </h1>
            <p className="text-sm sm:text-base text-white/90 max-w-lg">
              Fresh produce, dairy, rice, and regional spices in 10 minutes—or
              build a budget-audited meal plan and fill your cart in one click.
            </p>
            <div className="pt-2">
              <button
                type="button"
                onClick={onOpenPlanner}
                className="rounded-lg bg-white hover:bg-[#F8CB46] text-[#1C1C1C] font-bold text-sm px-5 py-2.5 transition cursor-pointer"
              >
                Open Meal Planner
              </button>
            </div>
          </div>
          <div className="md:col-span-5 h-48 sm:h-60 relative bg-[#0A6E1A] flex items-center justify-center p-4 gap-3">
            <div className="h-36 w-36 sm:h-44 sm:w-44 rounded-2xl overflow-hidden bg-white p-1.5 shadow-sm">
              <Image
                src="/images/categories/produce.jpg"
                alt="Fresh Indian produce"
                width={180}
                height={180}
                className="w-full h-full object-cover rounded-xl"
              />
            </div>
            <div className="h-36 w-36 sm:h-44 sm:w-44 rounded-2xl overflow-hidden bg-white p-1.5 shadow-sm">
              <Image
                src="/images/categories/spices.jpg"
                alt="Oils and Indian spices"
                width={180}
                height={180}
                className="w-full h-full object-cover rounded-xl"
              />
            </div>
          </div>
        </section>
      )}

      {/* Active Meal Plan Quick Resume Bar */}
      {!isFiltering && activePlan && (
        <button
          type="button"
          onClick={onOpenPlanner}
          className="w-full rounded-xl border border-[#E8E8E8] bg-[#F7FFF9] hover:border-[#0C831F] px-4 py-3 flex items-center justify-between text-left transition cursor-pointer"
        >
          <div className="text-xs sm:text-sm text-[#1C1C1C]">
            <strong className="text-[#0C831F]">Active Meal Plan:</strong>{" "}
            <span className="capitalize">
              {activePlan.request.cuisine_style.replace("_", " ")}
            </span>{" "}
            ({activePlan.request.days} days, {activePlan.grocery_list.length} grocery
            items • ₹{activePlan.total_estimated_cost_inr.toFixed(0)})
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-bold text-[#0C831F] shrink-0">
            View Plan
            <ChevronRight className="w-4 h-4" />
          </span>
        </button>
      )}

      {/* Blinkit Category Tiles */}
      <section className="grid grid-cols-3 sm:grid-cols-6 gap-3.5">
        {CATEGORY_TILES.map((tile) => {
          const active = selectedCategory === tile.id;
          return (
            <button
              key={tile.id}
              type="button"
              onClick={() =>
                onCategoryChange(active ? "all" : tile.id)
              }
              className="group text-center space-y-2 cursor-pointer"
            >
              <div
                className={`aspect-square rounded-2xl bg-[#F2F6FC] p-2 overflow-hidden border transition ${
                  active
                    ? "border-[#0C831F] ring-2 ring-[#0C831F]/20"
                    : "border-transparent group-hover:border-[#D4DCEB]"
                }`}
              >
                <Image
                  src={tile.image}
                  alt={tile.label}
                  width={180}
                  height={180}
                  className="w-full h-full object-cover rounded-xl group-hover:scale-105 transition-transform"
                />
              </div>
              <div
                className={`text-[13px] leading-snug ${
                  active
                    ? "font-bold text-[#0C831F]"
                    : "font-semibold text-[#1F1F1F]"
                }`}
              >
                {tile.label}
              </div>
            </button>
          );
        })}
      </section>

      {/* Product Catalog: Horizontal Aisle Shelves OR Filtered Grid */}
      {isLoading ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-3.5">
          {Array.from({ length: 12 }).map((_, idx) => (
            <div
              key={idx}
              className="h-64 rounded-lg border border-[#E8E8E8] bg-[#FAFAFA] animate-pulse"
            />
          ))}
        </div>
      ) : isFiltering ? (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              {selectedCategory !== "all" && (
                <button
                  type="button"
                  onClick={() => onCategoryChange("all")}
                  className="inline-flex items-center gap-1 text-sm font-semibold text-[#0C831F] hover:underline cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                  All Aisles
                </button>
              )}
              <h2 className="text-[22px] font-bold text-[#1C1C1C]">
                {searchQuery.trim()
                  ? `Results for "${searchQuery.trim()}"`
                  : activeCategoryTitle}
              </h2>
            </div>
            <span className="text-xs text-[#666666]">
              {products.length} items
            </span>
          </div>

          {products.length === 0 ? (
            <div className="rounded-xl border border-[#EEEEEE] p-10 text-center text-sm text-[#666666]">
              No matching groceries found.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3.5">
              {products.map((sku) => (
                <ProductCard
                  key={sku.sku_id}
                  sku={sku}
                  qty={qtyBySku.get(sku.sku_id) || 0}
                  onUpdateQty={onUpdateQty}
                />
              ))}
            </div>
          )}
        </section>
      ) : (
        <div className="space-y-9">
          {SHELF_ORDER.map((shelf) => {
            const items = groupedByShelf[shelf.id] || [];
            if (items.length === 0) return null;
            return (
              <section key={shelf.id} className="space-y-3.5">
                <div className="flex items-center justify-between">
                  <h2 className="text-[20px] sm:text-[22px] font-bold text-[#1C1C1C]">
                    {shelf.title}
                  </h2>
                  <button
                    type="button"
                    onClick={() => onCategoryChange(shelf.id)}
                    className="text-[15px] font-semibold text-[#0C831F] hover:underline cursor-pointer"
                  >
                    see all
                  </button>
                </div>

                <div className="flex gap-3.5 overflow-x-auto no-scrollbar pb-1">
                  {items.slice(0, 10).map((sku) => (
                    <ProductCard
                      key={sku.sku_id}
                      sku={sku}
                      qty={qtyBySku.get(sku.sku_id) || 0}
                      onUpdateQty={onUpdateQty}
                      fixedWidth
                    />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Recent Orders */}
      {recentOrders.length > 0 && (
        <section className="border-t border-[#EEEEEE] pt-6 space-y-3">
          <h3 className="text-[18px] font-bold text-[#1C1C1C]">Recent Orders</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {recentOrders.slice(0, 3).map((ord) => (
              <div
                key={ord.order_id}
                className="rounded-lg border border-[#E8E8E8] bg-[#FAFAFA] p-3.5 text-xs space-y-1"
              >
                <div className="flex items-center justify-between font-bold text-[#1C1C1C]">
                  <span>Order #{ord.order_id}</span>
                  <span className="text-[#0C831F]">₹{ord.total_inr.toFixed(0)}</span>
                </div>
                <div className="text-[#666666]">
                  {ord.items.reduce((sum, i) => sum + i.quantity, 0)} items • Arriving in{" "}
                  {ord.eta_mins} mins
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
