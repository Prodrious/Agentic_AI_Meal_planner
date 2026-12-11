"use client";

import React from "react";
import { BatchPrepTask } from "@/types/mealPlan";
import { Timer, Refrigerator, Layers } from "lucide-react";

interface BatchPrepGuideProps {
  tasks: BatchPrepTask[];
}

export default function BatchPrepGuide({ tasks }: BatchPrepGuideProps) {
  if (!tasks || tasks.length === 0) {
    return (
      <div className="rounded-2xl border border-stone-200 bg-white p-6 text-center text-sm text-stone-500">
        No batch-prep tasks generated for this plan.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {tasks.map((task, idx) => (
        <div
          key={`${task.task_title}-${idx}`}
          className="rounded-2xl border border-stone-200 bg-white p-5 space-y-3 shadow-xs"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                {task.prep_day}
              </span>
              <h3 className="text-base font-bold text-stone-900 mt-1.5">
                {task.task_title}
              </h3>
            </div>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-stone-600 bg-stone-100 px-2.5 py-1 rounded-lg shrink-0">
              <Timer className="w-3.5 h-3.5 text-amber-600" />
              {task.duration_mins}m
            </span>
          </div>

          {task.applies_to_meals.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-stone-600">
              <Layers className="w-3.5 h-3.5 text-stone-400" />
              {task.applies_to_meals.map((m, i) => (
                <span
                  key={i}
                  className="bg-stone-100 px-2 py-0.5 rounded-md font-medium"
                >
                  {m}
                </span>
              ))}
            </div>
          )}

          <ol className="space-y-1.5 text-xs text-stone-700 list-decimal list-inside leading-relaxed">
            {task.instructions.map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ol>

          <div className="rounded-xl bg-amber-50/60 border border-amber-100 p-3 flex items-start gap-2 text-xs text-amber-950">
            <Refrigerator className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold">{task.storage_method}</span>
              <span className="text-amber-800"> • Keeps {task.shelf_life}</span>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
