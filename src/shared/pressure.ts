import {
  ADC_MAX,
  ANALOG_REFERENCE_VOLTAGE,
  PRESSURE_MAX_BAR,
  VOLTAGE_MAX
} from "./protocol";

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function adcToVoltage(
  rawAdc: number,
  referenceVoltage = ANALOG_REFERENCE_VOLTAGE
): number {
  const safeAdc = clamp(rawAdc, 0, ADC_MAX);
  return Number(((safeAdc * referenceVoltage) / ADC_MAX).toFixed(4));
}

export function voltageToPressureBar(
  voltage: number,
  maxVoltage = VOLTAGE_MAX,
  maxPressureBar = PRESSURE_MAX_BAR
): number {
  const safeVoltage = clamp(voltage, 0, maxVoltage);
  const ratio = maxVoltage === 0 ? 0 : safeVoltage / maxVoltage;
  return Number((ratio * maxPressureBar).toFixed(3));
}

export function adcToPressureBar(rawAdc: number): number {
  return voltageToPressureBar(adcToVoltage(rawAdc));
}
