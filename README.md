# Arduino 압력 제어 패널

Arduino Uno R3와 압력 트랜스미터, 릴레이 기반 솔레노이드 밸브를 위한 Windows 데스크톱 GUI 프로젝트입니다.

## 주요 기능
- 최근 10초 압력 데이터를 실시간 차트로 표시
- 현재 압력(bar), 전압(V), ADC 값 표시
- 솔레노이드 밸브 ON/OFF 제어
- COM 포트 연결/해제
- `arduino-cli` 기반 펌웨어 컴파일 및 업로드

## 하드웨어 기준
- 보드: `Arduino Uno R3`
- 압력 입력: `A0`
- 릴레이 출력: `D7`
- 릴레이 로직: `active-low`
- 센서 스케일: `0-5V = 0-10 bar`
- 시리얼 속도: `115200 baud`

## 폴더 구조
- [`src/main`](/C:/Users/prowe/OneDrive/바탕%20화면/AI/src/main): Electron 메인 프로세스, IPC, 시리얼, 펌웨어 업데이트
- [`src/renderer`](/C:/Users/prowe/OneDrive/바탕%20화면/AI/src/renderer): React 기반 GUI
- [`src/shared`](/C:/Users/prowe/OneDrive/바탕%20화면/AI/src/shared): 공용 타입, 변환 로직, 파서
- [`firmware/pressure_control/pressure_control.ino`](/C:/Users/prowe/OneDrive/바탕%20화면/AI/firmware/pressure_control/pressure_control.ino): Arduino 펌웨어

## 설치
1. Node.js 24 이상 설치
2. `arduino-cli` 설치 후 PATH 등록
3. `arduino-cli core install arduino:avr` 실행
4. 프로젝트 루트에서 `npm install`

## 실행
- 개발 모드: `npm run dev`
- 빌드: `npm run build`
- 테스트: `npm run test`
- Windows 패키징: `npm run package`

## 배선 메모
- 압력 변환기 `0-5V` 출력을 Arduino `A0`에 연결
- 압력 변환기 GND와 Arduino GND를 공통 접지
- 릴레이 입력 제어선을 Arduino `D7`에 연결
- 24VDC 솔레노이드는 릴레이 접점을 통해 전원 제어
- Arduino 핀으로 24V를 직접 구동하지 말고 반드시 릴레이 모듈을 사용

## 펌웨어 업데이트 동작
- 앱에서 `펌웨어 업데이트`를 누르면 기존 시리얼 연결이 먼저 종료됩니다.
- 이후 `arduino-cli compile --fqbn arduino:avr:uno`와 `arduino-cli upload -p <COM포트>` 순서로 실행합니다.

## 참고
- 현재 버전은 데이터 저장, 보정 화면, 알람, 다중 밸브 기능을 포함하지 않습니다.
- 실제 센서가 `0-5V`가 아닌 경우 `src/shared/pressure.ts`와 펌웨어 상수 값을 함께 조정해야 합니다.
