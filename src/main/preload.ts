import { contextBridge, ipcRenderer } from "electron";
import type {
  ArduinoDesktopApi,
  ConnectionState,
  FirmwareProgress,
  StatusMessage,
  TelemetryMessage
} from "../shared/protocol";

function subscribe<T>(
  channel: string,
  listener: (payload: T) => void
): () => void {
  const wrapped = (_event: Electron.IpcRendererEvent, payload: T) => {
    listener(payload);
  };

  ipcRenderer.on(channel, wrapped);
  return () => {
    ipcRenderer.removeListener(channel, wrapped);
  };
}

const api: ArduinoDesktopApi = {
  listPorts: () => ipcRenderer.invoke("serial:listPorts"),
  connect: (portPath: string): Promise<ConnectionState> =>
    ipcRenderer.invoke("serial:connect", portPath),
  disconnect: (): Promise<ConnectionState> =>
    ipcRenderer.invoke("serial:disconnect"),
  setRelay: (on: boolean): Promise<void> =>
    ipcRenderer.invoke("serial:setRelay", on),
  setRelayPolarity: (activeLow: boolean): Promise<void> =>
    ipcRenderer.invoke("serial:setRelayPolarity", activeLow),
  updateFirmware: (portPath: string): Promise<void> =>
    ipcRenderer.invoke("firmware:update", portPath),
  onTelemetry: (listener: (message: TelemetryMessage) => void) =>
    subscribe("telemetry", listener),
  onStatus: (listener: (message: StatusMessage) => void) =>
    subscribe("status", listener),
  onConnection: (listener: (state: ConnectionState) => void) =>
    subscribe("connection", listener),
  onFirmwareProgress: (listener: (progress: FirmwareProgress) => void) =>
    subscribe("firmware:progress", listener)
};

contextBridge.exposeInMainWorld("arduinoApp", api);
