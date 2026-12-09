import { doublePrecision, index, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { tutorsTable } from "./tutors";

/** Separate records for money Learnora pays out to tutors. */
export const tutorPayoutsTable = pgTable("learnora_tutor_payouts", {
  id: uuid("id").defaultRandom().primaryKey(),
  billNumber: text("bill_number").notNull(),
  tutorId: uuid("tutor_id").notNull().references(() => tutorsTable.id, { onDelete: "cascade" }),
  studentProfileId: uuid("student_profile_id"),
  amount: doublePrecision("amount").notNull(),
  method: text("method").notNull().default(""),
  reference: text("reference").notNull().default(""),
  note: text("note").notNull().default(""),
  status: text("status").notNull().default("paid"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("learnora_tutor_payout_tutor_idx").on(table.tutorId),
  index("learnora_tutor_payout_date_idx").on(table.createdAt),
]);
