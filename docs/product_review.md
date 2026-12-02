# Appybara: observed features and product decisions

Public pages reviewed on December 1, 2026. The `/home` address returned the application shell; this review relies on the public pages for individual features. We did not sign in or test its models. Advertised features and visible controls do not, by themselves, establish evaluation accuracy.

## Comparison relevant to this project

| Area | What Appybara shows or advertises | Decision for Admissions Agent |
|---|---|---|
| [Profiles](https://appybara.org/profiles) | Search and student cards with tests, activities, and writing. Advertises filters and verification of student-submitted profiles. | Complete the user's profile and make it reusable. Comparisons with real admitted students require an authorized dataset; the current 100 essays are not complete profiles. |
| [Essay editor](https://appybara.org/my-essays) | PDF upload and review; advertises localized comments, versions, and similarity analysis against its collection. | Keep exact quotes and actionable feedback. Explicit draft saving and loading are implemented; version history and comparisons remain a future stage. |
| [Planner](https://appybara.org/tracker) | Advertises university tasks, dates, recommendations, tests, and essay status. | Next priority: a university list and task planner with dates, sources, and application cycles. Task progress must remain separate from admission chances. |
| [GPA calculator](https://appybara.org/tools/gpa-calculator) | Course and grading-scale controls with weighted and unweighted results. | Calculate GPA from compatible courses and retain original grades. Equivalences and institutional comparisons need their own sources. |
| [Chance Me](https://appybara.org/admissions-review) | Advertises profile-based estimates and comparisons with admitted and rejected applicants. | Keep qualitative feedback and labeled historical rates until data and validation support individual probabilities. |

## Implemented improvements

1. A selectable entry year, with historical cohorts labeled separately.
2. A grading-system selector and an illustrative GPA only when the available information supports it.
3. Up to ten extracurricular activities with category, organization, time commitment, and contribution.
4. Explicit saving and loading of JSON drafts. Loading also accepts previous reports and revalidates the recovered form locally.
5. Brief ACT guidance within the form.
6. An English interface and a clear completion path: review details, choose the available review route, then receive feedback.
7. A visible, numbered ChatGPT handoff: copy the review request, open ChatGPT, then paste its reply and choose **Show my feedback**. Prepared requests and completed reviews are labeled separately.

Saved files let users resume their work; they do not constitute an automatic version history. Loading a draft restores editable information, not a newly completed evaluation. The app continues to run locally, and the repository remains private.

## Next features, in priority order

**University list and planner.** One card per university with intended major or area, reasons for interest, application status, and tasks. Dates and requirements must identify their source and cycle. The first implementation can accept user-supplied dates; it must not invent deadlines.

**Essay history and comparisons.** Save versions through an explicit action, show differences, and link each review to the exact draft it assessed. This will help users check whether edits resolved the issues identified.

**Separate awards and achievements.** Record the name, awarding organization, scope, and year, distinguishing participation, recognition, and awards. Avoid automatically adding points for quantity or prestige.

**Reference profiles with permission.** Define a schema covering academic context, activities, application cycle, and final outcome. Distinguish verified, self-reported, and unknown information. Do not reconstruct or fill missing fields from names or essays.

## What needs additional evidence

The pages reviewed did not provide sufficient Chance Me calibration metrics or a reproducible evaluation of originality and authorship claims. This describes the scope of this public review, rather than what may exist internally.

[Appybara's terms](https://appybara.org/terms) warn that AI output can be wrong and restrict bulk extraction and republication. This review uses general features as product references; it does not import their profiles, essays, branding, or design.
