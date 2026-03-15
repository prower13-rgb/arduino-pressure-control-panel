import type { ArduinoDesktopApi } from "../shared/protocol";

declare global {
  interface Window {
    arduinoApp: ArduinoDesktopApi;
  }
}

export {};
