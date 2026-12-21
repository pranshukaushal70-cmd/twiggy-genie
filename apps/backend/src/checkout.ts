import { createHash, randomBytes } from "node:crypto";
import { getAccount, type Account } from "./accounts.ts";
import { cartView, getCart, validateCart, type Cart } from "./cart.ts";
import type { Clock } from "./catalog.ts";
import { inTransaction, type Database } from "./db.ts";
import { ApiError } from "./errors.ts";
import type { GenieApproval, Prisma } from "./generated/prisma/client.ts";
import type { GenieBinding } from "./genie/scope.ts";
import { acceptanceDelayMs, orderInclude, orderView } from "./orders.ts";

const previewLifetimeMs = 5 * 60_000;
export const highValuePaise = 200_000;

function digest(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function snapshot(cart: Cart) {
  return cart.items.map(({ dish, quantity }) => [dish.id, quantity, dish.pricePaise]);
}

function contextHash(account: Account, cart: Cart, delivery: ReturnType<typeof validateCart>["delivery"]) {
  const { city, address, latitude, longitude, diet, allergens, budgetPaise } = account;
  return digest(JSON.stringify([
    city, address, latitude, longitude, diet, [...allergens].sort(), budgetPaise, delivery,
    cart.items.map(({ dish }) => [dish.name, dish.vegType, dish.jainFriendly, [...dish.allergens].sort()]),
  ]));
}

function matchGenieApproval(approval: GenieApproval | null, binding: GenieBinding | undefined) {
  if (!approval && !binding) return null;
  if (!approval || !binding || approval.id !== binding.approvalId || approval.conversationId !== binding.conversationId) {
    throw new ApiError(409, "GENIE_APPROVAL_REQUIRED", "Use the matching Genie approval flow for this preview.");
  }
  if (approval.supersededAt) throw new ApiError(409, "STALE_APPROVAL", "Use the latest preview in this conversation.");
  return approval;
}

function requireGenieApproval(approval: GenieApproval | null, binding: GenieBinding | undefined, totalPaise: number) {
  const matched = matchGenieApproval(approval, binding);
  if (matched && (!matched.approvedAt || totalPaise > highValuePaise && !matched.highValueApprovedAt)) {
    throw new ApiError(409, "HUMAN_APPROVAL_REQUIRED", "Explicit approval of the displayed preview is required.");
  }
}

async function validatedConfirmation(tx: Prisma.TransactionClient, userId: string, token: string, now: Date) {
  const confirmation = await tx.confirmation.findUnique({
    where: { idHash: digest(token), userId }, include: { genieApproval: true },
  });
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
  if (confirmation.contextHash && confirmation.contextHash !== contextHash(account, cart, quote.delivery)) {
    throw new ApiError(409, "STALE_CONFIRMATION", "The delivery details or dish metadata changed. Request a fresh preview.");
  }
  return { confirmation, account, cart, quote };
}

export function createCheckout(db: Database, clock: Clock) {
  return {
    async preview(userId: string, genie?: GenieBinding) {
      return inTransaction(db, async (tx) => {
        const account = await getAccount(tx, userId);
        const cart = await getCart(tx, userId);
        const now = clock();
        const { totalPaise, delivery } = validateCart(account, cart.items, now);
        const confirmationId = randomBytes(32).toString("base64url");
        const expiresAt = new Date(now.getTime() + previewLifetimeMs);
        if (genie) {
          await tx.genieApproval.updateMany({
            where: {
              conversationId: genie.conversationId, supersededAt: null,
              confirmation: { userId, consumedAt: null, expiresAt: { gt: now } },
            },
            data: { supersededAt: now },
          });
        }
        await tx.confirmation.create({
          data: {
            idHash: digest(confirmationId), userId, cartId: cart.id, cartVersion: cart.version,
            expiresAt, items: snapshot(cart), totalPaise, contextHash: contextHash(account, cart, delivery),
            genieApproval: genie && { create: { id: genie.approvalId, conversationId: genie.conversationId } },
          },
        });
        return { ...cartView(cart, account, now), confirmationId, expiresAt, requiresAdditionalConfirmation: totalPaise > highValuePaise };
      });
    },
    async recordGenieApproval(
      userId: string,
      binding: GenieBinding,
      displayed: { confirmationId: string; version: number; totalPaise: number; additionalApprovalChallenge?: string },
      stage: "approve" | "approve_high_value",
    ) {
      return inTransaction(db, async (tx) => {
        const now = clock();
        const { confirmation } = await validatedConfirmation(tx, userId, displayed.confirmationId, now);
        const approval = matchGenieApproval(confirmation.genieApproval, binding);
        if (!approval) throw new ApiError(409, "GENIE_APPROVAL_REQUIRED", "A Genie preview is required.");
        if (displayed.version !== confirmation.cartVersion || displayed.totalPaise !== confirmation.totalPaise) {
          throw new ApiError(409, "STALE_APPROVAL", "The displayed cart or total does not match this preview.");
        }
        const highValue = confirmation.totalPaise > highValuePaise;
        if (stage === "approve_high_value" && (!highValue || !approval.approvedAt)) {
          throw new ApiError(409, "INVALID_APPROVAL_STAGE", "Approve the order summary before acknowledging a high-value order.");
        }
        if (stage === "approve_high_value") {
          if (approval.highValueApprovedAt) throw new ApiError(409, "APPROVAL_ALREADY_RECORDED", "This approval step was already recorded.");
          if (!displayed.additionalApprovalChallenge || digest(displayed.additionalApprovalChallenge) !== approval.highValueChallengeHash) {
            throw new ApiError(409, "INVALID_APPROVAL_CHALLENGE", "Use the separate high-value approval challenge.");
          }
          await tx.genieApproval.update({ where: { id: approval.id }, data: { highValueApprovedAt: now } });
          return { state: "approved" };
        }
        if (approval.approvedAt) throw new ApiError(409, "APPROVAL_ALREADY_RECORDED", "This approval step was already recorded.");
        const additionalApprovalChallenge = highValue ? randomBytes(32).toString("base64url") : undefined;
        await tx.genieApproval.update({
          where: { id: approval.id },
          data: { approvedAt: now, highValueChallengeHash: additionalApprovalChallenge && digest(additionalApprovalChallenge) },
        });
        return additionalApprovalChallenge ? { state: "additional_approval_required", additionalApprovalChallenge } : { state: "approved" };
      });
    },
    async authorizeGeniePlacement(userId: string, token: string, binding: GenieBinding) {
      return inTransaction(db, async (tx) => {
        const { confirmation } = await validatedConfirmation(tx, userId, token, clock());
        requireGenieApproval(confirmation.genieApproval, binding, confirmation.totalPaise);
        return { highValue: confirmation.totalPaise > highValuePaise };
      });
    },
    async acknowledgeHighValue(userId: string, token: string, genie?: GenieBinding) {
      return inTransaction(db, async (tx) => {
        const now = clock();
        const { confirmation, quote, account, cart } = await validatedConfirmation(tx, userId, token, now);
        requireGenieApproval(confirmation.genieApproval, genie, quote.totalPaise);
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
    async place(userId: string, token: string, additionalToken?: string, genie?: GenieBinding) {
      return inTransaction(db, async (tx) => {
        const now = clock();
        const { confirmation, account, cart, quote } = await validatedConfirmation(tx, userId, token, now);
        requireGenieApproval(confirmation.genieApproval, genie, quote.totalPaise);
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
