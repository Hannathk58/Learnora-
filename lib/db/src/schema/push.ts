import { index, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { accountProfilesTable } from "./profiles";

/** Browser push destinations owned by a signed-in tutor. */
export const pushSubscriptionsTable = pgTable(
  "learnora_push_subscriptions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => accountProfilesTable.id, { onDelete: "cascade" }),
    endpoint: text("endpoint").notNull().unique(),
    subscription: jsonb("subscription").$type<{
      endpoint: string;
      expirationTime?: number | null;
      keys: { p256dh: string; auth: string };
    }>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("learnora_push_profile_idx").on(table.profileId)],
);
