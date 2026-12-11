from dataclasses import dataclass
from app.models.schemas import IngredientCategory


@dataclass(frozen=True)
class PriceEntry:
    canonical_name: str
    unit: str  # Base unit: "kg", "l", "pcs", "bunch"
    price_inr: float
    category: IngredientCategory
    aliases: tuple[str, ...] = ()


# Mid-tier urban Indian retail market prices (INR)
CURATED_PRICES: tuple[PriceEntry, ...] = (
    # Grains & Flours
    PriceEntry("matta rice", "kg", 68.0, "grains", ("kerala matta rice", "red rice", "palakkadan matta", "rosematta rice")),
    PriceEntry("sona masoori rice", "kg", 62.0, "grains", ("ponni rice", "raw rice", "white rice", "parboiled rice", "idli rice", "rice")),
    PriceEntry("basmati rice", "kg", 115.0, "grains", ("jeera rice", "long grain rice", "biryani rice")),
    PriceEntry("whole wheat flour", "kg", 48.0, "grains", ("atta", "wheat flour", "gehun atta", "chapati flour")),
    PriceEntry("rice flour", "kg", 70.0, "grains", ("puttu podi", "appam podi", "idiyappam flour", "roasted rice flour")),
    PriceEntry("semolina", "kg", 56.0, "grains", ("rava", "sooji", "suji", "bombay rava", "upma rava")),
    PriceEntry("poha", "kg", 60.0, "grains", ("flattened rice", "aval", "beaten rice")),
    PriceEntry("oats", "kg", 180.0, "grains", ("rolled oats", "quick oats")),
    PriceEntry("vermicelli", "kg", 95.0, "grains", ("semiya", "seviyan")),
    PriceEntry("idli dosa batter", "kg", 75.0, "grains", ("dosa batter", "idli batter", "fermented batter")),
    PriceEntry("ragi flour", "kg", 78.0, "grains", ("finger millet flour", "nachni flour")),
    PriceEntry("besan", "kg", 98.0, "grains", ("gram flour", "chickpea flour", "kadalai maavu")),
    PriceEntry("maida", "kg", 46.0, "grains", ("all purpose flour", "refined flour")),
    PriceEntry("bread", "pcs", 45.0, "grains", ("bread loaf", "brown bread", "whole wheat bread")),

    # Lentils, Pulses & Proteins
    PriceEntry("toor dal", "kg", 155.0, "protein", ("arhar dal", "thuvaram paruppu", "pigeon peas", "sambar dal")),
    PriceEntry("moong dal", "kg", 135.0, "protein", ("yellow moong dal", "cherupayar parippu", "split green gram", "pesara pappu")),
    PriceEntry("green moong", "kg", 130.0, "protein", ("cherupayar", "whole green gram", "mung beans")),
    PriceEntry("chana dal", "kg", 105.0, "protein", ("bengal gram dal", "kadalai paruppu")),
    PriceEntry("urad dal", "kg", 150.0, "protein", ("uzhunnu parippu", "black gram", "split urad dal", "ulutham paruppu")),
    PriceEntry("masoor dal", "kg", 118.0, "protein", ("red lentils", "pink lentils")),
    PriceEntry("black chickpeas", "kg", 110.0, "protein", ("kadala", "kala chana", "brown chickpeas")),
    PriceEntry("white chickpeas", "kg", 145.0, "protein", ("kabuli chana", "chole", "garbanzo beans")),
    PriceEntry("rajma", "kg", 150.0, "protein", ("kidney beans", "red kidney beans")),
    PriceEntry("black eyed peas", "kg", 125.0, "protein", ("vanpayar", "lobia", "cowpeas")),
    PriceEntry("peanuts", "kg", 155.0, "protein", ("groundnuts", "moongphali", "roasted peanuts")),
    PriceEntry("soya chunks", "kg", 160.0, "protein", ("soyabean chunks", "meal maker", "nutrela")),
    PriceEntry("paneer", "kg", 420.0, "protein", ("cottage cheese", "malai paneer")),
    PriceEntry("tofu", "kg", 280.0, "protein", ("soy paneer",)),
    PriceEntry("eggs", "pcs", 7.0, "protein", ("egg", "hen egg", "boiled egg", "country egg")),
    PriceEntry("chicken", "kg", 240.0, "protein", ("chicken curry cut", "chicken breast", "boneless chicken", "chicken thigh")),
    PriceEntry("fish", "kg", 320.0, "protein", ("mackerel", "ayila", "seer fish", "neymeen", "rohu", "sardine", "mathi", "king fish", "fish fillet")),
    PriceEntry("prawns", "kg", 480.0, "protein", ("shrimp", "chemmeen", "cleaned prawns")),
    PriceEntry("mutton", "kg", 760.0, "protein", ("goat meat", "lamb")),

    # Dairy & Coconut
    PriceEntry("milk", "l", 60.0, "dairy", ("toned milk", "full cream milk", "cow milk")),
    PriceEntry("curd", "kg", 75.0, "dairy", ("yogurt", "dahi", "thayir", "plain yogurt")),
    PriceEntry("buttermilk", "l", 40.0, "dairy", ("chaas", "moru", "sambharam")),
    PriceEntry("butter", "kg", 540.0, "dairy", ("unsalted butter", "salted butter")),
    PriceEntry("ghee", "l", 640.0, "dairy", ("clarified butter", "desi ghee", "cow ghee")),
    PriceEntry("fresh cream", "l", 260.0, "dairy", ("malai", "cooking cream")),
    PriceEntry("coconut", "pcs", 40.0, "produce", ("grated coconut", "fresh coconut", "thenga", "scraped coconut")),
    PriceEntry("coconut milk", "l", 220.0, "dairy", ("thick coconut milk", "thin coconut milk")),

    # Produce & Vegetables
    PriceEntry("onion", "kg", 42.0, "produce", ("onions", "red onion", "big onion", "pyaz")),
    PriceEntry("shallots", "kg", 95.0, "produce", ("small onion", "sambar onion", "cheriya ulli", "madras onion")),
    PriceEntry("tomato", "kg", 45.0, "produce", ("tomatoes", "tamatar", "ripe tomato")),
    PriceEntry("potato", "kg", 35.0, "produce", ("potatoes", "aloo", "urulaikizhangu")),
    PriceEntry("ginger", "kg", 140.0, "produce", ("fresh ginger", "adrak", "inji")),
    PriceEntry("garlic", "kg", 180.0, "produce", ("garlic cloves", "lehsun", "veluthulli")),
    PriceEntry("green chilli", "kg", 90.0, "produce", ("green chillies", "hari mirch", "pacha mulaku")),
    PriceEntry("curry leaves", "bunch", 10.0, "produce", ("kadi patta", "kariveppila", "fresh curry leaves")),
    PriceEntry("coriander leaves", "bunch", 15.0, "produce", ("cilantro", "dhania patta", "malliyila")),
    PriceEntry("mint leaves", "bunch", 15.0, "produce", ("pudina", "fresh mint")),
    PriceEntry("lemon", "pcs", 6.0, "produce", ("lime", "nimbu", "naranga")),
    PriceEntry("carrot", "kg", 60.0, "produce", ("carrots", "gajar")),
    PriceEntry("french beans", "kg", 75.0, "produce", ("green beans", "beans")),
    PriceEntry("green peas", "kg", 110.0, "produce", ("matar", "frozen peas", "fresh peas")),
    PriceEntry("cabbage", "kg", 40.0, "produce", ("patta gobhi", "muttaikose")),
    PriceEntry("cauliflower", "pcs", 55.0, "produce", ("gobi", "phool gobi")),
    PriceEntry("spinach", "bunch", 25.0, "produce", ("palak", "cheera", "amaranthus", "greens")),
    PriceEntry("okra", "kg", 55.0, "produce", ("ladies finger", "bhindi", "vendakka")),
    PriceEntry("brinjal", "kg", 50.0, "produce", ("eggplant", "baingan", "kathirikai", "vazhuthananga")),
    PriceEntry("drumstick", "kg", 90.0, "produce", ("muringakka", "murungakkai")),
    PriceEntry("bottle gourd", "kg", 40.0, "produce", ("lauki", "sorakkai", "churakka")),
    PriceEntry("ash gourd", "kg", 40.0, "produce", ("kumbalanga", "winter melon", "petha")),
    PriceEntry("pumpkin", "kg", 40.0, "produce", ("mathanga", "kaddu", "yellow pumpkin")),
    PriceEntry("raw banana", "kg", 65.0, "produce", ("plantain", "nendran", "ethakka", "vazhakkai")),
    PriceEntry("snake gourd", "kg", 50.0, "produce", ("padavalanga", "pudalangai")),
    PriceEntry("bitter gourd", "kg", 65.0, "produce", ("karela", "pavakka")),
    PriceEntry("cucumber", "kg", 45.0, "produce", ("kheera", "vellari", "yellow cucumber")),
    PriceEntry("capsicum", "kg", 80.0, "produce", ("bell pepper", "shimla mirch")),
    PriceEntry("beetroot", "kg", 55.0, "produce", ("chukandar",)),
    PriceEntry("radish", "kg", 45.0, "produce", ("mooli",)),
    PriceEntry("mushroom", "kg", 220.0, "produce", ("button mushroom", "khumb")),
    PriceEntry("sweet corn", "kg", 90.0, "produce", ("corn kernels",)),

    # Oils, Spices & Pantry
    PriceEntry("coconut oil", "l", 240.0, "spices_oils", ("pure coconut oil", "velichenna")),
    PriceEntry("cooking oil", "l", 165.0, "spices_oils", ("sunflower oil", "vegetable oil", "refined oil", "groundnut oil", "sesame oil", "gingelly oil")),
    PriceEntry("mustard oil", "l", 185.0, "spices_oils", ("sarson ka tel",)),
    PriceEntry("mustard seeds", "kg", 180.0, "spices_oils", ("rai", "kadugu")),
    PriceEntry("cumin seeds", "kg", 420.0, "spices_oils", ("jeera", "jeerakam")),
    PriceEntry("fennel seeds", "kg", 360.0, "spices_oils", ("saunf", "perumjeerakam")),
    PriceEntry("fenugreek seeds", "kg", 160.0, "spices_oils", ("methi seeds", "uluva")),
    PriceEntry("turmeric powder", "kg", 260.0, "spices_oils", ("haldi", "manjal podi")),
    PriceEntry("red chilli powder", "kg", 340.0, "spices_oils", ("kashmiri chilli powder", "mulaku podi", "lal mirch")),
    PriceEntry("coriander powder", "kg", 240.0, "spices_oils", ("dhania powder", "malli podi")),
    PriceEntry("garam masala", "kg", 620.0, "spices_oils", ("whole spices", "biryani masala", "meat masala", "chicken masala")),
    PriceEntry("sambar powder", "kg", 420.0, "spices_oils", ("rasam powder", "curry powder", "fish masala")),
    PriceEntry("black pepper", "kg", 750.0, "spices_oils", ("peppercorns", "pepper powder", "kurumulaku")),
    PriceEntry("dried red chilli", "kg", 320.0, "spices_oils", ("whole red chillies", "vattal mulaku")),
    PriceEntry("asafoetida", "kg", 1600.0, "spices_oils", ("hing", "kayam", "perungayam")),
    PriceEntry("tamarind", "kg", 180.0, "pantry", ("imli", "puli", "tamarind paste", "kudampuli")),
    PriceEntry("jaggery", "kg", 85.0, "pantry", ("gur", "sharkara", "vellam")),
    PriceEntry("sugar", "kg", 48.0, "pantry", ("brown sugar",)),
    PriceEntry("salt", "kg", 26.0, "pantry", ("rock salt", "sea salt", "table salt")),
    PriceEntry("cashew nuts", "kg", 880.0, "pantry", ("cashews", "kaju", "andi parippu")),
    PriceEntry("raisins", "kg", 380.0, "pantry", ("kishmish",)),
    PriceEntry("kasuri methi", "kg", 650.0, "spices_oils", ("dried fenugreek leaves",)),
    PriceEntry("amchur powder", "kg", 380.0, "spices_oils", ("dry mango powder",)),
    PriceEntry("ginger garlic paste", "kg", 220.0, "pantry", ()),
    PriceEntry("papad", "pcs", 3.0, "pantry", ("pappadam", "appalam")),
    PriceEntry("pickle", "kg", 260.0, "pantry", ("achaar", "mango pickle")),
)

CATEGORY_FALLBACK_PER_KG_OR_L: dict[IngredientCategory, float] = {
    "produce": 65.0,
    "protein": 220.0,
    "dairy": 140.0,
    "grains": 70.0,
    "spices_oils": 320.0,
    "pantry": 130.0,
}

CATEGORY_FALLBACK_PER_PC: dict[IngredientCategory, float] = {
    "produce": 25.0,
    "protein": 15.0,
    "dairy": 35.0,
    "grains": 30.0,
    "spices_oils": 15.0,
    "pantry": 15.0,
}
