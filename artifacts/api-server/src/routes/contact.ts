import { eq } from "drizzle-orm";
import { Router, type IRouter } from "express";
import { contactDetailsTable, db } from "@workspace/db";
import { requireAdmin } from "../lib/admin";

const router: IRouter = Router();
const defaults = {
  id: "main",
  phone: "",
  email: "classavenue.official@gmail.com",
  whatsapp: "",
  instagram: "classavenue.official",
};
async function currentDetails() {
  const [saved] = await db.select().from(contactDetailsTable).where(eq(contactDetailsTable.id, "main")).limit(1);
  if (saved && (saved.email === "learnora.support2026@gmail.com" || saved.instagram === "learnora.official.in")) {
    const [updated] = await db.update(contactDetailsTable)
      .set({ phone: "", email: "classavenue.official@gmail.com", whatsapp: "", instagram: "classavenue.official", updatedAt: new Date() })
      .where(eq(contactDetailsTable.id, "main"))
      .returning();
    return updated ?? defaults;
  }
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
  const whatsapp = typeof req.body?.whatsapp === "string" ? req.body.whatsapp.replace(/\D/g, "").slice(0, 20) : "";
  const instagram = typeof req.body?.instagram === "string" ? req.body.instagram.trim().replace(/^@/, "").slice(0, 60) : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !instagram) {
    res.status(400).json({ error: "Enter a valid support email and Instagram username. Phone and WhatsApp are optional." });
    return;
  }
  const [saved] = await db.insert(contactDetailsTable).values({ id: "main", phone, email, whatsapp, instagram })
    .onConflictDoUpdate({ target: contactDetailsTable.id, set: { phone, email, whatsapp, instagram, updatedAt: new Date() } }).returning();
  res.json({ phone: saved.phone, email: saved.email, whatsapp: saved.whatsapp, instagram: saved.instagram });
});
export default router;
