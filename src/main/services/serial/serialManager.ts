import { EventEmitter } from "node:events";
import { SerialPort } from "serialport";
import {
  CONNECT_BOOT_GRACE_MS,
  HEARTBEAT_INTERVAL_MS,
  SERIAL_BAUD_RATE,
  type ConnectionState,
  type HostCommand,
  type SerialPortInfo,
  type StatusMessage,
  type TelemetryMessage
} from "../../../shared/protocol";
import {
  parseDeviceLine,
  stringifyCommand
} from "../../../shared/serialParser";

type SerialManagerEventMap = {
  telemetry: (message: TelemetryMessage) => void;
  status: (message: StatusMessage) => void;
  connection: (state: ConnectionState) => void;
  error: (message: string) => void;
};

type ListedPort = Awaited<ReturnType<typeof SerialPort.list>>[number];

function openPort(port: SerialPort): Promise<void> {
  return new Promise((resolve, reject) => {
    port.open((error) => {
      if (error) {
        reject(error);
        return;
      }
      resolve();
    });
  });
}

function closePort(port: SerialPort): Promise<void> {
  return new Promise((resolve, reject) => {
    port.close((error) => {
      if (error) {
        reject(error);
        return;
      }
      resolve();
    });
  });
}

function toFriendlyName(port: ListedPort): string {
  const labelParts = [port.path];
  if (port.manufacturer) {
    labelParts.push(port.manufacturer);
  }
  return labelParts.join(" - ");
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export class SerialManager extends EventEmitter {
  private port: SerialPort | null = null;
  private currentPortPath: string | null = null;
  private relayOn = false;
  private buffer = "";
  private heartbeatTimer: NodeJS.Timeout | null = null;
  private closingByRequest = false;

  async listPorts(): Promise<SerialPortInfo[]> {
    const ports = await SerialPort.list();
    return ports
      .map((port) => ({
        path: port.path,
        manufacturer: port.manufacturer ?? undefined,
        serialNumber: port.serialNumber ?? undefined,
        friendlyName: toFriendlyName(port)
      }))
      .sort((left, right) => left.path.localeCompare(right.path));
  }

  getConnectionState(lastError?: string): ConnectionState {
    return {
      connected: Boolean(this.port?.isOpen),
      portPath: this.currentPortPath,
      relayOn: this.port?.isOpen ? this.relayOn : false,
      lastError
    };
  }

  async connect(portPath: string): Promise<ConnectionState> {
    await this.disconnect();

    const port = new SerialPort({
      path: portPath,
      baudRate: SERIAL_BAUD_RATE,
      autoOpen: false
    });

    port.on("data", (chunk: Buffer) => {
      this.handleIncomingChunk(chunk);
    });

    port.on("close", () => {
      const lastPath = this.currentPortPath;
      const expectedClose = this.closingByRequest;
      this.cleanupConnection();
      this.emit("connection", {
        connected: false,
        portPath: lastPath,
        relayOn: false,
        lastError: expectedClose ? undefined : "시리얼 연결이 종료되었습니다."
      } satisfies ConnectionState);
    });

    port.on("error", (error) => {
      this.emit("error", `시리얼 오류: ${error.message}`);
    });

    await openPort(port);
    this.port = port;
    this.currentPortPath = portPath;
    this.relayOn = false;
    await wait(CONNECT_BOOT_GRACE_MS);
    this.startHeartbeat();
    await this.writeCommand({ type: "setRelay", on: false });
    await this.writeCommand({ type: "heartbeat" });
    const state = this.getConnectionState();
    this.emit("connection", state);
    return state;
  }

  async disconnect(): Promise<ConnectionState> {
    const port = this.port;
    if (!port) {
      return this.getConnectionState();
    }

    this.stopHeartbeat();
    this.closingByRequest = true;
    const lastPath = this.currentPortPath;

    if (port.isOpen) {
      try {
        await this.writeCommand({ type: "setRelay", on: false });
      } catch {
        // Ignore write failures during shutdown.
      }

      try {
        await closePort(port);
      } catch {
        // Ignore close errors and continue cleaning up the local state.
      }
    }

    if (this.port === port) {
      this.cleanupConnection();
      const state: ConnectionState = {
        connected: false,
        portPath: lastPath,
        relayOn: false
      };
      this.emit("connection", state);
      return state;
    }

    return {
      connected: false,
      portPath: lastPath,
      relayOn: false
    };
  }

  async setRelay(on: boolean): Promise<void> {
    await this.writeCommand({ type: "setRelay", on });
    this.relayOn = on;
    this.emit("connection", this.getConnectionState());
  }

  async setRelayPolarity(activeLow: boolean): Promise<void> {
    await this.writeCommand({ type: "setRelayPolarity", activeLow });
  }

  override on<U extends keyof SerialManagerEventMap>(
    eventName: U,
    listener: SerialManagerEventMap[U]
  ): this {
    return super.on(eventName, listener);
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.heartbeatTimer = setInterval(() => {
      void this.writeCommand({ type: "heartbeat" }).catch((error) => {
        const message =
          error instanceof Error ? error.message : "heartbeat 전송에 실패했습니다.";
        this.emit("error", message);
      });
    }, HEARTBEAT_INTERVAL_MS);
  }

  private stopHeartbeat(): void {
    if (!this.heartbeatTimer) {
      return;
    }

    clearInterval(this.heartbeatTimer);
    this.heartbeatTimer = null;
  }

  private async writeCommand(command: HostCommand): Promise<void> {
    const port = this.port;
    if (!port || !port.isOpen) {
      throw new Error("Arduino가 연결되어 있지 않습니다.");
    }

    const payload = stringifyCommand(command);
    await new Promise<void>((resolve, reject) => {
      port.write(payload, (writeError) => {
        if (writeError) {
          reject(writeError);
          return;
        }

        port.drain((drainError) => {
          if (drainError) {
            reject(drainError);
            return;
          }
          resolve();
        });
      });
    });
  }

  private handleIncomingChunk(chunk: Buffer): void {
    this.buffer += chunk.toString("utf8");

    if (this.buffer.length > 8_192) {
      this.buffer = "";
      this.emit("error", "시리얼 버퍼가 너무 커져서 초기화했습니다.");
      return;
    }

    let newlineIndex = this.buffer.indexOf("\n");
    while (newlineIndex >= 0) {
      const line = this.buffer.slice(0, newlineIndex).trim();
      this.buffer = this.buffer.slice(newlineIndex + 1);

      if (line.length > 0) {
        const parsed = parseDeviceLine(line);
        if (!parsed) {
          this.emit("error", `알 수 없는 시리얼 메시지: ${line}`);
        } else if (parsed.type === "telemetry") {
          this.relayOn = parsed.relayOn;
          this.emit("telemetry", parsed);
        } else {
          this.relayOn = parsed.relayOn;
          this.emit("status", parsed);
        }
      }

      newlineIndex = this.buffer.indexOf("\n");
    }
  }

  private cleanupConnection(): void {
    this.stopHeartbeat();
    this.port?.removeAllListeners();
    this.port = null;
    this.buffer = "";
    this.currentPortPath = null;
    this.relayOn = false;
    this.closingByRequest = false;
  }
}
