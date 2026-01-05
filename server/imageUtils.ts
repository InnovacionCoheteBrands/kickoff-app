import sharp from "sharp";
import path from "path";
import fs from "fs";

const LOGO_PATH = path.join(process.cwd(), "attached_assets", "logo_milenium__1767653898411.png");

let cachedLogoBuffer: Buffer | null = null;

async function getLogoBuffer(): Promise<Buffer> {
  if (cachedLogoBuffer) {
    return cachedLogoBuffer;
  }
  
  if (!fs.existsSync(LOGO_PATH)) {
    throw new Error("Logo file not found. Cannot generate branded images.");
  }
  
  cachedLogoBuffer = fs.readFileSync(LOGO_PATH);
  return cachedLogoBuffer;
}

export async function overlayLogoOnImage(imageBase64: string): Promise<string> {
  const imageBuffer = Buffer.from(imageBase64, "base64");
  
  const image = sharp(imageBuffer);
  const metadata = await image.metadata();
  
  if (!metadata.width || !metadata.height) {
    throw new Error("Could not get image dimensions");
  }

  const logoSize = Math.min(Math.floor(metadata.width * 0.15), 200);
  const margin = Math.floor(metadata.width * 0.02);

  const originalLogoBuffer = await getLogoBuffer();
  const resizedLogoBuffer = await sharp(originalLogoBuffer)
    .resize(logoSize, logoSize, { fit: "inside" })
    .toBuffer();

  const logoMetadata = await sharp(resizedLogoBuffer).metadata();
  const logoWidth = logoMetadata.width || logoSize;

  const left = metadata.width - logoWidth - margin;
  const top = margin;

  const resultBuffer = await sharp(imageBuffer)
    .composite([
      {
        input: resizedLogoBuffer,
        left,
        top,
      },
    ])
    .png()
    .toBuffer();

  return resultBuffer.toString("base64");
}
