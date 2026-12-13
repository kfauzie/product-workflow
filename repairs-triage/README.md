# Reporting a repair: two prototypes

Describe first, then confirm: the tenant (tenant app) or the agent (agent screen) describes the problem in plain words, the AI suggests the matching repair type from the landlord's list and picks the questions that matter, the landlord's rules set the priority, and a person confirms every job. Synthetic data; keyword matching stands in for a language model.

- `index.html`: landing page
- `tenant.html`, `agent.html`: the prototypes, each one self-contained file with an admin view and a test bench. The test bench runs every case automatically and checks it against the expected result; any case can still be run by hand
- `config.js`: the landlord's repair types, trades, questions and rules, shared by both
- `ui.js`, `ui.css`: shared labels, test bench and admin view
- `sync.js`: copies the three shared files into both prototypes (`node sync.js` after any change to them)
- `test.js`: rule and matching tests · `check.js`: headless click-through of every case (Playwright)

```bash
node repairs-triage/sync.js && node repairs-triage/test.js && node repairs-triage/check.js
```
