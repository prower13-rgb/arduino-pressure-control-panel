#include <Arduino.h>
#include <string.h>

namespace {
constexpr char FIRMWARE_VERSION[] = "1.0.0";
constexpr uint8_t PRESSURE_PIN = A0;
constexpr uint8_t RELAY_PIN = 7;

constexpr unsigned long SAMPLE_INTERVAL_MS = 50;
constexpr unsigned long TELEMETRY_INTERVAL_MS = 100;
constexpr unsigned long HEARTBEAT_TIMEOUT_MS = 2000;

constexpr float ANALOG_REFERENCE_VOLTAGE = 5.0f;
constexpr float MAX_PRESSURE_BAR = 10.0f;
constexpr uint16_t ADC_MAX = 1023;

constexpr size_t COMMAND_BUFFER_SIZE = 96;
constexpr uint8_t FILTER_SIZE = 4;

char commandBuffer[COMMAND_BUFFER_SIZE];
size_t commandLength = 0;

uint16_t pressureSamples[FILTER_SIZE];
uint8_t pressureSampleIndex = 0;
uint8_t pressureSampleCount = 0;

bool relayOn = false;
bool relayActiveLow = true;
unsigned long lastSampleAtMs = 0;
unsigned long lastTelemetryAtMs = 0;
unsigned long lastHeartbeatAtMs = 0;
}  // namespace

void applyRelayOutput() {
  const uint8_t onLevel = relayActiveLow ? LOW : HIGH;
  const uint8_t offLevel = relayActiveLow ? HIGH : LOW;
  digitalWrite(RELAY_PIN, relayOn ? onLevel : offLevel);
}

void setRelayState(bool on) {
  relayOn = on;
  applyRelayOutput();
}

void setRelayPolarity(bool activeLow) {
  relayActiveLow = activeLow;
  applyRelayOutput();
}

float rawToVoltage(uint16_t raw) {
  return (static_cast<float>(raw) * ANALOG_REFERENCE_VOLTAGE) / ADC_MAX;
}

float voltageToPressureBar(float voltage) {
  if (voltage < 0.0f) {
    voltage = 0.0f;
  }

  if (voltage > ANALOG_REFERENCE_VOLTAGE) {
    voltage = ANALOG_REFERENCE_VOLTAGE;
  }

  return (voltage / ANALOG_REFERENCE_VOLTAGE) * MAX_PRESSURE_BAR;
}

void pushPressureSample(uint16_t raw) {
  pressureSamples[pressureSampleIndex] = raw;
  pressureSampleIndex = (pressureSampleIndex + 1) % FILTER_SIZE;
  if (pressureSampleCount < FILTER_SIZE) {
    pressureSampleCount++;
  }
}

uint16_t getFilteredPressureRaw() {
  uint32_t total = 0;
  for (uint8_t index = 0; index < pressureSampleCount; index++) {
    total += pressureSamples[index];
  }

  if (pressureSampleCount == 0) {
    return 0;
  }

  return static_cast<uint16_t>(total / pressureSampleCount);
}

void publishStatus() {
  Serial.print(F("{\"type\":\"status\",\"firmware\":\""));
  Serial.print(FIRMWARE_VERSION);
  Serial.print(F("\",\"relayOn\":"));
  Serial.print(relayOn ? F("true") : F("false"));
  Serial.print(F(",\"relayActiveLow\":"));
  Serial.print(relayActiveLow ? F("true") : F("false"));
  Serial.println(F("}"));
}

void publishTelemetry() {
  const uint16_t raw = getFilteredPressureRaw();
  const float voltage = rawToVoltage(raw);
  const float pressureBar = voltageToPressureBar(voltage);

  Serial.print(F("{\"type\":\"telemetry\",\"tsMs\":"));
  Serial.print(millis());
  Serial.print(F(",\"rawAdc\":"));
  Serial.print(raw);
  Serial.print(F(",\"voltage\":"));
  Serial.print(voltage, 3);
  Serial.print(F(",\"pressureBar\":"));
  Serial.print(pressureBar, 3);
  Serial.print(F(",\"relayOn\":"));
  Serial.print(relayOn ? F("true") : F("false"));
  Serial.print(F(",\"relayActiveLow\":"));
  Serial.print(relayActiveLow ? F("true") : F("false"));
  Serial.println(F("}"));
}

void handleCommand(const char* line) {
  if (strstr(line, "\"type\":\"heartbeat\"") != nullptr) {
    lastHeartbeatAtMs = millis();
    return;
  }

  if (strstr(line, "\"type\":\"setRelay\"") != nullptr) {
    lastHeartbeatAtMs = millis();

    if (strstr(line, "\"on\":true") != nullptr) {
      setRelayState(true);
    } else if (strstr(line, "\"on\":false") != nullptr) {
      setRelayState(false);
    }

    publishStatus();
    return;
  }

  if (strstr(line, "\"type\":\"setRelayPolarity\"") != nullptr) {
    lastHeartbeatAtMs = millis();

    if (strstr(line, "\"activeLow\":true") != nullptr) {
      setRelayPolarity(true);
    } else if (strstr(line, "\"activeLow\":false") != nullptr) {
      setRelayPolarity(false);
    }

    publishStatus();
  }
}

void readSerialCommands() {
  while (Serial.available() > 0) {
    const char nextChar = static_cast<char>(Serial.read());

    if (nextChar == '\r') {
      continue;
    }

    if (nextChar == '\n') {
      commandBuffer[commandLength] = '\0';
      if (commandLength > 0) {
        handleCommand(commandBuffer);
      }
      commandLength = 0;
      continue;
    }

    if (commandLength >= COMMAND_BUFFER_SIZE - 1) {
      commandLength = 0;
      continue;
    }

    commandBuffer[commandLength++] = nextChar;
  }
}

void samplePressure() {
  pushPressureSample(static_cast<uint16_t>(analogRead(PRESSURE_PIN)));
}

void setup() {
  pinMode(RELAY_PIN, OUTPUT);
  setRelayState(false);

  for (uint8_t index = 0; index < FILTER_SIZE; index++) {
    pushPressureSample(static_cast<uint16_t>(analogRead(PRESSURE_PIN)));
  }

  Serial.begin(115200);
  lastHeartbeatAtMs = millis();
  lastSampleAtMs = millis();
  lastTelemetryAtMs = millis();

  publishStatus();
}

void loop() {
  readSerialCommands();

  const unsigned long now = millis();

  if (now - lastHeartbeatAtMs > HEARTBEAT_TIMEOUT_MS && relayOn) {
    setRelayState(false);
    publishStatus();
  }

  if (now - lastSampleAtMs >= SAMPLE_INTERVAL_MS) {
    lastSampleAtMs = now;
    samplePressure();
  }

  if (now - lastTelemetryAtMs >= TELEMETRY_INTERVAL_MS) {
    lastTelemetryAtMs = now;
    publishTelemetry();
  }
}
