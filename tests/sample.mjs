import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { starters, sample } from "../app/samples.mjs";
starters.forEach(([name, prompt], index) =>
  test(name, () => {
    const preview = sample(prompt).media[0];
    assert.equal(preview.url, "/" + index + ".svg");
    const next = sample("cooler", preview).media[0];
    assert.notEqual(preview.url, next.url);
    for (const file of [preview, next])
      assert.ok(existsSync("public" + file.url));
  }),
);
test("cooling twice keeps cool colors until restored",()=>{
 const a=sample("waves").media[0]
 const b=sample("cooler",a).media[0]
 assert.equal(sample("cooler",b).media[0].url,b.url)
 assert.equal(sample("restore warm tones",b).media[0].url,a.url)
})
