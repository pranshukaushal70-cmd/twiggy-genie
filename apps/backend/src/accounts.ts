import { randomBytes } from "node:crypto";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import type { z } from "zod";
import type { evaluationProfileSchema, loginSchema, ProfileInput, signupSchema } from "./contracts.ts";
import { userIdSchema } from "./contracts.ts";
import type { Database } from "./db.ts";
import { inTransaction } from "./db.ts";
import { ApiError } from "./errors.ts";
import { normalizeAllergens } from "./food-policy.ts";
import { Prisma } from "./generated/prisma/client.ts";
import { genieScopeSchema, type GenieScope, type McpIdentity } from "./genie/scope.ts";

const bcryptRounds = 12;
const tokenLifetimeSeconds = 60 * 60;
export const defaultBudgetPaise = 50_000;
const issuer = "twiggy-genie";
const audience = "twiggy-genie-api";
const genieAudience = "twiggy-genie-internal-mcp";

function unauthenticated() {
  return new ApiError(401, "UNAUTHENTICATED", "Sign in to continue.");
}

export const profileSelect = {
  id: true, email: true, isEvaluation: true, diet: true, allergens: true, city: true,
  address: true, latitude: true, longitude: true, budgetPaise: true,
} satisfies Prisma.UserSelect;
export type Account = Prisma.UserGetPayload<{ select: typeof profileSelect }>;

export async function getAccount(db: Prisma.TransactionClient, id: string) {
  const account = await db.user.findUnique({ where: { id }, select: profileSelect });
  if (!account) throw new ApiError(401, "UNAUTHENTICATED", "Sign in to continue.");
  return account;
}

function profileFields(input: ProfileInput) {
  return {
    city: input.city,
    diet: input.diet,
    allergens: input.allergens && normalizeAllergens(input.allergens),
    address: input.address,
    budgetPaise: input.budgetPaise,
    latitude: input.coordinates === null ? null : input.coordinates?.latitude,
    longitude: input.coordinates === null ? null : input.coordinates?.longitude,
  };
}

export function createAccounts(db: Database, secret: string) {
  let dummyHash: Promise<string> | undefined;

  function issueToken(id: string) {
    return jwt.sign({}, secret, {
      algorithm: "HS256", issuer, audience, subject: id, expiresIn: tokenLifetimeSeconds,
    });
  }

  function verify(header: string | undefined, audiences: [string, ...string[]]) {
    const token = /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/i.exec(header ?? "")?.[1];
    if (!token || token.length > 2048) throw unauthenticated();
    let claims: jwt.JwtPayload | string;
    try {
      claims = jwt.verify(token, secret, { algorithms: ["HS256"], issuer, audience: audiences });
    } catch {
      throw unauthenticated();
    }
    if (typeof claims === "string" || typeof claims.aud !== "string" || typeof claims.exp !== "number") {
      throw unauthenticated();
    }
    const subject = userIdSchema.safeParse(claims.sub);
    if (!subject.success) throw unauthenticated();
    return { claims, userId: subject.data };
  }

  return {
    issueToken,
    issueGenieToken(userId: string, genie: GenieScope) {
      return jwt.sign({ genie }, secret, {
        algorithm: "HS256", issuer, audience: genieAudience, subject: userId, expiresIn: 60,
      });
    },
    authenticateMcp(header: string | undefined): McpIdentity {
      const { claims, userId } = verify(header, [audience, genieAudience]);
      if (claims.aud === audience && claims.genie === undefined) return { userId };
      const scope = genieScopeSchema.safeParse(claims.genie);
      if (claims.aud === genieAudience && scope.success) return { userId, genie: scope.data };
      throw unauthenticated();
    },
    async createEvaluationToken(input: z.infer<typeof evaluationProfileSchema>) {
      const account = await db.user.create({
        data: {
          isEvaluation: true,
          city: input.city,
          diet: input.diet,
          allergens: normalizeAllergens(input.allergens),
          budgetPaise: Math.round(input.budget * 100),
          cart: { create: {} },
        },
        select: { id: true },
      });
      return { token: issueToken(account.id) };
    },
    authenticate(header: string | undefined) {
      const { claims, userId } = verify(header, [audience]);
      if (claims.genie !== undefined) throw unauthenticated();
      return userId;
    },
    async signup(input: z.infer<typeof signupSchema>) {
      const passwordHash = await bcrypt.hash(input.password, bcryptRounds);
      try {
        const profile = await db.user.create({
          data: {
            ...profileFields(input.profile), city: input.profile.city,
            budgetPaise: input.profile.budgetPaise === undefined ? defaultBudgetPaise : input.profile.budgetPaise,
            email: input.email, passwordHash, cart: { create: {} },
          },
          select: profileSelect,
        });
        return { token: issueToken(profile.id), expiresInSeconds: tokenLifetimeSeconds, profile };
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
          throw new ApiError(409, "EMAIL_UNAVAILABLE", "That email address cannot be registered.");
        }
        throw error;
      }
    },
    async login(input: z.infer<typeof loginSchema>) {
      const account = await db.user.findUnique({
        where: { email: input.email }, select: { id: true, passwordHash: true, isEvaluation: true },
      });
      const passwordHash = account?.passwordHash ?? await (dummyHash ??= bcrypt.hash(randomBytes(32).toString("hex"), bcryptRounds));
      const matches = await bcrypt.compare(input.password, passwordHash);
      if (!matches || !account?.passwordHash || account.isEvaluation) {
        throw new ApiError(401, "INVALID_CREDENTIALS", "Email or password is incorrect.");
      }
      const profile = await getAccount(db, account.id);
      return { token: issueToken(profile.id), expiresInSeconds: tokenLifetimeSeconds, profile };
    },
    async profile(id: string) {
      return getAccount(db, id);
    },
    async updateProfile(id: string, input: ProfileInput) {
      return inTransaction(db, async (tx) => {
        const current = await getAccount(tx, id);
        if (current.isEvaluation) throw new ApiError(403, "PROFILE_LOCKED", "This profile is read-only.");
        const data = profileFields(input);
        if (input.city && input.city !== current.city) {
          if (input.address === undefined) data.address = null;
          if (input.coordinates === undefined) {
            data.latitude = null;
            data.longitude = null;
          }
        } else if (input.address !== undefined && input.address !== current.address && input.coordinates === undefined) {
          data.latitude = null;
          data.longitude = null;
        }
        const account = await tx.user.update({ where: { id }, data, select: profileSelect });
        await tx.cart.updateMany({ where: { userId: id }, data: { version: { increment: 1 } } });
        return account;
      });
    },
  };
}
