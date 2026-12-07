import { and, eq } from "drizzle-orm";
import { Router, type IRouter } from "express";
import { db, pushSubscriptionsTable } from "@workspace/db";
import { getCurrentProfile, requireAuth } from "../lib/auth";

const router: IRouter = Router();

router.get("/push/public-key", (_req, res) => {
  res.json({ publicKey: process.env.VAPID_PUBLIC_KEY ?? "" });
});

router.post("/push/subscribe", requireAuth, async (req, res): Promise<void> => {
  const profile = await getCurrentProfile(res);
  if (!profile) {
    res.status(404).json({ error: "Complete your Learnora profile first." });
    return;
  }
  if (profile.role !== "tutor") {
    res.status(403).json({ error: "Only tutor accounts can enable these alerts." });
    return;
  }
  const sub = req.body?.subscription;
  const endpoint = typeof sub?.endpoint === "string" ? sub.endpoint : "";
  const p256dh = typeof sub?.keys?.p256dh === "string" ? sub.keys.p256dh : "";
  const auth = typeof sub?.keys?.auth === "string" ? sub.keys.auth : "";
  if (!endpoint.startsWith("https://") || !p256dh || !auth) {
    res.status(400).json({ error: "The browser subscription is incomplete." });
    return;
  }
  await db.insert(pushSubscriptionsTable).values({
    profileId: profile.id,
    endpoint,
    subscription: {
      endpoint,
      expirationTime: typeof sub.expirationTime === "number" ? sub.expirationTime : null,
      keys: { p256dh, auth },
    },
  }).onConflictDoUpdate({
    target: pushSubscriptionsTable.endpoint,
    set: {
      profileId: profile.id,
      subscription: {
        endpoint,
        expirationTime: typeof sub.expirationTime === "number" ? sub.expirationTime : null,
        keys: { p256dh, auth },
      },
      updatedAt: new Date(),
    },
  });
  res.status(201).json({ ok: true });
});

router.delete("/push/subscribe", requireAuth, async (req, res): Promise<void> => {
  const profile = await getCurrentProfile(res);
  if (!profile) {
    res.status(404).json({ error: "Complete your Learnora profile first." });
    return;
  }
  const endpoint = typeof req.body?.endpoint === "string" ? req.body.endpoint : "";
  if (endpoint) {
    await db.delete(pushSubscriptionsTable).where(
      and(eq(pushSubscriptionsTable.profileId, profile.id), eq(pushSubscriptionsTable.endpoint, endpoint)),
    );
  }
  res.json({ ok: true });
});

export default router;
