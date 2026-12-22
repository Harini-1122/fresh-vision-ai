import { useState } from 'react';
import { CheckCircle2, Clock, Play, XCircle } from 'lucide-react';
import { SAMPLE_PRODUCE_ITEMS } from '../data/samples';
import type { InspectionRecord } from '../types/inspection';
import { fileOrUrlToBase64, renderGradCamCanvas } from '../utils/gradcam';
import { buildCsvContent, generateSinglePdfDocument } from '../utils/reports';

type TestStatus = 'idle' | 'running' | 'pass' | 'fail';

interface TestCaseResult {
  id: string;
  name: string;
  category: string;
  description: string;
  status: TestStatus;
  durationMs?: number;
  detail: string;
}

const INITIAL_TESTS: TestCaseResult[] = [
  {
    id: 'api-health',
    name: 'Backend Health & Readiness',
    category: 'Component',
    description: 'Verifies GET /api/health returns 200 OK and reports Gemini key readiness.',
    status: 'idle',
    detail: 'Not run yet.',
  },
  {
    id: 'invalid-mime',
    name: 'Unsupported File Type Rejection',
    category: 'Input Guard',
    description: 'Sends mimeType "text/plain" to POST /api/inspect and verifies HTTP 400 rejection.',
    status: 'idle',
    detail: 'Not run yet.',
  },
  {
    id: 'malformed-payload',
    name: 'Empty / Malformed Base64 Rejection',
    category: 'Input Guard',
    description: 'Sends corrupt base64 string and asserts clean error response without server crash.',
    status: 'idle',
    detail: 'Not run yet.',
  },
  {
    id: 'gradcam-canvas',
    name: 'Grad-CAM Heatmap Synthesis',
    category: 'Explainability',
    description: 'Renders synthetic multi-region Gaussian heatmap onto HTML5 canvas and asserts valid pixels.',
    status: 'idle',
    detail: 'Not run yet.',
  },
  {
    id: 'csv-export',
    name: 'CSV RFC-4180 Report Serialization',
    category: 'Reporting',
    description: 'Validates commas and quotes escape cleanly in generated inspection CSV rows.',
    status: 'idle',
    detail: 'Not run yet.',
  },
  {
    id: 'pdf-export',
    name: 'PDF Certificate Generation',
    category: 'Reporting',
    description: 'Instantiates jsPDF + autoTable document and verifies non-empty binary output.',
    status: 'idle',
    detail: 'Not run yet.',
  },
  {
    id: 'local-storage',
    name: 'Local History Persistence Round-Trip',
    category: 'Storage',
    description: 'Writes, parses, and removes a temporary key from browser localStorage.',
    status: 'idle',
    detail: 'Not run yet.',
  },
  {
    id: 'e2e-predict',
    name: 'End-to-End Fresh Apple Classification',
    category: 'End-to-End',
    description: 'Encodes the reference studio apple image, calls POST /api/inspect, and verifies valid Fresh verdict + regions.',
    status: 'idle',
    detail: 'Not run yet.',
  },
];

const MOCK_REPORT_RECORD: InspectionRecord = {
  id: 'FV-TEST-001',
  sampleName: 'Apple, "Gala" Lot #42',
  timestamp: new Date().toISOString(),
  imageUrl: SAMPLE_PRODUCE_ITEMS[0].src,
  thumbnailDataUrl: '',
  notes: 'Automated verification check',
  isValidProduce: true,
  rejectionReason: '',
  produceType: 'Apple',
  freshness: 'Fresh',
  predictedClass: 'Fresh Apple',
  confidence: 0.964,
  surfaceQualityScore: 95,
  topClasses: [{ label: 'Fresh Apple', probability: 0.964 }],
  visualIndicators: ['Uniform glossy peel', 'Intact stem cavity'],
  shelfLifeEstimate: '7–10 days refrigerated',
  storageRecommendation: 'Store at 2–4 °C.',
  actionDisposition: 'Approve for Sale',
  attentionRegions: [{ x: 0.5, y: 0.5, radius: 0.16, intensity: 0.85, label: 'Clean surface' }],
  inferenceMs: 120,
  mimeType: 'image/jpeg',
  decodedBytes: 42000,
  modelUsed: 'gemini-helium',
};

