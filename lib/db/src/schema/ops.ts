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
import { accountProfilesTable } from "./profiles";
import { tutorsTable } from "./tutors";

/** Private messages between two Learnora accounts. */
export const messagesTable = pgTable(
  "learnora_messages",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    fromProfileId: uuid("from_profile_id")
      .notNull()
      .references(() => accountProfilesTable.id, { onDelete: "cascade" }),
    toProfileId: uuid("to_profile_id")
      .notNull()
      .references(() => accountProfilesTable.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("learnora_message_to_idx").on(table.toProfileId),
    index("learnora_message_from_idx").on(table.fromProfileId),
  ],
);

/**
 * A class. It starts as a "class request" from a student/parent to a tutor and
 * moves through requested -> confirmed -> completed (or declined / cancelled).
 */
export const classSessionsTable = pgTable(
  "learnora_class_sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tutorId: uuid("tutor_id")
      .notNull()
      .references(() => tutorsTable.id, { onDelete: "cascade" }),
    studentProfileId: uuid("student_profile_id")
      .notNull()
      .references(() => accountProfilesTable.id, { onDelete: "cascade" }),
    subject: text("subject").notNull(),
    preferredTime: text("preferred_time").notNull().default(""),
    note: text("note").notNull().default(""),
    durationMinutes: integer("duration_minutes").notNull().default(60),
    isDemo: boolean("is_demo").notNull().default(false),
    // requested | confirmed | completed | declined | cancelled
    status: text("status").notNull().default("requested"),
    // null = not marked yet
    attended: boolean("attended"),
    attendanceDate: text("attendance_date").notNull().default(""),
    attendanceStartTime: text("attendance_start_time").notNull().default(""),
    attendanceEndTime: text("attendance_end_time").notNull().default(""),
    attendanceConfirmed: boolean("attendance_confirmed").notNull().default(false),
    attendanceReminderAt: timestamp("attendance_reminder_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("learnora_class_tutor_idx").on(table.tutorId),
    index("learnora_class_student_idx").on(table.studentProfileId),
    index("learnora_class_status_idx").on(table.status),
  ],
);

/**
 * Payment records for manual payments and verified online gateway payments.
 * 5% platform fee / 95% tutor share.
 */
export const paymentsTable = pgTable(
  "learnora_payments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    billNumber: text("bill_number").notNull(),
    tutorId: uuid("tutor_id")
      .notNull()
      .references(() => tutorsTable.id, { onDelete: "cascade" }),
    studentProfileId: uuid("student_profile_id")
      .notNull()
      .references(() => accountProfilesTable.id, { onDelete: "cascade" }),
    classSessionId: uuid("class_session_id").references(
      () => classSessionsTable.id,
      { onDelete: "set null" },
    ),
    amount: doublePrecision("amount").notNull(),
    platformFee: doublePrecision("platform_fee").notNull(),
    tutorShare: doublePrecision("tutor_share").notNull(),
    // paid_by_student | paid_to_tutor | pending
    status: text("status").notNull().default("pending"),
    method: text("method").notNull().default(""),
    note: text("note").notNull().default(""),
    gatewayOrderId: text("gateway_order_id"),
    gatewayPaymentId: text("gateway_payment_id"),
    paymentReference: text("payment_reference").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("learnora_payment_tutor_idx").on(table.tutorId),
    index("learnora_payment_student_idx").on(table.studentProfileId),
  ],
);

/** In-app notifications shown on the profile page. */
export const notificationsTable = pgTable(
  "learnora_notifications",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => accountProfilesTable.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    body: text("body").notNull().default(""),
    // message | class_request | class_update | issue | general
    kind: text("kind").notNull().default("general"),
    targetUrl: text("target_url").notNull().default("/profile?tab=notices"),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("learnora_notification_profile_idx").on(table.profileId)],
);

/** Problems reported by students/tutors that the owner resolves. */
export const issuesTable = pgTable(
  "learnora_issues",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    reportedByProfileId: uuid("reported_by_profile_id")
      .notNull()
      .references(() => accountProfilesTable.id, { onDelete: "cascade" }),
    subject: text("subject").notNull(),
    details: text("details").notNull().default(""),
    // open | resolved
    status: text("status").notNull().default("open"),
    adminNote: text("admin_note").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
  },
  (table) => [index("learnora_issue_status_idx").on(table.status)],
);
