'use client';

import Image from 'next/image';
import React, { useState, useMemo, useEffect } from 'react';
import { 
  Play, 
  Pause, 
  Layers, 
  Zap, 
  ChevronLeft, 
  ChevronRight, 
  Maximize2, 
  Settings,
  Music,
  Video,
  Scissors,
  Plus,
  MoreVertical,
  Volume2,
  VolumeX,
  Menu,
  X,
  Loader2,
  CheckCircle2,
  Upload,
  Music2,
  Sparkles,
  Mic,
  MicOff,
  MessageSquare,
  Search as SearchIcon,
  Grid,
  List
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '@/lib/utils';
import { useIsMobile } from '@/hooks/use-mobile';
import JSZip from 'jszip';
import { GoogleGenAI, Modality } from "@google/genai";

declare global {
  interface Window {
    aistudio: {
      hasSelectedApiKey: () => Promise<boolean>;
      openSelectKey: () => Promise<void>;
    };
  }
}

const ai = new GoogleGenAI({ apiKey: process.env.NEXT_PUBLIC_GEMINI_API_KEY || "" });

import { 
  DndContext, 
  DragOverlay, 
  useDraggable, 
  useDroppable, 
  DragEndEvent,
  DragStartEvent,
  PointerSensor,
  useSensor,
  useSensors,
  defaultDropAnimationSideEffects
} from '@dnd-kit/core';
import { 
  arrayMove, 
  SortableContext, 
  horizontalListSortingStrategy,
  useSortable
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

// --- Types ---

interface Panel {
  id: number | string;
  thumbnail: string;
}

interface TimelineItem {
  id: string;
  panelId: number | string;
  thumbnail: string;
  duration: number; // in seconds
  effect?: string;
}

interface Sound {
  id: string;
  title: string;
  author: string;
  duration: string;
  category: string;
  url: string;
  startTime?: number; // in seconds
}

// --- Mock Data ---
const SOUND_LIBRARY = [
  { id: '1', title: 'Epic Orchestral', author: 'Cinematic Music', duration: '0:30', category: 'Epic', url: 'https://assets.mixkit.co/music/preview/mixkit-epic-hollywood-trailer-667.mp3' },
  { id: '2', title: 'Lo-Fi Chill', author: 'Study Beats', duration: '0:45', category: 'Chill', url: 'https://assets.mixkit.co/music/preview/mixkit-lo-fi-night-chill-648.mp3' },
  { id: '3', title: 'Action Glitch', author: 'Modern SFX', duration: '0:15', category: 'Action', url: 'https://assets.mixkit.co/music/preview/mixkit-tech-house-vibes-130.mp3' },
  { id: '4', title: 'Suspense Pad', author: 'Thriller Sounds', duration: '0:20', category: 'Suspense', url: 'https://assets.mixkit.co/music/preview/mixkit-creepy-suspense-708.mp3' },
];

const PANELS: Panel[] = [];

const EFFECTS = [
  { id: 'none', name: 'None', icon: <Zap size={16} /> },
  { id: 'ken-burns', name: 'Ken Burns', icon: <Zap size={16} /> },
  { id: 'light-leak', name: 'Light Leak', icon: <Zap size={16} /> },
  { id: 'glitch-sync', name: 'Glitch Sync', icon: <Zap size={16} /> },
  { id: 'camera-shake', name: 'Camera Shake', icon: <Zap size={16} /> },
  { id: 'beat-flash', name: 'Beat Flash', icon: <Zap size={16} /> },
  { id: 'zoom-in', name: 'Zoom In', icon: <Zap size={16} /> },
  { id: 'zoom-out', name: 'Zoom Out', icon: <Zap size={16} /> },
];

// --- Components ---

const DraggablePanel = ({ panel }: { panel: Panel }) => {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `panel-${panel.id}`,
    data: { panel }
  });

  return (
    <div 
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      className={cn(
        "group relative aspect-[3/4] rounded-lg overflow-hidden border border-border hover:border-accent transition-all cursor-grab active:cursor-grabbing",
        isDragging && "opacity-50 scale-95 grayscale"
      )}
    >
      <Image 
        src={panel.thumbnail} 
        alt={`Panel ${panel.id}`} 
        fill
        className="object-cover group-hover:scale-110 transition-transform duration-500"
        referrerPolicy="no-referrer"
      />
      <div className="absolute top-2 left-2 w-6 h-6 rounded bg-black/60 backdrop-blur-md flex items-center justify-center text-[10px] font-bold border border-white/10">
        {panel.id}
      </div>
    </div>
  );
};

