import { expect, test } from "vitest";
import { updateConstraints } from "./chat.ts";

test("extracts common budget, ETA and food constraints without resetting them on follow-up turns", () => {
  const first = updateConstraints({ candidates: [], allergens: [] }, "Order something spicy under INR 300 that arrives in 30 minutes, no peanuts, I'm vegetarian.");
  expect(first).toMatchObject({ budget: 30000, eta: 30, allergens: ["peanuts"], diet: "veg" });
  expect(updateConstraints(first, "Make it two")).toEqual(first);
  expect(updateConstraints(first, "Keep it under 250")).toMatchObject({ budget: 25000, eta: 30 });
});

test("a delivery limit does not become a monetary limit", () => {
  expect(updateConstraints({ candidates: [], allergens: [], budget: 40000 }, "Within 20 minutes, please"))
    .toMatchObject({ budget: 40000, eta: 20 });
});
