import test from "node:test";
import assert from "node:assert";
import { makeQuestion, SUBJECT_IDS, isCorrect } from "../lib/questions/index.js";

test("every subject makes valid questions", () => {
  for (const s of [...SUBJECT_IDS, "mixed"]) for (let i = 0; i < 300; i++) {
    const q = makeQuestion(s);
    assert.ok(q.prompt && q.solution && q.topic, `${s} missing fields`);
    if (q.kind === "choice") {
      assert.ok(q.choices.length >= 2 && q.choices.includes(q.answer), `${s} choices ${q.prompt}`);
      assert.equal(new Set(q.choices).size, q.choices.length, `${s} duplicate choices ${q.prompt}`);
    }
    assert.ok(isCorrect(q, String(q.answer)), `${s} self-check ${q.prompt}`);
    assert.ok(!isCorrect(q, "zzz"), `${s} accepts junk`);
  }
});
