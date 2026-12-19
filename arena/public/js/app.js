// The Clan Arena page: map, clans, duels, review, standings, feed, class report.
// The page's own buttons and the assistant's site actions call the same App.page methods,
// so both follow one set of rules. The server is the referee for every one of them.
import { Api } from "./api.js";
import { Badges } from "./badges.js";

const SVG = "http://www.w3.org/2000/svg";
const COLOR_NAMES = ["crimson", "amber", "emerald", "teal", "azure", "indigo", "magenta", "slate"];
const COLORS = { crimson: "#c0392b", amber: "#d68910", emerald: "#1e8449", teal: "#117a65", azure: "#2471a3", indigo: "#5b2c6f", magenta: "#a93273", slate: "#566573" };

// Build a DOM element without HTML strings, so the page works under Trusted Types.
export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === "class") node.className = v;
    else if (k === "text") node.textContent = v;
    else if (k.startsWith("on")) node.addEventListener(k.slice(2), v);
    else if (k === "dataset") Object.assign(node.dataset, v);
    else node.setAttribute(k, v === true ? "" : v);
  }
  for (const c of children.flat()) if (c !== null && c !== undefined && c !== false) node.append(c.nodeType ? c : document.createTextNode(String(c)));
  return node;
}

function svgEl(tag, attrs = {}) {
  const node = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  return node;
}

const $ = (sel) => document.querySelector(sel);
const fmtTime = (s) => {
  s = Math.max(0, Math.round(s));
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  if (d) return `${d}d ${h}h ${m}m`;
  if (h) return `${h}h ${String(m).padStart(2, "0")}m`;
  return `${m}:${String(sec).padStart(2, "0")}`;
};

class Page {
  constructor() {
    this.state = null;
    this.feed = [];
    this.selected = null;
    this.duel = null;
    this.prevOwners = new Map();
    this.pulse = new Set();
    this.version = 0;
  }

  // --- reading ---------------------------------------------------------------------

  async refresh() {
    const [state, feed] = await Promise.all([Api.get("api/state"), Api.get("api/feed?limit=30")]);
    if (state && state.tiles) {
      for (const t of state.tiles) {
        const before = this.prevOwners.get(t.id);
        if (before !== undefined && before !== t.owner_clan_id) this.pulse.add(t.id);
        this.prevOwners.set(t.id, t.owner_clan_id);
      }
      this.state = state;
      this.version += 1;
    }
    if (feed && feed.events) this.feed = feed.events;
    this.render();
    return this.state;
  }

  clanName(id) {
    const c = this.state?.clans.find((x) => x.id === id);
    return c ? c.untrusted_text.name : null;
  }

  // The state the agent reads: compact, with player text marked as untrusted.
  agentState() {
    const s = this.state;
    if (!s) return { ok: false, reason: "The arena has not loaded yet. Try again in a moment." };
    const may = new Set(s.me?.attackable_tile_ids || []);
    return {
      ok: true,
      now: s.server_time,
      season: s.season,
      rules: s.rules,
      you: s.me ? {
        nickname_untrusted: s.me.nickname, role: s.me.role, clan_id: s.me.clan_id,
        clan_name: s.me.clan?.untrusted_text.name || null, active_duel: s.me.active_duel,
        tutorial_done: s.me.tutorial_done,
      } : { in_clan: false, note: "The visitor has no clan yet. They can found one or join one with an invite code." },
      clans: s.clans.map((c) => ({ id: c.id, tiles: c.tiles, members: c.members, demo: c.demo, verified_base: c.verified_base, untrusted_text: c.untrusted_text })),
      tiles: s.tiles.map((t) => ({
        id: t.id, name: t.name, kind: t.kind, subject: t.subject, q: t.q, r: t.r,
        owner_clan_id: t.owner_clan_id, owner_name_untrusted: this.clanName(t.owner_clan_id),
        defense_score: t.defense_score, points_per_minute: t.points_per_minute,
        shielded_until: t.shield_until, you_may_attack: may.has(t.id),
        yours: !!s.me?.clan_id && t.owner_clan_id === s.me.clan_id,
      })),
      standings: s.standings,
      last_winner: s.last_winner,
    };
  }

  standingsView() {
    if (!this.state) return { ok: false, reason: "The arena has not loaded yet." };
    return { ok: true, season: this.state.season, standings: this.state.standings, last_winner: this.state.last_winner };
  }

  // --- clans -----------------------------------------------------------------------

  checkFound(args) {
    const name = String(args.name ?? "").trim().replace(/\s+/g, " ");
    const nickname = String(args.nickname ?? "").trim();
    if (this.state?.me?.clan_id) return { ok: false, reason: "You are already in a clan. Leave it first." };
    if (name.length < 3 || name.length > 24 || !/^[\p{L}\p{N} ]+$/u.test(name)) return { ok: false, field: "name", reason: "A clan name needs 3 to 24 letters, digits or spaces." };
    if (String(args.motto ?? "").length > 80) return { ok: false, field: "motto", reason: "A motto can be up to 80 characters." };
    if (!COLOR_NAMES.includes(args.color)) return { ok: false, field: "color", reason: `Pick a color from: ${COLOR_NAMES.join(", ")}.` };
    if (nickname.length < 2 || nickname.length > 24) return { ok: false, field: "nickname", reason: "A nickname needs 2 to 24 letters, digits or spaces." };
    return { ok: true, name, motto: String(args.motto ?? "").trim(), color: args.color, nickname };
  }

  async foundClan(args) {
    const check = this.checkFound(args);
    if (!check.ok) return check;
    const r = await Api.post("api/clans", { name: check.name, motto: check.motto, color: check.color, nickname: check.nickname });
    if (!r.ok) return r;
    Api.saveToken(r.member_token);
    Api.saveInvite(r.invite_code);
    await this.refresh();
    Tutorial.maybeStart();
    // The token never goes back to the model.
    return { ok: true, clan_id: r.clan_id, role: r.role, invite_code: r.invite_code, note: "The visitor is now this clan's Warlord. Share the invite code with classmates." };
  }

