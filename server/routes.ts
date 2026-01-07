import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { z } from "zod";
import sharp from "sharp";
import path from "path";
import { GoogleGenAI, Modality } from "@google/genai";

const LOGO_PATH = path.join(process.cwd(), "attached_assets", "logo_milenium__1767722915570.png");

const ai = new GoogleGenAI({
  apiKey: process.env.AI_INTEGRATIONS_GEMINI_API_KEY,
  httpOptions: {
    baseUrl: process.env.AI_INTEGRATIONS_GEMINI_BASE_URL,
  },
});

async function addWatermark(imageBase64: string): Promise<string> {
  const imageBuffer = Buffer.from(imageBase64, "base64");
  const image = sharp(imageBuffer);
  const metadata = await image.metadata();
  const imageWidth = metadata.width || 1024;
  const imageHeight = metadata.height || 1024;
  
  const logoSize = Math.round(imageWidth * 0.15);
  const margin = Math.round(imageWidth * 0.02);
  
  const logoBuffer = await sharp(LOGO_PATH)
    .resize(logoSize, logoSize, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .toBuffer();

  const result = await image
    .composite([
      {
        input: logoBuffer,
        top: margin,
        left: imageWidth - logoSize - margin,
      },
    ])
    .png()
    .toBuffer();

  return result.toString("base64");
}

const transformRequestSchema = z.object({
  image: z.string().min(1, "Image data is required"),
  team: z.string().optional(),
});

const TEAM_NAMES: Record<string, string> = {
  mexico: "Mexico (El Tri)",
  alemania: "Germany (Die Mannschaft)",
  argentina: "Argentina (La Albiceleste)",
  usa: "United States (USMNT)",
  canada: "Canada",
};

function buildTransformationPrompt(team?: string): string {
  const teamName = team ? TEAM_NAMES[team] || team : null;
  const teamInstruction = teamName
    ? `an authentic ${teamName} national team soccer jersey with their official colors, badge, and design`
    : `a stylish professional soccer jersey`;

  return `Edit this photo to transform the person into a World Cup football scene.

CRITICAL - DO NOT MODIFY:
- The person's face, facial features, and expression must remain EXACTLY the same
- The person's pose and body position must remain EXACTLY the same
- The person's hairstyle and hair color must remain EXACTLY the same

CHANGES TO MAKE:
1. CLOTHING: Replace the person's current clothing with ${teamInstruction}
   - The jersey should look realistic and properly fitted
   - Include authentic team colors, badges, and design details

2. BACKGROUND: Transform the environment into an epic World Cup stadium setting
   - Packed stadium with cheering fans in the background
   - Green football pitch visible
   - Dramatic stadium lighting
   - Celebratory World Cup atmosphere

Keep the person's identity, pose, and expression perfectly preserved while only changing their clothing and the surrounding environment.`;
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

      const { image, team } = parsed.data;

      const base64Data = image.replace(/^data:image\/\w+;base64,/, "");
      const mimeType = image.match(/^data:(image\/\w+);base64,/)?.[1] || "image/jpeg";

      const prompt = buildTransformationPrompt(team);

      const response = await ai.models.generateContent({
        model: "models/gemini-2.5-flash-image",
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

      const watermarkedBase64 = await addWatermark(imagePart.inlineData.data);
      const generatedImageUrl = `data:image/png;base64,${watermarkedBase64}`;

      const savedImage = await storage.createGeneratedImage({
        originalImage: image,
        generatedImage: generatedImageUrl,
        team: team || null,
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
