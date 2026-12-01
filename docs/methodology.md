# Metodología de revisión

Versión inicial adaptada de EssayReview v2 · Corte documental: **1 de diciembre de 2026**.

Esta aplicación propone una revisión formativa del essay y una lectura cualitativa del perfil. Las rúbricas, pesos y reglas de recuperación son decisiones de diseño; no son criterios universales de admisión ni han sido calibrados con lectores humanos independientes.

La colección está en [`data/essay_references.json`](../data/essay_references.json). Sus 100 registros conservan enlaces y notas breves. El alcance y las diferencias entre fuentes se explican en [Datos y probabilidades](data_and_probabilities.md).

## 1. Separar las preguntas

La revisión distingue cuatro cosas:

- **Calidad del borrador:** qué responde, qué información aporta y cómo la comunica según su consigna.
- **Contexto del perfil:** antecedentes declarados, intereses, responsabilidades y datos faltantes.
- **Referencia institucional:** requisitos o estadísticas identificados con su fuente, grupo y fecha.
- **Probabilidad individual:** no disponible en esta versión.

La nota del essay no aumenta porque el estudiante declare premios, una universidad prestigiosa o una experiencia costosa. El perfil aporta contexto; no reemplaza la evidencia textual. Un dato faltante no es un cero y el programa no convierte promedios arbitrariamente a GPA.

## 2. Flujo que implementa esta versión

### Recibir y normalizar

El formulario permite informar universidad, año y tipo de ingreso, grupo de postulación, país, sistema educativo, carrera de interés, notas con su escala, exámenes opcionales, actividades y contexto. No requiere nombre, correo ni documentos.

Para el escrito se reciben texto, consigna, tipo de essay y límite de palabras. Se conservan los párrafos y caracteres originales para comprobar citas. Los límites de entrada son 30.000 caracteres de texto y 4.000 de consigna.

El recuento cuenta secuencias no vacías separadas por espacios. Es una comprobación local: si la plataforma de postulación cuenta de otra manera, prevalece su contador. El cumplimiento de extensión se informa por separado; no hay descuentos adicionales inventados.

### Fijar una rúbrica

El tipo de essay determina la versión y los pesos antes de pedir la evaluación. `other` recibe una rúbrica provisional y no produce una nota total. Una consigna desconocida también impide el total, aunque permita observaciones de claridad o desarrollo.

### Recuperar referencias

El selector devuelve hasta cinco fichas. Prioriza la misma función del texto, luego el contexto institucional y la variedad de recursos; limita las repeticiones de autores conocidos. Cuando no hay un ejemplo de conexión institucional, puede ofrecer uno de interés académico como función relacionada y lo identifica así.

La recuperación es determinista. No usa embeddings ni encuentra automáticamente perfiles equivalentes por SAT, notas o carrera. Dado que muchas consignas originales son desconocidas, la categoría de un ejemplo no demuestra que responda al mismo pedido que el estudiante.

### Preparar o evaluar

`prepare_assessment` reúne comprobaciones, rúbrica, fichas y un prompt. Esta operación no consulta a un modelo. El usuario puede copiar el prompt y usarlo en un chat.

Después puede pegar el JSON devuelto por el chat en **Traer la revisión del chat** y elegir **Validar revisión**. `validate_assessment(prepared, review)` aplica los mismos controles y el mismo cálculo de la ruta con API, sin leer claves ni hacer solicitudes externas. La revisión se contrasta con el formulario actual y el resultado usa `evaluation_mode: "chat"`.

La opción de IA realiza **una sola solicitud** a Responses API con ese contexto y un esquema de salida estricto. El prompt pide formar primero un diagnóstico por rúbrica y después considerar los ejemplos. Como todo el contexto está presente en una llamada, eso **no constituye una evaluación ciega ni dos lectores independientes**.

El programa pide seis niveles con citas y explicaciones, una lectura del perfil y prioridades concretas. No pide un essay reescrito ni autoriza a inventar vivencias o logros.

### Validar y calcular

El adaptador verifica la estructura, los seis IDs, la escala entera, las citas literales y las listas de comentarios. Un nivel numérico necesita una cita exacta del essay actual; una ficha de referencia no puede sustituirla. Si no existe evidencia suficiente para un criterio, se usa `null`.

Se descartan respuestas con citas inventadas, campos inesperados, números fuera de escala o puntajes globales generados por el modelo. Las respuestas incompletas y las negativas del proveedor no se convierten en una nota parcial.

La coincidencia literal confirma que una cita está en el texto; no demuestra que la interpretación del modelo sea acertada. La coherencia entre cita, explicación y nivel todavía necesita revisión del lector.

Ambas rutas conservan las estadísticas y el estado de probabilidad del informe preparado. No permiten que el JSON del chat o del proveedor los reemplace. Si falta el ensayo, también se vacían sus fortalezas y prioridades para no presentar comentarios sin material que los sustente; el análisis del perfil puede continuar.

## 3. Rúbricas

Los IDs son comunes a los tres perfiles para mantener un resultado consistente. El significado del segundo criterio se adapta al propósito de la respuesta.

| Criterio | ID | PS-0.2 | FIT-0.2 | SHORT-0.2 |
|---|---|---:|---:|---:|
| Respuesta a la consigna | `prompt_fit` | 20 | 20 | 25 |
| Reflexión o información personal pertinente | `reflection` | 25 | 30 | 25 |
| Detalles y ejemplos | `evidence` | 20 | 20 | 20 |
| Organización y desarrollo | `structure` | 15 | 10 | 10 |
| Claridad del lenguaje | `clarity` | 10 | 10 | 10 |
| Voz y especificidad personal | `voice` | 10 | 10 | 10 |
| **Total** | | **100** | **100** | **100** |

