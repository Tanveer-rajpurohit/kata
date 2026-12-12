import { describe, expect, it } from "vitest";
import {
  encodeQr,
  formatBits,
  reedSolomonDivisor,
  reedSolomonRemainder,
  versionBits,
} from "../../../apps/web/lib/qr.js";

// Reference values from ISO/IEC 18004 and the widely used thonky.com worked example.
describe("QR encoder", () => {
  it("should compute Reed-Solomon codewords for the HELLO WORLD 1-M example", () => {
    const data = [32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17];
    expect(reedSolomonRemainder(data, reedSolomonDivisor(10))).toEqual([196, 35, 39, 119, 235, 215, 231, 226, 93, 23]);
  });

  it.each([
    [0, 0, 0b101010000010010],
    [0, 1, 0b111011111000100],
    [5, 0, 0b100000011001110],
    [7, 0, 0b100101010100000],
  ])("should produce the format string for mask %d level bits %d", (mask, level, expected) => {
    expect(formatBits(mask, level)).toBe(expected);
  });

  it("should produce the version 7 information string", () => {
    expect(versionBits(7)).toBe(0b000111110010010100);
  });

  it("should fit a Kata ticket code in a 37x37 (version 5) symbol with finder patterns in three corners", () => {
    const m = encodeQr(`KATA1.3f1c2a8e-6a51-4c1e-9d55-0b2f0f6c9a11.${"A".repeat(22)}`);
    const finderRow = [true, true, true, true, true, true, true, false];
    expect({
      size: m.length,
      topLeft: m[0]!.slice(0, 8),
      topRight: m[0]!.slice(-7),
      bottomLeft: m[36]!.slice(0, 7),
      darkModule: m[37 - 8]![8],
    }).toEqual({ size: 37, topLeft: finderRow, topRight: finderRow.slice(0, 7), bottomLeft: finderRow.slice(0, 7), darkModule: true });
  });

  it("should be deterministic", () => {
    expect(encodeQr("KATA1.x")).toEqual(encodeQr("KATA1.x"));
  });
});
