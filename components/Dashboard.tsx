'use client';

import Image from 'next/image';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  ImagePlus,
  Play,
  Trash2,
  Upload,
  Volume2,
  Pause,
  Wand2,
  Scissors,
  Sparkles,
  Monitor,
  Smartphone,
  MoveHorizontal,
  Film,
  Music2,
  Layers3
} from 'lucide-react';
import JSZip from 'jszip';

interface Panel {
  id: string;
  thumbnail: string;
  duration: number;
  zoom: number;
  effect: 'none' | 'zoom-in' | 'zoom-out' | 'flash';
  caption: string;
}

const DEFAULT_DURATION = 3;

export default function Dashboard() {
  const [panels, setPanels] = useState<Panel[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isExporting, setIsExporting] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [previewFormat, setPreviewFormat] = useState<'vertical' | 'desktop'>('vertical');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const playbackRef = useRef<number | null>(null);

  const currentPanel = panels[currentIndex] ?? null;

  const totalDuration = useMemo(
    () => panels.reduce((sum, panel) => sum + panel.duration, 0),
    [panels]
  );

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth < 1024) {
        setSidebarOpen(false);
      } else {
        setSidebarOpen(true);
      }
    };

    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const openPicker = () => fileInputRef.current?.click();

  const stopPlayback = () => {
    if (playbackRef.current) {
      window.clearTimeout(playbackRef.current);
      playbackRef.current = null;
    }
    setIsPlaying(false);
  };

  const playSequence = (startIndex = 0) => {
    if (panels.length === 0) return;
    stopPlayback();
    setIsPlaying(true);
    setCurrentIndex(startIndex);

    const run = (index: number) => {
      if (index >= panels.length) {
        stopPlayback();
        return;
      }
      setCurrentIndex(index);
      playbackRef.current = window.setTimeout(() => run(index + 1), panels[index].duration * 1000);
    };

    run(startIndex);
  };

  const addPanels = (newPanels: Panel[]) => {
    setPanels((prev) => [...prev, ...newPanels]);
  };

  const createPanel = (id: string, thumbnail: string): Panel => ({
    id,
    thumbnail,
    duration: DEFAULT_DURATION,
    zoom: 100,
    effect: 'none',
    caption: ''
  });

  const handleFiles = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    if (files.length === 0) return;

    const nextPanels: Panel[] = [];

    for (const file of files) {
      if (file.name.toLowerCase().endsWith('.cbz') || file.name.toLowerCase().endsWith('.zip')) {
        const zip = await JSZip.loadAsync(file);
        const entries = Object.entries(zip.files)
          .filter(([name, entry]) => !entry.dir && /\.(jpg|jpeg|png|webp)$/i.test(name))
          .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));

        for (const [name, entry] of entries) {
          const blob = await entry.async('blob');
          const url = URL.createObjectURL(blob);
          nextPanels.push(createPanel(`${Date.now()}-${name}`, url));
        }
        continue;
      }

      if (!file.type.startsWith('image/')) continue;

      const fileUrl = URL.createObjectURL(file);
      const img = new window.Image();
      img.src = fileUrl;

      await new Promise<void>((resolve) => {
        img.onload = () => {
          if (img.height > img.width * 2) {
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');

            if (!ctx) {
              nextPanels.push(createPanel(`${Date.now()}-${file.name}`, fileUrl));
              resolve();
              return;
            }

            const panelHeight = img.width * 1.9;
            const count = Math.ceil(img.height / panelHeight);

            for (let i = 0; i < count; i++) {
              canvas.width = img.width;
              canvas.height = Math.min(panelHeight, img.height - i * panelHeight);
              ctx.clearRect(0, 0, canvas.width, canvas.height);
              ctx.drawImage(
                img,
                0,
                i * panelHeight,
                img.width,
                canvas.height,
                0,
                0,
                img.width,
                canvas.height
              );

              nextPanels.push(
                createPanel(
                  `${Date.now()}-${file.name}-${i}`,
                  canvas.toDataURL('image/jpeg', 0.92)
                )
              );
            }

            URL.revokeObjectURL(fileUrl);
          } else {
            nextPanels.push(createPanel(`${Date.now()}-${file.name}`, fileUrl));
          }

          resolve();
        };

        img.onerror = () => {
          URL.revokeObjectURL(fileUrl);
          resolve();
        };
      });
    }

    addPanels(nextPanels);
    event.target.value = '';
  };

  const removePanel = (id: string) => {
    stopPlayback();
    setPanels((prev) => prev.filter((panel) => panel.id !== id));
    setCurrentIndex((prev) => Math.max(0, Math.min(prev, panels.length - 2)));
  };

  const updatePanel = (id: string, updates: Partial<Panel>) => {
    setPanels((prev) => prev.map((panel) => (panel.id === id ? { ...panel, ...updates } : panel)));
  };

  const movePanel = (index: number, direction: -1 | 1) => {
    setPanels((prev) => {
      const next = [...prev];
      const target = index + direction;
      if (target < 0 || target >= next.length) return prev;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });

    setCurrentIndex((prev) => {
      if (prev === index) return index + direction;
      if (prev === index + direction) return index;
      return prev;
    });
  };

  const quickAutoEdit = () => {
    setPanels((prev) =>
      prev.map((panel, index) => ({
        ...panel,
        duration: Math.max(1.5, Number((2 + (index % 3) * 0.6).toFixed(1))),
        zoom: 105 + ((index % 4) * 5),
        effect: index % 3 === 0 ? 'zoom-in' : index % 3 === 1 ? 'zoom-out' : 'flash'
      }))
    );
  };

  const exportPanels = async () => {
    if (panels.length === 0) {
      alert("Importe d'abord des images.");
      return;
    }

    setIsExporting(true);
    try {
      const zip = new JSZip();
      const folder = zip.folder('webtoon-panels');

      const jobs = panels.map(async (panel, index) => {
        const response = await fetch(panel.thumbnail);
        const blob = await response.blob();
        const extension = blob.type.split('/')[1] || 'jpg';
        folder?.file(`panel-${String(index + 1).padStart(3, '0')}.${extension}`, blob);
      });

      await Promise.all(jobs);

      folder?.file(
        'timeline.json',
        JSON.stringify(
          panels.map((panel, index) => ({
            order: index + 1,
            duration: panel.duration,
            zoom: panel.zoom,
            effect: panel.effect,
            caption: panel.caption
          })),
          null,
          2
        )
      );

      const content = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(content);
      const a = document.createElement('a');
      a.href = url;
      a.download = `webtoon-export-${Date.now()}.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error(error);
      alert("L'export a échoué.");
    } finally {
      setIsExporting(false);
    }
  };

  const previewFrameClass =
    previewFormat === 'vertical'
      ? 'aspect-[9/16] max-w-[360px]'
      : 'aspect-video max-w-[720px]';

  const previewImageStyle = currentPanel
    ? {
        transform: `scale(${currentPanel.zoom / 100})`,
        transition: 'transform 0.5s ease'
      }
    : undefined;

  const effectOverlayClass =
    currentPanel?.effect === 'flash'
      ? 'after:absolute after:inset-0 after:bg-white/10'
      : '';

  return (
    <div className="min-h-screen bg-[#0f1013] text-white">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,.cbz,.zip"
        multiple
        className="hidden"
        onChange={handleFiles}
      />

      <header className="sticky top-0 z-30 border-b border-white/10 bg-black/50 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1600px] flex-col gap-4 px-4 py-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h1 className="text-2xl font-black tracking-tight">Webtoon Studio Pro</h1>
            <p className="text-sm text-white/60">
              Responsive, vertical webtoon editor with CapCut-style quick tools
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setPreviewFormat('vertical')}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold ${
                previewFormat === 'vertical' ? 'bg-accent text-black' : 'border border-white/15 text-white/80'
              }`}
            >
              <Smartphone size={16} />
              Vertical
            </button>
            <button
              onClick={() => setPreviewFormat('desktop')}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold ${
                previewFormat === 'desktop' ? 'bg-accent text-black' : 'border border-white/15 text-white/80'
              }`}
            >
              <Monitor size={16} />
              Desktop
            </button>
            <button
              onClick={quickAutoEdit}
              disabled={panels.length === 0}
              className="inline-flex items-center gap-2 rounded-lg border border-white/15 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              <Sparkles size={16} />
              Auto Edit
            </button>
            <button
              onClick={openPicker}
              className="inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2 font-semibold text-black"
            >
              <Upload size={16} />
              Importer
            </button>
            <button
              onClick={exportPanels}
              disabled={isExporting || panels.length === 0}
              className="inline-flex items-center gap-2 rounded-lg border border-white/15 px-4 py-2 font-semibold text-white disabled:opacity-50"
            >
              <Download size={16} />
              {isExporting ? 'Export...' : 'Exporter'}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-[1600px] flex-col gap-4 px-4 py-4 xl:px-6">
        <div className="grid gap-4 xl:grid-cols-[340px_minmax(0,1fr)]">
          <aside className="rounded-3xl border border-white/10 bg-white/5 p-4">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-xs font-bold uppercase tracking-[0.25em] text-white/60">Assets</h2>
                <p className="text-sm text-white/50">{panels.length} panel(s)</p>
              </div>
              <button
                onClick={() => setSidebarOpen((prev) => !prev)}
                className="rounded-lg border border-white/10 px-3 py-2 text-xs text-white/70 xl:hidden"
              >
                {sidebarOpen ? 'Masquer' : 'Afficher'}
              </button>
            </div>

            {(sidebarOpen || typeof window === 'undefined') && (
              <>
                {panels.length === 0 ? (
                  <button
                    onClick={openPicker}
                    className="flex h-56 w-full flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-white/15 text-white/60"
                  >
                    <ImagePlus size={28} />
                    <span>Importer des images ou un CBZ</span>
                  </button>
                ) : (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-2">
                    {panels.map((panel, index) => (
                      <div
                        key={panel.id}
                        className={`rounded-2xl border p-2 ${
                          index === currentIndex
                            ? 'border-accent bg-accent/10'
                            : 'border-white/10 bg-black/20'
                        }`}
                      >
                        <button
                          onClick={() => {
                            stopPlayback();
                            setCurrentIndex(index);
                          }}
                          className="relative block aspect-[9/16] w-full overflow-hidden rounded-xl"
                        >
                          <Image src={panel.thumbnail} alt={`Panel ${index + 1}`} fill className="object-cover" unoptimized />
                        </button>

                        <div className="mt-2 flex items-center justify-between gap-1">
                          <button
                            onClick={() => movePanel(index, -1)}
                            className="rounded-md border border-white/10 px-2 py-1 text-xs text-white/70"
                          >
                            ←
                          </button>
                          <button
                            onClick={() => movePanel(index, 1)}
                            className="rounded-md border border-white/10 px-2 py-1 text-xs text-white/70"
                          >
                            →
                          </button>
                          <button
                            onClick={() => removePanel(panel.id)}
                            className="rounded-md p-2 text-red-400 hover:bg-red-500/10"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </aside>

          <section className="space-y-4">
            <div className="grid gap-4 2xl:grid-cols-[minmax(0,1fr)_360px]">
              <div className="rounded-3xl border border-white/10 bg-white/5 p-4 sm:p-6">
                <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div>
                    <h2 className="text-xs font-bold uppercase tracking-[0.25em] text-white/60">Preview</h2>
                    <p className="text-sm text-white/50">
                      Format {previewFormat === 'vertical' ? '9:16 mobile/webtoon short' : '16:9 desktop'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={() => (isPlaying ? stopPlayback() : playSequence(currentIndex))}
                      disabled={panels.length === 0}
                      className="inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2 font-semibold text-black disabled:opacity-50"
                    >
                      {isPlaying ? <Pause size={16} /> : <Play size={16} />}
                      {isPlaying ? 'Pause' : 'Lire'}
                    </button>
                    <div className="inline-flex items-center gap-2 rounded-xl border border-white/10 px-3 py-2 text-sm text-white/70">
                      <Volume2 size={16} />
                      Audio bientôt
                    </div>
                  </div>
                </div>

                <div className="flex flex-col items-center gap-4">
                  <div
                    className={`relative w-full overflow-hidden rounded-[28px] border border-white/10 bg-black shadow-2xl ${previewFrameClass}`}
                  >
                    {currentPanel ? (
                      <div className={`relative h-full w-full overflow-hidden ${effectOverlayClass}`}>
                        <Image
                          src={currentPanel.thumbnail}
                          alt="Preview"
                          fill
                          className="object-cover"
                          style={previewImageStyle}
                          unoptimized
                        />
                        {currentPanel.caption ? (
                          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 to-transparent p-4 text-center">
                            <p className="mx-auto max-w-[80%] rounded-full bg-black/50 px-4 py-2 text-sm font-medium">
                              {currentPanel.caption}
                            </p>
                          </div>
                        ) : null}
                      </div>
                    ) : (
                      <div className="flex h-full items-center justify-center text-center text-white/40">
                        Aucune image importée
                      </div>
                    )}

                    <div className="absolute left-3 top-3 rounded-full bg-black/50 px-3 py-1 text-xs font-medium">
                      {previewFormat === 'vertical' ? '1080 × 1920' : '1920 × 1080'}
                    </div>
                  </div>

                  <div className="grid w-full gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
                      <div className="text-xs uppercase tracking-[0.2em] text-white/50">Panels</div>
                      <div className="mt-2 text-2xl font-bold">{panels.length}</div>
                    </div>
                    <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
                      <div className="text-xs uppercase tracking-[0.2em] text-white/50">Durée</div>
                      <div className="mt-2 text-2xl font-bold">{totalDuration}s</div>
                    </div>
                    <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
                      <div className="text-xs uppercase tracking-[0.2em] text-white/50">Effet</div>
                      <div className="mt-2 text-sm text-white/70">{currentPanel?.effect ?? 'none'}</div>
                    </div>
                    <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
                      <div className="text-xs uppercase tracking-[0.2em] text-white/50">Zoom</div>
                      <div className="mt-2 text-sm text-white/70">{currentPanel?.zoom ?? 100}%</div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="rounded-3xl border border-white/10 bg-white/5 p-4 sm:p-5">
                <div className="mb-4">
                  <h2 className="text-xs font-bold uppercase tracking-[0.25em] text-white/60">Quick Tools</h2>
                  <p className="text-sm text-white/50">Style CapCut : édition rapide et simple</p>
                </div>

                {currentPanel ? (
                  <div className="space-y-5">
                    <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
                      <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
                        <Scissors size={16} />
                        Duration
                      </div>
                      <input
                        type="range"
                        min={1}
                        max={8}
                        step={0.5}
                        value={currentPanel.duration}
                        onChange={(e) => updatePanel(currentPanel.id, { duration: Number(e.target.value) })}
                        className="w-full"
                      />
                      <div className="mt-2 text-sm text-white/70">{currentPanel.duration}s</div>
                    </div>

                    <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
                      <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
                        <MoveHorizontal size={16} />
                        Zoom
                      </div>
                      <input
                        type="range"
                        min={100}
                        max={140}
                        step={1}
                        value={currentPanel.zoom}
                        onChange={(e) => updatePanel(currentPanel.id, { zoom: Number(e.target.value) })}
                        className="w-full"
                      />
                      <div className="mt-2 text-sm text-white/70">{currentPanel.zoom}%</div>
                    </div>

                    <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
                      <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
                        <Wand2 size={16} />
                        Effect
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        {(['none', 'zoom-in', 'zoom-out', 'flash'] as const).map((effect) => (
                          <button
                            key={effect}
                            onClick={() => updatePanel(currentPanel.id, { effect })}
                            className={`rounded-xl px-3 py-2 text-sm ${
                              currentPanel.effect === effect
                                ? 'bg-accent text-black'
                                : 'border border-white/10 text-white/70'
                            }`}
                          >
                            {effect}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
                      <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
                        <Film size={16} />
                        Caption
                      </div>
                      <input
                        type="text"
                        value={currentPanel.caption}
                        onChange={(e) => updatePanel(currentPanel.id, { caption: e.target.value })}
                        placeholder="Texte à afficher..."
                        className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-sm text-white outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
                        <div className="mb-2 flex items-center gap-2 text-sm font-semibold">
                          <Layers3 size={16} />
                          Overlay
                        </div>
                        <p className="text-xs text-white/60">Caption + flash + zoom</p>
                      </div>
                      <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
                        <div className="mb-2 flex items-center gap-2 text-sm font-semibold">
                          <Music2 size={16} />
                          Audio
                        </div>
                        <p className="text-xs text-white/60">UI prête pour ajout futur</p>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-2xl border border-dashed border-white/10 p-6 text-sm text-white/50">
                    Importe des images pour activer les outils d’édition.
                  </div>
                )}
              </div>
            </div>

            <section className="rounded-3xl border border-white/10 bg-white/5 p-4 sm:p-5">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-xs font-bold uppercase tracking-[0.25em] text-white/60">Timeline</h2>
                  <p className="text-sm text-white/50">Approche inspirée CapCut pour ordinateur et mobile</p>
                </div>
                <div className="text-sm text-white/60">{panels.length} clips</div>
              </div>

              {panels.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-white/10 p-8 text-center text-white/50">
                  La timeline apparaîtra après import d’images ou de CBZ.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <div className="flex min-w-max gap-3 pb-2">
                    {panels.map((panel, index) => (
                      <button
                        key={panel.id}
                        onClick={() => setCurrentIndex(index)}
                        className={`w-40 rounded-2xl border p-2 text-left ${
                          index === currentIndex ? 'border-accent bg-accent/10' : 'border-white/10 bg-black/20'
                        }`}
                      >
                        <div className="relative mb-2 aspect-[9/16] overflow-hidden rounded-xl">
                          <Image src={panel.thumbnail} alt={`Timeline ${index + 1}`} fill className="object-cover" unoptimized />
                        </div>
                        <div className="text-xs font-semibold text-white/80">Clip {index + 1}</div>
                        <div className="mt-1 text-[11px] text-white/50">
                          {panel.duration}s • {panel.effect} • {panel.zoom}%
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </section>
          </section>
        </div>
      </main>
    </div>
  );
}
