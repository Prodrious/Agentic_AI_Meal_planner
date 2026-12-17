import { CuisineStyle, MealItem, MealPlanResponse } from "@/types/mealPlan";

export interface DishPhoto {
  src: string;
  alt: string;
}

const DISH_RULES: { keywords: string[]; src: string }[] = [
  {
    keywords: ["egg", "omelette", "bhurji", "anda", "mutta"],
    src: "/images/dishes/egg_curry.jpg",
  },
  {
    keywords: ["chicken", "fish", "prawn", "mutton", "keema", "meenkari", "nadan", "sardine", "mackerel", "chettinad"],
    src: "/images/dishes/chicken_curry.jpg",
  },
  {
    keywords: ["appam", "idiappam", "idiyappam", "vellayappam"],
    src: "/images/dishes/appam_stew.jpg",
  },
  {
    keywords: ["puttu", "kadala"],
    src: "/images/dishes/puttu_kadala.jpg",
  },
  {
    keywords: ["sambar", "rasam", "kootu", "poriyal"],
    src: "/images/dishes/sambar_thoran.jpg",
  },
  {
    keywords: ["matta", "thoran", "avial", "olan", "moru", "sadya", "erissery", "pachadi"],
    src: "/images/dishes/kerala_meals.jpg",
  },
  {
    keywords: ["idli", "vada"],
    src: "/images/dishes/idli_sambar.jpg",
  },
  {
    keywords: ["dosa", "uttapam", "pesarattu", "adai", "chutney"],
    src: "/images/dishes/dosa_idli_sambar.jpg",
  },
  {
    keywords: ["pongal", "upma", "khichdi", "bisibele", "curd rice", "lemon rice", "tamarind rice"],
    src: "/images/dishes/pongal_upma.jpg",
  },
  {
    keywords: ["poha", "paratha", "dalia", "cheela", "thepla"],
    src: "/images/dishes/poha_paratha.jpg",
  },
  {
    keywords: ["rajma", "chawal", "pulao", "biryani"],
    src: "/images/dishes/rajma_chawal.jpg",
  },
  {
    keywords: ["paneer", "palak", "chole"],
    src: "/images/dishes/paneer_rajma.jpg",
  },
  {
    keywords: ["roti", "phulka", "chapati", "dal", "parippu", "sabzi", "aloo", "gobi", "bhindi", "raita"],
    src: "/images/dishes/roti_dal_sabzi.jpg",
  },
  {
    keywords: ["stew"],
    src: "/images/dishes/appam_stew.jpg",
  },
];

const CUISINE_FALLBACKS: Record<CuisineStyle, string[]> = {
  south_indian: [
    "/images/dishes/dosa_idli_sambar.jpg",
    "/images/dishes/sambar_thoran.jpg",
    "/images/dishes/pongal_upma.jpg",
    "/images/dishes/appam_stew.jpg",
    "/images/dishes/kerala_meals.jpg",
    "/images/dishes/puttu_kadala.jpg",
  ],
  north_indian: [
    "/images/dishes/poha_paratha.jpg",
    "/images/dishes/roti_dal_sabzi.jpg",
    "/images/dishes/paneer_rajma.jpg",
  ],
};

export function getDishImage(
  meal: Pick<MealItem, "dish_name" | "slot" | "is_veg">,
  cuisineStyle: CuisineStyle = "south_indian"
): DishPhoto {
  const haystack = meal.dish_name.toLowerCase();

  if (!meal.is_veg) {
    if (haystack.includes("egg") || haystack.includes("mutta")) {
      return { src: "/images/dishes/egg_curry.jpg", alt: meal.dish_name };
    }
    if (
      haystack.includes("chicken") ||
      haystack.includes("fish") ||
      haystack.includes("prawn") ||
      haystack.includes("mutton") ||
      haystack.includes("keema")
    ) {
      return { src: "/images/dishes/chicken_curry.jpg", alt: meal.dish_name };
    }
  }

  for (const rule of DISH_RULES) {
    if (rule.keywords.some((kw) => haystack.includes(kw))) {
      return { src: rule.src, alt: meal.dish_name };
    }
  }

  const slotLower = meal.slot.toLowerCase();
  const fallbacks = CUISINE_FALLBACKS[cuisineStyle] || CUISINE_FALLBACKS.south_indian;
  if (slotLower.includes("breakfast")) {
    return { src: fallbacks[0], alt: meal.dish_name };
  }
  if (slotLower.includes("lunch")) {
    return { src: fallbacks[1], alt: meal.dish_name };
  }
  return { src: fallbacks[2], alt: meal.dish_name };
}

export function getHeroDishImages(plan: MealPlanResponse): DishPhoto[] {
  const cuisine = plan.request.cuisine_style;
  const chosen: DishPhoto[] = [];
  const seenSrc = new Set<string>();

  for (const day of plan.days) {
    for (const meal of day.meals) {
      const photo = getDishImage(meal, cuisine);
      if (!seenSrc.has(photo.src)) {
        seenSrc.add(photo.src);
        chosen.push(photo);
      }
      if (chosen.length === 3) return chosen;
    }
  }

  for (const fallbackSrc of CUISINE_FALLBACKS[cuisine] || CUISINE_FALLBACKS.south_indian) {
    if (!seenSrc.has(fallbackSrc)) {
      seenSrc.add(fallbackSrc);
      chosen.push({ src: fallbackSrc, alt: `${cuisine} meal` });
    }
    if (chosen.length === 3) break;
  }

  return chosen;
}