  checkJoin(args) {
    if (this.state?.me?.clan_id) return { ok: false, reason: "You are already in a clan. Leave it first." };
    const code = String(args.invite_code ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (code.length !== 8) return { ok: false, field: "invite_code", reason: "An invite code has 8 letters and digits, like ABCD-2345." };
    const nickname = String(args.nickname ?? "").trim();
    if (nickname.length < 2 || nickname.length > 24) return { ok: false, field: "nickname", reason: "A nickname needs 2 to 24 letters, digits or spaces." };
    return { ok: true, invite_code: `${code.slice(0, 4)}-${code.slice(4)}`, nickname };
  }

  async joinClan(args) {
    const check = this.checkJoin(args);
    if (!check.ok) return check;
    const r = await Api.post("api/clans/join", { invite_code: check.invite_code, nickname: check.nickname });
    if (!r.ok) return r;
    Api.saveToken(r.member_token);
    await this.refresh();
    Tutorial.maybeStart();
    return { ok: true, clan_id: r.clan_id, clan_name_untrusted: r.clan_name, role: r.role };
  }

  async leaveClan() {
    const r = await Api.post("api/clans/leave");
    await this.refresh();
    return r;
  }

  async resetInvite() {
    const r = await Api.post("api/clans/invite");
    if (r.ok) Api.saveInvite(r.invite_code);
    this.render();
    return r;
  }

  checkLinkBase(args) {
    if (this.state?.me?.role !== "warlord") return { ok: false, reason: "Only your clan's Warlord can link a clan base." };
    if (args.step === "finish") return { ok: true, step: "finish", base_url: this.state.me.clan?.verified_base || "the base you named" };
    let url;
    try { url = new URL(String(args.base_url ?? "")); } catch { return { ok: false, field: "base_url", reason: "Give the base's full https address." }; }
    return { ok: true, step: "start", base_url: url.origin };
  }

  async linkBase(args) {
    const check = this.checkLinkBase(args);
    if (!check.ok) return check;
    const r = await Api.post("api/clans/base", check.step === "finish" ? { step: "finish" } : { base_url: check.base_url });
    await this.refresh();
    if (r.ok && r.code) this.lastBaseCode = r;
    this.render();
    return r;
  }

  // --- duels -----------------------------------------------------------------------

  checkAttack(args) {
    const s = this.state;
    const kind = args.kind === "fortify" ? "fortify" : "attack";
    if (!s?.me?.clan_id) return { ok: false, reason: "The visitor is not in a clan yet. Found one or join one first." };
    if (this.duel || s.me.active_duel) return { ok: false, reason: "A duel is already running. Finish it first." };
    const tile = s.tiles.find((t) => t.id === Number(args.tile_id));
    if (!tile) return { ok: false, field: "tile_id", reason: "No tile has that id. Read the arena state for tile ids." };
    if (kind === "fortify") {
      if (tile.owner_clan_id !== s.me.clan_id) return { ok: false, reason: `${tile.name} is not your clan's tile, so it cannot be fortified.` };
    } else if (!s.me.attackable_tile_ids.includes(tile.id)) {
      if (tile.owner_clan_id === s.me.clan_id) return { ok: false, reason: `${tile.name} is already yours. Fortify it instead.` };
      if (tile.shield_until) return { ok: false, reason: `${tile.name} is shielded right now.` };
      return { ok: false, reason: `${tile.name} cannot be attacked from your clan's position. Pick a tile next to yours (you_may_attack true).` };
    }
    const subject = s.subjects.find((x) => x.id === tile.subject)?.label || "Mixed subjects";
    return { ok: true, kind, tile, subject, defense: tile.defense_score, owner: this.clanName(tile.owner_clan_id) || "nobody (neutral)" };
  }

  async startAttack(args) {
    const check = this.checkAttack(args);
    if (!check.ok) return check;
    const r = await Api.post("api/duels", { tile_id: check.tile.id, kind: check.kind });
    if (!r.ok) return r;
    this.duel = new Duel(this, r);
    this.duel.run();
    return {
      ok: true, duel_id: r.duel_id, kind: r.kind, tile: r.tile, defense_score: r.defense_score,
      next: "The 3 study rounds are now on the page for the student, and this chat is paused meanwhile. You will get a message when rounds 4 and 5, the agent rounds, open. Do not call get_duel_question before then.",
    };
  }

  async getDuelQuestion(args) {
    return Api.get(`api/duels/${encodeURIComponent(args.duel_id)}/next?for=agent`);
  }

  async submitDuelAnswer(args) {
    const r = await Api.post(`api/duels/${encodeURIComponent(args.duel_id)}/answer`, { question_id: args.question_id, answer: args.answer, by: "agent" });
    this.duel?.poke();
    return r;
  }

  getDuelReview(args) {
    const id = args.duel_id || this.lastDuelId;
    if (!id) return { ok: false, reason: "No duel to review yet in this tab. Give a duel_id." };
    return Api.get(`api/duels/${encodeURIComponent(id)}/review`);
  }

  practice(args) {
    return Api.get(`api/practice?subject=${encodeURIComponent(args.subject || "mixed")}`);
  }

  classReport(args = {}) {
    return Api.get(`api/report${args.season ? `?season=${encodeURIComponent(args.season)}` : ""}`);
  }

  // --- rendering -------------------------------------------------------------------

  // Redraw a panel only when its data changed, so a form the visitor is typing in, or a
  // button they are about to press, is never replaced under them.
  changed(name, data) {
    const key = JSON.stringify(data);
    this.keys ||= {};
    if (this.keys[name] === key) return false;
    this.keys[name] = key;
    return true;
  }

  render() {
    if (!this.state) return;
    const s = this.state;
    this.clockEnds = Date.now() + s.season.seconds_left * 1000;
    if (this.changed("header", [s.season.id, s.season.mode, s.last_winner])) this.renderHeader();
    if (this.changed("map", [s.tiles, s.clans.map((c) => [c.id, c.color]), s.me?.attackable_tile_ids, this.selected, [...this.pulse]])) this.renderMap();
    if (this.changed("tile", [s.tiles.find((t) => t.id === this.selected), s.me?.attackable_tile_ids, s.me?.clan_id])) this.renderTile();
    if (this.changed("clan", [s.me, Api.invite(), this.lastBaseCode])) this.renderClan();
    if (this.changed("standings", [s.standings, s.clans])) this.renderStandings();
    if (this.changed("feed", this.feed)) this.renderFeed();
  }

  renderHeader() {
    const s = this.state.season;
    $("#season-label").textContent = `Season ${s.id} · ${s.mode === "blitz" ? "Blitz" : "Normal"}`;
    const w = this.state.last_winner;
    const crown = $("#crown");
    crown.replaceChildren();
    if (w) {
      crown.append(
        el("span", { class: "crown-icon", "aria-hidden": "true", text: "👑" }),
        el("span", { text: ` Season ${w.season} winner: ` }),
        el("strong", { text: w.untrusted_text.name }),
        " ",
        el("button", { class: "link", type: "button", onclick: () => this.checkBadgeUi(w.season), text: "Check it yourself" }),
      );
    } else {
      crown.append(el("span", { text: "No season crowned yet." }));
    }
  }

  async checkBadgeUi(season) {
    const out = $("#badge-result");
    out.textContent = "Checking the signature in your browser…";
    const r = await Badges.verify(season);
    out.textContent = r.verified
      ? `✓ Verified in your browser: Ed25519 signature, record hash and season chain all match. ${r.winner.untrusted_text.clan_name} won season ${r.season} with ${r.winner.points} points.`
      : `✗ Not verified: ${r.reason || [r.signature_valid ? "" : "bad signature", r.hash_matches ? "" : "hash mismatch", r.chain_ok ? "" : "broken chain"].filter(Boolean).join(", ")}.`;
  }

  tileCenter(t) {
    const size = 38;
    return { x: size * Math.sqrt(3) * (t.q + t.r / 2), y: size * 1.5 * t.r, size };
  }

  renderMap() {
    const svg = $("#map");
    svg.replaceChildren();
    const s = this.state;
    const may = new Set(s.me?.attackable_tile_ids || []);
    const subjects = Object.fromEntries(s.subjects.map((x) => [x.id, x]));
    const defs = svgEl("defs");
    const glow = svgEl("filter", { id: "glow", x: "-50%", y: "-50%", width: "200%", height: "200%" });
    glow.append(svgEl("feGaussianBlur", { stdDeviation: "3", result: "b" }));
    const merge = svgEl("feMerge");
    merge.append(svgEl("feMergeNode", { in: "b" }), svgEl("feMergeNode", { in: "SourceGraphic" }));
    glow.append(merge);
    defs.append(glow);
    svg.append(defs);
    for (const t of s.tiles) {
      const { x, y, size } = this.tileCenter(t);
      const pts = [];
      for (let i = 0; i < 6; i += 1) {
        const a = (Math.PI / 180) * (60 * i - 30);
        pts.push(`${(x + (size - 2) * Math.cos(a)).toFixed(1)},${(y + (size - 2) * Math.sin(a)).toFixed(1)}`);
      }
      const owner = s.clans.find((c) => c.id === t.owner_clan_id);
      const g = svgEl("g", {
        class: ["tile", t.kind, may.has(t.id) ? "may" : "", this.selected === t.id ? "selected" : "", t.shield_until ? "shielded" : "", this.pulse.has(t.id) ? "pulse" : "", owner && owner.id === s.me?.clan_id ? "mine" : ""].join(" "),
        tabindex: "0", role: "button",
        "aria-label": `${t.name}, ${subjects[t.subject]?.label || "Mixed"} ${t.kind}, ${owner ? `held by ${owner.untrusted_text.name}` : "neutral"}, defense ${t.defense_score}${may.has(t.id) ? ", you may attack" : ""}`,
        "data-tile": String(t.id),
      });
      g.append(svgEl("polygon", { points: pts.join(" "), fill: owner ? owner.color : `var(--region-${t.region})` }));
      const icon = svgEl("text", { x, y: y - 4, class: "tile-icon", "text-anchor": "middle" });
      icon.textContent = t.kind === "capital" ? "👑" : subjects[t.subject]?.icon || "?";
      const def = svgEl("text", { x, y: y + 14, class: "tile-def", "text-anchor": "middle" });
      def.textContent = t.kind === "fort" ? `🛡${t.defense_score}` : String(t.defense_score);
      const title = svgEl("title");
      title.textContent = `${t.name} — ${subjects[t.subject]?.label || "Mixed"} — defense ${t.defense_score}`;
      g.append(icon, def, title);
      g.addEventListener("click", () => this.select(t.id));
      g.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); this.select(t.id); } });
      svg.append(g);
    }
    if (this.pulse.size) setTimeout(() => { this.pulse.clear(); }, 3000);
    const legend = $("#legend");
    legend.replaceChildren(...s.regions.map((r) => el("li", {}, el("span", { class: "swatch", style: `background: var(--region-${r.id})` }),
      `${r.label}: ${r.subjects.map((id) => `${subjects[id].icon} ${subjects[id].label}`).join(", ")}`)),
    el("li", {}, el("span", { class: "swatch capital" }), "👑 The Crown (Capital): every subject, 5 points a minute"));
  }

  select(id) {
    this.selected = id;
    this.render();
    $("#tile-panel").scrollIntoView?.({ block: "nearest", behavior: "smooth" });
  }

  renderTile() {
    const panel = $("#tile-panel");
    const s = this.state;
    const t = s.tiles.find((x) => x.id === this.selected);
    panel.replaceChildren();
    if (!t) {
      panel.append(el("p", { class: "muted", text: "Tap a tile to see it. Glowing tiles are ones your clan may attack." }));
      return;
    }
    const subject = s.subjects.find((x) => x.id === t.subject);
    const owner = this.clanName(t.owner_clan_id);
    const may = s.me?.attackable_tile_ids.includes(t.id);
    const mine = s.me?.clan_id && t.owner_clan_id === s.me.clan_id;
    panel.append(
      el("h3", { text: t.name }),
      el("dl", { class: "facts" },
        el("dt", { text: "Subject" }), el("dd", { text: subject ? `${subject.icon} ${subject.label}` : "👑 Every subject" }),
        el("dt", { text: "Kind" }), el("dd", { text: `${t.kind} · ${t.points_per_minute} point${t.points_per_minute > 1 ? "s" : ""} a minute` }),
        el("dt", { text: "Held by" }), el("dd", { text: owner || "Nobody (neutral)" }),
        el("dt", { text: "Defense score" }), el("dd", { text: `${t.defense_score} of 750` }),
        t.shield_until ? el("dt", { text: "Shield" }) : null,
        t.shield_until ? el("dd", { text: `until ${new Date(t.shield_until).toLocaleTimeString()}` }) : null,
      ),
    );
    if (may) panel.append(el("button", { class: "primary", type: "button", onclick: () => this.confirmAndStart({ tile_id: t.id, kind: "attack" }), text: `⚔ Attack ${t.name}` }));
    if (mine) panel.append(el("button", { type: "button", onclick: () => this.confirmAndStart({ tile_id: t.id, kind: "fortify" }), text: `🛡 Fortify ${t.name}` }));
    if (!s.me?.clan_id) panel.append(el("p", { class: "muted", text: "Join or found a clan to attack." }));
    else if (!may && !mine) panel.append(el("p", { class: "muted", text: t.shield_until ? "Shielded: nobody can attack it right now." : "Not next to your clan's tiles yet." }));
  }

  // The page's own buttons ask first too, with the same dialog the assistant uses.
  async confirmAndStart(args) {
    const check = this.checkAttack(args);
    if (!check.ok) return Toast.show(check.reason);
    const ok = await ConfirmDialog.ask({
      title: check.kind === "attack" ? `Attack ${check.tile.name}?` : `Fortify ${check.tile.name}?`,
      sentence: "You answer 3 study questions (45 s each), then your agent answers 2 arena questions. Once it starts, it counts.",
      details: { Subject: check.subject, "Defense to beat": check.defense, "Held by": check.owner },
      confirm: check.kind === "attack" ? "Start the attack" : "Start fortifying",
      decline: "Not now",
    });
    if (!ok) return;
    const r = await this.startAttack(args);
    if (!r.ok) Toast.show(r.reason);
  }

  renderClan() {
    const panel = $("#clan-panel");
    const s = this.state;
    panel.replaceChildren();
    if (!s.me?.clan_id) {
      panel.append(el("h2", { text: "Your clan" }), el("p", { text: "A teacher founds a clan for a class, or friends found one for a study group. Everyone else joins with the invite code." }));
      panel.append(this.foundForm(), this.joinForm());
      return;
    }
    const c = s.me.clan;
    panel.append(
      el("h2", {}, el("span", { class: "dot", style: `background:${c.color}` }), c.untrusted_text.name),
      c.untrusted_text.motto ? el("p", { class: "motto", text: `“${c.untrusted_text.motto}”` }) : null,
      el("p", { text: `You are ${s.me.nickname}, ${s.me.role === "warlord" ? "Warlord" : "Soldier"}. ${c.members} member${c.members === 1 ? "" : "s"}, ${c.tiles} tile${c.tiles === 1 ? "" : "s"}.` }),
    );
    if (s.me.role === "warlord") {
      const code = Api.invite();
      panel.append(
        el("p", {}, "Invite code: ", el("code", { class: "invite", text: code || "hidden — make a new one" }), " ",
          el("button", { type: "button", class: "small", onclick: () => this.resetInvite(), text: "New code" })),
        el("button", { type: "button", onclick: () => Report.open(), text: "📊 Class report" }),
        this.baseForm(),
      );
    }
    panel.append(el("p", {}, el("button", { type: "button", class: "small ghost", onclick: () => Tutorial.start(true), text: "Replay tutorial" }), " ",
      el("button", { type: "button", class: "small ghost", onclick: async () => {
        if (await ConfirmDialog.ask({ title: "Leave your clan?", sentence: "You can join another after a 1-hour cooldown.", details: {}, confirm: "Leave the clan", decline: "Stay" })) this.leaveClan();
      }, text: "Leave clan" })));
  }

  foundForm() {
    const form = el("form", { class: "card-form", id: "found-form" },
      el("h3", { text: "Found a clan" }),
      el("label", {}, "Clan name", el("input", { name: "name", required: true, minlength: "3", maxlength: "24", autocomplete: "off" })),
      el("label", {}, "Motto (optional)", el("input", { name: "motto", maxlength: "80", autocomplete: "off" })),
      el("label", {}, "Color", el("select", { name: "color" }, ...COLOR_NAMES.map((n) => el("option", { value: n, text: n })))),
      el("label", {}, "Your nickname", el("input", { name: "nickname", required: true, minlength: "2", maxlength: "24", autocomplete: "off" })),
      el("button", { class: "primary", type: "submit", text: "Found the clan" }));
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const args = Object.fromEntries(new FormData(form));
      const check = this.checkFound(args);
      if (!check.ok) return Toast.show(check.reason);
      if (!(await ConfirmDialog.ask({ title: `Found ${check.name}?`, sentence: "Founding can't be undone: the name is taken for good, and you become its Warlord.", details: { Name: check.name, Color: check.color, Nickname: check.nickname }, confirm: "Found the clan", decline: "Not yet" }))) return;
      const r = await this.foundClan(args);
      if (!r.ok) Toast.show(r.reason);
    });
    return form;
  }

  joinForm() {
    const form = el("form", { class: "card-form", id: "join-form" },
      el("h3", { text: "Join with an invite code" }),
      el("label", {}, "Invite code", el("input", { name: "invite_code", required: true, placeholder: "ABCD-2345", autocomplete: "off" })),
      el("label", {}, "Your nickname", el("input", { name: "nickname", required: true, minlength: "2", maxlength: "24", autocomplete: "off" })),
      el("button", { class: "primary", type: "submit", text: "Join the clan" }));
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const args = Object.fromEntries(new FormData(form));
      const check = this.checkJoin(args);
      if (!check.ok) return Toast.show(check.reason);
      if (!(await ConfirmDialog.ask({ title: "Join this clan?", sentence: "You play for one clan a season. Leaving costs a 1-hour cooldown.", details: { "Invite code": check.invite_code, Nickname: check.nickname }, confirm: "Join the clan", decline: "Not yet" }))) return;
      const r = await this.joinClan(args);
      if (!r.ok) Toast.show(r.reason);
    });
    return form;
  }

  baseForm() {
    const c = this.state.me.clan;
    const wrap = el("details", { class: "base-form" }, el("summary", { text: c.verified_base ? `✓ Clan base: ${c.verified_base}` : "Link your clan base site" }));
    const form = el("form", { class: "card-form" },
      el("label", {}, "Base address (https)", el("input", { name: "base_url", type: "url", placeholder: "https://our-class.vercel.app" })),
      el("button", { type: "submit", text: "Get my code" }));
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const args = Object.fromEntries(new FormData(form));
      const check = this.checkLinkBase(args);
      if (!check.ok) return Toast.show(check.reason);
      if (!(await ConfirmDialog.ask({ title: "Link this clan base?", sentence: "The arena will give a one-time code and replace any earlier base link.", details: { Base: check.base_url }, confirm: "Link the base", decline: "Not now" }))) return;
      const r = await this.linkBase(args);
      if (!r.ok) Toast.show(r.reason);
    });
    wrap.append(form);
    if (this.lastBaseCode) {
      wrap.append(el("p", { text: "Put this file on the base, redeploy, then press Finish:" }),
        el("pre", { text: `/.well-known/clan-arena.json\n${JSON.stringify({ clan_id: this.lastBaseCode.clan_id, code: this.lastBaseCode.code, arena: location.origin }, null, 2)}` }),
        el("button", { type: "button", onclick: async () => {
          const r = await this.linkBase({ step: "finish" });
          Toast.show(r.ok ? "✓ Clan base verified." : r.reason);
        }, text: "Finish the check" }));
    }
    return wrap;
  }

  renderStandings() {
    const list = $("#standings-list");
    const s = this.state;
    list.replaceChildren(...s.standings.slice(0, 10).map((row, i) => {
      const c = s.clans.find((x) => x.id === row.clan_id);
      return el("li", { class: row.clan_id === s.me?.clan_id ? "mine" : "" },
        el("span", { class: "rank", text: String(i + 1) }),
        el("span", { class: "dot", style: `background:${c?.color}` }),
        el("span", { class: "name", text: row.untrusted_text.name }),
        c?.demo ? el("span", { class: "tag", text: "demo" }) : null,
        c?.verified_base ? el("a", { class: "tag base", href: c.verified_base, target: "_blank", rel: "noopener", text: "base ✓" }) : null,
        el("span", { class: "pts", text: `${row.points} pts · ${row.tiles} tiles` }));
    }));
    if (!s.standings.length) list.append(el("li", { class: "muted", text: "No clans yet. Found the first one!" }));
  }

  renderFeed() {
    const list = $("#feed-list");
    list.replaceChildren(...this.feed.slice(0, 30).map((e) => {
      const d = e.untrusted_text;
      let text;
      if (e.kind === "flip") text = `${d.clan_name} took ${d.tile}${d.from_clan_name ? ` from ${d.from_clan_name}` : ""} with ${d.score}.`;
      else if (e.kind === "repel") text = `${d.clan_name} held ${d.tile} against ${d.attacker_clan_name} (${d.score} vs ${d.defense}).`;
      else if (e.kind === "fortify") text = `${d.clan_name} fortified ${d.tile} to ${d.defense}.`;
      else if (e.kind === "found") text = `${d.clan_name} was founded.`;
      else if (e.kind === "crown") text = d.clan_name ? `👑 ${d.clan_name} won season ${d.season} with ${d.points} points.` : `Season ${d.season} ended with no winner.`;
      else if (e.kind === "season_start") text = `Season ${d.season} started.`;
      else text = d.text || e.kind;
      return el("li", {}, el("time", { datetime: e.at, text: new Date(e.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) }), " ", text, e.demo ? el("span", { class: "tag", text: "demo" }) : null);
    }));
  }

  tick() {
    if (this.clockEnds) {
      const left = (this.clockEnds - Date.now()) / 1000;
      $("#season-clock").textContent = left > 0 ? fmtTime(left) : "Crowning…";
      if (left <= 0 && !this.crownPending) {
        this.crownPending = true;
        setTimeout(() => { this.crownPending = false; this.refresh(); }, 2500);
      }
    }
  }
}

