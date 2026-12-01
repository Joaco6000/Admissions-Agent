# Appybara: funciones observadas y decisiones de producto

Revisión de páginas públicas realizada el 1 de diciembre de 2026. La dirección `/home` mostró el contenedor de la aplicación; el análisis se apoya en las páginas públicas de cada función. No se inició sesión ni se probaron sus modelos. Las funciones anunciadas y los controles visibles no acreditan por sí solos la precisión de las evaluaciones.

## Comparación útil para este proyecto

| Área | Qué se pudo observar o qué anuncia Appybara | Decisión para Admissions Agent |
|---|---|---|
| [Perfiles](https://appybara.org/profiles) | Buscador y fichas de alumnos con exámenes, actividades y escritos. Anuncia filtros y verificación de los perfiles aportados por estudiantes. | Completar la ficha del usuario y facilitar su reutilización. La comparación con admitidos reales requiere un conjunto autorizado; los 100 essays actuales no son perfiles completos. |
| [Editor de essays](https://appybara.org/my-essays) | Carga de PDF y revisión; anuncia comentarios localizados, versiones y análisis de semejanza con su colección. | Mantener citas exactas y acciones de revisión. Esta actualización añade guardar y recuperar un borrador; un historial con comparación entre versiones queda como siguiente etapa. |
| [Planificador](https://appybara.org/tracker) | Anuncia tareas por universidad, fechas, recomendaciones, exámenes y estado de los escritos. | Próxima prioridad: lista de universidades y tareas con fechas, fuentes y ciclo. El avance de tareas debe distinguirse de las chances de ingreso. |
| [Calculadora GPA](https://appybara.org/tools/gpa-calculator) | Formulario de materias y escalas con resultados ponderados y no ponderados. | Se añade cálculo por materias compatibles y conservación de notas originales; las equivalencias y comparaciones institucionales necesitan fuentes propias. |
| [Chance Me](https://appybara.org/admissions-review) | Anuncia estimaciones a partir del perfil y una comparación con aceptados y rechazados. | Mantener el análisis cualitativo y las tasas históricas identificadas hasta disponer de datos y validación para probabilidades personales. |

## Cambios incluidos en esta actualización

1. Año de ingreso seleccionable y cohorte histórica identificada por separado.
2. Selector de escala académica y GPA orientativo solo con información compatible.
3. Hasta diez actividades extracurriculares con categoría, organización, dedicación y contribución.
4. Guardado y carga explícitos de borradores JSON. La carga también admite informes anteriores y vuelve a validar el formulario localmente.
5. Ayuda breve sobre ACT dentro del formulario.

Los archivos guardados permiten retomar el trabajo; todavía no constituyen un historial automático de versiones. La app sigue funcionando localmente y el repositorio sigue privado.

## Próximas funciones, en orden

**Lista de universidades y planificador.** Una ficha por universidad con carrera o área, motivo de interés, estado de la postulación y tareas. Las fechas y requisitos deben indicar fuente y ciclo. La primera implementación puede aceptar fechas aportadas por el usuario; no debe inventar plazos.

**Historial y comparación de essays.** Guardar versiones por acción explícita, mostrar diferencias y relacionar cada devolución con el borrador exacto que evaluó. Esto permitirá comprobar si las revisiones resolvieron los problemas señalados.

**Premios y logros separados.** Incorporar nombre, organismo, alcance y año, diferenciando participación, reconocimiento y premio. Evitar sumar puntos automáticamente por cantidad o prestigio.

**Perfiles de referencia con permiso.** Definir un esquema que incluya contexto académico, actividades, ciclo y resultado final. Separar información verificada, autodeclarada y desconocida. No reconstruir ni completar campos a partir de nombres o essays.

## Qué requiere evidencia adicional

En las páginas revisadas no se encontraron métricas suficientes de calibración de Chance Me ni una evaluación reproducible de sus afirmaciones sobre originalidad o autoría. Esto describe el alcance de esta revisión pública, no lo que pueda existir internamente.

Los [términos de Appybara](https://appybara.org/terms) advierten que la salida de IA puede fallar y restringen la extracción masiva y republicación. Este análisis utiliza funciones generales como referencia de producto; no importa sus perfiles, essays, marca ni diseño.
