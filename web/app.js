"use strict";

const $ = (id) => document.getElementById(id);
const state = { step: 0, busy: false, aiAvailable: false, assessment: null, preparedPayload: "", activityId: 0 };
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

function readPayload() {
  const testStatus = $("test-status").value;
  const scores = testStatus === "provided";
  return {
    profile: {
      university: $("university").value === "other" ? textValue("other-university") : $("university").value,
      entry_year: numberValue("entry-year"),
      entry_type: $("entry-type").value,
      applicant_group: $("applicant-group").value,
      country: textValue("country"),
      education_system: textValue("education-system"),
      intended_major: textValue("intended-major"),
      grades: { value: textValue("grade-value"), scale: textValue("grade-scale") },
      course_rigor: textValue("course-rigor"),
      tests: { status: testStatus, sat_total: scores ? numberValue("sat-total") : null, sat_math: scores ? numberValue("sat-math") : null, sat_reading: scores ? numberValue("sat-reading") : null, act: scores ? numberValue("act") : null },
      activities: Array.from(document.querySelectorAll(".activity-card")).map((card) => {
        const activity = {};
        ["name", "role", "duration", "contribution"].forEach((key) => { activity[key] = card.querySelector('[data-activity-field="' + key + '"]').value.trim(); });
        return activity;
      }).filter((activity) => Object.values(activity).some(Boolean)),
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
  addPair(list, "Ingreso", [profile.entry_year, profile.entry_type === "transfer" ? "Transfer" : "First-year"].filter(Boolean).join(" · "));
  addPair(list, "Área de interés", profile.intended_major || "Por definir");
  addPair(list, "Estudios", [profile.country, profile.education_system].filter(Boolean).join(" · ") || "Sin datos por ahora");
  addPair(list, "Exámenes", profile.tests.status === "provided" ? [profile.tests.sat_total ? "SAT " + profile.tests.sat_total : "", profile.tests.act ? "ACT " + profile.tests.act : ""].filter(Boolean).join(" · ") || "Solo secciones / puntajes pendientes" : "Sin puntajes en el informe");
  addPair(list, "Actividades", String(profile.activities.length) + " compartidas");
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

function addActivity() {
  if (document.querySelectorAll(".activity-card").length >= 3) return;
  const id = ++state.activityId;
  const card = node("div", null, "activity-card");
  const heading = node("div", null, "activity-heading");
  heading.append(node("h3", "Actividad o responsabilidad"));
  const remove = node("button", "Quitar", "remove-activity");
  remove.type = "button";
  remove.addEventListener("click", () => { card.remove(); $("add-activity").disabled = false; markChanged(); });
  heading.append(remove);
  card.append(heading);
  const fields = [
    ["name", "Actividad", "Por ejemplo, trabajo, club de ciencias o cuidado familiar", 200],
    ["role", "Tu rol", "Qué hacés personalmente", 240],
    ["duration", "Dedicación y tiempo", "Por ejemplo, 4 horas por semana durante 2 años", 200],
    ["contribution", "Contribución o aprendizaje", "Un ejemplo concreto de tu trabajo, impacto o aprendizaje", 1000],
  ];
  fields.forEach(([key, label, placeholder, limit]) => {
    const field = node("div", null, "field");
    const inputId = "activity-" + id + "-" + key;
    const fieldLabel = node("label", label);
    fieldLabel.htmlFor = inputId;
    const input = node(key === "contribution" ? "textarea" : "input");
    input.id = inputId;
    input.dataset.activityField = key;
    input.placeholder = placeholder;
    input.maxLength = limit;
    if (key === "contribution") input.rows = 3;
    field.append(fieldLabel, input);
    card.append(field);
  });
  $("activities").append(card);
  $("add-activity").disabled = document.querySelectorAll(".activity-card").length >= 3;
}

function markChanged() {
  updateWordCount();
  if (state.step === 7) updateReview();
  if (state.assessment) $("stale-notice").hidden = JSON.stringify(readPayload()) === state.preparedPayload;
}

function validateFields() {
  for (const input of form.querySelectorAll("input[type=number]")) {
    if (input.closest("#test-fields") && $("test-status").value !== "provided") continue;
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
    addPair(list, "Área de interés", profile.intended_major || "Por definir");
    addPair(list, "Contexto educativo", [profile.country, profile.education_system].filter(Boolean).join(" · ") || "Sin completar");
    box.append(list);
  }
  const checks = Array.isArray(assessment.checks) ? assessment.checks : [];
  if (checks.length) {
    box.append(node("h4", "Chequeos y contexto"));
    checks.forEach((check) => box.append(node("div", check.message || check.code, "check" + (check.status === "warning" ? " warning" : ""))));
  }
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
    const label = [statistic.cycle || statistic.cohort, statistic.as_of ? "Publicado al " + statistic.as_of : ""].filter(Boolean).join(" · ");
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

$("university").addEventListener("change", () => { $("other-university-field").hidden = $("university").value !== "other"; });
$("test-status").addEventListener("change", () => { $("test-fields").hidden = $("test-status").value !== "provided"; });
stepButtons.forEach((button) => button.addEventListener("click", () => setStep(Number(button.dataset.step))));
$("previous-step").addEventListener("click", () => setStep(state.step - 1));
$("next-step").addEventListener("click", () => setStep(state.step + 1));
$("add-activity").addEventListener("click", () => { addActivity(); markChanged(); });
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
addActivity();
setStep(0, false);
updateWordCount();
loadConfig();
