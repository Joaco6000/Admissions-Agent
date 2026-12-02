# Admissions Agent

A local application for reviewing university application essays and organizing a student's profile. It combines an explicit rubric, documented writing references, and form checks. The interface, guidance, review instructions, and documentation are in English; the student's original writing stays unchanged.

**Status:** a working prototype for formative feedback. The rubric has not been calibrated against independent human readers, and there is no trained model of individual admission probabilities. The OpenAI integration has automated tests with simulated responses; it has not yet been tested with a real account and model.

The application runs locally. Its GitHub repository, [Joaco6000/admissions-agent](https://github.com/Joaco6000/admissions-agent), stays **private** while the owner tests it. Public hosting is not included.

## Start the application

Requirement: **Python 3.11 or 3.12**. The application uses Python's standard library. You do not need `pip` packages, Node, or a database to run it.

### Windows

Open a terminal in your cloned `admissions-agent` folder, then run:

```bash
py -3.12 -m admissions_agent.server --port 8000
```

Open [http://127.0.0.1:8000](http://127.0.0.1:8000) in your browser. **Keep the terminal open and the server running** while using the application. To stop the server, press `Ctrl+C`. If the port is already in use, choose another, such as `--port 8001`, and open the matching address.

### macOS, Linux, or another Python installation

From the project folder:

```bash
python -m admissions_agent.server --port 8000
```

Use `python3` if that is the name of your Python 3 command. The server listens only on the local address `127.0.0.1`.

### Update an existing clone

1. Stop the running server with `Ctrl+C`.
2. In the project folder, download the latest version:

   ```bash
   git pull --ff-only
   ```

3. Start the server again using the command for your system.
4. Reload the browser. On Windows, use `Ctrl+F5` if it still shows the previous interface.

## Finish the form and get feedback

The form has eight steps. Start with the information you know: target university, intended major, academic context, grades, tests, activities, and any additional context. SAT/ACT scores and an essay are optional for exploring an incomplete profile. For an essay score, include the essay, its exact application question, and an appropriate essay type; add the word limit when known.

At the final step, review the summary and use the main action to continue. You can also choose **Review my details** in the sidebar to jump to that summary. The application explains the available review route:

### Review with ChatGPT — no API setup needed

1. Choose **Continue with ChatGPT** to prepare your review request. The heading **Your review request is ready.** appears above the next steps.
2. Select **Copy review request**. This copies your form information, relevant references, and review instructions.
3. Select **Open ChatGPT**, paste the copied request into the chat, and send it. Wait for the complete JSON reply requested by the instructions.
4. Return to Admissions Agent, paste that entire reply into the reply box, and choose **Show my feedback**.
5. Read the essay feedback, profile comments, and suggested improvements. Save the report if you want to keep it, or choose **Edit my application** to make changes and request another review.

The application checks the returned JSON and exact essay quotes, then calculates the rubric score locally. No API key is needed for this route. Copying a request does not send it to ChatGPT automatically; you choose when to paste and send it.

**A prepared request is not a completed review.** It contains the information needed to request feedback, along with local checks and documented references. The app displays scored feedback only after it accepts a review response. If you change the essay or profile, create and copy a new request so the feedback matches the current version.

The reply must contain only the `essay_evaluation` and `profile_evaluation` objects requested in the review instructions. Do not paste a downloaded report or add a total score: the application calculates the total. The review is validated against the current form; quotes from a previous essay version may no longer match.

### Review inside the application — optional API setup

When the server has an OpenAI API key and a compatible model configured, the final action becomes **Get AI review**. Choosing that action sends your profile, essay, and prepared context to OpenAI and may use API credit. After the response is checked, feedback appears in the same results area. **Use ChatGPT instead** remains available and opens the guided copy-and-paste route without making an API request.

The ChatGPT route remains available without an API configuration. See [Configure the optional OpenAI integration](#configure-the-optional-openai-integration) below for setup.

Missing scores remain unknown rather than becoming zero. The form lets you omit exams while exploring a profile; this does not change a university's application requirements.

## Your profile and drafts

- **Entry year:** select the year you would start university. Historical cohorts appear separately.
- **Grading system:** choose grades out of 10, out of 100, a GPA out of 4, U.S. letter grades, or another scale. Your original grades are preserved.
- **GPA:** a GPA already supplied by your school is recorded as reported. For courses graded A/B/C/D/F, the app calculates an illustrative GPA using optional credits. It does not apply an invented linear conversion to international grades. See [Grades and GPA](docs/academics.md).
- **Extracurriculars:** add up to ten activities with category, organization, role, duration, hours per week, weeks per year, and contribution. Work and family responsibilities count; you do not need to fill every slot.
- **Save and load:** save a JSON draft to your computer and load it later. You can also load an older report to recover its form data. Loaded files are validated locally; imported feedback is not treated as a newly verified review.

A **draft** contains your profile and essay so you can continue editing. A **report** records the prepared information and any accepted feedback. Neither is saved automatically. Loading a file replaces the current form only after validation, so save the current draft first if you want to keep it. Loading restores the final form summary and does not call an AI API.

## Configure the optional OpenAI integration

Set both variables **in the server process's environment**:

| Variable | Value |
|---|---|
| `OPENAI_API_KEY` | Your OpenAI API key. |
| `OPENAI_MODEL` | A model identifier enabled for your account that supports the Responses API and Structured Outputs. |

The application does not choose a model automatically. See the [OpenAI quickstart](https://developers.openai.com/api/docs/quickstart) and [Structured Outputs documentation](https://developers.openai.com/api/docs/guides/structured-outputs).

Bash example that reads the key without displaying it in the terminal:

```bash
read -rsp "OPENAI_API_KEY: " OPENAI_API_KEY
printf '\n'
export OPENAI_API_KEY
read -rp "OPENAI_MODEL: " OPENAI_MODEL
export OPENAI_MODEL
python -m admissions_agent.server --port 8000
```

On Windows with the Python launcher, replace the final line with `py -3.12 -m admissions_agent.server --port 8000`. In other shells, use their environment-variable mechanism. [`.env.example`](.env.example) documents the names: **the application does not load `.env` files automatically**. Copying or renaming that template does not configure the server.

The request uses a strict JSON schema, `store: false`, a maximum of 6,000 output tokens, and a 60-second timeout. There are no automatic retries. `store: false` is not a general promise of zero provider retention; see OpenAI's [data controls](https://developers.openai.com/api/docs/guides/your-data).

## What the results mean

| Section | Result |
|---|---|
| Essay | Six criteria with levels from 0 to 4, verifiable quotes, explanations, strengths, and up to three priorities. |
| Illustrative score | A score out of 100 calculated from the criterion levels and weights. It stays pending when the question, essay, applicable type, or sufficient evidence is missing. |
| Profile | Qualitative feedback on the information provided and what is still missing. |
| Academic information | Original grades and a GPA summary identifying a reported GPA, a calculation with explicit equivalents, or grades retained without conversion. |
| References | Up to five records selected by essay function, context, and variety. There is no automatic comparison with complete admitted-student profiles. |
| Statistics | Official rates for specific MIT applicant groups, with their original cohort and scope, where relevant. |
| Personal admission probability | `personal_probability.status = "not_estimated"` and `range = null`. |

An 80/100 rubric score describes a draft under these criteria. It is neither an admission probability nor a percentile among admitted students.

## Data and methodology

The collection covers **100 texts: 51 from Johns Hopkins, 38 from Crimson Brand Studio, and 11 by seven MIT authors**. The records contain provenance, links, and short annotations; they do not reproduce the complete essays. They are not 100 complete applicant profiles or 100 verified individuals.

- [Methodology and rubrics](docs/methodology.md): weights, scale, calculations, limits, and outstanding validation.
- [Data and probabilities](docs/data_and_probabilities.md): source quality, archived links, profile databases, and requirements for a future estimate.
- [Grades and GPA](docs/academics.md): supported systems, formula, and limits.
- [Appybara review and product decisions](docs/product_review.md): observed features and priorities for this project.
- [Reference catalog](data/essay_references.json): all 100 records and their URLs.
- [Institutional data](data/institution_facts.json): included statistics and policies, with sources and dates.

The research cutoff is **December 1, 2026**. Pages and policies may change. The application does not browse for updated requirements during an assessment.

## Privacy and files

The server does not automatically save forms or log their contents. The interface holds input during the page session without persistent browser storage. Explicit JSON downloads include the profile and writing you supplied.

Avoid full names, contact details, identity documents, or information unnecessary for reviewing the writing. Keep personal development material in `private/` or `local_data/`, which Git ignores. Environment files, downloaded reports, and common credential patterns are also excluded. `.gitignore` cannot remove information already tracked in a repository.

API keys stay on the server and are never sent to the browser. Provider errors are replaced with public messages that do not expose the provider's response. The project has no open-source license; linked texts remain subject to their authors' and publishers' rights.

## Example and local API

[`examples/profile.json`](examples/profile.json) is a **fully synthetic template**, with no SAT/ACT scores and an empty essay. It lets you explore the workflow without using a real person's data.

With the server running, prepare that example from a terminal:

```bash
curl --request POST http://127.0.0.1:8000/api/prepare \
  --header 'Content-Type: application/json' \
  --data-binary @examples/profile.json
```

| Route | Purpose |
|---|---|
| `GET /api/config` | Reports whether AI and a model are configured without revealing keys. |
| `POST /api/prepare` | Validates the form and prepares the local report and review request. |
| `POST /api/evaluate` | Prepares and reviews with the provider when configured. |
| `POST /api/validate-review` | Validates a chat reply and calculates the score locally, without an API call. |

`/api/prepare` and `/api/evaluate` receive the same object containing `profile` and `essay`. `/api/validate-review` receives `{ "payload": { "profile": {}, "essay": {} }, "review": {} }`, where `review` contains the two evaluation keys requested in the instructions. Its result uses `evaluation_mode: "chat"`.

A supplied SAT total must be from 400 to 1600 in increments of 10; leaving it out or using `null` preserves it as missing.

## Tests

```bash
python -m unittest discover -s tests -v
```

The tests cover input validation, rubrics, group statistics, the server, and the AI adapter. OpenAI transport is simulated: tests need no keys and make no real API requests. GitHub Actions is configured to run the suite with Python 3.11 and 3.12.

Software tests do not establish agreement with expert readers or an improvement in admission outcomes. The separate evaluation plan is documented in the methodology. Browser and real-provider testing are tracked in [Testing](docs/testing.md).
