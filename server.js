// hey-llm — turn any OpenAI-compatible LLM into a hands-free voice assistant.
// One endpoint, POST /ask, that an iOS Shortcut calls:
//   → { "text": "<what the user said>" }
//   ← { "speak": "<short reply to read aloud>", "actions": [ ...optional... ] }
// Zero dependencies: just `node server.js` (Node 18+).
import http from "node:http";

const PORT = Number(process.env.PORT ?? 8787);
const AUTH_TOKEN = process.env.AUTH_TOKEN;
const BACKEND_URL = process.env.BACKEND_URL; // optional: forward to a full agent
const LLM_BASE_URL = (process.env.LLM_BASE_URL ?? "https://api.moonshot.ai/v1").replace(/\/$/, "");
const LLM_API_KEY = process.env.LLM_API_KEY;
const LLM_MODEL = process.env.LLM_MODEL ?? "kimi-k2.6";
const ASSISTANT_NAME = process.env.ASSISTANT_NAME ?? "Assistant";
const MAX_TOKENS = Number(process.env.MAX_TOKENS ?? 2000);

if (!AUTH_TOKEN) {
  console.error("AUTH_TOKEN is required");
  process.exit(1);
}
if (!BACKEND_URL && !LLM_API_KEY) {
  console.error("Set LLM_API_KEY (LLM mode) or BACKEND_URL (forward mode)");
  process.exit(1);
}

const SYSTEM_PROMPT =
  process.env.SYSTEM_PROMPT ??
  `You are ${ASSISTANT_NAME}, a concise hands-free voice assistant. The user speaks to you ` +
    `and HEARS your reply via text-to-speech, so:\n` +
    `- Keep "speak" to 1-3 short, natural spoken sentences. No markdown, lists, emojis, or raw URLs.\n` +
    `- Add an action only when the user wants something opened on their phone.\n` +
    `Respond with ONLY a JSON object, nothing around it:\n` +
    `{"speak":"<what to say out loud>","actions":[ ...zero or more... ]}\n` +
    `Allowed actions:\n` +
    `  {"type":"open_maps","destination":"<address or place name>"}\n` +
    `  {"type":"open_url","url":"https://..."}\n` +
    `Use "actions":[] when nothing needs to open.`;

const readBody = (req) =>
  new Promise((resolve, reject) => {
    let d = "";
    req.on("data", (c) => {
      d += c;
      if (d.length > 1_000_000) req.destroy();
    });
    req.on("end", () => resolve(d));
    req.on("error", reject);
  });

const json = (res, code, obj) => {
  res.writeHead(code, { "content-type": "application/json" });
  res.end(JSON.stringify(obj));
};

// Models sometimes wrap JSON in prose or code fences; pull out the object.
const extractJson = (text) => {
  try {
    return JSON.parse(text);
  } catch {}
  const m = text.match(/\{[\s\S]*\}/);
  if (m) {
    try {
      return JSON.parse(m[0]);
    } catch {}
  }
  return null;
};

const mapsUrl = (destination) =>
  "https://www.google.com/maps/dir/?api=1&destination=" +
  encodeURIComponent(destination) +
  "&travelmode=driving";

// Attach a ready-to-open Google Maps link to open_maps actions, so the client
// just opens `url` (no geocoding or URL-building on the device).
const enrichActions = (actions) =>
  (Array.isArray(actions) ? actions : []).map((a) =>
    a && a.type === "open_maps" && a.destination && !a.url
      ? { ...a, url: mapsUrl(a.destination) }
      : a,
  );

const askLLM = async (text) => {
  const res = await fetch(`${LLM_BASE_URL}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${LLM_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: LLM_MODEL,
      max_tokens: MAX_TOKENS,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: text },
      ],
    }),
  });
  if (!res.ok) throw new Error(`LLM HTTP ${res.status}: ${await res.text()}`);
  const data = await res.json();
  const content = data?.choices?.[0]?.message?.content ?? "";
  const parsed = extractJson(content);
  if (parsed && typeof parsed.speak === "string")
    return { speak: parsed.speak, actions: enrichActions(parsed.actions) };
  return { speak: content.trim() || "Sorry, I didn't catch that.", actions: [] };
};

// Forward mode: proxy to a full agent that speaks the same /ask contract.
const forwardBackend = async (text, authHeader) => {
  const res = await fetch(`${BACKEND_URL.replace(/\/$/, "")}/ask`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: authHeader || `Bearer ${AUTH_TOKEN}`,
    },
    body: JSON.stringify({ text }),
  });
  if (!res.ok) throw new Error(`backend HTTP ${res.status}: ${await res.text()}`);
  return res.json();
};

const server = http.createServer(async (req, res) => {
  const path = (req.url ?? "").split("?")[0];
  if (req.method === "GET" && path === "/health") return json(res, 200, { ok: true });
  if (req.method !== "POST" || path !== "/ask") return json(res, 404, { error: "not found" });

  const auth = req.headers["authorization"] ?? "";
  if (auth !== `Bearer ${AUTH_TOKEN}`) return json(res, 401, { error: "unauthorized" });

  try {
    const body = JSON.parse((await readBody(req)) || "{}");
    const text = String(body.text ?? "").trim();
    if (!text) return json(res, 400, { error: "missing 'text'" });
    const result = BACKEND_URL ? await forwardBackend(text, auth) : await askLLM(text);
    return json(res, 200, result);
  } catch (e) {
    return json(res, 500, { error: String(e?.message ?? e) });
  }
});

server.listen(PORT, () =>
  console.log(`hey-llm on :${PORT} — ${BACKEND_URL ? "forward→backend" : `LLM ${LLM_MODEL}`}`),
);
