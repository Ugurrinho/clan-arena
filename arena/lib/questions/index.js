import { pick } from "./util.js";
import { Math_, Physics, Chemistry, ComputerScience } from "./generated.js";
import { Sightseeing, Geography, Biology, History, ArtMusic, English, Astronomy } from "./banks.js";
import { Mandarin } from "./mandarin.js";

export { isCorrect, normalize } from "./util.js";

// The map has six regions of two subjects each, around a Capital that mixes them all.
export const REGIONS = [
  { id: "numbers", label: "Numbers", subjects: ["math", "physics"] },
  { id: "science", label: "Science", subjects: ["chemistry", "biology"] },
  { id: "world", label: "World", subjects: ["geography", "sightseeing"] },
  { id: "humanities", label: "Humanities", subjects: ["history", "art_music"] },
  { id: "languages", label: "Languages", subjects: ["english", "mandarin"] },
  { id: "tech_space", label: "Tech & Space", subjects: ["computer_science", "astronomy"] },
];

export const SUBJECTS = {
  math: { label: "Math", icon: "∑", templates: Math_ },
  physics: { label: "Physics", icon: "⚛", templates: Physics },
  chemistry: { label: "Chemistry", icon: "⚗", templates: Chemistry },
  biology: { label: "Biology", icon: "🧬", templates: Biology },
  geography: { label: "Geography", icon: "🗺", templates: Geography },
  sightseeing: { label: "World Sightseeing", icon: "🏛", templates: Sightseeing },
  history: { label: "History", icon: "📜", templates: History },
  art_music: { label: "Art & Music", icon: "🎨", templates: ArtMusic },
  english: { label: "English", icon: "Aa", templates: English },
  mandarin: { label: "Mandarin", icon: "中", templates: Mandarin },
  computer_science: { label: "Computer Science", icon: "</>", templates: ComputerScience },
  astronomy: { label: "Astronomy", icon: "🪐", templates: Astronomy },
};

export const SUBJECT_IDS = Object.keys(SUBJECTS);

// One question of a subject. "mixed" picks a subject at random.
export function makeQuestion(subject) {
  const id = subject === "mixed" || !SUBJECTS[subject] ? pick(SUBJECT_IDS) : subject;
  const templates = Object.values(SUBJECTS[id].templates);
  return pick(templates)();
}

export function subjectList() {
  return SUBJECT_IDS.map((id) => ({ id, label: SUBJECTS[id].label, icon: SUBJECTS[id].icon }));
}
