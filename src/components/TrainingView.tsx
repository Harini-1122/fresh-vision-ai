import { useState } from 'react';
import { MODEL_COMPARISON_ROWS, TRAINING_EPOCHS } from '../data/curriculum';

function TrainingLineChart({
  title,
  metric,
  hoveredEpoch,
  onHoverEpoch,
}: {
  title: string;
  metric: 'accuracy' | 'loss';
  hoveredEpoch: number | null;
  onHoverEpoch: (epoch: number | null) => void;
}) {
  const width = 560;
  const height = 240;
  const padL = 46;
  const padR = 18;
  const padT = 18;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const yMin = metric === 'accuracy' ? 0.55 : 0.0;
  const yMax = metric === 'accuracy' ? 1.0 : 1.35;

  const xOf = (epoch: number) => padL + ((epoch - 1) / (TRAINING_EPOCHS.length - 1)) * plotW;
  const yOf = (val: number) => padT + (1 - (val - yMin) / (yMax - yMin)) * plotH;

  const trainPath = TRAINING_EPOCHS.map((d, i) => {
    const val = metric === 'accuracy' ? d.trainAcc : d.trainLoss;
    return `${i === 0 ? 'M' : 'L'} ${xOf(d.epoch).toFixed(1)} ${yOf(val).toFixed(1)}`;
  }).join(' ');

  const valPath = TRAINING_EPOCHS.map((d, i) => {
    const val = metric === 'accuracy' ? d.valAcc : d.valLoss;
    return `${i === 0 ? 'M' : 'L'} ${xOf(d.epoch).toFixed(1)} ${yOf(val).toFixed(1)}`;
  }).join(' ');

  const ticks =
    metric === 'accuracy' ? [0.6, 0.7, 0.8, 0.9, 1.0] : [0.0, 0.3, 0.6, 0.9, 1.2];

  const boundaryX = xOf(10.5);
  const activePoint = hoveredEpoch
    ? TRAINING_EPOCHS.find((e) => e.epoch === hoveredEpoch) ?? null
    : null;

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-[#DDE2DF] bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-[#111916]">{title}</h3>
        <div className="flex items-center gap-4 text-[11px] text-[#52605A]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-4 bg-[#0D6E4E]" />
            Train
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-4 border-t-2 border-dashed border-[#B45309]" />
            Validation
          </span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full overflow-visible"
        onMouseLeave={() => onHoverEpoch(null)}
        role="img"
        aria-label={title}
      >
        {/* Horizontal grid */}
        {ticks.map((t) => (
          <g key={t}>
            <line
              x1={padL}
              y1={yOf(t)}
              x2={width - padR}
              y2={yOf(t)}
              stroke="#E6EBE8"
              strokeWidth={1}
            />
            <text
              x={padL - 8}
              y={yOf(t) + 4}
              textAnchor="end"
              fontSize={10}
              fontFamily="IBM Plex Mono, monospace"
              fill="#66756F"
            >
              {metric === 'accuracy' ? `${Math.round(t * 100)}%` : t.toFixed(1)}
            </text>
          </g>
        ))}

        {/* Stage divider */}
        <line
          x1={boundaryX}
          y1={padT}
          x2={boundaryX}
          y2={height - padB}
          stroke="#9EB0A6"
          strokeWidth={1}
          strokeDasharray="4 4"
        />
        <text
          x={padL + 6}
          y={padT + 10}
          fontSize={10}
          fontFamily="DM Sans, sans-serif"
          fill="#66756F"
        >
          Stage 1 (Frozen)
        </text>
        <text
          x={boundaryX + 8}
          y={padT + 10}
          fontSize={10}
          fontFamily="DM Sans, sans-serif"
          fill="#66756F"
        >
          Stage 2 (Fine-Tune)
        </text>

        {/* X axis ticks */}
        {[1, 5, 10, 15, 20, 25].map((ep) => (
          <text
            key={ep}
            x={xOf(ep)}
            y={height - 12}
            textAnchor="middle"
            fontSize={10}
            fontFamily="IBM Plex Mono, monospace"
            fill="#66756F"
          >
            E{ep}
          </text>
        ))}

        {/* Curves */}
        <path d={trainPath} fill="none" stroke="#0D6E4E" strokeWidth={2.2} />
        <path d={valPath} fill="none" stroke="#B45309" strokeWidth={2.2} strokeDasharray="5 4" />

        {/* Hover crosshair */}
        {activePoint && (
          <g>
            <line
              x1={xOf(activePoint.epoch)}
              y1={padT}
              x2={xOf(activePoint.epoch)}
              y2={height - padB}
              stroke="#111916"
              strokeWidth={1}
              strokeOpacity={0.35}
            />
            <circle
              cx={xOf(activePoint.epoch)}
              cy={yOf(metric === 'accuracy' ? activePoint.trainAcc : activePoint.trainLoss)}
              r={4}
              fill="#0D6E4E"
            />
            <circle
              cx={xOf(activePoint.epoch)}
              cy={yOf(metric === 'accuracy' ? activePoint.valAcc : activePoint.valLoss)}
              r={4}
              fill="#B45309"
            />
          </g>
        )}

        {/* Interactive hit strips */}
        {TRAINING_EPOCHS.map((d) => {
          const stepW = plotW / (TRAINING_EPOCHS.length - 1);
          return (
            <rect
              key={d.epoch}
              x={xOf(d.epoch) - stepW / 2}
              y={padT}
              width={stepW}
              height={plotH}
              fill="transparent"
              onMouseEnter={() => onHoverEpoch(d.epoch)}
            />
          );
        })}
      </svg>

      {activePoint && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E6EBE8] pt-2.5 font-mono text-[11px] tabular-nums text-[#52605A]">
          <span>
            Epoch {activePoint.epoch} (Stage {activePoint.stage})
          </span>
          <span>
            Train:{' '}
            <strong className="text-[#0D6E4E]">
              {metric === 'accuracy'
                ? `${(activePoint.trainAcc * 100).toFixed(1)}%`
                : activePoint.trainLoss.toFixed(3)}
            </strong>{' '}
            · Val:{' '}
            <strong className="text-[#B45309]">
              {metric === 'accuracy'
                ? `${(activePoint.valAcc * 100).toFixed(1)}%`
                : activePoint.valLoss.toFixed(3)}
            </strong>{' '}
            · lr: {activePoint.lr.toExponential(1)}
          </span>
        </div>
      )}
    </div>
  );
}

