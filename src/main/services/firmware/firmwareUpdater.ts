import { access } from "node:fs/promises";
import { spawn } from "node:child_process";
import { delimiter } from "node:path";
import { join } from "node:path";
import { app } from "electron";
import type { FirmwareProgress } from "../../../shared/protocol";

type ProgressReporter = (progress: FirmwareProgress) => void;

interface RunResult {
  stdout: string;
  stderr: string;
}

const WINDOWS_ARDUINO_CLI_PATH =
  "C:\\Program Files\\Arduino CLI\\arduino-cli.exe";

function report(
  sendProgress: ProgressReporter,
  progress: FirmwareProgress
): void {
  sendProgress(progress);
}

async function resolveArduinoCliCommand(): Promise<string> {
  const pathValue = process.env.PATH ?? "";
  const pathEntries = pathValue
    .split(delimiter)
    .map((entry) => entry.trim())
    .filter(Boolean);

  const candidateNames =
    process.platform === "win32"
      ? ["arduino-cli.exe", "arduino-cli.cmd", "arduino-cli.bat", "arduino-cli"]
      : ["arduino-cli"];

  const candidates = [
    ...pathEntries.flatMap((entry) =>
      candidateNames.map((name) => join(entry, name))
    ),
    WINDOWS_ARDUINO_CLI_PATH
  ];

  for (const candidate of candidates) {
    try {
      await access(candidate);
      return candidate;
    } catch {
      continue;
    }
  }

  return "arduino-cli";
}

async function runArduinoCli(args: string[]): Promise<RunResult> {
  const cliCommand = await resolveArduinoCliCommand();

  return new Promise((resolve, reject) => {
    const child = spawn(cliCommand, args, {
      windowsHide: true
    });

    let stdout = "";
    let stderr = "";

    child.stdout.on("data", (chunk: Buffer) => {
      stdout += chunk.toString("utf8");
    });

    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString("utf8");
    });

    child.on("error", (error) => {
      if ("code" in error && error.code === "ENOENT") {
        reject(
          new Error(
            "arduino-cli를 찾을 수 없습니다. 설치 후 PATH에 추가해 주세요."
          )
        );
        return;
      }

      reject(error);
    });

    child.on("close", (code) => {
      if (code === 0) {
        resolve({ stdout, stderr });
        return;
      }

      reject(
        new Error(
          stderr.trim() ||
            stdout.trim() ||
            `arduino-cli 실행이 실패했습니다. 종료 코드: ${code ?? "unknown"}`
        )
      );
    });
  });
}

function isAvrCoreInstalled(output: string): boolean {
  try {
    const parsed = JSON.parse(output) as Array<Record<string, unknown>>;
    return parsed.some((entry) => {
      const id = entry.ID ?? entry.id;
      return typeof id === "string" && id === "arduino:avr";
    });
  } catch {
    return output.includes("arduino:avr");
  }
}

export class FirmwareUpdater {
  async update(portPath: string, sendProgress: ProgressReporter): Promise<void> {
    const sketchDir = this.getSketchDirectory();

    report(sendProgress, {
      stage: "checking-cli",
      percent: 10,
      message: "arduino-cli 설치 여부를 확인하는 중..."
    });
    await runArduinoCli(["version"]);

    report(sendProgress, {
      stage: "checking-core",
      percent: 25,
      message: "arduino:avr 코어 설치 여부를 확인하는 중..."
    });
    const coreList = await runArduinoCli(["core", "list", "--format", "json"]);
    if (!isAvrCoreInstalled(coreList.stdout)) {
      throw new Error(
        "arduino:avr 코어가 설치되어 있지 않습니다. `arduino-cli core install arduino:avr`를 먼저 실행해 주세요."
      );
    }

    report(sendProgress, {
      stage: "compiling",
      percent: 60,
      message: "Arduino 펌웨어를 컴파일하는 중..."
    });
    await runArduinoCli(["compile", "--fqbn", "arduino:avr:uno", sketchDir]);

    report(sendProgress, {
      stage: "uploading",
      percent: 90,
      message: `${portPath} 포트로 펌웨어를 업로드하는 중...`
    });
    await runArduinoCli([
      "upload",
      "-p",
      portPath,
      "--fqbn",
      "arduino:avr:uno",
      sketchDir
    ]);

    report(sendProgress, {
      stage: "done",
      percent: 100,
      message: "펌웨어 업데이트가 완료되었습니다."
    });
  }

  private getSketchDirectory(): string {
    if (app.isPackaged) {
      return join(process.resourcesPath, "firmware", "pressure_control");
    }

    return join(app.getAppPath(), "firmware", "pressure_control");
  }
}