// --- one duel on the page ------------------------------------------------------------

class Duel {
  constructor(page, start) {
    this.page = page;
    this.id = start.duel_id;
    this.start = start;
    page.lastDuelId = this.id;
    this.panel = $("#duel");
    this.agentAsked = false;
  }

  pauseChat(paused) {
    const chat = $("#agent-app");
    if (chat) chat.inert = paused;
    $("#assistant")?.classList.toggle("paused", paused);
    const note = $("#chat-paused");
    if (note) note.hidden = !paused;
  }

  show(...children) {
    this.panel.hidden = false;
    this.panel.replaceChildren(
      el("header", {}, el("h2", { text: `${this.start.kind === "attack" ? "⚔ Siege of" : "🛡 Fortifying"} ${this.start.tile.name}` }),
        el("span", { class: "muted", text: `Defense to beat: ${this.start.defense_score}` })),
      ...children);
    this.panel.scrollIntoView?.({ block: "start", behavior: "smooth" });
  }

  poke() { this.wake?.(); }

  async run() {
    for (;;) {
      const r = await Api.get(`api/duels/${this.id}/next${this.studyOver ? "" : "?for=study"}`);
      if (r.done) return this.finish(r.duel);
      if (!r.ok && r.waiting && r.current_round === "agent") { this.studyOver = true; continue; }
      if (!r.ok) { this.show(el("p", { text: r.reason || "The duel could not continue." })); this.pauseChat(false); return; }
      const q = r.question;
      if (q.round === "study") {
        this.pauseChat(true);
        await this.studyRound(q);
      } else {
        this.pauseChat(false);
        this.studyOver = true;
        await this.agentRound(q);
      }
    }
  }

