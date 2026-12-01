# Admissions Agent

Una aplicación local para revisar essays de postulación y organizar el perfil del estudiante. Combina una rúbrica explícita, referencias de escritura y comprobaciones del formulario. La evaluación con IA es opcional.

**Estado:** prototipo funcional para uso formativo. La rúbrica no está calibrada con lectores humanos y no hay un modelo entrenado de probabilidades de admisión. La integración con OpenAI tiene pruebas simuladas; todavía no se probó con una cuenta y un modelo reales.

El proyecto funciona localmente y su repositorio en GitHub es privado: [Joaco6000/admissions-agent](https://github.com/Joaco6000/admissions-agent). No incluye alojamiento público.

## Empezar

Requisito: **Python 3.11 o 3.12**. El proyecto usa la biblioteca estándar de Python; no requiere instalar paquetes con `pip`, Node ni una base de datos.

Desde la carpeta del proyecto:

```bash
python -m admissions_agent.server --port 8000
```

Abrí [http://127.0.0.1:8000](http://127.0.0.1:8000) en tu navegador. El servidor escucha solamente en la dirección local. Para detenerlo, usá `Ctrl+C`. Si el puerto está ocupado, elegí otro, por ejemplo `--port 8001`.

En Windows, si `python` no se reconoce pero tenés Python 3.12 instalado mediante el lanzador, usá:

```bash
py -3.12 -m admissions_agent.server --port 8000
```

La terminal debe permanecer abierta mientras usás la página. Para actualizar una copia clonada, detené el servidor con `Ctrl+C`, ejecutá `git pull --ff-only`, iniciá el servidor de nuevo y recargá el navegador.

### Tu perfil y tus borradores

- **Año de ingreso:** se elige en una lista. Es el año en que empezarías la universidad; las cohortes históricas se muestran por separado.
- **Escala de notas:** elegí notas sobre 10, sobre 100, GPA sobre 4, letras estadounidenses u otra escala. Se conserva la nota original.
- **GPA:** si ya lo informa el colegio, se registra como tal. Para materias con letras A/B/C/D/F, se calcula un promedio orientativo con créditos opcionales. Las notas internacionales no se convierten mediante una regla lineal inventada. Ver [Notas y GPA](docs/academics.md).
- **Extracurriculares:** hasta diez actividades, con categoría, organización, rol, duración, horas por semana, semanas al año y contribución. También cuentan trabajo y responsabilidades familiares; no es necesario llenar todos los espacios.
- **Guardar y cargar:** los botones del formulario permiten descargar un borrador JSON y recuperarlo después. También se puede cargar un informe anterior; se recuperan sus datos y se prepara un informe nuevo. Las evaluaciones importadas no se consideran verificadas.

El archivo de borrador contiene el perfil y el essay. El guardado ocurre solo cuando lo solicitás. La carga se valida en el servidor local y no consulta una API de IA.

### Preparar el análisis sin API

1. Completá el formulario con la universidad, carrera de interés y contexto que conozcas. Podés omitir el SAT/ACT y el essay para empezar.
2. Para evaluar un texto, pegá el essay, su consigna exacta, tipo y límite de palabras.
3. Elegí **Preparar análisis**. Se muestran los datos normalizados, comprobaciones, rúbrica, referencias pertinentes y estadísticas grupales disponibles.
4. Usá **Copiar prompt** para trabajar con ese material en un chat, o **Descargar informe JSON** para guardar el resultado.
5. Cuando el chat devuelva el JSON solicitado, abrí **Traer la revisión del chat**, pegalo y elegí **Validar revisión**. El programa comprueba las citas y los niveles y calcula la nota localmente, sin usar una clave de API.

Preparar el informe no llama a un modelo ni produce una nota por sí solo. Copiar el prompt tampoco lo envía automáticamente a un chat. Si lo pegás en un servicio externo, compartís con ese servicio los datos que contiene.

La revisión pegada debe contener únicamente los objetos `essay_evaluation` y `profile_evaluation` pedidos en el prompt, sin una nota total inventada ni el informe completo descargado. Se valida contra el texto actual del formulario. Si revisaste el essay, prepará un prompt nuevo y obtené una revisión de esa versión: las citas de un borrador anterior pueden dejar de coincidir.

El formulario permite omitir exámenes para explorar un perfil incompleto. Eso no modifica los requisitos que pueda exigir una universidad. Una nota faltante se conserva como desconocida; nunca se reemplaza por cero.

### Evaluar con OpenAI, opcional

Configurá estas dos variables **en el proceso del servidor**:

| Variable | Contenido |
|---|---|
| `OPENAI_API_KEY` | Tu clave de OpenAI API. |
| `OPENAI_MODEL` | Un identificador de modelo habilitado en tu cuenta que admita Responses API y Structured Outputs. |

No se selecciona un modelo automáticamente. Podés consultar la [guía de inicio de OpenAI](https://developers.openai.com/api/docs/quickstart) y su [documentación de Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs).

Ejemplo en Bash, ingresando la clave sin mostrarla en la terminal:

```bash
read -rsp "OPENAI_API_KEY: " OPENAI_API_KEY
printf '\n'
export OPENAI_API_KEY
read -rp "OPENAI_MODEL: " OPENAI_MODEL
export OPENAI_MODEL
python -m admissions_agent.server --port 8000
```

En otras terminales, configurá las mismas variables con su mecanismo de entorno. [`.env.example`](.env.example) documenta los nombres: **la aplicación no carga archivos `.env` automáticamente**. Copiar o renombrar la plantilla no configura el servidor.

Después de configurar ambas variables, la interfaz habilita **Evaluar con IA**. Esa acción envía el perfil, el ensayo y el contexto preparado a OpenAI y puede consumir crédito de API. El botón de preparación sigue funcionando localmente.

La solicitud usa un esquema JSON estricto, `store: false`, hasta 6.000 tokens de salida y un timeout de 60 segundos. No hay reintentos automáticos. `store: false` no debe interpretarse como una promesa general de retención cero por parte del proveedor; consultá sus [controles de datos](https://developers.openai.com/api/docs/guides/your-data).

## Qué devuelve

| Parte | Resultado |
|---|---|
| Essay | Seis criterios con niveles de 0 a 4, citas verificables, explicación, fortalezas y hasta tres prioridades. |
| Nota orientativa | Puntaje sobre 100 calculado por el programa a partir de los niveles y pesos. Queda pendiente si falta consigna, texto, tipo aplicable o evidencia suficiente. |
| Perfil | Lectura cualitativa de los antecedentes declarados y la información faltante. |
| Información académica | Nota original y un resumen de GPA informado, calculado con equivalencias explícitas o sin convertir, según corresponda. |
| Referencias | Hasta cinco fichas elegidas por función del essay, contexto y variedad. No hay comparación automática con perfiles completos de admitidos. |
| Estadísticas | Tasas oficiales de grupos concretos de MIT, con su cohorte y alcance original, cuando corresponda. |
| Chances personales | `personal_probability.status = "not_estimated"` y `range = null`. |

Un 80/100 en la rúbrica describe el borrador según esos criterios. No equivale a una chance de admisión ni a un percentil entre admitidos.

## Datos y método

La colección contiene **100 textos: 51 de Johns Hopkins, 38 de Crimson Brand Studio y 11 de siete autores de MIT**. Son fichas con procedencia, enlaces y notas breves, sin reproducir los essays íntegros. No son cien perfiles completos ni cien personas verificadas.

- [Metodología y rúbricas](docs/methodology.md): pesos, escala, cálculo, límites y validación pendiente.
- [Datos y probabilidades](docs/data_and_probabilities.md): calidad de las fuentes, archivos históricos, bases de perfiles y condiciones para una futura estimación.
- [Notas y GPA](docs/academics.md): sistemas compatibles, fórmula y límites.
- [Análisis de Appybara y próximos pasos](docs/product_review.md): funciones observadas y decisiones para este proyecto.
- [Catálogo de referencias](data/essay_references.json): los 100 registros y sus URLs.
- [Datos institucionales](data/institution_facts.json): estadísticas y reglas cargadas, con fuentes y fechas.

El corte documental es **1 de diciembre de 2026**. Las páginas y reglas pueden cambiar. La aplicación no navega para actualizar requisitos durante una evaluación.

## Privacidad y archivos

El servidor no guarda automáticamente los formularios ni registra su contenido. La interfaz conserva los datos durante la sesión de la página, sin usar almacenamiento persistente del navegador. La descarga JSON es explícita y contiene el perfil y el texto aportados.

Evitá nombres completos, contactos, documentos o información que no haga falta para revisar el escrito. Guardá material personal de desarrollo dentro de `private/` o `local_data/`, que están excluidos de Git. También se excluyen archivos `.env`, informes descargados y patrones habituales de credenciales. `.gitignore` no elimina información que ya haya sido agregada a un repositorio.

Las claves permanecen en el servidor y no se envían al navegador. Los errores del proveedor se reemplazan por mensajes públicos sin exponer su contenido. El proyecto no incluye una licencia de código abierto; los textos enlazados conservan los derechos de sus autores y editores.

## Ejemplo y API local

[`examples/profile.json`](examples/profile.json) es una **plantilla totalmente sintética**, con SAT/ACT ausentes y un essay vacío. Sirve para explorar el flujo sin usar datos de una persona real.

Con el servidor iniciado, podés preparar esa plantilla desde una terminal con `curl`:

```bash
curl --request POST http://127.0.0.1:8000/api/prepare \
  --header 'Content-Type: application/json' \
  --data-binary @examples/profile.json
```

| Ruta | Uso |
|---|---|
| `GET /api/config` | Informa si la IA y el modelo están configurados; no revela claves. |
| `POST /api/prepare` | Valida el formulario y prepara el informe local. |
| `POST /api/evaluate` | Prepara y evalúa con el proveedor si está configurado. |
| `POST /api/validate-review` | Valida el JSON obtenido en un chat y calcula el puntaje local, sin API. |

`/api/prepare` y `/api/evaluate` reciben el mismo objeto con `profile` y `essay`. `/api/validate-review` recibe `{ "payload": { "profile": {}, "essay": {} }, "review": {} }`, donde `review` es la evaluación con las dos claves pedidas en el prompt. El resultado de esta última ruta se identifica con `evaluation_mode: "chat"`.

El ejemplo muestra el formato del formulario. El SAT total, si se aporta, debe estar entre 400 y 1600 en incrementos de 10; omitirlo o usar `null` conserva su ausencia.

## Pruebas

```bash
python -m unittest discover -s tests -v
```

Las pruebas cubren la validación de entradas, las rúbricas, las estadísticas grupales, el servidor y el adaptador de IA. El transporte de OpenAI se simula: no requieren claves ni hacen solicitudes reales a su API. GitHub Actions ejecuta la suite con Python 3.11 y 3.12 cuando el proyecto se aloja en un repositorio.

La suite comprueba el comportamiento del software. No demuestra que la revisión literaria coincida con lectores expertos ni que mejore decisiones de admisión. Esa evaluación se describe como trabajo pendiente en la metodología.
