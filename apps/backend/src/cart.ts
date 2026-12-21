import { getAccount } from "./accounts.ts";
import type { Account } from "./accounts.ts";
import type { Clock } from "./catalog.ts";
import { maxPaise, maxQuantity } from "./contracts.ts";
import { inTransaction, type Database } from "./db.ts";
import { ApiError } from "./errors.ts";
import { allergenConflict, estimateDelivery, isRestaurantOpen, meetsDiet } from "./food-policy.ts";
import type { Dish, Prisma, Restaurant } from "./generated/prisma/client.ts";

const include = {
  items: { include: { dish: { include: { restaurant: true } } }, orderBy: { dishId: "asc" } },
} satisfies Prisma.CartInclude;
export type Cart = Prisma.CartGetPayload<{ include: typeof include }>;
type CartLine = Cart["items"][number];

export async function getCart(db: Prisma.TransactionClient, userId: string) {
  const cart = await db.cart.findUnique({ where: { userId }, include });
  if (!cart) throw new ApiError(404, "CART_NOT_FOUND", "Cart not found.");
  return cart;
}

function checkDish(account: Account, dish: Dish & { restaurant: Restaurant }, now: Date) {
  if (dish.restaurant.city !== account.city) {
    throw new ApiError(409, "WRONG_CITY", "The restaurant is outside your delivery city.");
  }
  if (!isRestaurantOpen(dish.restaurant, now)) {
    throw new ApiError(409, "RESTAURANT_CLOSED", "The restaurant is closed.");
  }
  if (!meetsDiet(dish, account.diet)) {
    throw new ApiError(409, "DIET_CONFLICT", "A dish does not fit your dietary preferences.");
  }
  const conflict = allergenConflict(dish, account.allergens);
  if (conflict) {
    throw new ApiError(409, conflict, conflict === "ALLERGEN_CONFLICT"
      ? "A dish contains an allergen from your profile."
      : "Available ingredient data cannot verify your allergen preferences.");
  }
}

export function validateCart(account: Account, items: CartLine[], now: Date) {
  const restaurant = items[0]?.dish.restaurant;
  if (!restaurant) throw new ApiError(409, "CART_EMPTY", "Add a dish before checking out.");
  for (const line of items) {
    if (line.dish.restaurantId !== restaurant.id) {
      throw new ApiError(409, "MIXED_RESTAURANTS", "Checkout supports dishes from one restaurant per cart.");
    }
    if (!Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > maxQuantity) {
      throw new ApiError(409, "QUANTITY_LIMIT", `Each dish can have up to ${maxQuantity} servings.`);
    }
    if (!Number.isSafeInteger(line.dish.pricePaise) || line.dish.pricePaise < 1 || line.dish.pricePaise > maxPaise) {
      throw new ApiError(409, "INVALID_CATALOG_PRICE", "A current item price is unavailable.");
    }
    checkDish(account, line.dish, now);
  }
  const totalPaise = items.reduce((sum, line) => sum + line.quantity * line.dish.pricePaise, 0);
  if (!Number.isSafeInteger(totalPaise) || totalPaise < 1 || totalPaise > maxPaise) {
    throw new ApiError(409, "AMOUNT_OUT_OF_RANGE", "The cart total is outside the supported range.");
  }
  if (account.budgetPaise !== null && totalPaise > account.budgetPaise) {
    throw new ApiError(409, "BUDGET_EXCEEDED", "The cart exceeds your saved budget.");
  }
  const prepMinutes = Math.max(...items.map(({ dish }) => dish.prepMinutes));
  return { restaurant, totalPaise, delivery: estimateDelivery(restaurant, account, prepMinutes) };
}

export function cartView(cart: Cart, account: Account, now: Date) {
  const items = cart.items.map(({ dish, quantity }) => ({
    dishId: dish.id, name: dish.name, restaurantId: dish.restaurantId,
    quantity, unitPricePaise: dish.pricePaise, lineTotalPaise: dish.pricePaise * quantity,
  }));
  const totalPaise = items.reduce((sum, item) => sum + item.lineTotalPaise, 0);
  const source = cart.items[0]?.dish.restaurant;
  const restaurant = source ? { id: source.id, name: source.name, city: source.city } : null;
  const base = {
    id: cart.id, version: cart.version, items, restaurant,
    subtotalPaise: totalPaise, chargesPaise: 0, totalPaise, currency: "INR" as const,
  };
  try {
    const { delivery } = validateCart(account, cart.items, now);
    return { ...base, delivery, checkoutIssue: null };
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    return { ...base, delivery: null, checkoutIssue: { code: error.code, message: error.message } };
  }
}

export function createCart(db: Database, clock: Clock) {
  async function change(userId: string, dishId: string, quantity: number, mode: "add" | "set") {
    return inTransaction(db, async (tx) => {
      const account = await getAccount(tx, userId);
      const cart = await getCart(tx, userId);
      const existing = cart.items.find((line) => line.dishId === dishId);
      if (mode === "set" && !existing) throw new ApiError(404, "CART_ITEM_NOT_FOUND", "Dish is not in your cart.");
      const previous = existing?.quantity ?? 0;
      const next = mode === "add" ? previous + quantity : quantity;
      if (!Number.isInteger(quantity) || quantity < (mode === "add" ? 1 : 0) || next > maxQuantity) {
        throw new ApiError(409, "QUANTITY_LIMIT", `Each dish can have up to ${maxQuantity} servings.`);
      }
      const now = clock();
      if (next === previous) return cartView(cart, account, now);

      if (next > previous) {
        const dish = existing?.dish ?? await tx.dish.findUnique({ where: { id: dishId }, include: { restaurant: true } });
        if (!dish) throw new ApiError(404, "DISH_NOT_FOUND", "Dish not found.");
        const otherLines = cart.items.filter((line) => line.dishId !== dishId);
        validateCart(account, [...otherLines, { cartId: cart.id, dishId, quantity: next, dish }], now);
      }

      if (next === 0) {
        await tx.cartItem.delete({ where: { cartId_dishId: { cartId: cart.id, dishId } } });
      } else {
        await tx.cartItem.upsert({
          where: { cartId_dishId: { cartId: cart.id, dishId } },
          create: { cartId: cart.id, dishId, quantity: next },
          update: { quantity: next },
        });
      }
      const updated = await tx.cart.update({ where: { id: cart.id }, data: { version: { increment: 1 } }, include });
      return cartView(updated, account, now);
    });
  }

  return {
    async view(userId: string) {
      return inTransaction(db, async (tx) => cartView(await getCart(tx, userId), await getAccount(tx, userId), clock()));
    },
    add: (userId: string, dishId: string, quantity: number) => change(userId, dishId, quantity, "add"),
    update: (userId: string, dishId: string, quantity: number) => change(userId, dishId, quantity, "set"),
    remove: (userId: string, dishId: string) => change(userId, dishId, 0, "set"),
  };
}
