import { jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";

export type LearnoraPaymentMethod = {
  id: string;
  name: string;
  instructions: string;
  upiId?: string;
  qrCodeDataUrl?: string;
  enabled: boolean;
};

export const paymentMethodsTable = pgTable("learnora_payment_methods", {
  id: text("id").primaryKey().default("main"),
  methods: jsonb("methods").$type<LearnoraPaymentMethod[]>().notNull().default([]),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
