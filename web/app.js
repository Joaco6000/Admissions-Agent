"use strict";

const $ = (id) => document.getElementById(id);
const state = { step: 0, busy: false, aiAvailable: false, assessment: null, preparedPayload: "", activityId: 0, courseId: 0, importedTestScores: false, importedGradeScale: null };
const MAX_ACTIVITIES = 10;
const MAX_COURSES = 50;
const GRADE_SCALES = { argentina_10: "Sobre 10", percent_100: "0 a 100", gpa_4: "0 a 4", us_letters: "A=4, B=3, C=2, D=1, F=0" };
const ACTIVITY_CATEGORIES = [
  ["science_technology", "Ciencia y tecnología"], ["research", "Investigación"],
  ["arts", "Arte y cultura"], ["sports", "Deportes"], ["volunteering", "Voluntariado"],
  ["leadership", "Liderazgo y participación"], ["entrepreneurship", "Emprendimiento"],
  ["work", "Trabajo"], ["family", "Responsabilidades familiares"], ["other", "Otra actividad"],
];
const form = $("assessment-form");
const panels = Array.from(document.querySelectorAll(".form-step"));
const stepButtons = Array.from(document.querySelectorAll(".step-link"));

function node(tag, text, className) {
  const element = document.createElement(tag);
  if (text !== undefined && text !== null) element.textContent = String(text);
  if (className) element.className = className;
  return element;
}