const Sidebar = ({ 
  isOpen, 
  onToggle, 
  panels, 
  onAddPanels,
  onAddSound,
  onApplyEffect
}: { 
  isOpen: boolean, 
  onToggle: () => void, 
  panels: Panel[], 
  onAddPanels: (newPanels: Panel[]) => void,
  onAddSound: (sound: Sound) => void,
  onApplyEffect: (effectId: string) => void
}) => {
  const [activeTab, setActiveTab] = useState<'panels' | 'effects' | 'sounds'>('panels');
  const [isLoading, setIsLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [effectsSearchTerm, setEffectsSearchTerm] = useState('');
  const [panelsSearchTerm, setPanelsSearchTerm] = useState('');
  const [playingSoundId, setPlayingSoundId] = useState<string | null>(null);
  const isMobile = useIsMobile();

  const filteredSounds = SOUND_LIBRARY.filter(sound => 
    sound.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
    sound.author.toLowerCase().includes(searchTerm.toLowerCase()) ||
    sound.category.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const filteredEffects = EFFECTS.filter(effect => 
    effect.name.toLowerCase().includes(effectsSearchTerm.toLowerCase())
  );

  const filteredPanels = panels.filter(panel => 
    panel.id.toString().toLowerCase().includes(panelsSearchTerm.toLowerCase())
  );

  const handleImport = () => {
    const input = document.getElementById('import-input') as HTMLInputElement;
    if (input) input.click();
  };

  const handleAudioUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;

      Array.from(files).forEach(file => {
        const url = URL.createObjectURL(file);
        onAddSound({
          id: `local-${Date.now()}-${file.name}`,
          title: file.name,
          author: 'Local File',
          duration: 'Unknown',
          category: 'Uploads',
          url: url
        });
      });
  };

  const onFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsLoading(true);
    
    try {
      if (file.name.endsWith('.cbz') || file.name.endsWith('.zip')) {
        const zip = new JSZip();
        const content = await zip.loadAsync(file);
        const newPanels: Panel[] = [];
        
        const imageEntries = Object.entries(content.files).filter(([name, file]) => 
          !file.dir && (name.match(/\.(jpg|jpeg|png|webp)$/i))
        );

        for (const [name, zipEntry] of imageEntries) {
          const blob = await zipEntry.async('blob');
          const url = URL.createObjectURL(blob);
          newPanels.push({
            id: `upload-${Date.now()}-${name}`,
            thumbnail: url
          });
        }
        
        onAddPanels(newPanels);
      } else if (file.type.startsWith('image/')) {
        const img = new window.Image();
        const url = URL.createObjectURL(file);
        
        img.onload = () => {
          // If the image is very tall (webtoon style), segment it
          if (img.height > img.width * 2) {
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');
            if (!ctx) return;

            const panelHeight = img.width * 1.5; // Standard aspect ratio for panels
            const numPanels = Math.ceil(img.height / panelHeight);
            const segmentedPanels: Panel[] = [];

            for (let i = 0; i < numPanels; i++) {
              canvas.width = img.width;
              canvas.height = Math.min(panelHeight, img.height - i * panelHeight);
              ctx.drawImage(img, 0, i * panelHeight, img.width, canvas.height, 0, 0, img.width, canvas.height);
              
              segmentedPanels.push({
                id: `segment-${Date.now()}-${i}`,
                thumbnail: canvas.toDataURL('image/jpeg', 0.8)
              });
            }
            onAddPanels(segmentedPanels);
          } else {
            onAddPanels([{
              id: `upload-${Date.now()}`,
              thumbnail: url
            }]);
          }
        };
        img.src = url;
      }
    } catch (err) {
      console.error("Error loading file:", err);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <motion.div 
      initial={false}
      animate={{ 
        width: isMobile ? (isOpen ? '100%' : 0) : (isOpen ? 320 : 48),
        x: isMobile && !isOpen ? -320 : 0
      }}
      className={cn(
        "h-full glass flex flex-col relative z-40",
        isMobile ? "absolute inset-y-0 left-0 shadow-2xl" : "relative"
      )}
    >
      <input 
        id="import-input"
        type="file" 
        className="hidden" 
        accept="image/*,.cbz,.zip"
        onChange={onFileChange}
      />
      {!isMobile && (
        <button 
          onClick={onToggle}
          className="absolute -right-3 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-accent text-black flex items-center justify-center z-50 shadow-lg hover:scale-110 transition-transform"
        >
          {isOpen ? <ChevronLeft size={14} /> : <ChevronRight size={14} />}
        </button>
      )}

      {(isOpen || !isMobile) && (
        <>
          <div className="p-4 border-b border-border">
            <button 
              onClick={handleImport}
              disabled={isLoading}
              className={cn(
                "w-full py-3 rounded-lg border flex items-center justify-center gap-3 transition-all font-bold text-xs uppercase tracking-tighter",
                isLoading 
                  ? "bg-accent/10 border-accent/30 text-accent cursor-wait" 
                  : "bg-accent text-black border-transparent hover:scale-[1.02] active:scale-95"
              )}
            >
              {isLoading ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  Loading...
                </>
              ) : (
                <>
                  <Upload size={16} />
                  Import Webtoon
                </>
              )}
            </button>
          </div>

          <div className="flex p-4 gap-4 border-b border-border items-center justify-between">
            <div className="flex gap-4 overflow-x-auto scrollbar-hide">
              <button 
                onClick={() => setActiveTab('panels')}
                className={cn(
                  "flex items-center gap-2 pb-2 text-sm font-medium transition-colors relative whitespace-nowrap",
                  activeTab === 'panels' ? "text-accent" : "text-gray-400 hover:text-white"
                )}
              >
                <Layers size={16} />
                {(!isMobile || isOpen) && "Panels"}
                {activeTab === 'panels' && <motion.div layoutId="tab-active" className="absolute bottom-0 left-0 right-0 h-0.5 bg-accent" />}
              </button>
              <button 
                onClick={() => setActiveTab('effects')}
                className={cn(
                  "flex items-center gap-2 pb-2 text-sm font-medium transition-colors relative whitespace-nowrap",
                  activeTab === 'effects' ? "text-accent" : "text-gray-400 hover:text-white"
                )}
              >
                <Zap size={16} />
                {(!isMobile || isOpen) && "FX"}
                {activeTab === 'effects' && <motion.div layoutId="tab-active" className="absolute bottom-0 left-0 right-0 h-0.5 bg-accent" />}
              </button>
              <button 
                onClick={() => setActiveTab('sounds')}
                className={cn(
                  "flex items-center gap-2 pb-2 text-sm font-medium transition-colors relative whitespace-nowrap",
                  activeTab === 'sounds' ? "text-accent" : "text-gray-400 hover:text-white"
                )}
              >
                <Music2 size={16} />
                {(!isMobile || isOpen) && "Audio"}
                {activeTab === 'sounds' && <motion.div layoutId="tab-active" className="absolute bottom-0 left-0 right-0 h-0.5 bg-accent" />}
              </button>
            </div>
            {isMobile && (
              <button onClick={onToggle} className="text-gray-400 hover:text-white">
                <X size={20} />
              </button>
            )}
          </div>

          <div className={cn(
            "flex-1 overflow-y-auto p-4 scrollbar-hide",
            !isOpen && !isMobile && "hidden",
            isLoading && "opacity-20 grayscale pointer-events-none transition-all duration-500"
          )}>
            {activeTab === 'panels' ? (
              <div className="space-y-4">
                <div className="relative">
                  <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" size={14} />
                  <input 
                    type="text" 
                    placeholder="Search panels..." 
                    value={panelsSearchTerm}
                    onChange={(e) => setPanelsSearchTerm(e.target.value)}
                    className="w-full bg-black/40 border border-border rounded-md py-2 pl-9 pr-4 text-xs focus:outline-none focus:border-accent transition-colors"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {filteredPanels.map((panel) => (
                    <DraggablePanel key={panel.id} panel={panel} />
                  ))}
                </div>
              </div>
            ) : activeTab === 'effects' ? (
              <div className="space-y-4">
                <div className="relative">
                  <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" size={14} />
                  <input 
                    type="text" 
                    placeholder="Search effects..." 
                    value={effectsSearchTerm}
                    onChange={(e) => setEffectsSearchTerm(e.target.value)}
                    className="w-full bg-black/40 border border-border rounded-md py-2 pl-9 pr-4 text-xs focus:outline-none focus:border-accent transition-colors"
                  />
                </div>
                <div className="space-y-2">
                  {filteredEffects.map((effect) => (
                    <div 
                      key={effect.id} 
                      onClick={() => onApplyEffect(effect.id)}
                      className="flex items-center gap-3 p-3 rounded-lg bg-white/5 border border-transparent hover:border-accent/30 hover:bg-white/10 transition-all cursor-pointer group"
                    >
                      <div className="w-8 h-8 rounded bg-accent/20 text-accent flex items-center justify-center group-hover:scale-110 transition-transform">
                        {effect.icon}
                      </div>
                      <span className="text-sm font-medium">{effect.name}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <label className="flex flex-col items-center justify-center gap-2 p-4 border-2 border-dashed border-white/10 rounded-xl hover:border-accent/50 hover:bg-accent/5 transition-all cursor-pointer group">
                  <Music size={20} className="text-gray-500 group-hover:text-accent transition-colors" />
                  <span className="text-[10px] font-bold text-gray-400 group-hover:text-white uppercase tracking-widest">Upload Audio</span>
                  <input type="file" className="hidden" accept="audio/*" onChange={handleAudioUpload} />
                </label>
                
                <div className="relative">
                  <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" size={14} />
                  <input 
                    type="text" 
                    placeholder="Search library..." 
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="w-full bg-black/40 border border-border rounded-md py-2 pl-9 pr-4 text-xs focus:outline-none focus:border-accent transition-colors"
                  />
                </div>
                
                <div className="space-y-2">
                  {filteredSounds.map((sound) => (
                    <div key={sound.id} className="glass p-3 rounded-xl border border-white/5 hover:border-accent/30 transition-all group cursor-pointer">
                      <div className="flex items-center gap-3">
                        <button 
                          onClick={() => setPlayingSoundId(playingSoundId === sound.id ? null : sound.id)}
                          className="w-10 h-10 rounded-lg bg-accent/20 flex items-center justify-center text-accent group-hover:bg-accent group-hover:text-black transition-all"
                        >
                          {playingSoundId === sound.id ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
                        </button>
                        <div className="flex-1 min-w-0">
                          <h3 className="text-xs font-bold truncate">{sound.title}</h3>
                          <p className="text-[10px] text-gray-500 truncate">{sound.author}</p>
                        </div>
                        <button 
                          onClick={() => onAddSound(sound)}
                          className="p-2 text-gray-500 hover:text-accent transition-colors"
                        >
                          <Plus size={16} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </motion.div>
  );
};

const PreviewPlayer = ({ 
  items, 
  currentTime, 
  isPlaying, 
  isMuted,
  onToggleMute,
  onTogglePlay, 
  onSeek,
  totalDuration 
}: { 
  items: TimelineItem[], 
  currentTime: number, 
  isPlaying: boolean, 
  isMuted: boolean,
  onToggleMute: () => void,
  onTogglePlay: () => void,
  onSeek: (time: number) => void,
  totalDuration: number
}) => {
  const isMobile = useIsMobile();

  const activeItem = useMemo(() => {
    if (currentTime >= totalDuration && totalDuration > 0) return null;
    let elapsed = 0;
    for (const item of items) {
      if (currentTime >= elapsed && currentTime < elapsed + item.duration) {
        return item;
      }
      elapsed += item.duration;
    }
    return null;
  }, [items, currentTime, totalDuration]);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    const ms = Math.floor((seconds % 1) * 100);
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}.${ms.toString().padStart(2, '0')}`;
  };

  const getEffectStyles = (effectId?: string) => {
    switch (effectId) {
      case 'ken-burns':
        return {
          initial: { scale: 1.2, x: -20 },
          animate: { scale: 1, x: 0 },
        };
      case 'zoom-in':
        return {
          initial: { scale: 1 },
          animate: { scale: 1.3 },
        };
      case 'zoom-out':
        return {
          initial: { scale: 1.3 },
          animate: { scale: 1 },
        };
      case 'camera-shake':
        return {
          initial: { x: 0, y: 0 },
          animate: { 
            x: [0, -5, 5, -5, 5, 0],
            y: [0, 5, -5, 5, -5, 0]
          },
          transition: { duration: 0.5, repeat: Infinity }
        };
      case 'glitch-sync':
        return {
          initial: { opacity: 1, x: 0 },
          animate: { 
            opacity: [1, 0.8, 1, 0.5, 1],
            x: [0, -2, 2, -1, 0],
            filter: ["none", "hue-rotate(90deg)", "none", "invert(10%)", "none"]
          },
          transition: { duration: 0.2, repeat: Infinity }
        };
      case 'light-leak':
        return {
          initial: { opacity: 0.8 },
          animate: { 
            opacity: [0.8, 1, 0.8],
            filter: ["brightness(1)", "brightness(1.5) contrast(1.2)", "brightness(1)"]
          },
          transition: { duration: 2, repeat: Infinity }
        };
      case 'beat-flash':
        return {
          initial: { filter: "brightness(1)" },
          animate: { 
            filter: ["brightness(1)", "brightness(2)", "brightness(1)"]
          },
          transition: { duration: 0.1, repeat: Infinity, repeatDelay: 0.4 }
        };
      default:
        return {
          initial: { scale: 1 },
          animate: { scale: 1 },
        };
    }
  };

  return (
    <div className="flex-1 flex flex-col items-center justify-center p-4 md:p-8 bg-black/20">
      <div className={cn(
        "relative w-full glass rounded-2xl overflow-hidden shadow-2xl group transition-all duration-500",
        isMobile ? "max-w-[280px] aspect-[9/16]" : "max-w-[400px] aspect-[9/16]"
      )}>
        {/* Scene with Effects */}
        <div className={cn("absolute inset-0 overflow-hidden")}>
          {activeItem ? (
            <motion.div 
              key={activeItem.id}
              {...getEffectStyles(activeItem.effect || 'ken-burns')}
              transition={activeItem.effect === 'ken-burns' || activeItem.effect?.startsWith('zoom') 
                ? { duration: activeItem.duration, ease: "linear" } 
                : getEffectStyles(activeItem.effect).transition
              }
              className="w-full h-full"
            >
              <Image 
                src={activeItem.thumbnail} 
                alt="Preview" 
                fill
                className="object-cover"
                referrerPolicy="no-referrer"
              />
            </motion.div>
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-black/40 text-white/20 text-xs font-bold uppercase tracking-widest">
              No content
            </div>
          )}
        </div>
        
        {/* UI Overlay */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300">
          <div className="absolute bottom-6 left-1/2 -translate-x-1/2 flex items-center gap-4">
            <button 
              onClick={onToggleMute}
              className="w-10 h-10 rounded-full bg-white/10 backdrop-blur-md text-white flex items-center justify-center hover:bg-white/20 transition-all"
            >
              {isMuted ? <VolumeX size={20} /> : <Volume2 size={20} />}
            </button>
            <button 
              onClick={onTogglePlay}
              className="w-14 h-14 rounded-full bg-accent text-black flex items-center justify-center hover:scale-110 shadow-[0_0_20px_rgba(0,255,153,0.3)] transition-all active:scale-95"
            >
              {isPlaying ? <Pause size={28} fill="currentColor" /> : <Play size={28} fill="currentColor" className="ml-1" />}
            </button>
            <button className="w-10 h-10 rounded-full bg-white/10 backdrop-blur-md text-white flex items-center justify-center hover:bg-white/20 transition-all">
              <Settings size={20} />
            </button>
          </div>
        </div>

        {/* Time Display */}
        <div className="absolute top-4 left-4 px-3 py-1 rounded-full bg-black/40 backdrop-blur-md border border-white/10 text-[10px] font-mono tracking-wider">
          {formatTime(currentTime)}
        </div>

        {/* Resolution Badge */}
        <div className="absolute top-4 right-4 px-3 py-1 rounded-full bg-black/40 backdrop-blur-md border border-white/10 text-[10px] font-mono tracking-wider">
          1080x1920
        </div>
      </div>

      {/* Seek Bar */}
      <div className="w-full max-w-[400px] mt-6 space-y-2">
        <div 
          className="relative w-full h-1.5 bg-white/10 rounded-full cursor-pointer overflow-hidden"
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const x = e.clientX - rect.left;
            const percentage = x / rect.width;
            onSeek(percentage * totalDuration);
          }}
        >
          <div 
            className="absolute top-0 left-0 h-full bg-accent" 
            style={{ width: `${(currentTime / (totalDuration || 1)) * 100}%` }}
          />
        </div>
        <div className="flex justify-between text-[10px] font-mono text-gray-500">
          <span>{formatTime(currentTime)}</span>
          <span>{formatTime(totalDuration)}</span>
        </div>
      </div>

      <div className="mt-6 flex items-center gap-8 text-gray-400">
        <div className="flex items-center gap-2 hover:text-white transition-colors cursor-pointer">
          <Settings size={16} />
          <span className="text-xs font-medium">Settings</span>
        </div>
        <div className="flex items-center gap-2 hover:text-white transition-colors cursor-pointer">
          <Maximize2 size={16} />
          <span className="text-xs font-medium">Fullscreen</span>
        </div>
      </div>
    </div>
  );
};

const RenderModal = ({ isOpen, onClose, timelineItems }: { isOpen: boolean, onClose: () => void, timelineItems: TimelineItem[] }) => {
  const [step, setStep] = useState(0);
  const [progress, setProgress] = useState(0);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);
  
  const steps = [
    "Analyzing Scenes...",
    "Applying AI Effects...",
    "Generating AI Score...",
    "Syncing Beats...",
    "Encoding 1080p Video..."
  ];

  const startRendering = async () => {
    setStep(0);
    setProgress(0);
    setVideoUrl(null);

    for (let i = 0; i < steps.length; i++) {
      setStep(i);
      for (let p = 0; p <= 100; p += 5) {
        setProgress(p);
        await new Promise(r => setTimeout(r, 100 + Math.random() * 200));
      }
    }
    
    // Simulate a finished video URL
    setVideoUrl("https://assets.mixkit.co/videos/preview/mixkit-girl-in-neon-light-looking-at-camera-34546-large.mp4");
  };

  useEffect(() => {
    if (isOpen) {
      startRendering();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const handleDownload = async () => {
    if (!videoUrl) return;
    setIsDownloading(true);
    try {
      const response = await fetch(videoUrl);
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `webtoon-short-${Date.now()}.mp4`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (error) {
      console.error("Download failed:", error);
      const a = document.createElement('a');
      a.href = videoUrl;
      a.target = "_blank";
      a.download = `webtoon-short-${Date.now()}.mp4`;
      a.click();
    } finally {
      setIsDownloading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/90 backdrop-blur-xl">
      <motion.div 
        initial={{ scale: 0.9, opacity: 0, y: 20 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        className="w-full max-w-2xl glass p-8 rounded-[32px] border border-white/10 text-center overflow-hidden relative"
      >
        {!videoUrl ? (
          <div className="py-12">
            <div className="mb-8 relative inline-block">
              {timelineItems.length > 0 && (
                <div className="absolute inset-0 -z-10 opacity-20 blur-sm scale-110">
                  <Image 
                    src={timelineItems[0].thumbnail} 
                    alt="Preview" 
                    fill
                    className="object-cover rounded-full"
                    referrerPolicy="no-referrer"
                  />
                </div>
              )}
              <div className="w-32 h-32 rounded-full border-4 border-white/5 flex items-center justify-center bg-black/40 backdrop-blur-md">
                <Loader2 size={64} className="text-accent animate-spin" />
              </div>
              <div className="absolute inset-0 flex items-center justify-center">
                <span className="text-sm font-bold font-mono text-accent">{Math.floor(progress)}%</span>
              </div>
            </div>
            <h2 className="text-2xl font-black italic mb-2 tracking-tighter uppercase text-white">AI Rendering</h2>
            <p className="text-gray-400 text-sm mb-8 font-medium">{steps[step]}</p>
            
            <div className="w-full h-2 bg-white/5 rounded-full overflow-hidden mb-2">
              <motion.div 
                className="h-full bg-accent shadow-[0_0_15px_rgba(0,255,153,0.5)]"
                initial={{ width: 0 }}
                animate={{ width: `${progress}%` }}
              />
            </div>
            <div className="flex justify-between w-full text-[10px] font-mono text-gray-500 uppercase tracking-widest">
              <span>Progress</span>
              <span>{progress}%</span>
            </div>
          </div>
        ) : (
          <div className="py-8">
            <div className="relative w-full aspect-video rounded-2xl overflow-hidden mb-8 border border-white/10 shadow-2xl bg-black">
              <video 
                src={videoUrl || undefined} 
                autoPlay 
                loop 
                muted 
                className="w-full h-full object-cover"
              />
              <div className="absolute top-4 right-4 px-3 py-1 rounded-full bg-accent text-black text-[10px] font-bold uppercase tracking-widest">
                AI Preview
              </div>
            </div>
            
            <div className="w-16 h-16 rounded-full bg-accent/20 flex items-center justify-center text-accent mx-auto mb-6">
              <CheckCircle2 size={32} />
            </div>
            
            <h2 className="text-3xl font-black italic mb-2 tracking-tighter uppercase text-white">Short Ready!</h2>
            <p className="text-gray-400 text-sm mb-8">Your AI-enhanced webtoon short is ready for export.</p>
            
            <div className="flex gap-4">
              <button 
                onClick={onClose}
                className="flex-1 py-4 rounded-xl bg-white/5 text-white font-bold hover:bg-white/10 transition-all border border-white/10"
              >
                Back to Editor
              </button>
              <button 
                onClick={handleDownload}
                disabled={isDownloading}
                className="flex-1 py-4 rounded-xl bg-accent text-black font-bold hover:scale-105 transition-all shadow-[0_0_20px_rgba(0,255,153,0.3)] disabled:opacity-50 disabled:scale-100"
              >
                {isDownloading ? "Downloading..." : "Download MP4"}
              </button>
            </div>
          </div>
        )}
      </motion.div>
    </div>
  );
};

const LiveConversation = () => {
  const [isActive, setIsActive] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [messages, setMessages] = useState<{ role: 'user' | 'ai', text: string }[]>([]);

  const toggleConversation = () => {
    setIsActive(!isActive);
    if (!isActive) {
      setMessages([{ role: 'ai', text: "Hello! I'm your AI Creative Assistant. How can I help you with your webtoon today?" }]);
    }
  };

  return (
    <div className="fixed bottom-6 right-6 z-[60] flex flex-col items-end gap-4">
      <AnimatePresence>
        {isActive && (
          <motion.div 
            initial={{ opacity: 0, y: 20, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.9 }}
            className="w-80 glass border border-white/10 rounded-2xl overflow-hidden shadow-2xl flex flex-col h-96"
          >
            <div className="p-4 border-b border-white/10 bg-accent/5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-accent animate-pulse" />
                <span className="text-xs font-bold uppercase tracking-widest text-accent">AI Creative Assistant</span>
              </div>
              <button onClick={() => setIsActive(false)} className="text-gray-500 hover:text-white">
                <X size={16} />
              </button>
            </div>
            
            <div className="flex-1 overflow-y-auto p-4 space-y-4 scrollbar-hide">
              {messages.map((msg, i) => (
                <div key={i} className={cn(
                  "max-w-[80%] p-3 rounded-xl text-xs leading-relaxed",
                  msg.role === 'user' ? "ml-auto bg-accent text-black font-medium" : "bg-white/5 text-gray-300 border border-white/5"
                )}>
                  {msg.text}
                </div>
              ))}
            </div>

            <div className="p-4 border-t border-white/10 flex items-center gap-2">
              <button 
                onClick={() => setIsListening(!isListening)}
                className={cn(
                  "w-10 h-10 rounded-full flex items-center justify-center transition-all",
                  isListening ? "bg-red-500 text-white animate-pulse" : "bg-white/5 text-gray-400 hover:bg-white/10"
                )}
              >
                {isListening ? <MicOff size={18} /> : <Mic size={18} />}
              </button>
              <input 
                type="text" 
                placeholder="Ask anything..."
                className="flex-1 bg-white/5 border border-white/10 rounded-full px-4 py-2 text-xs focus:outline-none focus:border-accent transition-colors"
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && e.currentTarget.value) {
                    const text = e.currentTarget.value;
                    setMessages(prev => [...prev, { role: 'user', text }]);
                    e.currentTarget.value = '';
                    setTimeout(() => {
                      setMessages(prev => [...prev, { role: 'ai', text: "I'm analyzing your project... That's a great idea! I can help you with the timing and effects for that scene." }]);
                    }, 1000);
                  }
                }}
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <button 
        onClick={toggleConversation}
        className={cn(
          "w-14 h-14 rounded-full flex items-center justify-center shadow-2xl transition-all hover:scale-110 active:scale-95",
          isActive ? "bg-white text-black" : "bg-accent text-black shadow-[0_0_20px_rgba(0,255,153,0.3)]"
        )}
      >
        {isActive ? <X size={24} /> : <MessageSquare size={24} />}
      </button>
    </div>
  );
};


const SortableTimelineItem = ({ 
  item, 
  onRemove,
  onUpdateDuration
}: { 
  item: TimelineItem, 
  onRemove: (id: string) => void,
  onUpdateDuration: (id: string, newDuration: number) => void
}) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging
  } = useSortable({ id: item.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    width: `${item.duration * 40}px`, // 40px per second
  };

  const handleResize = (e: React.MouseEvent, direction: 'left' | 'right') => {
    e.stopPropagation();
    e.preventDefault();
    
    const startX = e.clientX;
    const startDuration = item.duration;
    
    const onMouseMove = (moveEvent: MouseEvent) => {
      const deltaX = moveEvent.clientX - startX;
      const deltaDuration = deltaX / 40;
      const newDuration = Math.max(0.5, startDuration + (direction === 'right' ? deltaDuration : -deltaDuration));
      onUpdateDuration(item.id, newDuration);
    };
    
    const onMouseUp = () => {
      document.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mouseup', onMouseUp);
    };
    
    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup', onMouseUp);
  };

  return (
    <div 
      ref={setNodeRef}
      style={style}
      className={cn(
        "h-full relative rounded-lg border border-white/10 overflow-hidden group cursor-grab active:cursor-grabbing hover:border-accent/50 transition-colors shrink-0",
        isDragging && "opacity-50 z-50 scale-105 shadow-2xl border-accent"
      )}
    >
      <div {...attributes} {...listeners} className="absolute inset-0">
        <Image 
          src={item.thumbnail} 
          alt={`Track Panel ${item.panelId}`}
          fill
          className="object-cover opacity-60 group-hover:opacity-100 transition-opacity"
          referrerPolicy="no-referrer"
        />
      </div>
      
      {/* Resize Handles */}
      <div 
        onMouseDown={(e) => handleResize(e, 'left')}
        className="absolute left-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-accent/50 z-20"
      />
      <div 
        onMouseDown={(e) => handleResize(e, 'right')}
        className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-accent/50 z-20"
      />

      {/* Remove Button */}
      <button 
        onClick={(e) => {
          e.stopPropagation();
          onRemove(item.id);
        }}
        className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/60 text-white opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center hover:bg-red-500/80 z-30"
      >
        <X size={12} />
      </button>

      <div className="absolute bottom-1 left-1 text-[8px] font-bold bg-black/60 px-1 py-0.5 rounded z-10">
        {item.duration.toFixed(1)}s
      </div>
    </div>
  );
};

const Timeline = ({ 
  items, 
  onItemsChange,
  onUpdateDuration,
  projectSounds,
  onRemoveSound,
  onAddSound,
  currentTime,
  onSeek,
  totalDuration
}: { 
  items: TimelineItem[], 
  onItemsChange: (items: TimelineItem[]) => void,
  onUpdateDuration: (id: string, newDuration: number) => void,
  projectSounds: Sound[],
  onRemoveSound: (id: string) => void,
  onAddSound: (sound: Sound) => void,
  currentTime: number,
  onSeek: (time: number) => void,
  totalDuration: number
}) => {
  const isMobile = useIsMobile();
  const { setNodeRef, isOver } = useDroppable({ id: 'timeline-droppable' });
  const timelineRef = React.useRef<HTMLDivElement>(null);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const handleTimelineClick = (e: React.MouseEvent) => {
    if (!timelineRef.current) return;
    const rect = timelineRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const scrollLeft = timelineRef.current.scrollLeft;
    const time = (x + scrollLeft) / 40;
    onSeek(Math.min(time, totalDuration));
  };

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isMagicLoading, setIsMagicLoading] = useState(false);
  const [isGeneratingMusic, setIsGeneratingMusic] = useState(false);
  const [beats, setBeats] = useState<number[]>([]);

  const handleAnalyzeAudio = async () => {
    if (projectSounds.length === 0) return;
    setIsAnalyzing(true);
    
    try {
      // Use Gemini to "analyze" the scene and suggest beats
      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: `Analyze this webtoon project with ${items.length} panels. Suggest 8-10 rhythmic beat timestamps (in seconds) for transitions that would feel cinematic. Return ONLY a JSON array of numbers.`,
        config: {
          responseMimeType: "application/json"
        }
      });
      
      const text = response.text;
      if (text) {
        const suggestedBeats = JSON.parse(text);
        if (Array.isArray(suggestedBeats)) {
          setBeats(suggestedBeats);
        } else {
          // Fallback
          setBeats([2.5, 5.2, 8.1, 11.4, 14.8, 18.2, 21.5, 24.9, 28.3]);
        }
      }
    } catch (err) {
      console.error("AI Analysis failed:", err);
      setBeats([2.5, 5.2, 8.1, 11.4, 14.8, 18.2, 21.5, 24.9, 28.3]);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleGenerateMusic = async (suggestedMood?: string) => {
    // Check if user has selected an API key for Lyria models
    if (typeof window !== 'undefined' && window.aistudio) {
      const hasKey = await window.aistudio.hasSelectedApiKey();
      if (!hasKey) {
        await window.aistudio.openSelectKey();
        // Proceeding after opening key selection (race condition handled as per guidelines)
      }
    }

    setIsGeneratingMusic(true);
    try {
      // Create a fresh instance to ensure it uses the most up-to-date API key
      const currentAi = new GoogleGenAI({ 
        apiKey: (typeof process !== 'undefined' && process.env.API_KEY) || process.env.NEXT_PUBLIC_GEMINI_API_KEY || "" 
      });

      const mood = suggestedMood || (items.length > 5 ? 'epic and fast-paced' : 'emotional and slow');
      const response = await currentAi.models.generateContentStream({
        model: "lyria-3-clip-preview",
        contents: `Generate a 30-second cinematic, atmospheric background track for a webtoon. The mood should be ${mood}.`,
        config: {
          responseModalities: [Modality.AUDIO]
        }
      });

      let audioBase64 = "";
      let mimeType = "audio/wav";

      for await (const chunk of response) {
        const parts = chunk.candidates?.[0]?.content?.parts;
        if (!parts) continue;
        for (const part of parts) {
          if (part.inlineData?.data) {
            if (!audioBase64 && part.inlineData.mimeType) {
              mimeType = part.inlineData.mimeType;
            }
            audioBase64 += part.inlineData.data;
          }
        }
      }

      if (audioBase64) {
        const binary = atob(audioBase64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
          bytes[i] = binary.charCodeAt(i);
        }
        const blob = new Blob([bytes], { type: mimeType });
        const audioUrl = URL.createObjectURL(blob);
        
        onAddSound({
          id: `ai-music-${Date.now()}`,
          title: "AI Generated Score",
          author: "AI",
          duration: "0:30",
          url: audioUrl,
          category: "AI"
        });
      }
    } catch (err) {
      console.error("Music generation failed:", err);
      // If the request fails with "Requested entity was not found", prompt for key selection again
      if (err instanceof Error && err.message.includes("Requested entity was not found") && typeof window !== 'undefined' && window.aistudio) {
        await window.aistudio.openSelectKey();
      }
    } finally {
      setIsGeneratingMusic(false);
    }
  };

  const handleAIMagic = async () => {
    if (items.length === 0) return;
    setIsMagicLoading(true);
    try {
      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: `Analyze this webtoon project with ${items.length} panels. 
        The goal is to create a viral, high-energy short for TikTok/Reels.
        Suggest for each panel: 
        1. A duration (between 1.5 and 5 seconds) to match a rhythmic beat.
        2. An effect from this list: [ken-burns, zoom-in, zoom-out, camera-shake, glitch-sync, light-leak, beat-flash]
        3. A mood for background music (e.g., "dark synthwave", "lo-fi hip-hop", "epic orchestral").
        Return JSON format: { "panels": [{ "duration": number, "effect": string }], "mood": string }`,
        config: {
          responseMimeType: "application/json"
        }
      });
      
      const text = response.text;
      if (text) {
        const data = JSON.parse(text);
        if (data.panels) {
          const newItems = items.map((item, i) => ({
            ...item,
            duration: data.panels[i]?.duration || item.duration,
            effect: data.panels[i]?.effect || item.effect
          }));
          onItemsChange(newItems);
        }
        
        // Trigger music generation with suggested mood
        if (data.mood) {
          await handleGenerateMusic(data.mood);
        } else {
          await handleGenerateMusic();
        }
        
        // Auto-sync beats after a short delay to allow music to be added
        setTimeout(() => {
          handleAnalyzeAudio();
        }, 2000);
      }

    } catch (err) {
      console.error("AI Magic failed:", err);
    } finally {
      setIsMagicLoading(false);
    }
  };

  return (
    <div className={cn(
      "glass border-t border-border flex flex-col overflow-hidden transition-all duration-500",
      isMobile ? "h-[35%]" : "h-[40%]"
    )}>
      {/* Timeline Header */}
      <div className="flex items-center justify-between px-4 md:px-6 py-2 md:py-3 border-b border-border bg-black/20">
        <div className="flex items-center gap-3 md:gap-6">
          <div className="flex items-center gap-2 text-accent">
            <Scissors size={14} className="md:w-4 md:h-4" />
            <span className="text-[10px] md:text-xs font-bold uppercase tracking-widest">Editor</span>
          </div>
          <div className="h-4 w-px bg-border hidden md:block" />
          <div className="text-[10px] md:text-xs font-mono text-gray-400">
            {formatTime(currentTime)} / {formatTime(totalDuration)}
          </div>
        </div>
        <div className="flex items-center gap-2 md:gap-4">
          <button 
            onClick={handleAIMagic}
            disabled={isMagicLoading || items.length === 0}
            className={cn(
              "flex items-center gap-2 px-3 py-1 rounded border text-[10px] font-bold uppercase transition-all",
              isMagicLoading 
                ? "bg-accent/10 border-accent/30 text-accent animate-pulse" 
                : "bg-accent/5 border-accent/30 text-accent hover:bg-accent/10"
            )}
          >
            {isMagicLoading ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />}
            {isMagicLoading ? "Analyzing..." : "AI Magic"}
          </button>
          <button 
            onClick={() => handleGenerateMusic()}
            disabled={isGeneratingMusic}
            className={cn(
              "flex items-center gap-2 px-3 py-1 rounded border text-[10px] font-bold uppercase transition-all",
              isGeneratingMusic 
                ? "bg-purple-500/10 border-purple-500/30 text-purple-400 animate-pulse" 
                : "bg-black/40 border-border text-gray-400 hover:text-white hover:border-purple-500/50"
            )}
          >
            <Music2 size={12} />
            {isGeneratingMusic ? "Generating..." : "AI Music"}
          </button>
          <button 
            id="ai-sync-btn"
            onClick={handleAnalyzeAudio}
            disabled={isAnalyzing || projectSounds.length === 0}
            className={cn(
              "flex items-center gap-2 px-3 py-1 rounded border text-[10px] font-bold uppercase transition-all",
              isAnalyzing 
                ? "bg-accent/10 border-accent/30 text-accent animate-pulse" 
                : projectSounds.length === 0
                  ? "bg-black/20 border-border text-gray-600 cursor-not-allowed"
                  : "bg-black/40 border-border text-gray-400 hover:text-white hover:border-accent/50"
            )}
          >
            <Zap size={12} />
            {isAnalyzing ? "Syncing..." : "AI Sync"}
          </button>
          <div className="flex bg-black/40 rounded-md p-1 border border-border">
            <button className="px-2 md:px-3 py-0.5 md:py-1 rounded bg-accent text-black text-[9px] md:text-[10px] font-bold">Time</button>
            <button className="px-2 md:px-3 py-0.5 md:py-1 rounded text-gray-400 text-[9px] md:text-[10px] font-bold hover:text-white">Story</button>
          </div>
          <button className="w-6 h-6 md:w-8 md:h-8 rounded-full bg-white/5 flex items-center justify-center hover:bg-white/10 transition-colors">
            <Plus size={14} className="md:w-4 md:h-4" />
          </button>
        </div>
      </div>

      {/* Timeline Tracks */}
      <div 
        ref={(node) => {
          setNodeRef(node);
          timelineRef.current = node;
        }}
        onClick={handleTimelineClick}
        className={cn(
          "flex-1 overflow-x-auto overflow-y-hidden scrollbar-hide relative p-6 transition-colors cursor-crosshair",
          isOver && "bg-accent/5"
        )}
      >
        <div className="min-w-full h-full flex flex-col gap-4 relative">
          
          {/* Time Markers */}
          <div className="absolute top-0 left-24 right-0 h-4 flex pointer-events-none">
            {Array.from({ length: Math.ceil(totalDuration) + 10 }).map((_, i) => (
              <div 
                key={i} 
                className="absolute flex flex-col items-center"
                style={{ left: `${i * 40}px` }}
              >
                <div className={cn("w-px bg-border", i % 5 === 0 ? "h-3" : "h-1.5")} />
                {i % 5 === 0 && <span className="text-[8px] text-gray-500 mt-1">{i}s</span>}
              </div>
            ))}
          </div>

          {/* Video Track */}
          <div className="h-24 relative flex items-center mt-4">
            <div className="absolute left-4 top-1/2 -translate-y-1/2 flex items-center gap-2 text-white/30 z-10 pointer-events-none">
              <Video size={14} />
              <span className="text-[10px] font-bold uppercase tracking-tighter">Video Track 1</span>
            </div>

            <div className="flex h-full gap-0 ml-24">
              <SortableContext items={items.map(i => i.id)} strategy={horizontalListSortingStrategy}>
                {items.map((item) => (
                  <SortableTimelineItem 
                    key={item.id} 
                    item={item} 
                    onRemove={(id) => onItemsChange(items.filter(i => i.id !== id))}
                    onUpdateDuration={onUpdateDuration}
                  />
                ))}
              </SortableContext>
              
              {items.length === 0 && (
                <div className="flex-1 flex items-center justify-center border-2 border-dashed border-white/10 rounded-xl text-white/20 text-xs font-bold uppercase tracking-widest">
                  Drag panels here to start
                </div>
              )}
            </div>
          </div>

          {/* Audio Track */}
          <div className="h-20 relative rounded-xl bg-accent/5 border border-accent/10 overflow-hidden group ml-24">
            <div className="absolute left-4 top-1/2 -translate-y-1/2 flex items-center gap-2 text-accent/50 z-10 pointer-events-none">
              <Music size={14} />
              <span className="text-[10px] font-bold uppercase tracking-tighter">Audio Tracks</span>
            </div>
            
            {/* Beat Markers */}
            {beats.map((beat, i) => (
              <div 
                key={i} 
                className="absolute top-0 bottom-0 w-0.5 bg-accent shadow-[0_0_10px_rgba(0,230,118,0.5)] z-20"
                style={{ left: `${beat * 40}px` }}
              >
                <div className="absolute -top-1 left-1/2 -translate-x-1/2 w-2 h-2 rotate-45 bg-accent" />
              </div>
            ))}

            {/* Added Sounds */}
            <div className="absolute inset-0 flex items-center gap-1">
              {projectSounds.map((sound) => (
                <div 
                  key={sound.id}
                  className="h-12 px-3 rounded-lg bg-accent/20 border border-accent/40 flex items-center justify-between gap-4 group/sound relative min-w-[120px]"
                >
                  <div className="flex flex-col">
                    <span className="text-[10px] font-bold text-accent truncate max-w-[80px]">{sound.title}</span>
                    <span className="text-[8px] text-accent/60">{sound.duration}</span>
                  </div>
                  <button 
                    onClick={() => onRemoveSound(sound.id)}
                    className="p-1 hover:bg-red-500/20 rounded text-red-500 opacity-0 group-hover/sound:opacity-100 transition-opacity"
                  >
                    <X size={12} />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Playhead */}
          <div 
            className="absolute top-0 bottom-0 w-px bg-accent z-50 pointer-events-none shadow-[0_0_8px_rgba(0,255,153,0.5)]" 
            style={{ left: `${96 + currentTime * 40}px` }}
          >
            <div className="absolute -top-1 -left-1.5 w-3 h-3 bg-accent rounded-full border-2 border-editor-bg" />
          </div>
        </div>
      </div>

      {/* Timeline Controls */}
      <div className="px-6 py-2 border-t border-border bg-black/40 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Volume2 size={14} className="text-gray-500" />
          <div className="w-24 h-1 bg-white/10 rounded-full overflow-hidden">
            <div className="w-[70%] h-full bg-accent" />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button className="p-2 hover:text-accent transition-colors"><MoreVertical size={16} /></button>
        </div>
      </div>
    </div>
  );
};

const AssetManager = ({ 
  isOpen, 
  onClose, 
  panels, 
  onAddSound 
}: { 
  isOpen: boolean, 
  onClose: () => void, 
  panels: Panel[], 
  onAddSound: (sound: Sound) => void
}) => {
  const [activeTab, setActiveTab] = useState<'panels' | 'audio' | 'effects'>('panels');
  const [searchTerm, setSearchTerm] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');

  const categories = useMemo(() => {
    if (activeTab === 'audio') {
      return ['All', ...new Set(SOUND_LIBRARY.map(s => s.category))];
    }
    if (activeTab === 'effects') {
      return ['All'];
    }
    return ['All'];
  }, [activeTab]);

  const filteredItems = useMemo(() => {
    if (activeTab === 'panels') {
      return panels.filter(p => p.id.toString().toLowerCase().includes(searchTerm.toLowerCase()));
    }
    if (activeTab === 'audio') {
      return SOUND_LIBRARY.filter(s => {
        const matchesSearch = s.title.toLowerCase().includes(searchTerm.toLowerCase()) || 
                             s.author.toLowerCase().includes(searchTerm.toLowerCase());
        const matchesCategory = selectedCategory === 'All' || s.category === selectedCategory;
        return matchesSearch && matchesCategory;
      });
    }
    if (activeTab === 'effects') {
      return EFFECTS.filter(e => e.name.toLowerCase().includes(searchTerm.toLowerCase()));
    }
    return [];
  }, [activeTab, panels, searchTerm, selectedCategory]);

  if (!isOpen) return null;

  return (
    <div className="absolute inset-0 z-[60] glass flex flex-col animate-in fade-in zoom-in duration-300">
      <div className="h-16 border-b border-border flex items-center justify-between px-6">
        <div className="flex items-center gap-6">
          <h2 className="text-lg font-bold tracking-tight">Asset Manager</h2>
          <div className="flex gap-1 bg-white/5 p-1 rounded-lg">
            {(['panels', 'audio', 'effects'] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => {
                  setActiveTab(tab);
                  setSelectedCategory('All');
                }}
                className={cn(
                  "px-4 py-1.5 rounded-md text-xs font-bold uppercase tracking-tighter transition-all",
                  activeTab === tab ? "bg-accent text-black" : "text-gray-400 hover:text-white"
                )}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>
        <button onClick={onClose} className="p-2 hover:bg-white/5 rounded-full transition-colors">
          <X size={20} />
        </button>
      </div>

      <div className="flex-1 flex overflow-hidden">
        {/* Sidebar Filters */}
        <div className="w-64 border-r border-border p-6 space-y-8">
          <div className="space-y-4">
            <h3 className="text-[10px] font-black uppercase tracking-[0.2em] text-gray-500">Search</h3>
            <div className="relative">
              <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" size={14} />
              <input 
                type="text" 
                placeholder={`Search ${activeTab}...`} 
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full bg-black/40 border border-border rounded-lg py-2.5 pl-9 pr-4 text-xs focus:outline-none focus:border-accent transition-colors"
              />
            </div>
          </div>

          {categories.length > 1 && (
            <div className="space-y-4">
              <h3 className="text-[10px] font-black uppercase tracking-[0.2em] text-gray-500">Categories</h3>
              <div className="space-y-1">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setSelectedCategory(cat)}
                    className={cn(
                      "w-full text-left px-3 py-2 rounded-md text-xs transition-all flex items-center justify-between group",
                      selectedCategory === cat ? "bg-accent/10 text-accent font-bold" : "text-gray-400 hover:text-white hover:bg-white/5"
                    )}
                  >
                    {cat}
                    {selectedCategory === cat && <CheckCircle2 size={12} />}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-4 pt-4 border-t border-border">
            <h3 className="text-[10px] font-black uppercase tracking-[0.2em] text-gray-500">View Mode</h3>
            <div className="flex gap-2">
              <button 
                onClick={() => setViewMode('grid')}
                className={cn(
                  "flex-1 py-2 rounded-md border flex items-center justify-center transition-all",
                  viewMode === 'grid' ? "bg-white/10 border-white/20 text-white" : "border-transparent text-gray-500 hover:text-white"
                )}
              >
                <Grid size={16} />
              </button>
              <button 
                onClick={() => setViewMode('list')}
                className={cn(
                  "flex-1 py-2 rounded-md border flex items-center justify-center transition-all",
                  viewMode === 'list' ? "bg-white/10 border-white/20 text-white" : "border-transparent text-gray-500 hover:text-white"
                )}
              >
                <List size={16} />
              </button>
            </div>
          </div>
        </div>

        {/* Main Content */}
        <div className="flex-1 overflow-y-auto p-8 scrollbar-hide">
          {filteredItems.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-gray-500 gap-4">
              <div className="w-16 h-16 rounded-full bg-white/5 flex items-center justify-center">
                <SearchIcon size={32} className="opacity-20" />
              </div>
              <p className="text-sm">No {activeTab} found matching your criteria</p>
            </div>
          ) : (
            <div className={cn(
              viewMode === 'grid' 
                ? "grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-6" 
                : "space-y-2"
            )}>
              {activeTab === 'panels' && (filteredItems as Panel[]).map((panel) => (
                <div 
                  key={panel.id}
                  className={cn(
                    "group relative bg-white/5 rounded-xl overflow-hidden border border-white/5 hover:border-accent/50 transition-all",
                    viewMode === 'grid' ? "aspect-[3/4]" : "h-20 flex items-center px-4 gap-4"
                  )}
                >
                  <div className={cn(
                    "relative overflow-hidden",
                    viewMode === 'grid' ? "w-full h-full" : "w-12 h-12 rounded-lg"
                  )}>
                    <Image 
                      src={panel.thumbnail} 
                      alt={`Panel ${panel.id}`} 
                      fill
                      className="object-cover group-hover:scale-110 transition-transform duration-500"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                  {viewMode === 'list' && (
                    <div className="flex-1">
                      <h4 className="text-sm font-bold">Panel {panel.id}</h4>
                      <p className="text-[10px] text-gray-500">Imported Asset</p>
                    </div>
                  )}
                  <div className={cn(
                    "absolute inset-0 bg-black/60 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity",
                    viewMode === 'list' && "relative opacity-100 bg-transparent"
                  )}>
                    <DraggablePanel panel={panel} />
                  </div>
                </div>
              ))}

              {activeTab === 'audio' && (filteredItems as Sound[]).map((sound) => (
                <div 
                  key={sound.id}
                  className={cn(
                    "group bg-white/5 rounded-xl border border-white/5 hover:border-accent/50 transition-all p-4",
                    viewMode === 'grid' ? "flex flex-col gap-4" : "flex items-center gap-6"
                  )}
                >
                  <div className="w-12 h-12 rounded-lg bg-accent/20 flex items-center justify-center text-accent group-hover:bg-accent group-hover:text-black transition-all">
                    <Music2 size={24} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h4 className="text-sm font-bold truncate">{sound.title}</h4>
                    <p className="text-xs text-gray-500 truncate">{sound.author}</p>
                    <div className="flex items-center gap-2 mt-1">
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/5 text-gray-400 uppercase tracking-widest">{sound.category}</span>
                      <span className="text-[10px] text-gray-500">{sound.duration}</span>
                    </div>
                  </div>
                  <button 
                    onClick={() => onAddSound(sound)}
                    className="w-full md:w-auto px-4 py-2 rounded-lg bg-white/5 hover:bg-accent hover:text-black text-xs font-bold transition-all flex items-center justify-center gap-2"
                  >
                    <Plus size={14} />
                    Add to Project
                  </button>
                </div>
              ))}

              {activeTab === 'effects' && (filteredItems as typeof EFFECTS).map((effect) => (
                <div 
                  key={effect.id}
                  className={cn(
                    "group bg-white/5 rounded-xl border border-white/5 hover:border-accent/50 transition-all p-4",
                    viewMode === 'grid' ? "flex flex-col items-center text-center gap-4" : "flex items-center gap-6"
                  )}
                >
                  <div className="w-16 h-16 rounded-2xl bg-accent/10 flex items-center justify-center text-accent group-hover:scale-110 transition-transform">
                    {/* @ts-expect-error cloneElement with size is valid for lucide icons */}
                    {React.cloneElement(effect.icon as React.ReactElement, { size: 32 })}
                  </div>
                  <div className="flex-1">
                    <h4 className="text-sm font-bold">{effect.name}</h4>
                    <p className="text-[10px] text-gray-500 mt-1 uppercase tracking-widest">Visual FX</p>
                  </div>
                  <button 
                    className="w-full md:w-auto px-4 py-2 rounded-lg bg-white/5 hover:bg-accent hover:text-black text-xs font-bold transition-all"
                  >
                    Preview
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default function Dashboard() {
  const isMobile = useIsMobile();
  const [mounted, setMounted] = useState(false);
  const [userToggledSidebar, setUserToggledSidebar] = useState<boolean | null>(null);
  const [panels, setPanels] = useState<Panel[]>(PANELS);
  const [timelineItems, setTimelineItems] = useState<TimelineItem[]>([]);
  const [projectSounds, setProjectSounds] = useState<Sound[]>([]);
  const [activeDragItem, setActiveDragItem] = useState<Panel | TimelineItem | string | number | null>(null);
  const [isRenderModalOpen, setIsRenderModalOpen] = useState(false);
  const [isAssetManagerOpen, setIsAssetManagerOpen] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  
  // Playback State
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  
  const totalDuration = useMemo(() => {
    return timelineItems.reduce((acc, item) => acc + item.duration, 0);
  }, [timelineItems]);

  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | undefined;
    if (isPlaying) {
      interval = setInterval(() => {
        setCurrentTime(prev => {
          if (prev >= totalDuration) {
            setIsPlaying(false);
            return totalDuration;
          }
          return prev + 0.1;
        });
      }, 100);
    }
    return () => clearInterval(interval);
  }, [isPlaying, totalDuration]);

  const handleAddSound = (sound: Sound) => {
    // Add sound with a unique ID for the project
    const newSound = { ...sound, id: `${sound.id}-${Date.now()}` };
    setProjectSounds(prev => [...prev, newSound]);
    
    // Auto-trigger analysis for better UX
    setTimeout(() => {
      const syncBtn = document.getElementById('ai-sync-btn');
      if (syncBtn) syncBtn.click();
    }, 500);
  };

  const handleApplyEffect = (effectId: string) => {
    setTimelineItems(prev => prev.map(item => ({ ...item, effect: effectId })));
  };

  const handleRemoveSound = (id: string) => {
    setProjectSounds(prev => prev.filter(s => s.id !== id));
  };

  const handleUpdateDuration = (id: string, newDuration: number) => {
    setTimelineItems(prev => prev.map(item => 
      item.id === id ? { ...item, duration: Math.max(0.5, newDuration) } : item
    ));
  };

  const [isExporting, setIsExporting] = useState(false);

  const handleExportProject = async () => {
    if (timelineItems.length === 0) {
      alert("No panels in timeline to export.");
      return;
    }

    setIsExporting(true);
    try {
      const zip = new JSZip();
      const folder = zip.folder("webtoon-panels");

      const fetchPromises = timelineItems.map(async (item, index) => {
        try {
          const response = await fetch(item.thumbnail, { mode: 'cors' });
          const blob = await response.blob();
          const extension = blob.type.split('/')[1] || 'jpg';
          folder?.file(`panel-${index + 1}.${extension}`, blob);
        } catch (error) {
          console.error(`Failed to fetch image for panel ${index + 1}:`, error);
        }
      });

      await Promise.all(fetchPromises);

      const content = await zip.generateAsync({ type: "blob" });
      const url = URL.createObjectURL(content);
      const a = document.createElement('a');
      a.href = url;
      a.download = `webtoon-panels-${Date.now()}.zip`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error("Export failed:", error);
      alert("Failed to export images. Please try again.");
    } finally {
      setIsExporting(false);
    }
  };

  useEffect(() => {
    setMounted(true);
  }, []);

  const isSidebarOpen = userToggledSidebar !== null ? userToggledSidebar : !isMobile;

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    })
  );

  const toggleSidebar = () => {
    setUserToggledSidebar(!isSidebarOpen);
  };

  const handleDragStart = (event: DragStartEvent) => {
    setActiveDragItem(event.active.data.current?.panel || event.active.id);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveDragItem(null);

    if (!over) return;

    // Case 1: Dragging from Sidebar to Timeline
    if (active.id.toString().startsWith('panel-') && over.id === 'timeline-droppable') {
      const panel = active.data.current?.panel;
      const newItem: TimelineItem = {
        id: `item-${Date.now()}`,
        panelId: panel.id,
        thumbnail: panel.thumbnail,
        duration: 3
      };
      setTimelineItems([...timelineItems, newItem]);
      return;
    }

    // Case 2: Reordering within Timeline
    if (active.id.toString().startsWith('item-') && over.id.toString().startsWith('item-')) {
      if (active.id !== over.id) {
        setTimelineItems((items) => {
          const oldIndex = items.findIndex((i) => i.id === active.id);
          const newIndex = items.findIndex((i) => i.id === over.id);
          return arrayMove(items, oldIndex, newIndex);
        });
      }
    }
  };

  const audioRef = React.useRef<HTMLAudioElement>(null);

  useEffect(() => {
    if (audioRef.current) {
      if (isPlaying) {
        // Ensure audio is synced with current time
        audioRef.current.currentTime = currentTime;
        const playPromise = audioRef.current.play();
        if (playPromise !== undefined) {
          playPromise.catch(error => {
            console.log("Autoplay prevented or audio failed:", error);
          });
        }
      } else {
        audioRef.current.pause();
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying]);

  // Sync audio position periodically if it drifts
  useEffect(() => {
    if (audioRef.current && isPlaying) {
      const drift = Math.abs(audioRef.current.currentTime - currentTime);
      if (drift > 0.3) {
        audioRef.current.currentTime = currentTime;
      }
    }
  }, [currentTime, isPlaying]);

  if (!mounted) return <div className="h-screen w-screen bg-editor-bg" />;

  return (
    <DndContext 
      sensors={sensors}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
    >
      <div className="flex flex-col h-screen w-screen overflow-hidden bg-editor-bg selection:bg-accent selection:text-black">
        {/* Hidden Audio Element */}
        <audio 
          ref={audioRef} 
          src={projectSounds[0]?.url || undefined} 
          loop 
          preload="auto"
          muted={isMuted}
        />
        {/* Top Navigation */}
        <header className="h-14 border-b border-border flex items-center justify-between px-4 md:px-6 glass z-50">
          <div className="flex items-center gap-3 md:gap-4">
            {isMobile && (
              <button 
                onClick={toggleSidebar}
                className="p-2 hover:bg-white/5 rounded-md transition-colors"
              >
                <Menu size={20} />
              </button>
            )}
            <div className="w-7 h-7 md:w-8 md:h-8 rounded bg-accent flex items-center justify-center text-black font-black italic text-sm md:text-base">W</div>
            <h1 className="text-xs md:text-sm font-bold tracking-tight truncate max-w-[120px] md:max-w-none">
              Webtoon Studio <span className="text-accent ml-1 md:ml-2 text-[8px] md:text-[10px] border border-accent/30 px-1 md:px-1.5 py-0.5 rounded uppercase">Pro</span>
            </h1>
          </div>
          
          <div className="flex items-center gap-3 md:gap-6">
            <nav className="hidden md:flex items-center gap-8">
              <a href="#" className={cn("text-xs font-medium transition-colors", !isAssetManagerOpen ? "text-accent" : "text-gray-400 hover:text-white")} onClick={() => setIsAssetManagerOpen(false)}>Editor</a>
              <button 
                onClick={() => setIsAssetManagerOpen(true)}
                className={cn("text-xs font-medium transition-colors", isAssetManagerOpen ? "text-accent" : "text-gray-400 hover:text-white")}
              >
                Assets
              </button>
              <button 
                onClick={handleExportProject}
                disabled={isExporting}
                className={cn(
                  "text-xs font-medium transition-colors flex items-center gap-2",
                  isExporting ? "text-accent cursor-not-allowed" : "text-gray-400 hover:text-white"
                )}
              >
                {isExporting ? (
                  <>
                    <Loader2 className="animate-spin" size={14} />
                    Exporting...
                  </>
                ) : (
                  'Export Project'
                )}
              </button>
            </nav>
            <button 
              onClick={() => setIsRenderModalOpen(true)}
              className="bg-accent text-black px-3 md:px-4 py-1 md:py-1.5 rounded-md text-[10px] md:text-xs font-bold hover:scale-105 transition-transform active:scale-95"
            >
              {isMobile ? 'Render' : 'Render Short'}
            </button>
          </div>
        </header>

        {/* Main Content Area */}
        <main className="flex-1 flex overflow-hidden relative">
          <Sidebar 
            isOpen={isSidebarOpen} 
            onToggle={toggleSidebar} 
            panels={panels}
            onAddPanels={(newPanels) => setPanels(prev => [...newPanels, ...prev])}
            onAddSound={handleAddSound}
            onApplyEffect={handleApplyEffect}
          />
          <PreviewPlayer 
            items={timelineItems} 
            currentTime={currentTime} 
            isPlaying={isPlaying} 
            isMuted={isMuted}
            onToggleMute={() => setIsMuted(!isMuted)}
            onTogglePlay={() => setIsPlaying(!isPlaying)}
            onSeek={setCurrentTime}
            totalDuration={totalDuration}
          />

          <AssetManager 
            isOpen={isAssetManagerOpen}
            onClose={() => setIsAssetManagerOpen(false)}
            panels={panels}
            onAddSound={handleAddSound}
          />
          
          {/* Mobile Sidebar Overlay */}
          <AnimatePresence>
            {isMobile && isSidebarOpen && (
              <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setUserToggledSidebar(false)}
                className="absolute inset-0 bg-black/60 backdrop-blur-sm z-30"
              />
            )}
          </AnimatePresence>
        </main>

        {/* Timeline Hero Section */}
        <Timeline 
          items={timelineItems} 
          onItemsChange={setTimelineItems} 
          onUpdateDuration={handleUpdateDuration}
          projectSounds={projectSounds}
          onRemoveSound={handleRemoveSound}
          onAddSound={handleAddSound}
          currentTime={currentTime}
          onSeek={setCurrentTime}
          totalDuration={totalDuration}
        />

        {/* Render Modal */}
        <RenderModal 
          isOpen={isRenderModalOpen} 
          onClose={() => setIsRenderModalOpen(false)} 
          timelineItems={timelineItems}
        />

        {/* AI Creative Assistant */}
        <LiveConversation />

        {/* Drag Overlay for visual feedback */}
        <DragOverlay dropAnimation={{
          sideEffects: defaultDropAnimationSideEffects({
            styles: {
              active: {
                opacity: '0.5',
              },
            },
          }),
        }}>
          {activeDragItem && typeof activeDragItem === 'object' && 'thumbnail' in activeDragItem ? (
            <div className="w-24 aspect-[3/4] rounded-lg overflow-hidden border-2 border-accent shadow-2xl scale-110">
              <Image 
                src={activeDragItem.thumbnail || `https://picsum.photos/seed/track-${'panelId' in activeDragItem ? activeDragItem.panelId : activeDragItem.id}/400/200`} 
                alt="Dragging item"
                fill
                className="object-cover"
                referrerPolicy="no-referrer"
              />
            </div>
          ) : null}
        </DragOverlay>
      </div>
    </DndContext>
  );
}
