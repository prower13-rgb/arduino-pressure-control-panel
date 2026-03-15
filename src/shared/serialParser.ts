import {
  isStatusMessage,
  isTelemetryMessage,
  type DeviceMessage,
  type HostCommand
} from "./protocol";

export function parseDeviceLine(line: string): DeviceMessage | null {
  try {
    const parsed = JSON.parse(line) as unknown;
    if (isStatusMessage(parsed) || isTelemetryMessage(parsed)) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function stringifyCommand(command: HostCommand): string {
  return `${JSON.stringify(command)}\n`;
}
