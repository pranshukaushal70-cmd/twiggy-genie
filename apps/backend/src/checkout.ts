import { createHash, randomBytes } from "node:crypto";
import { getAccount } from "./accounts.ts";
import { cartView, getCart, validateCart, type Cart } from "./cart.ts";
import type { Clock } from "./catalog.ts";
import { inTransaction, type Database } from "./db.ts";
import { ApiError } from "./errors.ts";
import type { Prisma } from "./generated/prisma/client.ts";
import { acceptanceDelayMs, orderInclude, orderView } from "./orders.ts";

const previewLifetimeMs = 5 * 60_000;
export const highValuePaise = 200_000;

function digest(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function snapshot(cart: Cart) {
  return cart.items.map(({ dish, quantity }) => [dish.id, quantity, dish.pricePaise]);
}

async function validatedConfirmation(tx: Prisma.TransactionClient, userId: string, token: string, now: Date) {
  const confirmation = await tx.confirmation.findUnique({ where: { idHash: digest(token), userId } });
  if (!confirmation || confirmation.consumedAt) {
    throw new ApiError(409, "INVALID_CONFIRMATION", "Generate a new cart preview to confirm this order.");
  }
  if (confirmation.expiresAt <= now) throw new ApiError(409, "CONFIRMATION_EXPIRED", "Your cart preview has expired.");
  const account = await getAccount(tx, userId);
  const cart = await getCart(tx, userId);
  if (cart.id !== confirmation.cartId || cart.version !== confirmation.cartVersion ||
    JSON.stringify(snapshot(cart)) !== JSON.stringify(confirmation.items)) {
    throw new ApiError(409, "STALE_CONFIRMATION", "The cart or profile changed. Request a fresh preview.");
  }
  const quote = validateCart(account, cart.items, now);
  if (quote.totalPaise !== confirmation.totalPaise) {
    throw new ApiError(409, "STALE_CONFIRMATION", "The cart total changed. Request a fresh preview.");
  }
  return { confirmation, account, cart, quote };
}

export function createCheckout(db: Database, clock: Clock) {
  return {
    async preview(userId: string) {
      return inTransaction(db, async (tx) => {
        const account = await getAccount(tx, userId);
        const cart = await getCart(tx, userId);
        const now = clock();
        const { totalPaise } = validateCart(account, cart.items, now);
        const confirmationId = randomBytes(32).toString("base64url");
        const expiresAt = new Date(now.getTime() + previewLifetimeMs);
        await tx.confirmation.create({
          data: {
            idHash: digest(confirmationId), userId, cartId: cart.id, cartVersion: cart.version,
            expiresAt, items: snapshot(cart), totalPaise,
          },
        });
        return { ...cartView(cart, account, now), confirmationId, expiresAt, requiresAdditionalConfirmation: totalPaise > highValuePaise };
      });
    },
    async acknowledgeHighValue(userId: string, token: string) {
      return inTransaction(db, async (tx) => {
        const now = clock();
        const { confirmation, quote, account, cart } = await validatedConfirmation(tx, userId, token, now);
        if (quote.totalPaise <= highValuePaise) {
          throw new ApiError(409, "ADDITIONAL_CONFIRMATION_NOT_REQUIRED", "This order does not require an additional confirmation.");
        }
        const additionalConfirmationId = randomBytes(32).toString("base64url");
        await tx.confirmation.update({
          where: { idHash: confirmation.idHash }, data: { additionalIdHash: digest(additionalConfirmationId) },
        });
        return {
          ...cartView(cart, account, now), confirmationId: token, additionalConfirmationId,
          expiresAt: confirmation.expiresAt, requiresAdditionalConfirmation: true,
        };
      });
    },
    async place(userId: string, token: string, additionalToken?: string) {
      return inTransaction(db, async (tx) => {
        const now = clock();
        const { confirmation, account, cart, quote } = await validatedConfirmation(tx, userId, token, now);
        if (quote.totalPaise > highValuePaise && (!additionalToken || digest(additionalToken) !== confirmation.additionalIdHash)) {
          throw new ApiError(409, "ADDITIONAL_CONFIRMATION_REQUIRED", "Confirm the high-value order separately before placing it.");
        }
        const consumed = await tx.confirmation.updateMany({
          where: { idHash: confirmation.idHash, userId, consumedAt: null, expiresAt: { gt: now } },
          data: { consumedAt: now },
        });
        if (consumed.count !== 1) throw new ApiError(409, "INVALID_CONFIRMATION", "Generate a new cart preview to confirm this order.");
        const order = await tx.order.create({
          data: {
            userId, restaurantId: quote.restaurant.id, confirmationIdHash: confirmation.idHash,
            totalPaise: quote.totalPaise, etaMinutes: quote.delivery.etaMinutes, deliveryCity: account.city,
            deliveryAddress: account.address, createdAt: now, nextStatusAt: new Date(now.getTime() + acceptanceDelayMs),
            items: { create: cart.items.map(({ dish, quantity }) => ({
              dishId: dish.id, name: dish.name, quantity, unitPricePaise: dish.pricePaise,
            })) },
          },
          include: orderInclude,
        });
        await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
        await tx.cart.update({ where: { id: cart.id }, data: { version: { increment: 1 } } });
        return orderView(order);
      });
    },
  };
}
