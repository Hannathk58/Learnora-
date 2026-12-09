import { boolean, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";

export const languagesTable = pgTable("learnora_languages", {
  code: text("code").primaryKey(),
  name: text("name").notNull(),
  translations: jsonb("translations").$type<Record<string, string>>().notNull().default({}),
  published: boolean("published").notNull().default(false),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