export function TrainingView() {
  const [hoveredEpoch, setHoveredEpoch] = useState<number | null>(18);

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#DDE2DF] pb-5">
        <div>
          <p className="text-xs font-medium text-[#52605A]">
            Objective 3 · Two-Stage Fine-Tuning &amp; Vertex AI Workflow
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#111916] sm:text-3xl">
            Training Dynamics &amp; Architecture Benchmarks
          </h1>
        </div>
        <p className="text-xs text-[#66756F]">
          Reference 25-epoch EfficientNet-B0 curriculum run (batch 32 · T4 GPU)
        </p>
      </div>

      {/* Stage summary row */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-lg border border-[#DDE2DF] bg-white p-5">
          <p className="text-xs font-medium text-[#66756F]">Stage 1 · Epochs 1–10</p>
          <h2 className="mt-1 text-base font-semibold text-[#111916]">
            Frozen Backbone Head Warm-Up
          </h2>
          <p className="mt-2 text-xs leading-relaxed text-[#52605A]">
            All 4.05 M ImageNet weights remain frozen while the new 20-class projection head learns produce-specific decision boundaries without corrupting pretrained visual filters.
          </p>
          <dl className="mt-4 grid grid-cols-3 gap-3 border-t border-[#E6EBE8] pt-3 font-mono text-xs tabular-nums">
            <div>
              <dt className="font-sans text-[11px] text-[#66756F]">Optimizer</dt>
              <dd className="font-medium text-[#111916]">Adam 1e-3</dd>
            </div>
            <div>
              <dt className="font-sans text-[11px] text-[#66756F]">Trainable</dt>
              <dd className="font-medium text-[#111916]">0.33 M</dd>
            </div>
            <div>
              <dt className="font-sans text-[11px] text-[#66756F]">Peak val acc</dt>
              <dd className="font-medium text-[#0D6E4E]">91.1%</dd>
            </div>
          </dl>
        </div>

        <div className="rounded-lg border border-[#DDE2DF] bg-white p-5">
          <p className="text-xs font-medium text-[#66756F]">Stage 2 · Epochs 11–25</p>
          <h2 className="mt-1 text-base font-semibold text-[#111916]">
            Selective Top-30 Fine-Tuning
          </h2>
          <p className="mt-2 text-xs leading-relaxed text-[#52605A]">
            Unfreezes the top 30 MBConv and <span className="font-mono">top_conv</span> layers while locking BatchNorm moving statistics, trained with cosine decay and label smoothing (0.05).
          </p>
          <dl className="mt-4 grid grid-cols-3 gap-3 border-t border-[#E6EBE8] pt-3 font-mono text-xs tabular-nums">
            <div>
              <dt className="font-sans text-[11px] text-[#66756F]">Schedule</dt>
              <dd className="font-medium text-[#111916]">Cosine 1e-5</dd>
            </div>
            <div>
              <dt className="font-sans text-[11px] text-[#66756F]">Trainable</dt>
              <dd className="font-medium text-[#111916]">1.92 M</dd>
            </div>
            <div>
              <dt className="font-sans text-[11px] text-[#66756F]">Peak val acc</dt>
              <dd className="font-medium text-[#0D6E4E]">95.4%</dd>
            </div>
          </dl>
        </div>
      </div>

      {/* Dual curves */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <TrainingLineChart
          title="Classification Accuracy by Epoch"
          metric="accuracy"
          hoveredEpoch={hoveredEpoch}
          onHoverEpoch={setHoveredEpoch}
        />
        <TrainingLineChart
          title="Cross-Entropy Loss by Epoch"
          metric="loss"
          hoveredEpoch={hoveredEpoch}
          onHoverEpoch={setHoveredEpoch}
        />
      </div>

      {/* Benchmark table */}
      <section className="rounded-lg border border-[#DDE2DF] bg-white p-5">
        <div className="border-b border-[#E6EBE8] pb-3">
          <h2 className="text-base font-semibold text-[#111916]">Model Architecture Benchmark</h2>
          <p className="text-xs text-[#52605A]">
            Comparative reference evaluation on the held-out 15% produce validation split (n = 3,159).
          </p>
        </div>

        <div className="mt-2 overflow-x-auto">
          <table className="w-full min-w-[700px] text-left text-xs">
            <thead>
              <tr className="border-b border-[#E6EBE8] text-[#66756F]">
                <th className="py-2.5 pr-4 font-medium">Architecture</th>
                <th className="py-2.5 px-3 font-medium">Parameters</th>
                <th className="py-2.5 px-3 text-right font-medium">Val Accuracy</th>
                <th className="py-2.5 px-3 text-right font-medium">Macro F1</th>
                <th className="py-2.5 px-3 text-right font-medium">CPU Latency</th>
                <th className="py-2.5 pl-3 font-medium">Observation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF2EF]">
              {MODEL_COMPARISON_ROWS.map((row, idx) => (
                <tr
                  key={row.model}
                  className={idx === MODEL_COMPARISON_ROWS.length - 1 ? 'bg-[#ECF6F1]/55' : 'hover:bg-[#F9FBFA]'}
                >
                  <td className="py-2.5 pr-4 font-semibold text-[#111916]">{row.model}</td>
                  <td className="py-2.5 px-3 font-mono text-[#52605A] tabular-nums">{row.params}</td>
                  <td className="py-2.5 px-3 text-right font-mono font-semibold text-[#0D6E4E] tabular-nums">
                    {(row.valAccuracy * 100).toFixed(1)}%
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-[#111916] tabular-nums">
                    {(row.macroF1 * 100).toFixed(1)}%
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-[#52605A] tabular-nums">
                    {row.inferenceMsCpu} ms
                  </td>
                  <td className="py-2.5 pl-3 text-[#52605A]">{row.top1Notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