function asText(value) {
  if (typeof value === "string") return value;
  if (value === null || value === undefined) return "";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function link(label, value) {
  try {
    const url = new URL(value);
    if (!["https:", "http:"].includes(url.protocol)) return null;
    const anchor = node("a", label);
    anchor.href = url.href;
    anchor.target = "_blank";
    anchor.rel = "noopener noreferrer";
    return anchor;
  } catch (_) { return null; }
}

function showNotice(message, type = "info") {
  const notice = $("notice");
  notice.textContent = message;
  notice.className = "notice" + (type === "info" ? "" : " " + type);
  notice.hidden = !message;
}

function numberValue(id) {
  const value = $(id).value.trim();
  return value === "" ? null : Number(value);
}

function textValue(id) { return $(id).value.trim(); }

function populateEntryYears() {
  const select = $("entry-year");
  const current = Math.max(2000, Math.min(2100, new Date().getFullYear()));
  const addGroup = (label, start, end) => {
    if (start > end) return;
    const group = node("optgroup");
    group.label = label;
    for (let year = start; year <= end; year++) {
      const option = node("option", year);
      option.value = String(year);
      group.append(option);
    }
    select.append(group);
  };
  addGroup("Desde este año", current, 2100);
  addGroup("Años anteriores", 2000, current - 1);
}

function readGrades() {
  const system = $("grade-system").value;
  const courses = system === "us_letters" ? Array.from(document.querySelectorAll(".course-card")).map((card) => {
    const value = (field) => card.querySelector('[data-course-field="' + field + '"]').value.trim();
    return { name: value("name"), grade: value("grade"), credits: value("credits") === "" ? null : Number(value("credits")) };
  }).filter((course) => course.name !== "" || course.grade !== "" || course.credits !== null) : [];
  return {
    value: system === "us_letters" ? "" : textValue("grade-value"),
    scale: system === "original" ? textValue("grade-scale") : state.importedGradeScale !== null ? state.importedGradeScale : GRADE_SCALES[system],
    system,
    courses,
  };
}

function readActivities() {
  return Array.from(document.querySelectorAll(".activity-card")).map((card) => {
    const activity = {};
    ["name", "role", "duration", "contribution", "category", "organization"].forEach((key) => {
      activity[key] = card.querySelector('[data-activity-field="' + key + '"]').value.trim();
    });
    ["hours_per_week", "weeks_per_year"].forEach((key) => {
      const value = card.querySelector('[data-activity-field="' + key + '"]').value.trim();
      activity[key] = value === "" ? null : Number(value);
    });
    return activity;
  }).filter((activity) => Object.values(activity).some((value) => value !== "" && value !== null));
}

function readPayload() {
  const testStatus = $("test-status").value;
  const scores = testStatus === "provided" || state.importedTestScores;
  return {
    profile: {
      university: $("university").value === "other" ? textValue("other-university") : $("university").value,
      entry_year: numberValue("entry-year"),
      entry_type: $("entry-type").value,
      applicant_group: $("applicant-group").value,
      country: textValue("country"),
      education_system: textValue("education-system"),
      intended_major: textValue("intended-major"),
      grades: readGrades(),
      course_rigor: textValue("course-rigor"),
      tests: { status: testStatus, sat_total: scores ? numberValue("sat-total") : null, sat_math: scores ? numberValue("sat-math") : null, sat_reading: scores ? numberValue("sat-reading") : null, act: scores ? numberValue("act") : null },
      activities: readActivities(),
      financial_aid: $("financial-aid").value,
      context: textValue("context"),
    },
    essay: { text: $("essay-text").value, prompt: textValue("essay-prompt"), kind: $("essay-kind").value, max_words: numberValue("max-words") },
  };
}

function wordCount(text) { return (text.trim().match(/\S+/g) || []).length; }

function updateWordCount() {
  const count = wordCount($("essay-text").value);
  const limit = numberValue("max-words");
  $("word-count").textContent = count.toLocaleString("es-AR") + (limit ? " / " + limit.toLocaleString("es-AR") : "") + " palabras";
  $("word-count").classList.toggle("over-limit", !!limit && count > limit);
}

function addPair(container, label, value) {
  const pair = node("div");
  pair.append(node("dt", label), node("dd", value || "Sin completar"));
  container.append(pair);
}

function updateReview() {
  const payload = readPayload();
  const profile = payload.profile;
  const list = $("review-summary");
  list.replaceChildren();
  addPair(list, "Universidad", profile.university || "Todavía no elegida");
  addPair(list, "Ingreso", [profile.entry_year, { first_year: "Primer ingreso", transfer: "Transferencia", unknown: "Tipo por definir" }[profile.entry_type]].filter(Boolean).join(" · "));
  addPair(list, "Área de interés", profile.intended_major || "Por definir");
  addPair(list, "Estudios", [profile.country, profile.education_system].filter(Boolean).join(" · ") || "Sin datos por ahora");
  const grades = profile.grades;
  addPair(list, "Notas", grades.system === "us_letters" ? grades.courses.length + " materias con notas A–F" : [grades.value, grades.scale].filter(Boolean).join(" · ") || "Sin completar");
  const currentAcademicSummary = state.assessment && JSON.stringify(payload) === state.preparedPayload ? state.assessment.academic_summary : null;
  if (currentAcademicSummary && typeof currentAcademicSummary.value === "number") {
    addPair(list, currentAcademicSummary.status === "reported" ? "GPA informado" : "GPA orientativo", currentAcademicSummary.value.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " / 4,00");
  } else if (grades.system === "us_letters") addPair(list, "GPA orientativo", "Se calcula al preparar el análisis");
  else if (grades.system === "gpa_4") addPair(list, "GPA informado", grades.value || "Sin completar");
  else if (grades.value) addPair(list, "GPA", "Se conserva la escala original; falta una equivalencia válida");
  addPair(list, "Exámenes", profile.tests.status === "provided" || state.importedTestScores ? [profile.tests.sat_total ? "SAT " + profile.tests.sat_total : "", profile.tests.act ? "ACT " + profile.tests.act : ""].filter(Boolean).join(" · ") || "Solo secciones / puntajes pendientes" : "Sin puntajes en el informe");
  addPair(list, "Extracurriculares", String(profile.activities.length) + " actividades compartidas");
  addPair(list, "Essay", payload.essay.text.trim() ? wordCount(payload.essay.text) + " palabras" + (payload.essay.prompt ? " · con consigna" : " · falta la consigna") : "Podés agregarlo más adelante");
}

function setStep(step, focus = true) {
  state.step = Math.max(0, Math.min(7, step));
  panels.forEach((panel, index) => { panel.hidden = index !== state.step; });
  stepButtons.forEach((button, index) => {
    button.classList.toggle("active", index === state.step);
    if (index === state.step) { button.setAttribute("aria-current", "step"); button.classList.add("visited"); }
    else button.removeAttribute("aria-current");
  });
  $("previous-step").disabled = state.step === 0;
  $("next-step").hidden = state.step === 7;
  $("finish-prepare").hidden = state.step !== 7;
  $("step-counter").textContent = (state.step + 1) + " de 8";
  document.querySelector(".note-index").textContent = String(state.step + 1).padStart(2, "0") + " / 08";
  if (state.step === 7) updateReview();
  if (focus) $("heading-" + state.step).focus({ preventScroll: true });
}

function collectionField(prefix, id, key, label, options = {}) {
  const field = node("div", null, "field");
  const fieldLabel = node("label", label);
  const input = node(options.choices ? "select" : options.multiline ? "textarea" : "input");
  input.id = prefix + "-" + id + "-" + key;
  input.dataset[prefix + "Field"] = key;
  fieldLabel.htmlFor = input.id;
  if (options.choices) {
    options.choices.forEach(([value, text]) => {
      const option = node("option", text);
      option.value = value;
      input.append(option);
    });
  } else {
    input.placeholder = options.placeholder || "";
    if (options.type) input.type = options.type;
    if (options.maxLength) input.maxLength = options.maxLength;
    if (options.multiline) input.rows = 3;
    for (const attribute of ["min", "max", "step"]) if (options[attribute] !== undefined) input[attribute] = String(options[attribute]);
  }
  field.append(fieldLabel, input);
  if (options.help) field.append(node("small", options.help));
  return field;
}

function refreshActivityControls() {
  const cards = Array.from(document.querySelectorAll(".activity-card"));
  cards.forEach((card, index) => { card.querySelector("h3").textContent = "Actividad " + (index + 1); });
  $("add-activity").disabled = cards.length >= MAX_ACTIVITIES;
  $("activity-count").textContent = cards.length + " de " + MAX_ACTIVITIES + " espacios";
}

function addActivity() {
  if (document.querySelectorAll(".activity-card").length >= MAX_ACTIVITIES) return;
  const id = ++state.activityId;
  const card = node("div", null, "activity-card");
  const heading = node("div", null, "activity-heading");
  heading.append(node("h3", "Actividad"));
  const remove = node("button", "Quitar", "remove-activity");
  remove.type = "button";
  remove.addEventListener("click", () => { card.remove(); refreshActivityControls(); markChanged(); });
  heading.append(remove);
  card.append(heading);
  const field = (key, label, options) => collectionField("activity", id, key, label, options);
  card.append(field("category", "Tipo de actividad", { choices: [["", "Elegí una categoría · opcional"], ...ACTIVITY_CATEGORIES] }));
  card.append(field("name", "Actividad extracurricular", { placeholder: "Por ejemplo, club de robótica, fútbol o emprendimiento", maxLength: 200 }));
  const roleGrid = node("div", null, "field-grid");
  roleGrid.append(field("role", "Tu rol", { placeholder: "Qué hacés personalmente", maxLength: 240 }), field("organization", "Organización o proyecto · opcional", { placeholder: "Colegio, club o proyecto propio", maxLength: 200 }));
  card.append(roleGrid);
  card.append(field("duration", "Período o duración · opcional", { placeholder: "Por ejemplo, desde 2024; durante dos años", maxLength: 200 }));
  const timeGrid = node("div", null, "field-grid");
  timeGrid.append(field("hours_per_week", "Horas por semana · opcional", { type: "number", min: 0, max: 168, step: "any", placeholder: "Por ejemplo, 4" }), field("weeks_per_year", "Semanas por año · opcional", { type: "number", min: 1, max: 52, step: 1, placeholder: "Por ejemplo, 36" }));
  card.append(timeGrid);
  card.append(field("contribution", "Qué hiciste, lograste o aprendiste", { multiline: true, placeholder: "Contá una contribución concreta. También cuentan el trabajo y el cuidado familiar.", maxLength: 1000 }));
  $("activities").append(card);
  refreshActivityControls();
  return card;
}

function refreshCourseControls() {
  const cards = Array.from(document.querySelectorAll(".course-card"));
  cards.forEach((card, index) => { card.querySelector("h3").textContent = "Materia " + (index + 1); });
  $("add-course").disabled = cards.length >= MAX_COURSES;
  $("course-count").textContent = cards.length + " de " + MAX_COURSES + " espacios";
}

function addCourse() {
  if (document.querySelectorAll(".course-card").length >= MAX_COURSES) return;
  const id = ++state.courseId;
  const card = node("div", null, "course-card");
  const heading = node("div", null, "activity-heading");
  heading.append(node("h3", "Materia"));
  const remove = node("button", "Quitar", "remove-activity");
  remove.type = "button";
  remove.addEventListener("click", () => { card.remove(); refreshCourseControls(); markChanged(); });
  heading.append(remove);
  card.append(heading);
  const field = (key, label, options) => collectionField("course", id, key, label, options);
  card.append(field("name", "Nombre de la materia · opcional", { placeholder: "Por ejemplo, Mathematics", maxLength: 200 }));
  const gradeGrid = node("div", null, "field-grid");
  gradeGrid.append(field("grade", "Nota original", { choices: [["", "Elegí la nota"], ...["A", "B", "C", "D", "F"].map((grade) => [grade, grade])] }), field("credits", "Créditos · opcional", { type: "number", min: 0, max: 20, step: "any", placeholder: "1 si lo dejás vacío", help: "Si los indicás, deben ser mayores que 0." }));
  card.append(gradeGrid);
  $("courses").append(card);
  refreshCourseControls();
  return card;
}

function updateGradeFields() {
  const system = $("grade-system").value;
  const byCourse = system === "us_letters";
  $("grade-average-fields").hidden = byCourse;
  $("grade-average-fields").classList.toggle("single-field", system !== "original");
  $("grade-scale-field").hidden = system !== "original";
  $("grade-courses").hidden = !byCourse;
  $("grade-value-label").textContent = system === "gpa_4" ? "GPA informado por tu colegio · opcional" : "Promedio o calificación · opcional";
  $("grade-value").placeholder = system === "gpa_4" ? "Por ejemplo, 3,75" : system === "percent_100" ? "Por ejemplo, 92" : "Por ejemplo, 9,2";
  const guidance = {
    original: "Conservaremos tus notas en la escala que indiques. Para convertirlas a GPA hace falta conocer las equivalencias de tu colegio.",
    argentina_10: "Tu promedio se conserva sobre 10. No se transforma automáticamente a GPA: multiplicarlo por 0,4 no establece una equivalencia académica.",
    percent_100: "Tu promedio se conserva sobre 100. Esta escala puede usar criterios distintos según el colegio; no se aplica una conversión universal a GPA.",
    gpa_4: "Ingresá el GPA sobre 4,0 que ya figura en tu colegio. Se identifica como informado y no se vuelve a convertir.",
    us_letters: "Calcularemos un GPA orientativo con las notas y créditos de cada materia al preparar el análisis. Conservaremos también las notas A–F que ingreses.",
  };
  $("grade-guidance").textContent = guidance[system];
}

function markChanged() {
  updateWordCount();
  if (state.step === 7) updateReview();
  if (state.assessment) $("stale-notice").hidden = JSON.stringify(readPayload()) === state.preparedPayload;
}

function validateFields() {
  for (const input of form.querySelectorAll("input[type=number]")) {
    if (input.closest("#test-fields") && $("test-status").value !== "provided" && !state.importedTestScores) continue;
    if (input.closest("#grade-courses") && $("grade-system").value !== "us_letters") continue;
    if (!input.checkValidity()) {
      const panel = input.closest("[data-panel]");
      if (panel) setStep(Number(panel.dataset.panel), false);
      input.focus();
      input.reportValidity();
      return false;
    }
  }
  return true;
}

function setBusy(busy) {
  state.busy = busy;
  $("prepare-button").disabled = busy;
  $("finish-prepare").disabled = busy;
  $("evaluate-button").disabled = busy || !state.aiAvailable;
  $("validate-review-button").disabled = busy;
  $("save-draft").disabled = busy;
  $("load-draft").disabled = busy;
  $("draft-file").disabled = busy;
  form.setAttribute("aria-busy", String(busy));
}

function appendList(container, title, items) {
  if (!Array.isArray(items) || items.length === 0) return;
  if (title) container.append(node("h4", title));
  const list = node("ul");
  items.forEach((item) => list.append(node("li", asText(item))));
  container.append(list);
}

function renderEssay(assessment) {
  const box = $("essay-result");
  box.replaceChildren();
  const meta = assessment.essay_meta || {};
  const review = assessment.essay_evaluation;
  if (review) {
    if (typeof review.score_100 === "number" && Number.isFinite(review.score_100)) {
      box.append(node("p", "Calidad del essay según la rúbrica", "metric-label"));
      const score = node("div", Number(review.score_100).toLocaleString("es-AR", { maximumFractionDigits: 1 }), "score");
      score.append(node("span", " / 100"));
      box.append(score);
    } else box.append(node("span", "Lectura sin nota total", "pill"));
    if (review.score_reason) box.append(node("p", review.score_reason));
    if (review.summary) box.append(node("p", review.summary, "prose"));
    appendList(box, "Fortalezas", review.strengths);
    appendList(box, "Próximas revisiones", review.priorities);
    appendList(box, "Preguntas para profundizar", review.questions);
    if (Array.isArray(review.criteria) && review.criteria.length) {
      const criteria = node("div", null, "criteria-list");
      review.criteria.forEach((criterion) => {
        const row = node("div", null, "criterion");
        const title = node("div", null, "criterion-title");
        title.append(node("span", criterion.label || criterion.id), node("span", criterion.level === null || criterion.level === undefined ? "Sin evaluar" : "Nivel " + criterion.level));
        row.append(title);
        if (criterion.explanation) row.append(node("p", criterion.explanation));
        if (criterion.quote) row.append(node("blockquote", criterion.quote));
        criteria.append(row);
      });
      box.append(criteria);
    }
  } else {
    box.append(node("span", meta.has_text ? "Borrador preparado" : "Essay pendiente", "pill"));
    box.append(node("p", meta.has_text ? String(meta.word_count || 0) + " palabras" + (meta.max_words ? " · límite: " + meta.max_words : " · límite sin indicar") : "Podés revisar tu perfil ahora y agregar el texto cuando lo tengas."));
    box.append(node("p", "La preparación reúne el contexto y las referencias. Para obtener comentarios sobre la escritura, evaluá con IA o llevá el prompt al chat."));
    if (meta.has_text && !meta.has_prompt) box.append(node("p", "Agregá la consigna para evaluar si el texto responde a lo que se pide.", "check warning"));
    if (meta.within_limit === false) box.append(node("p", "El borrador supera el límite de palabras indicado.", "check warning"));
    const criteria = assessment.rubric && assessment.rubric.criteria;
    if (Array.isArray(criteria) && criteria.length) appendList(box, "Criterios de lectura", criteria.map((criterion) => (criterion.label || criterion.id) + (typeof criterion.weight === "number" ? " · peso " + criterion.weight + "%" : "")));
  }
}

function renderProfile(assessment) {
  const box = $("profile-result");
  box.replaceChildren();
  const profile = assessment.profile_summary || {};
  const evaluation = assessment.profile_evaluation;
  if (evaluation) {
    if (evaluation.summary) box.append(node("p", evaluation.summary, "prose"));
    appendList(box, "Fortalezas", evaluation.strengths);
    appendList(box, "Para desarrollar", evaluation.development_areas);
    appendList(box, "Información que falta", evaluation.missing_information);
  } else {
    const list = node("dl", null, "profile-pairs");
    addPair(list, "Universidad", profile.university_display || profile.university || "Por elegir");
    addPair(list, "Año de ingreso", profile.entry_year ? String(profile.entry_year) : "Por definir");
    addPair(list, "Área de interés", profile.intended_major || "Por definir");
    addPair(list, "Contexto educativo", [profile.country, profile.education_system].filter(Boolean).join(" · ") || "Sin completar");
    box.append(list);
  }
  renderAcademicSummary(assessment, box);
  renderActivitySummary(profile.activities, box);
  const checks = Array.isArray(assessment.checks) ? assessment.checks : [];
  if (checks.length) {
    box.append(node("h4", "Chequeos y contexto"));
    checks.forEach((check) => box.append(node("div", check.message || check.code, "check" + (check.status === "warning" ? " warning" : ""))));
  }
}

function renderAcademicSummary(assessment, container) {
  const summary = assessment.academic_summary || (assessment.profile_summary || {}).academic_summary;
  const grades = (assessment.profile_summary || {}).grades || {};
  const block = node("div", null, "academic-summary");
  block.append(node("h4", "Notas y GPA"));
  if (grades.value !== null && grades.value !== undefined && grades.value !== "") block.append(node("p", "Nota original: " + [asText(grades.value), asText(grades.scale)].filter(Boolean).join(" · ")));
  if (summary && typeof summary.value === "number" && Number.isFinite(summary.value)) {
    const label = summary.status === "reported" ? "GPA informado por tu colegio" : "GPA orientativo por materias";
    block.append(node("p", label, "metric-label"));
    block.append(node("p", summary.value.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " / 4,00", "gpa-value"));
    if (summary.course_count) block.append(node("p", summary.course_count + " materias incluidas"));
  }
  if (summary && summary.reason) block.append(node("p", summary.reason));
  else block.append(node("p", "Todavía no hay datos suficientes para informar un GPA."));
  if (summary && summary.source_url) {
    const source = link("Ver la referencia del método ↗", summary.source_url);
    if (source) block.append(source);
  }
  container.append(block);
}

function renderActivitySummary(activities, container) {
  if (!Array.isArray(activities) || activities.length === 0) return;
  const details = node("details", null, "activity-summary");
  details.append(node("summary", activities.length + " actividades extracurriculares compartidas"));
  const list = node("ol");
  activities.forEach((activity, index) => {
    const item = node("li");
    item.append(node("strong", activity.name || "Actividad " + (index + 1)));
    const category = ACTIVITY_CATEGORIES.find(([key]) => key === activity.category);
    const context = [category ? category[1] : "", activity.role, activity.organization, activity.duration].filter(Boolean).join(" · ");
    if (context) item.append(node("p", context));
    const dedication = [activity.hours_per_week !== null && activity.hours_per_week !== undefined ? activity.hours_per_week + " h por semana" : "", activity.weeks_per_year ? activity.weeks_per_year + " semanas por año" : ""].filter(Boolean).join(" · ");
    if (dedication) item.append(node("p", dedication));
    if (activity.contribution) item.append(node("p", activity.contribution));
    list.append(item);
  });
  details.append(list);
  container.append(details);
}

function renderStatistics(assessment) {
  const box = $("statistics-result");
  box.replaceChildren();
  const statistics = Array.isArray(assessment.reference_statistics) ? assessment.reference_statistics : [];
  const groupLabels = { all: "Todos los postulantes", international: "Postulantes internacionales", domestic: "Ciudadanos de EE. UU. y residentes permanentes", us_citizen_or_permanent_resident: "Ciudadanos de EE. UU. y residentes permanentes" };
  if (!statistics.length) box.append(node("p", "No hay una estadística verificada disponible en esta versión para la universidad y el tipo de ingreso elegidos."));
  statistics.forEach((statistic) => {
    const block = node("div", null, "stat-block");
    block.append(node("p", groupLabels[statistic.applicant_group] || statistic.applicant_group || "Grupo de referencia", "metric-label"));
    const applicants = Number(statistic.applicants);
    const admitted = Number(statistic.admitted);
    if (Number.isFinite(applicants) && applicants > 0 && Number.isFinite(admitted) && admitted >= 0 && admitted <= applicants) {
      const percentage = (admitted / applicants * 100).toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      block.append(node("p", percentage + " %", "stat-value"));
      block.append(node("p", admitted.toLocaleString("es-AR") + " admitidos de " + applicants.toLocaleString("es-AR") + " postulantes."));
    }
    const cycle = asText(statistic.cycle || statistic.cohort).replace(/^Class\s+of\s+(\d{4})$/i, "Clase de $1");
    const label = [cycle, statistic.as_of ? "Publicado al " + statistic.as_of : ""].filter(Boolean).join(" · ");
    if (label) block.append(node("p", label));
    if (statistic.note) block.append(node("p", statistic.note));
    const source = link("Consultar fuente oficial ↗", statistic.source_url);
    if (source) block.append(source);
    box.append(block);
  });
  const personal = node("div", null, "personal-probability");
  personal.append(node("h4", "Probabilidad individual: sin estimar"));
  personal.append(node("p", (assessment.personal_probability || {}).reason || "Estas tasas describen grupos históricos. El corpus disponible no permite calcular una probabilidad individual validada."));
  box.append(personal);
}

function renderReferences(assessment) {
  const box = $("references");
  box.replaceChildren();
  const references = Array.isArray(assessment.references) ? assessment.references : [];
  if (!references.length) { box.append(node("p", "Todavía no hay referencias pertinentes para esta selección.", "muted")); return; }
  references.forEach((reference) => {
    const card = node("article", null, "reference-card");
    card.append(node("p", [reference.institution, reference.author].filter(Boolean).join(" · "), "reference-meta"));
    const provenanceLabels = {
      official_admissions_selection: "Selección de admisiones",
      student_account_institutional_host: "Relato de estudiante en sitio institucional",
      sponsored_publisher_collection: "Colección patrocinada; admisión atribuida por el editor",
    };
    card.append(node("p", provenanceLabels[reference.provenance] || "Procedencia sin clasificar", "reference-provenance"));
    card.append(node("h4", reference.title || "Essay de referencia"));
    if (reference.match_basis === "related_function_not_identical_prompt") card.append(node("p", "Función relacionada; consigna distinta", "reference-match"));
    if (reference.strength) card.append(node("p", reference.strength));
    if (reference.limitation) card.append(node("p", "Al usarlo como referencia: " + reference.limitation, "reference-limit"));
    const source = link("Leer el original ↗", reference.source_url);
    if (source) card.append(source);
    box.append(card);
  });
}

function renderAssessment(assessment, payloadString) {
  state.assessment = assessment;
  state.preparedPayload = payloadString;
  const isAI = assessment.evaluation_mode === "ai";
  const isChat = assessment.evaluation_mode === "chat";
  $("result-mode").textContent = isChat ? "REVISIÓN DEL CHAT VALIDADA" : isAI ? "EVALUACIÓN CON IA" : "ANÁLISIS PREPARADO";
  $("results-title").textContent = isAI || isChat ? "Una lectura para tu próxima versión." : "Una base para avanzar.";
  $("results-description").textContent = isChat ? "Formato y citas verificados localmente. La nota se calcula con la rúbrica." : isAI ? "Comentarios para orientar tu revisión, con evidencia del texto y límites explícitos." : "Referencias, chequeos y prompt listos para revisar con IA o seguir trabajando en el chat.";
  renderEssay(assessment);
  renderProfile(assessment);
  renderStatistics(assessment);
  renderReferences(assessment);
  $("prompt-output").value = assessment.evaluation_prompt || "";
  $("copy-prompt").disabled = !assessment.evaluation_prompt;
  $("results").hidden = false;
  $("stale-notice").hidden = JSON.stringify(readPayload()) === payloadString;
  if (state.step === 7) updateReview();
  $("results").scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  $("results-title").focus({ preventScroll: true });
}

async function submitAssessment(useAI) {
  if (state.busy || !validateFields()) return;
  if (useAI && !state.aiAvailable) { showNotice("La IA no está configurada. Podés preparar el análisis y copiar el prompt.", "error"); return; }
  const payloadString = JSON.stringify(readPayload());
  if (new TextEncoder().encode(payloadString).length > 200000) { showNotice("El formulario supera 200 KB. Acortá el texto o el contexto antes de continuar.", "error"); return; }
  setBusy(true);
  showNotice(useAI ? "Leyendo tu perfil y tu essay con IA. Puede tardar un momento…" : "Preparando referencias y contexto…", "busy");
  try {
    const response = await fetch(useAI ? "/api/evaluate" : "/api/prepare", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: payloadString });
    const result = await response.json();
    if (!response.ok) {
      const error = result.error || {};
      throw new Error([error.message || "No se pudo completar la solicitud.", ...(Array.isArray(error.details) ? error.details : [])].join("\n"));
    }
    renderAssessment(result, payloadString);
    showNotice(useAI ? "Evaluación lista. Revisá las prioridades de mejora y sus evidencias." : "Análisis preparado. Podés copiar el prompt o descargar tu informe.");
  } catch (error) {
    showNotice(error instanceof SyntaxError ? "El servidor no devolvió una respuesta válida. Verificá que siga en ejecución." : error.message || "No se pudo conectar con el servidor local.", "error");
  } finally { setBusy(false); }
}

