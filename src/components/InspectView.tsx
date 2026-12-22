import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  HelpCircle,
  Search,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import { SAMPLE_PRODUCE_ITEMS } from '../data/samples';
import type {
  FreshnessLabel,
  InspectionRecord,
  InspectionResponse,
  SampleProduceItem,
} from '../types/inspection';
import { createThumbnailDataUrl, fileOrUrlToBase64 } from '../utils/gradcam';
import {
  downloadBatchPdfReport,
  downloadCsvReport,
  downloadSinglePdfReport,
} from '../utils/reports';
import { GradCamCanvas, type GradCamCanvasHandle } from './GradCamCanvas';

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;

interface InspectViewProps {
  records: InspectionRecord[];
  activeRecord: InspectionRecord | null;
  onSelectRecord: (record: InspectionRecord) => void;
  onAddRecord: (record: InspectionRecord) => void;
  onUpdateNotes: (id: string, notes: string) => void;
  onDeleteRecord: (id: string) => void;
  onClearRecords: () => void;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  userEmail: string | null;
  userDisplayName: string | null;
  authReady: boolean;
  isSyncing: boolean;
  syncError: string | null;
  onSignIn: () => void;
  onSignOut: () => void;
}

function getFreshnessMeta(freshness: FreshnessLabel) {
  if (freshness === 'Fresh') {
    return {
      colorClass: 'text-[#0D6E4E]',
      barClass: 'bg-[#0D6E4E]',
      surfaceClass: 'bg-[#ECF6F1] border-[#C5E3D6]',
      Icon: CheckCircle2,
    };
  }
  if (freshness === 'Rotten') {
    return {
      colorClass: 'text-[#BE123C]',
      barClass: 'bg-[#BE123C]',
      surfaceClass: 'bg-[#FDF1F3] border-[#F2C9D2]',
      Icon: XCircle,
    };
  }
  return {
    colorClass: 'text-[#B45309]',
    barClass: 'bg-[#B45309]',
    surfaceClass: 'bg-[#FEF7EC] border-[#F1D8B3]',
    Icon: HelpCircle,
  };
}

