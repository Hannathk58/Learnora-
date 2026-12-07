import { eq } from "drizzle-orm";
import { Router, type IRouter } from "express";
import { contactDetailsTable, db } from "@workspace/db";
import { requireAdmin } from "../lib/admin";

const router: IRouter = Router();
const defaults = {
  id: "main",
  phone: "+91 90000 00000",
  email: "learnora.support2026@gmail.com",
  whatsapp: "919000000000",
  instagram: "learnora.official.in",
};
async function currentDetails() {
  const [saved] = await db.select().from(contactDetailsTable).where(eq(contactDetailsTable.id, "main")).limit(1);
  return saved ?? defaults;
}
router.get("/contact-details", async (_req, res): Promise<void> => {
  const d = await currentDetails();
  res.json({ phone: d.phone, email: d.email, whatsapp: d.whatsapp, instagram: d.instagram });
});
router.get("/admin/contact-details", requireAdmin, async (_req, res): Promise<void> => {
  const d = await currentDetails();
  res.json({ phone: d.phone, email: d.email, whatsapp: d.whatsapp, instagram: d.instagram });
});
router.patch("/admin/contact-details", requireAdmin, async (req, res): Promise<void> => {
  const phone = typeof req.body?.phone === "string" ? req.body.phone.trim().slice(0, 40) : "";
  const email = typeof req.body?.email === "string" ? req.body.email.trim().slice(0, 160) : "";
  const whatsapp = typeof req.body?.whatsapp === "string" ? req.body.whatsapp.replace(/\\D/g, "").slice(0, 20) : "";
  const instagram = typeof req.body?.instagram === "string" ? req.body.instagram.trim().replace(/^@/, "").slice(0, 60) : "";
  if (!phone || !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email) || !whatsapp || !instagram) {
    res.status(400).json({ error: "Enter a phone number, valid email, WhatsApp number with country code, and Instagram username." });
    return;
  }
  const [saved] = await db.insert(contactDetailsTable).values({ id: "main", phone, email, whatsapp, instagram })
    .onConflictDoUpdate({ target: contactDetailsTable.id, set: { phone, email, whatsapp, instagram, updatedAt: new Date() } }).returning();
  res.json({ phone: saved.phone, email: saved.email, whatsapp: saved.whatsapp, instagram: saved.instagram });
});
export default router;
