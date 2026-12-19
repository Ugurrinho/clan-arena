// Subjects made from code with random values: no fixed bank to leak, and each template
// writes its own worked solution.
import { rand, pick, numberQuestion, choiceQuestion, fmt, round2 } from "./util.js";

export const Math_ = {
  linear() {
    const x = rand(-9, 12), a = rand(2, 9), b = rand(-20, 20);
    const c = a * x + b;
    const bText = b < 0 ? `- ${-b}` : `+ ${b}`;
    return numberQuestion("math", "Linear equations", `Solve for x: ${a}x ${bText} = ${c}`, x,
      `${a}x = ${c} ${b < 0 ? "+" : "-"} ${Math.abs(b)} = ${c - b}, so x = ${c - b} / ${a} = ${x}.`);
  },
  percent() {
    const p = pick([5, 10, 15, 20, 25, 30, 40, 50, 75]), n = rand(2, 40) * 20;
    return numberQuestion("math", "Percentages", `What is ${p}% of ${n}?`, (p * n) / 100,
      `${p}% of ${n} = ${p}/100 × ${n} = ${fmt((p * n) / 100)}.`);
  },
  order() {
    const a = rand(2, 20), b = rand(2, 12), c = rand(2, 12), d = rand(1, 9);
    return numberQuestion("math", "Order of operations", `Work out ${a} + ${b} × ${c} - ${d}`, a + b * c - d,
      `Multiply first: ${b} × ${c} = ${b * c}. Then ${a} + ${b * c} - ${d} = ${a + b * c - d}.`);
  },
  area() {
    if (rand(0, 1)) {
      const w = rand(3, 20), h = rand(3, 20);
      return numberQuestion("math", "Area", `A rectangle is ${w} cm by ${h} cm. What is its area in cm²?`, w * h,
        `Area = width × height = ${w} × ${h} = ${w * h} cm².`);
    }
    const base = rand(2, 15) * 2, h = rand(3, 20);
    return numberQuestion("math", "Area", `A triangle has base ${base} cm and height ${h} cm. What is its area in cm²?`, (base * h) / 2,
      `Area = ½ × base × height = ½ × ${base} × ${h} = ${(base * h) / 2} cm².`);
  },
  powers() {
    const a = rand(2, 12), b = rand(2, 12);
    return numberQuestion("math", "Powers", `Work out ${a}² + ${b}²`, a * a + b * b,
      `${a}² = ${a * a} and ${b}² = ${b * b}, so the sum is ${a * a + b * b}.`);
  },
  fractions() {
    const d = pick([2, 4, 5, 8, 10]), a = rand(1, d * 3), b = rand(1, d * 3);
    return numberQuestion("math", "Fractions", `Write ${a}/${d} + ${b}/${d} as a decimal.`, (a + b) / d,
      `Same denominator: (${a} + ${b})/${d} = ${a + b}/${d} = ${fmt((a + b) / d)}.`);
  },
};

