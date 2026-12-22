import { useEffect, useRef, useState } from 'react';
import { Check, Copy, RotateCcw } from 'lucide-react';
import {
  DATASET_20_CLASS_ROWS,
  DATASET_TOTALS,
  EFFICIENTNET_B0_LAYERS,
  PYTHON_CODE_SNIPPETS,
} from '../data/curriculum';
import { SAMPLE_PRODUCE_ITEMS } from '../data/samples';

type SnippetKey = keyof typeof PYTHON_CODE_SNIPPETS;

const SNIPPET_TABS: Array<{ key: SnippetKey; label: string }> = [
  { key: 'preprocessing', label: 'Preprocessing' },
  { key: 'modelBuild', label: 'EfficientNet-B0 Build' },
  { key: 'fineTune', label: 'Stage 2 Fine-Tune' },
  { key: 'gradcam', label: 'Grad-CAM Tape' },
];

export function ArchitectureView() {
  const [selectedLayerId, setSelectedLayerId] = useState<string>('top-conv');
  const [stageMode, setStageMode] = useState<1 | 2>(2);
  const [snippetKey, setSnippetKey] = useState<SnippetKey>('modelBuild');
  const [copiedKey, setCopiedKey] = useState<SnippetKey | null>(null);

  // Interactive preprocessing simulator state
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [sampleIndex, setSampleIndex] = useState<number>(0);
  const [flipH, setFlipH] = useState<boolean>(false);
  const [rotationDeg, setRotationDeg] = useState<number>(0);
  const [zoom, setZoom] = useState<number>(1.0);
  const [contrast, setContrast] = useState<number>(100);
  const [brightness, setBrightness] = useState<number>(100);
  const [normMode, setNormMode] = useState<'efficientnet' | 'minus1to1' | 'imagenet'>('efficientnet');
  const [meanRgb, setMeanRgb] = useState<[number, number, number]>([128, 128, 128]);

  const selectedLayer =
    EFFICIENTNET_B0_LAYERS.find((l) => l.id === selectedLayerId) ?? EFFICIENTNET_B0_LAYERS[5];

  const activeSample = SAMPLE_PRODUCE_ITEMS[sampleIndex];

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (cancelled) return;
      const size = 224;
      canvas.width = size;
      canvas.height = size;
      ctx.save();
      ctx.fillStyle = '#E5EAE7';
      ctx.fillRect(0, 0, size, size);
      ctx.filter = `contrast(${contrast}%) brightness(${brightness}%)`;
      ctx.translate(size / 2, size / 2);
      ctx.rotate((rotationDeg * Math.PI) / 180);
      ctx.scale(flipH ? -zoom : zoom, zoom);

      const scale = Math.max(size / img.naturalWidth, size / img.naturalHeight);
      const drawW = img.naturalWidth * scale;
      const drawH = img.naturalHeight * scale;
      ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.restore();

      const data = ctx.getImageData(0, 0, size, size).data;
      let sumR = 0;
      let sumG = 0;
      let sumB = 0;
      const pixels = size * size;
      for (let i = 0; i < data.length; i += 4) {
        sumR += data[i];
        sumG += data[i + 1];
        sumB += data[i + 2];
      }
      setMeanRgb([sumR / pixels, sumG / pixels, sumB / pixels]);
    };
    img.src = activeSample.src;
    return () => {
      cancelled = true;
    };
  }, [activeSample.src, flipH, rotationDeg, zoom, contrast, brightness]);

  function formatNormalizedChannel(val: number, channelIdx: number): string {
    if (normMode === 'efficientnet') {
      return val.toFixed(1);
    }
    if (normMode === 'minus1to1') {
      return (val / 127.5 - 1).toFixed(3);
    }
    const means = [0.485, 0.456, 0.406];
    const stds = [0.229, 0.224, 0.225];
    return ((val / 255 - means[channelIdx]) / stds[channelIdx]).toFixed(3);
  }

  function resetAugmentations() {
    setFlipH(false);
    setRotationDeg(0);
    setZoom(1.0);
    setContrast(100);
    setBrightness(100);
  }

  async function handleCopyCode() {
    try {
      await navigator.clipboard.writeText(PYTHON_CODE_SNIPPETS[snippetKey]);
      setCopiedKey(snippetKey);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Clipboard unavailable in restricted sandbox
    }
  }

  return (
    <div className="flex flex-col gap-8">
      <div className="border-b border-[#DDE2DF] pb-5">
        <p className="text-xs font-medium text-[#52605A]">
          Objectives 1 &amp; 2 · Requirements, 20-Class Dataset &amp; Transfer Learning
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#111916] sm:text-3xl">
          EfficientNet-B0 Architecture &amp; Preprocessing Pipeline
        </h1>
      </div>

      {/* Section 1: Interactive Layer Inspector */}
      <section className="rounded-lg border border-[#DDE2DF] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E6EBE8] pb-4">
          <div>
            <h2 className="text-base font-semibold text-[#111916]">
              Transfer Learning Backbone &amp; Classification Head
            </h2>
            <p className="text-xs text-[#52605A]">
              Click any block to inspect tensor dimensions, parameter budget, and Stage {stageMode} trainability.
            </p>
          </div>
          <div className="inline-flex items-center gap-1 rounded-md bg-[#EBF0ED] p-1">
            <button
              type="button"
              onClick={() => setStageMode(1)}
              className={`rounded px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                stageMode === 1 ? 'bg-white text-[#111916] shadow-xs' : 'text-[#52605A] hover:text-[#111916]'
              }`}
            >
              Stage 1: Frozen Base
            </button>
            <button
              type="button"
              onClick={() => setStageMode(2)}
              className={`rounded px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                stageMode === 2 ? 'bg-white text-[#111916] shadow-xs' : 'text-[#52605A] hover:text-[#111916]'
              }`}
            >
              Stage 2: Fine-Tuned Top 30
            </button>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 lg:col-span-8">
            {EFFICIENTNET_B0_LAYERS.map((layer, index) => {
              const isTrainable = stageMode === 1 ? layer.trainableStage1 : layer.trainableStage2;
              const isSelected = selectedLayerId === layer.id;
              return (
                <button
                  key={layer.id}
                  type="button"
                  onClick={() => setSelectedLayerId(layer.id)}
                  className={`flex flex-col justify-between rounded-md border p-3 text-left transition-colors ${
                    isSelected
                      ? 'border-[#0D6E4E] bg-[#ECF6F1]'
                      : 'border-[#DDE2DF] bg-[#F9FBFA] hover:border-[#9EB0A6]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-mono text-[11px] text-[#66756F]">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <span
                      className={`text-[10px] font-medium ${
                        layer.gradCamTarget
                          ? 'text-[#B45309]'
                          : isTrainable
                            ? 'text-[#0D6E4E]'
                            : 'text-[#66756F]'
                      }`}
                    >
                      {layer.gradCamTarget
                        ? 'Grad-CAM'
                        : isTrainable
                          ? 'Trainable'
                          : 'Frozen'}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs font-semibold leading-snug text-[#111916]">
                    {layer.name}
                  </p>
                  <p className="mt-2 font-mono text-[11px] text-[#52605A] tabular-nums">
                    {layer.outputShape}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Layer detail panel */}
          <div className="flex flex-col justify-between rounded-md border border-[#DDE2DF] bg-[#F9FBFA] p-4 lg:col-span-4">
            <div>
              <p className="text-xs font-medium text-[#66756F]">Selected Block</p>
              <h3 className="mt-1 text-base font-semibold text-[#111916]">{selectedLayer.name}</h3>
              <p className="mt-2 text-xs leading-relaxed text-[#52605A]">{selectedLayer.summary}</p>
            </div>

            <dl className="mt-5 space-y-2.5 border-t border-[#E2E8E4] pt-4 text-xs">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[#66756F]">Input tensor</dt>
                <dd className="font-mono font-medium text-[#111916] tabular-nums">
                  {selectedLayer.inputShape}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[#66756F]">Output tensor</dt>
                <dd className="font-mono font-medium text-[#111916] tabular-nums">
                  {selectedLayer.outputShape}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[#66756F]">Parameters</dt>
                <dd className="font-mono font-medium text-[#111916] tabular-nums">
                  {selectedLayer.params}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[#66756F]">Stage {stageMode} status</dt>
                <dd
                  className={`font-medium ${
                    (stageMode === 1 ? selectedLayer.trainableStage1 : selectedLayer.trainableStage2)
                      ? 'text-[#0D6E4E]'
                      : 'text-[#52605A]'
                  }`}
                >
                  {(stageMode === 1 ? selectedLayer.trainableStage1 : selectedLayer.trainableStage2)
                    ? 'Weights updating'
                    : 'Weights frozen'}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </section>

      {/* Section 2: Interactive Preprocessing & Augmentation Simulator */}
      <section className="rounded-lg border border-[#DDE2DF] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E6EBE8] pb-4">
          <div>
            <h2 className="text-base font-semibold text-[#111916]">
              Image Preprocessing &amp; Augmentation Lab (224 × 224)
            </h2>
            <p className="text-xs text-[#52605A]">
              Preview how resizing, geometric augmentation, and channel normalization transform raw produce images into model input tensors.
            </p>
          </div>
          <button
            type="button"
            onClick={resetAugmentations}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#CFD7D2] bg-white px-3 py-1.5 text-xs font-medium text-[#111916] hover:bg-[#F6F8F7] whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset Transforms
          </button>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-12">
          <div className="flex flex-col items-center gap-3 md:col-span-4">
            <div className="overflow-hidden rounded-md border border-[#DDE2DF] bg-[#E5EAE7]">
              <canvas
                ref={canvasRef}
                width={224}
                height={224}
                className="h-[224px] w-[224px]"
                aria-label="Preprocessed 224 by 224 tensor preview"
              />
            </div>
            <p className="font-mono text-[11px] text-[#52605A] tabular-nums">
              Output Tensor: (1, 224, 224, 3) · float32
            </p>
            <div className="flex flex-wrap justify-center gap-1.5">
              {SAMPLE_PRODUCE_ITEMS.slice(0, 4).map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSampleIndex(idx)}
                  className={`rounded border px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                    sampleIndex === idx
                      ? 'border-[#0D6E4E] bg-[#ECF6F1] text-[#0D6E4E]'
                      : 'border-[#DDE2DF] bg-white text-[#52605A] hover:text-[#111916]'
                  }`}
                >
                  {item.produceType}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:col-span-8">
            <label className="flex flex-col gap-1.5 text-xs text-[#52605A]">
              <div className="flex justify-between">
                <span>Random rotation</span>
                <span className="font-mono text-[#111916] tabular-nums">{rotationDeg}°</span>
              </div>
              <input
                type="range"
                min={-30}
                max={30}
                step={1}
                value={rotationDeg}
                onChange={(e) => setRotationDeg(Number(e.target.value))}
                className="fv-slider w-full"
              />
            </label>

            <label className="flex flex-col gap-1.5 text-xs text-[#52605A]">
              <div className="flex justify-between">
                <span>Random zoom</span>
                <span className="font-mono text-[#111916] tabular-nums">{zoom.toFixed(2)}×</span>
              </div>
              <input
                type="range"
                min={0.85}
                max={1.35}
                step={0.01}
                value={zoom}
                onChange={(e) => setZoom(Number(e.target.value))}
                className="fv-slider w-full"
              />
            </label>

            <label className="flex flex-col gap-1.5 text-xs text-[#52605A]">
              <div className="flex justify-between">
                <span>Contrast jitter</span>
                <span className="font-mono text-[#111916] tabular-nums">{contrast}%</span>
              </div>
              <input
                type="range"
                min={70}
                max={140}
                step={1}
                value={contrast}
                onChange={(e) => setContrast(Number(e.target.value))}
                className="fv-slider w-full"
              />
            </label>

            <label className="flex flex-col gap-1.5 text-xs text-[#52605A]">
              <div className="flex justify-between">
                <span>Brightness jitter</span>
                <span className="font-mono text-[#111916] tabular-nums">{brightness}%</span>
              </div>
              <input
                type="range"
                min={70}
                max={135}
                step={1}
                value={brightness}
                onChange={(e) => setBrightness(Number(e.target.value))}
                className="fv-slider w-full"
              />
            </label>

            <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[#111916]">
                <input
                  type="checkbox"
                  checked={flipH}
                  onChange={(e) => setFlipH(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[#0D6E4E]"
                />
                <span>Horizontal flip</span>
              </label>

              <label className="inline-flex items-center gap-2 text-xs text-[#52605A]">
                <span>Scaling scheme</span>
                <select
                  value={normMode}
                  onChange={(e) =>
                    setNormMode(e.target.value as 'efficientnet' | 'minus1to1' | 'imagenet')
                  }
                  className="rounded border border-[#DDE2DF] bg-white px-2.5 py-1 text-xs font-medium text-[#111916]"
                >
                  <option value="efficientnet">EfficientNet [0, 255] internal</option>
                  <option value="minus1to1">Linear [-1.0, +1.0]</option>
                  <option value="imagenet">ImageNet z-score</option>
                </select>
              </label>
            </div>

            <div className="rounded-md border border-[#E2E8E4] bg-[#F9FBFA] p-3 text-xs sm:col-span-2">
              <p className="font-medium text-[#111916]">Mean Tensor Channel Values (live sample)</p>
              <div className="mt-2 grid grid-cols-3 gap-3 font-mono tabular-nums">
                <div>
                  <span className="text-[#BE123C]">R </span>
                  <span className="text-[#111916]">{formatNormalizedChannel(meanRgb[0], 0)}</span>
                </div>
                <div>
                  <span className="text-[#0D6E4E]">G </span>
                  <span className="text-[#111916]">{formatNormalizedChannel(meanRgb[1], 1)}</span>
                </div>
                <div>
                  <span className="text-[#1D4ED8]">B </span>
                  <span className="text-[#111916]">{formatNormalizedChannel(meanRgb[2], 2)}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 3: 20-Class Dataset Table */}
      <section className="rounded-lg border border-[#DDE2DF] bg-white p-5">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#E6EBE8] pb-4">
          <div>
            <h2 className="text-base font-semibold text-[#111916]">20-Class Produce Dataset Specification</h2>
            <p className="text-xs text-[#52605A]">
              10 produce categories × 2 freshness states · Stratified split: 70% train / 15% validation / 15% unseen test
            </p>
          </div>
          <p className="font-mono text-xs text-[#111916] tabular-nums">
            Total: {DATASET_TOTALS.total.toLocaleString()} ({DATASET_TOTALS.fresh.toLocaleString()} Fresh ·{' '}
            {DATASET_TOTALS.rotten.toLocaleString()} Rotten)
          </p>
        </div>

        <div className="mt-2 overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead>
              <tr className="border-b border-[#E6EBE8] text-[#66756F]">
                <th className="py-2.5 pr-4 font-medium">Produce Type</th>
                <th className="py-2.5 px-3 text-right font-medium">Fresh</th>
                <th className="py-2.5 px-3 text-right font-medium">Rotten</th>
                <th className="py-2.5 px-3 text-right font-medium">Total</th>
                <th className="py-2.5 px-3 font-medium">Key Spoilage Cue</th>
                <th className="py-2.5 pl-3 font-medium">Classification Challenge</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF2EF]">
              {DATASET_20_CLASS_ROWS.map((row) => (
                <tr key={row.id} className="hover:bg-[#F9FBFA]">
                  <td className="py-2.5 pr-4 font-medium text-[#111916]">{row.produceType}</td>
                  <td className="py-2.5 px-3 text-right font-mono text-[#0D6E4E] tabular-nums">
                    {row.freshCount.toLocaleString()}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-[#BE123C] tabular-nums">
                    {row.rottenCount.toLocaleString()}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-[#111916] tabular-nums">
                    {row.totalCount.toLocaleString()}
                  </td>
                  <td className="py-2.5 px-3 text-[#52605A]">{row.keyRotCue}</td>
                  <td className="py-2.5 pl-3 text-[#52605A]">{row.challenge}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Section 4: TensorFlow / Keras Reference Implementation */}
      <section className="rounded-lg border border-[#DDE2DF] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6EBE8] pb-3">
          <div className="flex flex-wrap items-center gap-1 rounded-md bg-[#EBF0ED] p-1">
            {SNIPPET_TABS.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setSnippetKey(tab.key)}
                className={`rounded px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  snippetKey === tab.key
                    ? 'bg-white text-[#111916] shadow-xs'
                    : 'text-[#52605A] hover:text-[#111916]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => void handleCopyCode()}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#CFD7D2] bg-white px-3 py-1.5 text-xs font-medium text-[#111916] hover:bg-[#F6F8F7] whitespace-nowrap"
          >
            {copiedKey === snippetKey ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#0D6E4E]" aria-hidden="true" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                Copy Python
              </>
            )}
          </button>
        </div>

        <pre className="mt-4 overflow-x-auto rounded-md bg-[#111916] p-4 font-mono text-[12px] leading-relaxed text-[#E7ECE9]">
          <code>{PYTHON_CODE_SNIPPETS[snippetKey]}</code>
        </pre>
      </section>
    </div>
  );
}
