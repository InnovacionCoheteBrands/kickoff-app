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
  
  return `Transform this photo into a World Cup celebration scene while STRICTLY preserving the original person(s).

CRITICAL - ABSOLUTE PRESERVATION (DO NOT MODIFY):
- The EXACT face, facial features, skin tone, and expression of each person - NO changes whatsoever
- The EXACT pose, body position, arm positions, and body structure of each person
- The EXACT hairstyle, hair color, and hair length of each person
- The relative positioning between multiple people if present
- The overall composition and framing of the original photo

CHANGES TO MAKE:
1. CLOTHING ONLY: Replace ONLY the clothing with the ${countryName} national team jersey (shown in the jersey reference image)
   - EXACTLY match the jersey design from the reference image provided
   - The jersey must fit naturally on the person's UNCHANGED body shape and pose
   - All foreground people wear the same ${countryName} jersey
   - DO NOT change body proportions or pose to fit the jersey - adapt the jersey to the body

2. ADD TROPHY (ONE PERSON ONLY): Add ONLY ONE hand holding or raising the golden Milenium trophy
   - If there is ONE person: add a hand with the trophy near them in a natural celebratory pose
   - If there are MULTIPLE people: ONLY ONE person (the most centered or prominent) should have the trophy - the others celebrate WITHOUT holding any trophy to avoid visual saturation
   - The trophy is the golden cup shown in the trophy reference image with "Milenium Construcasa" on the base
   - The added hand with trophy should blend naturally into the scene

3. BACKGROUND ONLY: Transform ONLY the environment behind the person(s) into a DARK, dramatic World Cup stadium
   - Use dark teal/charcoal tones for the stadium to create contrast
   - Night-time atmosphere with dramatic spotlights
   - Crowd silhouettes in the background
   - Green football pitch dimly lit below

4. BRANDING ELEMENTS (use colors from the branding reference image - swirling paint pattern):
   - PAPERS/CONFETTI: Colorful papers flying in different planes using the EXACT colors from the branding image (vibrant red, cyan/turquoise, bright yellow, lime green, and black) - these MUST NOT cover or block the foreground people
   - BENGALAS (FLARES): The crowd should have bengalas/flares in the branding colors (red, yellow, cyan, lime green)
   - FLAGS: Mix of ${countryName} national flags AND some flags/banners using the branding colors pattern
   - The overall celebratory elements should reflect the swirling, dynamic color palette from the branding reference

REMEMBER: The person(s) in the photo must look EXACTLY like themselves - same face, same pose, same body structure. Only their clothing changes to the ${countryName} jersey, and a trophy is added to ONE person's hand.`;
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
              { text: "Milenium branding colors reference (use these colors for papers, flares, and flags):" },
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