export const Physics = {
  speed() {
    const t = rand(4, 30), v = rand(3, 30);
    const d = v * t;
    return numberQuestion("physics", "Speed", `A car covers ${d} m in ${t} s. What is its speed in m/s?`, v,
      `speed = distance / time = ${d} / ${t} = ${v} m/s.`, 0.01);
  },
  density() {
    const rho = pick([0.8, 1, 2.7, 7.9, 11.3, 19.3]), v = rand(2, 50);
    const m = round2(rho * v);
    return numberQuestion("physics", "Density", `A block has mass ${m} g and volume ${v} cm³. What is its density in g/cm³?`, rho,
      `density = mass / volume = ${m} / ${v} = ${fmt(rho)} g/cm³.`, 0.01);
  },
  ohm() {
    const i = pick([0.5, 1, 1.5, 2, 2.5, 3, 4]), r = rand(2, 60);
    const v = round2(i * r);
    if (rand(0, 1)) {
      return numberQuestion("physics", "Ohm's law", `A ${r} Ω resistor carries ${i} A. What is the voltage across it in volts?`, v,
        `V = I × R = ${i} × ${r} = ${fmt(v)} V.`, 0.01);
    }
    return numberQuestion("physics", "Ohm's law", `A ${v} V battery drives ${i} A through a resistor. What is its resistance in ohms?`, r,
      `R = V / I = ${v} / ${i} = ${r} Ω.`, 0.01);
  },
  force() {
    const m = rand(2, 40), a = pick([0.5, 1.5, 2, 2.5, 3, 4, 5]);
    return numberQuestion("physics", "F = ma", `A ${m} kg box accelerates at ${a} m/s². What force acts on it in newtons?`, m * a,
      `F = m × a = ${m} × ${a} = ${fmt(m * a)} N.`, 0.01);
  },
  work() {
    const f = rand(5, 80), d = rand(2, 25);
    return numberQuestion("physics", "Work", `A force of ${f} N moves a crate ${d} m along its direction. How much work is done, in joules?`, f * d,
      `W = F × d = ${f} × ${d} = ${f * d} J.`, 0.01);
  },
  kinetic() {
    const m = rand(1, 20) * 2, v = rand(2, 15);
    return numberQuestion("physics", "Kinetic energy", `A ${m} kg cart moves at ${v} m/s. What is its kinetic energy in joules?`, 0.5 * m * v * v,
      `KE = ½ × m × v² = ½ × ${m} × ${v}² = ${0.5 * m * v * v} J.`, 0.01);
  },
};

const ELEMENTS = [
  ["H", "Hydrogen", 1, 1], ["He", "Helium", 2, 4], ["C", "Carbon", 6, 12], ["N", "Nitrogen", 7, 14],
  ["O", "Oxygen", 8, 16], ["Na", "Sodium", 11, 23], ["Mg", "Magnesium", 12, 24], ["Al", "Aluminium", 13, 27],
  ["Si", "Silicon", 14, 28], ["P", "Phosphorus", 15, 31], ["S", "Sulfur", 16, 32], ["Cl", "Chlorine", 17, 35.5],
  ["K", "Potassium", 19, 39], ["Ca", "Calcium", 20, 40], ["Fe", "Iron", 26, 56], ["Cu", "Copper", 29, 63.5],
  ["Zn", "Zinc", 30, 65], ["Ag", "Silver", 47, 108], ["Sn", "Tin", 50, 119], ["Au", "Gold", 79, 197],
  ["Hg", "Mercury", 80, 201], ["Pb", "Lead", 82, 207], ["Ne", "Neon", 10, 20], ["Ar", "Argon", 18, 40],
];
const COMPOUNDS = [
  ["H₂O", "water", 18, "2 × 1 + 16"], ["CO₂", "carbon dioxide", 44, "12 + 2 × 16"],
  ["NaCl", "sodium chloride", 58.5, "23 + 35.5"], ["CH₄", "methane", 16, "12 + 4 × 1"],
  ["NH₃", "ammonia", 17, "14 + 3 × 1"], ["O₂", "oxygen gas", 32, "2 × 16"],
  ["CaCO₃", "calcium carbonate", 100, "40 + 12 + 3 × 16"], ["H₂SO₄", "sulfuric acid", 98, "2 × 1 + 32 + 4 × 16"],
  ["MgO", "magnesium oxide", 40, "24 + 16"], ["HCl", "hydrogen chloride", 36.5, "1 + 35.5"],
];