export function InspectView({
  records,
  activeRecord,
  onSelectRecord,
  onAddRecord,
  onUpdateNotes,
  onDeleteRecord,
  onClearRecords,
  fileInputRef,
  userEmail,
  userDisplayName,
  authReady,
  isSyncing,
  syncError,
  onSignIn,
  onSignOut,
}: InspectViewProps) {
  const gradCamRef = useRef<GradCamCanvasHandle | null>(null);

  const [previewUrl, setPreviewUrl] = useState<string>(SAMPLE_PRODUCE_ITEMS[1].src);
  const [previewName, setPreviewName] = useState<string>(SAMPLE_PRODUCE_ITEMS[1].name);
  const [isInspecting, setIsInspecting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [rejectionMessage, setRejectionMessage] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);

  const [historyFilter, setHistoryFilter] = useState<'All' | FreshnessLabel>('All');
  const [historyQuery, setHistoryQuery] = useState<string>('');
  const [previewActive, setPreviewActive] = useState<boolean>(false);

  const showingPreview = !activeRecord || previewActive || isInspecting;
  const displayedImageUrl = showingPreview ? previewUrl : activeRecord.imageUrl;
  const displayedName = showingPreview ? previewName : activeRecord.sampleName;
  const canvasHasPrediction = Boolean(activeRecord) && !showingPreview;

  async function runInspectionRequest(params: {
    base64: string;
    mimeType: string;
    sampleName: string;
    displayUrl: string;
    sourceImageRefUrl?: string;
  }) {
    setIsInspecting(true);
    setPreviewActive(true);
    setErrorMessage(null);
    setRejectionMessage(null);
    setPreviewUrl(params.displayUrl);
    setPreviewName(params.sampleName);

    try {
      const response = await fetch('/api/inspect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: params.base64,
          mimeType: params.mimeType,
          sampleName: params.sampleName,
        }),
      });

      const payload = (await response.json()) as InspectionResponse & { error?: string };
      if (!response.ok) {
        setErrorMessage(payload.error || `Inspection request failed (${response.status}).`);
        return;
      }

      if (!payload.isValidProduce) {
        setRejectionMessage(
          payload.rejectionReason ||
            'The uploaded image does not appear to depict a recognizable fruit or vegetable. Please upload a clear produce photograph.'
        );
        return;
      }

      const thumb = await createThumbnailDataUrl(params.displayUrl, 240);
      const id = `FV-${Date.now().toString(36).toUpperCase()}-${Math.floor(100 + Math.random() * 900)}`;
      const record: InspectionRecord = {
        ...payload,
        id,
        sampleName: params.sampleName,
        timestamp: new Date().toISOString(),
        imageUrl: thumb || params.displayUrl,
        sourceImageRefUrl: params.sourceImageRefUrl ?? '',
        thumbnailDataUrl: thumb,
        notes: '',
        syncedToCloud: false,
      };

      onAddRecord(record);
      setPreviewActive(false);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to reach inspection server.');
    } finally {
      setIsInspecting(false);
    }
  }

  async function handleFileSelect(file: File | undefined) {
    if (!file) return;
    setErrorMessage(null);
    setRejectionMessage(null);

    const normalizedType = file.type === 'image/jpg' ? 'image/jpeg' : file.type;
    if (!ALLOWED_TYPES.includes(normalizedType)) {
      setErrorMessage(
        `Unsupported file format "${file.type || file.name.split('.').pop()}". Please upload a JPEG, PNG, or WebP image.`
      );
      return;
    }

    if (file.size > MAX_UPLOAD_BYTES) {
      setErrorMessage(
        `File size ${(file.size / (1024 * 1024)).toFixed(2)} MB exceeds the 8.00 MB limit.`
      );
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) {
        setErrorMessage('Could not read the selected image file.');
        return;
      }
      const base64 = dataUrl.replace(/^data:[^;]+;base64,/, '');
      await runInspectionRequest({
        base64,
        mimeType: normalizedType,
        sampleName: file.name,
        displayUrl: dataUrl,
      });
    };
    reader.onerror = () => setErrorMessage('Failed to read local file bytes.');
    reader.readAsDataURL(file);
  }

  async function handleSampleClick(sample: SampleProduceItem) {
    setErrorMessage(null);
    setRejectionMessage(null);
    try {
      const { base64, mimeType } = await fileOrUrlToBase64(sample.src);
      await runInspectionRequest({
        base64,
        mimeType,
        sampleName: sample.name,
        displayUrl: sample.src,
        sourceImageRefUrl: sample.src,
      });
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to load sample image.');
    }
  }

  function handleDrop(event: React.DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    void handleFileSelect(file);
  }

  const filteredRecords = useMemo(() => {
    const q = historyQuery.trim().toLowerCase();
    return records.filter((r) => {
      if (historyFilter !== 'All' && r.freshness !== historyFilter) return false;
      if (!q) return true;
      return (
        r.sampleName.toLowerCase().includes(q) ||
        r.produceType.toLowerCase().includes(q) ||
        r.predictedClass.toLowerCase().includes(q) ||
        r.id.toLowerCase().includes(q)
      );
    });
  }, [records, historyFilter, historyQuery]);

  const stats = useMemo(() => {
    const fresh = records.filter((r) => r.freshness === 'Fresh').length;
    const rotten = records.filter((r) => r.freshness === 'Rotten').length;
    const avgConf =
      records.length > 0
        ? (records.reduce((sum, r) => sum + r.confidence, 0) / records.length) * 100
        : null;
    return { total: records.length, fresh, rotten, avgConf };
  }, [records]);

  const verdictMeta = activeRecord ? getFreshnessMeta(activeRecord.freshness) : null;

  return (
    <div className="flex flex-col gap-8">
      {/* Intro line */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#DDE2DF] pb-5">
        <div className="max-w-2xl">
          <p className="text-xs font-medium text-[#52605A]">
            Quality Inspection Workbench · 20-Class Produce Taxonomy
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#111916] sm:text-3xl">
            Freshness Classification &amp; Grad-CAM Analysis
          </h1>
        </div>
        <div className="flex items-center gap-6 text-right font-mono text-xs tabular-nums text-[#52605A]">
          <div>
            <div className="text-[11px] font-sans text-[#66756F]">Logged scans</div>
            <div className="text-base font-semibold text-[#111916]">{stats.total}</div>
          </div>
          <div>
            <div className="text-[11px] font-sans text-[#66756F]">Fresh / Rotten</div>
            <div className="text-base font-semibold text-[#111916]">
              <span className="text-[#0D6E4E]">{stats.fresh}</span>
              <span className="mx-1 text-[#A1ACA6]">/</span>
              <span className="text-[#BE123C]">{stats.rotten}</span>
            </div>
          </div>
          <div>
            <div className="text-[11px] font-sans text-[#66756F]">Avg confidence</div>
            <div className="text-base font-semibold text-[#111916]">
              {stats.avgConf !== null ? `${stats.avgConf.toFixed(1)}%` : '—'}
            </div>
          </div>
        </div>
      </div>

      {/* Hidden global file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          void handleFileSelect(f);
        }}
        className="sr-only"
      />

      {/* Alerts */}
      {errorMessage && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-lg border border-[#F2C9D2] bg-[#FDF1F3] px-4 py-3 text-sm text-[#9F1239]"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            className="text-xs font-medium underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {rejectionMessage && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-lg border border-[#F1D8B3] bg-[#FEF7EC] px-4 py-3 text-sm text-[#92400E]"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-semibold">Invalid produce sample rejected</p>
              <p className="mt-0.5 text-xs">{rejectionMessage}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setRejectionMessage(null)}
            className="text-xs font-medium underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main asymmetric console */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* Left: Canvas & sample loader */}
        <section className="flex flex-col gap-5 rounded-lg border border-[#DDE2DF] bg-white p-5 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-[#111916]">{displayedName}</h2>
              <p className="text-xs text-[#52605A]">
                {activeRecord
                  ? `Model attention map · ${activeRecord.inferenceMs} ms · ${activeRecord.mimeType}`
                  : 'Select a studio sample below or upload your own produce photo'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isInspecting}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#CFD7D2] bg-[#F6F8F7] px-3 py-1.5 text-xs font-medium text-[#111916] transition-colors hover:bg-[#EBF0ED] whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              Choose Image
            </button>
          </div>

          <GradCamCanvas
            ref={gradCamRef}
            imageUrl={displayedImageUrl}
            imageAlt={displayedName}
            regions={canvasHasPrediction ? activeRecord?.attentionRegions ?? [] : []}
            isLoading={isInspecting}
            hasPrediction={canvasHasPrediction}
          />

          {/* Drop zone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className={`cursor-pointer rounded-md border border-dashed px-4 py-3 text-center transition-colors ${
              isDragging
                ? 'border-[#0D6E4E] bg-[#ECF6F1] text-[#0D6E4E]'
                : 'border-[#C8D1CC] bg-[#F9FBFA] text-[#52605A] hover:border-[#0D6E4E] hover:text-[#111916]'
            }`}
          >
            <p className="text-xs font-medium">
              Drop a fruit or vegetable photograph here, or click to browse (JPEG, PNG, WebP · max 8 MB)
            </p>
          </div>

          {/* Quick studio sample strip */}
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-[#111916]">Reference Studio Samples</h3>
              <span className="text-xs text-[#66756F]">Click any sample to inspect live</span>
            </div>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
              {SAMPLE_PRODUCE_ITEMS.map((sample) => {
                const isSelected = displayedName === sample.name;
                return (
                  <button
                    key={sample.id}
                    type="button"
                    disabled={isInspecting}
                    onClick={() => void handleSampleClick(sample)}
                    className={`group flex flex-col overflow-hidden rounded-md border text-left transition-colors disabled:opacity-50 ${
                      isSelected
                        ? 'border-[#0D6E4E] bg-[#ECF6F1]'
                        : 'border-[#DDE2DF] bg-[#F9FBFA] hover:border-[#9EB0A6]'
                    }`}
                  >
                    <div className="aspect-[4/3] w-full overflow-hidden bg-[#E5EAE7]">
                      <img
                        src={sample.src}
                        alt={sample.name}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                      />
                    </div>
                    <div className="p-2">
                      <p className="truncate text-[11px] font-medium text-[#111916]">{sample.produceType}</p>
                      <p
                        className={`text-[10px] font-medium ${
                          sample.expectedLabel === 'Fresh' ? 'text-[#0D6E4E]' : 'text-[#BE123C]'
                        }`}
                      >
                        {sample.expectedLabel}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Right: Classification Report Panel */}
        <section className="flex flex-col gap-5 rounded-lg border border-[#DDE2DF] bg-white p-5 lg:col-span-5">
          {!activeRecord || !verdictMeta ? (
            <div className="flex flex-col items-start gap-4 py-8">
              <div className="space-y-1.5">
                <h2 className="text-base font-semibold text-[#111916]">Ready for Inspection</h2>
                <p className="text-sm leading-relaxed text-[#52605A]">
                  Select one of the reference studio photographs on the left or upload a produce image to run real-time classification, localize surface attention regions, and export PDF or CSV inspection reports.
                </p>
              </div>
              <button
                type="button"
                disabled={isInspecting}
                onClick={() => void handleSampleClick(SAMPLE_PRODUCE_ITEMS[1])}
                className="rounded-md bg-[#0D6E4E] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#0A5A40] disabled:opacity-50"
              >
                Inspect Sample Apple
              </button>
            </div>
          ) : (
            <>
              {/* Verdict */}
              <div className={`rounded-md border p-4 ${verdictMeta.surfaceClass}`}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className={`inline-flex items-center gap-1.5 text-xs font-semibold ${verdictMeta.colorClass}`}>
                      <verdictMeta.Icon className="h-4 w-4" aria-hidden="true" />
                      <span>{activeRecord.freshness}</span>
                    </div>
                    <h2 className="mt-1 text-xl font-semibold text-[#111916]">
                      {activeRecord.predictedClass}
                    </h2>
                    <p className="mt-0.5 text-xs text-[#52605A]">
                      Disposition: <span className="font-medium text-[#111916]">{activeRecord.actionDisposition}</span>
                    </p>
                  </div>
                  <div className="text-right font-mono tabular-nums">
                    <div className="text-[11px] font-sans text-[#52605A]">Confidence</div>
                    <div className={`text-2xl font-semibold ${verdictMeta.colorClass}`}>
                      {(activeRecord.confidence * 100).toFixed(1)}%
                    </div>
                  </div>
                </div>
              </div>

              {/* Surface quality & shelf life */}
              <div className="grid grid-cols-2 gap-4 border-b border-[#E6EBE8] pb-4 text-xs">
                <div>
                  <span className="text-[#66756F]">Surface quality index</span>
                  <div className="mt-1 flex items-baseline gap-1 font-mono tabular-nums">
                    <span className="text-lg font-semibold text-[#111916]">
                      {activeRecord.surfaceQualityScore}
                    </span>
                    <span className="text-[#66756F]">/ 100</span>
                  </div>
                </div>
                <div>
                  <span className="text-[#66756F]">Estimated shelf life</span>
                  <p className="mt-1 text-xs font-medium leading-snug text-[#111916]">
                    {activeRecord.shelfLifeEstimate}
                  </p>
                </div>
              </div>

              {/* Top-5 Class Probability Distribution */}
              <div className="flex flex-col gap-2.5 border-b border-[#E6EBE8] pb-4">
                <h3 className="text-xs font-semibold text-[#111916]">
                  Top-5 Class Probability Distribution
                </h3>
                <div className="flex flex-col gap-2">
                  {activeRecord.topClasses.map((item, idx) => (
                    <div key={`${item.label}-${idx}`} className="flex flex-col gap-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className={idx === 0 ? 'font-medium text-[#111916]' : 'text-[#52605A]'}>
                          {item.label}
                        </span>
                        <span className="font-mono text-[11px] text-[#111916] tabular-nums">
                          {(item.probability * 100).toFixed(1)}%
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EDF1EE]">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            idx === 0 ? verdictMeta.barClass : 'bg-[#8FA198]'
                          }`}
                          style={{ width: `${Math.max(2, Math.round(item.probability * 100))}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Visual Indicators & Storage */}
              <div className="flex flex-col gap-3 border-b border-[#E6EBE8] pb-4 text-xs">
                <div>
                  <h3 className="font-semibold text-[#111916]">Visual Evidence Findings</h3>
                  <ul className="mt-1.5 space-y-1 text-[#52605A]">
                    {activeRecord.visualIndicators.map((indicator, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[#66756F]" aria-hidden="true" />
                        <span>{indicator}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h3 className="font-semibold text-[#111916]">Cold-Chain Recommendation</h3>
                  <p className="mt-1 leading-relaxed text-[#52605A]">
                    {activeRecord.storageRecommendation}
                  </p>
                </div>
              </div>

              {/* Inspector Notes */}
              <label className="flex flex-col gap-1.5 text-xs">
                <span className="font-semibold text-[#111916]">Inspector Notes</span>
                <textarea
                  rows={2}
                  value={activeRecord.notes}
                  onChange={(e) => onUpdateNotes(activeRecord.id, e.target.value)}
                  placeholder="Record lot number, aisle location, or supervisor verification..."
                  className="w-full rounded-md border border-[#DDE2DF] bg-[#F9FBFA] px-3 py-2 text-xs text-[#111916] focus:border-[#0D6E4E] focus:bg-white focus:outline-none"
                />
              </label>

              {/* Export actions */}
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    const snapshot = gradCamRef.current?.exportSnapshotDataUrl() ?? null;
                    downloadSinglePdfReport(activeRecord, snapshot);
                  }}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md bg-[#111916] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#23312C] whitespace-nowrap"
                >
                  <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                  Download PDF
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadCsvReport([activeRecord], `freshvision_${activeRecord.id}`)
                  }
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md border border-[#CFD7D2] bg-white px-4 py-2 text-xs font-medium text-[#111916] transition-colors hover:bg-[#F6F8F7] whitespace-nowrap"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
                  Download CSV
                </button>
              </div>
            </>
          )}
        </section>
      </div>

      {/* Inspection History Log */}
      <section className="rounded-lg border border-[#DDE2DF] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E6EBE8] pb-4">
          <div>
            <h2 className="text-base font-semibold text-[#111916]">Inspection Log</h2>
            <p className="text-xs text-[#52605A]">
              {userEmail
                ? `${isSyncing ? 'Syncing with Firestore' : 'Synced to Firestore'} · ${userDisplayName || userEmail} · ${filteredRecords.length} of ${records.length} shown`
                : `Saved locally in this browser · ${filteredRecords.length} of ${records.length} shown`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {authReady && !userEmail && (
              <button
                type="button"
                onClick={onSignIn}
                className="rounded-md border border-[#0D6E4E] bg-[#ECF6F1] px-3 py-1.5 text-xs font-medium text-[#0D6E4E] transition-colors hover:bg-[#DDF0E7] whitespace-nowrap"
              >
                Sign in with Google
              </button>
            )}
            {authReady && userEmail && (
              <button
                type="button"
                onClick={onSignOut}
                className="rounded-md border border-[#CFD7D2] bg-white px-3 py-1.5 text-xs font-medium text-[#52605A] transition-colors hover:bg-[#F6F8F7] hover:text-[#111916] whitespace-nowrap"
              >
                Sign Out
              </button>
            )}

            <div className="relative">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#66756F]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={historyQuery}
                onChange={(e) => setHistoryQuery(e.target.value)}
                placeholder="Search sample or ID..."
                className="w-44 rounded-md border border-[#DDE2DF] bg-[#F9FBFA] py-1.5 pl-8 pr-2.5 text-xs text-[#111916] focus:border-[#0D6E4E] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="inline-flex items-center gap-1 rounded-md bg-[#EBF0ED] p-1">
              {(['All', 'Fresh', 'Rotten'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setHistoryFilter(tab)}
                  className={`rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                    historyFilter === tab
                      ? 'bg-white text-[#111916] shadow-xs'
                      : 'text-[#52605A] hover:text-[#111916]'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>

            {records.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => downloadBatchPdfReport(filteredRecords)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#CFD7D2] bg-white px-3 py-1.5 text-xs font-medium text-[#111916] hover:bg-[#F6F8F7] whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Batch PDF
                </button>
                <button
                  type="button"
                  onClick={() => downloadCsvReport(filteredRecords, 'freshvision_batch_log')}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#CFD7D2] bg-white px-3 py-1.5 text-xs font-medium text-[#111916] hover:bg-[#F6F8F7] whitespace-nowrap"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
                  Batch CSV
                </button>
                <button
                  type="button"
                  onClick={onClearRecords}
                  className="text-xs font-medium text-[#BE123C] hover:underline whitespace-nowrap"
                >
                  Clear All
                </button>
              </>
            )}
          </div>
        </div>

        {syncError && (
          <div className="mt-3 rounded-md border border-[#F1D8B3] bg-[#FEF7EC] px-3 py-2 text-xs text-[#92400E]">
            {syncError}
          </div>
        )}

        {filteredRecords.length === 0 ? (
          <div className="py-10 text-center text-sm text-[#52605A]">
            {records.length === 0
              ? 'No inspections logged yet. Inspect any sample above to populate your audit log.'
              : 'No inspection records match your current search or filter.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead>
                <tr className="border-b border-[#E6EBE8] text-[#66756F]">
                  <th className="py-2.5 pr-4 font-medium">Sample</th>
                  <th className="py-2.5 px-3 font-medium">Prediction</th>
                  <th className="py-2.5 px-3 font-medium">Disposition</th>
                  <th className="py-2.5 px-3 text-right font-medium">Confidence</th>
                  <th className="py-2.5 px-3 text-right font-medium">Quality</th>
                  <th className="py-2.5 px-3 font-medium">Inspected</th>
                  <th className="py-2.5 pl-3 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2EF]">
                {filteredRecords.map((row) => {
                  const isActive = activeRecord?.id === row.id;
                  return (
                    <tr
                      key={row.id}
                      onClick={() => {
                        setPreviewActive(false);
                        setErrorMessage(null);
                        setRejectionMessage(null);
                        onSelectRecord(row);
                      }}
                      className={`cursor-pointer transition-colors ${
                        isActive ? 'bg-[#ECF6F1]/70' : 'hover:bg-[#F9FBFA]'
                      }`}
                    >
                      <td className="py-2.5 pr-4">
                        <div className="flex items-center gap-3">
                          {row.thumbnailDataUrl ? (
                            <img
                              src={row.thumbnailDataUrl}
                              alt={row.sampleName}
                              className="h-9 w-12 shrink-0 rounded object-cover bg-[#E5EAE7]"
                            />
                          ) : (
                            <div className="h-9 w-12 shrink-0 rounded bg-[#E5EAE7]" />
                          )}
                          <div className="min-w-0">
                            <p className="truncate font-medium text-[#111916]">{row.sampleName}</p>
                            <p className="font-mono text-[10px] text-[#66756F]">{row.id}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-medium">
                        <span
                          className={
                            row.freshness === 'Fresh'
                              ? 'text-[#0D6E4E]'
                              : row.freshness === 'Rotten'
                                ? 'text-[#BE123C]'
                                : 'text-[#B45309]'
                          }
                        >
                          {row.predictedClass}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-[#52605A]">{row.actionDisposition}</td>
                      <td className="py-2.5 px-3 text-right font-mono text-[#111916] tabular-nums">
                        {(row.confidence * 100).toFixed(1)}%
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-[#111916] tabular-nums">
                        {row.surfaceQualityScore}/100
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-[#52605A] tabular-nums whitespace-nowrap">
                        {new Date(row.timestamp).toLocaleString()}
                      </td>
                      <td
                        className="py-2.5 pl-3 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => onDeleteRecord(row.id)}
                          aria-label={`Delete ${row.sampleName}`}
                          className="rounded p-1.5 text-[#66756F] transition-colors hover:bg-[#FDF1F3] hover:text-[#BE123C]"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
