# The iOS Shortcut

Build a Shortcut that listens, asks your `hey-llm` server, speaks the reply, and runs any actions. Takes ~5 minutes in the **Shortcuts** app. (Apple doesn't allow sharing a ready-made `.shortcut` safely with embedded secrets, so here's the exact recipe.)

## Before you start
- Your `hey-llm` server URL, e.g. `http://100.x.y.z:8787` (your **Tailscale IP**) or `http://homeserver.tailnet.ts.net:8787`.
- Your `AUTH_TOKEN`.

## Steps

In **Shortcuts → +** (new shortcut), add these actions in order:

1. **Dictate Text**
   - _Language_: yours. _Stop Listening_: **After Pause**.

2. **Get Contents of URL**
   - _URL_: `http://<your-server>:8787/ask`
   - Tap **Show More**:
     - _Method_: **POST**
     - _Headers_: add
       - `Authorization` = `Bearer <YOUR_AUTH_TOKEN>`
       - `Content-Type` = `application/json`
     - _Request Body_: **JSON**, add field `text` (Text) = the **Dictated Text** variable.

3. **Get Dictionary Value**
   - _Get_ Value for `speak` _in_ **Contents of URL** → (this is the reply text).

4. **Speak Text**
   - _Text_: the value from step 3.
   - Tap **Show More** → turn **Wait Until Finished OFF**.
     (So it talks *while* the next steps run — e.g. Maps opening.)

5. **Get Dictionary Value**
   - _Get_ Value for `actions` _in_ **Contents of URL** → a list.

6. **Repeat with Each** (item = the actions list from step 5). Inside the loop:
   - **Get Dictionary Value** → `type` in **Repeat Item**.
   - **If** `type` **is** `open_maps`:
     - **Get Dictionary Value** → `destination` in **Repeat Item**.
     - **Text**: `http://maps.apple.com/?daddr=` then the `destination` variable.
     - **Open URLs**: that Text. _(Or use **URL Encode** on the destination first for addresses with spaces.)_
   - **Otherwise If** `type` **is** `open_url`:
     - **Get Dictionary Value** → `url` in **Repeat Item**.
     - **Open URLs**: that url.

7. Name the shortcut something Siri-friendly like **"Ask Simon"** (the name *is* the Siri phrase).

## Triggering it

- **Hey Siri:** _"Hey Siri, Ask Simon."_ Siri only launches it — your LLM does the rest. Works locked / in pocket.
- **Siri-free:** Settings → Accessibility → Touch → **Back Tap** → Double Tap → your shortcut. Or assign the **Action Button** (iPhone 15 Pro), or add a Home/Lock-Screen icon.

## Notes & gotchas

- **Speaking while locked works.** **Opening an app (Maps) while the phone is _locked_ requires a Face ID glance** — iOS won't foreground an app from the lock screen without auth. Unlocked → it just opens.
- For a **back-and-forth conversation**, wrap steps 1–6 in a **Repeat** and exit when the dictation is empty or you say "stop".
- If addresses with spaces don't open, add a **URL Encode** action on `destination` before building the maps URL.
- Prefer Google Maps? Use `comgooglemaps://?daddr=<destination>` (falls back to `https://www.google.com/maps/dir/?api=1&destination=<destination>`).
