# Data, profiles, and probabilities

**Research cutoff: December 1, 2026.** This document distinguishes the data already included in the project from external sources that could be consulted or studied in the future.

## 1. What the collection contains

[`data/essay_references.json`](../data/essay_references.json) contains records for **100 application essays or responses**. It preserves metadata, provenance, sources, reading notes, and limits of interpretation. It does not contain the complete texts or grant a new license to them.

| Collection | Texts | Provenance evidence |
|---|---:|---|
| Johns Hopkins | 51 | The admissions office publishes a selection of admitted applicants' essays with institutional comments. |
| Harvard / Crimson Brand Studio | 38 | The publisher presents them as successful Harvard essays in sponsored collections. Applicant files were not verified, and this is not an endorsement by Harvard Admissions. |
| MIT | 11 | Posts by **seven MIT-affiliated authors** on the institutional admissions website. Their reflections are personal and do not represent committee decisions. |
| **Total** | **100** | Sources provide different levels of support. |

Collection sources: [Johns Hopkins, Essays That Worked](https://apply.jhu.edu/college-planning-guide/essays-that-worked/), [Crimson Brand Studio, 2024 edition](https://www.thecrimson.com/topic/sponsored-successful-harvard-essays-2024/), and [MIT Admissions blogs](https://mitadmissions.org/blogs/). Each text's URLs appear in the JSON catalog.

These are 100 texts, not 100 verified people or complete profiles. Some responses belong to the same author. Their transcripts, recommendations, complete applications, and full admission outcomes are not available to this project.

### Recorded limitations

- **89 Hopkins and Crimson records** do not identify the exact original question. Their essay types are inferred from content; the Common App field in which they were submitted is not confirmed.
- **29 Harvard records** were read through archived references. Subsequent checks could not consistently confirm direct access to those archive URLs. Link status is retained; current accessibility is not guaranteed.
- Publication, collection, and cohort years are distinct fields. The application year is not inferred by subtracting four from the cohort year.
- Documented duplicates and conflicting attributions were excluded, including Tony 2023/2022 and Sophia 2022/Ariel 2018. Exclusions are recorded in the catalog.
- Strengths and limitations are interpretations of writing. They are neither official scores nor causal explanations of admission.

The sample is editorially selected and concentrated in three institutions. An author's admission does not establish that a detail in their essay caused the decision. It also does not establish that an essay by a rejected applicant would have been weak. Application review considers more information, as [Yale explains in its description of the process](https://admissions.yale.edu/what-yale-looks-for).

## 2. External profile sources

The project **does not yet have a licensed dataset of complete profiles and outcomes**. It includes no accounts, importers, scraping, or profile-access API for these platforms. Public viewing or purchasing individual application access has not been treated as permission to incorporate content into a training dataset.

| Source | What can be studied manually | Limitation for this project |
|---|---|---|
| AdmitSee | Search by university, academic area, and information such as tests, grades, and activities; some access is paid. | The platform describes verification procedures, but these do not make the collection representative or licensed for this agent. |
| AdmitYogi | Profiles, essays, and backgrounds; offers similar-profile search and complete access through unlocks. | Advertises verified applications, but the public protocol identified was not detailed enough to audit that claim across the collection. |
| CollegeData Admissions Tracker | Profiles and decisions for admitted, rejected, and waitlisted applicants, with comparison filters. | Data is user-submitted. CollegeData says it does not verify the information and that it represents only people who completed a profile. |

AdmitSee sources: [search](https://www.admitsee.com/searchundergrad/), [FAQ and verification](https://www.admitsee.com/faq), and [terms of use](https://www.admitsee.com/termsofuse). The [Beacon policy](https://pro.admitsee.com/intro?field=policy) mentions aggregate admitted, rejected, and waitlisted comparisons; this did not provide an exportable dataset for this project.

AdmitYogi sources: [profiles](https://admityogi.com/profiles), [Find Your Twin](https://admityogi.com/find-your-twin), [pricing](https://admityogi.com/pricing), and [terms](https://admityogi.com/tos). An exportable dataset of negative outcomes and sufficient public validation for treating profile similarities as calibrated personal probabilities were not confirmed.

CollegeData sources: [Admissions Tracker help](https://www.collegedata.com/college-tools/admissions-tracker/help) and [FAQ](https://www.collegedata.com/frequently-asked-questions). The Tracker requires an account. Its help page also notes that similar profiles can receive different decisions.

Incorporating any source requires reviewing permissions and obtaining access authorized for the intended use. Commercial features and marketing figures do not establish that a reusable API, export rights, or a sufficiently accurate model is available.

## 3. Why personal probability remains unavailable

The result retains this structure:

```json
{
  "personal_probability": {
    "status": "not_estimated",
    "range": null,
    "reason": "No model has yet been calibrated on representative applications from admitted and non-admitted students. Essays and group rates do not establish a personal admission probability."
  }
}
```

No new model was trained on the 100 examples. A configured AI reviews the material using a rubric; it does not convert similarities, writing scores, or SAT results into admission chances.

A collection of positive examples can help study writing techniques. Estimating outcomes also requires applicants who were not admitted and a way to represent the target population. Even a collection with rejected applicants can be biased if only people willing to publish their backgrounds participate.

Similarity to an admitted student does not establish what would have happened to another application. Recommendations, educational context, cycle priorities, and other parts of the file may be missing. A percentage without validation would imply precision this prototype cannot justify.

## 4. Group statistics already included

[`data/institution_facts.json`](../data/institution_facts.json) currently contains only MIT statistics and policies. The program calculates rates from original counts and preserves the cohort, date, and scope. Selecting another university does not generate an invented rate.

| Reference | Group and scope | Admitted / applicants | Calculated rate |
|---|---|---:|---:|
| Class of 2030, March 14, 2026 announcement | First-year; initial offers before waitlist decisions | 1,299 / 28,349 | 4.58% |
| Class of 2029, published statistics | First-year; all applicants | 1,334 / 29,281 | 4.56% |
| Class of 2029, published statistics | First-year; international applicants | 136 / 6,926 | 1.96% |
| Class of 2029, published statistics | First-year; U.S. citizens and permanent residents | 1,198 / 22,355 | 5.36% |

Sources: [MIT's 2026 decision announcement](https://mitadmissions.org/blogs/entry/mit-regular-action-decisions-now-available-online-2026/) and [MIT admissions statistics](https://mitadmissions.org/apply/process/stats/). These cover different populations and dates. The Class of 2030 announcement is not combined with Class of 2029 subgroups to create a new rate.

The form preserves the target entry year but does not project these rates into that year. Group selection depends on entry type and the applicant group explicitly supplied; country of schooling alone does not establish citizenship or residency. The relevant definition appears in [MIT's international applicants guide](https://mitadmissions.org/apply/firstyear/international/).

Sources for the [testing policy](https://mitadmissions.org/apply/firstyear/tests-scores/) and the [role of intended major](https://mitadmissions.org/help/faq/majors/) are also recorded. These references have review dates and are not fetched anew on every assessment. Requirements should be confirmed for the specific application cycle and entry type.

## 5. Requirements for a future estimate

The next stage requires data work and validation. Adding an instruction to a model does not replace that work.

1. **Access and consent.** Obtain data with clear usage rights, appropriate consent, defined purposes, and withdrawal mechanisms. Collect only what is needed and establish controls for minors' information.
2. **Complete outcomes.** Include admitted, rejected, and waitlisted applicants with clearly defined final outcomes and dates. Do not treat an initial offer, an unresolved waitlist position, and a final decision as equivalent.
3. **Relevant population.** Define the institutions, cycles, entry types, and applicant groups covered. Examine who is missing, how participants were recruited, and whether sufficient evidence exists for the case being assessed.
4. **Data separation.** Keep all applications and revisions from one student in a single partition. Reserve later cycles for temporal generalization tests. Exclude variables known only after the admission decision.
5. **Baseline and calibration.** Compare with a simple baseline using the relevant group rate. Assess discrimination and calibration outside the fitting dataset: among enough cases assigned a given probability, observed outcomes should approach that frequency. Report uncertainty and sample sizes.
6. **Group checks and changes.** Review errors by population, missing information, and policy changes between cycles. Withhold an estimate when the case falls outside the available evidence.
7. **Assess the essay's contribution.** Compare models with and without writing information to determine whether it adds value beyond the baseline, without leakage or writing-quality labels derived from admission outcomes.

Until this evidence is assembled and reviewed, the project retains qualitative feedback and labeled group rates. Writing-feedback quality has its own evaluation plan in the [methodology](methodology.md).
