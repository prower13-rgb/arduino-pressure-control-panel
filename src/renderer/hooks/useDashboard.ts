import { useEffect, useState } from "react";
import { appendTelemetrySample } from "../../shared/telemetryWindow";
import type {
  ArduinoDesktopApi,
  ConnectionState,
  FirmwareProgress,
  SerialPortInfo,
  StatusMessage,
  TelemetryMessage
} from "../../shared/protocol";

const DISCONNECTED_STATE: ConnectionState = {
  connected: false,
  portPath: null,
  relayOn: false
};
const RELAY_POLARITY_STORAGE_KEY = "arduino-pressure-relay-polarity";

function loadStoredRelayPolarity(): boolean {
  if (typeof window === "undefined") {
    return true;
  }

  return window.localStorage.getItem(RELAY_POLARITY_STORAGE_KEY) !== "active-high";
}

function toErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "알 수 없는 오류가 발생했습니다.";
}

export function useDashboard(api: ArduinoDesktopApi) {
  const [ports, setPorts] = useState<SerialPortInfo[]>([]);
  const [selectedPort, setSelectedPort] = useState("");
  const [connection, setConnection] = useState<ConnectionState>(DISCONNECTED_STATE);
  const [latestTelemetry, setLatestTelemetry] = useState<TelemetryMessage | null>(null);
  const [telemetrySamples, setTelemetrySamples] = useState<TelemetryMessage[]>([]);
  const [deviceStatus, setDeviceStatus] = useState<StatusMessage | null>(null);
  const [relayActiveLow, setRelayActiveLow] = useState<boolean>(() =>
    loadStoredRelayPolarity()
  );
  const [firmwareProgress, setFirmwareProgress] = useState<FirmwareProgress | null>(
    null
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isRefreshingPorts, setIsRefreshingPorts] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [isTogglingRelay, setIsTogglingRelay] = useState(false);
  const [isUpdatingRelayPolarity, setIsUpdatingRelayPolarity] = useState(false);
  const [isUpdatingFirmware, setIsUpdatingFirmware] = useState(false);

  async function refreshPorts(): Promise<void> {
    setIsRefreshingPorts(true);
    try {
      const nextPorts = await api.listPorts();
      setPorts(nextPorts);
      setSelectedPort((current) => {
        if (nextPorts.some((port) => port.path === current)) {
          return current;
        }
        return nextPorts[0]?.path ?? "";
      });
    } catch (error) {
      setErrorMessage(toErrorMessage(error));
    } finally {
      setIsRefreshingPorts(false);
    }
  }

  async function toggleConnection(): Promise<void> {
    setErrorMessage(null);
    setIsConnecting(true);

    try {
      if (connection.connected) {
        const nextState = await api.disconnect();
        setConnection(nextState);
        return;
      }

      if (!selectedPort) {
        throw new Error("연결할 COM 포트를 먼저 선택해 주세요.");
      }

      setTelemetrySamples([]);
      setLatestTelemetry(null);
      const nextState = await api.connect(selectedPort);
      await api.setRelayPolarity(relayActiveLow);
      setConnection(nextState);
    } catch (error) {
      setErrorMessage(toErrorMessage(error));
    } finally {
      setIsConnecting(false);
    }
  }

  async function toggleRelay(): Promise<void> {
    if (!connection.connected) {
      setErrorMessage("Arduino가 연결되어 있지 않습니다.");
      return;
    }

    setErrorMessage(null);
    setIsTogglingRelay(true);
    try {
      await api.setRelay(!connection.relayOn);
      setConnection((current) => ({
        ...current,
        relayOn: !current.relayOn
      }));
    } catch (error) {
      setErrorMessage(toErrorMessage(error));
    } finally {
      setIsTogglingRelay(false);
    }
  }

  async function changeRelayPolarity(nextActiveLow: boolean): Promise<void> {
    if (nextActiveLow === relayActiveLow) {
      return;
    }

    const previous = relayActiveLow;
    setErrorMessage(null);
    setRelayActiveLow(nextActiveLow);

    if (!connection.connected) {
      return;
    }

    setIsUpdatingRelayPolarity(true);
    try {
      await api.setRelayPolarity(nextActiveLow);
    } catch (error) {
      setRelayActiveLow(previous);
      setErrorMessage(toErrorMessage(error));
    } finally {
      setIsUpdatingRelayPolarity(false);
    }
  }

  async function updateFirmware(): Promise<void> {
    if (!selectedPort) {
      setErrorMessage("펌웨어를 업로드할 COM 포트를 먼저 선택해 주세요.");
      return;
    }

    setErrorMessage(null);
    setIsUpdatingFirmware(true);
    setFirmwareProgress({
      stage: "checking-cli",
      percent: 0,
      message: "펌웨어 업데이트를 준비하는 중..."
    });

    try {
      await api.updateFirmware(selectedPort);
      setConnection(DISCONNECTED_STATE);
    } catch (error) {
      setErrorMessage(toErrorMessage(error));
    } finally {
      setIsUpdatingFirmware(false);
    }
  }

  useEffect(() => {
    void refreshPorts();

    const unsubscribeTelemetry = api.onTelemetry((message) => {
      setLatestTelemetry(message);
      setTelemetrySamples((current) => appendTelemetrySample(current, message));
      setRelayActiveLow(message.relayActiveLow);
      setConnection((current) => ({
        ...current,
        relayOn: message.relayOn
      }));
    });

    const unsubscribeStatus = api.onStatus((message) => {
      setDeviceStatus(message);
      setRelayActiveLow(message.relayActiveLow);
      setConnection((current) => ({
        ...current,
        relayOn: message.relayOn
      }));
    });

    const unsubscribeConnection = api.onConnection((state) => {
      setConnection(state);
      if (state.lastError) {
        setErrorMessage(state.lastError);
      }

      if (!state.connected) {
        setConnection((current) => ({
          ...current,
          connected: false,
          relayOn: false,
          portPath: state.portPath
        }));
      } else {
        setErrorMessage(null);
      }
    });

    const unsubscribeFirmware = api.onFirmwareProgress((progress) => {
      setFirmwareProgress(progress);
      if (progress.stage === "done") {
        setIsUpdatingFirmware(false);
      }
    });

    return () => {
      unsubscribeTelemetry();
      unsubscribeStatus();
      unsubscribeConnection();
      unsubscribeFirmware();
    };
  }, [api]);

  useEffect(() => {
    window.localStorage.setItem(
      RELAY_POLARITY_STORAGE_KEY,
      relayActiveLow ? "active-low" : "active-high"
    );
  }, [relayActiveLow]);

  return {
    ports,
    selectedPort,
    setSelectedPort,
    connection,
    latestTelemetry,
    telemetrySamples,
    deviceStatus,
    relayActiveLow,
    firmwareProgress,
    errorMessage,
    isRefreshingPorts,
    isConnecting,
    isTogglingRelay,
    isUpdatingRelayPolarity,
    isUpdatingFirmware,
    refreshPorts,
    toggleConnection,
    toggleRelay,
    changeRelayPolarity,
    updateFirmware
  };
}
