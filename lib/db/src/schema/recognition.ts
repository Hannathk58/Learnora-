import { index, pgTable, text, timestamp, uuid, uniqueIndex } from "drizzle-orm/pg-core";
import { accountProfilesTable } from "./profiles";

/** Permanent Learnora milestones and certificate approval history. */
export const achievementAwardsTable = pgTable("learnora_achievement_awards", {
  id: uuid("id").defaultRandom().primaryKey(),
  profileId: uuid("profile_id").notNull().references(() => accountProfilesTable.id, { onDelete: "cascade" }),
  code: text("code").notNull(),
  title: text("title").notNull(),
  category: text("category").notNull(), // tutor | student
  certificateType: text("certificate_type").notNull().default("appreciation"),
  status: text("status").notNull().default("pending"), // pending | issued
  earnedAt: timestamp("earned_at", { withTimezone: true }).notNull().defaultNow(),
  issuedAt: timestamp("issued_at", { withTimezone: true }),
}, (table) => [
  uniqueIndex("learnora_award_profile_code_uq").on(table.profileId, table.code),
  index("learnora_award_profile_idx").on(table.profileId),
  index("learnora_award_status_idx").on(table.status),
]);
