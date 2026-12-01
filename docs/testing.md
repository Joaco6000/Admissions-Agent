# Pruebas de la primera versión

Fecha de revisión: 1 de diciembre de 2026.

Esta versión es un prototipo local. Que el programa pase sus pruebas no demuestra que sus notas coincidan con las de lectores humanos ni que pueda predecir admisiones. La publicación del proyecto queda pendiente de la decisión explícita de su dueño; durante las pruebas, el repositorio debe permanecer privado.

## Verificación automática

Resultado local de esta actualización: **65 pruebas de Python aprobadas** en Python 3.12.16 y comprobación de sintaxis de JavaScript aprobada. Las pruebas del servidor incluyen el recorrido de pegar una revisión del chat y la conservación de GPA y actividades entre preparación y revisión. La ejecución de GitHub Actions se consulta por separado; este resultado local no la sustituye.

Ejecutar desde la carpeta del proyecto:

```bash
python -m unittest discover -s tests -v
node --check web/app.js
```

Python 3.11 o posterior es suficiente para la aplicación y las pruebas de Python. Node se usa únicamente para comprobar la sintaxis de JavaScript; no es necesario para ejecutar el servidor.

Las pruebas comprueban estos comportamientos:

- Los formularios incompletos funcionan; SAT/ACT ausente no se convierte en cero y el país de estudios no determina ciudadanía.
- El GPA por materias respeta créditos y la tabla explícita. Las notas internacionales permanecen en su escala y se rechazan sistemas numéricos contradictorios.
- Una materia pendiente se conserva en el borrador y deja el GPA sin calcular; no se omite silenciosamente para mejorar el promedio.
- Las actividades conservan categoría, organización, rol, duración, dedicación y contribución, con un máximo de diez.
- Las referencias se eligen por la función del escrito, con diversidad de autores.
- Los porcentajes históricos conservan la población, el ciclo y el estado de la fuente. Nunca reemplazan la probabilidad individual, que sigue sin estimar.
- Las puntuaciones se calculan en el programa a partir de los seis criterios; no se acepta un total escrito por el modelo.
- Las citas deben existir literalmente en el essay presentado. Una cita inventada impide aceptar la revisión.
- Sin consigna no hay nota global; sin essay no hay niveles, fortalezas ni prioridades de escritura.
- La evaluación por API requiere una acción explícita y configuración. Las pruebas del proveedor usan respuestas simuladas, sin llamadas reales ni claves reales.
- La revisión pegada desde el chat se valida localmente y no llama a una API.
- El servidor rechaza orígenes ajenos, rutas privadas, JSON mal formado y solicitudes demasiado grandes. No registra el contenido de los formularios.

La integración de las rutas se prueba con un servidor HTTP local real. Los modelos externos se sustituyen por respuestas controladas para comprobar errores y cálculos de forma reproducible.

## Prueba manual con el usuario

Estas comprobaciones siguen pendientes hasta realizarlas en su navegador y con una revisión real:

| Recorrido | Qué debe ocurrir |
|---|---|
| Abrir el formulario en computadora y celular | Los ocho pasos se leen y se pueden completar, también con el teclado. |
| Elegir el año de ingreso | Aparece una lista de años; la selección no se interpreta como año de graduación. |
| Ingresar un promedio sobre 10 | Se mantiene la escala original sin convertirlo arbitrariamente a GPA. |
| Cargar materias con letras | A y B con igual peso producen 3,50; con una materia pendiente no hay GPA parcial. |
| Agregar y quitar extracurriculares | Se pueden completar hasta diez actividades; una tarjeta vacía no inventa una actividad. |
| Guardar y cargar un borrador | Se recuperan notas, materias, actividades y essay. Un archivo inválido conserva el formulario actual. |
| Completar MIT sin SAT ni essay | Se prepara un informe parcial; el SAT queda desconocido y se indica el requisito institucional por separado. |
| Seleccionar otra universidad | Se permite la revisión. Si no hay cifras verificadas cargadas, se informa esa ausencia. |
| Agregar essay, consigna y límite | Se muestra el contador y una rúbrica apropiada. Si se supera el límite, aparece un aviso separado de la calidad del texto. |
| Copiar el prompt y revisarlo en el chat | La respuesta contiene el JSON solicitado, con citas exactas y seis criterios. |
| Pegar la respuesta del chat | La app valida las citas y calcula la nota localmente, sin API. |
| Cambiar el essay después de preparar el informe | Aparece el aviso de informe desactualizado; una revisión con citas que ya no existen se rechaza. |
| Descargar el informe | Se obtiene un JSON completo solo cuando se solicita. Incluye el material compartido por el usuario. |
| Configurar la API y evaluar | La interfaz muestra la revisión real; confirmar antes el modelo y la cuenta elegidos. Esta integración todavía no se probó con un proveedor real. |

## Calidad de la evaluación

La siguiente fase necesita essays nuevos evaluados por lectores humanos, criterios acordados y comparación de resultados con y sin referencias. Deben medirse acuerdo entre lectores, exactitud de las citas, estabilidad y utilidad de las sugerencias. No se considera validado el sistema por reconocer los mismos ejemplos que se usaron para diseñarlo.

Las probabilidades individuales y la comparación con perfiles completos necesitan datos adicionales y validación propia, descritos en [Datos y probabilidades](data_and_probabilities.md). No se habilitan porque las demás pruebas estén aprobadas.
