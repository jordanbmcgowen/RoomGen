import React, { useState, useEffect } from 'react';
import { UploadedImage, GeneratedImage, AppStep, LoadingState } from './types';
import { Button } from './components/Button';
import { UploadZone } from './components/UploadZone';
import { generateRoomDesign } from './services/geminiService';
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
  type GoogleAlbum,
  type GooglePhoto,
  isGooglePhotosConnected,
  startGooglePhotosOAuth,
  setGooglePhotosToken,
  clearGooglePhotosToken,
  fetchGoogleAlbums,
  fetchAlbumPhotos,
  fetchRecentPhotos,
} from './services/googlePhotosService';
import { 
  Home, 
  Armchair, 
  Sparkles, 
  ChevronLeft,
  AlertCircle,
  X,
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
  ShieldCheck
} from 'lucide-react';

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

  const [googlePhotosConnected, setGooglePhotosConnected] = useState(() => isGooglePhotosConnected());
  const [googleAlbums, setGoogleAlbums] = useState<GoogleAlbum[]>([]);
  const [googleAlbumPhotos, setGoogleAlbumPhotos] = useState<GooglePhoto[]>([]);
  const [googleRecentPhotos, setGoogleRecentPhotos] = useState<GooglePhoto[]>([]);
  const [selectedGoogleAlbumId, setSelectedGoogleAlbumId] = useState<string | null>(null);
  const [selectedGoogleAlbumTitle, setSelectedGoogleAlbumTitle] = useState('');
  const [isLoadingAlbums, setIsLoadingAlbums] = useState(false);
  const [isLoadingGooglePhotos, setIsLoadingGooglePhotos] = useState(false);
  const [isLoadingRecentPhotos, setIsLoadingRecentPhotos] = useState(false);
  const [googlePhotoTab, setGooglePhotoTab] = useState<'albums' | 'recent'>('recent');
  const [googleSectionError, setGoogleSectionError] = useState<string | null>(null);
  const GOOGLE_CLIENT_ID = '833555524754-ahk1olah766e8kgnhda223m7675iiskl.apps.googleusercontent.com';

  const [targetPreviewModes, setTargetPreviewModes] = useState<Record<string, 'original' | 'generated'>>({});
  const [isPickingFromGallery, setIsPickingFromGallery] = useState(false);

  const [generatedImages, setGeneratedImages] = useState<GeneratedImage[]>([]);
  const [viewingImageId, setViewingImageId] = useState<string | null>(null);
  const [isComparing, setIsComparing] = useState(false);
  
  const [distributeItems] = useState<boolean>(true);
  
  const [savedDesigns, setSavedDesigns] = useState<GeneratedImage[]>(() => {
    try {
      const saved = localStorage.getItem('room_gen_saved_designs');
      return saved ? JSON.parse(saved) : [];
    } catch (e) {
      return [];
    }
  });
  
  const [userInstruction, setUserInstruction] = useState('');
  const [revisionInstruction, setRevisionInstruction] = useState('');

  // Analytics: Track Step Changes
  useEffect(() => {
    trackEvent('page_view', { page_title: step });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [step]);

  // Persist Gallery
  useEffect(() => {
    try {
      localStorage.setItem('room_gen_saved_designs', JSON.stringify(savedDesigns));
    } catch (e) {}
  }, [savedDesigns]);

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

  const handleConnectGooglePhotos = async () => {
    try {
      setErrorMsg(null);
      setGoogleSectionError(null);
      const result = await startGooglePhotosOAuth(GOOGLE_CLIENT_ID);
      setGooglePhotosToken(result.access_token, result.expires_in);
      setGooglePhotosConnected(true);
      setGooglePhotoTab('recent');
      setIsLoadingRecentPhotos(true);
      try {
        const recentsData = await fetchRecentPhotos();
        setGoogleRecentPhotos(recentsData.items);
      } catch (e: any) { setGoogleSectionError(e.message); }
      finally { setIsLoadingRecentPhotos(false); }
      trackEvent('google_photos_oauth_connect');
    } catch (e: any) { setErrorMsg(e.message || 'Failed to connect to Google Photos.'); }
  };

  const handleDisconnectGooglePhotos = () => {
    clearGooglePhotosToken();
    setGooglePhotosConnected(false);
    setGoogleAlbums([]);
    setGoogleAlbumPhotos([]);
    setGoogleRecentPhotos([]);
    setSelectedGoogleAlbumId(null);
    setSelectedGoogleAlbumTitle('');
    setGoogleSectionError(null);
    trackEvent('google_photos_oauth_disconnect');
  };

  const handleLoadGoogleAlbums = async () => {
    setIsLoadingAlbums(true);
    setGoogleSectionError(null);
    try {
      const albumsData = await fetchGoogleAlbums();
      setGoogleAlbums(albumsData.items);
    } catch (e: any) {
      if (e.message.includes('expired') || e.message.includes('reconnect')) setGooglePhotosConnected(false);
      setGoogleSectionError(e.message);
    } finally { setIsLoadingAlbums(false); }
  };

  const handleLoadRecentPhotos = async () => {
    setIsLoadingRecentPhotos(true);
    setGoogleSectionError(null);
    try {
      const recentsData = await fetchRecentPhotos();
      setGoogleRecentPhotos(recentsData.items);
    } catch (e: any) {
      if (e.message.includes('expired') || e.message.includes('reconnect')) setGooglePhotosConnected(false);
      setGoogleSectionError(e.message);
    } finally { setIsLoadingRecentPhotos(false); }
  };

  const handleSelectGoogleAlbum = async (albumId: string, albumTitle: string) => {
    setSelectedGoogleAlbumId(albumId);
    setSelectedGoogleAlbumTitle(albumTitle);
    setIsLoadingGooglePhotos(true);
    setGoogleAlbumPhotos([]);
    setErrorMsg(null);
    try {
      const photosData = await fetchAlbumPhotos(albumId);
      setGoogleAlbumPhotos(photosData.items);
    } catch (e: any) {
      if (e.message.includes('expired') || e.message.includes('reconnect')) setGooglePhotosConnected(false);
      setErrorMsg(e.message);
    } finally { setIsLoadingGooglePhotos(false); }
  };

  const handleBackToGoogleAlbums = () => {
    setSelectedGoogleAlbumId(null);
    setSelectedGoogleAlbumTitle('');
    setGoogleAlbumPhotos([]);
  };

  const handleAddGooglePhoto = (photo: GooglePhoto) => {
    const imageUrl = `${photo.baseUrl}=w1200`;
    if (inspirationImages.some((img) => img.url === imageUrl)) return;
    const newInspiration: UploadedImage = {
      id: `google-photo-${photo.id}`,
      url: imageUrl,
      type: 'inspiration',
      origin: 'search',
      description: photo.filename,
    };
    setInspirationImages((prev) => [...prev, newInspiration]);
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
             });
             return { url: generatedUrl, targetId: targetId, usedSourceIds: roomSourceImages.map(img => img.id), usedInspirationIds: activeInspirationImages.map(img => img.id) };
        });
        const results = await Promise.all(generatePromises);
        const newResults: GeneratedImage[] = results.map(res => ({
            id: Math.random().toString(36).substr(2, 9),
            url: res.url,
            sourceId: res.usedSourceIds[0] || 'none',
            targetId: res.targetId,
            timestamp: Date.now(),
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
        const generatedDataUrl = await generateRoomDesign(baseImageFile, activeSourceImages, activeInspirationImages, fullInstruction, (status) => setLoadingStatus(status));
        const newResult: GeneratedImage = {
            id: Math.random().toString(36).substr(2, 9),
            url: generatedDataUrl,
            sourceId: activeSourceImages[0]?.id || 'none',
            targetId: currentViewedImage.targetId,
            timestamp: Date.now(),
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
    <header className="relative z-50 bg-white/90 backdrop-blur-md border-b border-stone-200 w-full overflow-hidden">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16 sm:h-20">
          <div className="flex items-center cursor-pointer group" onClick={() => setStep(AppStep.INPUT)}>
            <div className="relative w-10 h-10 sm:w-11 sm:h-11 mr-3 transition-transform duration-300 group-hover:scale-105">
               <svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-full shadow-lg rounded-2xl">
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
                      <stop stopColor="#6EE7B7" /> {/* Teal 300 */}
                      <stop offset="0.5" stopColor="#3B82F6" /> {/* Blue 500 */}
                      <stop offset="1" stopColor="#A855F7" /> {/* Purple 500 */}
                    </linearGradient>
                  </defs>
               </svg>
            </div>
            <span className="font-bold text-navy text-2xl sm:text-3xl tracking-tight transition-transform duration-300 group-hover:scale-105">
              Room<span className="ml-0.5">Gen</span>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => setStep(AppStep.GALLERY)} className={`flex items-center px-4 py-2 rounded-full text-sm font-medium transition-colors ${step === AppStep.GALLERY ? 'bg-navy text-white' : 'text-stone-500 hover:bg-stone-100 hover:text-navy'}`}>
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
    <footer className="w-full py-12 px-6 border-t border-stone-100 mt-auto bg-stone-50/30">
      <div className="max-w-5xl mx-auto flex flex-col items-center gap-6">
        <div className="flex flex-wrap justify-center gap-x-8 gap-y-4 text-xs font-medium text-stone-400">
          <button onClick={() => setStep(AppStep.PRIVACY)} className="hover:text-navy transition-colors flex items-center gap-1.5">
            <ShieldCheck size={14} /> Privacy Policy
          </button>
          <button onClick={() => setStep(AppStep.TERMS)} className="hover:text-navy transition-colors flex items-center gap-1.5">
            <FileText size={14} /> Terms of Service
          </button>
        </div>
        <div className="flex flex-col items-center text-center">
          <span className="font-bold text-navy text-lg tracking-tight mb-2">RoomGen</span>
          <p className="text-[10px] text-stone-400 uppercase tracking-[0.2em]">© 2026 RoomGen. All rights reserved.</p>
        </div>
      </div>
    </footer>
  );

  const StepNumber = ({ num }: { num: number }) => (
    <div className="flex-shrink-0 w-8 h-8 rounded-full bg-navy text-white flex items-center justify-center font-bold text-sm mr-3 shadow-md">{num}</div>
  );

  if (checkingKey) return <div className="min-h-screen flex items-center justify-center bg-white"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-navy"></div></div>;

  if (!hasApiKey) {
      return (
        <div className="min-h-screen bg-white flex flex-col items-center justify-center p-6 text-center">
            <div className="max-w-md w-full">
                <h2 className="text-5xl sm:text-6xl font-bold tracking-tight text-navy mb-4">RoomGen</h2>
                <p className="text-stone-500 mb-12">AI-Powered Interior Design</p>
                <div className="bg-white p-8 sm:p-10 rounded-3xl border border-stone-100 shadow-xl space-y-8">
                    <div className="bg-stone-50 p-6 rounded-2xl border border-stone-200 flex flex-col items-center">
                        <Lock className="h-8 w-8 text-navy mb-4" />
                        <h3 className="font-bold text-navy mb-2">Premium Access</h3>
                        <p className="text-sm text-stone-600">Connect your Google account to access advanced generative models. Requires a paid billing project (ai.google.dev/gemini-api/docs/billing).</p>
                    </div>
                    <Button onClick={handleConnectApiKey} className="w-full py-4 text-base bg-navy">Connect Account</Button>
                </div>
            </div>
        </div>
      );
  }

  return (
    <div className="min-h-screen bg-white flex flex-col font-sans text-black w-full overflow-x-hidden">
      {renderHeader()}
      <main className="flex-grow w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 overflow-x-hidden flex flex-col items-center">
        {errorMsg && (
          <div className="w-full mb-8 p-4 bg-red-50 border border-red-200 rounded-2xl text-red-800 flex items-center animate-fade-in shadow-sm">
            <AlertCircle className="w-5 h-5 mr-3 flex-shrink-0" />
            <span className="text-sm sm:text-base">{errorMsg}</span>
          </div>
        )}

        {step === AppStep.INPUT && (
          <div className="w-full space-y-10 sm:space-y-16 animate-fade-in flex flex-col items-center">
            <div className="text-center px-4 max-w-2xl">
              <h1 className="text-3xl sm:text-5xl md:text-6xl font-bold mb-6 tracking-tight bg-gradient-to-r from-black via-[#311b92] to-[#050a10] bg-clip-text text-transparent pb-1">
                Design your room
              </h1>
              <p className="text-stone-500 text-sm sm:text-lg leading-relaxed">
                Upload furniture and a photo of your room. RoomGen will seamlessly blend them together using AI.
              </p>
            </div>

            <div className="w-full space-y-8">
                {/* Step 1 */}
                <section className="w-full bg-white rounded-3xl shadow-sm border border-stone-200 overflow-hidden">
                    <div className="p-6 border-b border-stone-100 flex items-center">
                        <StepNumber num={1} />
                        <h2 className="text-lg sm:text-xl font-bold text-navy">Your Items <span className="text-stone-400 font-normal text-xs sm:text-sm ml-2">(Optional)</span></h2>
                    </div>
                    <div className="p-6 sm:p-10 flex flex-col items-center">
                        <p className="text-stone-500 mb-8 text-sm text-left w-full">Upload photos of furniture, art, or decor you want to include.</p>
                        <div className="w-full grid grid-cols-1 sm:grid-cols-3 gap-6">
                            <UploadZone label="Upload Item" compact onFileSelect={(f) => handleFileUpload(f, 'source')} icon={<Armchair size={24} />} />
                            {sourceImages.map((img) => (
                                <div key={img.id} onClick={() => toggleSourceSelection(img.id)} className={`relative aspect-video rounded-2xl overflow-hidden cursor-pointer transition-all duration-300 group bg-stone-50 ${selectedSourceIds.includes(img.id) ? 'ring-4 ring-gold ring-offset-2' : 'border border-stone-200 hover:border-gold'}`}>
                                    <img src={img.url} className="w-full h-full object-cover" alt="Item" />
                                    <button onClick={(e) => { e.stopPropagation(); removeImage(img.id, 'source'); }} className="absolute top-2 right-2 bg-white/90 p-1.5 rounded-full text-stone-600 hover:text-red-600 shadow-sm opacity-100 z-10"><X size={14} /></button>
                                </div>
                            ))}
                        </div>
                    </div>
                </section>

                {/* Step 2 */}
                <section className="w-full bg-white rounded-3xl shadow-sm border border-stone-200 overflow-hidden">
                    <div className="p-6 border-b border-stone-100 flex items-center">
                      <StepNumber num={2} />
                      <h2 className="text-lg sm:text-xl font-bold text-navy">Style Refs <span className="text-stone-400 font-normal text-xs sm:text-sm ml-2">(Optional)</span></h2>
                    </div>
                    <div className="p-6 sm:p-10 flex flex-col items-center">
                      <p className="text-stone-500 mb-8 text-sm text-left w-full">Upload style images or connect your Pinterest account to browse your boards and pins.</p>
                      {pinterestConnected && (
                        <div className="w-full mb-6">
                          <div className="space-y-4">
                            <div className="flex items-center justify-between bg-green-50 border border-green-200 rounded-2xl px-5 py-3">
                              <div className="flex items-center gap-2 text-green-700 text-sm font-semibold"><CheckCircle size={16} /> Pinterest Connected</div>
                              <button onClick={handleDisconnectPinterest} className="text-xs text-stone-400 hover:text-red-500 font-medium">Disconnect</button>
                            </div>
                            {!selectedBoardId ? (
                              <div>
                                <div className="flex items-center justify-between mb-3">
                                  <p className="text-sm font-semibold text-navy">Your Boards</p>
                                  <button onClick={handleLoadBoards} disabled={isLoadingBoards} className="text-xs text-navy hover:underline font-medium">{isLoadingBoards ? 'Loading...' : 'Refresh'}</button>
                                </div>
                                {isLoadingBoards ? (
                                  <div className="flex justify-center py-8"><div className="animate-spin rounded-full h-6 w-6 border-b-2 border-navy"></div></div>
                                ) : pinterestBoards.length === 0 ? (
                                  <div className="text-center py-8 bg-stone-50 rounded-xl border border-stone-200">
                                    <p className="text-stone-400 text-sm mb-3">No boards loaded yet.</p>
                                    <button onClick={handleLoadBoards} className="text-sm text-navy font-semibold hover:underline">Load My Boards</button>
                                  </div>
                                ) : (
                                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 max-h-80 overflow-y-auto p-1">
                                    {pinterestBoards.map((board) => (
                                      <button key={board.id} onClick={() => handleSelectBoard(board.id, board.name)} className="flex flex-col items-start p-3 bg-stone-50 hover:bg-stone-100 border border-stone-200 hover:border-navy rounded-xl text-left transition-all group">
                                        <span className="text-sm font-semibold text-navy group-hover:text-black truncate w-full">{board.name}</span>
                                        <span className="text-[10px] text-stone-400 mt-1">{board.pin_count} pins</span>
                                      </button>
                                    ))}
                                  </div>
                                )}
                              </div>
                            ) : (
                              <div>
                                <div className="flex items-center gap-2 mb-3">
                                  <button onClick={handleBackToBoards} className="text-navy hover:text-black p-1"><ChevronLeft size={18} /></button>
                                  <p className="text-sm font-semibold text-navy">{selectedBoardName}</p>
                                </div>
                                {isLoadingPins ? (
                                  <div className="flex justify-center py-8"><div className="animate-spin rounded-full h-6 w-6 border-b-2 border-navy"></div></div>
                                ) : pinterestBoardPins.length === 0 ? (
                                  <p className="text-center py-8 text-stone-400 text-sm">No pins found in this board.</p>
                                ) : (
                                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 max-h-80 overflow-y-auto p-1">
                                    {pinterestBoardPins.map((pin) => {
                                      const isAdded = inspirationImages.some((img) => img.url === pin.imageUrl);
                                      return (
                                        <div key={pin.id} className="relative rounded-xl overflow-hidden border border-stone-200 bg-white group">
                                          <img src={pin.imageUrl} alt={pin.title} className="w-full aspect-square object-cover" />
                                          <button onClick={() => handleAddBoardPin(pin)} disabled={isAdded} className={`absolute bottom-2 right-2 px-2 py-1 text-xs rounded-lg font-semibold shadow ${isAdded ? 'bg-stone-200 text-stone-600 cursor-default' : 'bg-navy text-white hover:bg-black'}`}>{isAdded ? 'Added' : 'Add'}</button>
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
                      {googlePhotosConnected && (
                        <div className="w-full mb-6">
                          <div className="space-y-4">
                            <div className="flex items-center justify-between bg-blue-50 border border-blue-200 rounded-2xl px-5 py-3">
                              <div className="flex items-center gap-2 text-blue-700 text-sm font-semibold"><CheckCircle size={16} /> Google Photos Connected</div>
                              <button onClick={handleDisconnectGooglePhotos} className="text-xs text-stone-400 hover:text-red-500 font-medium">Disconnect</button>
                            </div>
                            {googleSectionError && (
                              <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-xl text-red-700 text-xs">
                                <AlertCircle size={14} className="flex-shrink-0" />
                                <span>{googleSectionError}</span>
                              </div>
                            )}
                            {/* Tab bar */}
                            <div className="flex gap-2">
                              <button onClick={() => { setGooglePhotoTab('recent'); if (googleRecentPhotos.length === 0) handleLoadRecentPhotos(); }} className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all ${googlePhotoTab === 'recent' ? 'bg-navy text-white' : 'bg-stone-100 text-stone-500 hover:bg-stone-200'}`}>Recent Photos</button>
                              <button onClick={() => { setGooglePhotoTab('albums'); if (googleAlbums.length === 0) handleLoadGoogleAlbums(); }} className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all ${googlePhotoTab === 'albums' ? 'bg-navy text-white' : 'bg-stone-100 text-stone-500 hover:bg-stone-200'}`}>Albums</button>
                            </div>
                            {googlePhotoTab === 'recent' && (
                              <div>
                                <div className="flex items-center justify-between mb-3">
                                  <p className="text-sm font-semibold text-navy">Recent Photos</p>
                                  <button onClick={handleLoadRecentPhotos} disabled={isLoadingRecentPhotos} className="text-xs text-navy hover:underline font-medium">{isLoadingRecentPhotos ? 'Loading...' : 'Refresh'}</button>
                                </div>
                                {isLoadingRecentPhotos ? (
                                  <div className="flex justify-center py-8"><div className="animate-spin rounded-full h-6 w-6 border-b-2 border-navy"></div></div>
                                ) : googleRecentPhotos.length === 0 ? (
                                  <div className="text-center py-8 bg-stone-50 rounded-xl border border-stone-200">
                                    <p className="text-stone-400 text-sm mb-3">No photos found.</p>
                                    <button onClick={handleLoadRecentPhotos} className="text-sm text-navy font-semibold hover:underline">Load Photos</button>
                                  </div>
                                ) : (
                                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 max-h-80 overflow-y-auto p-1">
                                    {googleRecentPhotos.map((photo) => {
                                      const imageUrl = `${photo.baseUrl}=w1200`;
                                      const isAdded = inspirationImages.some((img) => img.url === imageUrl);
                                      return (
                                        <div key={photo.id} className="relative rounded-xl overflow-hidden border border-stone-200 bg-white group">
                                          <img src={`${photo.baseUrl}=w400-h400-c`} alt={photo.filename} className="w-full aspect-square object-cover" />
                                          <button onClick={() => handleAddGooglePhoto(photo)} disabled={isAdded} className={`absolute bottom-2 right-2 px-2 py-1 text-xs rounded-lg font-semibold shadow ${isAdded ? 'bg-stone-200 text-stone-600 cursor-default' : 'bg-navy text-white hover:bg-black'}`}>{isAdded ? 'Added' : 'Add'}</button>
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            )}
                            {googlePhotoTab === 'albums' && (
                              !selectedGoogleAlbumId ? (
                                <div>
                                  <div className="flex items-center justify-between mb-3">
                                    <p className="text-sm font-semibold text-navy">Your Albums</p>
                                    <button onClick={handleLoadGoogleAlbums} disabled={isLoadingAlbums} className="text-xs text-navy hover:underline font-medium">{isLoadingAlbums ? 'Loading...' : 'Refresh'}</button>
                                  </div>
                                  {isLoadingAlbums ? (
                                    <div className="flex justify-center py-8"><div className="animate-spin rounded-full h-6 w-6 border-b-2 border-navy"></div></div>
                                  ) : googleAlbums.length === 0 ? (
                                    <div className="text-center py-8 bg-stone-50 rounded-xl border border-stone-200">
                                      <p className="text-stone-400 text-sm mb-3">No albums found. Albums must be manually created in Google Photos.</p>
                                      <button onClick={handleLoadGoogleAlbums} className="text-sm text-navy font-semibold hover:underline">Retry</button>
                                    </div>
                                  ) : (
                                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 max-h-80 overflow-y-auto p-1">
                                      {googleAlbums.map((album) => (
                                        <button key={album.id} onClick={() => handleSelectGoogleAlbum(album.id, album.title)} className="flex flex-col items-start p-3 bg-stone-50 hover:bg-stone-100 border border-stone-200 hover:border-navy rounded-xl text-left transition-all group">
                                          <span className="text-sm font-semibold text-navy group-hover:text-black truncate w-full">{album.title}</span>
                                          <span className="text-[10px] text-stone-400 mt-1">{album.mediaItemsCount} photos</span>
                                        </button>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <div>
                                  <div className="flex items-center gap-2 mb-3">
                                    <button onClick={handleBackToGoogleAlbums} className="text-navy hover:text-black p-1"><ChevronLeft size={18} /></button>
                                    <p className="text-sm font-semibold text-navy">{selectedGoogleAlbumTitle}</p>
                                  </div>
                                  {isLoadingGooglePhotos ? (
                                    <div className="flex justify-center py-8"><div className="animate-spin rounded-full h-6 w-6 border-b-2 border-navy"></div></div>
                                  ) : googleAlbumPhotos.length === 0 ? (
                                    <p className="text-center py-8 text-stone-400 text-sm">No photos found in this album.</p>
                                  ) : (
                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 max-h-80 overflow-y-auto p-1">
                                      {googleAlbumPhotos.map((photo) => {
                                        const imageUrl = `${photo.baseUrl}=w1200`;
                                        const isAdded = inspirationImages.some((img) => img.url === imageUrl);
                                        return (
                                          <div key={photo.id} className="relative rounded-xl overflow-hidden border border-stone-200 bg-white group">
                                            <img src={`${photo.baseUrl}=w400-h400-c`} alt={photo.filename} className="w-full aspect-square object-cover" />
                                            <button onClick={() => handleAddGooglePhoto(photo)} disabled={isAdded} className={`absolute bottom-2 right-2 px-2 py-1 text-xs rounded-lg font-semibold shadow ${isAdded ? 'bg-stone-200 text-stone-600 cursor-default' : 'bg-navy text-white hover:bg-black'}`}>{isAdded ? 'Added' : 'Add'}</button>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  )}
                                </div>
                              )
                            )}
                          </div>
                        </div>
                      )}
                      <div className="w-full grid grid-cols-1 sm:grid-cols-3 gap-6">
                        {!pinterestConnected && (
                          <button onClick={handleConnectPinterest} className="border border-dashed border-[#E60023] rounded-xl p-4 flex flex-col items-center justify-center text-center cursor-pointer hover:bg-[#E60023]/5 transition-all duration-300 group">
                            <div className="text-[#E60023] mb-3 transform group-hover:scale-110 duration-300">
                              <svg className="w-6 h-6" viewBox="0 0 24 24" fill="currentColor"><path d="M12 0C5.373 0 0 5.373 0 12c0 5.084 3.163 9.426 7.627 11.174-.105-.949-.2-2.405.042-3.441.218-.937 1.407-5.965 1.407-5.965s-.359-.719-.359-1.782c0-1.668.967-2.914 2.171-2.914 1.023 0 1.518.769 1.518 1.69 0 1.029-.655 2.568-.994 3.995-.283 1.194.599 2.169 1.777 2.169 2.133 0 3.772-2.249 3.772-5.495 0-2.873-2.064-4.882-5.012-4.882-3.414 0-5.418 2.561-5.418 5.207 0 1.031.397 2.138.893 2.738a.36.36 0 01.083.345l-.333 1.36c-.053.22-.174.267-.402.161-1.499-.698-2.436-2.889-2.436-4.649 0-3.785 2.75-7.262 7.929-7.262 4.163 0 7.398 2.967 7.398 6.931 0 4.136-2.607 7.464-6.227 7.464-1.216 0-2.359-.631-2.75-1.378l-.748 2.853c-.271 1.043-1.002 2.35-1.492 3.146C9.57 23.812 10.763 24 12 24c6.627 0 12-5.373 12-12S18.627 0 12 0z"/></svg>
                            </div>
                            <h3 className="font-bold text-[#E60023] text-lg">Connect Pinterest</h3>
                          </button>
                        )}
                        {!googlePhotosConnected && (
                          <button onClick={handleConnectGooglePhotos} className="border border-dashed border-[#1a73e8] rounded-xl p-4 flex flex-col items-center justify-center text-center cursor-pointer hover:bg-[#1a73e8]/5 transition-all duration-300 group">
                            <div className="mb-3 transform group-hover:scale-110 duration-300">
                              <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                                <path d="M12 2C9.243 2 7 4.243 7 7s2.243 5 5 5 5-2.243 5-5-2.243-5-5-5z" fill="#4285F4"/>
                                <path d="M4.515 14.385A5 5 0 002 19h4.17A5.978 5.978 0 015 17c0-.692.118-1.356.33-1.975l-.815-1.41a.999.999 0 00-.999-.23z" fill="#FBBC05"/>
                                <path d="M19.67 15.025A5.978 5.978 0 0119 17a5.978 5.978 0 01-1.17 3.538L22 22a9.956 9.956 0 002-6 9.957 9.957 0 00-2.515-6.615l-.815 1.41a.999.999 0 00.001.23z" fill="#EA4335"/>
                                <path d="M17 17a5 5 0 01-5 5 5 5 0 01-5-5 5 5 0 015-5 5 5 0 015 5z" fill="#34A853"/>
                                <circle cx="12" cy="17" r="3" fill="white"/>
                              </svg>
                            </div>
                            <h3 className="font-bold text-[#1a73e8] text-lg">Connect Google Photos</h3>
                          </button>
                        )}
                        <UploadZone label="Upload Ref" compact onFileSelect={(f) => handleFileUpload(f, 'inspiration')} icon={<Lightbulb size={24} />} />
                        {inspirationImages.map((img) => (
                          <div key={img.id} onClick={() => toggleInspirationSelection(img.id)} className={`relative aspect-video rounded-2xl overflow-hidden cursor-pointer transition-all duration-300 group bg-stone-50 ${selectedInspirationIds.includes(img.id) ? 'ring-4 ring-gold ring-offset-2' : 'border border-stone-200 hover:border-gold'}`}>
                            <img src={img.url} className="w-full h-full object-cover" alt="Style Ref" />
                            <button onClick={(e) => { e.stopPropagation(); removeImage(img.id, 'inspiration'); }} className="absolute top-2 right-2 bg-white/90 p-1.5 rounded-full text-stone-600 hover:text-red-600 shadow-sm opacity-100 z-10"><X size={14} /></button>
                          </div>
                        ))}
                      </div>
                    </div>
                </section>

                {/* Step 3 */}
                <section className="w-full bg-white rounded-3xl shadow-sm border border-stone-200 overflow-hidden">
                    <div className="p-6 border-b border-stone-100 flex items-center">
                        <StepNumber num={3} />
                        <h2 className="text-lg sm:text-xl font-bold text-navy">The Room <span className="text-red-500 font-normal text-[10px] uppercase tracking-wider bg-red-50 px-2 py-0.5 rounded-full ml-2">Required</span></h2>
                    </div>
                    <div className="p-6 sm:p-10 flex flex-col items-center">
                        <p className="text-stone-500 mb-8 text-sm text-left w-full">Upload a photo of the existing room as-is that you want to design.</p>
                        <div className="w-full grid grid-cols-1 sm:grid-cols-3 gap-6">
                            <div className="flex flex-col gap-3">
                                <UploadZone label="Upload Room" compact onFileSelect={(f) => handleFileUpload(f, 'target')} icon={<Home size={24} />} />
                                {savedDesigns.length > 0 && (
                                  <button onClick={() => setIsPickingFromGallery(!isPickingFromGallery)} className={`flex items-center justify-center gap-2 py-4 rounded-2xl border text-sm font-semibold transition-all ${isPickingFromGallery ? 'bg-navy text-white' : 'bg-stone-50 text-stone-600 hover:border-navy'}`}>
                                    <Library size={18} /> {isPickingFromGallery ? 'Cancel' : 'Pick Gallery'}
                                  </button>
                                )}
                            </div>
                            {isPickingFromGallery && (
                              <div className="sm:col-span-3 grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 bg-stone-50 rounded-2xl border border-stone-200">
                                {savedDesigns.map(design => (
                                  <div key={design.id} onClick={() => handleUseGalleryDesignAsTarget(design)} className="aspect-video relative rounded-xl overflow-hidden cursor-pointer border-2 border-transparent hover:border-gold group"><img src={design.url} className="w-full h-full object-cover" alt="Saved"/><div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 flex items-center justify-center"><Plus className="text-white" /></div></div>
                                ))}
                              </div>
                            )}
                            {targetImages.map((img) => (
                                <div key={img.id} onClick={(e) => { const latest = getLatestGeneratedForTarget(img.id); if (latest && targetPreviewModes[img.id] === 'generated') handleAddItemFromPreview(e, latest.url, img.id); else !img.error && toggleTargetSelection(img.id); }} className={`relative aspect-video rounded-2xl overflow-hidden cursor-pointer transition-all duration-300 group ${selectedTargetIds.includes(img.id) ? 'ring-4 ring-navy ring-offset-2' : 'border border-stone-200 hover:border-navy'}`}>
                                    <img src={getLatestGeneratedForTarget(img.id) && targetPreviewModes[img.id] === 'generated' ? getLatestGeneratedForTarget(img.id)!.url : img.url} alt="Room" className="w-full h-full object-cover" onError={() => handleImageError(img.id)} />
                                    {getLatestGeneratedForTarget(img.id) && (
                                        <div className="absolute bottom-2 right-2 z-20" onClick={(e) => toggleTargetPreviewMode(img.id, e)}>
                                            <div className="bg-white/90 backdrop-blur-sm rounded-xl p-2 shadow-md flex items-center text-[10px] font-bold text-navy hover:bg-white">
                                                {targetPreviewModes[img.id] === 'generated' ? <><Eye size={12} className="mr-1"/> Original</> : <><Sparkles size={12} className="mr-1 text-gold"/> Design</>}
                                            </div>
                                        </div>
                                    )}
                                    <button onClick={(e) => { e.stopPropagation(); removeImage(img.id, 'target'); }} className="absolute top-2 right-2 bg-white/90 p-1.5 rounded-full text-stone-600 hover:text-red-600 shadow-sm opacity-100 z-10"><X size={14} /></button>
                                </div>
                            ))}
                        </div>
                    </div>
                </section>

                {/* Step 4 */}
                <section className="w-full bg-white rounded-3xl shadow-sm border border-stone-200 overflow-hidden">
                    <div className="p-6 border-b border-stone-100 flex items-center">
                        <StepNumber num={4} />
                        <h2 className="text-lg sm:text-xl font-bold text-navy">Instructions <span className="text-stone-400 font-normal text-xs sm:text-sm ml-2">(Optional)</span></h2>
                    </div>
                    <div className="p-6 sm:p-10 flex flex-col items-center">
                         <p className="text-stone-500 mb-8 text-sm text-left w-full">Describe your vision or specify any unique details for your design.</p>
                         <textarea value={userInstruction} onChange={(e) => setUserInstruction(e.target.value)} placeholder="E.g., 'Modern layout, warm lighting, minimalist style'..." className="w-full max-w-2xl h-32 p-6 border border-stone-300 rounded-2xl focus:ring-4 focus:ring-navy/5 focus:border-navy resize-none text-black text-sm sm:text-base bg-stone-50/50"></textarea>
                    </div>
                </section>
            </div>

            <div className="w-full flex flex-col items-center py-6">
                <Button onClick={handleGenerate} disabled={selectedTargetIds.length === 0 || loadingState === 'generating'} isLoading={loadingState === 'generating'} loadingText={loadingStatus} className="w-full max-w-sm text-xl py-5 rounded-2xl shadow-2xl transform active:scale-95 transition-all">
                    <Sparkles className="w-6 h-6 mr-3 text-gold" /> Generate Room
                </Button>
            </div>
          </div>
        )}

        {step === AppStep.RESULT && (
           <div className="w-full space-y-10 animate-fade-in flex flex-col items-center pb-20">
            <div className="flex items-center justify-between w-full max-w-4xl px-2">
                <button onClick={backToEditor} className="sm:hidden text-stone-500 p-3 bg-stone-100 rounded-full"><ChevronLeft size={24} /></button>
                <h1 className="text-2xl sm:text-4xl font-bold text-navy text-center flex-grow">Design Concept</h1>
                <div className="w-12 sm:hidden"></div>
            </div>

            {currentImage && (
                <div className="w-full max-w-4xl flex flex-col items-center">
                    <div className="w-full bg-white rounded-[2.5rem] shadow-2xl overflow-hidden border border-stone-200 flex flex-col items-center">
                        <div className="relative w-full aspect-[4/3] sm:aspect-video bg-stone-100 flex items-center justify-center group cursor-pointer overflow-hidden" onClick={() => setIsComparing(!isComparing)}>
                            {currentTargetImage && <img src={currentTargetImage.url} alt="Original" className={`w-full h-full object-contain transition-opacity duration-300 ${isComparing ? 'opacity-100' : 'opacity-0 absolute'}`} />}
                            <img src={currentImage.url} alt="Generated" className={`w-full h-full object-contain transition-opacity duration-300 ${!isComparing ? 'opacity-100' : 'opacity-0 absolute'}`} />
                            <div className="absolute top-6 left-1/2 -translate-x-1/2 z-20 bg-black/60 text-white text-[10px] sm:text-xs px-5 py-2.5 rounded-full backdrop-blur-md font-bold uppercase tracking-widest">{isComparing ? 'Original Room' : 'Tap to Compare'}</div>
                        </div>
                        <div className="w-full p-6 sm:p-10 flex flex-col sm:flex-row gap-4 items-center justify-center bg-white border-t border-stone-100">
                             <Button onClick={() => handleSaveDesign(currentImage)} variant={isSaved(currentImage.id) ? 'primary' : 'secondary'} className={`w-full sm:w-auto px-10 rounded-2xl ${isSaved(currentImage.id) ? 'bg-navy' : ''}`}>
                                {isSaved(currentImage.id) ? <CheckCircle size={18} className="mr-2"/> : <Heart size={18} className="mr-2"/>} {isSaved(currentImage.id) ? 'Saved' : 'Save Design'}
                             </Button>
                             <button onClick={() => handleDownload(currentImage.url, `design.png`)} className="w-full sm:w-auto px-10 py-4 bg-stone-900 text-white rounded-2xl font-bold shadow-xl hover:bg-black transition-all flex items-center justify-center gap-2"><Download size={18}/> Download HD</button>
                        </div>
                    </div>

                    <div className="w-full mt-10 p-6 sm:p-10 bg-white rounded-[2.5rem] border border-stone-200 shadow-sm space-y-6 flex flex-col items-center">
                        <div className="w-full flex justify-between items-center max-w-2xl">
                            <h3 className="font-bold text-navy flex items-center"><PenTool className="w-5 h-5 mr-2 text-gold"/> Refine Concept</h3>
                            {roomHistory.length > 1 && (
                                <div className="flex items-center space-x-2 bg-stone-100 rounded-xl p-1.5 border border-stone-200">
                                    <button onClick={handleUndo} disabled={currentHistoryIndex === 0} className="p-2 rounded-lg hover:bg-white text-stone-600 disabled:opacity-20"><RotateCcw size={16}/></button>
                                    <span className="text-xs font-bold text-stone-500 w-10 text-center">{currentHistoryIndex + 1}/{roomHistory.length}</span>
                                    <button onClick={handleRedo} disabled={currentHistoryIndex === roomHistory.length - 1} className="p-2 rounded-lg hover:bg-white text-stone-600 disabled:opacity-20"><RotateCw size={16}/></button>
                                </div>
                            )}
                        </div>
                        <div className="w-full max-w-2xl flex flex-col sm:flex-row gap-4">
                             <input type="text" value={revisionInstruction} onChange={(e) => setRevisionInstruction(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && handleRevision()} placeholder="E.g., 'Add more lighting', 'Lighter rugs'..." className="flex-grow px-6 py-4 border border-stone-300 rounded-2xl focus:ring-4 focus:ring-navy/5 focus:border-navy text-sm sm:text-base bg-stone-50 shadow-inner"/>
                             <Button onClick={handleRevision} disabled={!revisionInstruction.trim() || loadingState === 'generating'} isLoading={loadingState === 'generating'} variant="secondary" className="px-8 py-4 bg-stone-100 hover:bg-stone-200 rounded-2xl"><RefreshCw size={18}/></Button>
                        </div>
                    </div>
                </div>
            )}
            <Button onClick={startNewRoom} variant="outline" className="w-full max-w-sm py-5 rounded-2xl border-2 text-lg font-bold">Start New Project</Button>
           </div>
        )}

        {step === AppStep.GALLERY && (
             <div className="w-full animate-fade-in flex flex-col items-center">
                <div className="w-full flex flex-col sm:flex-row items-center justify-between mb-12 gap-6 max-w-5xl">
                     <h1 className="text-4xl sm:text-5xl font-bold text-navy">Saved Designs</h1>
                     <Button variant="primary" onClick={startNewRoom} className="rounded-2xl px-8"><Plus className="w-5 h-5 mr-2" /> New Design</Button>
                </div>
                {savedDesigns.length === 0 ? (
                    <div className="w-full text-center py-24 bg-stone-50 rounded-[3rem] border-2 border-dashed border-stone-200 flex flex-col items-center max-w-4xl">
                        <Sparkles size={48} className="text-stone-300 mb-6" />
                        <h3 className="text-2xl font-bold text-navy mb-2">Empty Gallery</h3>
                        <p className="text-stone-500 mb-10">Start designing your first room to see it here.</p>
                        <Button onClick={startNewRoom} className="px-10 rounded-2xl">Create Design</Button>
                    </div>
                ) : (
                    <div className="w-full grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8 max-w-6xl">
                        {savedDesigns.map(design => (
                            <div key={design.id} className="bg-white rounded-[2rem] shadow-md border border-stone-200 overflow-hidden group hover:shadow-2xl transition-all duration-500 transform hover:-translate-y-2">
                                <img src={design.url} alt="Saved" className="aspect-video w-full h-full object-cover cursor-pointer" onClick={() => { setGeneratedImages([design]); setViewingImageId(design.id); setStep(AppStep.RESULT); }} />
                                <div className="p-6 flex justify-between items-center bg-white">
                                    <div className="flex flex-col">
                                        <span className="text-[10px] font-bold text-stone-400 uppercase tracking-widest">{new Date(design.timestamp).toLocaleDateString()}</span>
                                        <p className="text-sm font-bold text-navy truncate max-w-[150px]">{design.instruction || 'Untitled Project'}</p>
                                    </div>
                                    <button onClick={(e) => { e.stopPropagation(); handleDeleteDesign(design.id, e); }} className="p-3 bg-stone-50 text-stone-400 hover:text-red-500 hover:bg-red-50 rounded-xl transition-colors"><Trash2 size={18} /></button>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
             </div>
        )}

        {step === AppStep.PRIVACY && (
          <div className="w-full max-w-3xl animate-fade-in bg-white p-8 sm:p-12 rounded-[2.5rem] border border-stone-200 shadow-xl">
             <div className="flex items-center gap-3 mb-8 text-navy">
                <ShieldCheck size={32} />
                <h1 className="text-3xl sm:text-4xl font-bold">Privacy Policy</h1>
             </div>
             <p className="text-stone-400 text-sm mb-10">Effective Date: February 3, 2026</p>
             
             <div className="space-y-10 text-stone-600 leading-relaxed text-sm sm:text-base">
                <section>
                   <h2 className="text-lg font-bold text-navy mb-4">Introduction</h2>
                   <p>RoomGen ("we," "our," or "us") values your privacy. This Privacy Policy explains how we collect, use, and protect your personal information when you use our website and services available at https://roomgen.app (the "Service").</p>
                </section>
                <section>
                   <h2 className="text-lg font-bold text-navy mb-4">Information We Collect</h2>
                   <ul className="list-disc pl-5 space-y-2">
                      <li><strong>User-provided data:</strong> Photos, room images, and other files you upload to generate interior design visualizations.</li>
                      <li><strong>Account information:</strong> Email addresses, names, and related identifiers if you register for an account.</li>
                      <li><strong>Usage information:</strong> Analytics data such as device type, browser, and interaction logs to improve our Service.</li>
                      <li><strong>Cookies and tracking:</strong> We use cookies and similar technologies for analytical and performance purposes.</li>
                   </ul>
                </section>
                <section>
                   <h2 className="text-lg font-bold text-navy mb-4">How We Use Your Information</h2>
                   <p>We process user data solely to provide and improve our Service, specifically:</p>
                   <ul className="list-disc pl-5 mt-4 space-y-2">
                      <li>To generate AI-powered room design visualizations.</li>
                      <li>To maintain and improve platform functionality, site performance, and security.</li>
                      <li>To communicate with you regarding updates or support inquiries.</li>
                   </ul>
                </section>
                <section>
                   <h2 className="text-lg font-bold text-navy mb-4">Image Processing</h2>
                   <p>Uploaded images are securely processed via Google AI Studio and Google Cloud Run infrastructure. Images are used only to create your requested visualizations and are not stored permanently, sold, or shared with unaffiliated third parties.</p>
                </section>
                <section>
                   <h2 className="text-lg font-bold text-navy mb-4">Data Sharing</h2>
                   <p>We do not sell or rent your personal data. Data may be shared only with:</p>
                   <ul className="list-disc pl-5 mt-4 space-y-2">
                      <li>Google Cloud services for processing and hosting; or</li>
                      <li>Legal or regulatory authorities if required by law.</li>
                   </ul>
                </section>
                <section>
                   <h2 className="text-lg font-bold text-navy mb-4">Data Retention</h2>
                   <p>We retain personal data only as long as necessary to fulfill the purposes outlined in this Policy or as required by law. Uploaded images may be automatically deleted following the completion of the visualization process.</p>
                </section>
                <section>
                   <h2 className="text-lg font-bold text-navy mb-4">GDPR and CCPA Rights</h2>
                   <p>Depending on your location, you may have the right to:</p>
                   <ul className="list-disc pl-5 mt-4 space-y-2">
                      <li>Access a copy of your data.</li>
                      <li>Request deletion of your data.</li>
                      <li>Correct inaccurate information.</li>
                      <li>Object to data processing.</li>
                   </ul>
                   <p className="mt-4">You can submit requests by contacting us at <strong>contact@roomgen.app</strong>.</p>
                </section>
                <section>
                   <h2 className="text-lg font-bold text-navy mb-4">Cookies</h2>
                   <p>Our website uses cookies to collect analytics and usage statistics. You may disable cookies through your browser settings, but doing so may affect site performance. We may use cookies and tracking pixels to measure the effectiveness of our Google Ads campaigns.</p>
                </section>
                <section>
                   <h2 className="text-lg font-bold text-navy mb-4">Security</h2>
                   <p>We employ commercially reasonable safeguards to protect your information from unauthorized access, disclosure, or misuse.</p>
                </section>
                <section>
                   <h2 className="text-lg font-bold text-navy mb-4">Changes to This Privacy Policy</h2>
                   <p>We may update this Privacy Policy periodically. Any changes will be reflected on this page with an updated effective date.</p>
                </section>
                <section>
                   <h2 className="text-lg font-bold text-navy mb-4">Contact</h2>
                   <p>If you have any questions about this Privacy Policy, please contact us at:</p>
                   <p className="mt-2">Email: <strong>contact@roomgen.app</strong></p>
                   <p>Website: <strong>https://roomgen.app</strong></p>
                </section>
             </div>
             <div className="mt-12 pt-8 border-t border-stone-100 flex justify-center">
                <Button onClick={backToEditor} variant="primary" className="px-10 rounded-2xl">Return to Editor</Button>
             </div>
          </div>
        )}

        {step === AppStep.TERMS && (
          <div className="w-full max-w-3xl animate-fade-in bg-white p-8 sm:p-12 rounded-[2.5rem] border border-stone-200 shadow-xl">
             <div className="flex items-center gap-3 mb-8 text-navy">
                <FileText size={32} />
                <h1 className="text-3xl sm:text-4xl font-bold">Terms of Service</h1>
             </div>
             <p className="text-stone-400 text-sm mb-10">Effective Date: February 3, 2026</p>
             
             <div className="space-y-10 text-stone-600 leading-relaxed text-sm sm:text-base">
                <section>
                   <h2 className="text-lg font-bold text-navy mb-4">Acceptance of Terms</h2>
                   <p>By accessing or using RoomGen ("the Service"), you agree to these Terms of Service ("Terms"). If you do not agree, you may not use the Service.</p>
                </section>
                <section>
                   <h2 className="text-lg font-bold text-navy mb-4">Service Description</h2>
                   <p>RoomGen allows users to upload photos of interior spaces to generate AI-powered design visualizations. The generated designs are for inspirational purposes only and should not be relied upon for structural, architectural, or safety-related decisions.</p>
                </section>
                <section>
                   <h2 className="text-lg font-bold text-navy mb-4">User Responsibilities</h2>
                   <p>By using RoomGen, you agree to the following:</p>
                   <ul className="list-disc pl-5 mt-4 space-y-2">
                      <li>You own all rights to any photos or content you upload, or you have obtained appropriate permissions from the lawful owner.</li>
                      <li>You grant RoomGen a limited, non-exclusive, and temporary license to process the uploaded content solely for the purpose of generating design visualizations.</li>
                      <li>You will not upload illegal, infringing, or objectionable content.</li>
                      <li>Users must be at least 18 years of age to use the Service.</li>
                   </ul>
                </section>
                <section>
                   <h2 className="text-lg font-bold text-navy mb-4">Intellectual Property</h2>
                   <p>All rights, title, and interest in the RoomGen platform, including underlying software, AI models, and visual design elements, remain the property of RoomGen. User-generated visualizations belong to the respective users.</p>
                </section>
                <section>
                   <h2 className="text-lg font-bold text-navy mb-4">Disclaimers and Limitation of Liability</h2>
                   <ul className="list-disc pl-5 space-y-2">
                      <li>The Service and generated designs are provided "as is" and for inspirational purposes only.</li>
                      <li>RoomGen makes no warranties as to the accuracy, realism, or structural viability of generated designs.</li>
                      <li>RoomGen shall not be liable for any damages or losses resulting from reliance on generated visualizations or use of the Service.</li>
                   </ul>
                </section>
                <section>
                   <h2 className="text-lg font-bold text-navy mb-4">Data Processing and Privacy</h2>
                   <p>Uploaded photos are processed using Google AI Studio and Google Cloud Run for visualization purposes only. RoomGen does not sell, market, or share data with third parties unrelated to Service delivery.</p>
                </section>
                <section>
                   <h2 className="text-lg font-bold text-navy mb-4">Termination</h2>
                   <p>RoomGen reserves the right to suspend or terminate your access to the Service if you violate these Terms or engage in prohibited conduct.</p>
                </section>
                <section>
                   <h2 className="text-lg font-bold text-navy mb-4">Governing Law</h2>
                   <p>These Terms are governed by and construed in accordance with the laws of the State of Texas, United States, without regard to its conflict-of-law provisions.</p>
                </section>
                <section>
                   <h2 className="text-lg font-bold text-navy mb-4">Modifications to Terms</h2>
                   <p>RoomGen may revise these Terms periodically. Updates take effect upon posting to this page, and your continued use constitutes acceptance of any revisions.</p>
                </section>
                <section>
                   <h2 className="text-lg font-bold text-navy mb-4">Contact Information</h2>
                   <p>For questions about these Terms or the Service, please contact:</p>
                   <p className="mt-2">Email: <strong>contact@roomgen.app</strong></p>
                   <p>Website: <strong>https://roomgen.app</strong></p>
                </section>
             </div>
             <div className="mt-12 pt-8 border-t border-stone-100 flex justify-center">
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
