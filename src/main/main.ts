import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { app, BrowserWindow } from "electron";
import { registerIpcHandlers } from "./ipc";
import { FirmwareUpdater } from "./services/firmware/firmwareUpdater";
import { SerialManager } from "./services/serial/serialManager";

const serialManager = new SerialManager();
const firmwareUpdater = new FirmwareUpdater();

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

async function showFatalErrorPage(
  window: BrowserWindow,
  heading: string,
  details: string
): Promise<void> {
  const html = `
    <!doctype html>
    <html lang="en">
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title>Pressure Control Panel</title>
        <style>
          body {
            margin: 0;
            min-height: 100vh;
            display: grid;
            place-items: center;
            padding: 20px;
            font-family: "Segoe UI", sans-serif;
            background: linear-gradient(180deg, #f8f2df 0%, #efe4c0 100%);
            color: #23262d;
          }
          main {
            width: min(720px, 100%);
            padding: 28px;
            border-radius: 28px;
            background: rgba(255, 253, 247, 0.97);
            border: 2px solid rgba(35, 38, 45, 0.14);
            box-shadow: 0 20px 50px rgba(138, 94, 19, 0.12);
          }
          h1 {
            margin: 0 0 10px;
            font-size: 28px;
          }
          p {
            margin: 0 0 14px;
            color: #5f6570;
            line-height: 1.5;
          }
          pre {
            margin: 0;
            padding: 16px;
            border-radius: 18px;
            background: #fff8e4;
            border: 1px solid rgba(35, 38, 45, 0.1);
            white-space: pre-wrap;
            word-break: break-word;
          }
        </style>
      </head>
      <body>
        <main>
          <h1>${escapeHtml(heading)}</h1>
          <p>The desktop window could not load correctly.</p>
          <p>Please restart the app. If this keeps happening, rebuild or reinstall the package.</p>
          <pre>${escapeHtml(details)}</pre>
        </main>
      </body>
    </html>
  `;

  await window.loadURL(`data:text/html;charset=UTF-8,${encodeURIComponent(html)}`);
}

function getRendererEntryUrl(): string {
  return pathToFileURL(join(app.getAppPath(), "dist", "renderer", "index.html")).toString();
}

function broadcast(channel: string, payload: unknown): void {
  for (const window of BrowserWindow.getAllWindows()) {
    if (!window.isDestroyed()) {
      window.webContents.send(channel, payload);
    }
  }
}

function createMainWindow(): BrowserWindow {
  const window = new BrowserWindow({
    width: 1180,
    height: 780,
    minWidth: 980,
    minHeight: 640,
    backgroundColor: "#f8f2df",
    autoHideMenuBar: true,
    title: "압력 제어 패널",
    webPreferences: {
      preload: join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  window.webContents.on(
    "did-fail-load",
    (_event, errorCode, errorDescription, validatedURL) => {
      const details = [
        `errorCode: ${errorCode}`,
        `errorDescription: ${errorDescription}`,
        `validatedURL: ${validatedURL || "(empty)"}`
      ].join("\n");
      console.error("Renderer failed to load.", details);
      void showFatalErrorPage(window, "Renderer failed to load", details);
    }
  );

  window.webContents.on("render-process-gone", (_event, details) => {
    const message = `reason: ${details.reason}\nexitCode: ${details.exitCode}`;
    console.error("Renderer process exited unexpectedly.", message);
    void showFatalErrorPage(window, "Renderer process exited", message);
  });

  window.webContents.on("preload-error", (_event, preloadPath, error) => {
    const message = `preloadPath: ${preloadPath}\n${error.message}`;
    console.error("Preload script failed.", message);
    void showFatalErrorPage(window, "Preload script failed", message);
  });

  const devServerUrl = process.env.VITE_DEV_SERVER_URL;
  if (devServerUrl) {
    void window.loadURL(devServerUrl);
  } else {
    void window.loadURL(getRendererEntryUrl()).catch((error: Error) => {
      console.error("Unable to open renderer entry file.", error);
      void showFatalErrorPage(
        window,
        "Unable to open renderer entry file",
        error.message
      );
    });
  }

  return window;
}

function wireMainEvents(): void {
  serialManager.on("telemetry", (message) => {
    broadcast("telemetry", message);
  });

  serialManager.on("status", (message) => {
    broadcast("status", message);
  });

  serialManager.on("connection", (state) => {
    broadcast("connection", state);
  });

  serialManager.on("error", (message) => {
    broadcast("connection", serialManager.getConnectionState(message));
  });
}

app.whenReady().then(() => {
  registerIpcHandlers(serialManager, firmwareUpdater, broadcast);
  wireMainEvents();
  createMainWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

app.on("before-quit", () => {
  void serialManager.disconnect();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
