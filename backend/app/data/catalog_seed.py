import math
import re
from app.data.ingredient_prices import CURATED_PRICES, PriceEntry
from app.models.schemas import IngredientCategory, ProductSKU

_CATEGORY_BRANDS: dict[IngredientCategory, str] = {
    "produce": "FreshFarm",
    "protein": "PureHarvest",
    "dairy": "Amul",
    "grains": "Royal Grain",
    "spices_oils": "Everest",
    "pantry": "KitchenMart",
}

_CATEGORY_DEFAULT_IMAGES: dict[IngredientCategory, str] = {
    "produce": "/images/categories/produce.jpg",
    "protein": "/images/products/dal.jpg",
    "dairy": "/images/products/milk.jpg",
    "grains": "/images/products/basmati.jpg",
    "spices_oils": "/images/products/spices.jpg",
    "pantry": "/images/products/pantry.jpg",
}

_SPECIFIC_IMAGES: dict[str, str] = {
    "matta rice": "/images/products/matta.jpg",
    "sona masoori rice": "/images/products/basmati.jpg",
    "basmati rice": "/images/products/basmati.jpg",
    "whole wheat flour": "/images/products/atta.jpg",
    "rice flour": "/images/products/atta.jpg",
    "semolina": "/images/products/atta.jpg",
    "poha": "/images/products/poha.jpg",
    "oats": "/images/products/atta.jpg",
    "vermicelli": "/images/products/basmati.jpg",
    "idli dosa batter": "/images/products/curd.jpg",
    "ragi flour": "/images/products/atta.jpg",
    "besan": "/images/products/dal.jpg",
    "maida": "/images/products/atta.jpg",
    "bread": "/images/products/bread.jpg",
    "toor dal": "/images/products/dal.jpg",
    "moong dal": "/images/products/dal.jpg",
    "green moong": "/images/products/green_moong.jpg",
    "chana dal": "/images/products/dal.jpg",
    "urad dal": "/images/products/dal.jpg",
    "masoor dal": "/images/products/dal.jpg",
    "black chickpeas": "/images/products/black_chickpeas.jpg",
    "white chickpeas": "/images/products/white_chickpeas.jpg",
    "rajma": "/images/products/rajma.jpg",
    "black eyed peas": "/images/products/black_chickpeas.jpg",
    "peanuts": "/images/products/pantry.jpg",
    "soya chunks": "/images/products/pantry.jpg",
    "paneer": "/images/products/paneer.jpg",
    "tofu": "/images/products/paneer.jpg",
    "eggs": "/images/products/eggs.jpg",
    "chicken": "/images/products/chicken.jpg",
    "fish": "/images/products/fish.jpg",
    "prawns": "/images/products/prawns.jpg",
    "mutton": "/images/products/chicken.jpg",
    "milk": "/images/products/milk.jpg",
    "curd": "/images/products/curd.jpg",
    "buttermilk": "/images/products/milk.jpg",
    "butter": "/images/products/butter.jpg",
    "ghee": "/images/products/ghee.jpg",
    "fresh cream": "/images/products/curd.jpg",
    "coconut": "/images/products/coconut.jpg",
    "coconut milk": "/images/products/coconut_milk.jpg",
    "onion": "/images/products/onion.jpg",
    "shallots": "/images/products/onion.jpg",
    "tomato": "/images/products/tomato.jpg",
    "potato": "/images/products/potato.jpg",
    "ginger": "/images/products/ginger.jpg",
    "garlic": "/images/products/garlic.jpg",
    "green chilli": "/images/products/chilli.jpg",
    "curry leaves": "/images/products/curry_leaves.jpg",
    "coriander leaves": "/images/products/coriander.jpg",
    "mint leaves": "/images/products/mint_leaves.jpg",
    "lemon": "/images/products/lemon.jpg",
    "carrot": "/images/products/carrot.jpg",
    "french beans": "/images/products/french_beans.jpg",
    "green peas": "/images/products/green_peas.jpg",
    "cabbage": "/images/products/cabbage.jpg",
    "cauliflower": "/images/products/cauliflower.jpg",
    "spinach": "/images/products/spinach.jpg",
    "okra": "/images/products/okra.jpg",
    "brinjal": "/images/products/brinjal.jpg",
    "drumstick": "/images/products/drumstick.jpg",
    "bottle gourd": "/images/products/bottle_gourd.jpg",
    "ash gourd": "/images/products/ash_gourd.jpg",
    "pumpkin": "/images/products/pumpkin.jpg",
    "raw banana": "/images/products/raw_banana.jpg",
    "snake gourd": "/images/products/snake_gourd.jpg",
    "bitter gourd": "/images/products/bitter_gourd.jpg",
    "cucumber": "/images/products/cucumber.jpg",
    "capsicum": "/images/products/capsicum.jpg",
    "beetroot": "/images/products/beetroot.jpg",
    "radish": "/images/products/radish.jpg",
    "mushroom": "/images/products/mushroom.jpg",
    "sweet corn": "/images/products/sweet_corn.jpg",
    "coconut oil": "/images/products/coconut_oil.jpg",
    "cooking oil": "/images/products/oil.jpg",
    "mustard oil": "/images/products/oil.jpg",
    "mustard seeds": "/images/products/mustard_seeds.jpg",
    "cumin seeds": "/images/products/cumin.jpg",
    "turmeric powder": "/images/products/turmeric.jpg",
    "red chilli powder": "/images/products/red_chilli.jpg",
    "dried red chilli": "/images/products/red_chilli.jpg",
    "tamarind": "/images/products/tamarind.jpg",
    "jaggery": "/images/products/jaggery.jpg",
    "cashew nuts": "/images/products/cashew_nuts.jpg",
    "papad": "/images/products/papad.jpg",
    "ginger garlic paste": "/images/products/ginger.jpg",
}

