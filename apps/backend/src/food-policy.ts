import { datasetAllergenSchema, dietSchema, dishDietSchema, openingHoursSchema, type cities } from "@twiggy/shared";
import type { Account } from "./accounts.ts";
import type { Diet, Dish, Restaurant } from "./generated/prisma/client.ts";

const aliases = new Map<string, string[]>([
  ["peanuts", ["peanut"]], ["groundnut", ["peanut"]], ["groundnuts", ["peanut"]],
  ["pea nut", ["peanut"]], ["pea nuts", ["peanut"]], ["ground nut", ["peanut"]], ["ground nuts", ["peanut"]],
  ["tree nuts", ["tree_nut"]], ["tree nut", ["tree_nut"]], ["treenut", ["tree_nut"]], ["treenuts", ["tree_nut"]],
  ["nuts", ["peanut", "tree_nut"]], ["nut", ["peanut", "tree_nut"]],
  ["cashew", ["tree_nut"]], ["cashews", ["tree_nut"]], ["almond", ["tree_nut"]],
  ["almonds", ["tree_nut"]], ["walnut", ["tree_nut"]], ["walnuts", ["tree_nut"]],
  ["pistachio", ["tree_nut"]], ["pistachios", ["tree_nut"]], ["hazelnut", ["tree_nut"]], ["hazelnuts", ["tree_nut"]],
  ["milk", ["dairy"]], ["cow milk", ["dairy"]], ["cow s milk", ["dairy"]], ["milk protein", ["dairy"]],
  ["milk proteins", ["dairy"]], ["milk products", ["dairy"]], ["dairy products", ["dairy"]],
  ["whey", ["dairy"]], ["casein", ["dairy"]],
  ["eggs", ["egg"]], ["egg white", ["egg"]], ["egg whites", ["egg"]], ["egg yolk", ["egg"]],
  ["egg yolks", ["egg"]], ["egg protein", ["egg"]], ["ovalbumin", ["egg"]],
  ["prawns", ["shellfish"]], ["prawn", ["shellfish"]], ["shrimp", ["shellfish"]],
  ["shrimps", ["shellfish"]], ["crab", ["shellfish"]], ["lobster", ["shellfish"]],
  ["soya", ["soy"]], ["soybean", ["soy"]], ["soybeans", ["soy"]], ["soy bean", ["soy"]], ["soy beans", ["soy"]],
]);

function normalizedLabel(value: string) {
  return value.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

export function normalizeAllergens(values: readonly string[]) {
  return [...new Set(values.flatMap((value) => {
    const name = normalizedLabel(value);
    return aliases.get(name) ?? [name];
  }))].sort();
}

const namedIngredients = [
  ["peanut", /\b(?:pea ?nuts?|ground ?nuts?)\b/i],
  ["tree_nut", /\b(?:tree nuts?|almonds?|cashews?|walnuts?|pistachios?|hazelnuts?)\b/i],
  ["dairy", /\b(?:paneer|cheese|milk|yog(?:h)?urt|curd|ghee|butter|cream|lassi|whey|casein)\b/i],
  ["egg", /\b(?:eggs?|ovalbumin)\b/i],
  ["gluten", /\b(?:wheat|gluten|seitan|maida)\b/i],
  ["shellfish", /\b(?:prawns?|shrimp|crab|lobster|shellfish|mussels?|oysters?)\b/i],
  ["soy", /\b(?:soy|soya|soybeans?|tofu|tempeh)\b/i],
] as const;

type DietaryDish = Pick<Dish, "name" | "vegType" | "jainFriendly" | "allergens">;

export function declaredAllergens(values: unknown) {
  if (!Array.isArray(values) || !values.every((value) => typeof value === "string")) return null;
  const labels = normalizeAllergens(values);
  const parsed = datasetAllergenSchema.array().safeParse(labels);
  return parsed.success ? parsed.data : null;
}

export function meetsDiet(dish: DietaryDish, diet: Diet) {
  if (!dietSchema.safeParse(diet).success || !dishDietSchema.safeParse(dish.vegType).success ||
    typeof dish.jainFriendly !== "boolean") return false;
  const name = normalizedLabel(dish.name);
  const meat = /\b(?:chicken|mutton|beef|pork|fish|prawns?|shrimp|crab|lobster|shellfish)\b/.test(name);
  const egg = /\b(?:eggs?|ovalbumin)\b/.test(name) || declaredAllergens(dish.allergens)?.includes("egg");
  const onionOrGarlic = /\b(?:onions?|garlic|shallots?|leeks?|chives?)\b/.test(name);
  // A positive ingredient signal can invalidate a restrictive label.
  if ((meat && dish.vegType !== "nonveg") || (egg && dish.vegType === "veg") ||
    (dish.jainFriendly && (dish.vegType !== "veg" || onionOrGarlic))) return false;
  if (diet === "nonveg") return true;
  if (diet === "eggetarian") return dish.vegType !== "nonveg";
  return dish.vegType === "veg" && (diet !== "jain" || dish.jainFriendly);
}

export function allergenConflict(dish: DietaryDish, preferences: readonly string[]) {
  const labels = declaredAllergens(dish.allergens);
  const restricted = normalizeAllergens(preferences);
  if (!labels) return "ALLERGEN_DATA_UNAVAILABLE";
  const declared = new Set<string>(labels);
  if (dish.vegType === "egg") declared.add("egg");
  const name = normalizedLabel(dish.name);
  for (const [allergen, pattern] of namedIngredients) {
    if (pattern.test(name)) declared.add(allergen);
  }
  if (restricted.some((item) => declared.has(item))) return "ALLERGEN_CONFLICT";
  return restricted.some((item) => !datasetAllergenSchema.safeParse(item).success) ? "ALLERGEN_DATA_UNAVAILABLE" : null;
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
