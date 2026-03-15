import { getDesktopApi } from "./desktopApi";
import { TelemetryChart } from "./components/TelemetryChart";
import { useDashboard } from "./hooks/useDashboard";

function formatNumber(value: number | null, digits: number): string {
  if (value === null) {
    return "--";
  }

  return value.toFixed(digits);
}

function formatFirmwareState(message: string, error?: string): string {
  return error ? `${message} (${error})` : message;
}

export function App() {
  const desktopApi = getDesktopApi();
  const {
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
  } = useDashboard(desktopApi);

  const firmwareBusy =
    isUpdatingFirmware &&
    firmwareProgress?.stage !== "done" &&
    firmwareProgress?.stage !== "error";
  const canToggleRelay = connection.connected && !firmwareBusy;
  const pressureValue = latestTelemetry ? formatNumber(latestTelemetry.pressureBar, 2) : "--";
  const voltageValue = latestTelemetry ? formatNumber(latestTelemetry.voltage, 2) : "--";
  const rawAdcValue = latestTelemetry ? String(latestTelemetry.rawAdc) : "--";
  const firmwareLabel = deviceStatus?.firmware ?? "1.0.0";

  return (
    <div className="app-shell">
      <div className="dashboard">
        <header className="panel topbar">
          <div className="brand-block">
            <span className="eyebrow">Arduino Uno R3</span>
            <h1>압력 제어 패널</h1>
            <p>실시간 압력 모니터링, 밸브 제어, 펌웨어 업로드</p>
          </div>

          <div className="toolbar">
            <label className="field">
              <span>COM 포트</span>
              <select
                value={selectedPort}
                onChange={(event) => setSelectedPort(event.target.value)}
                disabled={isConnecting || firmwareBusy}
              >
                {ports.length === 0 ? (
                  <option value="">포트를 찾지 못했습니다</option>
                ) : (
                  ports.map((port) => (
                    <option key={port.path} value={port.path}>
                      {port.friendlyName}
                    </option>
                  ))
                )}
              </select>
            </label>

            <button
              className="button button-ghost"
              onClick={() => {
                void refreshPorts();
              }}
              disabled={isRefreshingPorts || firmwareBusy}
            >
              {isRefreshingPorts ? "검색 중..." : "새로고침"}
            </button>

            <button
              className="button button-primary"
              onClick={() => {
                void toggleConnection();
              }}
              disabled={(!selectedPort && !connection.connected) || firmwareBusy}
            >
              {isConnecting ? "연결 처리 중..." : connection.connected ? "연결 해제" : "연결"}
            </button>

            <button
              className="button button-secondary"
              onClick={() => {
                void updateFirmware();
              }}
              disabled={!selectedPort || firmwareBusy || isConnecting}
            >
              {firmwareBusy ? "업데이트 중..." : "펌웨어 업데이트"}
            </button>

            <span
              className={`status-pill ${connection.connected ? "is-connected" : "is-idle"}`}
            >
              {connection.connected
                ? `연결됨 · ${connection.portPath ?? "포트 미상"}`
                : "연결 안 됨"}
            </span>
          </div>
        </header>

        <main className="content-grid">
          <section className="panel pressure-panel">
            <div className="panel-heading">
              <div>
                <span className="panel-kicker">Pressure</span>
                <h2>현재 압력</h2>
              </div>
              <span className="panel-badge">최근 10초 실시간 추이</span>
            </div>

            <div className="pressure-summary">
              <div className="pressure-main">
                <span className="pressure-value">{pressureValue}</span>
                <span className="pressure-unit">bar</span>
              </div>

              <div className="metric-grid">
                <article className="metric-card">
                  <span className="metric-label">입력 전압</span>
                  <strong className="metric-value">{voltageValue} V</strong>
                </article>
                <article className="metric-card">
                  <span className="metric-label">ADC 값</span>
                  <strong className="metric-value">{rawAdcValue}</strong>
                </article>
                <article className="metric-card">
                  <span className="metric-label">펌웨어</span>
                  <strong className="metric-value">{firmwareLabel}</strong>
                </article>
              </div>
            </div>

            <TelemetryChart samples={telemetrySamples} />
          </section>

          <aside className="side-stack">
            <section className="panel control-panel">
              <div className="panel-heading">
                <div>
                  <span className="panel-kicker">Solenoid</span>
                  <h2>밸브 제어</h2>
                </div>
                <span
                  className={`status-pill ${
                    connection.relayOn ? "is-open" : "is-safe"
                  }`}
                >
                  {connection.relayOn ? "현재 ON" : "현재 OFF"}
                </span>
              </div>

              <p className="panel-copy">
                기본값은 active-low이며, 연결 해제 또는 Arduino 재시작 시 자동으로 OFF
                됩니다. 필요하면 아래에서 active-high로 바꿀 수 있습니다.
              </p>

              <div className="polarity-block">
                <div className="polarity-copy">
                  <strong>릴레이 극성</strong>
                  <span>밸브가 안 붙으면 반대로 바꿔서 바로 테스트해 보세요.</span>
                </div>

                <div className="polarity-toggle" role="group" aria-label="릴레이 극성 선택">
                  <button
                    className={`mode-chip ${relayActiveLow ? "is-selected" : ""}`}
                    onClick={() => {
                      void changeRelayPolarity(true);
                    }}
                    disabled={isUpdatingRelayPolarity || firmwareBusy}
                  >
                    Active-Low
                  </button>
                  <button
                    className={`mode-chip ${!relayActiveLow ? "is-selected" : ""}`}
                    onClick={() => {
                      void changeRelayPolarity(false);
                    }}
                    disabled={isUpdatingRelayPolarity || firmwareBusy}
                  >
                    Active-High
                  </button>
                </div>
              </div>

              <button
                className={`button valve-button ${connection.relayOn ? "button-alert" : "button-primary"}`}
                onClick={() => {
                  void toggleRelay();
                }}
                disabled={!canToggleRelay || isTogglingRelay}
              >
                {isTogglingRelay
                  ? "명령 전송 중..."
                  : connection.relayOn
                    ? "밸브 OFF"
                    : "밸브 ON"}
              </button>
            </section>

            <section className="panel system-panel">
              <div className="panel-heading">
                <div>
                  <span className="panel-kicker">System</span>
                  <h2>시스템 상태</h2>
                </div>
              </div>

              <div className="system-list">
                <div className="system-row">
                  <span>센서 스케일</span>
                  <strong>0-5V → 0-10 bar</strong>
                </div>
                <div className="system-row">
                  <span>통신 속도</span>
                  <strong>115200 baud</strong>
                </div>
                <div className="system-row">
                  <span>안전 동작</span>
                  <strong>heartbeat 2초 타임아웃 시 OFF</strong>
                </div>
                <div className="system-row">
                  <span>릴레이 극성</span>
                  <strong>{relayActiveLow ? "Active-Low" : "Active-High"}</strong>
                </div>
                <div className="system-row">
                  <span>업데이트 대상</span>
                  <strong>Arduino Uno R3</strong>
                </div>
              </div>

              <div className="firmware-box">
                <span className="firmware-title">펌웨어 상태</span>
                <strong>
                  {firmwareProgress
                    ? formatFirmwareState(
                        firmwareProgress.message,
                        firmwareProgress.error
                      )
                    : "대기 중"}
                </strong>
                <div className="progress-track">
                  <div
                    className="progress-fill"
                    style={{ width: `${firmwareProgress?.percent ?? 0}%` }}
                  />
                </div>
                <p className="firmware-note">
                  펌웨어 업데이트를 시작하면 기존 연결은 자동으로 종료됩니다.
                </p>
              </div>
            </section>

            {errorMessage ? (
              <section className="panel error-panel">
                <span className="panel-kicker">Notice</span>
                <h2>확인 필요</h2>
                <p>{errorMessage}</p>
              </section>
            ) : null}
          </aside>
        </main>
      </div>
    </div>
  );
}
