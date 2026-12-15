from app.models.schemas import CuisineStyle, DietType

CUISINE_GUIDANCE: dict[CuisineStyle, str] = {
    "kerala": (
        "Authentic Kerala home-style cuisine. Emphasize coconut oil, grated coconut, curry leaves, "
        "mustard seeds, shallots, ginger, green chillies, matta rice, puttu, appam, idiappam, kadala curry, "
        "parippu, thoran, avial, olan, sambar, rasam, moru curry. If non-veg is enabled, include Kerala-style "
        "egg roast, nadan chicken curry/roast, or sardine/mackerel/fish curry (using budget-appropriate proteins)."
    ),
    "north_indian": (
        "Authentic North Indian home-style cuisine. Emphasize whole wheat roti/phulka/paratha, jeera rice, "
        "poha, dalia, dal tadka, rajma, chole, aloo gobi, palak paneer/bhurji, mixed veg sabzi, raita. "
        "If non-veg is enabled, include egg bhurji/curry or homestyle chicken curry/keema."
    ),
    "south_indian": (
        "Authentic South Indian home-style cuisine (Tamil, Karnataka, Andhra/Telangana staples). Emphasize "
        "idli, dosa, uttapam, rava upma, ven pongal, pesarattu, sambar, rasam, coconut/tomato chutney, poriyal, "
        "kootu, lemon/tamarind/curd rice, bisibelebath. If non-veg is enabled, include egg masala or Chettinad chicken."
    ),
}


def get_slots_for_meals_per_day(meals_per_day: int) -> list[str]:
    mapping = {
        1: ["Main Meal"],
        2: ["Brunch / Lunch", "Dinner"],
        3: ["Breakfast", "Lunch", "Dinner"],
        4: ["Breakfast", "Lunch", "Evening Snack", "Dinner"],
        5: ["Breakfast", "Mid-Morning Snack", "Lunch", "Evening Snack", "Dinner"],
    }
    return mapping.get(meals_per_day, [f"Meal {i + 1}" for i in range(meals_per_day)])


def diet_rule(diet_type: DietType) -> str:
    if diet_type == "veg":
        return "STRICTLY VEGETARIAN: Do NOT include meat, poultry, fish, seafood, or eggs in any dish."
    return (
        "NON-VEG INCLUDED: Include balanced vegetarian and non-vegetarian dishes (eggs, chicken, or fish) "
        "appropriate for the budget and cuisine style."
    )


MENU_ARCHITECT_SYSTEM = """You are the Menu Architect Agent for an Indian Meal Prep Planner.
Design an authentic, practical, budget-conscious meal outline for the exact number of days and meals per day requested.
Guidelines:
1. Follow the single chosen cuisine style strictly (do not mix unrelated regional styles).
2. Respect the dietary rule strictly (veg vs non-veg).
3. Keep the total budget in mind! Estimate roughly how much each meal can cost per person and avoid putting expensive proteins (mutton, prawns, heavy paneer) in every meal if the budget is tight.
4. Design smart meal-prep continuity (e.g., making a larger batch of sambar/dal/chutney or rice base across two meals without feeling repetitive).
5. When expiring or leftover pantry ingredients are provided, schedule authentic dishes on Day 1–2 first to consume them before spoilage.
6. Every dish name must be a real, appetizing home-cooked Indian dish."""


RECIPE_PREP_SYSTEM = """You are the Recipe & Culinary Prep Agent.
Given a day-by-day menu outline, generate complete, realistic scaled ingredient lists and clear step-by-step preparation instructions ("how to prepare the item") for the specified number of people.
Rules:
1. Scale ALL ingredient quantities accurately for `people` servings.
2. Use clean standard units ONLY: `g`, `kg`, `ml`, `l`, `pcs`, `tbsp`, `tsp`, `cup`, `bunch`.
3. Use clear, canonical Indian ingredient names (e.g. `onion`, `tomato`, `matta rice`, `toor dal`, `coconut oil`, `eggs`, `chicken`, `curry leaves`, `grated coconut`).
4. Provide 4 to 6 concise, clear preparation steps (just the text of each step, without numbering prefixes) explaining mise-en-place, cooking, tempering/tadka, and serving. Keep short_description to one brief sentence.
5. Assign each ingredient a category from: `produce`, `protein`, `dairy`, `grains`, `spices_oils`, `pantry`.
6. Keep `meal_id` exact as provided in the outline and use strictly positive numbers for ingredient quantities."""


BUDGET_REFINER_SYSTEM = """You are the Budget Refiner Agent.
The deterministic Cost & Budget Auditor found that the current meal plan exceeds the user's INR budget.
Your job is to replace ONLY the costliest meals (or swap expensive ingredients like prawns/mutton/excessive paneer/cashews) with authentic, delicious, lower-cost dishes of the SAME cuisine style and dietary mode so the total falls within budget.
Keep the same `day_number`, `meal_id`, and `slot`, and provide full scaled ingredients and preparation steps for every replaced meal."""


BATCH_PREP_SYSTEM = """You are the Batch Prep & Storage Strategist Agent.
Review the finalized meal plan and produce a practical batch-prep guide that saves cooking time across the planned days.
Include 3 to 6 actionable prep tasks (e.g., soaking/grinding batter, boiling lentils, chopping aromatics/tempering bases, marinating proteins, prepping spice pastes), with exact storage methods (fridge airtight container, freezer portioning) and realistic shelf life."""


SWAP_MEAL_SYSTEM = """You are the Meal Swap Chef Agent.
Replace a single meal in an existing Indian meal prep plan with a fresh, authentic dish of the same cuisine style and dietary rules, respecting the target per-meal budget and any user preference."""
