export const SERIAL_BAUD_RATE = 115200;
export const ANALOG_REFERENCE_VOLTAGE = 5;
export const ADC_MAX = 1023;
export const PRESSURE_MAX_BAR = 10;
export const VOLTAGE_MAX = 5;
export const TELEMETRY_WINDOW_MS = 10_000;
export const HEARTBEAT_INTERVAL_MS = 1_000;
export const HEARTBEAT_TIMEOUT_MS = 2_000;
export const CONNECT_BOOT_GRACE_MS = 1_200;

export type HostCommand =
  | { type: "heartbeat" }
  | { type: "setRelay"; on: boolean }
  | { type: "setRelayPolarity"; activeLow: boolean };

export interface StatusMessage {
  type: "status";
  firmware: string;
  relayOn: boolean;
  relayActiveLow: boolean;
}

export interface TelemetryMessage {
  type: "telemetry";
  tsMs: number;
  rawAdc: number;
  voltage: number;
  pressureBar: number;
  relayOn: boolean;
  relayActiveLow: boolean;
}

export type DeviceMessage = StatusMessage | TelemetryMessage;

export interface SerialPortInfo {
  path: string;
  friendlyName: string;
  manufacturer?: string;
  serialNumber?: string;
}

export interface ConnectionState {
  connected: boolean;
  portPath: string | null;
  relayOn: boolean;
  lastError?: string;
}

export type FirmwareStage =
  | "idle"
  | "checking-cli"
  | "checking-core"
  | "compiling"
  | "uploading"
  | "done"
  | "error";

export interface FirmwareProgress {
  stage: FirmwareStage;
  message: string;
  percent: number;
  error?: string;
}

export type Unsubscribe = () => void;

export interface ArduinoDesktopApi {
  listPorts(): Promise<SerialPortInfo[]>;
  connect(portPath: string): Promise<ConnectionState>;
  disconnect(): Promise<ConnectionState>;
  setRelay(on: boolean): Promise<void>;
  setRelayPolarity(activeLow: boolean): Promise<void>;
  updateFirmware(portPath: string): Promise<void>;
  onTelemetry(listener: (message: TelemetryMessage) => void): Unsubscribe;
  onStatus(listener: (message: StatusMessage) => void): Unsubscribe;
  onConnection(listener: (state: ConnectionState) => void): Unsubscribe;
  onFirmwareProgress(listener: (progress: FirmwareProgress) => void): Unsubscribe;
}

function isBoolean(value: unknown): value is boolean {
  return typeof value === "boolean";
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

export function isStatusMessage(value: unknown): value is StatusMessage {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const candidate = value as Partial<StatusMessage>;
  return (
    candidate.type === "status" &&
    typeof candidate.firmware === "string" &&
    isBoolean(candidate.relayOn) &&
    isBoolean(candidate.relayActiveLow)
  );
}

export function isTelemetryMessage(value: unknown): value is TelemetryMessage {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const candidate = value as Partial<TelemetryMessage>;
  return (
    candidate.type === "telemetry" &&
    isFiniteNumber(candidate.tsMs) &&
    isFiniteNumber(candidate.rawAdc) &&
    isFiniteNumber(candidate.voltage) &&
    isFiniteNumber(candidate.pressureBar) &&
    isBoolean(candidate.relayOn) &&
    isBoolean(candidate.relayActiveLow)
  );
}
