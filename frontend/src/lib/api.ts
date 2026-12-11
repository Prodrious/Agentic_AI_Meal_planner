import {
  AgentStreamEvent,
  MealPlanRequest,
  MealPlanResponse,
  SavedPlanSummary,
  SwapMealRequest,
} from "@/types/mealPlan";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export async function generatePlanStream(
  request: MealPlanRequest,
  onEvent: (event: AgentStreamEvent) => void
): Promise<MealPlanResponse> {
  const response = await fetch(`${API_BASE}/api/plans/generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
  });

  if (!response.ok || !response.body) {
    const errText = await response.text();
    throw new Error(errText || `Failed to generate plan (${response.status})`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let completedPlan: MealPlanResponse | null = null;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split("\n\n");
    buffer = parts.pop() || "";

    for (const part of parts) {
      const line = part
        .split("\n")
        .find((l) => l.startsWith("data: "));
      if (!line) continue;

      const payload = JSON.parse(line.slice(6)) as AgentStreamEvent;
      onEvent(payload);

      if (payload.event === "error") {
        throw new Error(payload.message || "Agent execution failed.");
      }
      if (payload.event === "plan_completed" && payload.plan) {
        completedPlan = payload.plan;
      }
    }
  }

  if (!completedPlan) {
    throw new Error("Stream ended before returning a completed meal plan.");
  }
  return completedPlan;
}

export async function fetchSavedPlans(): Promise<SavedPlanSummary[]> {
  const res = await fetch(`${API_BASE}/api/plans`);
  if (!res.ok) throw new Error("Could not load saved plans.");
  return res.json();
}

export async function fetchPlanById(planId: string): Promise<MealPlanResponse> {
  const res = await fetch(`${API_BASE}/api/plans/${planId}`);
  if (!res.ok) throw new Error("Could not load selected plan.");
  return res.json();
}

export async function swapMealInPlan(
  planId: string,
  swapReq: SwapMealRequest
): Promise<MealPlanResponse> {
  const res = await fetch(`${API_BASE}/api/plans/${planId}/swap-meal`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(swapReq),
  });
  if (!res.ok) {
    const detail = await res.text();
    throw new Error(detail || "Failed to swap meal.");
  }
  return res.json();
}

export async function deleteSavedPlan(planId: string): Promise<void> {
  const res = await fetch(`${API_BASE}/api/plans/${planId}`, {
    method: "DELETE",
  });
  if (!res.ok) throw new Error("Failed to delete saved plan.");
}