  // A study round: on the page only, with the chat paused, so the agent never sees it.
  studyRound(q) {
    return new Promise((resolve) => {
      let answered = false;
      const timer = el("div", { class: "timer", role: "timer" });
      const bar = el("div", { class: "timebar" }, el("span"));
      const send = async (value) => {
        if (answered) return;
        answered = true;
        clearInterval(interval);
        const r = await Api.post(`api/duels/${this.id}/answer`, { question_id: q.question_id, answer: value, by: "student" });
        feedback.textContent = r.ok ? (r.correct ? `✓ Right! +${r.points}` : "✗ Not this time. The review shows the solution.") : r.reason;
        feedback.className = `feedback ${r.correct ? "good" : "bad"}`;
        setTimeout(resolve, 900);
      };
      const feedback = el("p", { class: "feedback", "aria-live": "polite" });
      let answerUi;
      if (q.kind === "choice") {
        answerUi = el("div", { class: "choices" }, ...q.choices.map((c) => el("button", { type: "button", onclick: () => send(c), text: c })));
      } else {
        const input = el("input", { name: "answer", autocomplete: "off", inputmode: q.kind === "number" ? "decimal" : "text", "aria-label": "Your answer" });
        answerUi = el("form", { class: "answer-form", onsubmit: (e) => { e.preventDefault(); send(input.value); } }, input, el("button", { class: "primary", type: "submit", text: "Answer" }));
        setTimeout(() => input.focus(), 50);
      }
      this.show(
        el("p", { class: "round-label", text: `Study round ${q.position} of 3 · ${q.topic} · only you can see this` }),
        timer, bar,
        el("p", { class: "prompt", text: q.prompt }),
        answerUi, feedback,
        el("p", { class: "muted small", text: "The chat is paused during study rounds, so your agent can't see these questions." }),
      );
      const ends = Date.now() + q.seconds_left * 1000;
      const total = q.time_limit_seconds;
      const update = () => {
        const left = Math.max(0, (ends - Date.now()) / 1000);
        timer.textContent = `${Math.ceil(left)} s`;
        bar.firstChild.style.width = `${(100 * left) / total}%`;
        if (left <= 0 && !answered) { answered = true; clearInterval(interval); feedback.textContent = "⏱ Time's up."; setTimeout(resolve, 2600); }
      };
      const interval = setInterval(update, 200);
      update();
    });
  }