async function loadConfig() {
  try {
    const response = await fetch("/api/config", { cache: "no-store", credentials: "same-origin" });
    if (!response.ok) throw new Error("config");
    const config = await response.json();
    state.aiAvailable = config.ai_available === true;
    $("ai-status").textContent = state.aiAvailable ? "IA disponible. Se envían tus datos al proveedor solo cuando elegís evaluar." : "Modo local disponible. Configurá OPENAI_API_KEY y OPENAI_MODEL en el servidor para evaluar con IA, o usá el prompt en el chat.";
  } catch (_) {
    $("ai-status").textContent = "No se pudo comprobar la IA. Verificá que el servidor local esté en ejecución.";
  }
  setBusy(state.busy);
}

function parseChatReview(text) {
  let content = text.trim();
  if (!content) throw new Error("Pegá primero la revisión JSON del chat.");
  if (content.startsWith("```")) {
    const envelope = /^```(?:json)?[ \t]*\r?\n([\s\S]*?)\r?\n```[ \t]*$/i.exec(content);
    if (!envelope) throw new Error("Pegá un único objeto JSON, sin texto alrededor. También se admite un solo bloque de código JSON.");
    content = envelope[1];
  }
  let review;
  try { review = JSON.parse(content); }
  catch (_) { throw new Error("La revisión no es JSON válido. Copiá el objeto completo que devuelve el chat, sin explicaciones adicionales."); }
  if (!review || typeof review !== "object" || Array.isArray(review)) throw new Error("La revisión debe ser un objeto JSON con essay_evaluation y profile_evaluation.");
  return review;
}