export function ValidationView() {
  const [tests, setTests] = useState<TestCaseResult[]>(INITIAL_TESTS);
  const [runningAll, setRunningAll] = useState<boolean>(false);

  function updateTest(id: string, patch: Partial<TestCaseResult>) {
    setTests((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  }

  async function executeSingleTest(id: string) {
    const start = performance.now();
    updateTest(id, { status: 'running', detail: 'Executing assertion...' });

    try {
      if (id === 'api-health') {
        const res = await fetch('/api/health');
        const data = (await res.json()) as { status?: string; geminiConfigured?: boolean };
        if (!res.ok || data.status !== 'ok') {
          throw new Error(`Unexpected health status (${res.status}).`);
        }
        updateTest(id, {
          status: data.geminiConfigured ? 'pass' : 'fail',
          durationMs: Math.round(performance.now() - start),
          detail: data.geminiConfigured
            ? 'HTTP 200 · Server operational and GEMINI_API_KEY configured.'
            : 'HTTP 200 · Server up, but GEMINI_API_KEY is missing in environment.',
        });
        return;
      }

      if (id === 'invalid-mime') {
        const res = await fetch('/api/inspect', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ imageBase64: 'SGVsbG8=', mimeType: 'text/plain', sampleName: 'bad.txt' }),
        });
        const data = (await res.json()) as { error?: string };
        if (res.status !== 400) {
          throw new Error(`Expected HTTP 400, received ${res.status}.`);
        }
        updateTest(id, {
          status: 'pass',
          durationMs: Math.round(performance.now() - start),
          detail: `Correctly rejected with HTTP 400: "${data.error ?? 'Unsupported format'}"`,
        });
        return;
      }

      if (id === 'malformed-payload') {
        const res = await fetch('/api/inspect', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ imageBase64: '$$$invalid$$$', mimeType: 'image/jpeg', sampleName: 'bad.jpg' }),
        });
        const data = (await res.json()) as { error?: string };
        if (res.status !== 400) {
          throw new Error(`Expected HTTP 400, received ${res.status}.`);
        }
        updateTest(id, {
          status: 'pass',
          durationMs: Math.round(performance.now() - start),
          detail: `Malformed base64 caught cleanly (HTTP 400): "${data.error ?? 'Rejected'}"`,
        });
        return;
      }

      if (id === 'gradcam-canvas') {
        const canvas = document.createElement('canvas');
        canvas.width = 200;
        canvas.height = 150;
        const img = new Image();
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error('Failed to load studio sample for canvas test.'));
          img.src = SAMPLE_PRODUCE_ITEMS[0].src;
        });
        renderGradCamCanvas({
          canvas,
          image: img,
          regions: [{ x: 0.5, y: 0.5, radius: 0.18, intensity: 0.9, label: 'Test peak' }],
          colormap: 'turbo',
          opacity: 0.65,
          threshold: 0.15,
          mode: 'overlay',
          showMarkers: true,
        });
        const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
        if (!dataUrl.startsWith('data:image/jpeg;base64,') || dataUrl.length < 2000) {
          throw new Error('Rendered canvas output was unexpectedly small.');
        }
        updateTest(id, {
          status: 'pass',
          durationMs: Math.round(performance.now() - start),
          detail: `Canvas snapshot verified (${Math.round(dataUrl.length / 1024)} KB JPEG data URL).`,
        });
        return;
      }

      if (id === 'csv-export') {
        const csv = buildCsvContent([MOCK_REPORT_RECORD]);
        if (!csv.includes('"Apple, ""Gala"" Lot #42"') || !csv.includes('96.40')) {
          throw new Error('CSV escaping assertion failed.');
        }
        updateTest(id, {
          status: 'pass',
          durationMs: Math.round(performance.now() - start),
          detail: `RFC-4180 quoting and confidence formatting verified (${csv.length} bytes).`,
        });
        return;
      }

      if (id === 'pdf-export') {
        const doc = generateSinglePdfDocument(MOCK_REPORT_RECORD, null);
        const bytes = doc.output('arraybuffer').byteLength;
        if (bytes < 2000) {
          throw new Error(`PDF output unexpectedly small (${bytes} bytes).`);
        }
        updateTest(id, {
          status: 'pass',
          durationMs: Math.round(performance.now() - start),
          detail: `Valid jsPDF inspection certificate generated (${(bytes / 1024).toFixed(1)} KB).`,
        });
        return;
      }

      if (id === 'local-storage') {
        const key = '__freshvision_selftest__';
        const sentinel = { ok: true, ts: Date.now() };
        localStorage.setItem(key, JSON.stringify(sentinel));
        const readBack = JSON.parse(localStorage.getItem(key) || '{}') as { ok?: boolean };
        localStorage.removeItem(key);
        if (!readBack.ok) throw new Error('localStorage read-back mismatch.');
        updateTest(id, {
          status: 'pass',
          durationMs: Math.round(performance.now() - start),
          detail: 'Write, JSON parse, and cleanup completed cleanly.',
        });
        return;
      }

      if (id === 'e2e-predict') {
        const sample = SAMPLE_PRODUCE_ITEMS[0];
        const { base64, mimeType } = await fileOrUrlToBase64(sample.src);
        const res = await fetch('/api/inspect', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ imageBase64: base64, mimeType, sampleName: sample.name }),
        });
        const data = (await res.json()) as {
          isValidProduce?: boolean;
          freshness?: string;
          predictedClass?: string;
          confidence?: number;
          attentionRegions?: unknown[];
          error?: string;
        };
        if (!res.ok) {
          throw new Error(data.error || `HTTP ${res.status}`);
        }
        if (!data.isValidProduce || !Array.isArray(data.attentionRegions) || data.attentionRegions.length === 0) {
          throw new Error('Response lacked valid produce confirmation or attention regions.');
        }
        updateTest(id, {
          status: data.freshness === 'Fresh' ? 'pass' : 'fail',
          durationMs: Math.round(performance.now() - start),
          detail: `Classified "${data.predictedClass}" at ${((data.confidence ?? 0) * 100).toFixed(1)}% with ${data.attentionRegions.length} Grad-CAM regions.`,
        });
      }
    } catch (err) {
      updateTest(id, {
        status: 'fail',
        durationMs: Math.round(performance.now() - start),
        detail: err instanceof Error ? err.message : 'Test assertion failed.',
      });
    }
  }

  async function runAllTests() {
    setRunningAll(true);
    for (const t of INITIAL_TESTS) {
      await executeSingleTest(t.id);
    }
    setRunningAll(false);
  }

  const passedCount = tests.filter((t) => t.status === 'pass').length;
  const failedCount = tests.filter((t) => t.status === 'fail').length;

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#DDE2DF] pb-5">
        <div>
          <p className="text-xs font-medium text-[#52605A]">
            Objective 5 · Component Testing &amp; End-to-End Validation
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#111916] sm:text-3xl">
            System Verification Suite
          </h1>
        </div>
        <button
          type="button"
          disabled={runningAll}
          onClick={() => void runAllTests()}
          className="inline-flex items-center gap-2 rounded-md bg-[#0D6E4E] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#0A5A40] disabled:opacity-55 whitespace-nowrap"
        >
          <Play className="h-3.5 w-3.5" aria-hidden="true" />
          {runningAll ? 'Running Checks...' : 'Run Validation Suite'}
        </button>
      </div>

      {/* Summary strip */}
      <div className="grid grid-cols-3 gap-4">
        <div className="rounded-lg border border-[#DDE2DF] bg-white p-4">
          <p className="text-xs text-[#66756F]">Total Checks</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[#111916] tabular-nums">
            {tests.length}
          </p>
        </div>
        <div className="rounded-lg border border-[#DDE2DF] bg-white p-4">
          <p className="text-xs text-[#66756F]">Passed</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[#0D6E4E] tabular-nums">
            {passedCount}
          </p>
        </div>
        <div className="rounded-lg border border-[#DDE2DF] bg-white p-4">
          <p className="text-xs text-[#66756F]">Failed</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[#BE123C] tabular-nums">
            {failedCount}
          </p>
        </div>
      </div>

      {/* Tests table */}
      <section className="rounded-lg border border-[#DDE2DF] bg-white p-5">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[740px] text-left text-xs">
            <thead>
              <tr className="border-b border-[#E6EBE8] text-[#66756F]">
                <th className="py-2.5 pr-4 font-medium">Test Case</th>
                <th className="py-2.5 px-3 font-medium">Area</th>
                <th className="py-2.5 px-3 font-medium">Result</th>
                <th className="py-2.5 px-3 font-medium">Assertion Detail</th>
                <th className="py-2.5 px-3 text-right font-medium">Time</th>
                <th className="py-2.5 pl-3 text-right font-medium">Run</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF2EF]">
              {tests.map((test) => (
                <tr key={test.id} className="hover:bg-[#F9FBFA]">
                  <td className="py-3 pr-4">
                    <p className="font-semibold text-[#111916]">{test.name}</p>
                    <p className="mt-0.5 text-[11px] text-[#66756F]">{test.description}</p>
                  </td>
                  <td className="py-3 px-3 text-[#52605A] whitespace-nowrap">{test.category}</td>
                  <td className="py-3 px-3 whitespace-nowrap">
                    {test.status === 'pass' && (
                      <span className="inline-flex items-center gap-1 font-medium text-[#0D6E4E]">
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Pass
                      </span>
                    )}
                    {test.status === 'fail' && (
                      <span className="inline-flex items-center gap-1 font-medium text-[#BE123C]">
                        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        Fail
                      </span>
                    )}
                    {test.status === 'running' && (
                      <span className="inline-flex items-center gap-1 font-medium text-[#B45309]">
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        Running
                      </span>
                    )}
                    {test.status === 'idle' && <span className="text-[#66756F]">Pending</span>}
                  </td>
                  <td className="py-3 px-3 text-[#52605A]">{test.detail}</td>
                  <td className="py-3 px-3 text-right font-mono text-[#52605A] tabular-nums whitespace-nowrap">
                    {test.durationMs !== undefined ? `${test.durationMs} ms` : '—'}
                  </td>
                  <td className="py-3 pl-3 text-right">
                    <button
                      type="button"
                      disabled={runningAll || test.status === 'running'}
                      onClick={() => void executeSingleTest(test.id)}
                      className="rounded border border-[#CFD7D2] bg-white px-2.5 py-1 text-[11px] font-medium text-[#111916] hover:bg-[#F6F8F7] disabled:opacity-45"
                    >
                      Run
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
