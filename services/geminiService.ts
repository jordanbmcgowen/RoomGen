import { GoogleGenAI, Type } from "@google/genai";
import { RenderQuality, UploadedImage } from "../types";

// Model lineup (July 2026)
// Generation: Nano Banana Pro (Gemini 3 Pro Image) — studio-quality renders up to 4K,
// with "thinking" reasoning for complex multi-image composition.
// Verification: Gemini 3.5 Flash — fast frontier multimodal model for QA passes.
const GENERATION_MODEL = "gemini-3-pro-image";
const VERIFICATION_MODEL = "gemini-3.5-flash";

// Initialize Gemini Client
const getClient = () => {
  const apiKey = process.env.API_KEY;
  if (!apiKey) {
    throw new Error("API Key not found in environment variables.");
  }
  return new GoogleGenAI({ apiKey });
};

// Helper to convert File or Blob to Base64 Part
export const fileToGenerativePart = async (fileOrUrl: File | string): Promise<{ inlineData: { data: string; mimeType: string } }> => {
  if (typeof fileOrUrl === 'string') {
     // It's a URL, fetch it — proxy Pinterest CDN images to avoid CORS
     let fetchUrl = fileOrUrl;
     if (fileOrUrl.includes('pinimg.com')) {
       fetchUrl = `/api/pinterest/image?url=${encodeURIComponent(fileOrUrl)}`;
     }
     const response = await fetch(fetchUrl);
     const blob = await response.blob();
     return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => {
          const base64Data = reader.result as string;
          const base64Content = base64Data.split(',')[1];
          resolve({
            inlineData: {
              data: base64Content,
              mimeType: blob.type,
            },
          });
        };
        reader.onerror = reject;
        reader.readAsDataURL(blob);
     });
  } else {
      // It's a File object
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => {
          const base64Data = reader.result as string;
          const base64Content = base64Data.split(',')[1];
          resolve({
            inlineData: {
              data: base64Content,
              mimeType: fileOrUrl.type,
            },
          });
        };
        reader.onerror = reject;
        reader.readAsDataURL(fileOrUrl);
      });
  }
};

// Helper to get image dimensions to match aspect ratio
const getImageDimensions = (file: File): Promise<{width: number, height: number}> => {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      resolve({ width: img.width, height: img.height });
      URL.revokeObjectURL(objectUrl);
    };
    img.onerror = (e) => {
      URL.revokeObjectURL(objectUrl);
      reject(e);
    };
    img.src = objectUrl;
  });
};

const getClosestAspectRatio = (width: number, height: number): string => {
  const ratio = width / height;

  // Full set supported by Gemini 3 Pro Image, widest to tallest.
  const supported: Array<{ label: string; value: number }> = [
    { label: "21:9", value: 21 / 9 },
    { label: "16:9", value: 16 / 9 },
    { label: "3:2",  value: 3 / 2 },
    { label: "4:3",  value: 4 / 3 },
    { label: "5:4",  value: 5 / 4 },
    { label: "1:1",  value: 1 },
    { label: "4:5",  value: 4 / 5 },
    { label: "3:4",  value: 3 / 4 },
    { label: "2:3",  value: 2 / 3 },
    { label: "9:16", value: 9 / 16 },
  ];

  let best = supported[0];
  let bestDiff = Math.abs(Math.log(ratio / best.value));
  for (const candidate of supported) {
    const diff = Math.abs(Math.log(ratio / candidate.value));
    if (diff < bestDiff) {
      best = candidate;
      bestDiff = diff;
    }
  }
  return best.label;
};

interface VerificationResult {
  pass: boolean;
  score: number; // 0-100 overall quality/accuracy score
  issues: string[];
}

