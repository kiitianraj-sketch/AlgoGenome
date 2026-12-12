import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import config from "../apps/web/next.config.mjs";
const read = (path) =>
  JSON.parse(readFileSync(new URL("../" + path, import.meta.url)));
test("all six workspaces define a build and inherit strict TypeScript", () => {
  assert.equal(read("tsconfig.base.json").compilerOptions.strict, true);
  for (const path of [
    "apps/cli",
    "apps/web",
    "apps/api",
    "packages/shared",
    "packages/db",
    "packages/engine",
  ]) {
    assert.ok(read(path + "/package.json").scripts.build);
    assert.equal(
      read(path + "/tsconfig.json").extends,
      "../../tsconfig.base.json",
    );
  }
});
test("the Next rewrite preserves the API path", async () => {
  const [rule] = await config.rewrites();
  assert.equal(rule.source, "/api/:path*");
  assert.equal(new URL(rule.destination).pathname, "/api/:path*");
});
test("workspace text retains AA contrast on every themed reading surface", () => {
  const css = readFileSync(
    new URL("../apps/web/app/style.css", import.meta.url),
    "utf8",
  );
  const themes = [...css.matchAll(/:root\s*\{([^}]+)\}/g)];
  assert.equal(themes.length, 2);
  function luminance(hex) {
    const channels = hex.match(/[0-9a-f]{2}/gi).map((pair) => {
      const s = parseInt(pair, 16) / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
  }
  for (const [, block] of themes) {
    const colors = Object.fromEntries(
      [...block.matchAll(/--([\w-]+):\s*(#[\da-f]{6});/gi)].map(
        ([, name, hex]) => [name, luminance(hex)],
      ),
    );
    for (const text of ["ink", "muted", "leaf", "error", "accent"]) {
      for (const surface of ["ground", "paper", "tint"]) {
        const [low, high] = [colors[text], colors[surface]].sort(
          (a, b) => a - b,
        );
        const ratio = (high + 0.05) / (low + 0.05);
        assert.ok(ratio >= 4.5, text + " on " + surface + ": " + ratio);
      }
    }
  }
});
