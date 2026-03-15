import type { ArduinoDesktopApi } from "../shared/protocol";

function createUnavailableBridgeError(): Error {
  return new Error(
    "The Electron desktop bridge is not available. Restart the app. If the problem continues, rebuild or reinstall the packaged app."
  );
}

export function getDesktopApi(): ArduinoDesktopApi {
  const maybeApi = (window as Window & {
    arduinoApp?: ArduinoDesktopApi;
  }).arduinoApp;

  if (maybeApi) {
    return maybeApi;
  }

  return {
    async listPorts() {
      throw createUnavailableBridgeError();
    },
    async connect() {
      throw createUnavailableBridgeError();
    },
    async disconnect() {
      throw createUnavailableBridgeError();
    },
    async setRelay() {
      throw createUnavailableBridgeError();
    },
    async setRelayPolarity() {
      throw createUnavailableBridgeError();
    },
    async updateFirmware() {
      throw createUnavailableBridgeError();
    },
    onTelemetry() {
      return () => {};
    },
    onStatus() {
      return () => {};
    },
    onConnection() {
      return () => {};
    },
    onFirmwareProgress() {
      return () => {};
    }
  };
}
