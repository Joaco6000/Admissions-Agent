"""Explicit academic summaries without inferring international equivalences.

The simple letter table is an illustrative unweighted scale, not an official
conversion for every school. Original grades remain in the normalized input.
"""

from __future__ import annotations

import re
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from typing import Any


GRADE_SYSTEMS = {"original", "argentina_10", "percent_100", "gpa_4", "us_letters"}
LETTER_POINTS = {"A": Decimal("4"), "B": Decimal("3"), "C": Decimal("2"),
                 "D": Decimal("1"), "F": Decimal("0")}
LETTER_SCALE_SOURCE = "https://bigfuture.collegeboard.org/plan-for-college/get-started/how-to-calculate-gpa-4.0-scale"
INTERNATIONAL_GRADE_SOURCE = "https://mitadmissions.org/help/faq/class-rank-gpa/"
_DECIMAL_TEXT = re.compile(r"[+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)\Z", re.ASCII)


def parse_grade_number(value: Any) -> Decimal | None:
    """Read a finite decimal, including a decimal comma, without evaluating text."""
    if value is None or value == "":
        return None
    if isinstance(value, bool) or not isinstance(value, (str, int, float)):
        raise ValueError("The grade must be a finite number.")
    if isinstance(value, str):
        value = value.strip()
        if not value:
            return None
        if not _DECIMAL_TEXT.fullmatch(value):
            raise ValueError("Enter a numeric grade, using a decimal point or comma.")
        value = value.replace(",", ".")
    try:
        number = Decimal(str(value))
    except InvalidOperation:
        raise ValueError("The grade must be a finite number.") from None
    if not number.is_finite():
        raise ValueError("The grade must be a finite number.")
    return number


def validate_grade_system(grades: dict, errors: list[str]) -> None:
    """Check the explicit numeric system; this never guesses it from a value."""
    system = grades.get("system", "original")
    maximum = {"argentina_10": 10, "percent_100": 100, "gpa_4": 4}.get(system)
    if maximum is not None:
        try:
            stated_scale = parse_grade_number(grades.get("scale"))
        except ValueError:
            # Descriptive school scales remain original text; do not guess a
            # maximum from fragments such as "0 to 4" or "6 is a passing grade".
            stated_scale = None
        if stated_scale is not None and stated_scale != Decimal(maximum):
            errors.append(
                f"profile.grades.scale: the selected system uses a maximum scale of {maximum}. "
                "If your school uses a different scale, choose another grading system to preserve it without conversion."
            )
        try:
            number = parse_grade_number(grades.get("value"))
        except ValueError as exc:
            errors.append("profile.grades.value: " + str(exc))
        else:
            if number is not None and not Decimal(0) <= number <= Decimal(maximum):
                errors.append(f"profile.grades.value must be between 0 and {maximum} for the selected scale.")
    if grades.get("courses") and system != "us_letters":
        errors.append("Letter-graded courses require the us_letters grading system.")


def summarize_grades(grades: dict) -> dict:
    """Summarize already validated grades; never convert a foreign average to GPA."""
    system = grades.get("system", "original")
    courses = grades.get("courses", [])
    summary = {
        "status": "missing", "value": None, "scale": 4.0,
        "method": "no_grade_available",
        "reason": "There are not enough grades to report or calculate a GPA yet.",
        "course_count": len(courses), "total_credits": None, "source_url": None,
    }
    if system == "us_letters":
        if not courses:
            summary["reason"] = "Add individual course grades to calculate an illustrative GPA. An overall letter average is not converted."
            return summary
        pending_grades = sum(not course.get("grade") for course in courses)
        if pending_grades:
            summary.update(
                method="pending_course_grades",
                reason=f"{pending_grades} course grade(s) are missing; a partial GPA is not calculated.",
            )
            return summary
        total_points = Decimal(0)
        total_credits = Decimal(0)
        default_credits = 0
        for course in courses:
            credits = course.get("credits")
            if credits is None:
                credits = 1
                default_credits += 1
            weight = Decimal(str(credits))
            total_points += LETTER_POINTS[course["grade"]] * weight
            total_credits += weight
        result = (total_points / total_credits).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        reason = (
            "Illustrative GPA calculated course by course with A=4, B=3, C=2, D=1, and F=0. "
            "It is weighted by credits, adds no bonus points for advanced courses, and does not replace your school's official calculation."
        )
        if default_credits == len(courses):
            reason += " No credits were provided: all courses have equal weight (1 per course)."
        elif default_credits:
            reason += f" A weight of 1 was used for {default_credits} course(s) without reported credits."
        summary.update(
            status="calculated", value=float(result), method="illustrative_letter_credit_average",
            reason=reason, total_credits=float(total_credits), source_url=LETTER_SCALE_SOURCE,
        )
        return summary

    original_value = grades.get("value")
    if original_value is None or (isinstance(original_value, str) and not original_value.strip()):
        return summary
    if system == "gpa_4":
        number = parse_grade_number(original_value)
        summary.update(
            status="reported", value=float(number), method="user_reported_4_0",
            reason="User-reported GPA on a 0 to 4 scale. It is preserved without conversion or added bonus points.",
        )
        return summary
    summary.update(
        status="not_converted", method="original_scale_preserved",
        reason=(
            "The grade is preserved on its original scale. There is no universal equivalence for converting "
            "an average out of 10, out of 100, or on another scale to GPA. For MIT, if your school does not calculate a GPA, "
            "the instruction is to leave your grades unconverted."
        ),
        source_url=INTERNATIONAL_GRADE_SOURCE,
    )
    return summary