  // An agent round: the agent answers with its tools. Without a connected agent, the
  // student may answer it instead.
  async agentRound(q) {
    const connected = App.agent?.connected?.();
    if (connected && !this.agentAsked) {
      this.agentAsked = true;
      App.agent.say(`Agent rounds are open for duel ${this.id}. Answer rounds 4 and 5 now: get each with get_duel_question, read the live arena, and submit with submit_duel_answer.`);
    }
    if (connected) {
      this.show(
        el("p", { class: "round-label", text: `Agent round ${q.position} of 5 · ${q.topic}` }),
        el("p", { class: "prompt", text: q.prompt || "Your agent is fetching the question…" }),
        el("p", { class: "muted", text: "Your agent is answering in the chat. Watch its tool calls there." }));
      await this.waitFor(q.position);
      return;
    }
    await new Promise((resolve) => {
      let answered = false;
      const send = async (value) => {
        if (answered) return;
        answered = true;
        const r = await Api.post(`api/duels/${this.id}/answer`, { question_id: q.question_id, answer: value, by: "student" });
        feedback.textContent = r.ok ? (r.correct ? `✓ Right! +${r.points}` : "✗ Not right.") : r.reason;
        setTimeout(resolve, 900);
      };
      const feedback = el("p", { class: "feedback", "aria-live": "polite" });
      const input = el("input", { name: "answer", autocomplete: "off", "aria-label": "Your answer" });
      this.show(
        el("p", { class: "round-label", text: `Agent round ${q.position} of 5 · ${q.topic}` }),
        el("p", { class: "notice", text: "Your agent isn't connected, so you answer this one. Add a model key in ⚙ AI model settings to bring your agent." }),
        el("p", { class: "prompt", text: q.prompt }),
        el("form", { class: "answer-form", onsubmit: (e) => { e.preventDefault(); send(input.value); } }, input, el("button", { class: "primary", type: "submit", text: "Answer" })),
        feedback,
        el("p", { class: "muted small", text: "Tip: tap tiles on the map to read their owner and defense." }));
      setTimeout(() => { if (!answered) { answered = true; resolve(); } }, q.seconds_left * 1000 + 500);
    });
  }

