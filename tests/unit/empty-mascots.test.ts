import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.resolve(__dirname, "../..");

const MASCOTS = [
  { fixture: "empty-ati-done.svg", component: "src/components/empty-mascots/empty-ati-done.tsx", id: "ati-done" },
  { fixture: "empty-ato-no-orders.svg", component: "src/components/empty-mascots/empty-ato-no-orders.tsx", id: "ato-no-orders" },
  { fixture: "empty-ati-no-customers.svg", component: "src/components/empty-mascots/empty-ati-no-customers.tsx", id: "ati-no-customers" },
] as const;

function pathsOf(source: string): string[] {
  return [...source.matchAll(/<path\b[^>]*\sd="([^"]*)"/g)].map((match) => match[1].replace(/\s+/g, " ").trim());
}

describe("Ati／Ato 空狀態線稿", () => {
  it.each(MASCOTS)("$id 完整保留原檔 path、viewBox 與裝飾屬性", ({ fixture, component, id }) => {
    const svg = readFileSync(path.join(root, "tests/fixtures/empty-states", fixture), "utf8");
    const tsx = readFileSync(path.join(root, component), "utf8");
    expect(tsx).toContain('viewBox="0 0 1024 1024"');
    expect(tsx).toContain('transform="translate(0.000000,1024.000000) scale(0.100000,-0.100000)"');
    expect(tsx).toContain('fill="currentColor"');
    expect(tsx).toContain('stroke="none"');
    expect(tsx).toContain("width={64}");
    expect(tsx).toContain("height={64}");
    expect(tsx).toContain('className="empty-mascot h-16 w-16 shrink-0"');
    expect(tsx).toContain('aria-hidden="true"');
    expect(tsx).toContain('focusable="false"');
    expect(tsx).toContain(`data-empty-mascot="${id}"`);
    expect(pathsOf(tsx)).toEqual(pathsOf(svg));
    expect(pathsOf(svg).length).toBeGreaterThan(0);
  });

  it("淺色與深色模式用指定色，且不用 invert", () => {
    const css = readFileSync(path.join(root, "src/app/globals.css"), "utf8");
    expect(css).toContain("--empty-mascot: #795a43");
    expect(css).toContain("--empty-mascot: #f2ebe1");
    expect(css).toMatch(/@media \(prefers-color-scheme: dark\) \{\s*:root:not\(\[data-theme="light"\]\) \{[\s\S]*--empty-mascot: #f2ebe1/);
    expect(css).toMatch(/:root\[data-theme="dark"\] \{[\s\S]*--empty-mascot: #f2ebe1/);
    expect(css).toMatch(/:root\[data-theme="light"\] \{\s*--empty-mascot: #795a43/);
    expect(css).toMatch(/\.empty-mascot \{\s*color: var\(--empty-mascot\);\s*\}/);
    const mascotBlock = css.slice(css.indexOf(".empty-mascot"), css.indexOf(".empty-mascot") + 80);
    expect(mascotBlock).not.toMatch(/invert/i);
    expect(css).not.toMatch(/\.empty-mascot[\s\S]{0,120}invert/i);
  });
});
