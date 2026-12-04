import { useRef, type PointerEvent } from "react";
import { frequencyToT, MAX_DB, totalDb, tToFrequency, type Band } from "@/entities/eq";

const WIDTH = 1000;
const HEIGHT = 470;
const PLOT = { left: 40, right: 980, top: 16, bottom: 422 };
const GRID_FREQUENCIES: Array<[number, string]> = [
  [32, "32"],
  [63, "63"],
  [125, "125"],
  [250, "250"],
  [500, "500"],
  [1000, "1k"],
  [2000, "2k"],
  [4000, "4k"],
  [8000, "8k"],
  [16000, "16k"],
];
const GRID_DB = [-12, -6, 6, 12];

function xOf(frequency: number): number {
  return PLOT.left + frequencyToT(frequency) * (PLOT.right - PLOT.left);
}

function yOf(db: number): number {
  const clamped = Math.min(MAX_DB, Math.max(-MAX_DB, db));
  return PLOT.top + ((MAX_DB - clamped) / (2 * MAX_DB)) * (PLOT.bottom - PLOT.top);
}

function dbOf(y: number): number {
  const ratio = (y - PLOT.top) / (PLOT.bottom - PLOT.top);
  return Math.min(MAX_DB, Math.max(-MAX_DB, MAX_DB - ratio * 2 * MAX_DB));
}

interface EqChartProps {
  bands: Band[];
  selected: number;
  onSelect: (index: number) => void;
  onGainChange: (index: number, gain: number) => void;
}

export function EqChart({ bands, selected, onSelect, onGainChange }: EqChartProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragIndex = useRef<number | null>(null);

  const points: string[] = [];
  const samples = 300;
  for (let i = 0; i <= samples; i += 1) {
    const frequency = tToFrequency(i / samples);
    const x = xOf(frequency).toFixed(2);
    const y = yOf(totalDb(bands, frequency)).toFixed(2);
    points.push(`${i === 0 ? "M" : "L"}${x},${y}`);
  }
  const curve = points.join(" ");
  const zeroY = yOf(0);
  const area = `${curve} L${PLOT.right},${zeroY} L${PLOT.left},${zeroY} Z`;
  const activeBand = bands[selected] ?? bands[0];

  const moveDot = (event: PointerEvent<SVGCircleElement>, index: number) => {
    if (dragIndex.current !== index) {
      return;
    }
    const svg = svgRef.current;
    if (!svg) {
      return;
    }
    const rect = svg.getBoundingClientRect();
    const y = ((event.clientY - rect.top) / rect.height) * HEIGHT;
    const gain = Math.round(dbOf(y) * 2) / 2;
    onGainChange(index, gain);
  };

  return (
    <svg
      ref={svgRef}
      className="eq-chart"
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      role="img"
      aria-label={`均衡器频率响应曲线，当前选中 ${Math.round(activeBand?.frequency ?? 0)} Hz，增益 ${
        activeBand?.gain.toFixed(1) ?? "0.0"
      } dB`}
    >
      <defs>
        <linearGradient id="eq-area-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--mantine-color-brand-4)" stopOpacity={0.24} />
          <stop offset="100%" stopColor="var(--mantine-color-brand-4)" stopOpacity={0} />
        </linearGradient>
      </defs>

      <rect x="0" y="0" width={WIDTH} height={HEIGHT} rx="10" className="eq-bg" />

      {GRID_FREQUENCIES.map(([frequency]) => (
        <line
          key={frequency}
          x1={xOf(frequency)}
          x2={xOf(frequency)}
          y1={PLOT.top}
          y2={PLOT.bottom}
          className="eq-grid"
        />
      ))}
      {GRID_DB.map((db) => (
        <line
          key={db}
          x1={PLOT.left}
          x2={PLOT.right}
          y1={yOf(db)}
          y2={yOf(db)}
          className="eq-grid"
        />
      ))}
      <line x1={PLOT.left} x2={PLOT.right} y1={zeroY} y2={zeroY} className="eq-zero" />

      <path d={area} className="eq-area" />
      <path d={curve} className="eq-curve-glow" />
      <path d={curve} className="eq-curve" />

      {bands.map((band, index) => (
        <g key={index}>
          {index === selected ? (
            <circle className="eq-dot-halo" cx={xOf(band.frequency)} cy={yOf(band.gain)} r={13} />
          ) : null}
          <circle
            cx={xOf(band.frequency)}
            cy={yOf(band.gain)}
            r={index === selected ? 7 : 5.5}
            className={index === selected ? "eq-dot selected" : "eq-dot"}
            onPointerDown={(event) => {
              event.preventDefault();
              dragIndex.current = index;
              onSelect(index);
              event.currentTarget.setPointerCapture(event.pointerId);
            }}
            onPointerMove={(event) => moveDot(event, index)}
            onPointerUp={() => {
              dragIndex.current = null;
            }}
            onPointerCancel={() => {
              dragIndex.current = null;
            }}
          />
        </g>
      ))}

      {GRID_FREQUENCIES.map(([frequency, label]) => (
        <text key={frequency} x={xOf(frequency)} y={PLOT.bottom + 22} className="eq-label" textAnchor="middle">
          {label}
        </text>
      ))}
      {[
        [12, "+12"],
        [6, "+6"],
        [0, "0"],
        [-6, "−6"],
        [-12, "−12"],
      ].map(([db, label]) => (
        <text key={label} x={PLOT.left - 10} y={yOf(Number(db)) + 4} className="eq-label" textAnchor="end">
          {label}
        </text>
      ))}
      <text x={PLOT.right} y={PLOT.bottom + 40} className="eq-label" textAnchor="end">
        Hz
      </text>
      <text x={PLOT.left - 10} y={12} className="eq-label" textAnchor="end">
        dB
      </text>
    </svg>
  );
}