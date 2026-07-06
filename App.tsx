import React, { useState, useEffect, useRef } from 'react';
import { UploadedImage, GeneratedImage, AppStep, LoadingState, RenderQuality } from './types';
import { Button } from './components/Button';
import { UploadZone } from './components/UploadZone';
import { generateRoomDesign } from './services/geminiService';
import { loadSavedDesigns, saveSavedDesigns, migrateFromLocalStorage } from './services/galleryStorage';
import {
  searchPinterestPins,
  translatePinterestError,
  type PinterestPin,
  type PinterestBoard,
  type PinterestBoardPin,
  isPinterestConnected,
  startPinterestOAuth,
  setPinterestToken,
  clearPinterestToken,
  fetchUserBoards,
  fetchBoardPins,
} from './services/pinterestService';
import {
  Home,
  Armchair,
  Sparkles,
  ChevronLeft,
  AlertCircle,
  X,
  Check,
  CheckCircle,
  PenTool,
  Heart,
  Grid,
  Trash2,
  Download,
  Plus,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Eye,
  Lightbulb,
  Lock,
  Library,
  FileText,
  ShieldCheck,
  Zap,
  Gem,
  ChevronsLeftRight,
  Loader2
} from 'lucide-react';

// --- BEFORE / AFTER COMPARISON SLIDER ---
const CompareSlider: React.FC<{ original: string; generated: string }> = ({ original, generated }) => {
  const [pos, setPos] = useState(50);
  const containerRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  const updateFromClientX = (clientX: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setPos(Math.min(100, Math.max(0, pct)));
  };

  return (
    <div
      ref={containerRef}
      className="relative w-full aspect-[4/3] sm:aspect-video bg-black select-none touch-none cursor-ew-resize overflow-hidden"
      onPointerDown={(e) => {
        dragging.current = true;
        (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
        updateFromClientX(e.clientX);
      }}
      onPointerMove={(e) => { if (dragging.current) updateFromClientX(e.clientX); }}
      onPointerUp={() => { dragging.current = false; }}
      onPointerCancel={() => { dragging.current = false; }}
    >
      <img src={generated} alt="Generated design" className="absolute inset-0 w-full h-full object-contain pointer-events-none" draggable={false} />
      <div className="absolute inset-0 pointer-events-none" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}>
        <img src={original} alt="Original room" className="absolute inset-0 w-full h-full object-contain" draggable={false} />
      </div>
      {/* Divider + grip */}
      <div className="absolute top-0 bottom-0 pointer-events-none" style={{ left: `${pos}%` }}>
        <div className="absolute top-0 bottom-0 -translate-x-1/2 w-0.5 bg-white/80 shadow-[0_0_12px_rgba(255,255,255,0.5)]"></div>
        <div className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white text-ink flex items-center justify-center shadow-xl">
          <ChevronsLeftRight size={18} />
        </div>
      </div>
      <div className="absolute top-4 left-4 pointer-events-none bg-black/60 text-white text-[10px] px-3 py-1.5 rounded-full backdrop-blur-md font-bold uppercase tracking-widest">Before</div>
      <div className="absolute top-4 right-4 pointer-events-none bg-gradient-to-r from-violet-600 to-indigo-500 text-white text-[10px] px-3 py-1.5 rounded-full font-bold uppercase tracking-widest shadow-lg">After</div>
    </div>
  );
};

// --- STAGED GENERATION OVERLAY ---
const GENERATION_STAGES = ['Analyzing space', 'Rendering design', 'Verifying quality'];

const getActiveStage = (status: string): number => {
  if (/verify/i.test(status)) return 2;
  if (/render|refin|generat/i.test(status)) return 1;
  return 0;
};

const GenerationOverlay: React.FC<{ status: string }> = ({ status }) => {
  const active = getActiveStage(status);
  return (
    <div className="fixed inset-0 z-[100] bg-ink/80 backdrop-blur-xl flex items-center justify-center p-6 animate-fade-in">
      <div className="w-full max-w-md bg-panel/90 border border-white/10 rounded-3xl p-8 sm:p-10 shadow-2xl flex flex-col items-center text-center">
        <div className="relative w-20 h-20 mb-8">
          <div className="absolute inset-0 rounded-full spinner-ring animate-glow-spin"></div>
          <div className="absolute inset-0 flex items-center justify-center">
            <Sparkles className="w-7 h-7 text-violet-300" />
          </div>
        </div>
        <h3 className="font-display font-bold text-xl text-white mb-1">Designing your room</h3>
        <p className="text-sm text-zinc-400 mb-8 min-h-[20px]">{status}</p>
        <div className="w-full space-y-3">
          {GENERATION_STAGES.map((stage, i) => (
            <div key={stage} className={`flex items-center gap-3 px-4 py-3 rounded-xl border transition-all duration-500 ${i === active ? 'bg-violet-500/10 border-violet-400/30' : 'bg-white/[0.02] border-white/5'}`}>
              <div className={`w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 ${i < active ? 'bg-emerald-500/20 text-emerald-300' : i === active ? 'text-violet-300' : 'text-zinc-600'}`}>
                {i < active ? <Check size={14} /> : i === active ? <Loader2 size={16} className="animate-spin" /> : <div className="w-1.5 h-1.5 rounded-full bg-zinc-600"></div>}
              </div>
              <span className={`text-sm font-medium ${i <= active ? 'text-zinc-200' : 'text-zinc-600'}`}>{stage}</span>
            </div>
          ))}
        </div>
        <p className="text-[10px] text-zinc-500 uppercase tracking-[0.2em] mt-8 flex items-center gap-1.5">
          <Gem size={11} className="text-violet-400" /> Nano Banana Pro · Gemini 3 Pro
        </p>
      </div>
    </div>
  );
};

const QUALITY_OPTIONS: Array<{ value: RenderQuality; label: string; sub: string; icon: React.ReactNode }> = [
  { value: '1K', label: 'Fast', sub: '1K render', icon: <Zap size={18} /> },
  { value: '2K', label: 'High', sub: '2K render', icon: <Sparkles size={18} /> },
  { value: '4K', label: 'Ultra', sub: '4K render', icon: <Gem size={18} /> },
];

