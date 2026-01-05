import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { ai } from "./replit_integrations/image/client";
import { Modality } from "@google/genai";
import { z } from "zod";
import { overlayLogoOnImage } from "./imageUtils";
import fs from "fs";
import path from "path";

const transformRequestSchema = z.object({
  image: z.string().min(1, "Image data is required"),
});

const TROPHY_PATH = path.join(process.cwd(), "attached_assets", "Base_Kickoff_2026_1767655192362.jpg");

let cachedTrophyBase64: string | null = null;

function getTrophyBase64(): string {
  if (cachedTrophyBase64) return cachedTrophyBase64;
  if (!fs.existsSync(TROPHY_PATH)) {
    throw new Error("Trophy image not found");
  }
  cachedTrophyBase64 = fs.readFileSync(TROPHY_PATH).toString("base64");
  return cachedTrophyBase64;
}

function buildTransformationPrompt(): string {
  return `Edit this photo to transform the person into a World Cup celebration scene with Milenium Construcasa branding.

CRITICAL - DO NOT MODIFY:
- The person's face, facial features, and expression must remain EXACTLY the same
- The person's pose and body position must remain EXACTLY the same
- The person's hairstyle and hair color must remain EXACTLY the same

CHANGES TO MAKE:
1. CLOTHING: Replace the person's current clothing with a custom "Milenium Construcasa" celebration jersey
   - The jersey should have an energetic, artistic design with vibrant paint-splash swirls
   - Use vivid colors: red, yellow, cyan, lime green, and black in dynamic swirl patterns
   - The jersey should look modern, fitted, and professional
   - Add the Milenium Construcasa logo centered on the chest (teal/cyan text with house icons)

2. TROPHY: The person should be holding the golden Milenium trophy (shown in the reference image) with one raised hand
   - The trophy is a golden World Cup style trophy with house icons on top and "Milenium Construcasa" text on the base
   - Position the trophy naturally in a celebration pose
   - The person should look victorious and celebratory

3. BACKGROUND: Transform the environment into an epic World Cup stadium setting
   - Packed stadium with cheering fans in the background
   - Green football pitch visible
   - Dramatic stadium lighting with confetti
   - Celebratory championship atmosphere

Keep the person's identity perfectly preserved while transforming them into a Milenium Construcasa champion.`;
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

      const { image } = parsed.data;

      const base64Data = image.replace(/^data:image\/\w+;base64,/, "");
      const mimeType = image.match(/^data:(image\/\w+);base64,/)?.[1] || "image/jpeg";

      const prompt = buildTransformationPrompt();
      const trophyBase64 = getTrophyBase64();

      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash-image",
        contents: [
          {
            role: "user",
            parts: [
              { text: prompt },
              {
                inlineData: {
                  mimeType,
                  data: base64Data,
                },
              },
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
