import { GoogleGenAI, Type } from "@google/genai";
import { RenderQuality, UploadedImage } from "../types";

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
  
  // Supported: "1:1", "3:4", "4:3", "9:16", "16:9"
  // 16:9 = 1.77
  // 4:3 = 1.33
  // 1:1 = 1.0
  // 3:4 = 0.75
  // 9:16 = 0.56

  if (ratio >= 1.55) return "16:9";
  if (ratio >= 1.15) return "4:3";
  if (ratio >= 0.85) return "1:1";
  if (ratio >= 0.65) return "3:4";
  return "9:16";
};

// Verification Helper
const verifyStructuralIntegrity = async (originalFile: File, generatedUrl: string): Promise<{pass: boolean, reason?: string}> => {
  try {
      const ai = getClient();
      const originalPart = await fileToGenerativePart(originalFile);
      const generatedPart = await fileToGenerativePart(generatedUrl);

      const response = await ai.models.generateContent({
          model: "gemini-3-flash-preview", // Use Flash for fast verification
          contents: {
              parts: [
                  originalPart,
                  generatedPart,
                  {
                      text: `You are a structural integrity verifier for real estate visualization.
                      
                      Compare Image 1 (Original Room) and Image 2 (Generated Design).
                      
                      Task: Check if the ARCHITECTURAL STRUCTURE is preserved.
                      - Walls, windows, doors, and ceiling shape MUST be identical.
                      - Camera angle and perspective MUST be identical.
                      - Ignore new furniture, rugs, wall art, and lighting changes.
                      
                      Return JSON: { "pass": boolean, "reason": "short explanation" }
                      
                      If a window is missing, moved, or warped, pass is false.`
                  }
              ]
          },
          config: {
              responseMimeType: "application/json"
          }
      });
      
      const text = response.text;
      if (!text) return { pass: true }; 
      const json = JSON.parse(text);
      return { pass: json.pass === true, reason: json.reason };
  } catch (e) {
      console.warn("Verification check failed to execute, assuming pass.", e);
      return { pass: true };
  }
};

export const generateRoomDesign = async (
  targetImageFile: File,
  sourceImages: UploadedImage[], 
  inspirationImages: UploadedImage[],
  instruction: string = "",
  onStatusUpdate?: (status: string) => void
): Promise<string> => {
  const ai = getClient();

  if (onStatusUpdate) onStatusUpdate("Analyzing room dimensions...");

  // 1. Calculate optimal aspect ratio (Once)
  let imageConfig: any = { 
      aspectRatio: "1:1",
      imageSize: "2K" 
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
  const model = "gemini-3.1-flash-image-preview";
  
  // 2. Generation Loop with Verification
  let attempts = 0;
  const MAX_RETRIES = 3; // Retry up to 3 times if structure fails

  while (attempts < MAX_RETRIES) {
      attempts++;
      console.log(`Generation Attempt ${attempts}/${MAX_RETRIES}`);

      if (onStatusUpdate) {
         if (attempts > 1) {
             onStatusUpdate(`Refining structure (Attempt ${attempts})...`);
         } else {
             onStatusUpdate("Generating design...");
         }
      }

      try {
          const isRetry = attempts > 1;
          const systemPrompt = `SYSTEM INSTRUCTION: REAL ESTATE VIRTUAL STAGING.
              
              You are an expert interior design AI.
              
              INPUT:
              - Image 1: THE EMPTY ROOM (Target). This is the base layer.
              ${sourceCount > 0 ? `- Images 2 to ${1 + sourceCount}: Specific furniture to insert.` : ''}
              ${inspirationCount > 0 ? `- Inspiration Images: Style reference.` : ''}
              
              USER REQUEST: "${instruction || "Furnish this empty room."}"
              
              ${isRetry ? "CRITICAL: The previous attempt altered the room structure. YOU MUST PRESERVE WALLS AND WINDOWS EXACTLY." : ""}

              CRITICAL RULES:
              1. PRESERVE THE ROOM: Do not change the walls, windows, doors, or ceiling of Image 1. Only add furniture and decor to the empty spaces.
              2. REALISM: Shadows and lighting must match Image 1 perfectly.
              3. CONTENT: 
                 - If Source Images are provided, YOU MUST USE THEM.
                 - If Inspiration Images are provided, adopt their style.
              `;

          const response = await ai.models.generateContent({
            model: model,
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
              if (attempts === MAX_RETRIES) throw new Error("No image generated.");
              continue;
          }

          // 3. Verification Step
          // If this is the last attempt, just return it to avoid failing completely.
          // Otherwise, check structure.
          if (attempts < MAX_RETRIES) {
              if (onStatusUpdate) onStatusUpdate("Verifying structural integrity...");
              const check = await verifyStructuralIntegrity(targetImageFile, generatedUrl);
              if (check.pass) {
                  console.log("Verification Passed");
                  return generatedUrl;
              } else {
                  console.warn(`Verification Failed (Attempt ${attempts}): ${check.reason}`);
                  // Loop continues to retry
              }
          } else {
              console.log("Max retries reached, returning last result.");
              return generatedUrl;
          }

      } catch (error) {
          console.error(`Generation error (Attempt ${attempts}):`, error);
          if (attempts === MAX_RETRIES) throw error;
      }
  }

  throw new Error("Failed to generate design.");
};