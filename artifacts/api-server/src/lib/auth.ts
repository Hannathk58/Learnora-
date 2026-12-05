import { getAuth } from "@clerk/express";
import type { RequestHandler, Response } from "express";
import { eq } from "drizzle-orm";
import { accountProfilesTable, db } from "@workspace/db";

export const requireAuth: RequestHandler = (req, res, next) => {
  const clerkUserId = getAuth(req).userId;
  if (!clerkUserId) {
    res.status(401).json({ error: "Sign in to continue." });
    return;
  }
  res.locals.clerkUserId = clerkUserId;
  next();
};

export function getClerkUserId(res: Response): string {
  const clerkUserId = res.locals.clerkUserId;
  if (typeof clerkUserId !== "string") {
    throw new Error("Authenticated account context is missing.");
  }
  return clerkUserId;
}

export async function getAccountProfileByClerkId(clerkUserId: string) {
  const [profile] = await db
    .select()
    .from(accountProfilesTable)
    .where(eq(accountProfilesTable.clerkUserId, clerkUserId))
    .limit(1);
  return profile;
}

export async function getCurrentProfile(res: Response) {
  return getAccountProfileByClerkId(getClerkUserId(res));
}
