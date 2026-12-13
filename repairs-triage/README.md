# Smart Triage: repair diagnostics demo

AI triage on top of the client's existing diagnostic tree. A resident, or a call-centre agent acting for them, describes the repair. The assistant suggests the repair category, asks follow-ups until nothing required is missing, and the resident confirms. The client's own rules then set the SOR code, SLA and priority, the same as today. The AI never sets priority.

The client is Peabody, with synthetic data throughout. The header shows only Smart Triage and the roles.

Every view shares one header: Smart Triage on the left and the role switcher on the right (Resident, Call-centre agent, Client admin, Super admin). The Smart Triage logo goes back to the start: it stops any demo and opens the resident view.

## Pages
- `index.html`: the resident view and the call-centre agent view.
  - "Play a sample scenario" at the top runs one of the 12 scenarios from start to finish:
    - A short loading screen (about a second), then straight to the chat (resident) or the call (agent), scrolled so all of it shows.
    - The box being typed into has focus, and the newest message stays in view. Each step pauses for about 1 to 2 seconds.
    - A banner at the top says "Demo running, please don't click", and the page takes no clicks or keys except Stop (in the banner) and the logo.
  - Once a job is booked, the agent sees the full work order under the call (the same view as in Calls). The resident sees a simpler booking card: reference, what's being fixed, who is coming and when, the access details they gave, and safety advice while they wait. No internal details.
  - When a report is unclear or no repair category fits, the assistant asks for more detail first, up to the ask limit. Only then is it booked (flagged for review, or as Other for the repairs team).
  - Before confirming, the resident or agent can edit the summary: the repair and every detail, including any marked "We will contact you". A corrected answer replaces the old one, fills the gap, and is checked again for hazards.
  - The agent view opens on a new repair call. Its Calls tab has a New call button and the recent calls: the 12 scenarios as past calls, with every scenario played in this browser session on top. Each call opens to an AI summary, the answers given, any hazards and the work order.
- `admin.html`: Client admin, in tabs:
  - Repair categories: path, trade, SOR code and default priority.
  - Follow-up questions: the client's own questions on top (add, edit, remove), then the Plentific defaults (asked first). The client can reword any default, change its answers or turn it off, and go back to Plentific's wording. Safety checks and the clarifying question can be reworded but stay on; a safety check keeps Plentific's answers, so its hazard answer still works.
  - Review rules: Plentific's until the client changes them. Then the confidence cut-off, the ask limit and every rule (on/off, flag, when, what happens) are the client's own. The gas safety rule stays on.
  - Priority & SLA: three general rules, each with an on/off toggle (category default, hazard in the answers, vulnerable resident), and the target time for each priority.
  - DIY modals: per repair category, on or off, with its title and tips.
- `superadmin.html`: Super admin (Plentific), in tabs:
  - Review limits: the default confidence cut-off (80%) and how many times to ask (2), for clients that haven't set their own.
  - Review rules: the default for when a job is flagged for the client's repairs team, and what happens.
  - Default follow-up questions: the questions every client gets, with which answer counts as a hazard.
  - AI model: the prompt (with a preview), the model connection and the response format.

Edits are saved in the browser and apply to new reports straight away. Each admin page can restore the original setup.

## Engines: no paid API calls by default
- **Sample scenarios** always replay their known steps (category, follow-ups, answers, result), so they run the same way every time.
- **Typed reports** go to a rule-based matcher (`MODEL.keyword()` in `model.js`):
  - It tidies the text first: case, quotes and common misspellings ("tolet", "runing").
  - It drops what the resident denies: "no smell", "not the tap", "I don't smell gas". "No heating" or "no power" still count as the fault.
  - Strong words name the thing (tap, toilet, boiler, mould, socket) and pick the repair. Weak words fit several repairs (dripping, leak), so on their own they never pick one: the assistant asks a question aimed at what is missing, such as "Where is the water coming from?"
  - When two categories score about the same, it asks that pair's disambiguation question, unless the words or the resident record answer it. A top-floor flat or a house has no flat above, so a ceiling leak there is a roof leak.
  - When nothing matches, it asks for more detail (up to the ask limit), then books it as Other for the repairs team.
  - Only a report that names gas (or rotten eggs) is the gas emergency; a denied smell or any other smell is not.
  - `test.js` holds 12 acceptance reports, typed the way residents type them, each sorted end to end to the right repair category.
- **Live model**:
  - Used only when the server has an `ANTHROPIC_API_KEY`.
  - It sits behind the same interface as the matcher and uses the prompt from Super admin.
  - If a call fails, that turn falls back to the matcher.
  - Nothing on screen changes with the engine.

```bash
node repairs-triage/server.js
```

```bash
npm install && ANTHROPIC_API_KEY=... node repairs-triage/server.js
```

Then open http://localhost:8080. GitHub Pages has no server, so the hosted demo always uses the matcher.

## Files
- `config.js`: the client's config and the platform defaults. Plain data, so the admin pages can edit it.
- `model.js`: the model interface. It builds the prompt and offers three engines (scripted, rule-based matcher and live), all with the same response.
- `server.js`: serves the folder. It calls the live model only when it has a key.
- `engine.js`: the journey, the follow-up loop, the review rules and the client's rules, in code.
- `scenarios.js`: the 12 scenarios, with their known steps and expected results.
- `assets/logo.png`: the Smart Triage logo, also the tab icon.
- `ui.js`, `admin.js`, `app.css`: shared UI, in Plentific green (#2ECC9A), with a darker shade for text and buttons. `DESIGN.md` is the UI case study behind the look.
- `test.js`: rule, matcher and scenario tests. `check.js`: a headless browser run (Playwright). It checks the header is identical in all four views, plays every scenario in both views at 1440x900, 1280x720 and 390x844 (loading screen, chat in view, banner and blocked clicks, booking card in view), opens every call, and checks Stop, the logo, the pacing, typed reports and that every Client admin and Super admin setting is saved and used.

```bash
node repairs-triage/test.js && node repairs-triage/check.js
```

`screenshots/`: slide screenshots of the earlier repairs portal, which this demo replaces. That portal is still in the git history.
