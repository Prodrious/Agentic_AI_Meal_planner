"use client";

import React from "react";
import Image from "next/image";
import { CartResponse, OrderResponse } from "@/types/mealPlan";
import { X, Minus, Plus, CheckCircle2, Clock, ChevronRight } from "lucide-react";

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  cart: CartResponse;
  onUpdateQty: (skuId: string, qty: number) => void;
  onClearCart: () => void;
  onCheckout: () => Promise<void>;
  isCheckingOut: boolean;
  confirmedOrder: OrderResponse | null;
  onPlanWithCart: (ingredients: string[]) => void;
  onOpenPantry?: () => void;
}

export default function CartDrawer({
  isOpen,
  onClose,
  cart,
  onUpdateQty,
  onClearCart,
  onCheckout,
  isCheckingOut,
  confirmedOrder,
  onPlanWithCart,
  onOpenPantry,
}: CartDrawerProps) {
  if (!isOpen) return null;

  const cartIngredientNames = cart.items.map((i) => i.sku.canonical_ingredient);

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/45 animate-backdrop-in">
      <div className="w-full max-w-[420px] bg-[#F5F7FD] h-full flex flex-col shadow-2xl animate-drawer-in">
        {/* Header */}
        <div className="bg-white px-5 py-4 border-b border-[#EEEEEE] flex items-center justify-between">
          <h3 className="text-[17px] font-extrabold text-[#1C1C1C]">My Cart</h3>
          <div className="flex items-center gap-3">
            {cart.items.length > 0 && !confirmedOrder && (
              <button
                type="button"
                onClick={onClearCart}
                className="text-xs font-semibold text-[#666666] hover:text-rose-600 cursor-pointer"
              >
                Clear
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close cart"
              className="p-1 text-[#1C1C1C] hover:bg-[#F5F5F5] rounded-md cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {confirmedOrder ? (
            <div className="rounded-xl bg-white border border-[#E8E8E8] p-5 space-y-4 text-center">
              <CheckCircle2 className="w-11 h-11 text-[#0C831F] mx-auto" />
              <div>
                <h4 className="text-lg font-extrabold text-[#1C1C1C]">
                  Order confirmed • Arriving in {confirmedOrder.eta_mins} mins
                </h4>
                <p className="text-xs text-[#666666] mt-1">
                  Order #{confirmedOrder.order_id} • Paid ₹
                  {confirmedOrder.total_inr.toFixed(0)}
                </p>
              </div>
              <div className="border-t border-[#EEEEEE] pt-3 text-left space-y-2 max-h-60 overflow-y-auto">
                {confirmedOrder.items.map((item) => (
                  <div
                    key={item.sku_id}
                    className="flex items-center justify-between text-xs text-[#1C1C1C]"
                  >
                    <span>
                      {item.name} ({item.pack_label}) × {item.quantity}
                    </span>
                    <span className="font-bold">₹{item.line_total_inr.toFixed(0)}</span>
                  </div>
                ))}
              </div>
              {onOpenPantry && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenPantry();
                  }}
                  className="w-full rounded-lg border border-[#0C831F] bg-[#F7FFF9] text-[#0C831F] py-2 text-xs font-bold hover:bg-[#0C831F] hover:text-white transition cursor-pointer"
                >
                  Stock credited to Home Pantry • View Pantry
                </button>
              )}
            </div>
          ) : cart.items.length === 0 ? (
            <div className="rounded-xl bg-white border border-[#E8E8E8] py-14 px-6 text-center space-y-2">
              <p className="text-sm font-bold text-[#1C1C1C]">Your cart is empty</p>
              <p className="text-xs text-[#666666]">
                Add items from the store or import missing ingredients from the Meal
                Planner.
              </p>
            </div>
          ) : (
            <>
              {/* Blinkit Delivery Card */}
              <div className="rounded-xl bg-white border border-[#EEEEEE] p-3.5 flex items-center gap-3">
                <div className="h-10 w-10 rounded-lg bg-[#F5F7FD] flex items-center justify-center shrink-0">
                  <Clock className="w-5 h-5 text-[#0C831F]" />
                </div>
                <div>
                  <div className="text-[14px] font-extrabold text-[#1C1C1C]">
                    Delivery in 10 minutes
                  </div>
                  <div className="text-[12px] text-[#666666]">
                    Shipment of {cart.total_items}{" "}
                    {cart.total_items === 1 ? "item" : "items"}
                  </div>
                </div>
              </div>

              {/* Cart Items List */}
              <div className="rounded-xl bg-white border border-[#EEEEEE] divide-y divide-[#F2F2F2]">
                {cart.items.map((item) => (
                  <div
                    key={item.sku.sku_id}
                    className="p-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="h-14 w-14 rounded-lg border border-[#EEEEEE] bg-white p-1 shrink-0 flex items-center justify-center">
                        <Image
                          src={item.sku.image_url || "/images/products/pantry.jpg"}
                          alt={item.sku.name}
                          width={48}
                          height={48}
                          className="h-11 w-11 object-contain"
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="text-[13px] font-semibold text-[#1F1F1F] leading-snug line-clamp-2">
                          {item.sku.name}
                        </div>
                        <div className="text-[11px] text-[#666666] mt-0.5">
                          {item.sku.pack_label}
                        </div>
                        <div className="text-[13px] font-bold text-[#1F1F1F] mt-0.5">
                          ₹{item.line_total_inr.toFixed(0)}
                        </div>
                      </div>
                    </div>

                    <div className="h-[32px] w-[72px] rounded-md bg-[#318616] text-white flex items-center justify-between px-2 text-xs font-bold shrink-0">
                      <button
                        type="button"
                        onClick={() => onUpdateQty(item.sku.sku_id, item.quantity - 1)}
                        className="p-0.5 cursor-pointer"
                      >
                        <Minus className="w-3.5 h-3.5 stroke-[2.5]" />
                      </button>
                      <span>{item.quantity}</span>
                      <button
                        type="button"
                        onClick={() => onUpdateQty(item.sku.sku_id, item.quantity + 1)}
                        className="p-0.5 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Plan Meals from Cart Link */}
              <button
                type="button"
                onClick={() => onPlanWithCart(cartIngredientNames)}
                className="w-full rounded-xl bg-white border border-[#EEEEEE] hover:border-[#0C831F] p-3.5 flex items-center justify-between text-left transition cursor-pointer"
              >
                <div>
                  <div className="text-[13px] font-bold text-[#1C1C1C]">
                    Plan meals with these {cart.items.length} items
                  </div>
                  <div className="text-[11px] text-[#666666]">
                    Send cart ingredients to the Meal Planner
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-[#0C831F]" />
              </button>

              {/* Blinkit Bill Details Card */}
              <div className="rounded-xl bg-white border border-[#EEEEEE] p-4 space-y-2 text-[12px]">
                <div className="text-[14px] font-extrabold text-[#1C1C1C] pb-1">
                  Bill details
                </div>
                <div className="flex justify-between text-[#4F4F4F]">
                  <span>Items total</span>
                  <span>₹{cart.total_mrp_inr.toFixed(0)}</span>
                </div>
                {cart.total_savings_inr > 0 && (
                  <div className="flex justify-between text-[#256FEF] font-semibold">
                    <span>MRP discount</span>
                    <span>-₹{cart.total_savings_inr.toFixed(0)}</span>
                  </div>
                )}
                <div className="flex justify-between text-[#4F4F4F]">
                  <span>Delivery charge</span>
                  <span className="text-[#0C831F] font-semibold">FREE</span>
                </div>
                <div className="border-t border-[#EEEEEE] pt-2 flex justify-between text-[14px] font-extrabold text-[#1C1C1C]">
                  <span>Grand total</span>
                  <span>₹{cart.subtotal_inr.toFixed(0)}</span>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Sticky Green Checkout Footer */}
        {cart.items.length > 0 && !confirmedOrder && (
          <div className="bg-white border-t border-[#EEEEEE] p-4">
            <button
              type="button"
              disabled={isCheckingOut}
              onClick={onCheckout}
              className="w-full h-12 rounded-xl bg-[#0C831F] hover:bg-[#096918] text-white px-4 flex items-center justify-between font-bold text-sm transition cursor-pointer disabled:opacity-60"
            >
              <div className="text-left leading-tight">
                <div className="text-[14px] font-extrabold">
                  ₹{cart.subtotal_inr.toFixed(0)}
                </div>
                <div className="text-[10px] font-medium uppercase tracking-wide text-white/80">
                  Total
                </div>
              </div>
              <span className="flex items-center gap-1 text-[14px]">
                {isCheckingOut ? "Placing Order..." : "Place Order"}
                <ChevronRight className="w-4 h-4" />
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
