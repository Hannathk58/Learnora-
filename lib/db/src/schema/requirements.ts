import { sql } from "drizzle-orm";
import { createInsertSchema } from "drizzle-zod";
import {
  doublePrecision,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { z } from "zod/v4";
import { accountProfilesTable } from "./profiles";

export const requirementsTable = pgTable(
  "learnora_requirements",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerProfileId: uuid("owner_profile_id")
      .notNull()
      .references(() => accountProfilesTable.id, { onDelete: "cascade" }),
    subjects: text("subjects")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    level: text("level").notNull(),
    qualification: text("qualification"),
    budgetMin: doublePrecision("budget_min"),
    budgetMax: doublePrecision("budget_max"),
    preferredGender: text("preferred_gender").notNull().default("any"),
    state: text("state"),
    city: text("city"),
    languages: text("languages")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    schedule: text("schedule")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    durationMinutes: integer("duration_minutes").notNull().default(60),
    teachingMode: text("teaching_mode").notNull().default("either"),
    details: text("details").notNull().default(""),
    status: text("status").notNull().default("open"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("learnora_requirement_status_created_idx").on(
      table.status,
      table.createdAt,
    ),
    index("learnora_requirement_owner_idx").on(table.ownerProfileId),
  ],
);

export const insertRequirementSchema = createInsertSchema(
  requirementsTable,
).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});
export type InsertRequirement = z.infer<typeof insertRequirementSchema>;
export type RequirementRecord = typeof requirementsTable.$inferSelect;
