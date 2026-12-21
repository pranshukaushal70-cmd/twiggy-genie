import { datasetAllergenSchema, openingHoursSchema, type cities } from "@twiggy/shared";
import type { Account } from "./accounts.ts";
import type { Diet, Dish, Restaurant } from "./generated/prisma/client.ts";

const aliases = new Map<string, string[]>([
  ["peanuts", ["peanut"]], ["groundnut", ["peanut"]], ["groundnuts", ["peanut"]],
  ["tree nuts", ["tree_nut"]], ["tree nut", ["tree_nut"]], ["treenut", ["tree_nut"]],
  ["nuts", ["peanut", "tree_nut"]], ["nut", ["peanut", "tree_nut"]],
  ["cashew", ["tree_nut"]], ["cashews", ["tree_nut"]], ["almond", ["tree_nut"]],
  ["almonds", ["tree_nut"]], ["walnut", ["tree_nut"]], ["walnuts", ["tree_nut"]],
  ["milk", ["dairy"]], ["lactose", ["dairy"]], ["milk protein", ["dairy"]],
  ["eggs", ["egg"]], ["wheat", ["gluten"]],
  ["prawns", ["shellfish"]], ["prawn", ["shellfish"]], ["shrimp", ["shellfish"]],
  ["shrimps", ["shellfish"]], ["crab", ["shellfish"]], ["lobster", ["shellfish"]],
  ["soya", ["soy"]], ["soybean", ["soy"]], ["soybeans", ["soy"]],
]);

export function normalizeAllergens(values: readonly string[]) {
  return [...new Set(values.flatMap((value) => {
    const name = value.normalize("NFKC").trim().toLowerCase().replace(/[\s_-]+/g, " ");
    return aliases.get(name) ?? [name];
  }))].sort();
}

const namedIngredients = [
  ["peanut", /\b(?:peanuts?|groundnuts?)\b/i],
  ["tree_nut", /\b(?:tree nuts?|almonds?|cashews?|walnuts?|pistachios?|hazelnuts?)\b/i],
  ["dairy", /\b(?:paneer|cheese|milk|yogurt|curd|ghee|butter|cream|lassi)\b/i],
  ["egg", /\beggs?\b/i],
  ["gluten", /\b(?:wheat|gluten|seitan|maida)\b/i],
  ["shellfish", /\b(?:prawns?|shrimp|crab|lobster|shellfish|mussels?|oysters?)\b/i],
  ["soy", /\b(?:soy|soya|soybeans?|tofu|tempeh)\b/i],
] as const;

type DietaryDish = Pick<Dish, "name" | "vegType" | "jainFriendly" | "allergens">;

export function meetsDiet(dish: DietaryDish, diet: Diet) {
  if (diet === "nonveg") return true;
  if (dish.vegType === "nonveg") return false;
  // Explicit animal ingredient names override inconsistent vegetarian metadata.
  if (/\b(?:chicken|mutton|beef|pork|fish|prawns?|shrimp|crab|lobster|shellfish)\b/i.test(dish.name)) return false;
  if (diet === "eggetarian") return dish.vegType === "veg" || dish.vegType === "egg";
  const containsEgg = dish.allergens?.includes("egg") || /\beggs?\b/i.test(dish.name);
  return dish.vegType === "veg" && !containsEgg && (diet !== "jain" || dish.jainFriendly === true);
}

export function allergenConflict(dish: DietaryDish, preferences: readonly string[]) {
  if (!Array.isArray(dish.allergens) || dish.allergens.some((item) => !datasetAllergenSchema.safeParse(item).success)) {
    return "ALLERGEN_DATA_UNAVAILABLE";
  }
  const restricted = normalizeAllergens(preferences);
  if (restricted.some((item) => !datasetAllergenSchema.safeParse(item).success)) return "ALLERGEN_DATA_UNAVAILABLE";
  const declared = new Set(normalizeAllergens(dish.allergens));
  if (dish.vegType === "egg") declared.add("egg");
  for (const [allergen, pattern] of namedIngredients) {
    if (pattern.test(dish.name)) declared.add(allergen);
  }
  return restricted.some((item) => declared.has(item)) ? "ALLERGEN_CONFLICT" : null;
}

const indiaTime = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

export function isRestaurantOpen(restaurant: Pick<Restaurant, "isOpen" | "openHours">, now: Date) {
  if (!restaurant.isOpen || !openingHoursSchema.safeParse(restaurant.openHours).success) return false;
  const [opens, closes] = restaurant.openHours.split("-");
  if (!opens || !closes || opens === closes) return false;
  const clock = indiaTime.format(now);
  return opens < closes ? clock >= opens && clock < closes : clock >= opens || clock < closes;
}

const cityCenters = {
  Bengaluru: [12.9716, 77.5946],
  Mumbai: [19.076, 72.8777],
  Delhi: [28.6139, 77.209],
  Hyderabad: [17.385, 78.4867],
  Chennai: [13.0827, 80.2707],
  Pune: [18.5204, 73.8567],
} satisfies Record<(typeof cities)[number], [number, number]>;

export function estimateDelivery(
  restaurant: Pick<Restaurant, "city" | "latitude" | "longitude">,
  profile: Pick<Account, "city" | "latitude" | "longitude">,
  prepMinutes: number,
) {
  const hasCoordinates = profile.city === restaurant.city && profile.latitude !== null && profile.longitude !== null;
  const center = cityCenters[restaurant.city as keyof typeof cityCenters];
  const [latitude, longitude] = hasCoordinates ? [profile.latitude, profile.longitude] : center;
  if (latitude === null || longitude === null) throw new Error("Delivery coordinates unavailable");

  const rad = Math.PI / 180;
  const a = Math.sin((latitude - restaurant.latitude) * rad / 2) ** 2 +
    Math.cos(restaurant.latitude * rad) * Math.cos(latitude * rad) *
    Math.sin((longitude - restaurant.longitude) * rad / 2) ** 2;
  const distance = 6371 * 2 * Math.asin(Math.sqrt(Math.min(1, a)));
  const travelMinutes = 4 + Math.ceil(distance * 1.25 / 24 * 60);
  return {
    distanceKm: Math.round(distance * 10) / 10,
    prepMinutes,
    travelMinutes,
    etaMinutes: prepMinutes + travelMinutes,
    locationBasis: hasCoordinates ? "delivery_coordinates" as const : "city_center" as const,
  };
}