  // Wait until the agent answers this round, or its time runs out.
  async waitFor(position) {
    for (let i = 0; i < 120; i += 1) {
      await new Promise((r) => { this.wake = r; setTimeout(r, 1000); });
      const s = await Api.get(`api/duels/${this.id}`);
      const round = s.rounds?.find((x) => x.position === position);
      if (!s.ok || s.duel?.status !== "live" || round?.answered) return;
    }
  }

  async finish(summary) {
    this.pauseChat(false);
    this.page.duel = null;
    await this.page.refresh();
    const review = await Api.get(`api/duels/${this.id}/review`);
    const won = summary.status === "won";
    this.show(
      el("div", { class: `result ${won ? "won" : "lost"}` },
        el("p", { class: "big", text: won ? "🏆" : summary.status === "stale" ? "↺" : "🛡" }),
        el("p", { class: "result-text", text: summary.message }),
        el("p", { text: `Your score ${summary.score} vs defense ${summary.defense_score}.` })),
      el("h3", { text: "Review" }),
      el("ol", { class: "review" }, ...(review.questions || []).map((q) => el("li", { class: q.correct ? "good" : "bad" },
        el("p", { class: "prompt small", text: `${q.correct ? "✓" : "✗"} ${q.prompt || "(not opened)"}` }),
        el("p", { class: "muted small", text: `${q.round === "agent" ? "Agent" : "Study"} round · you: ${q.your_answer ?? "—"}${q.answered_by === "agent" ? " (agent)" : ""} · right answer: ${q.right_answer ?? "—"} · +${q.points}` }),
        el("p", { class: "solution", text: q.solution })))),
      el("div", { class: "row" },
        App.agent?.connected?.() ? el("button", { type: "button", class: "primary", onclick: () => App.agent.say(`Please explain my mistakes in duel ${this.id} with get_duel_review, then give me 3 practice questions on that topic.`), text: "🧑‍🏫 Ask my agent to explain my mistakes" }) : null,
        el("button", { type: "button", onclick: () => { this.panel.hidden = true; }, text: "Back to the map" })),
    );
  }
}

