import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_DECODED_BYTES = 8 * 1024 * 1024;
const PORT = Number(process.env.PORT) || 3000;

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const PRODUCE_INSPECTION_SCHEMA = {
  type: 'object',
  properties: {
    isValidProduce: {
      type: 'boolean',
      description:
        'True if the image clearly depicts a fruit or vegetable suitable for freshness inspection; false for non-food items, blank/corrupted frames, screenshots, documents, or people.',
    },
    rejectionReason: {
      type: 'string',
      description: 'If isValidProduce is false, brief factual explanation of why the image was rejected. Empty string if valid.',
    },
    produceType: {
      type: 'string',
      description: 'Specific produce name (e.g., Apple, Banana, Orange, Tomato, Potato, Strawberry, Bell Pepper, Cucumber, Mango, Grape, or other identified fruit/vegetable).',
    },
    freshness: {
      type: 'string',
      enum: ['Fresh', 'Rotten', 'Uncertain'],
      description: 'Primary freshness classification. Use Rotten if visible spoilage, mold, dark enzymatic rot, sunken bruising, mushy collapse, or severe dehydration is present.',
    },
    predictedClass: {
      type: 'string',
      description: 'Combined label such as "Fresh Apple", "Rotten Tomato", or "Uncertain Produce".',
    },
    confidence: {
      type: 'number',
      description: 'Model confidence score between 0.0 and 1.0 calibrated to visual clarity and spoilage certainty.',
    },
    surfaceQualityScore: {
      type: 'integer',
      description: '0 to 100 surface integrity index (100 = pristine, crisp skin; 0 = severe widespread mold/rot).',
    },
    topClasses: {
      type: 'array',
      description: 'Top 5 candidate classes from the 20-class produce taxonomy ordered by descending probability (should roughly sum to 1.0).',
      items: {
        type: 'object',
        properties: {
          label: { type: 'string' },
          probability: { type: 'number' },
        },
        required: ['label', 'probability'],
      },
    },
    visualIndicators: {
      type: 'array',
      description: '3 to 5 concise, objective visual inspection findings grounded directly in the image pixels.',
      items: { type: 'string' },
    },
    shelfLifeEstimate: {
      type: 'string',
      description: 'Estimated remaining usable shelf life (e.g., "5–7 days refrigerated (4 °C)" or "0 days — discard immediately").',
    },
    storageRecommendation: {
      type: 'string',
      description: 'Concise handling and cold-chain storage recommendation for retail or warehouse staff.',
    },
    actionDisposition: {
      type: 'string',
      enum: ['Approve for Sale', 'Inspect Manually', 'Quarantine / Reject'],
      description: 'Recommended quality-control disposition.',
    },
    attentionRegions: {
      type: 'array',
      description:
        '2 to 5 normalized spatial activation regions (coordinates in [0, 1] relative to image width and height) pointing precisely to the visual regions driving the freshness decision (e.g., mold clusters, dark rot lesions, split peels, bruising, or clean healthy skin/stem when Fresh).',
      items: {
        type: 'object',
        properties: {
          x: { type: 'number', description: 'Normalized horizontal center 0.0 (left) to 1.0 (right).' },
          y: { type: 'number', description: 'Normalized vertical center 0.0 (top) to 1.0 (bottom).' },
          radius: { type: 'number', description: 'Normalized Gaussian spread radius between 0.06 and 0.28.' },
          intensity: { type: 'number', description: 'Relative Grad-CAM activation weight between 0.35 and 1.0.' },
          label: { type: 'string', description: 'Short descriptive tag for the observed feature (e.g., "Surface mold patch", "Intact glossy peel").' },
        },
        required: ['x', 'y', 'radius', 'intensity', 'label'],
      },
    },
  },
  required: [
    'isValidProduce',
    'rejectionReason',
    'produceType',
    'freshness',
    'predictedClass',
    'confidence',
    'surfaceQualityScore',
    'topClasses',
    'visualIndicators',
    'shelfLifeEstimate',
    'storageRecommendation',
    'actionDisposition',
    'attentionRegions',
  ],
};

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function estimateBase64Bytes(base64: string): number {
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.floor((base64.length * 3) / 4) - padding;
}

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '12mb' }));

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'FreshVision AI Inspection Server',
    model: 'gemini-helium',
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    supportedMimeTypes: Array.from(ALLOWED_MIME_TYPES),
    maxDecodedBytes: MAX_DECODED_BYTES,
    timestamp: new Date().toISOString(),
  });
});

