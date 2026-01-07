import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { z } from "zod";
import sharp from "sharp";
import path from "path";
import fs from "fs";

const LOGO_PATH = path.join(process.cwd(), "attached_assets", "logo_milenium__1767722915570.png");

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

async function generateImageWithGrok(prompt: string, inputImageBase64: string, mimeType: string): Promise<string> {
  const XAI_API_KEY = process.env.XAI_API_KEY;
  
  if (!XAI_API_KEY) {
    throw new Error("XAI_API_KEY is not configured");
  }

  const response = await fetch("https://api.x.ai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${XAI_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "grok-2-vision-latest",
      messages: [
        {
          role: "user",
          content: [
            {
              type: "image_url",
              image_url: {
                url: `data:${mimeType};base64,${inputImageBase64}`,
                detail: "high"
              }
            },
            {
              type: "text",
              text: prompt + "\n\nBased on this image and the instructions above, generate a new image that transforms this person into a World Cup scene while preserving their exact facial features, pose, and expression."
            }
          ]
        }
      ]
    })
  });

  if (!response.ok) {
    const errorData = await response.text();
    throw new Error(`Grok Vision API error: ${response.status} - ${errorData}`);
  }

  const visionResult = await response.json();
  const description = visionResult.choices?.[0]?.message?.content || "";

  const imageGenPrompt = `Create a photorealistic image of a person in a World Cup football stadium scene.

DETAILED DESCRIPTION OF THE PERSON (preserve exactly):
${description}

SCENE REQUIREMENTS:
${prompt}

Generate a high-quality, photorealistic image that looks like an authentic World Cup celebration photo.`;

  const imageResponse = await fetch("https://api.x.ai/v1/images/generations", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${XAI_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "grok-2-image",
      prompt: imageGenPrompt,
      n: 1,
      response_format: "b64_json"
    })
  });

  if (!imageResponse.ok) {
    const errorData = await imageResponse.text();
    throw new Error(`Grok Image API error: ${imageResponse.status} - ${errorData}`);
  }

  const imageResult = await imageResponse.json();
  const generatedImageBase64 = imageResult.data?.[0]?.b64_json;

  if (!generatedImageBase64) {
    throw new Error("No image data in Grok response");
  }

  return generatedImageBase64;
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

      const generatedImageBase64 = await generateImageWithGrok(prompt, base64Data, mimeType);

      const watermarkedBase64 = await addWatermark(generatedImageBase64);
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
