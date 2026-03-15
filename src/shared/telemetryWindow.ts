import { TELEMETRY_WINDOW_MS, type TelemetryMessage } from "./protocol";

export function trimTelemetryWindow(
  samples: TelemetryMessage[],
  latestTsMs: number,
  windowMs = TELEMETRY_WINDOW_MS
): TelemetryMessage[] {
  const minTimestamp = latestTsMs - windowMs;
  return samples.filter((sample) => sample.tsMs >= minTimestamp);
}

export function appendTelemetrySample(
  samples: TelemetryMessage[],
  sample: TelemetryMessage,
  windowMs = TELEMETRY_WINDOW_MS
): TelemetryMessage[] {
  return trimTelemetryWindow([...samples, sample], sample.tsMs, windowMs);
}
