# Datos, perfiles y probabilidades

**Corte documental: 1 de diciembre de 2026.** Este documento distingue lo que está incorporado al proyecto de fuentes externas que podrían consultarse o estudiarse en el futuro.

## 1. Qué contiene la colección

[`data/essay_references.json`](../data/essay_references.json) contiene **100 ensayos o respuestas de postulación**. Conserva metadatos, procedencia, fuentes, notas de lectura y límites de interpretación. No incluye los textos íntegros ni concede una nueva licencia sobre ellos.

| Colección | Textos | Evidencia de procedencia |
|---|---:|---|
| Johns Hopkins | 51 | La oficina de admisiones publica una selección de essays de admitidos, con comentarios institucionales. |
| Harvard / Crimson Brand Studio | 38 | El editor los presenta como essays de admitidos en publicaciones patrocinadas. No se verificaron expedientes y no es un aval de Harvard Admissions. |
| MIT | 11 | Publicaciones de **siete autores** vinculados con MIT en el sitio institucional de admisiones. Sus reflexiones son personales; no equivalen a dictámenes del comité. |
| **Total** | **100** | Fuentes con distintos niveles de respaldo. |

Fuentes de las colecciones: [Johns Hopkins, Essays That Worked](https://apply.jhu.edu/college-planning-guide/essays-that-worked/), [Crimson Brand Studio, edición 2024](https://www.thecrimson.com/topic/sponsored-successful-harvard-essays-2024/) y [blogs de MIT Admissions](https://mitadmissions.org/blogs/). Las URLs de cada texto figuran en el JSON.

Son cien textos, no cien personas verificadas ni cien perfiles completos. Varias respuestas pertenecen a un mismo autor. No se dispone de sus expedientes académicos, recomendaciones, solicitudes completas ni todas sus decisiones de admisión.

### Límites registrados

- **89 registros** de Hopkins y Crimson no tienen identificada su consigna original exacta. Sus tipos se infieren a partir del contenido; no se confirma el campo de Common App en que se usaron.
- **29 registros de Harvard** se leyeron mediante referencias archivadas. Durante la reconsulta no se pudo confirmar de manera consistente el acceso directo a las URLs de archivo. Se conserva el estado del enlace; no se promete que todos estén accesibles ahora.
- Los años de publicación, edición y cohorte son campos distintos. No se deriva el año de postulación restando cuatro a la cohorte.
- Se excluyeron repeticiones y atribuciones conflictivas documentadas, como Tony 2023/2022 y Sophia 2022/Ariel 2018. Las exclusiones constan en el catálogo.
- Las fortalezas y límites son interpretaciones de escritura. No son notas oficiales ni explicaciones causales de la admisión.

La muestra está seleccionada editorialmente y concentrada en tres instituciones. Que una persona haya ingresado no demuestra que un detalle de su essay causara la decisión. Tampoco permite decidir que un texto de alguien rechazado habría sido de mala calidad. La revisión de una solicitud comprende más elementos, como explica [Yale en su descripción del proceso](https://admissions.yale.edu/what-yale-looks-for).

## 2. Fuentes externas de perfiles

El proyecto **todavía no tiene un conjunto licenciado de perfiles completos con resultados**. No incluye cuentas de estas plataformas, importadores, scraping ni una API de acceso a sus perfiles. La consulta pública de un sitio y la compra de acceso a una aplicación individual no se han tratado como permiso para incorporarla a una base de entrenamiento.

| Fuente | Qué permite estudiar manualmente | Límite para este proyecto |
|---|---|---|
| AdmitSee | Búsqueda de perfiles por universidad, área académica y datos como exámenes, notas y actividades; parte del acceso es de pago. | La plataforma describe procedimientos de verificación, pero eso no convierte su colección en una muestra representativa ni en datos licenciados para este agente. |
| AdmitYogi | Perfiles, essays y antecedentes; ofrece búsqueda de perfiles semejantes y acceso completo mediante desbloqueos. | Publicita aplicaciones verificadas, pero no se identificó un protocolo público suficientemente detallado para auditar toda esa afirmación. |
| CollegeData Admissions Tracker | Perfiles y decisiones de admitidos, rechazados y personas en lista de espera, con filtros de comparación. | Los datos son aportados por usuarios. CollegeData declara que no los verifica y que solo reflejan a quienes completaron un perfil. |

Fuentes de AdmitSee: [búsqueda](https://www.admitsee.com/searchundergrad/), [FAQ y verificación](https://www.admitsee.com/faq), [condiciones de uso](https://www.admitsee.com/termsofuse). La [política de Beacon](https://pro.admitsee.com/intro?field=policy) menciona referencias agregadas de admitidos, rechazados y lista de espera; no se obtuvo por ello un conjunto exportable para este proyecto.

Fuentes de AdmitYogi: [perfiles](https://admityogi.com/profiles), [Find Your Twin](https://admityogi.com/find-your-twin), [precios](https://admityogi.com/pricing) y [condiciones](https://admityogi.com/tos). No se confirmó un conjunto exportable de resultados negativos ni una validación pública suficiente para usar sus similitudes como probabilidades personales calibradas.

Fuentes de CollegeData: [ayuda del Admissions Tracker](https://www.collegedata.com/college-tools/admissions-tracker/help) y [FAQ](https://www.collegedata.com/frequently-asked-questions). El servicio requiere una cuenta para el Tracker. La propia ayuda advierte que dos perfiles semejantes pueden recibir decisiones distintas.

Para incorporar alguna fuente haría falta revisar permisos y obtener acceso autorizado adecuado al uso propuesto. Las funciones comerciales o las cifras publicitarias no demuestran que exista una API reutilizable, un derecho de exportación o un modelo con la precisión que necesita esta aplicación.

## 3. Por qué la probabilidad personal queda pendiente

El resultado conserva esta estructura:

```json
{
  "personal_probability": {
    "status": "not_estimated",
    "range": null,
    "reason": "Todavía no hay un modelo calibrado con postulaciones representativas de admitidos y no admitidos. Los essays y las tasas grupales no identifican una probabilidad personal."
  }
}
```

No se entrenó un modelo nuevo con los cien ejemplos. La IA configurada revisa el material mediante una rúbrica; no convierte parecidos, puntajes de escritura o SAT en chances.

Un corpus de ejemplos positivos permite estudiar recursos de escritura. Para estimar resultados se necesitan además postulantes que no ingresaron y una manera de representar a la población objetivo. Incluso una colección con rechazados puede estar sesgada si solo participan quienes desean publicar sus antecedentes.

La semejanza con una persona admitida no identifica qué habría sucedido con otra solicitud. Pueden faltar recomendaciones, contexto educativo, prioridades del ciclo y otras partes del expediente. Un porcentaje generado sin validación daría una precisión aparente que este prototipo no puede justificar.

## 4. Estadísticas grupales que sí están cargadas

[`data/institution_facts.json`](../data/institution_facts.json) incluye únicamente estadísticas y reglas de MIT. El programa calcula las tasas desde los conteos originales y conserva la cohorte, fecha y alcance. Elegir otra universidad no produce una tasa inventada.

| Referencia | Grupo y alcance | Admitidos / postulantes | Tasa calculada |
|---|---|---:|---:|
| Clase de 2030, anuncio del 14 de marzo de 2026 | Primer ingreso; ofertas iniciales, antes de resolver la lista de espera | 1.299 / 28.349 | 4,58 % |
| Clase de 2029, estadísticas publicadas | Primer ingreso; todos los postulantes | 1.334 / 29.281 | 4,56 % |
| Clase de 2029, estadísticas publicadas | Primer ingreso; internacionales | 136 / 6.926 | 1,96 % |
| Clase de 2029, estadísticas publicadas | Primer ingreso; ciudadanos estadounidenses y residentes permanentes | 1.198 / 22.355 | 5,36 % |

Fuentes: [anuncio de decisiones de MIT de 2026](https://mitadmissions.org/blogs/entry/mit-regular-action-decisions-now-available-online-2026/) y [estadísticas de admisión de MIT](https://mitadmissions.org/apply/process/stats/). Son poblaciones y fechas distintas: el anuncio de la clase de 2030 no se combina con los subgrupos de la clase de 2029 para construir una tasa nueva.

El formulario conserva el año objetivo, pero no proyecta estas tasas a ese año. La selección de grupos depende del tipo de ingreso y del grupo declarado; el país de escolarización por sí solo no determina ciudadanía o residencia. La definición utilizada consta en la [guía internacional de MIT](https://mitadmissions.org/apply/firstyear/international/).

También se registran las fuentes de su [política de exámenes](https://mitadmissions.org/apply/firstyear/tests-scores/) y de la [función del área de interés](https://mitadmissions.org/help/faq/majors/). Son referencias con fecha de revisión, no una consulta actualizada en cada ejecución. Los requisitos deben confirmarse para el ciclo y tipo de ingreso concretos.

## 5. Condiciones para una futura estimación

La siguiente etapa requiere trabajo de datos y validación; añadir una instrucción al modelo no la reemplaza.

1. **Acceso y consentimiento.** Reunir datos con derechos claros de uso, consentimiento adecuado, finalidad definida y mecanismos de retiro. Recopilar solo lo necesario y establecer controles para información de menores.
2. **Resultados completos.** Incluir admitidos, rechazados y lista de espera, con estados finales definidos y fechas. No mezclar una oferta inicial, una espera pendiente y un resultado final como si fueran equivalentes.
3. **Población pertinente.** Definir instituciones, ciclos, tipo de ingreso y grupos cubiertos. Examinar quién falta en la muestra, cómo se reclutó y si hay suficiente información para el caso consultado.
4. **Separación de datos.** Mantener todas las solicitudes y revisiones de un mismo estudiante en una sola partición. Reservar ciclos posteriores para probar generalización temporal. Evitar variables conocidas únicamente después de la decisión.
5. **Baseline y calibración.** Comparar contra un baseline sencillo con la tasa del grupo pertinente. Evaluar discriminación y calibración fuera del conjunto de ajuste: un grupo al que se asigna una probabilidad debería aproximarse a esa frecuencia observada en suficientes casos. Informar incertidumbre y tamaño de muestra.
6. **Control por grupos y cambios.** Revisar errores por población, datos faltantes y cambios de política entre ciclos. No producir una estimación cuando el caso quede fuera de la evidencia disponible.
7. **Evaluar el aporte del essay.** Comparar modelos con y sin información del escrito para saber si aporta algo sobre el baseline, sin filtraciones ni etiquetas de calidad derivadas del resultado de admisión.

Hasta completar y revisar esa evidencia, el proyecto conserva el análisis cualitativo y las tasas grupales identificadas. La evaluación de la calidad de las devoluciones de escritura tiene su propio plan en la [metodología](methodology.md).