// --- small pieces ----------------------------------------------------------------------

export class Toast {
  static show(text) {
    const t = $("#toast");
    t.textContent = text;
    t.hidden = false;
    clearTimeout(Toast.timer);
    Toast.timer = setTimeout(() => { t.hidden = true; }, 6000);
  }
}

// A confirmation dialog with a question, a sentence, details and two named buttons.
export class ConfirmDialog {
  static ask({ title, sentence, details = {}, confirm, decline, exact }) {
    return new Promise((resolve) => {
      const dialog = el("dialog", { class: "confirm", "aria-labelledby": "confirm-title" });
      const heading = el("h2", { id: "confirm-title", tabindex: "-1", text: title });
      const list = el("dl", {}, ...Object.entries(details).flatMap(([k, v]) => [el("dt", { text: k }), el("dd", { text: String(v) })]));
      dialog.append(heading, el("p", { text: sentence }), list);
      if (exact) dialog.append(el("details", {}, el("summary", { text: "Technical details" }), el("pre", { text: exact })));
      dialog.append(el("div", { class: "row" },
        el("button", { class: "primary", type: "button", onclick: () => dialog.close("confirm"), text: confirm }),
        el("button", { type: "button", onclick: () => dialog.close("decline"), text: decline })));
      dialog.addEventListener("close", () => { dialog.remove(); resolve(dialog.returnValue === "confirm"); });
      document.body.append(dialog);
      dialog.showModal();
      heading.focus();
    });
  }
}

// The class report: what a teacher opens every week.
class Report {
  static async open() {
    const panel = $("#report");
    panel.hidden = false;
    panel.replaceChildren(el("h2", { text: "📊 Class report" }), el("p", { class: "muted", text: "Loading…" }));
    const seasons = App.page.state.season.id;
    const r = await App.page.classReport({});
    panel.replaceChildren(
      el("header", {}, el("h2", { text: "📊 Class report" }), el("button", { type: "button", class: "small", onclick: () => { panel.hidden = true; }, text: "Close" })),
      el("p", { class: "muted", text: `All seasons so far (current: ${seasons}). Study rounds only. The weakest topics come first, so you know what to revise next.` }));
    if (!r.ok) return panel.append(el("p", { text: r.reason }));
    if (!r.class_by_topic.length) return panel.append(el("p", { text: "No answers yet. The report fills in as your class plays." }));
    panel.append(el("table", { class: "report" },
      el("thead", {}, el("tr", {}, el("th", { text: "Topic" }), el("th", { text: "Right" }), el("th", { text: "" }))),
      el("tbody", {}, ...r.class_by_topic.map((t) => el("tr", {},
        el("td", { text: `${t.topic} (${t.subject.replace("_", " ")})` }),
        el("td", { text: `${t.percent_right}% of ${t.answered}` }),
        el("td", {}, el("span", { class: "meter" }, el("span", { style: `width:${t.percent_right}%` }))))))));
    panel.append(el("h3", { text: "By student" }), el("ul", { class: "by-member" }, ...r.by_member.map((m) => {
      const total = m.topics.reduce((a, t) => a + t.answered, 0);
      const right = m.topics.reduce((a, t) => a + t.right_answers, 0);
      const weakest = m.topics.filter((t) => t.answered >= 2).sort((a, b) => a.percent_right - b.percent_right)[0];
      return el("li", {}, el("strong", { text: m.untrusted_text.nickname }), ` — ${total ? Math.round((100 * right) / total) : 0}% of ${total}${weakest ? ` · weakest: ${weakest.topic} (${weakest.percent_right}%)` : ""}`);
    })));
  }
}

// The first-time tutorial: six steps on a practice tile that is not on the real map.
export class Tutorial {
  static QUESTIONS = [
    { subject: "Math", prompt: "What is 6 × 7?", choices: ["42", "36", "48", "13"], answer: "42", solution: "6 × 7 = 42." },
    { subject: "World Sightseeing", prompt: "In which city is the Eiffel Tower?", choices: ["Paris", "Rome", "Madrid", "Berlin"], answer: "Paris", solution: "The Eiffel Tower is in Paris, France." },
    { subject: "Astronomy", prompt: "Which planet do we live on?", choices: ["Earth", "Mars", "Venus", "Jupiter"], answer: "Earth", solution: "We live on Earth, the third planet from the Sun." },
  ];

  static maybeStart() {
    if (App.page.state?.me && !App.page.state.me.tutorial_done) Tutorial.start(false);
  }

