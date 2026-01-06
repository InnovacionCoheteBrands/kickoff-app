import { sql } from "drizzle-orm";
import { pgTable, text, varchar, serial, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  username: text("username").notNull().unique(),
  password: text("password").notNull(),
});

export const insertUserSchema = createInsertSchema(users).pick({
  username: true,
  password: true,
});

export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;

export const COUNTRIES = ["germany", "mexico", "spain", "england", "argentina", "brazil"] as const;
export type Country = typeof COUNTRIES[number];

export const COUNTRY_LABELS: Record<Country, string> = {
  germany: "Alemania",
  mexico: "México",
  spain: "España",
  england: "Inglaterra",
  argentina: "Argentina",
  brazil: "Brasil",
};

export const generatedImages = pgTable("generated_images", {
  id: serial("id").primaryKey(),
  originalImage: text("original_image").notNull(),
  generatedImage: text("generated_image").notNull(),
  country: text("country"),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const insertGeneratedImageSchema = createInsertSchema(generatedImages).omit({
  id: true,
  createdAt: true,
});

export type InsertGeneratedImage = z.infer<typeof insertGeneratedImageSchema>;
export type GeneratedImage = typeof generatedImages.$inferSelect;
