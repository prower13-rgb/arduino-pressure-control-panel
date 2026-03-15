import { ipcMain } from "electron";
import type { FirmwareProgress } from "../shared/protocol";
import { FirmwareUpdater } from "./services/firmware/firmwareUpdater";
import { SerialManager } from "./services/serial/serialManager";

type BroadcastFn = (channel: string, payload: unknown) => void;

export function registerIpcHandlers(
  serialManager: SerialManager,
  firmwareUpdater: FirmwareUpdater,
  broadcast: BroadcastFn
): void {
  ipcMain.handle("serial:listPorts", async () => serialManager.listPorts());

  ipcMain.handle("serial:connect", async (_event, portPath: string) =>
    serialManager.connect(portPath)
  );

  ipcMain.handle("serial:disconnect", async () => serialManager.disconnect());

  ipcMain.handle("serial:setRelay", async (_event, on: boolean) => {
    await serialManager.setRelay(on);
  });

  ipcMain.handle(
    "serial:setRelayPolarity",
    async (_event, activeLow: boolean) => {
      await serialManager.setRelayPolarity(activeLow);
    }
  );

  ipcMain.handle("firmware:update", async (_event, portPath: string) => {
    await serialManager.disconnect();

    try {
      await firmwareUpdater.update(portPath, (progress) => {
        broadcast("firmware:progress", progress);
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "펌웨어 업데이트에 실패했습니다.";

      const payload: FirmwareProgress = {
        stage: "error",
        percent: 100,
        message: "펌웨어 업데이트에 실패했습니다.",
        error: message
      };
      broadcast("firmware:progress", payload);
      throw new Error(message);
    }
  });
}
