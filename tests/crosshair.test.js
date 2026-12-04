import test from "node:test";
import assert from "node:assert/strict";
import { parseCrosshair, CROSSHAIR_PRESETS } from "../shared/crosshair.js";
test("the requested code controls the actual rendered rectangles", () => {
  const code = "0;P;d;1;f;0;0t;4;0l;1;0o;0;0a;1;0f;0;1b;0";
  const result = parseCrosshair(code);
  assert.equal(result.code, code);
  assert.equal(result.rects.length, 5);
  assert.equal(result.dot.enabled, true);
  assert.deepEqual(result.rects[0], {
    x: 0,
    y: -2,
    width: 1,
    height: 4,
    opacity: 1,
  });
  assert.equal(result.dynamic, false);
});
test("all bundled presets parse and use their own code values", () => {
  for (const p of CROSSHAIR_PRESETS) {
    const result = parseCrosshair(p.code);
    assert.ok(result.rects.length);
    assert.equal(result.code, p.code);
    if (p.style === "dot") assert.equal(result.rects.length, 1);
  }
  assert.equal(parseCrosshair(CROSSHAIR_PRESETS[1].code).color, "#00ffff");
});
test("malformed, duplicate, oversized and out-of-range codes fail visibly", () => {
  for (const code of [
    "garbage",
    "0;P;d",
    "0;P;d;1;d;0",
    "0;P;0l;999",
    "0;P;c;8",
    "0;P;0a;NaN",
    "0;P;0l;1.5",
    "0;S;c;1",
    "0;P;d;1;",
    "0;P;<script>;1",
    "0;P;" + "a".repeat(4096),
  ])
    assert.throws(() => parseCrosshair(code), code);
});
test("custom colors, split lengths, outlines, dot opacity and unknown fields", () => {
  const data = parseCrosshair(
    "0;P;c;8;u;12AB34FF;h;1;t;2;o;0.4;d;1;z;3;a;0.7;0l;6;0v;2;0g;1;0m;1;1b;0;q;1;A;c;1;S;c;4",
  );
  assert.equal(data.color, "#12AB34");
  assert.equal(data.outline.thickness, 2);
  assert.equal(data.rects[2].height, 2);
  assert.equal(data.rects.at(-1).opacity, 0.7);
  assert.equal(data.warnings.length, 3);
  assert.match(data.warnings[0], /q/);
  assert.equal(data.dynamic, true);
});
