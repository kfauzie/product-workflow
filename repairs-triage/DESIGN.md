# What great UI looks like, and what this demo takes from it

A short case study of products known for their interface. Each one gives a principle, and the principle comes with the change it makes to Smart Triage. Written from well-known public products, not from new user research.

| Reference | What it does well | Applied here |
|---|---|---|
| **Linear** | A calm, neutral canvas with one accent colour. 1 px borders in place of heavy shadows. Dense but easy to read. Fast, with no visual noise. | A grey canvas with white surfaces and one teal accent. Red and amber appear only when they mean something (emergency, review). No decorative colour. |
| **Stripe Dashboard** | Hierarchy comes from type weight and size, not from boxes. IDs and codes are set in mono, and statuses are small pills with a dot. Numbers line up. | Work order refs and SOR codes in mono. Priority and flags as pills. Labels in muted small text, with values in strong ink. |
| **Intercom Fin, ChatGPT, Claude** | Conversation is the main interface. The AI's turns are labelled, it shows where each answer came from, and the hand-off to a human is visible and normal. | The portal is a conversation. Every detail on the work order says whether it was read from the description, read from the photo or answered. Escalation reads as "the repairs team will review this", never as an error. |
| **GOV.UK Design System** | For the public: one question at a time, plain words, 44 px tap targets, and never a dead end. | The resident sees one follow-up at a time with large answer buttons. "Don't know" is always allowed. The job is always raised. |
| **Vercel (Geist)** | A strict type scale, generous whitespace, clear step progress, and an interface that gets out of the way. | A step indicator for Describe, Interpret, Confirm and Raise, with a loop marker on Interpret. An 8 px spacing grid. Inter at a small number of sizes. |
| **Airtable, Retool admin** | Settings are edited where they are shown: inline editable tables, a save bar that shows unsaved changes, and reset to defaults. | Client admin and Super admin edit in place, with a sticky save bar and "Reset to current setup". Anything carried over from the client's setup is marked as existing. Anything new for Smart Triage is marked as new. |

## Rules this demo follows
1. **One accent, meaning-only colour.** Teal for action and progress. Red for emergency and safety. Amber for repairs-team review. Each trade has its own colour and icon, and they appear the same way everywhere.
2. **Show provenance.** Next to every AI output: its confidence, where it came from, and which client rule turned it into priority.
3. **The machinery is visible but secondary.** The "Under the hood" panel shows each model call, its prompt and its response, and which guardrails fired. It sits beside the product, not inside it.
4. **Same component, two audiences.** The resident sees a phone, and the call-centre agent sees a console with the resident record. Both run on the same conversation engine.
5. **Never a dead end.** Every path ends in a raised job, a DIY fix, or a job that is raised and flagged for review.
