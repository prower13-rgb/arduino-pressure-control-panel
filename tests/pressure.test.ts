import {
  adcToPressureBar,
  adcToVoltage,
  voltageToPressureBar
} from "../src/shared/pressure";

describe("pressure conversion", () => {
  it("converts ADC extremes into the expected voltage range", () => {
    expect(adcToVoltage(0)).toBe(0);
    expect(adcToVoltage(1023)).toBe(5);
  });

  it("converts voltage into bar for a fixed 0-5V to 0-10bar scale", () => {
    expect(voltageToPressureBar(0)).toBe(0);
    expect(voltageToPressureBar(2.5)).toBe(5);
    expect(voltageToPressureBar(5)).toBe(10);
  });

  it("converts ADC into bar through the shared utility", () => {
    expect(adcToPressureBar(512)).toBeCloseTo(5.005, 3);
  });
});
