// Mounts the agent runtime in the page's assistant section, and shows this page's own
// confirmation dialog before every irreversible action. The page keeps working when the
// assistant fails to load.
import { App, ConfirmDialog } from "./js/app.js";

export class AssistantMount {
  static GREETING = "I'm your war chief. I can read the map, pick targets in your strong subjects, start attacks after asking you, answer the agent rounds, explain your mistakes and drill you between battles. Found or join a clan to begin.";

  static DIALOGS = {
    found_clan: { title: "Found this clan?", sentence: "Founding can't be undone: the name is taken for good, and you become its Warlord.", confirm: "Found the clan", decline: "Don't found it" },
    join_clan: { title: "Join this clan?", sentence: "You play for one clan a season, and leaving costs a 1-hour cooldown.", confirm: "Join the clan", decline: "Don't join" },
    link_clan_base: { title: "Link the clan base?", sentence: "This replaces any earlier base link for your clan.", confirm: "Link the base", decline: "Don't link it" },
    start_attack: { title: "Start this duel?", sentence: "You answer 3 study questions (45 s each), then your agent answers 2 arena questions. Once it starts, it counts.", confirm: "Start the duel", decline: "Not now" },
  };

  static async start() {
    const status = document.querySelector("#assistant-status");
    const siteBase = new URL("./", import.meta.url).href;
    try {
      const { boot } = await import("./runtime/index.js");
      const booted = await boot("#agent-app", { originUrl: siteBase, sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href });
      const engine = booted.engine;
      AssistantMount.engine = engine;
      AssistantMount.defaultReview = engine.onActionConfirm;
      engine.onActionConfirm = AssistantMount.review;
      App.agent = {
        connected: () => !AssistantMount.needsKey(engine),
        say: AssistantMount.say,
      };
      const needsKey = AssistantMount.needsKey(engine);
      status.textContent = needsKey
        ? "Add your AI provider key in ⚙ AI model settings to bring your agent. You can play without one: you then answer the agent rounds yourself."
        : "Your agent is connected to this page.";
      if (!needsKey) {
        const first = document.querySelector("#ns-msgs .ns-msg.bot");
        if (first) first.textContent = AssistantMount.GREETING;
      }
      document.querySelector("#replay-wrap")?.toggleAttribute("hidden", !needsKey);
      return engine;
    } catch (error) {
      status.textContent = "The assistant could not load. You can still play on the page.";
      console.error("Assistant startup failed", error);
      return null;
    }
  }

  static needsKey(engine) {
    return !engine.mockLLM && !engine.publisherFundedLLM && (!engine.byokKey || engine.byokKey === "demo");
  }

  // Send a message to the agent, as if the visitor typed it.
  static say(text) {
    const input = document.querySelector("#ns-input");
    const send = document.querySelector("#ns-send");
    if (!input || !send) return false;
    input.value = text;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    send.click();
    return true;
  }

  static async review(items) {
    const pageOrigin = new URL(document.URL).origin;
    if (items.length > 1) {
      for (const item of items) {
        if (item.origin === pageOrigin && Object.hasOwn(AssistantMount.DIALOGS, item.action)) {
          throw new Error(`Nothing ran. "${AssistantMount.DIALOGS[item.action].confirm}" needs its own confirmation, so ask for it on its own.`);
        }
      }
    }
    const item = items[0];
    if (items.length === 1 && item.origin === pageOrigin && Object.hasOwn(AssistantMount.DIALOGS, item.action)) {
      const details = AssistantMount.reviewDetails(item.action, item.arguments || {});
      if (details.refusal) throw new Error(details.refusal);
      return ConfirmDialog.ask({
        ...AssistantMount.DIALOGS[item.action],
        details,
        exact: `${item.action} on ${item.origin} (${item.effect})\n${JSON.stringify(item.arguments, null, 2)}`,
      });
    }
    return AssistantMount.defaultReview(items);
  }

  // The readable details, from the same read-only checks the operations run first.
  static reviewDetails(action, args) {
    const page = App.page;
    if (action === "found_clan") {
      const c = page.checkFound(args);
      return c.ok ? { "Clan name": c.name, Motto: c.motto || "—", Color: c.color, "Your nickname": c.nickname } : { refusal: c.reason };
    }
    if (action === "join_clan") {
      const c = page.checkJoin(args);
      return c.ok ? { "Invite code": c.invite_code, "Your nickname": c.nickname } : { refusal: c.reason };
    }
    if (action === "link_clan_base") {
      const c = page.checkLinkBase(args);
      return c.ok ? { Step: c.step === "finish" ? "Verify the base now" : "Get a one-time code", Base: c.base_url } : { refusal: c.reason };
    }
    if (action === "start_attack") {
      const c = page.checkAttack(args);
      return c.ok ? { Duel: c.kind === "attack" ? `Attack ${c.tile.name}` : `Fortify ${c.tile.name}`, Subject: c.subject, "Defense to beat": `${c.defense} of 750`, "Held by": c.owner } : { refusal: c.reason };
    }
    return {};
  }
}

if (typeof window !== "undefined") {
  await AssistantMount.start();
}
