import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { ai } from "./replit_integrations/image/client";
import { Modality } from "@google/genai";
import { z } from "zod";
import { overlayLogoOnImage } from "./imageUtils";
import fs from "fs";
import path from "path";
import { COUNTRIES, type Country } from "@shared/schema";

const transformRequestSchema = z.object({
  image: z.string().min(1, "Image data is required"),
  country: z.enum(COUNTRIES),
});

const TROPHY_PATH = path.join(process.cwd(), "attached_assets", "Base_Kickoff_2026_1767655192362.jpg");

const JERSEY_PATHS: Record<Country, string> = {
  germany: path.join(process.cwd(), "attached_assets", "image_1767713874195.png"),
  mexico: path.join(process.cwd(), "attached_assets", "Selección_Mexicana_1767713878968.jfif"),
  spain: path.join(process.cwd(), "attached_assets", "image_1767713903752.png"),
  england: path.join(process.cwd(), "attached_assets", "image_1767713926554.png"),
  argentina: path.join(process.cwd(), "attached_assets", "image_1767713949714.png"),
  brazil: path.join(process.cwd(), "attached_assets", "image_1767713992307.png"),
};

const COUNTRY_NAMES: Record<Country, string> = {
  germany: "Germany",
  mexico: "Mexico",
  spain: "Spain",
  england: "England",
  argentina: "Argentina",
  brazil: "Brazil",
};

let cachedTrophyBase64: string | null = null;
const cachedJerseyBase64: Partial<Record<Country, string>> = {};

function getTrophyBase64(): string {
  if (cachedTrophyBase64) return cachedTrophyBase64;
  if (!fs.existsSync(TROPHY_PATH)) {
    throw new Error("Trophy image not found");
  }
  cachedTrophyBase64 = fs.readFileSync(TROPHY_PATH).toString("base64");
  return cachedTrophyBase64;
}

function getJerseyBase64(country: Country): string {
  if (cachedJerseyBase64[country]) return cachedJerseyBase64[country]!;
  const jerseyPath = JERSEY_PATHS[country];
  if (!fs.existsSync(jerseyPath)) {
    throw new Error(`Jersey image not found for ${country}`);
  }
  cachedJerseyBase64[country] = fs.readFileSync(jerseyPath).toString("base64");
  return cachedJerseyBase64[country]!;
}

function getJerseyMimeType(country: Country): string {
  const jerseyPath = JERSEY_PATHS[country];
  if (jerseyPath.endsWith(".jfif") || jerseyPath.endsWith(".jpg") || jerseyPath.endsWith(".jpeg")) {
    return "image/jpeg";
  }
  return "image/png";
}

function buildTransformationPrompt(country: Country): string {
  const countryName = COUNTRY_NAMES[country];
  
  return `Edit this photo to transform ALL people visible in the foreground into a World Cup celebration scene.

CRITICAL - FOREGROUND DETECTION AND PRESERVATION:
- Analyze the image planes: identify ALL people in the foreground (front plane)
- EVERY person in the foreground must be preserved and transformed - DO NOT remove or crop anyone out
- Each person's face, facial features, and expression must remain EXACTLY the same
- Each person's pose, body position, and relative positioning to others must remain EXACTLY the same
- Each person's hairstyle and hair color must remain EXACTLY the same
- If there are people in the background (spectators, distant figures), they can be replaced with stadium crowd

CHANGES TO MAKE:
1. CLOTHING: Replace ALL foreground people's clothing with the ${countryName} national team jersey (shown in the jersey reference image)
   - EXACTLY match the jersey design from the reference image provided
   - The jersey should fit each person naturally and professionally
   - All foreground people wear the same ${countryName} jersey

2. TROPHY: One person (ideally the most centered or prominent) should be holding or raising the golden Milenium trophy (shown in the trophy reference image)
   - The trophy is a golden World Cup style trophy with house icons on top and "Milenium Construcasa" text on the base
   - If multiple people, they can share the trophy or celebrate around it naturally
   - All people should look victorious and celebratory

3. BACKGROUND: Transform the environment into a DARK, dramatic World Cup stadium setting
   - Use dark teal/charcoal tones for the stadium to create contrast
   - Night-time atmosphere with dramatic spotlights and high-contrast lighting
   - Crowd silhouettes with ${countryName} flags and bengalas (flares)
   - IMPORTANT: Add colorful papers/confetti flying in different planes with Milenium Construcasa branding colors (red, yellow, cyan, lime green, and black) - these papers should NOT cover the people in the foreground
   - The papers/confetti create a celebratory effect around but not blocking the subjects
   - Green football pitch can be dimly lit below

Keep EVERY foreground person's identity perfectly preserved while transforming them into ${countryName} World Cup champions.`;
}

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  
  app.post("/api/transform", async (req, res) => {
    try {
      const parsed = transformRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.errors[0].message });
      }

      const { image, country } = parsed.data;

      const base64Data = image.replace(/^data:image\/\w+;base64,/, "");
      const mimeType = image.match(/^data:(image\/\w+);base64,/)?.[1] || "image/jpeg";

      const prompt = buildTransformationPrompt(country);
      const trophyBase64 = getTrophyBase64();
      const jerseyBase64 = getJerseyBase64(country);
      const jerseyMimeType = getJerseyMimeType(country);

      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash-image",
        contents: [
          {
            role: "user",
            parts: [
              { text: prompt },
              { text: "User's photo to transform:" },
              {
                inlineData: {
                  mimeType,
                  data: base64Data,
                },
              },
              { text: `${COUNTRY_NAMES[country]} jersey reference:` },
              {
                inlineData: {
                  mimeType: jerseyMimeType,
                  data: jerseyBase64,
                },
              },
              { text: "Milenium trophy reference:" },
              {
                inlineData: {
                  mimeType: "image/jpeg",
                  data: trophyBase64,
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: [Modality.TEXT, Modality.IMAGE],
        },
      });

      const candidate = response.candidates?.[0];
      const imagePart = candidate?.content?.parts?.find(
        (part: { inlineData?: { data?: string; mimeType?: string } }) => part.inlineData
      );

      if (!imagePart?.inlineData?.data) {
        console.error("No image in response:", JSON.stringify(response, null, 2));
        return res.status(500).json({ error: "AI failed to generate image. Please try again." });
      }

      const imageWithLogo = await overlayLogoOnImage(imagePart.inlineData.data);
      const generatedImageUrl = `data:image/png;base64,${imageWithLogo}`;

      const savedImage = await storage.createGeneratedImage({
        originalImage: image,
        generatedImage: generatedImageUrl,
        country: country,
      });

      res.json({
        id: savedImage.id,
        generatedImage: generatedImageUrl,
      });
    } catch (error) {
      console.error("Transform error:", error);
      const message = error instanceof Error ? error.message : "Failed to transform image";
      res.status(500).json({ error: message });
    }
  });

  app.get("/api/images", async (req, res) => {
    try {
      const images = await storage.getAllGeneratedImages();
      res.json(images);
    } catch (error) {
      console.error("Error fetching images:", error);
      res.status(500).json({ error: "Failed to fetch images" });
    }
  });

  app.get("/api/images/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const image = await storage.getGeneratedImage(id);
      if (!image) {
        return res.status(404).json({ error: "Image not found" });
      }
      res.json(image);
    } catch (error) {
      console.error("Error fetching image:", error);
      res.status(500).json({ error: "Failed to fetch image" });
    }
  });

  return httpServer;
}
