import { pgTable, text, timestamp } from "drizzle-orm/pg-core";

/** Public contact details editable only by the Learnora owner. */
export const contactDetailsTable = pgTable("learnora_contact_details", {
  id: text("id").primaryKey().default("main"),
  phone: text("phone").notNull().default(""),
  email: text("email").notNull().default("learnora.support2026@gmail.com"),
  whatsapp: text("whatsapp").notNull().default(""),
  instagram: text("instagram").notNull().default("learnora.official.in"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
