import { sql } from "drizzle-orm";
import { createInsertSchema } from "drizzle-zod";
import {
  boolean,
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

export const tutorsTable = pgTable(
  "learnora_tutor_profiles",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    profileId: uuid("profile_id")
      .notNull()
      .unique()
      .references(() => accountProfilesTable.id, { onDelete: "cascade" }),
    photoUrl: text("photo_url"),
    education: text("education").notNull().default(""),
    qualifications: text("qualifications")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    subjects: text("subjects")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    skills: text("skills")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    experienceYears: doublePrecision("experience_years").notNull().default(0),
    experienceNotes: text("experience_notes")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    levels: text("levels")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    teachingModes: text("teaching_modes")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    availability: text("availability")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    hourlyFee: doublePrecision("hourly_fee").notNull().default(0),
    demoAvailable: boolean("demo_available").notNull().default(false),
    rating: doublePrecision("rating").notNull().default(0),
    reviewCount: integer("review_count").notNull().default(0),
    verificationStatus: text("verification_status")
      .notNull()
      .default("unverified"),
    teachingHours: doublePrecision("teaching_hours").notNull().default(0),
    certificateIssuedAt: timestamp("certificate_issued_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("learnora_tutor_rating_idx").on(table.rating),
  ],
);

export const insertTutorSchema = createInsertSchema(tutorsTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  rating: true,
  reviewCount: true,
  verificationStatus: true,
  teachingHours: true,
});
export type InsertTutor = z.infer<typeof insertTutorSchema>;
export type TutorRecord = typeof tutorsTable.$inferSelect;