async function validateChatReview() {
  if (state.busy || !validateFields()) return;
  let review;
  try { review = parseChatReview($("chat-review-input").value); }
  catch (error) { showNotice(error.message, "error"); return; }
  const payload = readPayload();
  const payloadString = JSON.stringify(payload);
  const body = JSON.stringify({ payload, review });
  if (new TextEncoder().encode(body).length > 200000) { showNotice("El formulario y la revisión juntos superan 200 KB. Reducí su tamaño antes de validar.", "error"); return; }
  const changed = state.assessment && payloadString !== state.preparedPayload;
  setBusy(true);
  showNotice(changed ? "El formulario cambió. Validando las citas contra el essay actual…" : "Validando formato, criterios y citas de la revisión…", "busy");
  try {
    const response = await fetch("/api/validate-review", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body });
    const result = await response.json();
    if (!response.ok) {
      const error = result.error || {};
      throw new Error([error.message || "No se pudo validar la revisión.", ...(Array.isArray(error.details) ? error.details : [])].join("\n"));
    }
    renderAssessment(result, payloadString);
    showNotice("Revisión incorporada. Formato y citas validados; nota calculada localmente.");
  } catch (error) {
    showNotice(error instanceof SyntaxError ? "El servidor no devolvió una respuesta válida." : error.message || "No se pudo conectar con el servidor local.", "error");
  } finally { setBusy(false); }
}

