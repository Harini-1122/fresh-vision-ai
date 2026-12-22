import type { AttentionRegion, GradCamColormap } from '../types/inspection';

type RgbTuple = [number, number, number];

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function interpolateStops(t: number, stops: Array<[number, RgbTuple]>): RgbTuple {
  const clamped = Math.max(0, Math.min(1, t));
  for (let i = 0; i < stops.length - 1; i++) {
    const [t0, c0] = stops[i];
    const [t1, c1] = stops[i + 1];
    if (clamped >= t0 && clamped <= t1) {
      const f = (clamped - t0) / (t1 - t0);
      return [
        Math.round(lerp(c0[0], c1[0], f)),
        Math.round(lerp(c0[1], c1[1], f)),
        Math.round(lerp(c0[2], c1[2], f)),
      ];
    }
  }
  return stops[stops.length - 1][1];
}

const COLORMAPS: Record<GradCamColormap, Array<[number, RgbTuple]>> = {
  jet: [
    [0.0, [0, 0, 130]],
    [0.25, [0, 102, 255]],
    [0.5, [0, 224, 150]],
    [0.75, [255, 220, 0]],
    [1.0, [214, 24, 24]],
  ],
  turbo: [
    [0.0, [48, 18, 59]],
    [0.22, [65, 114, 232]],
    [0.45, [40, 200, 150]],
    [0.7, [238, 188, 34]],
    [0.88, [226, 78, 22]],
    [1.0, [122, 4, 3]],
  ],
  viridis: [
    [0.0, [68, 1, 84]],
    [0.25, [59, 82, 139]],
    [0.5, [33, 145, 140]],
    [0.75, [94, 201, 98]],
    [1.0, [253, 231, 37]],
  ],
  inferno: [
    [0.0, [0, 0, 4]],
    [0.25, [87, 16, 110]],
    [0.5, [188, 55, 84]],
    [0.75, [249, 142, 9]],
    [1.0, [252, 255, 164]],
  ],
};

export function sampleColormap(value: number, colormap: GradCamColormap): RgbTuple {
  return interpolateStops(value, COLORMAPS[colormap]);
}

export function getColormapCssGradient(colormap: GradCamColormap): string {
  const stops = COLORMAPS[colormap]
    .map(([pos, [r, g, b]]) => `rgb(${r}, ${g}, ${b}) ${Math.round(pos * 100)}%`)
    .join(', ');
  return `linear-gradient(90deg, ${stops})`;
}

export function evaluateActivationField(
  nx: number,
  ny: number,
  regions: AttentionRegion[]
): number {
  if (!regions.length) return 0;
  let value = 0;
  for (const r of regions) {
    const dx = nx - r.x;
    const dy = ny - r.y;
    const sigma = Math.max(0.04, r.radius * 0.72);
    const contrib = r.intensity * Math.exp(-(dx * dx + dy * dy) / (2 * sigma * sigma));
    value = Math.max(value, contrib);
    // Gentle additive overlap for clustered decay spots
    value = Math.min(1, value + contrib * 0.14);
  }
  return Math.min(1, Math.max(0, value));
}

