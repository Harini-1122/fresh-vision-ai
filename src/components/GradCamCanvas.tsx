import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Eye, Layers, SplitSquareHorizontal } from 'lucide-react';
import type { AttentionRegion, GradCamColormap, ViewerMode } from '../types/inspection';
import {
  evaluateActivationField,
  getColormapCssGradient,
  renderGradCamCanvas,
} from '../utils/gradcam';

export interface GradCamCanvasHandle {
  exportSnapshotDataUrl: () => string | null;
}

interface GradCamCanvasProps {
  imageUrl: string;
  imageAlt: string;
  regions: AttentionRegion[];
  isLoading: boolean;
  hasPrediction: boolean;
}

const COLORMAP_OPTIONS: Array<{ value: GradCamColormap; label: string }> = [
  { value: 'jet', label: 'Jet' },
  { value: 'turbo', label: 'Turbo' },
  { value: 'viridis', label: 'Viridis' },
  { value: 'inferno', label: 'Inferno' },
];

export const GradCamCanvas = forwardRef<GradCamCanvasHandle, GradCamCanvasProps>(
  function GradCamCanvas({ imageUrl, imageAlt, regions, isLoading, hasPrediction }, ref) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const loadedImageRef = useRef<HTMLImageElement | null>(null);

    const [mode, setMode] = useState<ViewerMode>('overlay');
    const [colormap, setColormap] = useState<GradCamColormap>('turbo');
    const [opacity, setOpacity] = useState<number>(0.62);
    const [threshold, setThreshold] = useState<number>(0.18);
    const [showMarkers, setShowMarkers] = useState<boolean>(true);
    const [splitPosition, setSplitPosition] = useState<number>(0.5);
    const [imageReady, setImageReady] = useState<boolean>(false);
    const [imageError, setImageError] = useState<boolean>(false);
    const [probe, setProbe] = useState<{ x: number; y: number; value: number } | null>(null);

    useImperativeHandle(ref, () => ({
      exportSnapshotDataUrl: () => {
        const canvas = canvasRef.current;
        if (!canvas || !loadedImageRef.current) return null;
        try {
          return canvas.toDataURL('image/jpeg', 0.88);
        } catch {
          return null;
        }
      },
    }));

    useEffect(() => {
      setImageReady(false);
      setImageError(false);
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        loadedImageRef.current = img;
        setImageReady(true);
      };
      img.onerror = () => {
        loadedImageRef.current = null;
        setImageError(true);
      };
      img.src = imageUrl;
    }, [imageUrl]);

    useEffect(() => {
      const canvas = canvasRef.current;
      const img = loadedImageRef.current;
      if (!canvas || !img || !imageReady) return;

      renderGradCamCanvas({
        canvas,
        image: img,
        regions: hasPrediction ? regions : [],
        colormap,
        opacity,
        threshold,
        mode: hasPrediction ? mode : 'original',
        showMarkers: hasPrediction && showMarkers,
        splitPosition,
      });
    }, [imageReady, regions, colormap, opacity, threshold, mode, showMarkers, splitPosition, hasPrediction]);

    function handleMouseMove(event: React.MouseEvent<HTMLCanvasElement>) {
      const canvas = canvasRef.current;
      if (!canvas || !hasPrediction || regions.length === 0) return;
      const rect = canvas.getBoundingClientRect();
      const nx = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
      const ny = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height));
      const val = evaluateActivationField(nx, ny, regions);
      setProbe({ x: nx, y: ny, value: val });
    }

    return (
      <div className="flex flex-col gap-3">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 rounded-md bg-[#EBF0ED] p-1">
            <button
              type="button"
              onClick={() => setMode('overlay')}
              disabled={!hasPrediction}
              className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors disabled:opacity-45 ${
                mode === 'overlay' && hasPrediction
                  ? 'bg-white text-[#111916] shadow-xs'
                  : 'text-[#52605A] hover:text-[#111916]'
              }`}
            >
              <Layers className="h-3.5 w-3.5" aria-hidden="true" />
              Overlay
            </button>
            <button
              type="button"
              onClick={() => setMode('original')}
              className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                mode === 'original' || !hasPrediction
                  ? 'bg-white text-[#111916] shadow-xs'
                  : 'text-[#52605A] hover:text-[#111916]'
              }`}
            >
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              Original
            </button>
            <button
              type="button"
              onClick={() => setMode('split')}
              disabled={!hasPrediction}
              className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors disabled:opacity-45 ${
                mode === 'split' && hasPrediction
                  ? 'bg-white text-[#111916] shadow-xs'
                  : 'text-[#52605A] hover:text-[#111916]'
              }`}
            >
              <SplitSquareHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              Split
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs text-[#52605A]">
            <label className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <span>Colormap</span>
              <select
                value={colormap}
                onChange={(e) => setColormap(e.target.value as GradCamColormap)}
                disabled={!hasPrediction}
                className="rounded border border-[#DDE2DF] bg-white px-2 py-1 text-xs font-medium text-[#111916] focus:border-[#0D6E4E] focus:outline-none disabled:opacity-50"
              >
                {COLORMAP_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap">
              <input
                type="checkbox"
                checked={showMarkers}
                onChange={(e) => setShowMarkers(e.target.checked)}
                disabled={!hasPrediction}
                className="h-3.5 w-3.5 rounded border-[#CBD4CF] accent-[#0D6E4E]"
              />
              <span>Region markers</span>
            </label>
          </div>
        </div>

        {/* Canvas viewport */}
        <div className="relative overflow-hidden rounded-lg border border-[#DDE2DF] bg-[#E8ECEA] aspect-[4/3] w-full">
          {!imageError ? (
            <canvas
              ref={canvasRef}
              width={800}
              height={600}
              aria-label={imageAlt}
              onMouseMove={handleMouseMove}
              onMouseLeave={() => setProbe(null)}
              className="h-full w-full cursor-crosshair object-cover"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-6 text-center text-sm text-[#52605A]">
              <p className="font-medium text-[#111916]">
                {imageUrl ? 'Unable to render specimen image' : 'Uploaded image stored only on original device'}
              </p>
              <p className="text-xs max-w-sm">
                {imageUrl
                  ? 'Choose another sample below or upload a valid JPEG, PNG, or WebP file.'
                  : 'To stay lightweight and fast, Firestore syncs classification scores, indicators, notes, and Grad-CAM coordinates without storing raw image blobs.'}
              </p>
            </div>
          )}

          {isLoading && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 bg-[#111916]/55 backdrop-blur-[2px]">
              <div className="h-7 w-7 animate-spin rounded-full border-2 border-white/30 border-t-white" />
              <p className="text-xs font-medium tracking-wide text-white">
                Running freshness classification and attention localization...
              </p>
            </div>
          )}

          {probe && hasPrediction && !isLoading && (
            <div className="pointer-events-none absolute bottom-3 left-3 rounded bg-[#111916]/85 px-2.5 py-1 font-mono text-[11px] text-white tabular-nums">
              x: {probe.x.toFixed(2)} · y: {probe.y.toFixed(2)} · α: {probe.value.toFixed(2)}
            </div>
          )}
        </div>

        {/* Heatmap controls & colorbar */}
        <div className="grid grid-cols-1 gap-4 border-t border-[#E6EBE8] pt-3 sm:grid-cols-3">
          <label className="flex flex-col gap-1.5 text-xs text-[#52605A]">
            <div className="flex items-center justify-between">
              <span>Overlay opacity</span>
              <span className="font-mono text-[#111916] tabular-nums">{Math.round(opacity * 100)}%</span>
            </div>
            <input
              type="range"
              min={0.1}
              max={0.95}
              step={0.05}
              value={opacity}
              onChange={(e) => setOpacity(Number(e.target.value))}
              disabled={!hasPrediction}
              className="fv-slider w-full disabled:opacity-45"
            />
          </label>

          <label className="flex flex-col gap-1.5 text-xs text-[#52605A]">
            <div className="flex items-center justify-between">
              <span>Activation threshold</span>
              <span className="font-mono text-[#111916] tabular-nums">{threshold.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min={0.0}
              max={0.75}
              step={0.02}
              value={threshold}
              onChange={(e) => setThreshold(Number(e.target.value))}
              disabled={!hasPrediction}
              className="fv-slider w-full disabled:opacity-45"
            />
          </label>

          {mode === 'split' && hasPrediction ? (
            <label className="flex flex-col gap-1.5 text-xs text-[#52605A]">
              <div className="flex items-center justify-between">
                <span>Split divider</span>
                <span className="font-mono text-[#111916] tabular-nums">{Math.round(splitPosition * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.1}
                max={0.9}
                step={0.01}
                value={splitPosition}
                onChange={(e) => setSplitPosition(Number(e.target.value))}
                className="fv-slider w-full"
              />
            </label>
          ) : (
            <div className="flex flex-col justify-center gap-1.5 text-xs text-[#52605A]">
              <div className="flex items-center justify-between">
                <span>Grad-CAM scale</span>
                <span className="font-mono text-[11px] tabular-nums">Low → High</span>
              </div>
              <div
                className="h-2.5 w-full rounded-sm border border-[#DDE2DF]"
                style={{ background: getColormapCssGradient(colormap) }}
              />
              <div className="flex items-center justify-between font-mono text-[10px] text-[#66756F] tabular-nums">
                <span>0.00</span>
                <span>0.50</span>
                <span>1.00</span>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }
);
