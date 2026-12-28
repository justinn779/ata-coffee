import { describe, expect, it } from "vitest";
import { isPendingRoast, missingWeightNotes, roastDisplayName } from "../../src/lib/roast-display";

describe("烘豆顯示", () => {
  it("未選豆子時用備註前幾個字，沒有備註則未指定豆子", () => {
    expect(roastDisplayName({ coffeeId: null, note: "明天再補耶加雪菲水洗豆資料" })).toBe("明天再補耶加雪菲水洗豆資料".slice(0, 20));
    expect(roastDisplayName({ coffeeId: null, note: "" })).toBe("未指定豆子");
    expect(roastDisplayName({ coffeeId: "c1", coffeeName: "耶加雪菲" })).toBe("耶加雪菲");
  });
  it("已選豆子但缺重量時標示未記錄項目", () => {
    expect(isPendingRoast({ status: "DRAFT", coffeeId: null })).toBe(true);
    expect(missingWeightNotes({ coffeeId: "c1", greenWeightG: null, roastedWeightG: "400" })).toEqual(["未記錄投入重量，未扣生豆"]);
    expect(missingWeightNotes({ coffeeId: "c1", greenWeightG: "500", roastedWeightG: null })).toEqual(["未記錄出爐重量，未入熟豆庫存"]);
  });
});
