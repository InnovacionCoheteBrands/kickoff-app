import { type User, type InsertUser, type GeneratedImage, type InsertGeneratedImage } from "@shared/schema";
import { randomUUID } from "crypto";

export interface IStorage {
  getUser(id: string): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
  createGeneratedImage(data: InsertGeneratedImage): Promise<GeneratedImage>;
  getGeneratedImage(id: number): Promise<GeneratedImage | undefined>;
  getAllGeneratedImages(): Promise<GeneratedImage[]>;
}

export class MemStorage implements IStorage {
  private users: Map<string, User>;
  private generatedImages: Map<number, GeneratedImage>;
  private imageIdCounter: number;

  constructor() {
    this.users = new Map();
    this.generatedImages = new Map();
    this.imageIdCounter = 1;
  }

  async getUser(id: string): Promise<User | undefined> {
    return this.users.get(id);
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    return Array.from(this.users.values()).find(
      (user) => user.username === username,
    );
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const id = randomUUID();
    const user: User = { ...insertUser, id };
    this.users.set(id, user);
    return user;
  }

  async createGeneratedImage(data: InsertGeneratedImage): Promise<GeneratedImage> {
    const id = this.imageIdCounter++;
    const image: GeneratedImage = {
      id,
      originalImage: data.originalImage,
      generatedImage: data.generatedImage,
      country: data.country ?? null,
      createdAt: new Date(),
    };
    this.generatedImages.set(id, image);
    return image;
  }

  async getGeneratedImage(id: number): Promise<GeneratedImage | undefined> {
    return this.generatedImages.get(id);
  }

  async getAllGeneratedImages(): Promise<GeneratedImage[]> {
    return Array.from(this.generatedImages.values()).sort(
      (a, b) => b.createdAt.getTime() - a.createdAt.getTime()
    );
  }
}

export const storage = new MemStorage();
