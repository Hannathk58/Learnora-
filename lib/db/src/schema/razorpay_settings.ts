import { boolean, pgTable, text, timestamp } from "drizzle-orm/pg-core";

/** Owner-controlled Razorpay readiness settings. Secret keys are never stored in the database. */
export const razorpaySettingsTable = pgTable("learnora_razorpay_settings", {
  id: text("id").primaryKey().default("main"),
  enabled: boolean("enabled").notNull().default(false),
  mode: text("mode").notNull().default("test"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
