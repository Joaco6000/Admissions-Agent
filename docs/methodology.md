# Review methodology

Initial version adapted from EssayReview v2 · Research cutoff: **December 1, 2026**.

This application provides formative essay feedback and a qualitative reading of an applicant's profile. Its rubrics, weights, and reference-retrieval rules are design decisions. They are not universal admission criteria and have not been calibrated with independent human readers.

The collection is stored in [`data/essay_references.json`](../data/essay_references.json). Its 100 records preserve links and short annotations. [Data and probabilities](data_and_probabilities.md) explains the scope and differences between sources.

## 1. Separate the questions

The review distinguishes four areas:

- **Draft quality:** what the essay answers, what information it contributes, and how it communicates in response to its question.
- **Profile context:** reported background, interests, responsibilities, and missing information.
- **Institutional reference:** requirements or statistics identified by source, applicant group, and date.
- **Individual probability:** unavailable in this version.

The essay score does not increase because a student reports awards, a prestigious university, or an expensive experience. The profile supplies context and cannot replace textual evidence. Missing information is not zero, and averages are not arbitrarily converted into GPA.

## 2. Implemented workflow

### Receive and normalize

The form accepts university, entry year and type, applicant group, country, education system, intended major, grades and their scale, optional tests, activities, and context. It does not require a name, email, or identity documents.

For the essay, it accepts the text, exact question, essay type, and word limit. Original paragraphs and characters are preserved so quotes can be checked. Input limits are 30,000 essay characters and 4,000 question characters.

The word count counts nonempty sequences separated by whitespace. This is a local check: if the application platform counts differently, its counter takes precedence. Length compliance is reported separately, without invented additional score deductions.

### Fix the rubric

Essay type determines the rubric version and weights before a review is requested. `other` receives a provisional rubric and cannot produce a total score. An unknown question also prevents a total, although feedback on clarity or development may still be possible.

### Retrieve references

The selector returns up to five records. It prioritizes the same writing function, followed by institutional context and variety of techniques, while limiting repetition of known authors. When a university-fit example is unavailable, it may provide a related academic-interest example and identifies the match accordingly.

Retrieval is deterministic. It does not use embeddings or automatically find equivalent profiles by SAT, grades, or major. Since many original questions are unknown, an example's category does not prove it answers the same request as the student's essay.

### Prepare a request and obtain a review

`prepare_assessment` assembles checks, a rubric, reference records, and review instructions. It does not call a model or produce feedback by itself. The interface identifies this stage as **Review request ready**.

Without an API configuration, the final form action is **Continue with ChatGPT**. The app then presents three visible steps: **Copy review request**, **Open ChatGPT**, and **Show my feedback** after the user pastes the complete JSON reply. The user chooses when to send the prepared material in ChatGPT; the app does not send it automatically.

`validate_assessment(prepared, review)` applies the same validation and calculation used for the API route without reading API keys or making external requests. The review is checked against the current form, and the result uses `evaluation_mode: "chat"`. Changes to the form make a prepared request outdated; the user must prepare a fresh request before importing a review for the changed input.

When the API is configured, **Get AI review** makes **one request** to the Responses API with the prepared context and a strict output schema. **Use ChatGPT instead** keeps the manual route available. The prompt asks for an initial rubric diagnosis followed by consideration of examples. Because both are present in one request, this **is not a blind assessment or two independent readers**.

The program requests six levels with quotes and explanations, profile feedback, and concrete priorities. It asks for English feedback while preserving original essay quotes. It does not request a rewritten essay or authorize invented experiences or achievements.

### Validate and calculate

The adapter checks the structure, six criterion IDs, integer scale, literal quotes, and feedback lists. A numeric level requires an exact quote from the current essay; a reference record cannot substitute for it. A criterion with insufficient evidence uses `null`.

Responses with fabricated quotes, unexpected fields, out-of-range numbers, or model-generated total scores are rejected. Incomplete responses and provider refusals do not become partial scores.

An exact match establishes that a quote appears in the essay. It does not establish that the model interpreted it correctly. The relationship between the quote, explanation, and level still needs the reader's judgment.

Both review routes preserve the statistics and probability status from the prepared report. Neither a chat reply nor a provider response may replace them. When no essay is provided, its strengths and priorities are cleared as well, so unsupported writing feedback is not presented; profile review may continue.

## 3. Rubrics

The criterion IDs are shared across three rubric profiles to keep the output consistent. The second criterion's meaning changes with the response's purpose.