const App: React.FC = () => {
  // --- ANALYTICS UTILITY ---
  const trackEvent = (action: string, params: any = {}) => {
    if (window.gtag) {
      window.gtag('event', action, params);
    }
  };

  // --- AUTH STATE for Gemini 3 Pro ---
  const [hasApiKey, setHasApiKey] = useState<boolean>(false);
  const [checkingKey, setCheckingKey] = useState<boolean>(true);

  // Check API Key on Mount
  useEffect(() => {
    const checkKey = async () => {
      try {
        if (window.aistudio) {
          const hasSelected = await window.aistudio.hasSelectedApiKey();
          setHasApiKey(hasSelected);
        } else {
           setHasApiKey(true);
        }
      } catch (e) {
        setHasApiKey(true);
      } finally {
        setCheckingKey(false);
      }
    };
    checkKey();
  }, []);

  const handleConnectApiKey = async () => {
    if (window.aistudio) {
      try {
        await window.aistudio.openSelectKey();
        setHasApiKey(true);
      } catch (e) {
        setHasApiKey(false);
      }
    } else {
        setHasApiKey(true);
    }
  };

  // --- APP STATE ---
  const [step, setStep] = useState<AppStep>(AppStep.INPUT);
  const [loadingState, setLoadingState] = useState<LoadingState>('idle');
  const [loadingStatus, setLoadingStatus] = useState<string>('Processing...');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [sourceImages, setSourceImages] = useState<UploadedImage[]>([]);
  const [selectedSourceIds, setSelectedSourceIds] = useState<string[]>([]);

  const [targetImages, setTargetImages] = useState<UploadedImage[]>([]);
  const [selectedTargetIds, setSelectedTargetIds] = useState<string[]>([]);

  const [inspirationImages, setInspirationImages] = useState<UploadedImage[]>([]);
  const [selectedInspirationIds, setSelectedInspirationIds] = useState<string[]>([]);
  const [pinterestQuery, setPinterestQuery] = useState('');
  const [pinterestResults, setPinterestResults] = useState<PinterestPin[]>([]);
  const [isSearchingPinterest, setIsSearchingPinterest] = useState(false);
  const [selectedPinterestResultIds, setSelectedPinterestResultIds] = useState<string[]>([]);
  const [pinterestConnected, setPinterestConnected] = useState(() => isPinterestConnected());
  const [pinterestBoards, setPinterestBoards] = useState<PinterestBoard[]>([]);
  const [pinterestBoardPins, setPinterestBoardPins] = useState<PinterestBoardPin[]>([]);
  const [selectedBoardId, setSelectedBoardId] = useState<string | null>(null);
  const [selectedBoardName, setSelectedBoardName] = useState<string>('');
  const [isLoadingBoards, setIsLoadingBoards] = useState(false);
  const [isLoadingPins, setIsLoadingPins] = useState(false);
  const PINTEREST_APP_ID = '1547505';


  const [targetPreviewModes, setTargetPreviewModes] = useState<Record<string, 'original' | 'generated'>>({});
  const [isPickingFromGallery, setIsPickingFromGallery] = useState(false);

  const [generatedImages, setGeneratedImages] = useState<GeneratedImage[]>([]);
  const [viewingImageId, setViewingImageId] = useState<string | null>(null);

  const [distributeItems] = useState<boolean>(true);

  const [savedDesigns, setSavedDesigns] = useState<GeneratedImage[]>([]);

  const [userInstruction, setUserInstruction] = useState('');
  const [revisionInstruction, setRevisionInstruction] = useState('');
  const [renderQuality, setRenderQuality] = useState<RenderQuality>('2K');

  // Analytics: Track Step Changes
  useEffect(() => {
    trackEvent('page_view', { page_title: step });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [step]);

  // Load gallery from IndexedDB on mount (migrates from localStorage if needed)
  const [galleryLoaded, setGalleryLoaded] = useState(false);
  useEffect(() => {
    (async () => {
      const migrated = await migrateFromLocalStorage();
      if (migrated.length > 0) {
        setSavedDesigns(migrated);
      } else {
        const designs = await loadSavedDesigns();
        setSavedDesigns(designs);
      }
      setGalleryLoaded(true);
    })();
  }, []);

  // Persist gallery to IndexedDB whenever it changes
  useEffect(() => {
    if (!galleryLoaded) return;
    saveSavedDesigns(savedDesigns);
  }, [savedDesigns, galleryLoaded]);

  // Ensure viewingImageId is valid
  useEffect(() => {
    if (step === AppStep.RESULT && generatedImages.length > 0) {
       if (!viewingImageId || !generatedImages.find(img => img.id === viewingImageId)) {
           setViewingImageId(generatedImages[0].id);
       }
    }
  }, [generatedImages, step, viewingImageId]);

  // Handlers
  const handleFileUpload = (files: File[], type: 'source' | 'target' | 'inspiration') => {
    setErrorMsg(null);
    const newImages: UploadedImage[] = files.map((file, index) => ({
      id: Math.random().toString(36).substr(2, 9) + index,
      url: URL.createObjectURL(file),
      file,
      type,
      origin: 'upload',
      used: false
    }));

    trackEvent('file_upload', { file_type: type, count: files.length });

    if (type === 'source') {
      setSourceImages(prev => [...prev, ...newImages]);
      setSelectedSourceIds(prev => [...prev, ...newImages.map(img => img.id)]);
    } else if (type === 'target') {
      setTargetImages(prev => [...prev, ...newImages]);
      setSelectedTargetIds(prev => [...prev, ...newImages.map(img => img.id)]);
    } else {
      setInspirationImages(prev => [...prev, ...newImages]);
      setSelectedInspirationIds(prev => [...prev, ...newImages.map(img => img.id)]);
    }
  };

  const handleUseGalleryDesignAsTarget = (design: GeneratedImage) => {
    const newTargetImage: UploadedImage = {
      id: `gallery-${design.id}-${Date.now()}`,
      url: design.url,
      type: 'target',
      origin: 'generated',
      used: false
    };
    setTargetImages(prev => [...prev, newTargetImage]);
    setSelectedTargetIds(prev => [...prev, newTargetImage.id]);
    setIsPickingFromGallery(false);
    trackEvent('use_gallery_as_target');
  };

  const toggleSourceSelection = (id: string) => {
    setSelectedSourceIds(prev => prev.includes(id) ? prev.filter(sid => sid !== id) : [...prev, id]);
  };

  const toggleTargetSelection = (id: string) => {
    setSelectedTargetIds(prev => prev.includes(id) ? prev.filter(tid => tid !== id) : [...prev, id]);
  };

  const toggleInspirationSelection = (id: string) => {
    setSelectedInspirationIds(prev => prev.includes(id) ? prev.filter(iid => iid !== id) : [...prev, id]);
  };

  const togglePinterestResultSelection = (id: string) => {
    setSelectedPinterestResultIds(prev => prev.includes(id) ? prev.filter(pid => pid !== id) : [...prev, id]);
  };

  const handleImportSelectedPinterest = () => {
    if (selectedPinterestResultIds.length === 0) return;

    const selectedResults = pinterestResults.filter(result => selectedPinterestResultIds.includes(result.id));
    const normalizedImports: UploadedImage[] = selectedResults.map(result => ({
      id: `pinterest-${result.id}`,
      url: result.imageUrl,
      type: 'inspiration',
      origin: 'search',
      used: false,
      description: result.title
    }));

    setInspirationImages(prev => {
      const existingIds = new Set(prev.map(img => img.id));
      const newImages = normalizedImports.filter(img => !existingIds.has(img.id));
      return [...prev, ...newImages];
    });

    setSelectedInspirationIds(prev => {
      const ids = new Set(prev);
      normalizedImports.forEach(img => ids.add(img.id));
      return Array.from(ids);
    });

    trackEvent('pinterest_import', { imported_count: normalizedImports.length });
  };

  const handleConnectPinterest = async () => {
    try {
      setErrorMsg(null);
      const result = await startPinterestOAuth(PINTEREST_APP_ID);
      setPinterestToken(result.access_token, result.expires_in);
      setPinterestConnected(true);
      setIsLoadingBoards(true);
      try {
        const boardsData = await fetchUserBoards();
        setPinterestBoards(boardsData.items);
      } catch (e: any) { setErrorMsg(e.message); }
      finally { setIsLoadingBoards(false); }
      trackEvent('pinterest_oauth_connect');
    } catch (e: any) { setErrorMsg(e.message || 'Failed to connect to Pinterest.'); }
  };

  const handleDisconnectPinterest = () => {
    clearPinterestToken();
    setPinterestConnected(false);
    setPinterestBoards([]);
    setPinterestBoardPins([]);
    setSelectedBoardId(null);
    setSelectedBoardName('');
    trackEvent('pinterest_oauth_disconnect');
  };

  const handleLoadBoards = async () => {
    setIsLoadingBoards(true);
    setErrorMsg(null);
    try {
      const boardsData = await fetchUserBoards();
      setPinterestBoards(boardsData.items);
    } catch (e: any) {
      if (e.message.includes('expired') || e.message.includes('reconnect')) setPinterestConnected(false);
      setErrorMsg(e.message);
    } finally { setIsLoadingBoards(false); }
  };

  const handleSelectBoard = async (boardId: string, boardName: string) => {
    setSelectedBoardId(boardId);
    setSelectedBoardName(boardName);
    setIsLoadingPins(true);
    setPinterestBoardPins([]);
    setErrorMsg(null);
    try {
      const pinsData = await fetchBoardPins(boardId);
      setPinterestBoardPins(pinsData.items);
    } catch (e: any) {
      if (e.message.includes('expired') || e.message.includes('reconnect')) setPinterestConnected(false);
      setErrorMsg(e.message);
    } finally { setIsLoadingPins(false); }
  };

  const handleBackToBoards = () => {
    setSelectedBoardId(null);
    setSelectedBoardName('');
    setPinterestBoardPins([]);
  };



  const handleAddBoardPin = (pin: PinterestBoardPin) => {
    if (inspirationImages.some((img) => img.url === pin.imageUrl)) return;
    const newInspiration: UploadedImage = {
      id: `board-pin-${pin.id}`,
      url: pin.imageUrl,
      type: 'inspiration',
      origin: 'search',
      description: pin.description || pin.title,
      used: false,
    };
    setInspirationImages((prev) => [...prev, newInspiration]);
    setSelectedInspirationIds((prev) => [...prev, newInspiration.id]);
    trackEvent('pinterest_board_pin_add');
  };

  const toggleTargetPreviewMode = (id: string, e: React.MouseEvent) => {
      e.stopPropagation();
      setTargetPreviewModes(prev => ({ ...prev, [id]: prev[id] === 'generated' ? 'original' : 'generated' }));
  };

  const handleAddItemFromPreview = (e: React.MouseEvent<HTMLDivElement>, imageUrl: string, originalTargetId: string) => {
      e.stopPropagation();
      const rect = e.currentTarget.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * 100;
      const y = ((e.clientY - rect.top) / rect.height) * 100;
      const newSourceImage: UploadedImage = {
          id: Math.random().toString(36).substr(2, 9),
          url: imageUrl,
          type: 'source',
          origin: 'generated',
          used: false,
          focusPoint: { x: Math.round(x), y: Math.round(y) }
      };
      setSourceImages(prev => [...prev, newSourceImage]);
      setSelectedSourceIds(prev => [...prev, newSourceImage.id]);
      trackEvent('add_item_from_preview');
  };

  const handleImageError = (id: string) => {
    setTargetImages(prev => prev.map(img => img.id === id ? { ...img, error: true } : img));
  };

  const handlePinterestSearch = async () => {
    if (!pinterestQuery.trim()) {
      setErrorMsg('Please enter a Pinterest search term.');
      return;
    }

    setIsSearchingPinterest(true);
    setLoadingState('searching');
    setErrorMsg(null);

    try {
      const pins = await searchPinterestPins(pinterestQuery);
      setPinterestResults(pins);
      setSelectedPinterestResultIds([]);

      if (pins.length === 0) {
        setErrorMsg('No Pinterest results found. Try another search term.');
      }
    } catch (error) {
      setErrorMsg(translatePinterestError(error));
      setPinterestResults([]);
    } finally {
      setIsSearchingPinterest(false);
      setLoadingState('idle');
    }
  };

  const handleAddPinterestInspiration = (pin: PinterestPin) => {
    if (inspirationImages.some((img) => img.url === pin.imageUrl)) return;

    const newInspiration: UploadedImage = {
      id: pin.id,
      url: pin.imageUrl,
      type: 'inspiration',
      origin: 'search',
      description: pin.description || pin.title,
      used: false,
    };

    setInspirationImages((prev) => [...prev, newInspiration]);
    setSelectedInspirationIds((prev) => [...prev, newInspiration.id]);
  };

  const removeImage = (id: string, type: 'source' | 'target' | 'inspiration') => {
    if (type === 'source') {
      setSourceImages(prev => prev.filter(img => img.id !== id));
      setSelectedSourceIds(prev => prev.filter(sid => sid !== id));
    } else if (type === 'target') {
      setTargetImages(prev => prev.filter(img => img.id !== id));
      setSelectedTargetIds(prev => prev.filter(tid => tid !== id));
    } else {
      setInspirationImages(prev => prev.filter(img => img.id !== id));
      setSelectedInspirationIds(prev => prev.filter(iid => iid !== id));
    }
  };

  const handleGenerate = async () => {
    const activeSourceImages = sourceImages.filter(img => selectedSourceIds.includes(img.id));
    const activeInspirationImages = inspirationImages.filter(img => selectedInspirationIds.includes(img.id));
    if (selectedTargetIds.length === 0) return;
    setLoadingState('generating');
    setLoadingStatus('Initializing...');
    setErrorMsg(null);
    try {
        const generatePromises = selectedTargetIds.map(async (targetId, index) => {
             const targetImg = targetImages.find(i => i.id === targetId);
             if (!targetImg) throw new Error(`Target image not found`);
             let targetFileToUse = targetImg.file;
             if (!targetFileToUse) {
                 const resp = await fetch(targetImg.url);
                 const blob = await resp.blob();
                 targetFileToUse = new File([blob], "target.jpg", { type: blob.type });
             }
             let roomSourceImages = activeSourceImages;
             if (distributeItems && selectedTargetIds.length > 1) {
                 const totalItems = activeSourceImages.length;
                 const totalRooms = selectedTargetIds.length;
                 const baseCount = Math.floor(totalItems / totalRooms);
                 const remainder = totalItems % totalRooms;
                 let startIndex = 0;
                 for (let i = 0; i < index; i++) startIndex += baseCount + (i < remainder ? 1 : 0);
                 const count = baseCount + (index < remainder ? 1 : 0);
                 roomSourceImages = activeSourceImages.slice(startIndex, startIndex + count);
             }
             const generatedUrl = await generateRoomDesign(targetFileToUse, roomSourceImages, activeInspirationImages, userInstruction, (status) => {
                 setLoadingStatus(selectedTargetIds.length > 1 ? `Room ${index + 1}: ${status}` : status);
             }, renderQuality);
             return { url: generatedUrl, targetId: targetId, usedSourceIds: roomSourceImages.map(img => img.id), usedInspirationIds: activeInspirationImages.map(img => img.id) };
        });
        const results = await Promise.all(generatePromises);
        const newResults: GeneratedImage[] = results.map(res => ({
            id: Math.random().toString(36).substr(2, 9),
            url: res.url,
            sourceId: res.usedSourceIds[0] || 'none',
            targetId: res.targetId,
            timestamp: Date.now(),
            quality: renderQuality,
            usedSourceIds: res.usedSourceIds,
            usedInspirationIds: res.usedInspirationIds,
            instruction: userInstruction
        }));
        setGeneratedImages(prev => [...newResults, ...prev]);
        setViewingImageId(newResults[0].id);
        setStep(AppStep.RESULT);

        trackEvent('generate_design_success', {
          item_count: activeSourceImages.length,
          room_count: selectedTargetIds.length
        });
    } catch (err: any) {
        if (err.message && (err.message.includes('403') || err.message.includes('permission') || err.message.includes('Requested entity was not found'))) setHasApiKey(false);
        setErrorMsg(err.message || "Failed to generate designs.");
        trackEvent('generate_design_error', { error: err.message });
    } finally {
        setLoadingState('idle');
    }
  };

  const handleRevision = async () => {
    if (!revisionInstruction.trim() || !viewingImageId) return;
    const currentViewedImage = generatedImages.find(img => img.id === viewingImageId);
    if (!currentViewedImage) return;
    const activeSourceImages = sourceImages.filter(img => (currentViewedImage.usedSourceIds || []).includes(img.id));
    const activeInspirationImages = inspirationImages.filter(img => (currentViewedImage.usedInspirationIds || []).includes(img.id));
    setLoadingState('generating');
    setLoadingStatus('Refining...');
    try {
        const response = await fetch(currentViewedImage.url);
        const blob = await response.blob();
        const baseImageFile = new File([blob], "current_design.png", { type: blob.type });
        const fullInstruction = `ITERATION: The provided Image 1 is the CURRENT design draft. Modify this image to: ${revisionInstruction}. Preserve existing furniture unless instructed to change it. (Context: ${userInstruction || 'None'})`;
        const generatedDataUrl = await generateRoomDesign(baseImageFile, activeSourceImages, activeInspirationImages, fullInstruction, (status) => setLoadingStatus(status), renderQuality);
        const newResult: GeneratedImage = {
            id: Math.random().toString(36).substr(2, 9),
            url: generatedDataUrl,
            sourceId: activeSourceImages[0]?.id || 'none',
            targetId: currentViewedImage.targetId,
            timestamp: Date.now(),
            quality: renderQuality,
            usedSourceIds: currentViewedImage.usedSourceIds,
            usedInspirationIds: currentViewedImage.usedInspirationIds,
            instruction: revisionInstruction
        };
        setGeneratedImages(prev => [newResult, ...prev]);
        setViewingImageId(newResult.id);
        setRevisionInstruction('');
        trackEvent('refine_design_success');
    } catch (err: any) {
        if (err.message && (err.message.includes('403') || err.message.includes('permission') || err.message.includes('Requested entity was not found'))) setHasApiKey(false);
        setErrorMsg(err.message || "Failed to generate revision.");
        trackEvent('refine_design_error', { error: err.message });
    } finally {
        setLoadingState('idle');
    }
  };

  const getRoomHistory = (targetId: string | undefined) => targetId ? generatedImages.filter(img => img.targetId === targetId).sort((a, b) => a.timestamp - b.timestamp) : [];
  const getLatestGeneratedForTarget = (targetId: string) => {
      const history = getRoomHistory(targetId);
      return history.length > 0 ? history[history.length - 1] : null;
  };

  const handleUndo = () => {
    const currentImg = generatedImages.find(i => i.id === viewingImageId);
    if (!currentImg) return;
    const history = getRoomHistory(currentImg.targetId);
    const currentIndex = history.findIndex(i => i.id === viewingImageId);
    if (currentIndex > 0) {
      setViewingImageId(history[currentIndex - 1].id);
      trackEvent('undo_design');
    }
  };

  const handleRedo = () => {
    const currentImg = generatedImages.find(i => i.id === viewingImageId);
    if (!currentImg) return;
    const history = getRoomHistory(currentImg.targetId);
    const currentIndex = history.findIndex(i => i.id === viewingImageId);
    if (currentIndex < history.length - 1) {
      setViewingImageId(history[currentIndex + 1].id);
      trackEvent('redo_design');
    }
  };

  const handleSaveDesign = (design: GeneratedImage) => {
    if (!savedDesigns.some(d => d.id === design.id)) {
      setSavedDesigns([design, ...savedDesigns]);
      trackEvent('save_design');
    }
  };

  const handleDeleteDesign = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (window.confirm("Delete design?")) {
      setSavedDesigns(savedDesigns.filter(d => d.id !== id));
      trackEvent('delete_design');
    }
  };

  const handleDownload = async (url: string, filename: string) => {
    try {
      const response = await fetch(url);
      const blob = await response.blob();
      const blobUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => window.URL.revokeObjectURL(blobUrl), 100);
      trackEvent('download_design_success');
    } catch (error) {
      const link = document.createElement('a');
      link.href = url; link.download = filename; document.body.appendChild(link); link.click(); document.body.removeChild(link);
      trackEvent('download_design_fallback');
    }
  };

  const isSaved = (id: string) => savedDesigns.some(d => d.id === id);
  const backToEditor = () => {
    setStep(AppStep.INPUT);
    trackEvent('back_to_editor');
  };
  const startNewRoom = () => {
    setStep(AppStep.INPUT); setSelectedTargetIds([]); setSelectedSourceIds([]); setSelectedInspirationIds([]);
    setGeneratedImages([]); setUserInstruction(''); setRevisionInstruction('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    trackEvent('start_new_project');
  };

  const currentImage = generatedImages.find(img => img.id === viewingImageId) || generatedImages[0];
  const currentTargetImage = targetImages.find(t => t.id === currentImage?.targetId);
  const roomHistory = currentImage ? getRoomHistory(currentImage.targetId) : [];
  const currentHistoryIndex = roomHistory.findIndex(i => i.id === currentImage?.id);

  const renderHeader = () => (
    <header className="sticky top-0 z-50 bg-ink/70 backdrop-blur-xl border-b border-white/10 w-full">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16 sm:h-18">
          <div className="flex items-center cursor-pointer group" onClick={() => setStep(AppStep.INPUT)}>
            <div className="relative w-9 h-9 sm:w-10 sm:h-10 mr-3 transition-transform duration-300 group-hover:scale-105">
               <svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-full rounded-2xl shadow-[0_0_20px_rgba(124,58,237,0.35)]">
                  <rect width="100" height="100" rx="22" fill="#121212" />
                  <path
                    d="M74 42V36L50 20L26 36V72H74V54H56"
                    stroke="url(#logo_gradient)"
                    strokeWidth="9"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <defs>
                    <linearGradient id="logo_gradient" x1="26" y1="20" x2="74" y2="72" gradientUnits="userSpaceOnUse">
                      <stop stopColor="#6EE7B7" />
                      <stop offset="0.5" stopColor="#3B82F6" />
                      <stop offset="1" stopColor="#A855F7" />
                    </linearGradient>
                  </defs>
               </svg>
            </div>
            <span className="font-display font-bold text-white text-xl sm:text-2xl tracking-tight">
              Room<span className="text-gradient">Gen</span>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => setStep(AppStep.GALLERY)} className={`flex items-center px-4 py-2 rounded-full text-sm font-medium transition-colors border ${step === AppStep.GALLERY ? 'bg-white/10 text-white border-white/15' : 'text-zinc-400 border-transparent hover:bg-white/5 hover:text-white'}`}>
              <Grid className="w-4 h-4 mr-2" />
              Gallery {savedDesigns.length > 0 && <span className="ml-1 opacity-70">({savedDesigns.length})</span>}
            </button>
            {(step === AppStep.RESULT || step === AppStep.PRIVACY || step === AppStep.TERMS) && <Button variant="ghost" onClick={backToEditor} className="hidden sm:flex px-4 text-sm"><ChevronLeft className="w-4 h-4 mr-1"/> Editor</Button>}
          </div>
        </div>
      </div>
    </header>
  );

  const renderFooter = () => (
    <footer className="relative z-10 w-full py-12 px-6 border-t border-white/5 mt-auto">
      <div className="max-w-5xl mx-auto flex flex-col items-center gap-6">
        <div className="flex flex-wrap justify-center gap-x-8 gap-y-4 text-xs font-medium text-zinc-500">
          <button onClick={() => setStep(AppStep.PRIVACY)} className="hover:text-white transition-colors flex items-center gap-1.5">
            <ShieldCheck size={14} /> Privacy Policy
          </button>
          <button onClick={() => setStep(AppStep.TERMS)} className="hover:text-white transition-colors flex items-center gap-1.5">
            <FileText size={14} /> Terms of Service
          </button>
        </div>
        <div className="flex flex-col items-center text-center">
          <span className="font-display font-bold text-white text-lg tracking-tight mb-2">RoomGen</span>
          <p className="text-[10px] text-zinc-600 uppercase tracking-[0.2em]">© 2026 RoomGen · Powered by Gemini 3 Pro</p>
        </div>
      </div>
    </footer>
  );

  const StepNumber = ({ num }: { num: number }) => (
    <div className="flex-shrink-0 w-8 h-8 rounded-xl bg-gradient-to-br from-violet-500 to-indigo-600 text-white flex items-center justify-center font-bold text-sm mr-3 shadow-[0_0_16px_rgba(124,58,237,0.4)]">{num}</div>
  );

  const sectionCard = "w-full bg-white/[0.03] backdrop-blur-sm rounded-3xl border border-white/10 overflow-hidden";
  const sectionHeader = "p-6 border-b border-white/5 flex items-center";

  if (checkingKey) return <div className="min-h-screen flex items-center justify-center bg-ink"><div className="relative w-10 h-10"><div className="absolute inset-0 rounded-full spinner-ring animate-glow-spin"></div></div></div>;

  if (!hasApiKey) {
      return (
        <div className="min-h-screen bg-ink flex flex-col items-center justify-center p-6 text-center relative z-10">
            <div className="max-w-md w-full animate-fade-in">
                <h2 className="font-display text-5xl sm:text-6xl font-bold tracking-tight text-gradient mb-4">RoomGen</h2>
                <p className="text-zinc-400 mb-12">AI Interior Design Studio</p>
                <div className="bg-white/[0.03] backdrop-blur-xl p-8 sm:p-10 rounded-3xl border border-white/10 shadow-2xl space-y-8">
                    <div className="bg-white/[0.03] p-6 rounded-2xl border border-white/10 flex flex-col items-center">
                        <Lock className="h-8 w-8 text-violet-300 mb-4" />
                        <h3 className="font-bold text-white mb-2">Premium Access</h3>
                        <p className="text-sm text-zinc-400">Connect your Google account to access Nano Banana Pro (Gemini 3 Pro Image). Requires a paid billing project (ai.google.dev/gemini-api/docs/billing).</p>
                    </div>
                    <Button onClick={handleConnectApiKey} className="w-full py-4 text-base">Connect Account</Button>
                </div>
            </div>
        </div>
      );
  }

  return (
    <div className="min-h-screen flex flex-col font-sans text-zinc-100 w-full overflow-x-hidden">
      {loadingState === 'generating' && <GenerationOverlay status={loadingStatus} />}
      {renderHeader()}
      <main className="relative z-10 flex-grow w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 overflow-x-hidden flex flex-col items-center">
        {errorMsg && (
          <div className="w-full mb-8 p-4 bg-red-500/10 border border-red-500/30 rounded-2xl text-red-200 flex items-center animate-fade-in">
            <AlertCircle className="w-5 h-5 mr-3 flex-shrink-0 text-red-300" />
            <span className="text-sm sm:text-base">{errorMsg}</span>
          </div>
        )}

        {step === AppStep.INPUT && (
          <div className="w-full space-y-10 sm:space-y-16 animate-fade-in flex flex-col items-center">
            <div className="text-center px-4 max-w-2xl pt-4">
              <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-violet-400/30 bg-violet-500/10 text-violet-200 text-xs font-semibold tracking-wide mb-6">
                <Sparkles size={13} className="text-violet-300" /> Powered by Nano Banana Pro · Gemini 3 Pro
              </div>
              <h1 className="font-display text-4xl sm:text-6xl md:text-7xl font-bold mb-6 tracking-tight text-gradient pb-1">
                Design your room
              </h1>
              <p className="text-zinc-400 text-sm sm:text-lg leading-relaxed">
                Upload a photo of your space and RoomGen renders photorealistic, structure-accurate staging in seconds — up to 4K.
              </p>
            </div>

            <div className="w-full space-y-8">
                {/* Step 1 */}
                <section className={sectionCard}>
                    <div className={sectionHeader}>
                        <StepNumber num={1} />
                        <h2 className="text-lg sm:text-xl font-bold text-white">Your Items <span className="text-zinc-500 font-normal text-xs sm:text-sm ml-2">(Optional)</span></h2>
                    </div>
                    <div className="p-6 sm:p-10 flex flex-col items-center">
                        <p className="text-zinc-400 mb-8 text-sm text-left w-full">Upload photos of furniture, art, or decor you want to include.</p>
                        <div className="w-full grid grid-cols-1 sm:grid-cols-3 gap-6">
                            <UploadZone label="Upload Item" compact onFileSelect={(f) => handleFileUpload(f, 'source')} icon={<Armchair size={24} />} />
                            {sourceImages.map((img) => (
                                <div key={img.id} onClick={() => toggleSourceSelection(img.id)} className={`relative aspect-video rounded-2xl overflow-hidden cursor-pointer transition-all duration-300 group bg-white/[0.03] ${selectedSourceIds.includes(img.id) ? 'ring-2 ring-violet-400 ring-offset-2 ring-offset-ink' : 'border border-white/10 hover:border-violet-400/50'}`}>
                                    <img src={img.url} className="w-full h-full object-cover" alt="Item" />
                                    <button onClick={(e) => { e.stopPropagation(); removeImage(img.id, 'source'); }} className="absolute top-2 right-2 bg-black/60 backdrop-blur-sm p-1.5 rounded-full text-zinc-300 hover:text-red-400 shadow-sm opacity-100 z-10"><X size={14} /></button>
                                </div>
                            ))}
                        </div>
                    </div>
                </section>

                {/* Step 2 */}
                <section className={sectionCard}>
                    <div className={sectionHeader}>
                      <StepNumber num={2} />
                      <h2 className="text-lg sm:text-xl font-bold text-white">Style Refs <span className="text-zinc-500 font-normal text-xs sm:text-sm ml-2">(Optional)</span></h2>
                    </div>
                    <div className="p-6 sm:p-10 flex flex-col items-center">
                      <p className="text-zinc-400 mb-8 text-sm text-left w-full">Upload style images or connect your Pinterest account to browse your boards and pins.</p>
                      {pinterestConnected && (
                        <div className="w-full mb-6">
                          <div className="space-y-4">
                            <div className="flex items-center justify-between bg-emerald-500/10 border border-emerald-400/20 rounded-2xl px-5 py-3">
                              <div className="flex items-center gap-2 text-emerald-300 text-sm font-semibold"><CheckCircle size={16} /> Pinterest Connected</div>
                              <button onClick={handleDisconnectPinterest} className="text-xs text-zinc-500 hover:text-red-400 font-medium">Disconnect</button>
                            </div>
                            {!selectedBoardId ? (
                              <div>
                                <div className="flex items-center justify-between mb-3">
                                  <p className="text-sm font-semibold text-white">Your Boards</p>
                                  <button onClick={handleLoadBoards} disabled={isLoadingBoards} className="text-xs text-violet-300 hover:underline font-medium">{isLoadingBoards ? 'Loading...' : 'Refresh'}</button>
                                </div>
                                {isLoadingBoards ? (
                                  <div className="flex justify-center py-8"><Loader2 className="animate-spin h-6 w-6 text-violet-300" /></div>
                                ) : pinterestBoards.length === 0 ? (
                                  <div className="text-center py-8 bg-white/[0.02] rounded-xl border border-white/10">
                                    <p className="text-zinc-500 text-sm mb-3">No boards loaded yet.</p>
                                    <button onClick={handleLoadBoards} className="text-sm text-violet-300 font-semibold hover:underline">Load My Boards</button>
                                  </div>
                                ) : (
                                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 max-h-80 overflow-y-auto p-1">
                                    {pinterestBoards.map((board) => (
                                      <button key={board.id} onClick={() => handleSelectBoard(board.id, board.name)} className="flex flex-col items-start p-3 bg-white/[0.03] hover:bg-white/[0.06] border border-white/10 hover:border-violet-400/50 rounded-xl text-left transition-all group">
                                        <span className="text-sm font-semibold text-zinc-200 group-hover:text-white truncate w-full">{board.name}</span>
                                        <span className="text-[10px] text-zinc-500 mt-1">{board.pin_count} pins</span>
                                      </button>
                                    ))}
                                  </div>
                                )}
                              </div>
                            ) : (
                              <div>
                                <div className="flex items-center gap-2 mb-3">
                                  <button onClick={handleBackToBoards} className="text-zinc-400 hover:text-white p-1"><ChevronLeft size={18} /></button>
                                  <p className="text-sm font-semibold text-white">{selectedBoardName}</p>
                                </div>
                                {isLoadingPins ? (
                                  <div className="flex justify-center py-8"><Loader2 className="animate-spin h-6 w-6 text-violet-300" /></div>
                                ) : pinterestBoardPins.length === 0 ? (
                                  <p className="text-center py-8 text-zinc-500 text-sm">No pins found in this board.</p>
                                ) : (
                                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 max-h-80 overflow-y-auto p-1">
                                    {pinterestBoardPins.map((pin) => {
                                      const isAdded = inspirationImages.some((img) => img.url === pin.imageUrl);
                                      return (
                                        <div key={pin.id} className="relative rounded-xl overflow-hidden border border-white/10 bg-white/[0.03] group">
                                          <img src={pin.imageUrl} alt={pin.title} className="w-full aspect-square object-cover" />
                                          <button onClick={() => handleAddBoardPin(pin)} disabled={isAdded} className={`absolute bottom-2 right-2 px-2 py-1 text-xs rounded-lg font-semibold shadow ${isAdded ? 'bg-white/20 text-zinc-300 cursor-default' : 'bg-violet-600 text-white hover:bg-violet-500'}`}>{isAdded ? 'Added' : 'Add'}</button>
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                      <div className="w-full grid grid-cols-1 sm:grid-cols-3 gap-6">
                        {!pinterestConnected && (
                          <button onClick={handleConnectPinterest} className="border border-dashed border-[#E60023]/60 rounded-2xl p-4 min-h-[120px] flex flex-col items-center justify-center text-center cursor-pointer bg-white/[0.02] hover:bg-[#E60023]/10 hover:border-[#E60023] transition-all duration-300 group">
                            <div className="text-[#E60023] mb-3 transform group-hover:scale-110 duration-300">
                              <svg className="w-6 h-6" viewBox="0 0 24 24" fill="currentColor"><path d="M12 0C5.373 0 0 5.373 0 12c0 5.084 3.163 9.426 7.627 11.174-.105-.949-.2-2.405.042-3.441.218-.937 1.407-5.965 1.407-5.965s-.359-.719-.359-1.782c0-1.668.967-2.914 2.171-2.914 1.023 0 1.518.769 1.518 1.69 0 1.029-.655 2.568-.994 3.995-.283 1.194.599 2.169 1.777 2.169 2.133 0 3.772-2.249 3.772-5.495 0-2.873-2.064-4.882-5.012-4.882-3.414 0-5.418 2.561-5.418 5.207 0 1.031.397 2.138.893 2.738a.36.36 0 01.083.345l-.333 1.36c-.053.22-.174.267-.402.161-1.499-.698-2.436-2.889-2.436-4.649 0-3.785 2.75-7.262 7.929-7.262 4.163 0 7.398 2.967 7.398 6.931 0 4.136-2.607 7.464-6.227 7.464-1.216 0-2.359-.631-2.75-1.378l-.748 2.853c-.271 1.043-1.002 2.35-1.492 3.146C9.57 23.812 10.763 24 12 24c6.627 0 12-5.373 12-12S18.627 0 12 0z"/></svg>
                            </div>
                            <h3 className="font-bold text-[#E60023] text-base">Connect Pinterest</h3>
                          </button>
                        )}
                        <UploadZone label="Upload Ref" compact onFileSelect={(f) => handleFileUpload(f, 'inspiration')} icon={<Lightbulb size={24} />} />
                        {inspirationImages.map((img) => (
                          <div key={img.id} onClick={() => toggleInspirationSelection(img.id)} className={`relative aspect-video rounded-2xl overflow-hidden cursor-pointer transition-all duration-300 group bg-white/[0.03] ${selectedInspirationIds.includes(img.id) ? 'ring-2 ring-violet-400 ring-offset-2 ring-offset-ink' : 'border border-white/10 hover:border-violet-400/50'}`}>
                            <img src={img.url} className="w-full h-full object-cover" alt="Style Ref" />
                            <button onClick={(e) => { e.stopPropagation(); removeImage(img.id, 'inspiration'); }} className="absolute top-2 right-2 bg-black/60 backdrop-blur-sm p-1.5 rounded-full text-zinc-300 hover:text-red-400 shadow-sm opacity-100 z-10"><X size={14} /></button>
                          </div>
                        ))}
                      </div>
                    </div>
                </section>

                {/* Step 3 */}
                <section className={sectionCard}>
                    <div className={sectionHeader}>
                        <StepNumber num={3} />
                        <h2 className="text-lg sm:text-xl font-bold text-white">The Room <span className="text-cyan-300 font-semibold text-[10px] uppercase tracking-wider bg-cyan-500/10 border border-cyan-400/20 px-2 py-0.5 rounded-full ml-2">Required</span></h2>
                    </div>
                    <div className="p-6 sm:p-10 flex flex-col items-center">
                        <p className="text-zinc-400 mb-8 text-sm text-left w-full">Upload a photo of the existing room as-is that you want to design.</p>
                        <div className="w-full grid grid-cols-1 sm:grid-cols-3 gap-6">
                            <div className="flex flex-col gap-3">
                                <UploadZone label="Upload Room" compact onFileSelect={(f) => handleFileUpload(f, 'target')} icon={<Home size={24} />} />
                                {savedDesigns.length > 0 && (
                                  <button onClick={() => setIsPickingFromGallery(!isPickingFromGallery)} className={`flex items-center justify-center gap-2 py-4 rounded-2xl border text-sm font-semibold transition-all ${isPickingFromGallery ? 'bg-white/10 text-white border-white/20' : 'bg-white/[0.02] text-zinc-400 border-white/10 hover:border-violet-400/50 hover:text-white'}`}>
                                    <Library size={18} /> {isPickingFromGallery ? 'Cancel' : 'Pick Gallery'}
                                  </button>
                                )}
                            </div>
                            {isPickingFromGallery && (
                              <div className="sm:col-span-3 grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 bg-white/[0.02] rounded-2xl border border-white/10">
                                {savedDesigns.map(design => (
                                  <div key={design.id} onClick={() => handleUseGalleryDesignAsTarget(design)} className="aspect-video relative rounded-xl overflow-hidden cursor-pointer border-2 border-transparent hover:border-violet-400 group"><img src={design.url} className="w-full h-full object-cover" alt="Saved"/><div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity"><Plus className="text-white" /></div></div>
                                ))}
                              </div>
                            )}
                            {targetImages.map((img) => (
                                <div key={img.id} onClick={(e) => { const latest = getLatestGeneratedForTarget(img.id); if (latest && targetPreviewModes[img.id] === 'generated') handleAddItemFromPreview(e, latest.url, img.id); else !img.error && toggleTargetSelection(img.id); }} className={`relative aspect-video rounded-2xl overflow-hidden cursor-pointer transition-all duration-300 group ${selectedTargetIds.includes(img.id) ? 'ring-2 ring-cyan-400 ring-offset-2 ring-offset-ink' : 'border border-white/10 hover:border-cyan-400/50'}`}>
                                    <img src={getLatestGeneratedForTarget(img.id) && targetPreviewModes[img.id] === 'generated' ? getLatestGeneratedForTarget(img.id)!.url : img.url} alt="Room" className="w-full h-full object-cover" onError={() => handleImageError(img.id)} />
                                    {getLatestGeneratedForTarget(img.id) && (
                                        <div className="absolute bottom-2 right-2 z-20" onClick={(e) => toggleTargetPreviewMode(img.id, e)}>
                                            <div className="bg-black/60 backdrop-blur-sm rounded-xl p-2 shadow-md flex items-center text-[10px] font-bold text-white hover:bg-black/80">
                                                {targetPreviewModes[img.id] === 'generated' ? <><Eye size={12} className="mr-1"/> Original</> : <><Sparkles size={12} className="mr-1 text-violet-300"/> Design</>}
                                            </div>
                                        </div>
                                    )}
                                    <button onClick={(e) => { e.stopPropagation(); removeImage(img.id, 'target'); }} className="absolute top-2 right-2 bg-black/60 backdrop-blur-sm p-1.5 rounded-full text-zinc-300 hover:text-red-400 shadow-sm opacity-100 z-10"><X size={14} /></button>
                                </div>
                            ))}
                        </div>
                    </div>
                </section>

                {/* Step 4 */}
                <section className={sectionCard}>
                    <div className={sectionHeader}>
                        <StepNumber num={4} />
                        <h2 className="text-lg sm:text-xl font-bold text-white">Direction &amp; Quality <span className="text-zinc-500 font-normal text-xs sm:text-sm ml-2">(Optional)</span></h2>
                    </div>
                    <div className="p-6 sm:p-10 flex flex-col items-center">
                         <p className="text-zinc-400 mb-8 text-sm text-left w-full">Describe your vision, then pick the render quality.</p>
                         <textarea value={userInstruction} onChange={(e) => setUserInstruction(e.target.value)} placeholder="E.g., 'Modern layout, warm lighting, minimalist style'..." className="w-full max-w-2xl h-32 p-6 border border-white/10 rounded-2xl focus:outline-none focus:ring-2 focus:ring-violet-400/40 focus:border-violet-400/60 resize-none text-white placeholder-zinc-600 text-sm sm:text-base bg-white/[0.03]"></textarea>
                         <div className="w-full max-w-2xl mt-6">
                            <p className="text-xs font-semibold text-zinc-500 uppercase tracking-widest mb-3">Render Quality</p>
                            <div className="grid grid-cols-3 gap-3">
                              {QUALITY_OPTIONS.map(opt => (
                                <button key={opt.value} onClick={() => setRenderQuality(opt.value)} className={`flex flex-col items-center gap-1.5 py-4 rounded-2xl border transition-all ${renderQuality === opt.value ? 'bg-violet-500/15 border-violet-400/60 text-white shadow-[0_0_20px_rgba(124,58,237,0.2)]' : 'bg-white/[0.02] border-white/10 text-zinc-400 hover:border-white/25 hover:text-zinc-200'}`}>
                                  <span className={renderQuality === opt.value ? 'text-violet-300' : ''}>{opt.icon}</span>
                                  <span className="text-sm font-bold">{opt.label}</span>
                                  <span className="text-[10px] uppercase tracking-wider opacity-60">{opt.sub}</span>
                                </button>
                              ))}
                            </div>
                         </div>
                    </div>
                </section>
            </div>

            <div className="w-full flex flex-col items-center py-6">
                <Button onClick={handleGenerate} disabled={selectedTargetIds.length === 0 || loadingState === 'generating'} isLoading={loadingState === 'generating'} loadingText={loadingStatus} className="w-full max-w-sm text-lg py-5 rounded-2xl transform active:scale-95 transition-all">
                    <Sparkles className="w-5 h-5 mr-2" /> Generate Design
                </Button>
                <p className="text-[11px] text-zinc-600 mt-4 flex items-center gap-1.5"><ShieldCheck size={12} /> Every render is AI-verified for structural accuracy</p>
            </div>
          </div>
        )}

        {step === AppStep.RESULT && (
           <div className="w-full space-y-10 animate-fade-in flex flex-col items-center pb-20">
            <div className="flex items-center justify-between w-full max-w-4xl px-2">
                <button onClick={backToEditor} className="sm:hidden text-zinc-400 p-3 bg-white/5 rounded-full"><ChevronLeft size={24} /></button>
                <h1 className="font-display text-2xl sm:text-4xl font-bold text-white text-center flex-grow">Design Concept</h1>
                <div className="w-12 sm:hidden"></div>
            </div>

            {currentImage && (
                <div className="w-full max-w-4xl flex flex-col items-center">
                    <div className="w-full bg-white/[0.03] backdrop-blur-sm rounded-[2rem] shadow-2xl overflow-hidden border border-white/10 flex flex-col items-center">
                        {currentTargetImage ? (
                          <CompareSlider original={currentTargetImage.url} generated={currentImage.url} />
                        ) : (
                          <div className="relative w-full aspect-[4/3] sm:aspect-video bg-black flex items-center justify-center overflow-hidden">
                            <img src={currentImage.url} alt="Generated" className="w-full h-full object-contain" />
                          </div>
                        )}
                        <div className="w-full p-6 sm:p-8 flex flex-col sm:flex-row gap-4 items-center justify-center border-t border-white/5">
                             <Button onClick={() => handleSaveDesign(currentImage)} variant="secondary" className={`w-full sm:w-auto px-10 rounded-2xl ${isSaved(currentImage.id) ? 'bg-emerald-500/15 border-emerald-400/30 text-emerald-300 hover:bg-emerald-500/20' : ''}`}>
                                {isSaved(currentImage.id) ? <CheckCircle size={18} className="mr-2"/> : <Heart size={18} className="mr-2"/>} {isSaved(currentImage.id) ? 'Saved' : 'Save Design'}
                             </Button>
                             <Button onClick={() => handleDownload(currentImage.url, `design.png`)} className="w-full sm:w-auto px-10 py-3 rounded-2xl"><Download size={18} className="mr-2"/> Download {currentImage.quality || 'HD'}</Button>
                        </div>
                    </div>

                    <div className="w-full mt-10 p-6 sm:p-10 bg-white/[0.03] backdrop-blur-sm rounded-[2rem] border border-white/10 space-y-6 flex flex-col items-center">
                        <div className="w-full flex justify-between items-center max-w-2xl">
                            <h3 className="font-bold text-white flex items-center"><PenTool className="w-5 h-5 mr-2 text-violet-300"/> Refine Concept</h3>
                            {roomHistory.length > 1 && (
                                <div className="flex items-center space-x-2 bg-white/[0.03] rounded-xl p-1.5 border border-white/10">
                                    <button onClick={handleUndo} disabled={currentHistoryIndex === 0} className="p-2 rounded-lg hover:bg-white/10 text-zinc-300 disabled:opacity-20"><RotateCcw size={16}/></button>
                                    <span className="text-xs font-bold text-zinc-400 w-10 text-center">{currentHistoryIndex + 1}/{roomHistory.length}</span>
                                    <button onClick={handleRedo} disabled={currentHistoryIndex === roomHistory.length - 1} className="p-2 rounded-lg hover:bg-white/10 text-zinc-300 disabled:opacity-20"><RotateCw size={16}/></button>
                                </div>
                            )}
                        </div>
                        <div className="w-full max-w-2xl flex flex-col sm:flex-row gap-4">
                             <input type="text" value={revisionInstruction} onChange={(e) => setRevisionInstruction(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && handleRevision()} placeholder="E.g., 'Add more lighting', 'Lighter rugs'..." className="flex-grow px-6 py-4 border border-white/10 rounded-2xl focus:outline-none focus:ring-2 focus:ring-violet-400/40 focus:border-violet-400/60 text-sm sm:text-base bg-white/[0.03] text-white placeholder-zinc-600"/>
                             <Button onClick={handleRevision} disabled={!revisionInstruction.trim() || loadingState === 'generating'} isLoading={loadingState === 'generating'} variant="secondary" className="px-8 py-4 rounded-2xl"><RefreshCw size={18}/></Button>
                        </div>
                    </div>
                </div>
            )}
            <Button onClick={startNewRoom} variant="outline" className="w-full max-w-sm py-5 rounded-2xl border text-lg font-bold">Start New Project</Button>
           </div>
        )}

        {step === AppStep.GALLERY && (
             <div className="w-full animate-fade-in flex flex-col items-center">
                <div className="w-full flex flex-col sm:flex-row items-center justify-between mb-12 gap-6 max-w-5xl">
                     <h1 className="font-display text-4xl sm:text-5xl font-bold text-white">Saved Designs</h1>
                     <Button variant="primary" onClick={startNewRoom} className="rounded-2xl px-8"><Plus className="w-5 h-5 mr-2" /> New Design</Button>
                </div>
                {savedDesigns.length === 0 ? (
                    <div className="w-full text-center py-24 bg-white/[0.02] rounded-[3rem] border-2 border-dashed border-white/10 flex flex-col items-center max-w-4xl">
                        <Sparkles size={48} className="text-zinc-700 mb-6" />
                        <h3 className="text-2xl font-bold text-white mb-2">Empty Gallery</h3>
                        <p className="text-zinc-500 mb-10">Start designing your first room to see it here.</p>
                        <Button onClick={startNewRoom} className="px-10 rounded-2xl">Create Design</Button>
                    </div>
                ) : (
                    <div className="w-full grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8 max-w-6xl">
                        {savedDesigns.map(design => (
                            <div key={design.id} className="bg-white/[0.03] backdrop-blur-sm rounded-[1.5rem] border border-white/10 overflow-hidden group hover:border-violet-400/40 hover:shadow-[0_0_40px_rgba(124,58,237,0.15)] transition-all duration-500 transform hover:-translate-y-2">
                                <img src={design.url} alt="Saved" className="aspect-video w-full h-full object-cover cursor-pointer" onClick={() => { setGeneratedImages([design]); setViewingImageId(design.id); setStep(AppStep.RESULT); }} />
                                <div className="p-6 flex justify-between items-center">
                                    <div className="flex flex-col">
                                        <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest">{new Date(design.timestamp).toLocaleDateString()}</span>
                                        <p className="text-sm font-bold text-white truncate max-w-[150px]">{design.instruction || 'Untitled Project'}</p>
                                    </div>
                                    <button onClick={(e) => { e.stopPropagation(); handleDeleteDesign(design.id, e); }} className="p-3 bg-white/[0.03] text-zinc-500 hover:text-red-400 hover:bg-red-500/10 rounded-xl transition-colors"><Trash2 size={18} /></button>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
             </div>
        )}

        {step === AppStep.PRIVACY && (
          <div className="w-full max-w-3xl animate-fade-in bg-white/[0.03] backdrop-blur-sm p-8 sm:p-12 rounded-[2rem] border border-white/10">
             <div className="flex items-center gap-3 mb-8 text-white">
                <ShieldCheck size={32} className="text-violet-300" />
                <h1 className="font-display text-3xl sm:text-4xl font-bold">Privacy Policy</h1>
             </div>
             <p className="text-zinc-500 text-sm mb-10">Effective Date: February 3, 2026</p>

             <div className="space-y-10 text-zinc-400 leading-relaxed text-sm sm:text-base">
                <section>
                   <h2 className="text-lg font-bold text-white mb-4">Introduction</h2>
                   <p>RoomGen ("we," "our," or "us") values your privacy. This Privacy Policy explains how we collect, use, and protect your personal information when you use our website and services available at https://roomgen.app (the "Service").</p>
                </section>
                <section>
                   <h2 className="text-lg font-bold text-white mb-4">Information We Collect</h2>
                   <ul className="list-disc pl-5 space-y-2">
                      <li><strong className="text-zinc-200">User-provided data:</strong> Photos, room images, and other files you upload to generate interior design visualizations.</li>
                      <li><strong className="text-zinc-200">Account information:</strong> Email addresses, names, and related identifiers if you register for an account.</li>
                      <li><strong className="text-zinc-200">Usage information:</strong> Analytics data such as device type, browser, and interaction logs to improve our Service.</li>
                      <li><strong className="text-zinc-200">Cookies and tracking:</strong> We use cookies and similar technologies for analytical and performance purposes.</li>
                   </ul>
                </section>
                <section>
                   <h2 className="text-lg font-bold text-white mb-4">How We Use Your Information</h2>
                   <p>We process user data solely to provide and improve our Service, specifically:</p>
                   <ul className="list-disc pl-5 mt-4 space-y-2">
                      <li>To generate AI-powered room design visualizations.</li>
                      <li>To maintain and improve platform functionality, site performance, and security.</li>
                      <li>To communicate with you regarding updates or support inquiries.</li>
                   </ul>
                </section>
                <section>
                   <h2 className="text-lg font-bold text-white mb-4">Image Processing</h2>
                   <p>Uploaded images are securely processed via Google AI Studio and Google Cloud Run infrastructure. Images are used only to create your requested visualizations and are not stored permanently, sold, or shared with unaffiliated third parties.</p>
                </section>
                <section>
                   <h2 className="text-lg font-bold text-white mb-4">Data Sharing</h2>
                   <p>We do not sell or rent your personal data. Data may be shared only with:</p>
                   <ul className="list-disc pl-5 mt-4 space-y-2">
                      <li>Google Cloud services for processing and hosting; or</li>
                      <li>Legal or regulatory authorities if required by law.</li>
                   </ul>
                </section>
                <section>
                   <h2 className="text-lg font-bold text-white mb-4">Data Retention</h2>
                   <p>We retain personal data only as long as necessary to fulfill the purposes outlined in this Policy or as required by law. Uploaded images may be automatically deleted following the completion of the visualization process.</p>
                </section>
                <section>
                   <h2 className="text-lg font-bold text-white mb-4">GDPR and CCPA Rights</h2>
                   <p>Depending on your location, you may have the right to:</p>
                   <ul className="list-disc pl-5 mt-4 space-y-2">
                      <li>Access a copy of your data.</li>
                      <li>Request deletion of your data.</li>
                      <li>Correct inaccurate information.</li>
                      <li>Object to data processing.</li>
                   </ul>
                   <p className="mt-4">You can submit requests by contacting us at <strong className="text-zinc-200">contact@roomgen.app</strong>.</p>
                </section>
                <section>
                   <h2 className="text-lg font-bold text-white mb-4">Cookies</h2>
                   <p>Our website uses cookies to collect analytics and usage statistics. You may disable cookies through your browser settings, but doing so may affect site performance. We may use cookies and tracking pixels to measure the effectiveness of our Google Ads campaigns.</p>
                </section>
                <section>
                   <h2 className="text-lg font-bold text-white mb-4">Security</h2>
                   <p>We employ commercially reasonable safeguards to protect your information from unauthorized access, disclosure, or misuse.</p>
                </section>
                <section>
                   <h2 className="text-lg font-bold text-white mb-4">Changes to This Privacy Policy</h2>
                   <p>We may update this Privacy Policy periodically. Any changes will be reflected on this page with an updated effective date.</p>
                </section>
                <section>
                   <h2 className="text-lg font-bold text-white mb-4">Contact</h2>
                   <p>If you have any questions about this Privacy Policy, please contact us at:</p>
                   <p className="mt-2">Email: <strong className="text-zinc-200">contact@roomgen.app</strong></p>
                   <p>Website: <strong className="text-zinc-200">https://roomgen.app</strong></p>
                </section>
             </div>
             <div className="mt-12 pt-8 border-t border-white/5 flex justify-center">
                <Button onClick={backToEditor} variant="primary" className="px-10 rounded-2xl">Return to Editor</Button>
             </div>
          </div>
        )}

        {step === AppStep.TERMS && (
          <div className="w-full max-w-3xl animate-fade-in bg-white/[0.03] backdrop-blur-sm p-8 sm:p-12 rounded-[2rem] border border-white/10">
             <div className="flex items-center gap-3 mb-8 text-white">
                <FileText size={32} className="text-violet-300" />
                <h1 className="font-display text-3xl sm:text-4xl font-bold">Terms of Service</h1>
             </div>
             <p className="text-zinc-500 text-sm mb-10">Effective Date: February 3, 2026</p>

             <div className="space-y-10 text-zinc-400 leading-relaxed text-sm sm:text-base">
                <section>
                   <h2 className="text-lg font-bold text-white mb-4">Acceptance of Terms</h2>
                   <p>By accessing or using RoomGen ("the Service"), you agree to these Terms of Service ("Terms"). If you do not agree, you may not use the Service.</p>
                </section>
                <section>
                   <h2 className="text-lg font-bold text-white mb-4">Service Description</h2>
                   <p>RoomGen allows users to upload photos of interior spaces to generate AI-powered design visualizations. The generated designs are for inspirational purposes only and should not be relied upon for structural, architectural, or safety-related decisions.</p>
                </section>
                <section>
                   <h2 className="text-lg font-bold text-white mb-4">User Responsibilities</h2>
                   <p>By using RoomGen, you agree to the following:</p>
                   <ul className="list-disc pl-5 mt-4 space-y-2">
                      <li>You own all rights to any photos or content you upload, or you have obtained appropriate permissions from the lawful owner.</li>
                      <li>You grant RoomGen a limited, non-exclusive, and temporary license to process the uploaded content solely for the purpose of generating design visualizations.</li>
                      <li>You will not upload illegal, infringing, or objectionable content.</li>
                      <li>Users must be at least 18 years of age to use the Service.</li>
                   </ul>
                </section>
                <section>
                   <h2 className="text-lg font-bold text-white mb-4">Intellectual Property</h2>
                   <p>All rights, title, and interest in the RoomGen platform, including underlying software, AI models, and visual design elements, remain the property of RoomGen. User-generated visualizations belong to the respective users.</p>
                </section>
                <section>
                   <h2 className="text-lg font-bold text-white mb-4">Disclaimers and Limitation of Liability</h2>
                   <ul className="list-disc pl-5 space-y-2">
                      <li>The Service and generated designs are provided "as is" and for inspirational purposes only.</li>
                      <li>RoomGen makes no warranties as to the accuracy, realism, or structural viability of generated designs.</li>
                      <li>RoomGen shall not be liable for any damages or losses resulting from reliance on generated visualizations or use of the Service.</li>
                   </ul>
                </section>
                <section>
                   <h2 className="text-lg font-bold text-white mb-4">Data Processing and Privacy</h2>
                   <p>Uploaded photos are processed using Google AI Studio and Google Cloud Run for visualization purposes only. RoomGen does not sell, market, or share data with third parties unrelated to Service delivery.</p>
                </section>
                <section>
                   <h2 className="text-lg font-bold text-white mb-4">Termination</h2>
                   <p>RoomGen reserves the right to suspend or terminate your access to the Service if you violate these Terms or engage in prohibited conduct.</p>
                </section>
                <section>
                   <h2 className="text-lg font-bold text-white mb-4">Governing Law</h2>
                   <p>These Terms are governed by and construed in accordance with the laws of the State of Texas, United States, without regard to its conflict-of-law provisions.</p>
                </section>
                <section>
                   <h2 className="text-lg font-bold text-white mb-4">Modifications to Terms</h2>
                   <p>RoomGen may revise these Terms periodically. Updates take effect upon posting to this page, and your continued use constitutes acceptance of any revisions.</p>
                </section>
                <section>
                   <h2 className="text-lg font-bold text-white mb-4">Contact Information</h2>
                   <p>For questions about these Terms or the Service, please contact:</p>
                   <p className="mt-2">Email: <strong className="text-zinc-200">contact@roomgen.app</strong></p>
                   <p>Website: <strong className="text-zinc-200">https://roomgen.app</strong></p>
                </section>
             </div>
             <div className="mt-12 pt-8 border-t border-white/5 flex justify-center">
                <Button onClick={backToEditor} variant="primary" className="px-10 rounded-2xl">Return to Editor</Button>
             </div>
          </div>
        )}
      </main>
      {renderFooter()}
    </div>
  );
};

export default App;