_RETAIL_TITLE_OVERRIDES: dict[str, str] = {
    "matta rice": "Nirapara Palakkadan Matta Rice",
    "sona masoori rice": "India Gate Sona Masoori Rice",
    "basmati rice": "Daawat Rozana Gold Basmati Rice",
    "whole wheat flour": "Aashirvaad Shudh Chakki Atta",
    "rice flour": "Brahmins Puttu & Appam Rice Flour",
    "semolina": "MTR Roasted Bombay Rava",
    "poha": "Tata Sampann Thick Poha",
    "idli dosa batter": "iD Fresh Idli & Dosa Batter",
    "toor dal": "Tata Sampann Unpolished Toor Dal",
    "moong dal": "Tata Sampann Yellow Moong Dal",
    "chana dal": "Tata Sampann Chana Dal",
    "urad dal": "Tata Sampann Whole Urad Dal",
    "black chickpeas": "Organic Tattva Black Kadala",
    "paneer": "Amul Fresh Malai Paneer",
    "eggs": "Eggoz Nutrition Farm Fresh Eggs",
    "chicken": "Licious Chicken Curry Cut (Skinless)",
    "fish": "FreshToHome Indian Mackerel Steaks",
    "milk": "Amul Taaza Toned Milk",
    "curd": "Amul Masti Fresh Dahi",
    "buttermilk": "Milma Spiced Buttermilk",
    "butter": "Amul Pasteurised Butter",
    "ghee": "Amul Pure Cow Ghee",
    "coconut": "Fresh Whole Brown Coconut",
    "coconut milk": "Kara Classic Coconut Milk",
    "coconut oil": "KLF Nirmal Pure Coconut Oil",
    "cooking oil": "Fortune Sunlite Refined Sunflower Oil",
    "mustard oil": "Fortune Kachi Ghani Mustard Oil",
    "onion": "Fresh Red Onion (Pyaz)",
    "shallots": "Kerala Small Onion (Shallots)",
    "tomato": "Desi Hybrid Red Tomato",
    "potato": "Fresh Agra Potato (Aloo)",
    "okra": "Tender Green Okra (Bhindi)",
    "green chilli": "Fresh Spicy Green Chilli",
    "curry leaves": "Fresh Organic Curry Leaves",
    "salt": "Tata Vacuum Evaporated Iodised Salt",
}

