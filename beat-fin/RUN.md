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

## Round 2 changes (asked 13 Dec 2026)
Tab and header label "Benchmark your agent"; no stepper; Fin logo; "test conversations" everywhere; no spreadsheet upload; Connect screen with Endpoint URL and API key typing themselves in; connected bar with Disconnect; one Recommended test set; 50 full conversations; run screen cycles through Test 1 to 50; Results shows whole conversations.

- **Fin logo:** `assets/fin-logo.svg` and `assets/fin-mark.svg`, traced as vector shapes from the logo image sent in chat (`assets/make_logo.py`). Swap in the official SVG files when you have them; the file names can stay.
- **50 test conversations:** each is the customer's first message, then each agent's reply and the customer's follow-ups (1 or 2), which differ per agent because they respond to what that agent said. 30 policies, written first; every verdict follows from one. Split: 31 both pass, 14 only Fin passes, 2 only your agent passes (non-profit discount, bank transfer), 3 both fail (lost two-step device, base currency, restoring a deleted account). That gives 33 and 45 of 50.
- **Removed:** the "45 more" sample counts (all 50 are real cases now), and "Add your own question" (taken as the "upload your own test questions" option).
- **Judge:** scores the whole conversation for each agent; a conversation passes only if every reply is right and the customer needs nothing more. 100 judgements, 8 at a time; if they outlast the animation, the run screen says how many are left.

## Round 3 changes (asked 13 Dec 2026)
- **Auto-play:** the fields type themselves in, then Connect is clicked; Allow is clicked after about 2 seconds; after Connected, a "Generating test cases from your past help desk conversations…" screen fills in case by case; on the test cases screen Run test is clicked after about 2 seconds; the run ends on Results and stops there. Clicking first moves on at once, and the pending auto-click is cancelled so nothing happens twice.
- **Add your own question is back** on the test cases screen. Opening it stops the auto-click on Run test, so the user clicks Run test themselves.
- **Removed:** the "Generate test conversations" option, "They run on both", the "Each test case is based on a real, anonymised…" line, every "50 test conversations", Run again, the headline sentence and the "Fin passed 12 more" line.
- **Run screen:** the line about the same test conversations and the judge sits under the heading, and only there.
- **Results:** the headline is just the two pass rates, Your agent 66% and Fin 90%. Three separate areas: Test cases (grey panel), Your agent (orange header, border and reply bubbles), Fin (Fin logo in a blue header, blue border and reply bubbles). Customer messages are the same grey bubbles in both. Pass/Fail and the judge's reason sit at the bottom of each thread.
- **Colours swapped:** the customer's agent is orange `#F26B1D`, Fin is blue `#2563EB` (replaces the round 1 orange-for-Fin, violet-for-you).
- **Logo:** clicking the Fin logo and label in the header starts again from the beginning, from any screen: it stops the run, closes the pop-up, disconnects and replays the walkthrough. Disconnect does the same.

- **Faster:** every wait in the walkthrough is 15% shorter (`SPEED = 0.85` in `index.html`), and so are the fades and transitions. The full walkthrough takes about 20 seconds.
- **Help desk, not policy:** on screen, answers are checked "against your knowledge base, support articles and playbooks in your help desk". Results show "What your help desk resources say:", judge reasons say "the help desk article", and the live judge is told to word it the same way. In the code the source is still called a policy.
- **Removed** the "Demo mode: these scores were prepared in advance." line on Results. The sample-data line stays, so the made-up data is still labelled. A live run still says it was scored by an AI judge.

- **Run screen a further 15% faster** (`RUN_SPEED = 0.85`, on top of `SPEED`).
- **Added questions:** the demo pretends the help desk has an article on the question. The line reads "Your help desk has an article that answers this question…". Both agents still hand it to a person, so both fail ("The help desk article answers this, but it hands the question to a person instead…"), and 51 cases still give 65% and 88%.

## Decisions (round 1)
- **Where it lives:** `beat-fin/`, its own folder like `repairs-triage/`. The active run in `CLAUDE.md` still points at Ordo; this run didn't change it.
- **Name:** Benchmark your AI agent (was Beat Fin). The folder stays `beat-fin/`; the hero question "Think your agent can beat Fin?" is copy from the brief and stays.
- **Design system:** Inter, Pass green and Fail red from the brief. Fin colour scheme replaces the brief's blue and orange: fin.ai couldn't be read from this session and there is no Figma, so the colours are from memory, agreed in chat and still to check: near-black `#0A0A0A` on warm off-white `#F6F5F1`, Fin orange `#FF5600` for Fin, violet `#6D5BF6` for the customer's agent. Modern look: pill buttons and stepper, 18px radii, soft shadows.
- **Synthetic data:** the customer is a made-up invoicing product, **Ledgerly**. Its five policies are written first (`data.js`, `POLICIES`), and every answer and pre-written verdict is derived from them. Labelled on screen as sample data.
- **50 questions, 5 shown:** the headline counts 50 questions. The (Round 1 only: 5 examples plus 45 stored counts; replaced in round 2.) Headline numbers are summed by code (`summarise()`), so a live judge that disagrees moves them.
- **Pre-written scores on the 5:** your agent passes 3 (fails refund and charged twice), Fin passes 4 (fails non-profit discount: it says the discount applies to the current invoice; the policy says from the next renewal). With the 45 others (your agent 30, Fin 41) that gives 33 of 50 and 45 of 50, 66% and 90%.
- **Added questions:** both agents give a mock hand-off answer, with no policy on file. Pre-written verdict: Fail for both. They count in the total (51, 52 and so on).
- **Judge:** `server.js` calls the Claude API when `ANTHROPIC_API_KEY` is set (in `beat-fin/.env` or the environment), one call per answer, JSON output `{verdict, reason}`. Without a key, or on any error, the page uses the pre-written verdicts and says so on the Results screen.
- **Not studied this run:** screenshots of comparable products (pm-4 grounding); the patterns are named from memory in the specs.

## How to run
- Demo scores, nothing to install: `node beat-fin/server.js`, then open http://localhost:8080
- Live AI judge: `npm install` at the repo root (for the SDK), put `ANTHROPIC_API_KEY=...` in `beat-fin/.env` (copy `.env.example`), then start the server as above. The page says on Results whether the scores were live.
- GitHub Pages serves the page without the server, so it always uses demo scores.
- Checks: `node beat-fin/test.js` (data and headline numbers) and `node beat-fin/check.js` (headless click-through, Playwright). `node beat-fin/capture.js` refreshes the images in `design/`.
