"use client";

import React from "react";
import { AgentStreamEvent } from "@/types/mealPlan";
import { CheckCircle2, Loader2, RefreshCw, AlertTriangle, Bot } from "lucide-react";

interface AgentTimelineProps {
  events: AgentStreamEvent[];
  isGenerating: boolean;
}

const PIPELINE_STEPS = [
  { id: "menu_architect", label: "Menu Architect" },
  { id: "recipe_prep_agent", label: "Recipe & Prep" },
  { id: "cost_auditor", label: "Budget Auditor" },
  { id: "budget_refiner", label: "Budget Refiner" },
  { id: "batch_prep_strategist", label: "Batch Prep Guide" },
];

export default function AgentTimeline({ events, isGenerating }: AgentTimelineProps) {
  if (events.length === 0 && !isGenerating) return null;

  const completedNodes = new Set(
    events.filter((e) => e.event === "node_completed" && e.node).map((e) => e.node!)
  );
  const activeNode = [...events]
    .reverse()
    .find((e) => e.event === "node_started")?.node;
  const lastAudit = [...events]
    .reverse()
    .find((e) => e.event === "budget_audit");
  const latestMessage = events[events.length - 1]?.message || "Initializing agents...";

  return (
    <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Bot className="w-4 h-4 text-amber-700" />
          <span className="text-sm font-semibold text-stone-900">
            LangGraph Agent Workflow
          </span>
        </div>
        <span className="text-xs font-medium text-amber-800 bg-amber-100 px-2.5 py-1 rounded-full">
          {isGenerating ? latestMessage : "Workflow complete"}
        </span>
      </div>

      {/* Stepper pills */}
      <div className="flex flex-wrap gap-2">
        {PIPELINE_STEPS.map((step) => {
          const isDone = completedNodes.has(step.id);
          const isActive = isGenerating && activeNode === step.id && !isDone;
          const isRefineSkipped =
            step.id === "budget_refiner" &&
            !isDone &&
            !isActive &&
            completedNodes.has("batch_prep_strategist");

          if (isRefineSkipped) return null;

          return (
            <div
              key={step.id}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium border ${
                isDone
                  ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                  : isActive
                  ? "bg-white border-amber-400 text-amber-900 shadow-xs"
                  : "bg-white/60 border-stone-200 text-stone-400"
              }`}
            >
              {isDone ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              ) : isActive ? (
                step.id === "budget_refiner" ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-amber-600" />
                ) : (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-600" />
                )
              ) : (
                <span className="w-2 h-2 rounded-full bg-stone-300" />
              )}
              {step.label}
            </div>
          );
        })}
      </div>

      {lastAudit && (
        <div
          className={`flex items-center gap-2 text-xs font-medium rounded-xl px-3 py-2 border ${
            lastAudit.within_budget
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-orange-50 border-orange-200 text-orange-800"
          }`}
        >
          {lastAudit.within_budget ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span>{lastAudit.message}</span>
        </div>
      )}
    </div>
  );
}
