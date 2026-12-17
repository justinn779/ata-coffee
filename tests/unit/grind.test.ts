import { describe, expect, it } from "vitest";
import { DomainError } from "../../src/lib/errors";
import { GRIND_NOT_ALLOWED, componentGrind, grindMark, resolveGrind } from "../../src/lib/grind";

describe("研磨", () => {
  it("可代磨沒帶時預設不磨，代磨保留", () => {
    expect(resolveGrind(true, undefined)).toBe("NONE");
    expect(resolveGrind(true, "")).toBe("NONE");
    expect(resolveGrind(true, "NONE")).toBe("NONE");
    expect(resolveGrind(true, "GROUND")).toBe("GROUND");
  });

  it("套組裡沒勾可代磨的組件一律不磨，不計入代磨", () => {
    expect(componentGrind("GROUND", true)).toBe("GROUND");
    expect(componentGrind("NONE", true)).toBe("NONE");
    expect(componentGrind("GROUND", false)).toBe("NONE");
    expect(componentGrind("NONE", false)).toBe("NONE");
    expect(componentGrind(null, false)).toBeNull();
    expect(grindMark(componentGrind("GROUND", false))).toBe("");
    expect(grindMark(componentGrind("GROUND", true))).toBe("（代磨）");
  });

  it("不可代磨拒絕代磨，不磨與沒帶存空值", () => {
    expect(resolveGrind(false, undefined)).toBeNull();
    expect(resolveGrind(false, "NONE")).toBeNull();
    expect(() => resolveGrind(false, "GROUND")).toThrow(DomainError);
    expect(() => resolveGrind(false, "GROUND")).toThrow(GRIND_NOT_ALLOWED);
  });
});