function extractDraftPayload(value) {
  const isObject = (item) => item !== null && typeof item === "object" && !Array.isArray(item);
  if (!isObject(value)) throw new Error("El archivo debe contener un objeto JSON de borrador o informe.");
  let payload;
  if (Object.prototype.hasOwnProperty.call(value, "format")) {
    if (value.format !== "admissions-agent-draft" || value.version !== 1) throw new Error("Este formato o versión de borrador no es compatible.");
    payload = value.payload;
  } else if (Object.prototype.hasOwnProperty.call(value, "input")) payload = value.input;
  else payload = value;
  if (!isObject(payload) || (!Object.prototype.hasOwnProperty.call(payload, "profile") && !Object.prototype.hasOwnProperty.call(payload, "essay"))) throw new Error("El archivo no contiene un perfil o essay para recuperar.");
  return payload;
}

function downloadJson(value, filename) {
  const blob = new Blob([JSON.stringify(value, null, 2)], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const download = node("a");
  download.href = url;
  download.download = filename;
  document.body.append(download);
  download.click();
  download.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function prepareDraftPayload(payload) {
  const body = JSON.stringify(payload);
  if (new TextEncoder().encode(body).length > 200000) throw new Error("El contenido del borrador supera el límite de 200 KB.");
  const response = await fetch("/api/prepare", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body });
  const prepared = await response.json();
  if (!response.ok) {
    const error = prepared.error || {};
    throw new Error([error.message || "El borrador no se pudo validar.", ...(Array.isArray(error.details) ? error.details : [])].join("\n"));
  }
  if (!prepared.input || !prepared.input.profile || !prepared.input.essay) throw new Error("El servidor no devolvió un formulario válido.");
  return prepared;
}

async function saveDraft() {
  if (state.busy || !validateFields()) return;
  const payload = readPayload();
  setBusy(true);
  showNotice("Comprobando el borrador antes de guardarlo…", "busy");
  try {
    const prepared = await prepareDraftPayload(payload);
    const draft = { format: "admissions-agent-draft", version: 1, payload: prepared.input };
    if (new TextEncoder().encode(JSON.stringify(draft, null, 2)).length > 200000) throw new Error("El borrador supera 200 KB. Acortá el texto o el contexto para poder guardarlo y volver a cargarlo.");
    downloadJson(draft, "admissions-borrador-" + new Date().toISOString().slice(0, 10) + ".json");
    showNotice("Borrador descargado. El archivo contiene tu perfil y tu essay; guardalo donde quieras conservarlos.");
  } catch (error) {
    showNotice(error.message || "No se pudo validar el borrador para guardarlo. Verificá que el servidor local siga abierto.", "error");
  } finally { setBusy(false); }
}

function applyPayload(payload) {
  const profile = payload.profile;
  const essay = payload.essay;
  const set = (id, value) => { $(id).value = value === null || value === undefined ? "" : String(value); };
  const setSelect = (id, value, label) => {
    const select = $(id);
    const text = value === null || value === undefined ? "" : String(value);
    if (!Array.from(select.options).some((option) => option.value === text)) {
      const option = node("option", label || text);
      option.value = text;
      select.append(option);
    }
    select.value = text;
  };
  const university = profile.university;
  const universityExists = Array.from($("university").options).some((option) => option.value === university && option.value !== "other");
  set("university", universityExists ? university : "other");
  set("other-university", universityExists ? "" : university);
  $("other-university-field").hidden = universityExists;
  set("entry-year", profile.entry_year);
  setSelect("entry-type", profile.entry_type);
  set("applicant-group", profile.applicant_group === "domestic" ? "us_citizen_or_permanent_resident" : profile.applicant_group);
  for (const [field, id] of [["country", "country"], ["education_system", "education-system"], ["intended_major", "intended-major"], ["course_rigor", "course-rigor"], ["context", "context"]]) set(id, profile[field]);
  setSelect("financial-aid", profile.financial_aid || "unknown", "Información guardada: " + profile.financial_aid);
  const grades = profile.grades;
  set("grade-system", grades.system || "original");
  set("grade-value", grades.value);
  set("grade-scale", grades.scale);
  state.importedGradeScale = grades.scale === undefined ? null : grades.scale;
  $("courses").replaceChildren();
  (grades.courses || []).forEach((course) => {
    const card = addCourse();
    ["name", "grade", "credits"].forEach((key) => { card.querySelector('[data-course-field="' + key + '"]').value = course[key] === null || course[key] === undefined ? "" : String(course[key]); });
  });
  if (!$("courses").children.length) addCourse();
  updateGradeFields();
  const tests = profile.tests;
  setSelect("test-status", tests.status);
  for (const [field, id] of [["sat_total", "sat-total"], ["sat_math", "sat-math"], ["sat_reading", "sat-reading"], ["act", "act"]]) set(id, tests[field]);
  state.importedTestScores = tests.status !== "provided" && [tests.sat_total, tests.sat_math, tests.sat_reading, tests.act].some((value) => value !== null && value !== undefined);
  $("test-fields").hidden = tests.status !== "provided" && !state.importedTestScores;
  $("activities").replaceChildren();
  profile.activities.forEach((activity) => {
    const card = addActivity();
    ["name", "role", "duration", "contribution", "category", "organization", "hours_per_week", "weeks_per_year"].forEach((key) => {
      card.querySelector('[data-activity-field="' + key + '"]').value = activity[key] === null || activity[key] === undefined ? "" : String(activity[key]);
    });
  });
  if (!$("activities").children.length) addActivity();
  setSelect("essay-kind", essay.kind);
  set("essay-prompt", essay.prompt);
  set("essay-text", essay.text);
  set("max-words", essay.max_words);
  $("chat-review-input").value = "";
  updateWordCount();
  if (state.step === 7) updateReview();
}

async function loadDraftFile(file) {
  if (state.busy || !file) return;
  if (file.size > 200000) { showNotice("El archivo supera el límite de 200 KB.", "error"); return; }
  setBusy(true);
  showNotice("Comprobando el borrador en el servidor local…", "busy");
  try {
    let parsed;
    try { parsed = JSON.parse(await file.text()); }
    catch (_) { throw new Error("No se pudo leer un JSON válido. El formulario actual se conserva."); }
    const payload = extractDraftPayload(parsed);
    const prepared = await prepareDraftPayload(payload);
    applyPayload(prepared.input);
    renderAssessment(prepared, JSON.stringify(readPayload()));
    showNotice("Borrador recuperado. El informe se preparó de nuevo con tus datos; ya podés seguir editando.");
  } catch (error) {
    showNotice((error.message || "No se pudo recuperar el borrador.") + "\nSi la validación falló, el formulario actual no se modificó.", "error");
  } finally { setBusy(false); }
}

$("university").addEventListener("change", () => { $("other-university-field").hidden = $("university").value !== "other"; });
$("test-status").addEventListener("change", () => { state.importedTestScores = false; $("test-fields").hidden = $("test-status").value !== "provided"; });
$("grade-system").addEventListener("change", () => { state.importedGradeScale = null; updateGradeFields(); });
$("save-draft").addEventListener("click", saveDraft);
$("load-draft").addEventListener("click", () => { if (!state.busy) $("draft-file").click(); });
$("draft-file").addEventListener("change", async () => {
  const file = $("draft-file").files[0];
  $("draft-file").value = "";
  await loadDraftFile(file);
});
stepButtons.forEach((button) => button.addEventListener("click", () => setStep(Number(button.dataset.step))));
$("previous-step").addEventListener("click", () => setStep(state.step - 1));
$("next-step").addEventListener("click", () => setStep(state.step + 1));
$("add-activity").addEventListener("click", () => { addActivity(); markChanged(); });
$("add-course").addEventListener("click", () => { addCourse(); markChanged(); });
form.addEventListener("input", markChanged);
form.addEventListener("change", markChanged);
form.addEventListener("submit", (event) => { event.preventDefault(); submitAssessment(false); });
$("prepare-button").addEventListener("click", () => submitAssessment(false));
$("evaluate-button").addEventListener("click", () => submitAssessment(true));
$("validate-review-button").addEventListener("click", validateChatReview);
$("copy-prompt").addEventListener("click", async () => {
  if (!state.assessment) return;
  const prompt = state.assessment.evaluation_prompt || "";
  try {
    if (!navigator.clipboard) throw new Error("Clipboard unavailable");
    await navigator.clipboard.writeText(prompt);
    showNotice("Prompt copiado. Ya podés pegarlo en el chat.");
  } catch (_) {
    document.querySelector(".prompt-details").open = true;
    $("prompt-output").focus();
    $("prompt-output").select();
    showNotice("Seleccionamos el prompt. Usá Ctrl+C o Cmd+C para copiarlo.");
  }
});
$("download-report").addEventListener("click", () => {
  if (!state.assessment) return;
  const blob = new Blob([JSON.stringify(state.assessment, null, 2)], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const download = node("a");
  download.href = url;
  download.download = "admissions-informe-" + new Date().toISOString().slice(0, 10) + ".json";
  document.body.append(download);
  download.click();
  download.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showNotice("Descarga iniciada. El informe incluye el perfil y el texto que compartiste.");
});
populateEntryYears();
addActivity();
addCourse();
updateGradeFields();
setStep(0, false);
updateWordCount();
loadConfig();