  static start(replay) {
    const dialog = el("dialog", { class: "tutorial", "aria-labelledby": "tut-title" });
    let step = 0;
    let score = 0;
    const q = Tutorial.QUESTIONS[Math.floor(Math.random() * Tutorial.QUESTIONS.length)];
    const done = async () => {
      dialog.close();
      dialog.remove();
      await Api.post("api/me/tutorial");
      await App.page.refresh();
      const first = App.page.state.me?.attackable_tile_ids?.[0];
      if (first) App.page.select(first);
    };
    const steps = [
      () => [el("p", { text: "Each hexagon is a tile. Its icon is the subject its duels ask. Colored tiles belong to a clan; grey ones are neutral; a glowing edge means a shield (nobody can attack it for a while)." }),
        el("div", { class: "tut-tiles" }, el("span", { class: "tut-tile neutral", text: "🗺 0" }), el("span", { class: "tut-tile clan", text: "∑ 320" }), el("span", { class: "tut-tile shield", text: "🧬 410" })),
        el("p", { text: "You may attack tiles next to your clan's tiles. A new clan lands on a neutral tile on the outer ring." })],
      () => [el("p", { text: "Every attack asks you first. Tap the glowing practice tile:" }),
        el("button", { type: "button", class: "tut-tile glow", onclick: async () => {
          if (await ConfirmDialog.ask({ title: "Attack Practice Hill?", sentence: "This is the tutorial: nothing counts.", details: { "Defense to beat": 100 }, confirm: "Start the attack", decline: "Not now" })) next();
        }, text: "⚔ Practice Hill" })],
      () => {
        const fb = el("p", { class: "feedback" });
        return [el("p", { class: "round-label", text: `Study round · ${q.subject} · only you can see this` }),
          el("p", { class: "prompt", text: q.prompt }),
          el("div", { class: "choices" }, ...q.choices.map((c) => el("button", { type: "button", onclick: () => {
            const right = c === q.answer;
            score = right ? 140 : 0;
            fb.textContent = right ? "✓ Right! +140 (100 plus a speed bonus)" : `✗ The answer is ${q.answer}.`;
            setTimeout(next, 1100);
          }, text: c }))), fb,
          el("p", { class: "muted small", text: "Study rounds are yours: the chat pauses, so your agent can't see them. 45 seconds each." })];
      },
      () => [el("p", { text: "Rounds 4 and 5 belong to your agent. They ask about the live arena, so the agent reads the map with its tools. Here is a recorded agent:" }),
        el("ol", { class: "replay" },
          el("li", { text: "🔧 get_duel_question → “Which clan holds The Crown right now?”" }),
          el("li", { text: "🔧 get_arena_state → tile 1 (The Crown) owner: Caspian Wolves" }),
          el("li", { text: "🔧 submit_duel_answer “Caspian Wolves” → correct, +138" })),
        el("p", { class: "muted small", text: "Your model key goes only to your model provider, never to this site. Without a key, you answer the agent rounds yourself." })],
      () => [el("p", { text: `Your score: ${score + 138 * 2} vs the defense 100.` }),
        el("p", { class: "result-text", text: score + 276 > 100 ? "🏆 The tile flips to your clan's color!" : "🛡 It held." }),
        el("p", { text: "After every duel, the review shows each question with its worked solution:" }),
        el("p", { class: "solution", text: q.solution })],
      () => [el("p", { text: "That's it. Your clan earns points for every minute it holds a tile: plains 1, forts 2, The Crown 5. The clan with the most points when the season clock hits zero wins a signed Season winner badge." }),
        el("p", { text: "The map is unlocked. We'll highlight a tile you can attack now." })],
    ];
    const titles = ["The map", "Pick a target", "Study round", "Agent round", "Result and review", "Your first real move"];
    const body = el("div");
    const head = el("h2", { id: "tut-title" });
    const nav = el("div", { class: "row" });
    const next = () => { step += 1; if (step >= steps.length) done(); else draw(); };
    const draw = () => {
      head.textContent = `${step + 1}/6 · ${titles[step]}`;
      body.replaceChildren(...steps[step]());
      nav.replaceChildren(
        step === 0 ? el("button", { type: "button", class: "ghost", onclick: done, text: "I know how to play" }) : null,
        [0, 3, 4, 5].includes(step) ? el("button", { type: "button", class: "primary", onclick: next, text: step === 5 ? "Start playing" : "Next" }) : null);
    };
    dialog.append(head, body, nav);
    document.body.append(dialog);
    draw();
    dialog.showModal();
    if (replay) head.focus();
  }
}

// A recorded duel for visitors without a key: each tool call the agent made, step by step.
export class Replay {
  static async play() {
    const panel = $("#duel");
    const data = await fetch(new URL("../demo/replay.json", import.meta.url)).then((r) => r.json());
    panel.hidden = false;
    const list = el("ol", { class: "replay" });
    panel.replaceChildren(el("header", {}, el("h2", { text: `▶ Recorded duel: ${data.title}` }), el("span", { class: "tag", text: "recording" })),
      el("p", { class: "notice", text: "This is a saved duel, played back step by step. Add a key in ⚙ AI model settings to bring your own agent." }), list);
    for (const step of data.steps) {
      list.append(el("li", { class: step.kind }, el("strong", { text: step.who }), " ", step.text));
      await new Promise((r) => setTimeout(r, step.delay || 900));
    }
  }
}

export class App {
  static page = new Page();
  static agent = null;

  static async start() {
    await App.page.refresh();
    setInterval(() => App.page.tick(), 500);
    setInterval(() => { if (!App.page.duel) App.page.refresh(); }, 8000);
    $("#replay-button")?.addEventListener("click", () => Replay.play());
    Tutorial.maybeStart();
  }
}

if (typeof window !== "undefined" && document.querySelector("#map")) {
  App.start().catch((error) => {
    console.error(error);
    const t = document.querySelector("#toast");
    if (t) { t.textContent = "The arena could not load. Reload the page in a moment."; t.hidden = false; }
  });
}
