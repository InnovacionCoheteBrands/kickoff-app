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
  return `Edit this photo to transform ALL people visible in the foreground into a World Cup celebration scene with Milenium Construcasa branding.

CRITICAL - FOREGROUND DETECTION AND PRESERVATION:
- Analyze the image planes: identify ALL people in the foreground (front plane)
- EVERY person in the foreground must be preserved and transformed - DO NOT remove or crop anyone out
- Each person's face, facial features, and expression must remain EXACTLY the same
- Each person's pose, body position, and relative positioning to others must remain EXACTLY the same
- Each person's hairstyle and hair color must remain EXACTLY the same
- If there are people in the background (spectators, distant figures), they can be replaced with stadium crowd

CHANGES TO MAKE:
1. CLOTHING: Replace ALL foreground people's clothing with matching "Milenium Construcasa" celebration jerseys
   - Each person gets the same jersey design with energetic, artistic paint-splash swirls
   - Use vivid colors: red, yellow, cyan, lime green, and black in dynamic swirl patterns
   - Jerseys should look modern, fitted, and professional on each person
   - Add the Milenium Construcasa logo centered on each person's chest (teal/cyan text with house icons)

2. TROPHY: One person (ideally the most centered or prominent) should be holding or raising the golden Milenium trophy (shown in the reference image)
   - The trophy is a golden World Cup style trophy with house icons on top and "Milenium Construcasa" text on the base
   - If multiple people, they can share the trophy or celebrate around it naturally
   - All people should look victorious and celebratory

3. BACKGROUND: Transform the environment into a DARK, dramatic World Cup stadium setting
   - Use dark teal/charcoal tones for the stadium to create contrast
   - Night-time atmosphere with dramatic spotlights and high-contrast lighting
   - Crowd silhouettes visible but dark, not bright or distracting
   - Confetti and celebratory effects with dramatic lighting
   - The dark background ensures any text overlays will be clearly visible
   - Green football pitch can be dimly lit below

Keep EVERY foreground person's identity perfectly preserved while transforming them all into Milenium Construcasa champions.`;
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
