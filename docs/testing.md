# Testing

Review date: December 1, 2026.

This is a local prototype. Passing software tests does not establish agreement with human readers or the ability to predict admission. Public release requires the owner's explicit decision; the repository must remain private during testing.

## Automated checks

**Current local results:** 66 Python tests passed. JavaScript syntax validation (`node --check web/app.js`) and static checks connecting JavaScript element IDs to HTML IDs also passed.

A real-browser QA harness was prepared, but it could not run in this environment: the Chromium executable was unavailable, and the attempted browser download returned HTTP 403. No visual, mobile-layout, or real-browser journey checks are claimed as passed. Separately, six simulated-DOM journeys passed using the actual application HTML and JavaScript with real local preparation and chat-validation endpoints: step advancement and the no-API handoff; malformed-JSON recovery without losing inputs; accepted feedback with exact quotes and a locally calculated 75/100; stale-request protection and refresh; draft loading back to step 8 without accepting old feedback; and recovery from a mocked provider failure through the ChatGPT workflow. Only configuration and provider failure were mocked in the final scenario; no external requests or genuine provider calls occurred. These execution checks do not replace browser testing.

Run from the project folder:

```bash
python -m unittest discover -s tests -v
node --check web/app.js
```

Python 3.11 or later is sufficient for the application and Python tests. Node is used for JavaScript checks and is not needed to run the server. GitHub Actions status must be checked separately; a local result does not establish that a remote workflow passed.

The Python tests cover these behaviors:

- Incomplete forms work. Missing SAT/ACT scores do not become zero, and the country of study does not determine citizenship.
- Course GPA calculations respect credits and the explicit letter table. International grades remain on their original scale, and contradictory numeric systems are rejected.
- A pending course is preserved in a draft and prevents GPA calculation; it is not silently omitted to improve the average.
- Up to ten activities preserve category, organization, role, duration, time commitment, and contribution.
- References are selected by writing function with variety among authors.
- Historical percentages retain their population, cycle, and source status. They never replace the individual probability, which remains unestimated.
- Scores are calculated by the program from six criteria; a model-generated total is not accepted.
- Quotes must appear exactly in the submitted essay. A fabricated quote prevents the review from being accepted.
- No question means no overall score. No essay means no writing levels, strengths, or priorities.
- API review requires configuration and an explicit user action. Provider tests use simulated responses without real requests or keys.
- A pasted chat reply is validated locally and makes no API call.
- The server rejects foreign origins, private paths, malformed JSON, and oversized requests. It does not log form contents.
- Academic summaries and activity details survive the local prepare-to-chat-review route.

Endpoint integration uses a real local HTTP server. External models are replaced with controlled responses to make errors and calculations reproducible. These tests do not establish the quality of a live model's judgment.

## Completion-flow checks

The English interface distinguishes the form, a prepared review request, and accepted feedback. The following behaviors should be checked when changing that flow:

| Case | Expected behavior |
|---|---|
| Final step without API configuration | **Continue with ChatGPT** prepares a request and shows the numbered handoff steps. |
| Final step with API configuration | **Get AI review** clearly indicates the external request; **Use ChatGPT instead** remains available. |
| Sidebar action | **Review my details** goes to the final form summary instead of presenting competing preparation buttons. |
| Request prepared | The heading says **Your review request is ready.** Copy, open ChatGPT, and paste-reply actions are visible; no completed review is implied. |
| Review response accepted | Essay and profile feedback appear with the next action **Edit my application** and a report download. |
| Form changed after preparation | The result is marked outdated, and a fresh request is required before importing a review for the changed input. |
| Draft loaded | Validated form data is restored at the final step. An old review inside an imported report is not treated as a newly completed evaluation. |
| User text in another language | Original input and exact essay quotes remain unchanged; application guidance and requested feedback stay in English. |

## Manual browser and live-review checks

These checks remain pending until performed in the user's browser and, where relevant, with a real review.

### Quick manual smoke test

1. Fill in a profile and an essay with its exact prompt, then open step 8. Confirm that **Continue with ChatGPT** is the clear next action when no API is configured.
2. Continue and follow **Copy review request → Open ChatGPT**. Paste and send the request in ChatGPT, then bring its complete JSON reply back and choose **Show my feedback**. Confirm that accepted feedback appears on the same page.
3. Choose **Edit my application** and change the essay. Confirm that the old result is marked outdated and copying/importing is disabled until **Update review request** creates a fresh request.
4. Paste malformed JSON into the reply box. Confirm that a readable error appears beside the action and that the profile, essay, and pasted reply remain available to correct.
5. Use **Save draft**, reload the page, and **Load draft**. Confirm that the saved details return at step 8 and that the draft is not presented as an evaluated application.
6. Repeat the final step and review handoff on a phone or at a 390px-wide viewport. Check that the main action and reply box are reachable without horizontal page scrolling, and check keyboard focus on a desktop.

### Detailed checks

| Workflow | Expected result |
|---|---|
| Open on desktop and mobile | All eight steps are readable and usable, including keyboard navigation. |
| Select an entry year | A year list appears; the selection is not interpreted as graduation year. |
| Enter an average out of 10 | Its original scale is preserved without arbitrary GPA conversion. |
| Add letter-graded courses | Equally weighted A and B produce 3.50; a course with a pending grade prevents partial GPA calculation. |
| Add and remove extracurriculars | Up to ten activities can be entered; an empty card does not create an activity. |
| Save and load a draft | Grades, courses, activities, and essay return. An invalid file leaves the current form unchanged. |
| Enter MIT without SAT or essay | A partial review request can be prepared; SAT stays unknown, and the institutional requirement is reported separately. |
| Select another university | Review remains possible. If no verified statistics are loaded, their absence is stated. |
| Add an essay, question, and limit | The counter and appropriate rubric appear. An exceeded word limit is reported separately from writing quality. |
| Copy a request and use ChatGPT | The reply contains the requested JSON, exact quotes, and six criterion records. |
| Paste ChatGPT's reply | The app checks quotes and calculates the score locally without an API call. |
| Change the essay after preparing | An outdated-result notice appears; a review with quotes no longer in the essay is rejected. |
| Download a report | A complete JSON file is downloaded only when requested and contains the user's supplied material. |
| Configure API and review | The interface displays a real review using the configured account and model. This integration has not yet been tested with a real provider. |

## Evaluation quality

The next phase needs new essays reviewed by humans, agreed criteria, and comparisons with and without references. Reader agreement, quote accuracy, stability, and usefulness of suggestions must be measured. Recognizing examples already used in system design does not validate the system.

Individual probabilities and comparisons with complete profiles need additional data and their own validation, described in [Data and probabilities](data_and_probabilities.md). They are not enabled merely because the other tests pass.
