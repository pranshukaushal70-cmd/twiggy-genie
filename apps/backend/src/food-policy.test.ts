import { expect, test } from "vitest";
import { allergenConflict, estimateDelivery, isRestaurantOpen, meetsDiet, normalizeAllergens } from "./food-policy.ts";
import type { Dish } from "./generated/prisma/client.ts";

const vegetarian = { name: "Rava Upma", vegType: "veg", jainFriendly: true, allergens: ["gluten", "tree_nut"] } as const;
const dish = { ...vegetarian, allergens: [...vegetarian.allergens] };

test("canonicalizes allergy aliases and conservatively handles unavailable allergen data", () => {
  expect(normalizeAllergens([" Peanuts ", "tree-nuts", "MILK", "nuts"])).toEqual(["dairy", "peanut", "tree_nut"]);
  expect(allergenConflict(dish, ["almonds"])).toBe("ALLERGEN_CONFLICT");
  expect(allergenConflict(dish, ["sesame"])).toBe("ALLERGEN_DATA_UNAVAILABLE");
  expect(allergenConflict(dish, ["wheat"])).toBe("ALLERGEN_DATA_UNAVAILABLE");
  expect(allergenConflict(dish, ["lactose"])).toBe("ALLERGEN_DATA_UNAVAILABLE");
  expect(allergenConflict({ ...dish, allergens: null } as unknown as Pick<Dish, "name" | "vegType" | "jainFriendly" | "allergens">, []))
    .toBe("ALLERGEN_DATA_UNAVAILABLE");
  expect(allergenConflict({ ...dish, name: "Paneer", allergens: [] }, ["milk"])).toBe("ALLERGEN_CONFLICT");
});

test("checks vegetarian, Jain and eggetarian diets independently", () => {
  const egg = { ...dish, vegType: "egg" as const, jainFriendly: false, allergens: [] };
  expect(meetsDiet(dish, "jain")).toBe(true);
  expect(meetsDiet({ ...dish, jainFriendly: false }, "jain")).toBe(false);
  expect(meetsDiet(egg, "veg")).toBe(false);
  expect(meetsDiet(egg, "eggetarian")).toBe(true);
  expect(meetsDiet({ ...egg, jainFriendly: true }, "eggetarian")).toBe(false);
  expect(meetsDiet({ ...dish, name: "Chettinad Chicken" }, "eggetarian")).toBe(false);
  expect(meetsDiet({ ...dish, name: "Garlic Upma" }, "jain")).toBe(false);
  expect(meetsDiet({ ...dish, vegType: undefined } as unknown as typeof dish, "nonveg")).toBe(false);
  expect(allergenConflict(egg, ["eggs"])).toBe("ALLERGEN_CONFLICT");
});

test("uses IST, supports overnight schedules and rejects the exact close minute or an unavailable restaurant", () => {
  const hours = { isOpen: true, openHours: "18:00-02:00" };
  expect(isRestaurantOpen(hours, new Date("2026-12-21T12:29:59Z"))).toBe(false);
  expect(isRestaurantOpen(hours, new Date("2026-12-21T12:30:00Z"))).toBe(true);
  expect(isRestaurantOpen(hours, new Date("2026-12-21T20:29:00Z"))).toBe(true);
  expect(isRestaurantOpen(hours, new Date("2026-12-21T20:30:00Z"))).toBe(false);
  expect(isRestaurantOpen({ ...hours, isOpen: false }, new Date("2026-12-21T12:30:00Z"))).toBe(false);
  expect(isRestaurantOpen({ ...hours, openHours: "xx:00-yy:00" }, new Date("2026-12-21T12:30:00Z"))).toBe(false);
});

test("adds prep and travel time, labels the coordinate fallback and increases ETA for a farther address", () => {
  const restaurant = { city: "Bengaluru", latitude: 13.04221, longitude: 77.61355 };
  const close = estimateDelivery(restaurant, restaurant, 10);
  const fallback = estimateDelivery(restaurant, { city: "Bengaluru", latitude: null, longitude: null }, 10);
  expect(close).toMatchObject({ distanceKm: 0, prepMinutes: 10, travelMinutes: 4, etaMinutes: 14, locationBasis: "delivery_coordinates" });
  expect(fallback.locationBasis).toBe("city_center");
  expect(fallback.etaMinutes).toBe(fallback.travelMinutes + fallback.prepMinutes);
  expect(fallback.etaMinutes).toBeGreaterThan(close.etaMinutes);
});
