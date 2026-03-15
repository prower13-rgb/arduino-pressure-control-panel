import {
  PRESSURE_MAX_BAR,
  TELEMETRY_WINDOW_MS,
  type TelemetryMessage
} from "../../shared/protocol";

interface TelemetryChartProps {
  samples: TelemetryMessage[];
}

interface ChartPoint {
  x: number;
  y: number;
}

const WIDTH = 760;
const HEIGHT = 250;
const PADDING = {
  top: 20,
  right: 20,
  bottom: 28,
  left: 20
};

function formatPressureTick(value: number): string {
  return `${value.toFixed(1)} bar`;
}

function buildPoint(
  sample: TelemetryMessage,
  startTsMs: number,
  innerWidth: number,
  innerHeight: number
): ChartPoint {
  const xRatio = (sample.tsMs - startTsMs) / TELEMETRY_WINDOW_MS;
  const yRatio = sample.pressureBar / PRESSURE_MAX_BAR;

  return {
    x: PADDING.left + xRatio * innerWidth,
    y: PADDING.top + (1 - yRatio) * innerHeight
  };
}

function buildLinePath(points: ChartPoint[]): string {
  return points
    .map((point, index) =>
      `${index === 0 ? "M" : "L"} ${point.x.toFixed(2)} ${point.y.toFixed(2)}`
    )
    .join(" ");
}

export function TelemetryChart({ samples }: TelemetryChartProps) {
  if (samples.length === 0) {
    return (
      <div className="chart-empty">
        <strong>실시간 데이터 대기 중</strong>
        <span>Arduino를 연결하면 최근 10초 압력 추이가 여기에 표시됩니다.</span>
      </div>
    );
  }

  const latest = samples[samples.length - 1];
  const startTsMs = latest.tsMs - TELEMETRY_WINDOW_MS;
  const innerWidth = WIDTH - PADDING.left - PADDING.right;
  const innerHeight = HEIGHT - PADDING.top - PADDING.bottom;
  const points = samples.map((sample) =>
    buildPoint(sample, startTsMs, innerWidth, innerHeight)
  );
  const linePath = buildLinePath(points);
  const firstPoint = points[0];
  const lastPoint = points[points.length - 1];
  const areaPath = `${linePath} L ${lastPoint.x.toFixed(2)} ${(HEIGHT - PADDING.bottom).toFixed(
    2
  )} L ${firstPoint.x.toFixed(2)} ${(HEIGHT - PADDING.bottom).toFixed(2)} Z`;
  const yTicks = [0, 2.5, 5, 7.5, 10];

  return (
    <div className="chart-shell">
      <svg
        className="chart-svg"
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label="최근 10초 압력 차트"
      >
        <defs>
          <linearGradient id="pressureArea" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="var(--chart-area-strong)" />
            <stop offset="100%" stopColor="var(--chart-area-soft)" />
          </linearGradient>
        </defs>

        {yTicks.map((tick) => {
          const y =
            PADDING.top + (1 - tick / PRESSURE_MAX_BAR) * (HEIGHT - PADDING.top - PADDING.bottom);
          return (
            <g key={tick}>
              <line
                className="chart-grid"
                x1={PADDING.left}
                y1={y}
                x2={WIDTH - PADDING.right}
                y2={y}
              />
              <text className="chart-label" x={PADDING.left + 6} y={y - 6}>
                {formatPressureTick(tick)}
              </text>
            </g>
          );
        })}

        <text className="chart-label chart-label-bottom" x={PADDING.left} y={HEIGHT - 6}>
          -10s
        </text>
        <text
          className="chart-label chart-label-bottom"
          x={WIDTH - PADDING.right - 28}
          y={HEIGHT - 6}
        >
          지금
        </text>

        <path className="chart-area" d={areaPath} />
        <path className="chart-line" d={linePath} />
        <circle className="chart-dot" cx={lastPoint.x} cy={lastPoint.y} r="4.5" />
      </svg>
    </div>
  );
}
