import type { Clock } from "./catalog.ts";
import { inTransaction, type Database } from "./db.ts";
import { ApiError } from "./errors.ts";
import type { Order, OrderStatus, Prisma } from "./generated/prisma/client.ts";

export const orderInclude = {
  items: { orderBy: { dishId: "asc" } },
  restaurant: { select: { id: true, name: true, cuisine: true } },
} satisfies Prisma.OrderInclude;
type OrderDetails = Prisma.OrderGetPayload<{ include: typeof orderInclude }>;

export const acceptanceDelayMs = 30_000;
const preparationDelayMs = 90_000;

function progress(order: Order, now: Date) {
  const start = order.createdAt.getTime();
  const duration = order.etaMinutes * 60_000;
  const steps = [
    [0, "PLACED"],
    [acceptanceDelayMs, "ACCEPTED"],
    [preparationDelayMs, "PREPARING"],
    [Math.floor(duration * 0.6), "OUT_FOR_DELIVERY"],
    [duration, "DELIVERED"],
  ] as const;
  let status: OrderStatus = "PLACED";
  let nextStatusAt: Date | null = null;
  for (const [delay, next] of steps) {
    const time = start + delay;
    if (time > now.getTime()) {
      nextStatusAt = new Date(time);
      break;
    }
    status = next;
  }
  return { status, nextStatusAt };
}

export function orderView(order: OrderDetails) {
  return {
    id: order.id,
    restaurant: order.restaurant,
    status: order.status,
    totalPaise: order.totalPaise,
    currency: "INR" as const,
    etaMinutes: order.etaMinutes,
    estimatedDeliveryAt: new Date(order.createdAt.getTime() + order.etaMinutes * 60_000),
    deliveryAddress: order.deliveryAddress,
    deliveryCity: order.deliveryCity,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
    cancelledAt: order.cancelledAt,
    items: order.items.map(({ dishId, name, quantity, unitPricePaise }) => ({ dishId, name, quantity, unitPricePaise })),
  };
}

async function advanceOrder(tx: Prisma.TransactionClient, order: Order, now: Date) {
  if (!order.nextStatusAt || order.nextStatusAt > now || order.status === "CANCELLED" || order.status === "DELIVERED") return;
  await tx.order.updateMany({
    where: { id: order.id, status: order.status, nextStatusAt: order.nextStatusAt },
    data: progress(order, now),
  });
}

async function ownedOrder(tx: Prisma.TransactionClient, userId: string, id: string) {
  const order = await tx.order.findUnique({ where: { id, userId }, include: orderInclude });
  if (!order) throw new ApiError(404, "ORDER_NOT_FOUND", "Order not found.");
  return order;
}

export function createOrders(db: Database, clock: Clock) {
  return {
    async tick() {
      const now = clock();
      const due = await db.order.findMany({ where: { nextStatusAt: { lte: now } }, orderBy: { nextStatusAt: "asc" }, take: 100 });
      for (const order of due) await advanceOrder(db, order, now);
    },
    async track(userId: string, id: string) {
      const now = clock();
      const order = await ownedOrder(db, userId, id);
      if (!order.nextStatusAt || order.nextStatusAt > now) return orderView(order);
      await advanceOrder(db, order, now);
      return orderView(await ownedOrder(db, userId, id));
    },
    async list(userId: string, limit: number, offset: number) {
      const now = clock();
      const where = { userId };
      const page = { where, orderBy: [{ createdAt: "desc" }, { id: "desc" }] as const, take: limit, skip: offset };
      const datedOrders = await db.order.findMany({ ...page, orderBy: [...page.orderBy] });
      for (const order of datedOrders) await advanceOrder(db, order, now);
      const [orders, total] = await db.$transaction([
        db.order.findMany({ ...page, orderBy: [...page.orderBy], include: orderInclude }),
        db.order.count({ where }),
      ], { isolationLevel: "RepeatableRead" });
      return { items: orders.map(orderView), total, limit, offset };
    },
    async cancel(userId: string, id: string) {
      return inTransaction(db, async (tx) => {
        const now = clock();
        const order = await ownedOrder(tx, userId, id);
        if (order.status === "CANCELLED") return orderView(order);
        if (!["PLACED", "ACCEPTED"].includes(order.status) ||
          now.getTime() >= order.createdAt.getTime() + preparationDelayMs) {
          throw new ApiError(409, "CANCELLATION_WINDOW_CLOSED", "Orders can be cancelled before preparation begins.");
        }
        const cancelled = await tx.order.update({
          where: { id, userId }, data: { status: "CANCELLED", cancelledAt: now, nextStatusAt: null }, include: orderInclude,
        });
        return orderView(cancelled);
      });
    },
  };
}
