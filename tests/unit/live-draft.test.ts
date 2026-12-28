import { afterEach, describe, expect, it, vi } from "vitest";
import { formatLiveStartedAt, isLiveDraftStale, LIVE_STALE_MS, saveLive, staleLiveSummary, withoutDropEvent, type LiveDraft } from "../../src/app/(app)/roasting/live-draft";

const draft = (over: Partial<LiveDraft> = {}): LiveDraft => ({
  greenLotId: "",
  roasterId: "r1",
  greenWeightG: "300",
  chargeTempC: "200",
  note: "",
  steps: { heat: 5, air: 1, drum: 1 },
  ctl: { heat: 60, air: null, drum: null },
  startedAt: Date.parse("2026-12-24T01:30:00.000Z"),
  roastedAtLocal: "2026-12-24T09:30",
  droppedAt: null,
  rows: { 0: { bt: 200, heat: 60, air: null, drum: null } },
  events: {},
  beep: true,
  ...over,
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("即時烘豆草稿", () => {
  it("剛好 3 小時以內不算過期，超過才詢問", () => {
    const d = draft({ startedAt: 1_000_000 });
    expect(isLiveDraftStale(d, 1_000_000 + LIVE_STALE_MS)).toBe(false);
    expect(isLiveDraftStale(d, 1_000_000 + LIVE_STALE_MS + 1)).toBe(true);
  });

  it("選擇畫面的開始時間用月/日（週）時:分", () => {
    expect(formatLiveStartedAt(Date.parse("2026-12-24T01:30:00.000Z"))).toBe("12/24（四）09:30");
  });

  it("已下豆未過帳的摘要寫尚未過帳", () => {
    const text = staleLiveSummary(draft({ droppedAt: 590, events: { DROP: { t: 590, bt: 210 } } }));
    expect(text).toContain("已下豆 9:50，尚未過帳");
  });

  it("取消下豆會刪掉 DROP，不會留下 undefined", () => {
    const next = withoutDropEvent(draft({ droppedAt: 120, events: { DRY_END: { t: 90, bt: 150 }, DROP: { t: 120, bt: 200 } } }));
    expect(next.droppedAt).toBeNull();
    expect(next.events.DROP).toBeUndefined();
    expect("DROP" in next.events).toBe(false);
    expect(next.events.DRY_END?.t).toBe(90);
  });

  it("存檔失敗時回傳 false", () => {
    vi.stubGlobal("localStorage", {
      setItem: () => {
        throw new Error("quota");
      },
    });
    expect(saveLive(draft())).toBe(false);
  });
});
