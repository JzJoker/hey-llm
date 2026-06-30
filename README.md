# hey-llm

Turn any **OpenAI-compatible LLM** into a **hands-free voice assistant on your iPhone** — talk to it, hear it talk back, and let it do things on your phone (open Maps, open a link). No Apple Intelligence, no replacing Siri's brain; you just use a Shortcut as the launcher.

It's a tiny, zero-dependency HTTP server plus an iOS Shortcut. Clone it, drop in an LLM key, run it, import the Shortcut, and say _"Hey Siri, Ask Assistant"_ (or tap a Back-Tap / Action Button).

```
iPhone Shortcut ──speak──▶  POST /ask {text}  ──▶  hey-llm  ──▶  LLM
       ▲                                                          │
       └────────  { speak, actions[] }  ◀───────────────────────┘
   speaks the reply + runs actions (open_maps, open_url)
```

## The contract

One endpoint. This is the whole API — anything that speaks it works with the Shortcut:

```http
POST /ask
Authorization: Bearer <AUTH_TOKEN>
Content-Type: application/json

{ "text": "directions to the Golden Gate Bridge" }
```
```json
{
  "speak": "Opening directions to the Golden Gate Bridge.",
  "actions": [ {
    "type": "open_maps",
    "destination": "Golden Gate Bridge",
    "url": "https://www.google.com/maps/dir/?api=1&destination=Golden%20Gate%20Bridge&travelmode=driving"
  } ]
}
```

`speak` is read aloud. `actions` (zero or more) are performed by the Shortcut — **every action carries a `url` to open**, so the client never builds URLs:

| Action | Fields | Effect |
|---|---|---|
| `open_maps` | `destination`, `url` | Opens directions; `url` is a ready Google Maps link |
| `open_url` | `url` | Opens the URL |

`GET /health` → `{ "ok": true }`.

## Quick start (Docker)

```bash
git clone https://github.com/JzJoker/hey-llm.git && cd hey-llm
cp .env.example .env          # set AUTH_TOKEN + LLM_API_KEY
docker compose up -d
curl localhost:8787/health    # {"ok":true}
```

Or without Docker (Node 18+): `node server.js`.

Test it:
```bash
curl -X POST localhost:8787/ask \
  -H "Authorization: Bearer $AUTH_TOKEN" -H "Content-Type: application/json" \
  -d '{"text":"what is the capital of France?"}'
```

## Configuration

| Var | Required | Default | Notes |
|---|---|---|---|
| `AUTH_TOKEN` | **yes** | — | Shared secret the Shortcut sends. `openssl rand -hex 32`. |
| `LLM_API_KEY` | yes* | — | *Required in LLM mode. Your provider key. |
| `LLM_BASE_URL` | no | `https://api.moonshot.ai/v1` | Any OpenAI-compatible endpoint (OpenAI, Groq, Together, OpenRouter, local…). |
| `LLM_MODEL` | no | `kimi-k2.6` | Model id at that endpoint. |
| `ASSISTANT_NAME` | no | `Assistant` | What it calls itself. |
| `MAX_TOKENS` | no | `2000` | Headroom matters for reasoning models. |
| `SYSTEM_PROMPT` | no | built-in | Override the whole prompt. |
| `PORT` | no | `8787` | Listen port. |
| `BACKEND_URL` | no | — | **Forward mode** — see below. |

### Forward mode (use your own agent)

Set `BACKEND_URL` and `/ask` proxies to `<BACKEND_URL>/ask` instead of calling the LLM directly. Point it at a full **tool-using agent** that speaks the same contract, and your assistant gains real capabilities (calendar, email, smart home, etc.) while everyone else can still run the plain LLM mode. The agent just has to accept `{text}` and return `{speak, actions}`.

## iOS Shortcut

See [`shortcut/README.md`](shortcut/README.md) for the step-by-step. In short: a Shortcut that **Dictates** your words, **POSTs** to `/ask`, **Speaks** the reply, and runs any `actions`. Trigger it hands-free with _"Hey Siri, &lt;name&gt;"_, or Siri-free via **Back Tap** / **Action Button** / a Home-Screen icon.

## Security & access

- The server is auth-gated by `AUTH_TOKEN` — keep it secret; the Shortcut sends it as a bearer token.
- **Don't expose it to the public internet.** Best practice: reach it over a **private overlay network like [Tailscale](https://tailscale.com)** (put your phone and the server on the same tailnet and point the Shortcut at the server's tailnet IP/hostname), or keep it LAN-only at home.
- Want HTTPS? Front it with a reverse proxy (Caddy/nginx). Plain HTTP over Tailscale is fine since the tunnel is already encrypted.

## Extending actions

Add a new `action` type by (1) having the model emit it (extend `SYSTEM_PROMPT`) and (2) handling it in the Shortcut. The server passes actions through untouched, so most additions are Shortcut-side only.

## License

MIT — see [LICENSE](LICENSE).
