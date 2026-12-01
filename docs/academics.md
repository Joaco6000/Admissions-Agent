# Notas y GPA

El formulario conserva la calificación original y su escala. El cálculo de GPA es local, separado de la nota del essay y de cualquier probabilidad de admisión.

| Sistema elegido | Tratamiento |
|---|---|
| Notas argentinas sobre 10 | Conserva el promedio y no inventa una equivalencia a GPA. |
| Notas sobre 100 | Conserva el promedio; una escala porcentual no identifica por sí sola la tabla del colegio. |
| GPA informado sobre 4 | Valida el rango y muestra el GPA declarado, sin recalcularlo. |
| Materias con letras estadounidenses | Aplica A=4, B=3, C=2, D=1 y F=0, y calcula un promedio orientativo. |
| Otra escala | Conserva la nota y la descripción aportadas. |

La tabla de letras procede del [ejemplo general de College Board](https://bigfuture.collegeboard.org/plan-for-college/get-started/how-to-calculate-gpa-4.0-scale). No representa necesariamente la regla de cada colegio. [MIT pide mantener las notas originales cuando el colegio no calcula GPA](https://mitadmissions.org/help/faq/class-rank-gpa/).

Para materias compatibles, se usa:

```text
GPA orientativo = suma(puntos por materia × créditos) / suma(créditos)
```

Sin créditos, cada materia pesa 1. No se agregan puntos por AP, IB u honors. El resultado usa dos decimales; el informe identifica el método y los supuestos. Una materia sin calificación no se interpreta como cero. Por ejemplo, A y B con igual peso producen 3,50/4,00.

El código acepta hasta 50 materias. El colegio debe confirmar cualquier equivalencia distinta, incluidas letras con signos más o menos. Un GPA ponderado que puede superar 4 no debe ingresarse como si estuviera en la escala de 0 a 4: se puede conservar mediante la opción de otra escala.

La respuesta incluye `academic_summary` con `status`, `value`, `scale`, `method`, `reason`, `course_count`, `total_credits` y `source_url`. Los estados son `reported`, `calculated`, `not_converted` y `missing`. Los objetos anteriores con solo `grades.value` y `grades.scale` siguen siendo aceptados.

Fuentes consultadas: 1 de diciembre de 2026.
