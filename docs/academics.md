# Grades and GPA

The form preserves the original grade and its scale. GPA calculations happen locally and are separate from the essay score and any admission probability.

| Selected system | Treatment |
|---|---|
| Argentine grades out of 10 | Preserves the average without inventing a GPA equivalent. |
| Grades out of 100 | Preserves the average; a percentage scale alone does not identify the school's conversion table. |
| Reported GPA out of 4 | Validates the range and displays the stated GPA without recalculating it. |
| Courses with U.S. letter grades | Uses A=4, B=3, C=2, D=1, and F=0 to calculate an illustrative GPA. |
| Another scale | Preserves the grade and the description supplied. |

The letter table comes from [College Board's general example](https://bigfuture.collegeboard.org/plan-for-college/get-started/how-to-calculate-gpa-4.0-scale). It does not necessarily represent every school's rules. [MIT asks applicants to keep their original grades when their school does not calculate GPA](https://mitadmissions.org/help/faq/class-rank-gpa/).

For compatible courses, the formula is:

```text
Illustrative GPA = sum(course grade points × credits) / sum(credits)
```

If credits are omitted, each course has a weight of 1. No extra points are added for AP, IB, or honors. The result uses two decimal places, and the report identifies the method and assumptions. A course with a pending grade is preserved and prevents a partial GPA from being calculated; it is not counted as zero or silently omitted. For example, equally weighted A and B grades produce 3.50/4.00.

The application accepts up to 50 courses. A school must confirm any other equivalence, including plus and minus grades. A weighted GPA that can exceed 4 should not be entered as if it were on a 0–4 scale; preserve it using the other-scale option instead.

The response includes `academic_summary` with `status`, `value`, `scale`, `method`, `reason`, `course_count`, `total_credits`, and `source_url`. The statuses are `reported`, `calculated`, `not_converted`, and `missing`. Older objects containing only `grades.value` and `grades.scale` remain supported.

Sources reviewed: December 1, 2026.
