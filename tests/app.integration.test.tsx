import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { App } from "../src/renderer/App";
import type {
  ArduinoDesktopApi,
  ConnectionState,
  FirmwareProgress,
  StatusMessage,
  TelemetryMessage
} from "../src/shared/protocol";

interface MockBridgeController {
  api: ArduinoDesktopApi;
  emitTelemetry(message: TelemetryMessage): void;
  emitStatus(message: StatusMessage): void;
  emitConnection(state: ConnectionState): void;
  emitFirmware(progress: FirmwareProgress): void;
}

function createMockBridge(): MockBridgeController {
  const telemetryListeners = new Set<(message: TelemetryMessage) => void>();
  const statusListeners = new Set<(message: StatusMessage) => void>();
  const connectionListeners = new Set<(state: ConnectionState) => void>();
  const firmwareListeners = new Set<(progress: FirmwareProgress) => void>();

  const api: ArduinoDesktopApi = {
    listPorts: vi.fn().mockResolvedValue([
      {
        path: "COM3",
        friendlyName: "COM3 - Arduino Uno"
      }
    ]),
    connect: vi.fn().mockResolvedValue({
      connected: true,
      portPath: "COM3",
      relayOn: false
    }),
    disconnect: vi.fn().mockResolvedValue({
      connected: false,
      portPath: "COM3",
      relayOn: false
    }),
    setRelay: vi.fn().mockResolvedValue(undefined),
    setRelayPolarity: vi.fn().mockResolvedValue(undefined),
    updateFirmware: vi.fn().mockResolvedValue(undefined),
    onTelemetry(listener) {
      telemetryListeners.add(listener);
      return () => telemetryListeners.delete(listener);
    },
    onStatus(listener) {
      statusListeners.add(listener);
      return () => statusListeners.delete(listener);
    },
    onConnection(listener) {
      connectionListeners.add(listener);
      return () => connectionListeners.delete(listener);
    },
    onFirmwareProgress(listener) {
      firmwareListeners.add(listener);
      return () => firmwareListeners.delete(listener);
    }
  };

  return {
    api,
    emitTelemetry(message) {
      telemetryListeners.forEach((listener) => listener(message));
    },
    emitStatus(message) {
      statusListeners.forEach((listener) => listener(message));
    },
    emitConnection(state) {
      connectionListeners.forEach((listener) => listener(state));
    },
    emitFirmware(progress) {
      firmwareListeners.forEach((listener) => listener(progress));
    }
  };
}

describe("App integration", () => {
  it("lists ports, connects, renders telemetry, and toggles the valve", async () => {
    const bridge = createMockBridge();
    window.arduinoApp = bridge.api;

    render(<App />);

    await waitFor(() => {
      expect(bridge.api.listPorts).toHaveBeenCalledTimes(1);
    });

    const connectButton = screen.getByRole("button", { name: "연결" });
    const valveButton = screen.getByRole("button", { name: "밸브 ON" });
    expect(valveButton).toBeDisabled();

    fireEvent.click(connectButton);
    await waitFor(() => {
      expect(bridge.api.connect).toHaveBeenCalledWith("COM3");
    });

    await waitFor(() => {
      expect(bridge.api.setRelayPolarity).toHaveBeenCalledWith(true);
    });

    await act(async () => {
      bridge.emitConnection({
        connected: true,
        portPath: "COM3",
        relayOn: false
      });
    });

    await waitFor(() => {
      expect(screen.getByText("연결됨 · COM3")).toBeInTheDocument();
    });

    await act(async () => {
      bridge.emitStatus({
        type: "status",
        firmware: "1.0.0",
        relayOn: false,
        relayActiveLow: true
      });
      bridge.emitTelemetry({
        type: "telemetry",
        tsMs: 1_000,
        rawAdc: 512,
        voltage: 2.5,
        pressureBar: 5,
        relayOn: false,
        relayActiveLow: true
      });
    });

    await waitFor(() => {
      expect(screen.getByText("5.00")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "밸브 ON" }));
    await waitFor(() => {
      expect(bridge.api.setRelay).toHaveBeenCalledWith(true);
    });
  });

  it("shows firmware progress messages from the main process bridge", async () => {
    const bridge = createMockBridge();
    window.arduinoApp = bridge.api;

    render(<App />);

    await waitFor(() => {
      expect(bridge.api.listPorts).toHaveBeenCalledTimes(1);
    });

    await act(async () => {
      bridge.emitFirmware({
        stage: "uploading",
        percent: 90,
        message: "COM3 포트로 펌웨어를 업로드하는 중..."
      });
    });

    expect(
      screen.getByText("COM3 포트로 펌웨어를 업로드하는 중...")
    ).toBeInTheDocument();
  });

  it("updates relay polarity while connected", async () => {
    const bridge = createMockBridge();
    window.arduinoApp = bridge.api;

    render(<App />);

    await waitFor(() => {
      expect(bridge.api.listPorts).toHaveBeenCalledTimes(1);
    });

    fireEvent.click(screen.getByRole("button", { name: "연결" }));

    await waitFor(() => {
      expect(bridge.api.connect).toHaveBeenCalledWith("COM3");
    });

    await act(async () => {
      bridge.emitConnection({
        connected: true,
        portPath: "COM3",
        relayOn: false
      });
    });

    fireEvent.click(screen.getByRole("button", { name: "Active-High" }));

    await waitFor(() => {
      expect(bridge.api.setRelayPolarity).toHaveBeenLastCalledWith(false);
    });
  });
});
