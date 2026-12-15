"use client";

import React from "react";
import { AgentStreamEvent } from "@/types/mealPlan";
import { CheckCircle2, Loader2 } from "lucide-react";

interface AgentTimelineProps {
  events: AgentStreamEvent[];
  isGenerating: boolean;
}

const PIPELINE_STEPS = [
  { id: "pantry_inspector", label: "Pantry Rescue" },
  { id: "menu_architect", label: "Menu Outline" },
  { id: "recipe_prep_agent", label: "Recipes & Scaling" },
  { id: "cost_auditor", label: "Budget Audit" },
  { id: "budget_refiner", label: "Budget Adjustment" },
  { id: "batch_prep_strategist", label: "Prep Schedule" },
];

export default function AgentTimeline({ events, isGenerating }: AgentTimelineProps) {
  if (events.length === 0 && !isGenerating) return null;

  const completedNodes = new Set(
    events.filter((e) => e.event === "node_completed" && e.node).map((e) => e.node!)
  );
  const activeNode = [...events]
    .reverse()
    .find((e) => e.event === "node_started")?.node;
  const lastAudit = [...events].reverse().find((e) => e.event === "budget_audit");
  const latestMessage = events[events.length - 1]?.message || "Starting...";

  return (
    <div className="rounded-xl border border-[#E8E8E8] bg-[#FAFAFA] p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-bold text-[#1C1C1C]">Planning Progress</span>
        <span className="text-[#666666]">
          {isGenerating ? latestMessage : "Complete"}
        </span>
      </div>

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
              className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold border ${
                isDone
                  ? "bg-[#F7FFF9] border-[#0C831F]/30 text-[#0C831F]"
                  : isActive
                  ? "bg-white border-[#1C1C1C] text-[#1C1C1C]"
                  : "bg-white border-[#EEEEEE] text-[#828282]"
              }`}
            >
              {isDone ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-[#0C831F]" />
              ) : isActive ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0C831F]" />
              ) : (
                <span className="w-1.5 h-1.5 rounded-full bg-[#CCCCCC]" />
              )}
              {step.label}
            </div>
          );
        })}
      </div>

      {lastAudit && (
        <div className="text-xs font-medium text-[#1C1C1C] border-t border-[#EEEEEE] pt-2">
          {lastAudit.message}
        </div>
      )}
    </div>
  );
}
