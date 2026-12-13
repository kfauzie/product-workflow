# Run: Benchmark your AI agent

A clickable prototype that lets a customer test their own support AI agent against Fin on the same questions, with an LLM judge scoring both. Separate from the Ordo example: nothing carries over.

## The ask, word for word
> Build a simple clickable web prototype called "Beat Fin". It lets a customer test their own support AI agent against Fin on the same questions, with an LLM judge scoring both.
>
> Keep it simple and elegant. No login, no database. The connect and run steps are make-believe, but they should feel real.
>
> The flow is 4 steps, shown as a stepper at the top (Connect, Test set, Run, Results). [Full step list, data and judging rules and style in the screen specs: `design/screen-specs.md`.]
>
> Follow-ups: "use skills 4 then skills 5". "use Fin color scheme, and use modern interface design". "Rename the prototype from "Beat Fin" to "Benchmark your AI agent".. Change nothing else."

## Decisions
- **Where it lives:** `beat-fin/`, its own folder like `repairs-triage/`. The active run in `CLAUDE.md` still points at Ordo; this run didn't change it.
- **Name:** Benchmark your AI agent (was Beat Fin). The folder stays `beat-fin/`; the hero question "Think your agent can beat Fin?" is copy from the brief and stays.
- **Design system:** Inter, Pass green and Fail red from the brief. Fin colour scheme replaces the brief's blue and orange: fin.ai couldn't be read from this session and there is no Figma, so the colours are from memory, agreed in chat and still to check: near-black `#0A0A0A` on warm off-white `#F6F5F1`, Fin orange `#FF5600` for Fin, violet `#6D5BF6` for the customer's agent. Modern look: pill buttons and stepper, 18px radii, soft shadows.
- **Synthetic data:** the customer is a made-up invoicing product, **Ledgerly**. Its five policies are written first (`data.js`, `POLICIES`), and every answer and pre-written verdict is derived from them. Labelled on screen as sample data.
- **50 questions, 5 shown:** the headline counts 50 questions. The 5 example questions are run and judged in the app; the other 45 are sample results stored as counts (`REST_OF_SET`), labelled on screen. Headline numbers are summed by code (`summarise()`), so a live judge that disagrees moves them.
- **Pre-written scores on the 5:** your agent passes 3 (fails refund and charged twice), Fin passes 4 (fails non-profit discount: it says the discount applies to the current invoice; the policy says from the next renewal). With the 45 others (your agent 30, Fin 41) that gives 33 of 50 and 45 of 50, 66% and 90%.
- **Added questions:** both agents give a mock hand-off answer, with no policy on file. Pre-written verdict: Fail for both. They count in the total (51, 52 and so on).
- **Judge:** `server.js` calls the Claude API when `ANTHROPIC_API_KEY` is set (in `beat-fin/.env` or the environment), one call per answer, JSON output `{verdict, reason}`. Without a key, or on any error, the page uses the pre-written verdicts and says so on the Results screen.
- **Not studied this run:** screenshots of comparable products (pm-4 grounding); the patterns are named from memory in the specs.

## How to run
- Demo scores, nothing to install: `node beat-fin/server.js`, then open http://localhost:8080
- Live AI judge: `npm install` at the repo root (for the SDK), put `ANTHROPIC_API_KEY=...` in `beat-fin/.env` (copy `.env.example`), then start the server as above. The page says on Results whether the scores were live.
- GitHub Pages serves the page without the server, so it always uses demo scores.
- Checks: `node beat-fin/test.js` (data and headline numbers) and `node beat-fin/check.js` (headless click-through, Playwright). `node beat-fin/capture.js` refreshes the images in `design/`.
