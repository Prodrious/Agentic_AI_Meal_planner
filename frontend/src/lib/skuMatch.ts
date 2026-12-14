import { ProductSKU } from "@/types/mealPlan";

function clean(text: string): string {
  return text
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function findSkuForIngredient(
  ingredientName: string,
  catalog: ProductSKU[]
): ProductSKU | undefined {
  const target = clean(ingredientName);
  if (!target || catalog.length === 0) return undefined;

  const exact = catalog.find((s) => clean(s.canonical_ingredient) === target);
  if (exact) return exact;

  // Prefer longest canonical_ingredient match inside the ingredient string
  const sorted = [...catalog].sort(
    (a, b) => b.canonical_ingredient.length - a.canonical_ingredient.length
  );
  const contained = sorted.find((s) => {
    const canon = clean(s.canonical_ingredient);
    return target.includes(canon) || canon.includes(target);
  });
  if (contained) return contained;

  const targetTokens = new Set(target.split(" "));
  return sorted.find((s) => {
    const canonTokens = clean(s.canonical_ingredient).split(" ");
    return canonTokens.every((t) => targetTokens.has(t));
  });
}
