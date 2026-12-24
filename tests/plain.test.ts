// The rules keep the course's words; what a learner reads must not.
import { expect, it } from "vitest";
import { plain, plainName } from "../shared/plain";
import fs from "node:fs";

it("shows every rule in plain words", () => {
  const src = fs.readFileSync(new URL("../shared/rules.ts", import.meta.url), "utf8");
  const rules = [...src.matchAll(/rule: (["`])(.*?)\1/g)].map((m) => plain(m[2].replace(/\$\{.*?\}/g, "9")));
  expect(rules.length).toBeGreaterThan(40);
  expect(rules.filter((r) => /logline|coverage|stakes|\bbeats?\b|\barc\b|\bbible\b|cliffhanger|identity words|safe zone|[a-z]_[a-z]/i.test(r))).toEqual([]);
  expect(plain("BIBLE OK")).toBe("All good");
  expect(plainName("Beat sheet")).toBe("Outline");
});
