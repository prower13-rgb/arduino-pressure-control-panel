import { appendTelemetrySample, trimTelemetryWindow } from "../src/shared/telemetryWindow";
import type { TelemetryMessage } from "../src/shared/protocol";

function telemetry(tsMs: number, pressureBar: number): TelemetryMessage {
  return {
    type: "telemetry",
    tsMs,
    rawAdc: 512,
    voltage: pressureBar / 2,
    pressureBar,
    relayOn: false,
    relayActiveLow: true
  };
}

describe("telemetry rolling window", () => {
  it("keeps only the latest 10 seconds of samples", () => {
    const samples = [
      telemetry(1_000, 1),
      telemetry(6_000, 2),
      telemetry(11_500, 3)
    ];

    expect(trimTelemetryWindow(samples, 11_500)).toEqual([
      telemetry(6_000, 2),
      telemetry(11_500, 3)
    ]);
  });

  it("trims old samples while appending a new telemetry point", () => {
    const next = appendTelemetrySample(
      [telemetry(2_000, 1), telemetry(7_000, 2)],
      telemetry(12_500, 4)
    );

    expect(next).toEqual([telemetry(7_000, 2), telemetry(12_500, 4)]);
  });
});
