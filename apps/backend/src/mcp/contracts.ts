import { citySchema, datasetAllergenSchema, dietSchema, dishDietSchema, openingHoursSchema } from "@twiggy/shared";
import { z } from "zod";
import {
  allergensSchema, confirmationIdSchema, dishIdSchema, paiseSchema, placeOrderSchema,
  quantitySchema, restaurantIdSchema, userIdSchema,
} from "../contracts.ts";

const textFilter = z.string().trim().min(1).max(100);
const count = z.number().int().nonnegative();
const rating = z.number().min(0).max(5);
const spice = z.number().int().min(0).max(5);
const isoDate = z.iso.datetime();
const amount = z.number().int().nonnegative();
const currency = z.literal("INR");

const filters = z.strictObject({
  query: textFilter.optional().describe("Restaurant name, cuisine or dish name for search, dish name for menus."),
  dishQuery: textFilter.optional().describe("Require a matching dish name."),
  city: citySchema.optional(),
  cuisine: textFilter.optional(),
  diet: dietSchema.optional().describe("Additional dietary restriction alongside the saved profile."),
  allergens: allergensSchema.optional().describe("Additional allergies to exclude alongside the saved profile."),
  minPricePaise: paiseSchema.optional(),
  maxPricePaise: paiseSchema.optional(),
  minRating: rating.optional(),
  minSpice: spice.optional(),
  maxSpice: spice.optional(),
  maxEtaMinutes: z.number().int().min(1).max(1440).optional(),
  openOnly: z.boolean().optional(),
  limit: z.number().int().min(1).max(50).default(20),
  offset: count.max(10_000).default(0),
});

function orderedRanges(input: z.infer<typeof filters>) {
  return (input.minPricePaise ?? 0) <= (input.maxPricePaise ?? Infinity) &&
    (input.minSpice ?? 0) <= (input.maxSpice ?? 5);
}

const delivery = z.strictObject({
  distanceKm: z.number().nonnegative(),
  prepMinutes: count,
  travelMinutes: count,
  etaMinutes: count,
  locationBasis: z.enum(["city_center", "delivery_coordinates"]),
});
const restaurant = z.strictObject({
  id: restaurantIdSchema,
  name: z.string(),
  city: citySchema,
  cuisine: z.string(),
  rating,
  priceBand: z.number().int().min(1).max(4),
  openHours: openingHoursSchema,
  isOpen: z.boolean(),
});
const dish = z.strictObject({
  id: dishIdSchema,
  restaurantId: restaurantIdSchema,
  name: z.string(),
  vegType: dishDietSchema,
  jainFriendly: z.boolean(),
  spiceLevel: spice,
  allergens: z.array(datasetAllergenSchema),
  pricePaise: paiseSchema,
  rating,
  available: z.boolean(),
  delivery,
});
const pageFields = { total: count, offset: count, limit: count };
const cartLine = z.strictObject({
  dishId: dishIdSchema, name: z.string(), quantity: quantitySchema, unitPricePaise: paiseSchema,
});
const cart = z.strictObject({
  id: userIdSchema,
  version: count,
  items: z.array(cartLine.extend({ restaurantId: restaurantIdSchema, lineTotalPaise: amount })),
  restaurant: restaurant.pick({ id: true, name: true, city: true }).nullable(),
  subtotalPaise: amount,
  chargesPaise: amount,
  totalPaise: amount,
  currency,
  delivery: delivery.nullable(),
  checkoutIssue: z.strictObject({ code: z.string(), message: z.string() }).nullable(),
});
const preview = cart.extend({
  confirmationId: confirmationIdSchema,
  additionalConfirmationId: confirmationIdSchema.optional(),
  expiresAt: isoDate,
  requiresAdditionalConfirmation: z.boolean(),
});
const orderIdInput = z.strictObject({ orderId: userIdSchema });
const order = z.strictObject({
  orderId: userIdSchema,
  restaurant: restaurant.pick({ id: true, name: true, cuisine: true }),
  status: z.enum(["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED", "CANCELLED"]),
  totalPaise: paiseSchema,
  currency,
  etaMinutes: count,
  deliveryCity: citySchema,
  items: z.array(cartLine),
  createdAt: isoDate,
  updatedAt: isoDate,
  estimatedDeliveryAt: isoDate,
  cancelledAt: isoDate.nullable(),
});

export const toolErrorSchema = z.strictObject({
  error: z.strictObject({ code: z.string(), message: z.string() }),
});

export const toolContracts = {
  search_restaurants: {
    input: filters.refine(orderedRanges, "Minimum filters must not exceed maximum filters."),
    output: z.strictObject({
      ...pageFields,
      items: z.array(restaurant.extend({ matchingDishCount: count, featuredDishes: z.array(dish).max(3) })),
    }),
  },
  get_menu: {
    input: filters.extend({ restaurantId: restaurantIdSchema }).refine(orderedRanges, "Minimum filters must not exceed maximum filters."),
    output: z.strictObject({ ...pageFields, restaurant, items: z.array(dish) }),
  },
  add_to_cart: {
    input: z.strictObject({
      dishId: dishIdSchema,
      operation: z.enum(["add", "set", "remove"]).default("add"),
      quantity: quantitySchema.optional(),
    }).refine(({ operation, quantity }) => operation === "remove" ? quantity === undefined : operation !== "set" || quantity !== undefined,
      { message: "Set requires a quantity. Remove omits quantity.", path: ["quantity"] }),
    output: cart,
  },
  view_cart: { input: z.strictObject({}), output: cart },
  preview_order: {
    input: z.strictObject({
      confirmationId: confirmationIdSchema.optional(),
      acknowledgeHighValue: z.literal(true).optional(),
    }).refine(({ confirmationId, acknowledgeHighValue }) => Boolean(confirmationId) === Boolean(acknowledgeHighValue),
      "Supply both fields to acknowledge a high-value preview, or omit both for a new preview."),
    output: preview,
  },
  place_order: { input: placeOrderSchema, output: order },
  track_order: { input: orderIdInput, output: order },
  cancel_order: { input: orderIdInput, output: order.extend({ status: z.literal("CANCELLED"), cancelledAt: isoDate }) },
};

export type ToolName = keyof typeof toolContracts;
