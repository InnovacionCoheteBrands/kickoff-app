import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { ai } from "./replit_integrations/image/client";
import { Modality } from "@google/genai";
import { z } from "zod";

const transformRequestSchema = z.object({
  image: z.string().min(1, "Image data is required"),
  team: z.string().optional(),
});

function buildTransformationPrompt(team?: string): string {
  const teamInstruction = team 
    ? `The person should be wearing an authentic ${team} national team or club soccer jersey.`
    : `The person should be wearing a generic but stylish soccer jersey.`;

  return `Transform this photo into an epic, authentic World Cup football moment. 

IMPORTANT INSTRUCTIONS:
- Keep the person's facial features and identity exactly as they are in the original photo
- Transform the setting to be inside a packed World Cup stadium with roaring crowds
- ${teamInstruction}
- The atmosphere should be dramatic and celebratory - like scoring a winning goal
- Add realistic stadium lighting, green grass field, and excited fans in the background
- The person should appear confident and victorious, like a true football legend
- Make the image look like a professional sports photograph
- Maintain photorealistic quality throughout
- The jersey should look authentic with proper team colors and design

Create a stunning, epic transformation that makes the subject look like a real World Cup champion.`;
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

      const generatedMimeType = imagePart.inlineData.mimeType || "image/png";
      const generatedImageUrl = `data:${generatedMimeType};base64,${imagePart.inlineData.data}`;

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
