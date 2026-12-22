import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { InspectionRecord } from '../types/inspection';

function escapeCsvCell(value: unknown): string {
  const text = String(value ?? '');
  if (/[",\n\r]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function buildCsvContent(records: InspectionRecord[]): string {
  const headers = [
    'Inspection ID',
    'Timestamp (ISO)',
    'Sample Name',
    'Produce Type',
    'Freshness',
    'Predicted Class',
    'Confidence (%)',
    'Surface Quality (0-100)',
    'Disposition',
    'Shelf Life Estimate',
    'Storage Recommendation',
    'Visual Indicators',
    'Inference Time (ms)',
    'Notes',
  ];

  const rows = records.map((r) => [
    r.id,
    r.timestamp,
    r.sampleName,
    r.produceType,
    r.freshness,
    r.predictedClass,
    (r.confidence * 100).toFixed(2),
    r.surfaceQualityScore,
    r.actionDisposition,
    r.shelfLifeEstimate,
    r.storageRecommendation,
    r.visualIndicators.join('; '),
    r.inferenceMs,
    r.notes,
  ]);

  return [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadCsvReport(records: InspectionRecord[], filenamePrefix = 'freshvision_report'): void {
  const csv = buildCsvContent(records);
  const stamp = new Date().toISOString().slice(0, 10);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  triggerDownload(blob, `${filenamePrefix}_${stamp}.csv`);
}

export function generateSinglePdfDocument(
  record: InspectionRecord,
  overlayDataUrl?: string | null
): jsPDF {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Header strip
  doc.setFillColor(17, 25, 22);
  doc.rect(0, 0, pageWidth, 64, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text('FreshVision AI — Produce Quality Inspection Certificate', 36, 33);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(200, 212, 206);
  doc.text(
    `Report ID: ${record.id}   ·   Inspected: ${new Date(record.timestamp).toLocaleString()}   ·   Model: ${record.modelUsed}`,
    36,
    49
  );

  // Verdict summary
  const verdictColor: [number, number, number] =
    record.freshness === 'Fresh'
      ? [13, 110, 78]
      : record.freshness === 'Rotten'
        ? [190, 18, 60]
        : [180, 83, 9];

  doc.setTextColor(17, 25, 22);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(`Sample: ${record.sampleName}`, 36, 94);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(verdictColor[0], verdictColor[1], verdictColor[2]);
  doc.text(
    `Classification: ${record.predictedClass}  (${(record.confidence * 100).toFixed(1)}% confidence)`,
    36,
    114
  );

  doc.setTextColor(82, 96, 90);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(
    `Disposition: ${record.actionDisposition}   ·   Surface Quality: ${record.surfaceQualityScore}/100   ·   Latency: ${record.inferenceMs} ms`,
    36,
    131
  );

  let nextY = 152;
  if (overlayDataUrl && overlayDataUrl.startsWith('data:image/')) {
    try {
      const imgW = 240;
      const imgH = 180;
      doc.addImage(overlayDataUrl, 'JPEG', 36, nextY, imgW, imgH);
      if (record.thumbnailDataUrl && record.thumbnailDataUrl.startsWith('data:image/')) {
        doc.addImage(record.thumbnailDataUrl, 'JPEG', 292, nextY, imgW, imgH);
      }
      doc.setFontSize(8.5);
      doc.setTextColor(82, 96, 90);
      doc.text('Grad-CAM Attention Overlay', 36, nextY + imgH + 12);
      if (record.thumbnailDataUrl) {
        doc.text('Original Uploaded Specimen', 292, nextY + imgH + 12);
      }
      nextY += imgH + 30;
    } catch {
      nextY += 8;
    }
  }

  autoTable(doc, {
    startY: nextY,
    head: [['Attribute', 'Inspection Finding']],
    body: [
      ['Produce Type', record.produceType],
      ['Freshness Condition', record.freshness],
      ['Predicted Class', record.predictedClass],
      ['Confidence Score', `${(record.confidence * 100).toFixed(2)}%`],
      ['Surface Quality Index', `${record.surfaceQualityScore} / 100`],
      ['Recommended Disposition', record.actionDisposition],
      ['Shelf Life Estimate', record.shelfLifeEstimate],
      ['Storage Recommendation', record.storageRecommendation],
      ['Key Visual Indicators', record.visualIndicators.join('\n') || 'None recorded'],
      ['Inspector Notes', record.notes || '—'],
    ],
    theme: 'grid',
    headStyles: { fillColor: [13, 110, 78], fontSize: 9.5, textColor: 255 },
    bodyStyles: { fontSize: 9, textColor: [24, 34, 30], cellPadding: 6 },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 155 } },
    margin: { left: 36, right: 36 },
  });

  const finalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? nextY + 220;

  if (record.topClasses.length > 0 && finalY < 640) {
    autoTable(doc, {
      startY: finalY + 18,
      head: [['Candidate Class (Top-5 Softmax)', 'Probability']],
      body: record.topClasses.map((c) => [c.label, `${(c.probability * 100).toFixed(2)}%`]),
      theme: 'striped',
      headStyles: { fillColor: [30, 41, 37], fontSize: 9, textColor: 255 },
      bodyStyles: { fontSize: 8.8, textColor: [24, 34, 30] },
      columnStyles: { 1: { halign: 'right', cellWidth: 90 } },
      margin: { left: 36, right: 36 },
    });
  }

  doc.setFontSize(8);
  doc.setTextColor(115, 128, 122);
  doc.text(
    'Generated by FreshVision AI. Grad-CAM attention overlay highlights visual regions contributing to freshness classification.',
    36,
    doc.internal.pageSize.getHeight() - 24
  );

  return doc;
}

export function downloadSinglePdfReport(
  record: InspectionRecord,
  overlayDataUrl?: string | null
): void {
  const doc = generateSinglePdfDocument(record, overlayDataUrl);
  const safeName = record.sampleName.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 40);
  doc.save(`freshvision_${safeName}_${record.id}.pdf`);
}

export function downloadBatchPdfReport(records: InspectionRecord[]): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  doc.setFillColor(17, 25, 22);
  doc.rect(0, 0, pageWidth, 56, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('FreshVision AI — Batch Quality Inspection Log', 32, 30);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(200, 212, 206);
  const freshCount = records.filter((r) => r.freshness === 'Fresh').length;
  const rottenCount = records.filter((r) => r.freshness === 'Rotten').length;
  doc.text(
    `Exported: ${new Date().toLocaleString()}   ·   Total Records: ${records.length}   ·   Fresh: ${freshCount}   ·   Rotten: ${rottenCount}`,
    32,
    45
  );

  autoTable(doc, {
    startY: 74,
    head: [
      [
        'ID',
        'Timestamp',
        'Sample',
        'Produce',
        'Freshness',
        'Confidence',
        'Quality',
        'Disposition',
        'Shelf Life',
      ],
    ],
    body: records.map((r) => [
      r.id,
      new Date(r.timestamp).toLocaleString(),
      r.sampleName,
      r.produceType,
      r.freshness,
      `${(r.confidence * 100).toFixed(1)}%`,
      `${r.surfaceQualityScore}/100`,
      r.actionDisposition,
      r.shelfLifeEstimate,
    ]),
    theme: 'grid',
    headStyles: { fillColor: [13, 110, 78], fontSize: 8.5, textColor: 255 },
    bodyStyles: { fontSize: 8, textColor: [24, 34, 30], cellPadding: 5 },
    margin: { left: 32, right: 32 },
  });

  const stamp = new Date().toISOString().slice(0, 10);
  doc.save(`freshvision_batch_log_${stamp}.pdf`);
}
