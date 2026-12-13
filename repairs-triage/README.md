# Smart Triage: repair diagnostics demo

AI triage on top of the client's existing diagnostic tree. A resident, or a call-centre agent acting for them, describes the repair. The assistant suggests the repair category, asks follow-ups until nothing required is missing, and the resident confirms. The client's own rules then set the SOR code, SLA and priority, the same as today. The AI never sets priority.

The client is Peabody, with synthetic data throughout; the header says so.

Every view shares one header: Smart Triage on the left and the role switcher on the right (Resident, Call-centre agent, Client admin, Super admin).

## Pages
- `index.html`: the resident view and the call-centre agent view.
  - "Play a sample scenario" at the top runs one of the 12 scenarios from start to finish, with a short pause (about 1 to 2 seconds) between steps and a spinner while it plays. Stop ends it. You can also type your own report.
  - The agent view opens on a new repair call. Its Calls tab has a New call button and the recent calls: the 12 scenarios as past calls, with every scenario played in this browser session on top. Each call opens to an AI summary, the follow-up questions and answers, any hazards and the work order.
- `admin.html`: Client admin, in tabs: Repair categories (with DIY modals), AI model, Follow-up questions, Priority rules and Review rules (which rules are on).
- `superadmin.html`: Super admin. The model prompt (editable, with a preview), the review limits (confidence cut-off, 80%, and how many times a missing detail is asked, 2), the response format, the model connection and the platform default questions.

Edits are saved in the browser and apply to new reports straight away. Each admin page can restore the original setup.

## Engines: no paid API calls by default
- **Sample scenarios** always replay their known steps (category, follow-ups, answers, result), so they run the same way every time.
- **Typed reports** go to a rule-based matcher (`MODEL.keyword()` in `model.js`):
  - It scores keywords and synonyms against the repair categories. For example, drip, tap and leak go to the tap; gas or an unexplained smell goes to the gas emergency.
  - When two categories score about the same, it asks that pair's disambiguation question.
  - When nothing matches, the report is booked as Other for the repairs team.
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
- `test.js`: rule, matcher and scenario tests. `check.js`: a headless browser run (Playwright). It checks the header is identical in all four views, clicks every Client admin tab, opens every call, plays every scenario in the resident and agent views (and at phone width), and checks Stop, the pacing, typed reports, the review limits and both admin pages.

```bash
node repairs-triage/test.js && node repairs-triage/check.js
```

`screenshots/`: slide screenshots of the earlier repairs portal, which this demo replaces. That portal is still in the git history.
