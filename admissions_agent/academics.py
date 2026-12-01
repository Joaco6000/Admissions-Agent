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
        raise ValueError("La calificación debe ser un número finito.")
    if isinstance(value, str):
        value = value.strip()
        if not value:
            return None
        if not _DECIMAL_TEXT.fullmatch(value):
            raise ValueError("Usá una calificación numérica, con punto o coma decimal.")
        value = value.replace(",", ".")
    try:
        number = Decimal(str(value))
    except InvalidOperation:
        raise ValueError("La calificación debe ser un número finito.") from None
    if not number.is_finite():
        raise ValueError("La calificación debe ser un número finito.")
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
            # maximum from fragments such as "0 a 4" or "aprobado con 6".
            stated_scale = None
        if stated_scale is not None and stated_scale != Decimal(maximum):
            errors.append(
                f"profile.grades.scale: el sistema seleccionado usa una escala máxima de {maximum}. "
                "Si tu colegio usa otra escala, elegí otro sistema de calificaciones para conservarla sin convertirla."
            )
        try:
            number = parse_grade_number(grades.get("value"))
        except ValueError as exc:
            errors.append("profile.grades.value: " + str(exc))
        else:
            if number is not None and not Decimal(0) <= number <= Decimal(maximum):
                errors.append(f"profile.grades.value debe estar entre 0 y {maximum} para la escala seleccionada.")
    if grades.get("courses") and system != "us_letters":
        errors.append("Las materias con letras requieren seleccionar el sistema us_letters.")


def summarize_grades(grades: dict) -> dict:
    """Summarize already validated grades; never convert a foreign average to GPA."""
    system = grades.get("system", "original")
    courses = grades.get("courses", [])
    summary = {
        "status": "missing", "value": None, "scale": 4.0,
        "method": "no_grade_available",
        "reason": "Todavía no hay notas suficientes para informar o calcular un GPA.",
        "course_count": len(courses), "total_credits": None, "source_url": None,
    }
    if system == "us_letters":
        if not courses:
            summary["reason"] = "Agregá las notas por materia para calcular un GPA orientativo. No se convierte un promedio global por letra."
            return summary
        pending_grades = sum(not course.get("grade") for course in courses)
        if pending_grades:
            summary.update(
                method="pending_course_grades",
                reason=f"Falta la nota de {pending_grades} materia(s); no se calcula un GPA parcial.",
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
            "GPA orientativo calculado materia por materia con A=4, B=3, C=2, D=1 y F=0. "
            "Se pondera por créditos; no añade bonificaciones por materias avanzadas y no reemplaza el cálculo oficial del colegio."
        )
        if default_credits == len(courses):
            reason += " No se informaron créditos: todas las materias pesan igual (1 por materia)."
        elif default_credits:
            reason += f" En {default_credits} materia(s) sin créditos informados se usó un peso de 1."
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
            reason="GPA informado por el usuario en una escala de 0 a 4. Se conserva sin conversión ni bonificaciones añadidas.",
        )
        return summary
    summary.update(
        status="not_converted", method="original_scale_preserved",
        reason=(
            "Se conserva la nota en su escala original. No hay una equivalencia universal para convertir "
            "un promedio sobre 10, sobre 100 u otra escala a GPA. Para MIT, si el colegio no calcula GPA, "
            "la indicación es no convertir las notas."
        ),
        source_url=INTERNATIONAL_GRADE_SOURCE,
    )
    return summary