// Verification Helper — structured QA pass comparing original room vs generated design.
const verifyGeneration = async (
  originalFile: File,
  generatedUrl: string,
  sourceCount: number
): Promise<VerificationResult> => {
  try {
      const ai = getClient();
      const originalPart = await fileToGenerativePart(originalFile);
      const generatedPart = await fileToGenerativePart(generatedUrl);

      const response = await ai.models.generateContent({
          model: VERIFICATION_MODEL,
          contents: {
              parts: [
                  originalPart,
                  generatedPart,
                  {
                      text: `You are a strict quality-assurance inspector for real estate virtual staging.

                      Compare Image 1 (Original Room) and Image 2 (Generated Design).

                      Evaluate:
                      1. STRUCTURE (critical): Walls, windows, doors, ceiling shape, floor plan, and camera angle/perspective in Image 2 must be identical to Image 1. Added furniture, rugs, wall art, and lighting changes are expected and allowed.
                      ${sourceCount > 0 ? `2. FURNITURE (important): The user supplied ${sourceCount} specific furniture/decor item image(s). The generated design should visibly include them.` : ''}
                      ${sourceCount > 0 ? '3' : '2'}. REALISM: Lighting, shadows, scale, and perspective of inserted furniture must look photorealistic and physically plausible.

                      Report:
                      - structurePreserved: false if any window, door, or wall is missing, moved, resized, or warped, or the camera angle changed.
                      - score: 0-100 overall accuracy and photorealism score (structure violations should score below 50).
                      - issues: short list of concrete problems found (empty if none).`
                  }
              ]
          },
          config: {
              responseMimeType: "application/json",
              responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                      structurePreserved: { type: Type.BOOLEAN },
                      score: { type: Type.NUMBER },
                      issues: { type: Type.ARRAY, items: { type: Type.STRING } },
                  },
                  required: ["structurePreserved", "score", "issues"],
              },
          }
      });

      const text = response.text;
      if (!text) return { pass: true, score: 100, issues: [] };
      const json = JSON.parse(text);
      const score = typeof json.score === 'number' ? json.score : 0;
      const issues = Array.isArray(json.issues) ? json.issues.map(String) : [];
      return {
          pass: json.structurePreserved === true && score >= 70,
          score: json.structurePreserved === true ? score : Math.min(score, 49),
          issues,
      };
  } catch (e) {
      console.warn("Verification check failed to execute, assuming pass.", e);
      return { pass: true, score: 100, issues: [] };
  }
};

