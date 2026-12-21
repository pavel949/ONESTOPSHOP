import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import villas from "../src/data/layantara.json";
import photos from "../src/data/layantaraPhotos.json";

const units = new Set(villas.flatMap((v) => v.units));
const sets = photos as Record<string, { n: string; w: number; h: number; ru: string; en: string }[]>;

test("every Layantara villa gallery belongs to a real villa and has light WebP files", () => {
  assert.ok(Object.keys(sets).length >= 15);
  for (const [unit, list] of Object.entries(sets)) {
    assert.ok(units.has(unit), unit + " is not a Layantara villa");
    assert.ok(list.length >= 5, unit + " needs at least 5 photos");
    assert.equal(new Set(list.map((p) => p.n)).size, list.length, unit + " has duplicate photos");
    for (const p of list) {
      assert.ok(p.ru && p.en, unit + "/" + p.n + " needs captions");
      for (const size of ["600", "1200"]) {
        const file = "public/bang/layantara/villas/" + unit + "/" + p.n + "-" + size + ".webp";
        assert.ok(existsSync(file), file + " missing");
        const head = readFileSync(file).subarray(0, 12).toString("latin1");
        assert.ok(head.startsWith("RIFF") && head.endsWith("WEBP"), file + " is not WebP");
        assert.ok(statSync(file).size < 400_000, file + " is too heavy");
      }
    }
  }
});

test("every Layantara category has at least one villa with its own gallery", () => {
  for (const v of villas) assert.ok(v.units.some((u) => sets[u]?.length), v.name + " has no villa gallery");
});

test("resort cover loop is short and light", () => {
  const file = "public/bang/layantara/resort-loop.mp4";
  assert.ok(existsSync(file));
  assert.ok(statSync(file).size < 1_500_000);
});
