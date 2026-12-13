# Smart Triage: repair diagnostics demo

AI triage on top of the client's existing diagnostic tree. A resident, or a call-centre agent acting for them, goes through four steps:

1. **Describe:** they type what's wrong and can add a photo.
2. **Interpret:** the model reads the words, the photo and the resident record, then asks follow-ups until nothing required is missing.
3. **Confirm:** they confirm the repair category and the details, and see the client's DIY modal.
4. **Raise:** the client's own rules set the SOR code, SLA and priority, the same as today.

Synthetic data throughout. The sample scenarios use scripted model responses, served behind the same interface a live model would use.

## Pages
- `index.html`: the demo.
  - Sample scenarios. These are also the test cases: pick one and it plays end to end, then shows a pass or fail check.
  - Manual mode.
  - The resident portal and the call-centre agent portal.
  - The work order.
  - An "Under the hood" panel showing each model call, its prompt, the guardrails and the client rules.
- `admin.html`: Client admin. All of the client's business rules, editable: repair categories mapped to the tree, SOR codes, default priorities, SLAs, DIY modals, follow-up questions and escalation rules.
- `superadmin.html`: Superadmin. The model prompt (editable, with a preview), the response contract, the live model connection and the platform default questions.

Edits are saved in the browser and the demo uses them straight away. Every admin page has a "Reset to current setup" button.

## Files
- `config.js`: the client's config and the platform defaults. Plain data, so the admin pages can edit it.
- `model.js`: the model interface. It builds the prompt and returns scripted responses, a keyword stand-in or a live model, all with the same response.
- `engine.js`: the journey, the follow-up loop, the escalation rules and the client's rules, in code. Autoplay, manual mode, "Check all" and the tests all go through one driver.
- `scenarios.js`: the 12 scenarios, with scripted readings, answers and expected results.
- `ui.js`, `admin.js`, `app.css`: shared UI. `DESIGN.md` is the UI case study behind the look.
- `test.js`: rule, interface and scenario tests. `check.js`: a headless run of every scenario plus both admin pages (Playwright).

```bash
node repairs-triage/test.js && node repairs-triage/check.js
```

`screenshots/`: slide screenshots of the earlier repairs portal, which this demo replaces. That portal is still in the git history.
