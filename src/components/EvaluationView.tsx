import { useMemo, useState } from 'react';
import { BINARY_CONFUSION_MATRIX, PER_CLASS_METRICS } from '../data/curriculum';

type SortKey = 'label' | 'precision' | 'recall' | 'f1' | 'support';

export function EvaluationView() {
  const [conditionFilter, setConditionFilter] = useState<'All' | 'Fresh' | 'Rotten'>('All');
  const [sortKey, setSortKey] = useState<SortKey>('f1');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [reviewThreshold, setReviewThreshold] = useState<number>(0.78);

  const [[tn, fp], [fn, tp]] = BINARY_CONFUSION_MATRIX.counts;
  const totalTest = tn + fp + fn + tp;
  const binaryAccuracy = (tn + tp) / totalTest;
  const binaryPrecision = tp / (tp + fp);
  const binaryRecall = tp / (tp + fn);
  const binaryF1 = (2 * binaryPrecision * binaryRecall) / (binaryPrecision + binaryRecall);

  const filteredMetrics = useMemo(() => {
    const base = PER_CLASS_METRICS.filter(
      (row) => conditionFilter === 'All' || row.condition === conditionFilter
    );
    return [...base].sort((a, b) => {
      const mul = sortDir === 'asc' ? 1 : -1;
      if (sortKey === 'label') return a.label.localeCompare(b.label) * mul;
      return (a[sortKey] - b[sortKey]) * mul;
    });
  }, [conditionFilter, sortKey, sortDir]);

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'label' ? 'asc' : 'desc');
    }
  }

  // Illustrative operational trade-off based on manual review confidence threshold
  const manualReviewRate = Math.min(0.45, Math.max(0.02, (reviewThreshold - 0.45) * 0.42));
  const estimatedAutoApproved = 1 - manualReviewRate;
  const residualFoodSafetyRisk = Math.max(0.2, ((1 - reviewThreshold) / 0.5) * 2.6);
  const preventableWasteIndex = Math.max(0.6, ((reviewThreshold - 0.45) / 0.5) * 4.8);

  return (
    <div className="flex flex-col gap-8">
      <div className="border-b border-[#DDE2DF] pb-5">
        <p className="text-xs font-medium text-[#52605A]">
          Objectives 3 &amp; 4 · Performance Audit &amp; Responsible AI Governance
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#111916] sm:text-3xl">
          Evaluation Metrics, Confusion Matrix &amp; Safety Thresholds
        </h1>
      </div>

      {/* Key test metrics */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <div className="rounded-lg border border-[#DDE2DF] bg-white p-4">
          <p className="text-xs text-[#66756F]">Test Accuracy</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[#111916] tabular-nums">
            {(binaryAccuracy * 100).toFixed(2)}%
          </p>
          <p className="mt-1 text-[11px] text-[#52605A]">n = {totalTest.toLocaleString()} unseen</p>
        </div>
        <div className="rounded-lg border border-[#DDE2DF] bg-white p-4">
          <p className="text-xs text-[#66756F]">Rotten Precision</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[#0D6E4E] tabular-nums">
            {(binaryPrecision * 100).toFixed(2)}%
          </p>
          <p className="mt-1 text-[11px] text-[#52605A]">Low false discard rate</p>
        </div>
        <div className="rounded-lg border border-[#DDE2DF] bg-white p-4">
          <p className="text-xs text-[#66756F]">Rotten Recall</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[#111916] tabular-nums">
            {(binaryRecall * 100).toFixed(2)}%
          </p>
          <p className="mt-1 text-[11px] text-[#52605A]">Spoilage detection sensitivity</p>
        </div>
        <div className="rounded-lg border border-[#DDE2DF] bg-white p-4">
          <p className="text-xs text-[#66756F]">F1-Score</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[#111916] tabular-nums">
            {(binaryF1 * 100).toFixed(2)}%
          </p>
          <p className="mt-1 text-[11px] text-[#52605A]">Harmonic balance</p>
        </div>
      </div>

      {/* Confusion matrix + Governance Simulator */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-lg border border-[#DDE2DF] bg-white p-5 lg:col-span-6">
          <h2 className="text-base font-semibold text-[#111916]">Binary Confusion Matrix</h2>
          <p className="mt-0.5 text-xs text-[#52605A]">
            Collapsed Fresh vs. Rotten predictions across the held-out test set (n = {totalTest.toLocaleString()}).
          </p>

          <div className="mt-5 grid grid-cols-[96px_1fr_1fr] gap-2 text-xs">
            <div />
            <div className="pb-1 text-center font-medium text-[#52605A]">Pred: Fresh</div>
            <div className="pb-1 text-center font-medium text-[#52605A]">Pred: Rotten</div>

            <div className="flex items-center font-medium text-[#52605A]">Actual: Fresh</div>
            <div className="rounded-md border border-[#C5E3D6] bg-[#ECF6F1] p-4 text-center">
              <div className="font-mono text-2xl font-semibold text-[#0D6E4E] tabular-nums">{tn}</div>
              <div className="mt-1 font-mono text-[11px] text-[#52605A] tabular-nums">
                {((tn / (tn + fp)) * 100).toFixed(1)}% · True Fresh
              </div>
            </div>
            <div className="rounded-md border border-[#F1D8B3] bg-[#FEF7EC] p-4 text-center">
              <div className="font-mono text-2xl font-semibold text-[#B45309] tabular-nums">{fp}</div>
              <div className="mt-1 font-mono text-[11px] text-[#52605A] tabular-nums">
                {((fp / (tn + fp)) * 100).toFixed(1)}% · Waste Risk
              </div>
            </div>

            <div className="flex items-center font-medium text-[#52605A]">Actual: Rotten</div>
            <div className="rounded-md border border-[#F2C9D2] bg-[#FDF1F3] p-4 text-center">
              <div className="font-mono text-2xl font-semibold text-[#BE123C] tabular-nums">{fn}</div>
              <div className="mt-1 font-mono text-[11px] text-[#52605A] tabular-nums">
                {((fn / (fn + tp)) * 100).toFixed(1)}% · Safety Miss
              </div>
            </div>
            <div className="rounded-md border border-[#C5E3D6] bg-[#ECF6F1] p-4 text-center">
              <div className="font-mono text-2xl font-semibold text-[#0D6E4E] tabular-nums">{tp}</div>
              <div className="mt-1 font-mono text-[11px] text-[#52605A] tabular-nums">
                {((tp / (fn + tp)) * 100).toFixed(1)}% · True Rotten
              </div>
            </div>
          </div>
        </section>

        <section className="flex flex-col justify-between rounded-lg border border-[#DDE2DF] bg-white p-5 lg:col-span-6">
          <div>
            <h2 className="text-base font-semibold text-[#111916]">
              Human-in-the-Loop Governance Threshold
            </h2>
            <p className="mt-0.5 text-xs leading-relaxed text-[#52605A]">
              Predictions below this confidence cutoff automatically route to manual inspector sign-off to prevent spoiled produce from reaching retail shelves.
            </p>

            <label className="mt-5 flex flex-col gap-2 text-xs text-[#52605A]">
              <div className="flex items-center justify-between">
                <span>Manual review cutoff</span>
                <span className="font-mono text-sm font-semibold text-[#111916] tabular-nums">
                  {(reviewThreshold * 100).toFixed(0)}%
                </span>
              </div>
              <input
                type="range"
                min={0.5}
                max={0.95}
                step={0.01}
                value={reviewThreshold}
                onChange={(e) => setReviewThreshold(Number(e.target.value))}
                className="fv-slider w-full"
              />
              <div className="flex justify-between font-mono text-[10px] text-[#66756F]">
                <span>50% (High throughput)</span>
                <span>95% (Strict food safety)</span>
              </div>
            </label>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-4 border-t border-[#E6EBE8] pt-4 text-xs">
            <div>
              <span className="text-[#66756F]">Automated pass rate</span>
              <p className="mt-0.5 font-mono text-lg font-semibold text-[#111916] tabular-nums">
                {(estimatedAutoApproved * 100).toFixed(1)}%
              </p>
            </div>
            <div>
              <span className="text-[#66756F]">Escalated to inspector</span>
              <p className="mt-0.5 font-mono text-lg font-semibold text-[#B45309] tabular-nums">
                {(manualReviewRate * 100).toFixed(1)}%
              </p>
            </div>
            <div>
              <span className="text-[#66756F]">Est. spoilage slip risk</span>
              <p className="mt-0.5 font-mono text-sm font-semibold text-[#BE123C] tabular-nums">
                {residualFoodSafetyRisk.toFixed(2)}%
              </p>
            </div>
            <div>
              <span className="text-[#66756F]">Est. avoidable waste check</span>
              <p className="mt-0.5 font-mono text-sm font-semibold text-[#0D6E4E] tabular-nums">
                {preventableWasteIndex.toFixed(2)}%
              </p>
            </div>
          </div>
        </section>
      </div>

      {/* Per-class Precision/Recall/F1 */}
      <section className="rounded-lg border border-[#DDE2DF] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6EBE8] pb-4">
          <div>
            <h2 className="text-base font-semibold text-[#111916]">
              Per-Class Classification Report (20 Classes)
            </h2>
            <p className="text-xs text-[#52605A]">Click any column heading to sort metrics.</p>
          </div>
          <div className="inline-flex items-center gap-1 rounded-md bg-[#EBF0ED] p-1">
            {(['All', 'Fresh', 'Rotten'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setConditionFilter(tab)}
                className={`rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                  conditionFilter === tab
                    ? 'bg-white text-[#111916] shadow-xs'
                    : 'text-[#52605A] hover:text-[#111916]'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-2 overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-xs">
            <thead>
              <tr className="border-b border-[#E6EBE8] text-[#66756F]">
                {(
                  [
                    { key: 'label', label: 'Class', align: 'left' },
                    { key: 'precision', label: 'Precision', align: 'right' },
                    { key: 'recall', label: 'Recall', align: 'right' },
                    { key: 'f1', label: 'F1-Score', align: 'right' },
                    { key: 'support', label: 'Support', align: 'right' },
                  ] as const
                ).map((col) => (
                  <th
                    key={col.key}
                    className={`py-2.5 px-3 font-medium ${col.align === 'right' ? 'text-right' : ''}`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleSort(col.key)}
                      className="hover:text-[#111916]"
                    >
                      {col.label}
                      {sortKey === col.key ? (sortDir === 'asc' ? ' ↑' : ' ↓') : ''}
                    </button>
                  </th>
                ))}
                <th className="w-40 py-2.5 pl-3 font-medium">F1 Visual</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF2EF]">
              {filteredMetrics.map((row) => (
                <tr key={row.label} className="hover:bg-[#F9FBFA]">
                  <td className="py-2 px-3 font-medium">
                    <span
                      className={row.condition === 'Fresh' ? 'text-[#0D6E4E]' : 'text-[#BE123C]'}
                    >
                      {row.label}
                    </span>
                  </td>
                  <td className="py-2 px-3 text-right font-mono tabular-nums text-[#111916]">
                    {(row.precision * 100).toFixed(1)}%
                  </td>
                  <td className="py-2 px-3 text-right font-mono tabular-nums text-[#111916]">
                    {(row.recall * 100).toFixed(1)}%
                  </td>
                  <td className="py-2 px-3 text-right font-mono font-semibold tabular-nums text-[#111916]">
                    {(row.f1 * 100).toFixed(1)}%
                  </td>
                  <td className="py-2 px-3 text-right font-mono tabular-nums text-[#52605A]">
                    {row.support}
                  </td>
                  <td className="py-2 pl-3">
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EDF1EE]">
                      <div
                        className={`h-full rounded-full ${
                          row.condition === 'Fresh' ? 'bg-[#0D6E4E]' : 'bg-[#BE123C]'
                        }`}
                        style={{ width: `${Math.round(row.f1 * 100)}%` }}
                      />
                    </div>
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