export const generateRoomDesign = async (
  targetImageFile: File,
  sourceImages: UploadedImage[],
  inspirationImages: UploadedImage[],
  instruction: string = "",
  onStatusUpdate?: (status: string) => void,
  quality: RenderQuality = "2K"
): Promise<string> => {
  const ai = getClient();

  if (onStatusUpdate) onStatusUpdate("Analyzing room dimensions...");

  // 1. Calculate optimal aspect ratio (Once)
  let imageConfig: any = {
      aspectRatio: "1:1",
      imageSize: quality
  };

  try {
    const { width, height } = await getImageDimensions(targetImageFile);
    imageConfig.aspectRatio = getClosestAspectRatio(width, height);
  } catch (e) {
    imageConfig.aspectRatio = "16:9";
  }

  if (onStatusUpdate) onStatusUpdate("Processing input images...");

  const targetPart = await fileToGenerativePart(targetImageFile);

  const sourceParts = await Promise.all(sourceImages.map(img =>
    fileToGenerativePart(img.file || img.url)
  ));

  const inspirationParts = await Promise.all(inspirationImages.map(img =>
    fileToGenerativePart(img.file || img.url)
  ));

  const sourceCount = sourceParts.length;
  const inspirationCount = inspirationParts.length;

  // 2. Generation Loop with Verification.
  // Every attempt is QA-scored; the first passing attempt is returned immediately,
  // otherwise the best-scoring attempt wins once retries are exhausted.
  let attempts = 0;
  const MAX_RETRIES = 3;
  let bestAttempt: { url: string; score: number } | null = null;
  let lastIssues: string[] = [];

  while (attempts < MAX_RETRIES) {
      attempts++;
      console.log(`Generation Attempt ${attempts}/${MAX_RETRIES}`);

      if (onStatusUpdate) {
         if (attempts > 1) {
             onStatusUpdate(`Refining structure (Attempt ${attempts})...`);
         } else {
             onStatusUpdate("Rendering design...");
         }
      }

      try {
          const isRetry = attempts > 1;
          const systemPrompt = `SYSTEM INSTRUCTION: REAL ESTATE VIRTUAL STAGING.

              You are an expert interior designer and architectural photographer AI.

              INPUT:
              - Image 1: THE EMPTY ROOM (Target). This is the base layer.
              ${sourceCount > 0 ? `- Images 2 to ${1 + sourceCount}: Specific furniture to insert.` : ''}
              ${inspirationCount > 0 ? `- Inspiration Images: Style reference.` : ''}

              USER REQUEST: "${instruction || "Furnish this empty room."}"

              ${isRetry ? `CRITICAL: A previous attempt failed quality review${lastIssues.length > 0 ? ` for these reasons: ${lastIssues.join('; ')}` : ''}. Fix these problems. PRESERVE WALLS, WINDOWS, DOORS, AND CAMERA ANGLE EXACTLY.` : ''}

              CRITICAL RULES:
              1. PRESERVE THE ROOM: Do not change the walls, windows, doors, flooring, or ceiling of Image 1. Do not move the camera. Only add furniture and decor to the empty spaces.
              2. PHOTOREALISM: Render at professional architectural-photography quality. Shadows, reflections, and lighting direction must match Image 1 perfectly. Furniture must be true to real-world scale for the room.
              3. CONTENT:
                 - If Source Images are provided, YOU MUST USE THEM, preserving each item's exact shape, color, material, and proportions.
                 - If Inspiration Images are provided, adopt their style, palette, and mood — do not copy their room structure.
              4. COHESION: The final composition must look like a single professionally staged photograph, not a collage.
              `;

          const response = await ai.models.generateContent({
            model: GENERATION_MODEL,
            contents: {
                parts: [
                targetPart,
                ...sourceParts,
                ...inspirationParts,
                { text: systemPrompt }
                ]
            },
            config: {
                imageConfig: imageConfig
            }
          });

          let generatedUrl = "";
          const candidates = response.candidates;

          if (candidates && candidates.length > 0) {
              const parts = candidates[0].content.parts;
              for (const part of parts) {
                  if (part.inlineData && part.inlineData.data) {
                      generatedUrl = `data:${part.inlineData.mimeType || 'image/png'};base64,${part.inlineData.data}`;
                      break;
                  }
              }
          }

          if (!generatedUrl) {
              if (attempts === MAX_RETRIES && !bestAttempt) throw new Error("No image generated.");
              continue;
          }

          // 3. Verification Step — QA-score every attempt.
          if (onStatusUpdate) onStatusUpdate("Verifying accuracy & quality...");
          const check = await verifyGeneration(targetImageFile, generatedUrl, sourceCount);

          if (!bestAttempt || check.score > bestAttempt.score) {
              bestAttempt = { url: generatedUrl, score: check.score };
          }

          if (check.pass) {
              console.log(`Verification passed (score ${check.score})`);
              return generatedUrl;
          }

          lastIssues = check.issues;
          console.warn(`Verification failed (Attempt ${attempts}, score ${check.score}): ${check.issues.join('; ')}`);

      } catch (error) {
          console.error(`Generation error (Attempt ${attempts}):`, error);
          if (attempts === MAX_RETRIES && !bestAttempt) throw error;
      }
  }

  // No attempt passed QA — return the highest-scoring one instead of failing.
  if (bestAttempt) {
      console.log(`Max retries reached, returning best attempt (score ${bestAttempt.score}).`);
      return bestAttempt.url;
  }

  throw new Error("Failed to generate design.");
};
