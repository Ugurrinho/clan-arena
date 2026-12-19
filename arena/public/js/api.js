// Calls to the arena's own API. The member token lives in localStorage and is added to
// each request header here, so it never enters a prompt, a tool argument or a partner site.
const TOKEN_KEY = "clan-arena.member-token";
const INVITE_KEY = "clan-arena.invite-code";

export class Api {
  static token() {
    try { return localStorage.getItem(TOKEN_KEY); } catch { return null; }
  }

  static saveToken(token) {
    if (!token) return;
    try { localStorage.setItem(TOKEN_KEY, token); } catch { /* private mode: the token lasts this tab */ }
    Api.memoryToken = token;
  }

  static currentToken() {
    return Api.token() || Api.memoryToken || null;
  }

  static saveInvite(code) {
    try { localStorage.setItem(INVITE_KEY, code); } catch { /* ignore */ }
  }

  static invite() {
    try { return localStorage.getItem(INVITE_KEY); } catch { return null; }
  }

  static forget() {
    try { localStorage.removeItem(TOKEN_KEY); localStorage.removeItem(INVITE_KEY); } catch { /* ignore */ }
    Api.memoryToken = null;
  }

  // Returns the JSON body. A refusal comes back as {ok: false, reason}, never thrown.
  static async request(method, path, body) {
    const headers = { accept: "application/json" };
    const token = Api.currentToken();
    if (token) headers["x-member-token"] = token;
    if (body !== undefined) headers["content-type"] = "application/json";
    const url = new URL(path, Api.base).href;
    const res = await fetch(url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), credentials: "omit", cache: "no-store" });
    let data;
    try { data = await res.json(); } catch { data = { ok: false, reason: `The arena answered HTTP ${res.status}.` }; }
    if (!res.ok && data.ok !== false) data = { ok: false, reason: `The arena answered HTTP ${res.status}.` };
    return data;
  }

  static get(path) { return Api.request("GET", path); }
  static post(path, body = {}) { return Api.request("POST", path, body); }
}

// Pages under / and the bridge frame under /bridge/ both reach the API at the site root.
Api.base = new URL("../", import.meta.url).href;
Api.memoryToken = null;
