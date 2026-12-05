import { sql } from "drizzle-orm";
import { createInsertSchema } from "drizzle-zod";
import {
  index,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { z } from "zod/v4";
import { accountProfilesTable } from "./profiles";
import { requirementsTable } from "./requirements";
import { tutorsTable } from "./tutors";

export const demoRequestsTable = pgTable(
  "learnora_demo_requests",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    requestedByProfileId: uuid("requested_by_profile_id")
      .notNull()
      .references(() => accountProfilesTable.id, { onDelete: "cascade" }),
    tutorId: uuid("tutor_id")
      .notNull()
      .references(() => tutorsTable.id, { onDelete: "cascade" }),
    requirementId: uuid("requirement_id").references(
      () => requirementsTable.id,
      { onDelete: "set null" },
    ),
    subject: text("subject").notNull(),
    preferredTimes: text("preferred_times")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    teachingMode: text("teaching_mode").notNull(),
    status: text("status").notNull().default("requested"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("learnora_demo_requester_idx").on(table.requestedByProfileId)],
);

export const insertDemoRequestSchema = createInsertSchema(
  demoRequestsTable,
).omit({ id: true, createdAt: true });
export type InsertDemoRequest = z.infer<typeof insertDemoRequestSchema>;
export type DemoRequestRecord = typeof demoRequestsTable.$inferSelect;