export const Chemistry = {
  symbol() {
    const [sym, name] = pick(ELEMENTS);
    return choiceQuestion("chemistry", "Element symbols", `Which element has the symbol ${sym}?`, name,
      ELEMENTS.map((e) => e[1]), `${sym} is the symbol for ${name}.`);
  },
  atomicNumber() {
    const [sym, name, z] = pick(ELEMENTS);
    return numberQuestion("chemistry", "Atomic number", `What is the atomic number of ${name} (${sym})?`, z,
      `${name} has ${z} protons, so its atomic number is ${z}.`);
  },
  molarMass() {
    const [formula, name, mass, sum] = pick(COMPOUNDS);
    return numberQuestion("chemistry", "Molar mass", `What is the molar mass of ${name} (${formula}) in g/mol? Use H = 1, C = 12, N = 14, O = 16, Na = 23, Mg = 24, S = 32, Cl = 35.5, Ca = 40.`, mass,
      `${formula}: ${sum} = ${mass} g/mol.`, 0.01);
  },
  moles() {
    const [formula, name, mass] = pick(COMPOUNDS.filter((c) => Number.isInteger(c[2])));
    const n = pick([0.5, 1, 2, 3, 4, 5]);
    const g = round2(n * mass);
    return numberQuestion("chemistry", "Moles", `How many moles are in ${g} g of ${name} (${formula}, molar mass ${mass} g/mol)?`, n,
      `moles = mass / molar mass = ${g} / ${mass} = ${n} mol.`, 0.01);
  },
  ph() {
    const ph = rand(0, 14);
    const answer = ph < 7 ? "Acidic" : ph === 7 ? "Neutral" : "Alkaline";
    return choiceQuestion("chemistry", "pH", `A solution has pH ${ph}. Is it acidic, neutral or alkaline?`, answer,
      ["Acidic", "Neutral", "Alkaline", "Cannot tell"], `Below 7 is acidic, 7 is neutral, above 7 is alkaline. pH ${ph} is ${answer.toLowerCase()}.`);
  },
};

export const ComputerScience = {
  toBinary() {
    const n = rand(5, 255);
    return { ...numberQuestion("computer_science", "Binary", `Write ${n} in binary.`, 0, `${n} = ${n.toString(2)} in binary.`),
      kind: "text", answer: n.toString(2), aliases: [n.toString(2).padStart(8, "0")] };
  },
  fromBinary() {
    const n = rand(5, 255);
    return numberQuestion("computer_science", "Binary", `What is the binary number ${n.toString(2)} in decimal?`, n,
      `Add the place values of each 1: ${n.toString(2)} = ${n}.`);
  },
  hex() {
    const n = rand(16, 255);
    return numberQuestion("computer_science", "Hexadecimal", `What is hexadecimal ${n.toString(16).toUpperCase()} in decimal?`, n,
      `${n.toString(16).toUpperCase()} = ${Math.floor(n / 16)} × 16 + ${n % 16} = ${n}.`);
  },
  logic() {
    const a = rand(0, 1) === 1, b = rand(0, 1) === 1;
    const op = pick(["AND", "OR", "XOR"]);
    const r = op === "AND" ? a && b : op === "OR" ? a || b : a !== b;
    return choiceQuestion("computer_science", "Logic gates", `What is ${a ? "TRUE" : "FALSE"} ${op} ${b ? "TRUE" : "FALSE"}?`, r ? "TRUE" : "FALSE",
      ["TRUE", "FALSE"], `${op} gives ${r ? "TRUE" : "FALSE"} for these inputs.`);
  },
  bytes() {
    const kb = pick([1, 2, 4, 8, 16, 32]);
    return numberQuestion("computer_science", "Data units", `How many bits are in ${kb} byte${kb > 1 ? "s" : ""}?`, kb * 8,
      `1 byte = 8 bits, so ${kb} × 8 = ${kb * 8} bits.`);
  },
  loop() {
    const start = rand(0, 5), end = rand(6, 15), step = pick([1, 2, 3]);
    let count = 0;
    for (let i = start; i < end; i += step) count += 1;
    return numberQuestion("computer_science", "Loops", `How many times does this loop run? for (i = ${start}; i < ${end}; i += ${step})`, count,
      `i takes the values ${Array.from({ length: count }, (_, k) => start + k * step).join(", ")}: ${count} times.`);
  },
};
