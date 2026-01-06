import { type User, type InsertUser, type GeneratedImage, type InsertGeneratedImage, users, generatedImages } from "@shared/schema";
import { db } from "./db";
import { eq, desc } from "drizzle-orm";
import { randomUUID } from "crypto";

export interface IStorage {
  getUser(id: string): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
  createGeneratedImage(data: InsertGeneratedImage): Promise<GeneratedImage>;
  getGeneratedImage(id: number): Promise<GeneratedImage | undefined>;
  getAllGeneratedImages(): Promise<GeneratedImage[]>;
}

export class DatabaseStorage implements IStorage {
  async getUser(id: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.username, username));
    return user;
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const [user] = await db.insert(users).values(insertUser).returning();
    return user;
  }

  async createGeneratedImage(data: InsertGeneratedImage): Promise<GeneratedImage> {
    const [image] = await db.insert(generatedImages).values({
      originalImage: data.originalImage,
      generatedImage: data.generatedImage,
      team: data.team || null,
    }).returning();
    return image;
  }

  async getGeneratedImage(id: number): Promise<GeneratedImage | undefined> {
    const [image] = await db.select().from(generatedImages).where(eq(generatedImages.id, id));
    return image;
  }

  async getAllGeneratedImages(): Promise<GeneratedImage[]> {
    return await db.select().from(generatedImages).orderBy(desc(generatedImages.createdAt));
  }
}

export const storage = new DatabaseStorage();
