import { randomInt } from "node:crypto";

export const rand = (min, max) => randomInt(min, max + 1);
export const pick = (list) => list[randomInt(0, list.length)];

export function shuffle(list) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = randomInt(0, i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// Round to at most two decimals, and print without trailing zeros.
export const round2 = (x) => Math.round(x * 100) / 100;
export const fmt = (x) => String(round2(x));

export function numberQuestion(subject, topic, prompt, answer, solution, tolerance = 0) {
  return { subject, topic, kind: "number", prompt, answer: round2(answer), tolerance, solution };
}

// A four-choice question. Distractors are picked from the pool, never equal to the answer.
export function choiceQuestion(subject, topic, prompt, answer, pool, solution) {
  const others = shuffle([...new Set(pool.map(String))].filter((x) => normalize(x) !== normalize(answer)));
  const choices = shuffle([String(answer), ...others.slice(0, 3)]);
  return { subject, topic, kind: "choice", prompt, choices, answer: String(answer), solution };
}

// Trim, lowercase, drop commas in numbers and spaces around them.
export function normalize(value) {
  return String(value ?? "")
    .normalize("NFKC")
    .trim()
    .toLowerCase()
    .replace(/(\d),(\d)/g, "$1$2")
    .replace(/\s+/g, " ")
    .replace(/[.!?]+$/, "");
}

export function isCorrect(question, given) {
  const g = normalize(given);
  if (!g) return false;
  if (question.kind === "number") {
    const m = g.replace(/,/g, "").match(/-?\d+(\.\d+)?/);
    if (!m) return false;
    const n = Number(m[0]);
    const a = Number(question.answer);
    if (question.tolerance) {
      return Math.abs(n - a) <= Math.abs(a) * question.tolerance + 1e-9;
    }
    return Math.abs(n - a) < 1e-9;
  }
  const accepted = [question.answer, ...(question.aliases || [])].map(normalize);
  return accepted.includes(g);
}
