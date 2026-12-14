"use client";

import React from "react";
import { BatchPrepTask } from "@/types/mealPlan";

interface BatchPrepGuideProps {
  tasks: BatchPrepTask[];
}

export default function BatchPrepGuide({ tasks }: BatchPrepGuideProps) {
  if (!tasks || tasks.length === 0) {
    return (
      <div className="rounded-xl border border-[#E8E8E8] bg-white p-6 text-center text-sm text-[#666666]">
        No batch-prep tasks generated for this plan.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {tasks.map((task, idx) => (
        <div
          key={`${task.task_title}-${idx}`}
          className="rounded-xl border border-[#E8E8E8] bg-white p-4 space-y-3"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-xs font-semibold text-[#0C831F]">
                {task.prep_day} • {task.duration_mins} mins
              </div>
              <h3 className="text-[15px] font-bold text-[#1C1C1C] mt-0.5">
                {task.task_title}
              </h3>
            </div>
          </div>

          {task.applies_to_meals.length > 0 && (
            <div className="text-[11px] text-[#666666]">
              For: {task.applies_to_meals.join(", ")}
            </div>
          )}

          <ol className="space-y-1.5 text-xs text-[#1C1C1C] list-decimal list-inside leading-relaxed">
            {task.instructions.map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ol>

          <div className="rounded-lg bg-[#F8F8F8] border border-[#EEEEEE] p-2.5 text-xs text-[#4F4F4F]">
            <strong className="text-[#1C1C1C]">{task.storage_method}</strong> • Keeps{" "}
            {task.shelf_life}
          </div>
        </div>
      ))}
    </div>
  );
}
