> **Round 2 (13 Dec 2026):** the screens changed as listed in `RUN.md` (Round 2 changes). The images in this folder show the current screens; the specs below are round 1 where they differ.

# Benchmark your AI agent: screen specs

**User:** the person who owns a support AI agent at a company that is weighing up Fin (Head of Support or the support-ops lead).
**Job to be done:** find out, on my own customers' questions, whether my agent or Fin answers better, and see why.
**Their "yes" trigger:** a fair fight. Same questions, same judge, and Fin visibly losing at least one.

One page, four steps in a stepper: Connect, Test set, Run, Results. Most important screen: Results.

## 4. Results (most important)
- **Example input:** 5 example questions run through both agents, plus the other 45 sample results.
- **Expected output:** "Your agent passed 33 of 50. Fin passed 45." with 66% (violet, your agent) and 90% (Fin orange) beside it.
- **Layout:** headline and the two pass rates on top. Below, three columns: test cases on the left (question, then Pass/Fail for each agent), the selected case in the middle (question, your agent's answer large, its verdict and the judge's reason), Fin's answer in a narrower side panel (smaller, its own verdict and reason). "Run again" top right.
- **Happy path:** the first case is open. Click any row to open it; the open row is highlighted.
- **Edge cases:** no API key, so the judge didn't run live: a note says "Pre-written scores: no API key set". An added question with no policy: the expected policy line says so. The 45 cases not shown: one line under the list with their counts, labelled sample results.
- **Acceptance:** pass rates are summed by code from the verdicts; Pass is green and Fail red, always with the word; Fin fails at least one example.
- **Handoff:** Run again goes back to Run with the same test set.
- **Pattern source:** side-by-side model comparison with a case list on the left (eval tools such as LangSmith and Braintrust); summary numbers above the detail (most analytics dashboards).

## 1. Connect
- **Headline:** "Think your agent can beat Fin?" One line: "Run your agent and Fin on the same questions, scored by the same judge."
- **Happy path:** Connect your agent, then a sign-in pop-up ("Allow Fin to send test questions to your agent?", Allow and Cancel), a short "Connecting" state, then "Your agent is connected" and Next.
- **Edge cases:** Cancel closes the pop-up and leaves the button. Secondary link "Can't connect it? Upload your agent's answers as a spreadsheet" shows a note that upload isn't in this demo.
- **Acceptance:** Next is only there once connected; the stepper shows Connect done.

## 2. Test set
- **Default:** "Fin's test set: questions generated from your past conversations", selected and labelled Default. 50 questions; the 5 examples listed, "and 45 more".
- **Happy path:** "Add your own question" opens an inline field; Add puts it at the end of the list, marked "Added by you". "Run test" is the primary button.
- **Edge cases:** an empty question can't be added; an added question can be removed.
- **Acceptance:** the question count updates as questions are added.

## 3. Run
- **Happy path:** each example question shows three states in turn: your agent answering, Fin answering, judge scoring, then Done. A progress bar counts the 50 (or more) questions. After the last, Results opens on its own (about 5 seconds, longer only if the live judge is slower).
- **Edge cases:** the judge fails: fall back to pre-written verdicts for that answer and carry on.
- **Acceptance:** no clicks needed; nothing stalls.
