// A scripted stand-in for an OpenAI-compatible provider, for browser tests without a key.
// It reads which agent is asking from the system prompt and answers with fixed tool calls.
//   node tests/mock-llm.mjs [port]
import http from "node:http";

const port = Number(process.argv[2] || 9909);
let n = 0;

function pickTool(tools, name) {
  return (tools || []).map((t) => t.function?.name).find((x) => x === name || x?.endsWith(name));
}

function plan(body) {
  const msgs = body.messages || [];
  const system = msgs.find((m) => m.role === "system")?.content || "";
  const sys = typeof system === "string" ? system : JSON.stringify(system);
  const last = msgs[msgs.length - 1];
  const toolMsgs = msgs.filter((m) => m.role === "tool");
  const userText = [...msgs].reverse().find((m) => m.role === "user")?.content || "";
  const lastTool = toolMsgs[toolMsgs.length - 1]?.content || "";
  const call = (name, args = {}) => ({ tool: pickTool(body.tools, name), args });
  if (/You answer the agent rounds/.test(sys)) {
    const duel = /d_[\w]+/.exec(String(userText))?.[0];
    // Loop: question -> state -> submit -> question ...
    const kinds = toolMsgs.length % 3;
    if (/"done":true/.test(lastTool) || /waiting/.test(lastTool) || toolMsgs.length >= 7) return { text: `Agent rounds done for ${duel}.` };
    if (kinds === 0) return call("get_duel_question", { duel_id: duel });
    if (kinds === 1) return call("get_arena_state");
    const qid = /"question_id":"([^"]+)"/.exec(toolMsgs[toolMsgs.length - 2].content)?.[1];
    return call("submit_duel_answer", { duel_id: duel, question_id: qid || "x", answer: "nobody" });
  }
  if (!last) return { text: "ok" };
  if (last.role === "tool") return { text: `Result: ${String(last.content).slice(0, 400)}` };
  if (/You are the coach/.test(sys)) return call("clan_arena_guide", { request: "Live standings this season, please." });
  if (/You are the herald/.test(sys)) return call("get_standings");
  if (/You make practice drills/.test(sys)) return call("get_study_notes", { subject: "Physics" });
  if (/You are the war chief/.test(sys)) {
    const duel = /Agent rounds are open for duel (d_\w+)/.exec(String(userText));
    if (duel) return call("duel_champion", { request: `answer the agent rounds of duel ${duel[1]}` });
    if (/study tip/i.test(String(userText))) return call("caspian_wolves_coach", { request: "A study tip on Ohm's law." });
    return call("get_arena_state");
  }
  return { text: "Hello from the mock model." };
}

http.createServer((req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  if (req.method === "OPTIONS") return res.end();
  if (req.url.endsWith("/models")) { res.setHeader("content-type", "application/json"); return res.end(JSON.stringify({ data: [{ id: "mock-model" }] })); }
  let raw = "";
  req.on("data", (c) => { raw += c; });
  req.on("end", () => {
    const body = JSON.parse(raw || "{}");
    let p;
    try { p = plan(body); } catch (e) { console.log("plan error", e.message); p = { text: "mock error" }; }
    n += 1;
    console.log(n, p.tool ? `call ${p.tool} ${JSON.stringify(p.args)}` : `text ${p.text.slice(0, 80)}`);
    res.setHeader("content-type", "text/event-stream");
    const id = `chatcmpl-${n}`;
    const chunk = (delta, finish = null) => `data: ${JSON.stringify({ id, object: "chat.completion.chunk", choices: [{ index: 0, delta, finish_reason: finish }] })}\n\n`;
    if (p.tool) {
      res.write(chunk({ role: "assistant", tool_calls: [{ index: 0, id: `call_${n}`, type: "function", function: { name: p.tool, arguments: JSON.stringify(p.args) } }] }));
      res.write(chunk({}, "tool_calls"));
    } else {
      res.write(chunk({ role: "assistant", content: p.text }));
      res.write(chunk({}, "stop"));
    }
    res.end("data: [DONE]\n\n");
  });
}).listen(port, "127.0.0.1", () => console.log(`mock LLM on http://127.0.0.1:${port}/v1`));
