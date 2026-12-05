import { createInsertSchema } from "drizzle-zod";
import { boolean, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { z } from "zod/v4";

export const accountProfilesTable = pgTable("learnora_account_profiles", {
  id: uuid("id").defaultRandom().primaryKey(),
  clerkUserId: text("clerk_user_id").notNull().unique(),
  displayName: text("display_name").notNull(),
  role: text("role").notNull(),
  gender: text("gender").notNull(),
  state: text("state").notNull().default(""),
  city: text("city").notNull().default(""),
  languages: text("languages")
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
  isMinor: boolean("is_minor").notNull().default(false),
  parentConsentGiven: boolean("parent_consent_given").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export const insertAccountProfileSchema = createInsertSchema(
  accountProfilesTable,
).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertAccountProfile = z.infer<typeof insertAccountProfileSchema>;
export type AccountProfileRecord = typeof accountProfilesTable.$inferSelect;
