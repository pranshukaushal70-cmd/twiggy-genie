import { citySchema, dietSchema } from "@twiggy/shared";
import { z } from "zod";

export const userIdSchema = z.uuid();
export const dishIdSchema = z.string().regex(/^D\d{4}$/);
export const restaurantIdSchema = z.string().regex(/^R\d{3}$/);
export const maxQuantity = 25;
export const maxPaise = 2_147_483_647;
export const quantitySchema = z.number().int().min(1).max(maxQuantity);
export const paiseSchema = z.number().int().min(0).max(maxPaise);
export const allergensSchema = z.array(z.string().trim().min(1).max(64)).max(20);

export const profileSchema = z.strictObject({
  city: citySchema,
  diet: dietSchema.optional(),
  allergens: allergensSchema.optional(),
  budgetPaise: paiseSchema.nullable().optional(),
  address: z.string().trim().min(1).max(300).nullable().optional(),
  coordinates: z.strictObject({
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
  }).nullable().optional(),
});
export const profilePatchSchema = profileSchema.partial().refine((fields) => Object.keys(fields).length > 0);
export type ProfileInput = z.infer<typeof profilePatchSchema>;
export const evaluationProfileSchema = z.strictObject({
  diet: dietSchema,
  allergens: allergensSchema,
  city: citySchema,
  budget: z.number().min(0).max(maxPaise / 100).multipleOf(0.01),
});

const password = z.string().min(1).refine((value) => Buffer.byteLength(value, "utf8") <= 72);
const credentials = { email: z.string().trim().toLowerCase().pipe(z.email().max(254)), password };
export const loginSchema = z.strictObject(credentials);
export const signupSchema = z.strictObject({
  ...credentials,
  password: password.refine((value) => [...value].length >= 12),
  profile: profileSchema,
});

function queryInteger(min: number, max: number) {
  return z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().min(min).max(max));
}

export const catalogQuerySchema = z.strictObject({
  query: z.string().trim().min(1).max(100).optional(),
  dishQuery: z.string().trim().min(1).max(100).optional(),
  cuisine: z.string().trim().min(1).max(100).optional(),
  city: citySchema.optional(),
  diet: dietSchema.optional(),
  minRating: z.string().regex(/^[0-5](?:\.\d{1,2})?$/).transform(Number).pipe(z.number().min(0).max(5)).optional(),
  minPricePaise: queryInteger(0, maxPaise).optional(),
  maxPricePaise: queryInteger(0, maxPaise).optional(),
  minSpice: queryInteger(0, 5).optional(),
  maxSpice: queryInteger(0, 5).optional(),
  maxEtaMinutes: queryInteger(1, 1440).optional(),
  openOnly: z.enum(["true", "false"]).transform((value) => value === "true").optional(),
  limit: queryInteger(1, 100).default(20),
  offset: queryInteger(0, 10_000).default(0),
}).refine((query) => (query.minPricePaise ?? 0) <= (query.maxPricePaise ?? maxPaise) &&
  (query.minSpice ?? 0) <= (query.maxSpice ?? 5));
export type CatalogQuery = z.infer<typeof catalogQuerySchema> & { allergens?: string[] };

export const addItemSchema = z.strictObject({ dishId: dishIdSchema, quantity: quantitySchema });
export const updateItemSchema = z.strictObject({ quantity: quantitySchema });
export const confirmationIdSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
export const placeOrderSchema = z.strictObject({
  confirmationId: confirmationIdSchema,
  additionalConfirmationId: confirmationIdSchema.optional(),
});
export const acknowledgeSchema = z.strictObject({
  confirmationId: confirmationIdSchema,
  acknowledgeHighValue: z.literal(true),
});
export const orderListSchema = z.strictObject({
  limit: queryInteger(1, 100).default(20),
  offset: queryInteger(0, 10_000).default(0),
});
export const emptyBodySchema = z.strictObject({}).default({});
