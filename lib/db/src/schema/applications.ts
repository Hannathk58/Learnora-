import { createInsertSchema } from "drizzle-zod";
import {
  doublePrecision,
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { z } from "zod/v4";
import { requirementsTable } from "./requirements";
import { tutorsTable } from "./tutors";

export const applicationsTable = pgTable(
  "learnora_applications",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    requirementId: uuid("requirement_id")
      .notNull()
      .references(() => requirementsTable.id, { onDelete: "cascade" }),
    tutorId: uuid("tutor_id")
      .notNull()
      .references(() => tutorsTable.id, { onDelete: "cascade" }),
    proposedHourlyFee: doublePrecision("proposed_hourly_fee").notNull(),
    message: text("message").notNull().default(""),
    status: text("status").notNull().default("applied"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    uniqueIndex("learnora_application_requirement_tutor_idx").on(
      table.requirementId,
      table.tutorId,
    ),
    index("learnora_application_status_idx").on(table.status),
  ],
);

export const insertApplicationSchema = createInsertSchema(
  applicationsTable,
).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});
export type InsertApplication = z.infer<typeof insertApplicationSchema>;
export type ApplicationRecord = typeof applicationsTable.$inferSelect;
