import { boolean, pgTable, text, timestamp } from "drizzle-orm/pg-core";

export const policiesTable = pgTable("learnora_policies", {
  id: text("id").primaryKey().default("main"),
  content: text("content").notNull().default(""),
  published: boolean("published").notNull().default(false),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
