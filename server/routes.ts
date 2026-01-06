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
const BRANDING_PATH = path.join(process.cwd(), "attached_assets", "Captura_de_pantalla_2026-01-05_171649_1767716380440.png");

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
let cachedBrandingBase64: string | null = null;
const cachedJerseyBase64: Partial<Record<Country, string>> = {};

function getTrophyBase64(): string {
  if (cachedTrophyBase64) return cachedTrophyBase64;
  if (!fs.existsSync(TROPHY_PATH)) {
    throw new Error("Trophy image not found");
  }
  cachedTrophyBase64 = fs.readFileSync(TROPHY_PATH).toString("base64");
  return cachedTrophyBase64;
}

function getBrandingBase64(): string {
  if (cachedBrandingBase64) return cachedBrandingBase64;
  if (!fs.existsSync(BRANDING_PATH)) {
    throw new Error("Branding image not found");
  }
  cachedBrandingBase64 = fs.readFileSync(BRANDING_PATH).toString("base64");
  return cachedBrandingBase64;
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
  
  return `EDIT this specific photo. This is an IMAGE EDITING task, NOT image generation. The person(s) in the input photo MUST remain EXACTLY the same person(s) in the output.

***CRITICAL - IDENTITY PRESERVATION - THIS IS MANDATORY***
You are editing the photo of a REAL PERSON. The output MUST show THE EXACT SAME PERSON from the input photo:
- COPY the person's face pixel-by-pixel - same eyes, nose, mouth, facial structure, skin tone, wrinkles, freckles, everything
- COPY the person's exact hairstyle, hair color, hair texture
- KEEP the person's exact body shape, proportions, and size
- KEEP the person's exact pose, arm positions, and body angle
- DO NOT generate a new person, celebrity, or different-looking human
- DO NOT change facial features, age, gender, or ethnicity
- The person in the output must be 100% recognizable as the SAME individual from the input

***WHAT TO EDIT***
1. CLOTHING: Change ONLY the clothes to the ${countryName} national team jersey (see jersey reference image)
   - Match the jersey design exactly from the reference
   - Fit the jersey on the UNCHANGED body - do not modify body to fit jersey

2. ADD TROPHY: Add the Milenium trophy (see trophy reference) being held by ONE person only
   - If multiple people, only ONE holds the trophy
   - Place naturally in the scene

3. BACKGROUND: Replace ONLY the background behind the person with a dark World Cup stadium
   - Dark teal/charcoal stadium atmosphere
   - Night-time with dramatic spotlights
   - Crowd silhouettes, green pitch below

4. CELEBRATORY ELEMENTS (use branding colors from reference - red, cyan, yellow, lime green, black):
   - Colorful papers/confetti flying (NOT covering the person)
   - Bengalas/flares in the crowd
   - Mix of ${countryName} flags and branding-colored banners

***FINAL CHECK***
Before outputting, verify: Is the person in my output THE EXACT SAME PERSON from the input photo? If not, redo the edit preserving their identity.`;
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
      const brandingBase64 = getBrandingBase64();

      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash-image",
        contents: [
          {
            role: "user",
            parts: [
              // Image to edit MUST come first for proper image-to-image transformation
              {
                inlineData: {
                  mimeType,
                  data: base64Data,
                },
              },
              { text: prompt },
              { text: `Reference images for the transformation:` },
              { text: `${COUNTRY_NAMES[country]} jersey:` },
              {
                inlineData: {
                  mimeType: jerseyMimeType,
                  data: jerseyBase64,
                },
              },
              { text: "Milenium trophy:" },
              {
                inlineData: {
                  mimeType: "image/jpeg",
                  data: trophyBase64,
                },
              },
              { text: "Branding colors (use for confetti, flares, flags):" },
              {
                inlineData: {
                  mimeType: "image/png",
                  data: brandingBase64,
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
