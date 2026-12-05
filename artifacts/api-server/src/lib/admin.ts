import { clerkClient, getAuth } from "@clerk/express";
import type { RequestHandler } from "express";

/**
 * The app owner is identified by e-mail address, set in the ADMIN_EMAILS
 * environment variable (comma separated). Nobody else ever sees the Admin
 * page, and every /api/admin route re-checks this on the server.
 */
function adminEmails(): string[] {
  return (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}

const CACHE_MS = 5 * 60 * 1000;
const cache = new Map<string, { admin: boolean; at: number }>();

export async function isAdminUser(clerkUserId: string): Promise<boolean> {
  const allowed = adminEmails();
  if (allowed.length === 0) return false;
  const hit = cache.get(clerkUserId);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.admin;
  let admin = false;
  try {
    const user = await clerkClient.users.getUser(clerkUserId);
    admin = user.emailAddresses.some(
      (email) =>
        email.verification?.status === "verified" &&
        allowed.includes(email.emailAddress.trim().toLowerCase()),
    );
  } catch {
    admin = false;
  }
  cache.set(clerkUserId, { admin, at: Date.now() });
  return admin;
}

export const requireAdmin: RequestHandler = async (req, res, next) => {
  const clerkUserId = getAuth(req).userId;
  if (!clerkUserId) {
    res.status(401).json({ error: "Sign in to continue." });
    return;
  }
  if (!(await isAdminUser(clerkUserId))) {
    res.status(403).json({ error: "This page is only for the Learnora owner." });
    return;
  }
  res.locals.clerkUserId = clerkUserId;
  next();
};