app.post('/api/inspect', async (req, res) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured on the server. Add your key in Settings > Secrets.',
      });
      return;
    }

    const body = req.body ?? {};
    const rawBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';
    const rawMime = typeof body.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : '';
    const mimeType = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
    const sampleName = typeof body.sampleName === 'string' ? body.sampleName.trim().slice(0, 120) : 'Uploaded Sample';

    if (!rawBase64) {
      res.status(400).json({ error: 'No image data provided. Upload a JPEG, PNG, or WebP produce photograph.' });
      return;
    }

    if (!ALLOWED_MIME_TYPES.has(mimeType)) {
      res.status(400).json({
        error: `Unsupported image format "${mimeType || 'unknown'}". Accepted formats: image/jpeg, image/png, image/webp.`,
      });
      return;
    }

    const cleanBase64 = rawBase64.replace(/^data:[^;]+;base64,/, '');
    if (!/^[A-Za-z0-9+/=\s]+$/.test(cleanBase64)) {
      res.status(400).json({ error: 'Malformed base64 image payload.' });
      return;
    }

    const normalizedBase64 = cleanBase64.replace(/\s+/g, '');
    const decodedBytes = estimateBase64Bytes(normalizedBase64);
    if (decodedBytes <= 64) {
      res.status(400).json({ error: 'Image payload is too small or empty to inspect.' });
      return;
    }
    if (decodedBytes > MAX_DECODED_BYTES) {
      res.status(413).json({
        error: `Image exceeds the 8 MB maximum decoded limit (${(decodedBytes / (1024 * 1024)).toFixed(2)} MB received).`,
      });
      return;
    }

    const startedAt = Date.now();
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You are FreshVision AI, a strict agricultural computer-vision quality inspector trained on a 20-class produce freshness taxonomy (Fresh/Rotten pairs of Apple, Banana, Orange, Tomato, Potato, Strawberry, Bell Pepper, Cucumber, Mango, Grape — while also accurately identifying other fruits or vegetables if uploaded). Inspect ONLY what is visually present in the image pixels. For attentionRegions, place normalized (x, y) coordinates accurately on the exact pixel locations of mold, dark rot lesions, bruising, shriveled skin, splits, or clean glossy skin areas that determine the freshness verdict so the Grad-CAM overlay highlights the actual evidence regions. Reject non-produce images honestly by setting isValidProduce to false.',
      input: [
        {
          type: 'image',
          mime_type: mimeType,
          data: normalizedBase64,
        },
        {
          type: 'text',
          text: `Inspect sample "${sampleName}" for produce type, Fresh vs Rotten classification, calibrated confidence, top 5 class probabilities, surface quality score (0-100), objective visual indicators, shelf life, storage recommendation, disposition, and normalized Grad-CAM attention regions.`,
        },
      ],
      store: false,
      generation_config: {
        thinking_level: 'low',
      },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: PRODUCE_INSPECTION_SCHEMA,
      },
    });

    const rawJsonText = interaction.output_text?.trim();
    if (!rawJsonText) {
      res.status(502).json({ error: 'Vision model returned an empty response. Please retry.' });
      return;
    }

    const jsonText = rawJsonText
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/, '')
      .trim();

    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(jsonText) as Record<string, unknown>;
    } catch {
      res.status(502).json({ error: 'Vision model returned malformed JSON. Please retry.' });
      return;
    }

    const topClasses = Array.isArray(parsed.topClasses)
      ? parsed.topClasses
          .slice(0, 5)
          .map((item) => {
            const obj = item as { label?: unknown; probability?: unknown };
            return {
              label: typeof obj.label === 'string' ? obj.label.slice(0, 60) : 'Unknown',
              probability: clamp(Number(obj.probability), 0, 1),
            };
          })
          .sort((a, b) => b.probability - a.probability)
      : [];

    const attentionRegions = Array.isArray(parsed.attentionRegions)
      ? parsed.attentionRegions.slice(0, 6).map((item) => {
          const obj = item as {
            x?: unknown;
            y?: unknown;
            radius?: unknown;
            intensity?: unknown;
            label?: unknown;
          };
          return {
            x: clamp(Number(obj.x), 0.05, 0.95),
            y: clamp(Number(obj.y), 0.05, 0.95),
            radius: clamp(Number(obj.radius), 0.06, 0.3),
            intensity: clamp(Number(obj.intensity), 0.25, 1.0),
            label: typeof obj.label === 'string' ? obj.label.slice(0, 64) : 'Salient region',
          };
        })
      : [];

    const visualIndicators = Array.isArray(parsed.visualIndicators)
      ? parsed.visualIndicators
          .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
          .slice(0, 6)
          .map((item) => item.trim().slice(0, 180))
      : [];

    const freshnessRaw = parsed.freshness;
    const freshness =
      freshnessRaw === 'Fresh' || freshnessRaw === 'Rotten' || freshnessRaw === 'Uncertain'
        ? freshnessRaw
        : 'Uncertain';

    const dispositionRaw = parsed.actionDisposition;
    const actionDisposition =
      dispositionRaw === 'Approve for Sale' ||
      dispositionRaw === 'Inspect Manually' ||
      dispositionRaw === 'Quarantine / Reject'
        ? dispositionRaw
        : freshness === 'Fresh'
          ? 'Approve for Sale'
          : freshness === 'Rotten'
            ? 'Quarantine / Reject'
            : 'Inspect Manually';

    const inferenceMs = Date.now() - startedAt;

    res.json({
      isValidProduce: Boolean(parsed.isValidProduce),
      rejectionReason: typeof parsed.rejectionReason === 'string' ? parsed.rejectionReason.slice(0, 300) : '',
      produceType: typeof parsed.produceType === 'string' ? parsed.produceType.slice(0, 60) : 'Unknown',
      freshness,
      predictedClass: typeof parsed.predictedClass === 'string' ? parsed.predictedClass.slice(0, 80) : `${freshness} Produce`,
      confidence: clamp(Number(parsed.confidence), 0, 1),
      surfaceQualityScore: Math.round(clamp(Number(parsed.surfaceQualityScore), 0, 100)),
      topClasses,
      visualIndicators,
      shelfLifeEstimate:
        typeof parsed.shelfLifeEstimate === 'string' ? parsed.shelfLifeEstimate.slice(0, 120) : 'Manual assessment required',
      storageRecommendation:
        typeof parsed.storageRecommendation === 'string'
          ? parsed.storageRecommendation.slice(0, 300)
          : 'Hold in standard cold storage pending review.',
      actionDisposition,
      attentionRegions,
      inferenceMs,
      mimeType,
      decodedBytes,
      modelUsed: 'gemini-helium',
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unexpected server inspection error';
    console.error('Inspection route error:', message);
    const lower = message.toLowerCase();
    if (lower.includes('api_key') || lower.includes('permission_denied') || lower.includes('403')) {
      res.status(403).json({
        error: 'API key rejected or missing permission. Verify GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }
    if (lower.includes('resource_exhausted') || lower.includes('429')) {
      res.status(429).json({
        error: 'Inspection quota temporarily reached. Please wait a moment and try again.',
      });
      return;
    }
    res.status(500).json({ error: `Inspection failed: ${message}` });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FreshVision AI server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start FreshVision AI server:', err);
  process.exit(1);
});
