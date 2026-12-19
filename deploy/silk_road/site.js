// Boots the clan coach in the base's page, and shows the class's notes.
import { Notes } from "./js/notes.js";

function el(tag, text, cls) {
  const n = document.createElement(tag);
  if (text) n.textContent = text;
  if (cls) n.className = cls;
  return n;
}

async function showNotes() {
  const list = document.querySelector("#notes");
  try {
    const { notes } = await Notes.read();
    list.replaceChildren(...notes.map((n) => {
      const li = el("li");
      li.append(el("strong", `${n.subject} · ${n.topic}`), el("p", n.text), el("p", `Example: ${n.example}`, "muted"));
      return li;
    }));
  } catch {
    list.replaceChildren(el("li", "The notes could not load."));
  }
}

async function bootAssistant() {
  const status = document.querySelector("#assistant-status");
  const siteBase = new URL("./", import.meta.url).href;
  try {
    const { boot } = await import("./runtime/index.js");
    const booted = await boot("#agent-app", { originUrl: siteBase, sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href });
    const e = booted.engine;
    const needsKey = !e.mockLLM && !e.publisherFundedLLM && (!e.byokKey || e.byokKey === "demo");
    status.textContent = needsKey ? "Add your AI provider key in ⚙ AI model settings to talk to the coach." : "The coach is ready.";
  } catch (error) {
    status.textContent = "The coach could not load. The notes still work.";
    console.error(error);
  }
}

showNotes();
await bootAssistant();
