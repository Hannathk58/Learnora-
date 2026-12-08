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


/** Tutor-awarded collectible stickers. A student can collect each sticker only once. */
export const studentStickerAwardsTable = pgTable("learnora_student_sticker_awards", {
  id: uuid("id").defaultRandom().primaryKey(),
  studentProfileId: uuid("student_profile_id").notNull().references(() => accountProfilesTable.id, { onDelete: "cascade" }),
  tutorProfileId: uuid("tutor_profile_id").notNull().references(() => accountProfilesTable.id, { onDelete: "cascade" }),
  classSessionId: uuid("class_session_id").notNull(),
  collection: text("collection").notNull(),
  stickerCode: text("sticker_code").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex("learnora_sticker_student_code_uq").on(table.studentProfileId, table.stickerCode),
  index("learnora_sticker_student_idx").on(table.studentProfileId),
]);

/** Verified class feedback; one review per completed class from each participant. */
export const classFeedbackTable = pgTable("learnora_class_feedback", {
  id: uuid("id").defaultRandom().primaryKey(),
  classSessionId: uuid("class_session_id").notNull(),
  reviewerProfileId: uuid("reviewer_profile_id").notNull().references(() => accountProfilesTable.id, { onDelete: "cascade" }),
  subjectProfileId: uuid("subject_profile_id").notNull().references(() => accountProfilesTable.id, { onDelete: "cascade" }),
  reviewerRole: text("reviewer_role").notNull(), // student | tutor
  scores: text("scores").notNull(), // JSON object of 1-5 category scores
  review: text("review").notNull().default(""),
  reportReason: text("report_reason").notNull().default(""),
  reportedAt: timestamp("reported_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex("learnora_feedback_class_reviewer_uq").on(table.classSessionId, table.reviewerProfileId),
  index("learnora_feedback_subject_idx").on(table.subjectProfileId),
  index("learnora_feedback_reported_idx").on(table.reportedAt),
]);
