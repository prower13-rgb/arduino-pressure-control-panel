import { logicalRelayToPinLevel, pinLevelToLogicalRelay } from "../src/shared/relay";

describe("relay active-low mapping", () => {
  it("maps logical ON to a low output level", () => {
    expect(logicalRelayToPinLevel(true)).toBe(0);
    expect(logicalRelayToPinLevel(false)).toBe(1);
  });

  it("maps the low output level back to logical ON", () => {
    expect(pinLevelToLogicalRelay(0)).toBe(true);
    expect(pinLevelToLogicalRelay(1)).toBe(false);
  });
});
