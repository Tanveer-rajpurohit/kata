import { describe, expect, it } from "vitest";
import { escapeLike } from "../../../apps/api/src/modules/catalog/escape-like.js";

// User text goes into LIKE as a parameter, but % and _ are still wildcards
// inside the parameter. "%%%" must not match everything.
describe("escapeLike", () => {
  it.each([
    ["rock", "rock"],
    ["100%", "100\\%"],
    ["a_b", "a\\_b"],
    ["back\\slash", "back\\\\slash"],
    ["%_\\", "\\%\\_\\\\"],
  ])("should escape %j as %j", (input, expected) => {
    expect(escapeLike(input)).toBe(expected);
  });
});
