# Reporting a repair: one portal for tenants and call centre agents

Describe first, then confirm. The tenant, or a call centre agent typing what the tenant says, describes the problem in plain words and can add a photo. The AI picks the matching repair type from the landlord's list and the questions that matter. The landlord's rules set the priority, and a person confirms every job. Synthetic data and tenants.

- `index.html`: landing page
- `tenant.html`: the repairs portal, one self-contained file. "Log in as" picks a tenant or a call centre agent (who then picks one of ten synthetic tenants). Same flow for both. It has an admin view and a test bench
- `agent.html`: sends call centre agents to the same portal
- AI: paste your own Anthropic API key in the test bench (kept only in your browser) and Claude reads each description and photo, one call per turn, picking only from the landlord's repair types and questions. It never sets the priority. Without a key, keyword matching stands in
- Test bench: runs every case automatically and checks it against the expected result; you can type your own description or run any case by hand
- `config.js`: the landlord's repair types, trades, questions and rules
- `ui.js`, `ui.css`: shared labels, test bench and admin view
- `sync.js`: copies the shared files into the portal (`node sync.js` after any change to them)
- `test.js`: rule and matching tests · `check.js`: headless click-through of every case (Playwright), with the AI call stubbed

```bash
node repairs-triage/sync.js && node repairs-triage/test.js && node repairs-triage/check.js
```
