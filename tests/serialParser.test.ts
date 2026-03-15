import { parseDeviceLine, stringifyCommand } from "../src/shared/serialParser";

describe("serial line parsing", () => {
  it("parses telemetry JSON lines from the Arduino", () => {
    const parsed = parseDeviceLine(
      "{\"type\":\"telemetry\",\"tsMs\":500,\"rawAdc\":321,\"voltage\":1.57,\"pressureBar\":3.14,\"relayOn\":true,\"relayActiveLow\":false}"
    );

    expect(parsed).toEqual({
      type: "telemetry",
      tsMs: 500,
      rawAdc: 321,
      voltage: 1.57,
      pressureBar: 3.14,
      relayOn: true,
      relayActiveLow: false
    });
  });

  it("parses status JSON lines from the Arduino", () => {
    const parsed = parseDeviceLine(
      "{\"type\":\"status\",\"firmware\":\"1.0.0\",\"relayOn\":false,\"relayActiveLow\":true}"
    );

    expect(parsed).toEqual({
      type: "status",
      firmware: "1.0.0",
      relayOn: false,
      relayActiveLow: true
    });
  });

  it("rejects invalid payloads", () => {
    expect(parseDeviceLine("{\"hello\":\"world\"}")).toBeNull();
    expect(parseDeviceLine("not-json")).toBeNull();
  });

  it("serializes commands as newline-delimited JSON", () => {
    expect(stringifyCommand({ type: "setRelay", on: true })).toBe(
      "{\"type\":\"setRelay\",\"on\":true}\n"
    );
    expect(
      stringifyCommand({ type: "setRelayPolarity", activeLow: false })
    ).toBe("{\"type\":\"setRelayPolarity\",\"activeLow\":false}\n");
  });
});
