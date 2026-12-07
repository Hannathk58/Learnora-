import { and, eq } from "drizzle-orm";
import { createECDH } from "node:crypto";
import { requireAdmin } from "../lib/admin";

import { Router, type IRouter } from "express";
import { db, pushSubscriptionsTable } from "@workspace/db";
import { getCurrentProfile, requireAuth } from "../lib/auth";

const router: IRouter = Router();

router.get("/admin/push-key-status", requireAdmin, (_req, res) => {
  res.json({ configured: Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY && process.env.VAPID_SUBJECT) });
});

router.post("/admin/push-keys/generate", requireAdmin, (_req, res) => {
  try {
    if (process.env.VAPID_PUBLIC_KEY || process.env.VAPID_PRIVATE_KEY) {
      res.status(409).json({ error: "Push keys already exist in the server settings. Do not replace them unless you intend to reset tutor subscriptions." });
      return;
    }
    const ecdh = createECDH("prime256v1");
    ecdh.generateKeys();
    const encode = (value: Buffer) => value.toString("base64").replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/g, "");
    res.json({
      publicKey: encode(ecdh.getPublicKey()),
      privateKey: encode(ecdh.getPrivateKey()),
      subject: "mailto:learnora.support2026@gmail.com",
      warning: "Copy the private key directly into Render environment settings. Never share it in a chat or public place. This key is shown only once.",
    });
  } catch (error) {
    console.error("[Learnora] VAPID key generation failed:", error);
    res.status(500).json({ error: "The server could not generate push keys. Check the Render logs for the detailed error." });
  }
});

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