export function renderGradCamCanvas(params: {
  canvas: HTMLCanvasElement;
  image: HTMLImageElement;
  regions: AttentionRegion[];
  colormap: GradCamColormap;
  opacity: number;
  threshold: number;
  mode: 'overlay' | 'original' | 'split';
  showMarkers: boolean;
  splitPosition?: number;
}): void {
  const {
    canvas,
    image,
    regions,
    colormap,
    opacity,
    threshold,
    mode,
    showMarkers,
    splitPosition = 0.5,
  } = params;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const width = canvas.width;
  const height = canvas.height;
  ctx.clearRect(0, 0, width, height);

  // Draw base image preserving aspect ratio (cover-centered inside frame)
  const imgAspect = image.naturalWidth / Math.max(1, image.naturalHeight);
  const canvasAspect = width / Math.max(1, height);
  let drawW = width;
  let drawH = height;
  let offsetX = 0;
  let offsetY = 0;

  if (imgAspect > canvasAspect) {
    drawH = height;
    drawW = height * imgAspect;
    offsetX = (width - drawW) / 2;
  } else {
    drawW = width;
    drawH = width / imgAspect;
    offsetY = (height - drawH) / 2;
  }

  ctx.drawImage(image, offsetX, offsetY, drawW, drawH);

  if (mode === 'original' || regions.length === 0) return;

  // Build heatmap on a lower-resolution offscreen canvas for smooth bilinear upsampling
  const gridW = 140;
  const gridH = Math.max(96, Math.round((gridW * height) / Math.max(1, width)));
  const heatCanvas = document.createElement('canvas');
  heatCanvas.width = gridW;
  heatCanvas.height = gridH;
  const heatCtx = heatCanvas.getContext('2d');
  if (!heatCtx) return;

  const imgData = heatCtx.createImageData(gridW, gridH);
  const data = imgData.data;

  for (let py = 0; py < gridH; py++) {
    const cy = ((py + 0.5) / gridH) * height;
    const ny = (cy - offsetY) / Math.max(1, drawH);
    for (let px = 0; px < gridW; px++) {
      const cx = ((px + 0.5) / gridW) * width;
      const nx = (cx - offsetX) / Math.max(1, drawW);
      const idx = (py * gridW + px) * 4;

      if (nx < 0 || nx > 1 || ny < 0 || ny > 1) {
        data[idx + 3] = 0;
        continue;
      }

      const raw = evaluateActivationField(nx, ny, regions);
      if (raw < threshold) {
        data[idx + 3] = 0;
        continue;
      }

      const norm = Math.min(1, (raw - threshold) / Math.max(0.05, 1 - threshold));
      const [r, g, b] = sampleColormap(raw, colormap);
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = Math.round(Math.pow(norm, 0.72) * opacity * 255);
    }
  }

  heatCtx.putImageData(imgData, 0, 0);

  ctx.save();
  if (mode === 'split') {
    const splitX = Math.round(width * Math.max(0.05, Math.min(0.95, splitPosition)));
    ctx.beginPath();
    ctx.rect(splitX, 0, width - splitX, height);
    ctx.clip();
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(heatCanvas, 0, 0, width, height);
  ctx.restore();

  if (mode === 'split') {
    const splitX = Math.round(width * Math.max(0.05, Math.min(0.95, splitPosition)));
    ctx.save();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(splitX, 0);
    ctx.lineTo(splitX, height);
    ctx.stroke();

    ctx.fillStyle = 'rgba(17, 25, 22, 0.78)';
    ctx.fillRect(10, 10, 68, 22);
    ctx.fillRect(width - 82, 10, 72, 22);
    ctx.font = '500 11px "IBM Plex Mono", monospace';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText('Original', 17, 25);
    ctx.fillText('Grad-CAM', width - 74, 25);
    ctx.restore();
  }

  if (showMarkers) {
    ctx.save();
    regions.forEach((region, index) => {
      const rx = offsetX + region.x * drawW;
      const ry = offsetY + region.y * drawH;
      if (mode === 'split' && rx < width * splitPosition) return;

      ctx.beginPath();
      ctx.arc(rx, ry, 5, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#111916';
      ctx.stroke();

      const tag = `${index + 1}. ${region.label}`;
      ctx.font = '500 11px "DM Sans", sans-serif';
      const textW = ctx.measureText(tag).width;
      const boxW = textW + 12;
      const boxH = 20;
      const bx = Math.min(width - boxW - 6, Math.max(6, rx + 9));
      const by = Math.min(height - boxH - 6, Math.max(6, ry - 10));

      ctx.fillStyle = 'rgba(17, 25, 22, 0.84)';
      ctx.fillRect(bx, by, boxW, boxH);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(tag, bx + 6, by + 13.5);
    });
    ctx.restore();
  }
}

export async function createThumbnailDataUrl(sourceUrl: string, maxDim = 240): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve('');
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg', 0.78));
    };
    img.onerror = () => resolve('');
    img.src = sourceUrl;
  });
}

export async function fileOrUrlToBase64(
  src: string
): Promise<{ base64: string; mimeType: string }> {
  const response = await fetch(src);
  const blob = await response.blob();
  const mimeType = blob.type || 'image/jpeg';
  const base64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      resolve(result.replace(/^data:[^;]+;base64,/, ''));
    };
    reader.onerror = () => reject(new Error('Failed to encode sample image.'));
    reader.readAsDataURL(blob);
  });
  return { base64, mimeType };
}
