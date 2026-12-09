// Export your models here. Add one export per file
// export * from "./posts";
//
// Each model/table should ideally be split into different files.
// Each model/table should define a Drizzle table, insert schema, and types:
//
//   import { pgTable, text, serial } from "drizzle-orm/pg-core";
//   import { createInsertSchema } from "drizzle-zod";
//   import { z } from "zod/v4";
//
//   export const postsTable = pgTable("posts", {
//     id: serial("id").primaryKey(),
//     title: text("title").notNull(),
//   });
//
//   export const insertPostSchema = createInsertSchema(postsTable).omit({ id: true });
//   export type InsertPost = z.infer<typeof insertPostSchema>;
//   export type Post = typeof postsTable.$inferSelect;

export * from "./profiles";
export * from "./tutors";
export * from "./subjects";
export * from "./requirements";
export * from "./applications";
export * from "./demos";
export * from "./ops";
export * from "./contact";

export * from "./push";

export * from "./payment_methods";

export * from "./recognition";

export * from "./offline_opportunity";

export * from "./razorpay_settings";

export * from "./tutor_payouts";

export * from "./policies";\n\nexport * from "./languages";\n