**PS-0.2:** corresponde a `personal_statement`. La reflexión examina qué significa la experiencia, cómo piensa el autor o por qué importa. No exige una transformación extraordinaria.

**FIT-0.2:** corresponde a `why_university`. El segundo criterio evalúa la conexión razonada entre los intereses propios y oportunidades pertinentes de la institución. Nombrar cursos no basta: debe entenderse su relación con el estudiante. Si el dato institucional no está verificado, se marca pendiente; no se declara falso.

**SHORT-0.2:** corresponde a interés académico, comunidad, desafío, placer, actividad y contexto personal. El segundo criterio exige información pertinente al propósito y a la extensión. Una pregunta sobre diversión no necesita una tragedia ni una transformación vital. La longitud deseada la determina la consigna, no el nombre de la rúbrica.

`other` mantiene criterios generales con versión `PROVISIONAL-0.2`; sirve para una lectura inicial y deja el puntaje total sin calcular.

### Escala

| Nivel | Interpretación de diseño |
|---|---|
| 0 | El aspecto solicitado no se demuestra o no cumple una función reconocible. |
| 1 | Aparece de forma incipiente, con problemas sustanciales. |
| 2 | Cumple parcialmente; necesita desarrollo o precisión. |
| 3 | Funciona de forma sólida, con oportunidades concretas de mejora. |
| 4 | Funciona de forma clara, sostenida y adecuada a la consigna. |
| `null` | No se puede evaluar con la información o evidencia disponible. |

Una ausencia puede justificarse al analizar un pasaje real, pero nunca mediante una cita inventada. Cuando no hay evidencia para justificar el nivel, se usa `null`, no cero.

### Cálculo y condiciones

```text
puntos de un criterio = peso × nivel / 4
puntaje bruto = suma de los puntos
puntaje mostrado = entero más cercano, con medios hacia arriba
```

El cálculo usa aritmética decimal en Python. Por ejemplo, 72,5 se muestra como 73 y se conserva el valor bruto. El modelo no calcula ni proporciona el total.

El total queda en `null` cuando falta texto, falta consigna, el tipo es provisional o algún criterio no puede puntuarse. Si falta consigna, `prompt_fit` también queda en `null`. Con texto pero sin total, el resultado se identifica como provisional; sin texto, como no evaluado.

La nota describe un borrador bajo esta rúbrica. No es un percentil entre admitidos, una probabilidad de ingreso, una prueba de veracidad ni un detector de autoría humana o de IA.

## 4. Qué hacer con los ejemplos

Las fichas ayudan a observar recursos de escritura: decisiones concretas, detalles que sostienen una idea, reflexión, progresión y relaciones entre intereses. El análisis de fortalezas y límites pertenece a quien elaboró la ficha, salvo atribución expresa. No debe convertirse en una afirmación del comité.

Una comparación útil explica qué función cumple un recurso y qué pregunta puede hacerse el estudiante sobre su propio borrador. No exige copiar un tema, una metáfora o un estilo. Tampoco atribuye el resultado de admisión a ese recurso.

Los originales permanecen en sus páginas. Esta aplicación no abre esos enlaces al evaluar y no dispone de los textos completos. Si se necesita comparar un pasaje en detalle, un lector debe consultar el original. Un enlace inaccesible limita la comparación a lo documentado en la ficha.

## 5. Criterios de revisión y autoría

La devolución debe permitir que el estudiante revise su propio trabajo. Cada prioridad debería ubicar un problema, explicar una acción y aclarar para qué sirve. El prompt orienta a conservar hasta dos fortalezas y proponer hasta tres prioridades; no obliga a llenar las listas si falta material.

No se premian riqueza, viajes, sufrimiento, identidades, prestigio o vocabulario rebuscado. Se consideran responsabilidades familiares y laborales sin exigir actividades extraordinarias. La voz es un efecto de lectura, no una certificación de personalidad o autenticidad.

El ensayo, el perfil y las referencias se tratan como datos, incluso si contienen órdenes para cambiar la nota. El adaptador no ofrece herramientas de navegación o ejecución al modelo. Estas medidas reducen determinadas fallas; no garantizan una interpretación infalible.

La asistencia permitida puede variar entre instituciones. Las políticas de [Yale](https://admissions.yale.edu/ai-policy) y [Brown](https://admission.brown.edu/apply/how-apply/integrity-application-process) son fuentes específicas que conviene verificar para la postulación correspondiente, no una autorización universal. Esta versión se centra en evaluación y orientación para la revisión propia.

## 6. Validación pendiente

Los 100 textos ya se usaron para diseñar el sistema; no constituyen una prueba independiente. La suite de software verifica operaciones y controles, no la calidad literaria de las evaluaciones.

Para medir esa calidad se propone:

1. Reunir essays nuevos y autorizados, con consignas, límites, versiones y calidad variada. La admisión no se usa como etiqueta automática de calidad textual.
2. Pedir a dos lectores preparados que apliquen la misma rúbrica por separado, conservando sus discrepancias.
3. Separar desarrollo y prueba por estudiante y familia de revisiones para evitar filtraciones entre borradores casi idénticos.
4. Comparar rúbrica sola y rúbrica con referencias, manteniendo iguales el modelo y las entradas. Si se desea una primera lectura ciega, implementarla en una llamada separada sin referencias.
5. Medir acuerdo por criterio, errores de evidencia, estabilidad entre ejecuciones y utilidad de los cambios para el estudiante.
6. Examinar diferencias injustificadas entre estilos y contextos, y repetir la evaluación al cambiar rúbrica, modelo o recuperación.

Todavía no se sabe si estos pesos o cinco referencias son mejores que otras configuraciones. Los cambios deben apoyarse en esa comparación, no en que una salida parezca convincente.