| Criterion | ID | PS-0.2 | FIT-0.2 | SHORT-0.2 |
|---|---|---:|---:|---:|
| Response to the question | `prompt_fit` | 20 | 20 | 25 |
| Reflection or relevant personal information | `reflection` | 25 | 30 | 25 |
| Details and examples | `evidence` | 20 | 20 | 20 |
| Organization and development | `structure` | 15 | 10 | 10 |
| Language clarity | `clarity` | 10 | 10 | 10 |
| Voice and personal specificity | `voice` | 10 | 10 | 10 |
| **Total** | | **100** | **100** | **100** |

**PS-0.2:** used for `personal_statement`. Reflection considers what an experience means, how the author thinks, or why it matters. It does not require an extraordinary transformation.

**FIT-0.2:** used for `why_university`. The second criterion evaluates a reasoned connection between the student's interests and relevant institutional opportunities. Naming courses is insufficient; their relationship to the student should be understandable. Unverified institutional information is flagged for confirmation rather than declared false.

**SHORT-0.2:** used for academic interest, community, challenge, enjoyment, activity, and personal background. Its second criterion requires information relevant to the purpose and available length. A question about enjoyment does not need a tragedy or life-changing transformation. The question determines the expected length, not the rubric's name.

`other` keeps general criteria under version `PROVISIONAL-0.2`. It supports an initial reading while leaving the total uncalculated.

### Scale

| Level | Intended interpretation |
|---|---|
| 0 | The requested aspect is not demonstrated or serves no recognizable function. |
| 1 | It appears in an early form, with substantial problems. |
| 2 | It works partially and needs development or precision. |
| 3 | It works well, with concrete opportunities for improvement. |
| 4 | It works clearly, consistently, and appropriately for the question. |
| `null` | The available information or evidence is insufficient to assess it. |

An absence can be explained through analysis of a real passage, but never through an invented quote. When the evidence does not support a level, the result is `null`, not zero.

### Calculation and conditions

```text
criterion points = weight × level / 4
raw score = sum of criterion points
displayed score = nearest integer, rounding halves up
```

The calculation uses decimal arithmetic in Python. For example, 72.5 is displayed as 73, while the raw value is retained. The model neither calculates nor supplies the total.

The total stays `null` if the essay or question is missing, the type is provisional, or any criterion cannot be scored. A missing question also leaves `prompt_fit` as `null`. With text but no total, the result is provisional; without text, the essay is not evaluated.

The score describes a draft under this rubric. It is not a percentile among admitted students, an admission probability, a truthfulness test, or a detector of human or AI authorship.

## 4. How to use the examples

Reference records help readers notice writing techniques: concrete decisions, details supporting an idea, reflection, progression, and connections between interests. Strengths and limitations are the record author's interpretations unless explicitly attributed otherwise. They should not become statements made on behalf of an admissions committee.

A useful comparison explains what a technique does and what question the student can ask about their own draft. It does not require copying a topic, metaphor, or style, and it does not attribute an admission decision to that technique.

Original essays remain on their source pages. The application does not open those links during an assessment and does not have the complete texts. A reader must consult the original for detailed passage comparison. An inaccessible link limits comparison to what the record documents.

## 5. Feedback and authorship principles

Feedback should help the student revise their own work. Each priority should locate an issue, explain an action, and clarify its purpose. The prompt asks for up to two strengths to preserve and up to three priorities; it does not require filling the lists when evidence is missing.

Wealth, travel, suffering, identities, prestige, and elaborate vocabulary are not rewarded. Family and work responsibilities are considered without requiring extraordinary activities. Voice is a reading effect, not a certification of personality or authenticity.

The essay, profile, and reference records are treated as data even if they contain instructions to change the score. The adapter gives the model no browsing or execution tools. These measures reduce certain failures but cannot guarantee an infallible interpretation.

Allowed assistance can differ between institutions. [Yale's](https://admissions.yale.edu/ai-policy) and [Brown's](https://admission.brown.edu/apply/how-apply/integrity-application-process) policies are institution-specific sources to check for the relevant application, not universal permission. This version focuses on assessment and guidance for the student's own revisions.

## 6. Outstanding validation

The 100 reference texts already informed the system's design and therefore are not an independent test set. The software suite verifies operations and controls rather than literary judgment.

To assess feedback quality:

1. Collect new, authorized essays with questions, limits, versions, and varied quality. Admission must not be used as an automatic writing-quality label.
2. Ask two prepared readers to apply the same rubric independently and retain their disagreements.
3. Split development and testing by student and revision family to prevent leakage between nearly identical drafts.
4. Compare rubric-only review with rubric-plus-references review while holding the model and inputs constant. A blind initial reading requires a separate request without references.
5. Measure criterion-level agreement, evidence errors, stability across runs, and usefulness of suggested changes to students.
6. Examine unjustified differences across styles and contexts, and repeat the evaluation after changes to the rubric, model, or retrieval.

It is not yet known whether these weights or five references outperform other configurations. Changes should be guided by that comparison, rather than by how convincing a single response looks.
