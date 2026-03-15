export type RelayDriveLevel = 0 | 1;

export function logicalRelayToPinLevel(on: boolean): RelayDriveLevel {
  return on ? 0 : 1;
}

export function pinLevelToLogicalRelay(level: RelayDriveLevel): boolean {
  return level === 0;
}
