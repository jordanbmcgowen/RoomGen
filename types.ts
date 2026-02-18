export interface UploadedImage {
  id: string;
  url: string; // Base64 or Blob URL
  file?: File;
  type: 'source' | 'target' | 'inspiration'; // Source = Current Furniture, Target = New House, Inspiration = Style Ref
  origin?: 'upload' | 'search' | 'generated';
  description?: string;
  error?: boolean; // Track if image failed to load
  used?: boolean; // Track if image has been used in a generation
  focusPoint?: { x: number; y: number }; // Normalized coordinates (0-100) for specific item selection
}

export interface GeneratedImage {
  id: string;
  url: string;
  sourceId: string;
  targetId: string;
  timestamp: number;
  quality?: 'standard' | 'high-res';
  usedSourceIds?: string[];
  usedInspirationIds?: string[];
  instruction?: string; // The prompt used to generate this specific version
}

export enum AppStep {
  INPUT = 'INPUT',
  RESULT = 'RESULT',
  GALLERY = 'GALLERY',
  PRIVACY = 'PRIVACY',
  TERMS = 'TERMS'
}

export type LoadingState = 'idle' | 'searching' | 'generating' | 'error';

export type RenderQuality = 'standard' | 'high-res';

declare global {
  interface AIStudio {
    hasSelectedApiKey: () => Promise<boolean>;
    openSelectKey: () => Promise<void>;
  }

  interface Window {
    aistudio?: AIStudio;
    gtag?: (command: string, action: string, params?: any) => void;
  }
}