# Custom retail pack configurations for realistic Indian quick-commerce SKUs
_PACK_OVERRIDES: dict[str, tuple[float, str, str, str]] = {
    "matta rice": (1.0, "kg", "1 kg", "Nirapara"),
    "sona masoori rice": (1.0, "kg", "1 kg", "India Gate"),
    "basmati rice": (1.0, "kg", "1 kg", "Daawat"),
    "whole wheat flour": (1.0, "kg", "1 kg", "Aashirvaad"),
    "rice flour": (500.0, "g", "500 g", "Brahmins"),
    "semolina": (500.0, "g", "500 g", "MTR"),
    "poha": (500.0, "g", "500 g", "Tata Sampann"),
    "oats": (500.0, "g", "500 g", "Quaker"),
    "idli dosa batter": (1.0, "kg", "1 kg", "iD Fresh"),
    "toor dal": (500.0, "g", "500 g", "Tata Sampann"),
    "moong dal": (500.0, "g", "500 g", "Tata Sampann"),
    "chana dal": (500.0, "g", "500 g", "Tata Sampann"),
    "urad dal": (500.0, "g", "500 g", "Tata Sampann"),
    "black chickpeas": (500.0, "g", "500 g", "Organic Tattva"),
    "white chickpeas": (500.0, "g", "500 g", "Organic Tattva"),
    "rajma": (500.0, "g", "500 g", "Tata Sampann"),
    "paneer": (200.0, "g", "200 g", "Amul"),
    "tofu": (200.0, "g", "200 g", "Sofit"),
    "eggs": (6.0, "pcs", "6 pieces", "Eggoz"),
    "chicken": (500.0, "g", "500 g", "Licious"),
    "fish": (500.0, "g", "500 g", "FreshToHome"),
    "prawns": (250.0, "g", "250 g", "FreshToHome"),
    "mutton": (500.0, "g", "500 g", "Licious"),
    "milk": (500.0, "ml", "500 ml", "Amul"),
    "curd": (400.0, "g", "400 g", "Amul"),
    "buttermilk": (500.0, "ml", "500 ml", "Milma"),
    "butter": (100.0, "g", "100 g", "Amul"),
    "ghee": (500.0, "ml", "500 ml", "Amul"),
    "fresh cream": (250.0, "ml", "250 ml", "Amul"),
    "coconut milk": (200.0, "ml", "200 ml", "Kara"),
    "coconut oil": (500.0, "ml", "500 ml", "KLF Nirmal"),
    "cooking oil": (1.0, "l", "1 L", "Fortune"),
    "mustard oil": (1.0, "l", "1 L", "Fortune"),
    "ginger": (200.0, "g", "200 g", "FreshFarm"),
    "garlic": (200.0, "g", "200 g", "FreshFarm"),
    "green chilli": (100.0, "g", "100 g", "FreshFarm"),
    "shallots": (250.0, "g", "250 g", "FreshFarm"),
    "salt": (1.0, "kg", "1 kg", "Tata Salt"),
    "cashew nuts": (200.0, "g", "200 g", "Happilo"),
    "raisins": (200.0, "g", "200 g", "Happilo"),
    "papad": (10.0, "pcs", "10 pieces", "Lijjat"),
}


def _slugify(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "_", text.lower()).strip("_")


def _default_pack_for_entry(entry: PriceEntry) -> tuple[float, str, str, str]:
    if entry.canonical_name in _PACK_OVERRIDES:
        return _PACK_OVERRIDES[entry.canonical_name]

    brand = _CATEGORY_BRANDS[entry.category]
    if entry.unit == "kg":
        if entry.category == "spices_oils":
            return (100.0, "g", "100 g", "Everest")
        if entry.category == "pantry":
            return (250.0, "g", "250 g", brand)
        return (500.0, "g", "500 g", brand)
    if entry.unit == "l":
        return (500.0, "ml", "500 ml", brand)
    if entry.unit == "bunch":
        return (1.0, "bunch", "1 bunch", brand)
    return (1.0, "pcs", "1 pc", brand)


def _compute_pack_price(entry: PriceEntry, pack_size: float, pack_unit: str) -> float:
    if entry.unit == "kg" and pack_unit == "g":
        raw = entry.price_inr * (pack_size / 1000.0)
    elif entry.unit == "l" and pack_unit == "ml":
        raw = entry.price_inr * (pack_size / 1000.0)
    else:
        raw = entry.price_inr * pack_size
    return max(5.0, float(round(raw)))


def build_seed_catalog() -> list[ProductSKU]:
    """Generate the Quick Commerce retail SKU catalog aligned with CURATED_PRICES."""
    skus: list[ProductSKU] = []
    for idx, entry in enumerate(CURATED_PRICES):
        pack_size, pack_unit, pack_label, brand = _default_pack_for_entry(entry)
        price_inr = _compute_pack_price(entry, pack_size, pack_unit)
        discount_pct = 8 + (idx % 3) * 3
        mrp_inr = float(math.ceil(price_inr / (1.0 - discount_pct / 100.0)))
        image_url = _SPECIFIC_IMAGES.get(
            entry.canonical_name,
            _CATEGORY_DEFAULT_IMAGES.get(entry.category, "/images/products/pantry.jpg"),
        )
        display_name = _RETAIL_TITLE_OVERRIDES.get(
            entry.canonical_name,
            entry.canonical_name.title(),
        )
        skus.append(
            ProductSKU(
                sku_id=f"sku_{_slugify(entry.canonical_name)}",
                name=display_name,
                canonical_ingredient=entry.canonical_name,
                category=entry.category,
                pack_size=pack_size,
                pack_unit=pack_unit,
                pack_label=pack_label,
                mrp_inr=mrp_inr,
                price_inr=price_inr,
                discount_pct=discount_pct,
                brand=brand,
                in_stock=True,
                delivery_mins=10,
                image_emoji="",
                image_url=image_url,
            )
        )
    return skus
