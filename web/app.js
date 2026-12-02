"use strict";

const $ = (id) => document.getElementById(id);
const state = { step: 0, busy: false, activeOperation: "", aiAvailable: false, assessment: null, preparedPayload: "", promptCopied: false, activityId: 0, courseId: 0, importedTestScores: false, importedGradeScale: null };
const MAX_ACTIVITIES = 10;
const MAX_COURSES = 50;
const GRADE_SCALES = { argentina_10: "Out of 10", percent_100: "0 to 100", gpa_4: "0 to 4", us_letters: "A=4, B=3, C=2, D=1, F=0" };
const ACTIVITY_CATEGORIES = [
  ["science_technology", "Science and technology"], ["research", "Research"],
  ["arts", "Arts and culture"], ["sports", "Sports"], ["volunteering", "Volunteering"],
  ["leadership", "Leadership and involvement"], ["entrepreneurship", "Entrepreneurship"],
  ["work", "Work"], ["family", "Family responsibilities"], ["other", "Other activity"],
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
  notice.setAttribute("role", type === "error" ? "alert" : "status");
  if (message && type === "error") {
    notice.scrollIntoView({ behavior: "auto", block: "center" });
    notice.focus({ preventScroll: true });
  }
}

function scrollToElement(element) {
  element.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
}

function setChatStatus(message, isError = false) {
  const status = $("chat-review-status");
  status.textContent = message;
  status.classList.toggle("error", isError);
  status.setAttribute("role", isError ? "alert" : "status");
  $("chat-review-input").setAttribute("aria-invalid", String(isError));
  if (isError) $("chat-review-input").focus();
}

function updateReviewMethod() {
  const title = state.aiAvailable ? "Get AI review" : "Continue with ChatGPT";
  $("review-method-title").textContent = title;
  $("review-method-description").textContent = state.aiAvailable
    ? "Your profile and essay will be sent to the configured AI provider. Your feedback will appear here when the review finishes."
    : "We'll prepare a review request with your details. Copy it into ChatGPT, then paste its reply back here to see your feedback.";
  $("review-method-note").textContent = state.aiAvailable
    ? "This uses the server's API configuration. You can also follow the guided ChatGPT steps below."
    : "No API key needed. The next screen walks you through all three steps.";
  $("chat-alternative").hidden = !state.aiAvailable;
  $("finish-prepare").textContent = state.busy && state.activeOperation === "ai" ? "Reviewing…" : state.busy && state.activeOperation === "prepare" ? "Preparing request…" : title + " →";
  $("validate-review-button").textContent = state.busy && state.activeOperation === "import" ? "Checking feedback…" : "Show my feedback";
}

function isAssessmentCurrent() {
  return !!state.assessment && JSON.stringify(readPayload()) === state.preparedPayload;
}

function syncResultFreshness() {
  const changed = !!state.assessment && !isAssessmentCurrent();
  const wasChanged = $("results").dataset.stale === "true";
  $("results").dataset.stale = String(changed);
  $("stale-notice").hidden = !changed;
  $("copy-prompt").disabled = state.busy || changed || !state.assessment?.evaluation_prompt;
  $("validate-review-button").disabled = state.busy || changed || !state.assessment;
  $("prompt-output").disabled = changed;
  if (changed) {
    state.promptCopied = false;
    $("copy-prompt").textContent = "Copy review request";
    $("copy-status").textContent = "Update the request above before copying it.";
    setChatStatus("Update your review request and get a new reply before continuing.");
  } else if (wasChanged) {
    $("copy-status").textContent = "Start here.";
    setChatStatus("Your feedback will appear on this page.");
  }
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
  addGroup("This year onward", current, 2100);
  addGroup("Previous years", 2000, current - 1);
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
  $("word-count").textContent = count.toLocaleString("en-US") + (limit ? " / " + limit.toLocaleString("en-US") : "") + " words";
  $("word-count").classList.toggle("over-limit", !!limit && count > limit);
}

function addPair(container, label, value) {
  const pair = node("div");
  pair.append(node("dt", label), node("dd", value || "Not provided"));
  container.append(pair);
}

function updateReview() {
  const payload = readPayload();
  const profile = payload.profile;
  const list = $("review-summary");
  list.replaceChildren();
  addPair(list, "University", profile.university || "Not selected yet");
  addPair(list, "Entry", [profile.entry_year, { first_year: "First-year", transfer: "Transfer", unknown: "Type not set" }[profile.entry_type]].filter(Boolean).join(" · "));
  addPair(list, "Area of interest", profile.intended_major || "Not set");
  addPair(list, "Education", [profile.country, profile.education_system].filter(Boolean).join(" · ") || "No details yet");
  const grades = profile.grades;
  addPair(list, "Grades", grades.system === "us_letters" ? grades.courses.length + " courses with A–F grades" : [grades.value, grades.scale].filter(Boolean).join(" · ") || "Not provided");
  const currentAcademicSummary = state.assessment && JSON.stringify(payload) === state.preparedPayload ? state.assessment.academic_summary : null;
  if (currentAcademicSummary && typeof currentAcademicSummary.value === "number") {
    addPair(list, currentAcademicSummary.status === "reported" ? "Reported GPA" : "Illustrative GPA", currentAcademicSummary.value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " / 4.00");
  } else if (grades.system === "us_letters") addPair(list, "Illustrative GPA", "Calculated when you prepare the review");
  else if (grades.system === "gpa_4") addPair(list, "Reported GPA", grades.value || "Not provided");
  else if (grades.value) addPair(list, "GPA", "Original scale preserved; a valid equivalence is needed");
  addPair(list, "Tests", profile.tests.status === "provided" || state.importedTestScores ? [profile.tests.sat_total ? "SAT " + profile.tests.sat_total : "", profile.tests.act ? "ACT " + profile.tests.act : ""].filter(Boolean).join(" · ") || "Section scores only / scores pending" : "No scores in the report");
  addPair(list, "Extracurriculars", String(profile.activities.length) + " activities shared");
  addPair(list, "Essay", payload.essay.text.trim() ? wordCount(payload.essay.text) + " words" + (payload.essay.prompt ? " · prompt included" : " · prompt missing") : "You can add it later");
  updateReadiness(payload);
}

function updateReadiness(payload) {
  const box = $("review-readiness");
  box.replaceChildren();
  const hint = (message, label, step) => {
    const line = node("p", message + " ");
    const button = node("button", label, "button button-text");
    button.type = "button";
    button.addEventListener("click", () => setStep(step));
    line.append(button);
    box.append(line);
  };
  if (!payload.essay.text.trim()) hint("No essay yet? You can get a profile review now and add your essay later.", "Add an essay", 6);
  else if (!payload.essay.prompt) hint("You can get writing feedback now. An overall essay score also requires the exact prompt.", "Add the prompt", 6);
  if (payload.essay.text.trim() && payload.essay.kind === "other") hint("Choose an essay type to use a matching scoring rubric.", "Choose essay type", 6);
  if (payload.essay.max_words && wordCount(payload.essay.text) > payload.essay.max_words) hint("Your essay is over the word limit. The review can help you decide what to shorten.", "Edit essay", 6);
  if (!payload.profile.university) hint("Choose a university for more relevant application context, or continue without one.", "Choose university", 0);
}

function setStep(step, focus = true) {
  state.step = Math.max(0, Math.min(7, step));
  panels.forEach((panel, index) => { panel.hidden = index !== state.step; });
  stepButtons.forEach((button, index) => {
    button.classList.toggle("active", index === state.step);
    if (index === state.step) { button.setAttribute("aria-current", "step"); button.classList.add("visited"); }
    else button.removeAttribute("aria-current");
  });
  $("previous-step").disabled = state.busy || state.step === 0;
  $("next-step").hidden = state.step === 7;
  $("finish-prepare").hidden = state.step !== 7;
  $("step-counter").textContent = (state.step + 1) + " of 8";
  document.querySelector(".note-index").textContent = String(state.step + 1).padStart(2, "0") + " / 08";
  if (state.step === 7) updateReview();
  if (focus) {
    scrollToElement(panels[state.step]);
    $("heading-" + state.step).focus({ preventScroll: true });
  }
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
  cards.forEach((card, index) => { card.querySelector("h3").textContent = "Activity " + (index + 1); });
  $("add-activity").disabled = cards.length >= MAX_ACTIVITIES;
  $("activity-count").textContent = cards.length + " of " + MAX_ACTIVITIES + " slots";
}

function addActivity() {
  if (document.querySelectorAll(".activity-card").length >= MAX_ACTIVITIES) return;
  const id = ++state.activityId;
  const card = node("div", null, "activity-card");
  const heading = node("div", null, "activity-heading");
  heading.append(node("h3", "Activity"));
  const remove = node("button", "Remove", "remove-activity");
  remove.type = "button";
  remove.addEventListener("click", () => { card.remove(); refreshActivityControls(); markChanged(); });
  heading.append(remove);
  card.append(heading);
  const field = (key, label, options) => collectionField("activity", id, key, label, options);
  card.append(field("category", "Activity type", { choices: [["", "Choose a category · optional"], ...ACTIVITY_CATEGORIES] }));
  card.append(field("name", "Extracurricular activity", { placeholder: "For example, robotics club, soccer, or a business", maxLength: 200 }));
  const roleGrid = node("div", null, "field-grid");
  roleGrid.append(field("role", "Your role", { placeholder: "What you do personally", maxLength: 240 }), field("organization", "Organization or project · optional", { placeholder: "School, club, or your own project", maxLength: 200 }));
  card.append(roleGrid);
  card.append(field("duration", "Time period or duration · optional", { placeholder: "For example, since 2024; for two years", maxLength: 200 }));
  const timeGrid = node("div", null, "field-grid");
  timeGrid.append(field("hours_per_week", "Hours per week · optional", { type: "number", min: 0, max: 168, step: "any", placeholder: "For example, 4" }), field("weeks_per_year", "Weeks per year · optional", { type: "number", min: 1, max: 52, step: 1, placeholder: "For example, 36" }));
  card.append(timeGrid);
  card.append(field("contribution", "What you did, achieved, or learned", { multiline: true, placeholder: "Describe a specific contribution. Work and family care count too.", maxLength: 1000 }));
  $("activities").append(card);
  refreshActivityControls();
  return card;
}

function refreshCourseControls() {
  const cards = Array.from(document.querySelectorAll(".course-card"));
  cards.forEach((card, index) => { card.querySelector("h3").textContent = "Course " + (index + 1); });
  $("add-course").disabled = cards.length >= MAX_COURSES;
  $("course-count").textContent = cards.length + " of " + MAX_COURSES + " slots";
}

function addCourse() {
  if (document.querySelectorAll(".course-card").length >= MAX_COURSES) return;
  const id = ++state.courseId;
  const card = node("div", null, "course-card");
  const heading = node("div", null, "activity-heading");
  heading.append(node("h3", "Course"));
  const remove = node("button", "Remove", "remove-activity");
  remove.type = "button";
  remove.addEventListener("click", () => { card.remove(); refreshCourseControls(); markChanged(); });
  heading.append(remove);
  card.append(heading);
  const field = (key, label, options) => collectionField("course", id, key, label, options);
  card.append(field("name", "Course name · optional", { placeholder: "For example, Mathematics", maxLength: 200 }));
  const gradeGrid = node("div", null, "field-grid");
  gradeGrid.append(field("grade", "Original grade", { choices: [["", "Choose a grade"], ...["A", "B", "C", "D", "F"].map((grade) => [grade, grade])] }), field("credits", "Credits · optional", { type: "number", min: 0, max: 20, step: "any", placeholder: "1 if left blank", help: "If provided, credits must be greater than 0." }));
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
  $("grade-value-label").textContent = system === "gpa_4" ? "School-reported GPA · optional" : "Average or grade · optional";
  $("grade-value").placeholder = system === "gpa_4" ? "For example, 3.75" : system === "percent_100" ? "For example, 92" : "For example, 9.2";
  const guidance = {
    original: "Your grades will stay on the scale you provide. Converting them to GPA requires your school's grade equivalences.",
    argentina_10: "Your average stays on its 10-point scale. Multiplying it by 0.4 does not establish an academic GPA equivalence.",
    percent_100: "Your average stays on its 100-point scale. Schools may use different criteria, so no universal GPA conversion is applied.",
    gpa_4: "Enter the GPA on a 4.0 scale already reported by your school. It is labeled as reported and is not converted again.",
    us_letters: "An illustrative GPA will be calculated from your course grades and credits when you prepare the review. Your original A–F grades are also preserved.",
  };
  $("grade-guidance").textContent = guidance[system];
}

function markChanged() {
  updateWordCount();
  if (state.step === 7) updateReview();
  syncResultFreshness();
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
  for (const id of ["prepare-button", "finish-prepare", "save-draft", "load-draft", "draft-file", "chat-alternative", "refresh-request", "recover-with-chat", "next-step", "edit-application", "revise-application"]) $(id).disabled = busy;
  $("previous-step").disabled = busy || state.step === 0;
  stepButtons.forEach((button) => { button.disabled = busy; });
  form.setAttribute("aria-busy", String(busy));
  $("chat-workflow").setAttribute("aria-busy", String(busy));
  updateReviewMethod();
  syncResultFreshness();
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
      box.append(node("p", "Essay quality using the rubric", "metric-label"));
      const score = node("div", Number(review.score_100).toLocaleString("en-US", { maximumFractionDigits: 1 }), "score");
      score.append(node("span", " / 100"));
      box.append(score);
    } else box.append(node("span", "Feedback without an overall score", "pill"));
    if (review.score_reason) box.append(node("p", review.score_reason));
    if (review.summary) box.append(node("p", review.summary, "prose"));
    appendList(box, "Strengths", review.strengths);
    appendList(box, "Revision priorities", review.priorities);
    appendList(box, "Questions to explore", review.questions);
    if (Array.isArray(review.criteria) && review.criteria.length) {
      const criteria = node("div", null, "criteria-list");
      review.criteria.forEach((criterion) => {
        const row = node("div", null, "criterion");
        const title = node("div", null, "criterion-title");
        title.append(node("span", criterion.label || criterion.id), node("span", criterion.level === null || criterion.level === undefined ? "Not evaluated" : "Level " + criterion.level));
        row.append(title);
        if (criterion.explanation) row.append(node("p", criterion.explanation));
        if (criterion.quote) row.append(node("blockquote", criterion.quote));
        criteria.append(row);
      });
      box.append(criteria);
    }
  } else {
    box.append(node("span", meta.has_text ? "Draft prepared" : "Essay pending", "pill"));
    box.append(node("p", meta.has_text ? String(meta.word_count || 0) + " words" + (meta.max_words ? " · limit: " + meta.max_words : " · word limit not provided") : "You can review your profile now and add the essay when it is ready."));
    box.append(node("p", "Preparation gathers your context and references. To get writing feedback, request an AI review or take the prompt to chat."));
    if (meta.has_text && !meta.has_prompt) box.append(node("p", "Add the exact prompt to evaluate how well the essay answers it.", "check warning"));
    if (meta.within_limit === false) box.append(node("p", "The draft exceeds the stated word limit.", "check warning"));
    const criteria = assessment.rubric && assessment.rubric.criteria;
    if (Array.isArray(criteria) && criteria.length) appendList(box, "Review criteria", criteria.map((criterion) => (criterion.label || criterion.id) + (typeof criterion.weight === "number" ? " · weight " + criterion.weight + "%" : "")));
  }
}

function renderProfile(assessment) {
  const box = $("profile-result");
  box.replaceChildren();
  const profile = assessment.profile_summary || {};
  const evaluation = assessment.profile_evaluation;
  if (evaluation) {
    if (evaluation.summary) box.append(node("p", evaluation.summary, "prose"));
    appendList(box, "Strengths", evaluation.strengths);
    appendList(box, "Areas to develop", evaluation.development_areas);
    appendList(box, "Missing information", evaluation.missing_information);
  } else {
    const list = node("dl", null, "profile-pairs");
    addPair(list, "University", profile.university_display || profile.university || "Not selected");
    addPair(list, "Entry year", profile.entry_year ? String(profile.entry_year) : "Not set");
    addPair(list, "Area of interest", profile.intended_major || "Not set");
    addPair(list, "Educational context", [profile.country, profile.education_system].filter(Boolean).join(" · ") || "Not provided");
    box.append(list);
  }
  renderAcademicSummary(assessment, box);
  renderActivitySummary(profile.activities, box);
  const checks = Array.isArray(assessment.checks) ? assessment.checks : [];
  if (checks.length) {
    box.append(node("h4", "Checks and context"));
    checks.forEach((check) => box.append(node("div", check.message || check.code, "check" + (check.status === "warning" ? " warning" : ""))));
  }
}

function renderAcademicSummary(assessment, container) {
  const summary = assessment.academic_summary || (assessment.profile_summary || {}).academic_summary;
  const grades = (assessment.profile_summary || {}).grades || {};
  const block = node("div", null, "academic-summary");
  block.append(node("h4", "Grades and GPA"));
  if (grades.value !== null && grades.value !== undefined && grades.value !== "") block.append(node("p", "Original grade: " + [asText(grades.value), asText(grades.scale)].filter(Boolean).join(" · ")));
  if (summary && typeof summary.value === "number" && Number.isFinite(summary.value)) {
    const label = summary.status === "reported" ? "School-reported GPA" : "Illustrative GPA by course";
    block.append(node("p", label, "metric-label"));
    block.append(node("p", summary.value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " / 4.00", "gpa-value"));
    if (summary.course_count) block.append(node("p", summary.course_count + " courses included"));
  }
  if (summary && summary.reason) block.append(node("p", summary.reason));
  else block.append(node("p", "There is not enough information to report a GPA yet."));
  if (summary && summary.source_url) {
    const source = link("View the method source ↗", summary.source_url);
    if (source) block.append(source);
  }
  container.append(block);
}

function renderActivitySummary(activities, container) {
  if (!Array.isArray(activities) || activities.length === 0) return;
  const details = node("details", null, "activity-summary");
  details.append(node("summary", activities.length + " extracurricular activities shared"));
  const list = node("ol");
  activities.forEach((activity, index) => {
    const item = node("li");
    item.append(node("strong", activity.name || "Activity " + (index + 1)));
    const category = ACTIVITY_CATEGORIES.find(([key]) => key === activity.category);
    const context = [category ? category[1] : "", activity.role, activity.organization, activity.duration].filter(Boolean).join(" · ");
    if (context) item.append(node("p", context));
    const dedication = [activity.hours_per_week !== null && activity.hours_per_week !== undefined ? activity.hours_per_week + " h per week" : "", activity.weeks_per_year ? activity.weeks_per_year + " weeks per year" : ""].filter(Boolean).join(" · ");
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
  const groupLabels = { all: "All applicants", international: "International applicants", domestic: "U.S. citizens and permanent residents", us_citizen_or_permanent_resident: "U.S. citizens and permanent residents" };
  if (!statistics.length) box.append(node("p", "This version has no verified statistics for the selected university and application type."));
  statistics.forEach((statistic) => {
    const block = node("div", null, "stat-block");
    block.append(node("p", groupLabels[statistic.applicant_group] || statistic.applicant_group || "Reference group", "metric-label"));
    const applicants = Number(statistic.applicants);
    const admitted = Number(statistic.admitted);
    if (Number.isFinite(applicants) && applicants > 0 && Number.isFinite(admitted) && admitted >= 0 && admitted <= applicants) {
      const percentage = (admitted / applicants * 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      block.append(node("p", percentage + " %", "stat-value"));
      block.append(node("p", admitted.toLocaleString("en-US") + " admitted out of " + applicants.toLocaleString("en-US") + " applicants."));
    }
    const cycle = asText(statistic.cycle || statistic.cohort).replace(/^Class\s+of\s+(\d{4})$/i, "Class of $1");
    const label = [cycle, statistic.as_of ? "Published as of " + statistic.as_of : ""].filter(Boolean).join(" · ");
    if (label) block.append(node("p", label));
    if (statistic.note) block.append(node("p", statistic.note));
    const source = link("View the official source ↗", statistic.source_url);
    if (source) block.append(source);
    box.append(block);
  });
  const personal = node("div", null, "personal-probability");
  personal.append(node("h4", "Individual probability: not estimated"));
  personal.append(node("p", (assessment.personal_probability || {}).reason || "These rates describe historical groups. The available reference collection cannot establish a validated individual probability."));
  box.append(personal);
}

function renderReferences(assessment) {
  const box = $("references");
  box.replaceChildren();
  const references = Array.isArray(assessment.references) ? assessment.references : [];
  if (!references.length) { box.append(node("p", "There are no relevant references for this selection yet.", "muted")); return; }
  references.forEach((reference) => {
    const card = node("article", null, "reference-card");
    card.append(node("p", [reference.institution, reference.author].filter(Boolean).join(" · "), "reference-meta"));
    const provenanceLabels = {
      official_admissions_selection: "Admissions-office selection",
      student_account_institutional_host: "Student account on an institutional website",
      sponsored_publisher_collection: "Sponsored collection; admission attributed by the publisher",
    };
    card.append(node("p", provenanceLabels[reference.provenance] || "Unclassified provenance", "reference-provenance"));
    card.append(node("h4", reference.title || "Reference essay"));
    if (reference.match_basis === "related_function_not_identical_prompt") card.append(node("p", "Related purpose; different prompt", "reference-match"));
    if (reference.strength) card.append(node("p", reference.strength));
    if (reference.limitation) card.append(node("p", "When using this as a reference: " + reference.limitation, "reference-limit"));
    const source = link("Read the original ↗", reference.source_url);
    if (source) card.append(source);
    box.append(card);
  });
}

function renderAssessment(assessment, payloadString) {
  state.assessment = assessment;
  state.preparedPayload = payloadString;
  state.promptCopied = false;
  const isAI = assessment.evaluation_mode === "ai";
  const isChat = assessment.evaluation_mode === "chat";
  const reviewed = isAI || isChat;
  $("result-mode").textContent = isChat ? "CHATGPT FEEDBACK · FORMAT AND QUOTES CHECKED" : isAI ? "AI REVIEW COMPLETE" : "NEXT: GET YOUR REVIEW";
  $("results-title").textContent = reviewed ? "Your feedback is ready." : "Your review request is ready.";
  $("results-description").textContent = isChat
    ? "Read your feedback below. Essay quotes have been checked against your draft, and any overall score was calculated locally using the rubric."
    : isAI ? "Read the strengths and revision priorities below, then decide what to improve first."
    : "Complete the three steps below to get feedback. Your details and references are ready; your application has not been evaluated yet.";
  $("chat-workflow").hidden = reviewed;
  $("review-complete").hidden = !reviewed;
  $("report-stage").textContent = reviewed ? "YOUR APPLICATION FEEDBACK" : "CONTEXT FOR YOUR REVIEW";
  $("report-title").textContent = reviewed ? "What to keep. What to improve." : "Your details and references";
  $("report-explanation").textContent = reviewed
    ? "Use the suggestions as revision guidance. You can save this report and review a new draft when you're ready."
    : "These checks are ready now. Follow the three steps above to get writing and profile feedback.";
  if (!reviewed) $("chat-review-input").value = "";
  $("copy-prompt").textContent = "Copy review request";
  $("copy-status").textContent = "Start here.";
  setChatStatus("Your feedback will appear on this page.");
  $("request-details").open = false;
  $("review-recovery").hidden = true;
  renderEssay(assessment);
  renderProfile(assessment);
  renderStatistics(assessment);
  renderReferences(assessment);
  $("prompt-output").value = assessment.evaluation_prompt || "";
  $("results").hidden = false;
  syncResultFreshness();
  if (state.step === 7) updateReview();
  scrollToElement($("results"));
  $("results-title").focus({ preventScroll: true });
}

async function submitAssessment(useAI) {
  if (state.busy || !validateFields()) return;
  if (useAI && !state.aiAvailable) {
    showNotice("Direct AI review is not available. Choose Continue with ChatGPT to use the guided review steps.", "error");
    return;
  }
  const payloadString = JSON.stringify(readPayload());
  if (new TextEncoder().encode(payloadString).length > 200000) {
    showNotice("The form exceeds 200 KB. Shorten the essay or context before continuing.", "error");
    return;
  }
  state.activeOperation = useAI ? "ai" : "prepare";
  $("review-recovery").hidden = true;
  setBusy(true);
  showNotice(useAI ? "Reviewing your profile and essay. Your feedback will appear here when it is ready…" : "Preparing your review request…", "busy");
  try {
    const response = await fetch(useAI ? "/api/evaluate" : "/api/prepare", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: payloadString });
    const result = await response.json();
    if (!response.ok) {
      const error = result.error || {};
      throw new Error([error.message || "The request could not be completed.", ...(Array.isArray(error.details) ? error.details : [])].join("\n"));
    }
    renderAssessment(result, payloadString);
    showNotice("");
  } catch (error) {
    $("review-recovery").hidden = !useAI;
    showNotice(error instanceof SyntaxError
      ? "The server did not return a valid response. Keep the server terminal open and try again."
      : error instanceof TypeError ? "Could not reach the local server. Keep the server terminal open, then try again. Your form is still here."
      : error.message || "The review could not be completed. Your form is still here.", "error");
  } finally {
    state.activeOperation = "";
    setBusy(false);
  }
}

async function loadConfig() {
  try {
    const response = await fetch("/api/config", { cache: "no-store", credentials: "same-origin" });
    if (!response.ok) throw new Error("config");
    const config = await response.json();
    state.aiAvailable = config.ai_available === true;
    $("ai-status").textContent = state.aiAvailable
      ? "At step 8, choose Get AI review to see feedback here, or use the guided ChatGPT option."
      : "At step 8, choose Continue with ChatGPT. We'll guide you through copying the request and bringing your feedback back here.";
  } catch (_) {
    state.aiAvailable = false;
    $("ai-status").textContent = "Review options could not be checked. Keep the local server running, then use Continue with ChatGPT at step 8.";
  }
  setBusy(state.busy);
}

function parseChatReview(text) {
  let content = text.trim();
  if (!content) throw new Error("Paste the JSON review from chat first.");
  if (content.startsWith("```")) {
    const envelope = /^```(?:json)?[ \t]*\r?\n([\s\S]*?)\r?\n```[ \t]*$/i.exec(content);
    if (!envelope) throw new Error("Paste a single JSON object without surrounding text. A single JSON code block is also accepted.");
    content = envelope[1];
  }
  let review;
  try { review = JSON.parse(content); }
  catch (_) { throw new Error("The review is not valid JSON. Copy the complete object returned by chat without additional explanations."); }
  if (!review || typeof review !== "object" || Array.isArray(review)) throw new Error("The review must be a JSON object containing essay_evaluation and profile_evaluation.");
  return review;
}

async function validateChatReview() {
  if (state.busy || !validateFields()) return;
  if (!isAssessmentCurrent()) {
    setChatStatus("Your details have changed. Update the review request above and ask ChatGPT for a new reply.", true);
    return;
  }
  let review;
  try { review = parseChatReview($("chat-review-input").value); }
  catch (error) { setChatStatus(error.message, true); return; }
  const payload = readPayload();
  const payloadString = JSON.stringify(payload);
  const body = JSON.stringify({ payload, review });
  if (new TextEncoder().encode(body).length > 200000) {
    setChatStatus("Your form and reply together exceed 200 KB. Shorten the form, update the request, and get a new reply.", true);
    return;
  }
  state.activeOperation = "import";
  setBusy(true);
  showNotice("");
  setChatStatus("Checking the reply's format, criteria, and essay quotes…");
  try {
    const response = await fetch("/api/validate-review", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body });
    const result = await response.json();
    if (!response.ok) {
      const error = result.error || {};
      throw new Error([error.message || "The reply could not be checked.", ...(Array.isArray(error.details) ? error.details : [])].join("\n"));
    }
    renderAssessment(result, payloadString);
  } catch (error) {
    setChatStatus(error instanceof SyntaxError
      ? "The server did not return a valid response. Keep the server terminal open and try again."
      : error instanceof TypeError ? "Could not reach the local server. Keep the server terminal open and try Show my feedback again."
      : error.message || "The reply could not be checked. Please try again.", true);
  } finally {
    state.activeOperation = "";
    setBusy(false);
  }
}

function extractDraftPayload(value) {
  const isObject = (item) => item !== null && typeof item === "object" && !Array.isArray(item);
  if (!isObject(value)) throw new Error("The file must contain a draft or report JSON object.");
  let payload;
  if (Object.prototype.hasOwnProperty.call(value, "format")) {
    if (value.format !== "admissions-agent-draft" || value.version !== 1) throw new Error("This draft format or version is not supported.");
    payload = value.payload;
  } else if (Object.prototype.hasOwnProperty.call(value, "input")) payload = value.input;
  else payload = value;
  if (!isObject(payload) || (!Object.prototype.hasOwnProperty.call(payload, "profile") && !Object.prototype.hasOwnProperty.call(payload, "essay"))) throw new Error("The file does not contain a profile or essay to restore.");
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
  if (new TextEncoder().encode(body).length > 200000) throw new Error("The draft content exceeds the 200 KB limit.");
  const response = await fetch("/api/prepare", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body });
  const prepared = await response.json();
  if (!response.ok) {
    const error = prepared.error || {};
    throw new Error([error.message || "The draft could not be validated.", ...(Array.isArray(error.details) ? error.details : [])].join("\n"));
  }
  if (!prepared.input || !prepared.input.profile || !prepared.input.essay) throw new Error("The server did not return a valid form.");
  return prepared;
}

async function saveDraft() {
  if (state.busy || !validateFields()) return;
  const payload = readPayload();
  setBusy(true);
  showNotice("Checking your draft before saving…", "busy");
  try {
    const prepared = await prepareDraftPayload(payload);
    const draft = { format: "admissions-agent-draft", version: 1, payload: prepared.input };
    if (new TextEncoder().encode(JSON.stringify(draft, null, 2)).length > 200000) throw new Error("The draft exceeds 200 KB. Shorten the essay or context so it can be saved and loaded again.");
    downloadJson(draft, "admissions-draft-" + new Date().toISOString().slice(0, 10) + ".json");
    showNotice("Draft downloaded. The file contains your profile and essay; save it where you want to keep them.");
  } catch (error) {
    showNotice(error instanceof TypeError
      ? "Could not reach the local server. Keep the server terminal open, restart it if needed, then try Save draft again. Your form is still here."
      : error instanceof SyntaxError ? "The server did not return a valid response. Keep the server terminal open and try Save draft again."
      : error.message || "The draft could not be saved. Keep the server terminal open and try again.", "error");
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
  setSelect("financial-aid", profile.financial_aid || "unknown", "Saved information: " + profile.financial_aid);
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
  if (file.size > 200000) { showNotice("The file exceeds the 200 KB limit.", "error"); return; }
  setBusy(true);
  showNotice("Checking your draft on the local server…", "busy");
  try {
    let parsed;
    try { parsed = JSON.parse(await file.text()); }
    catch (_) { throw new Error("The file could not be read as valid JSON. Your current form is preserved."); }
    const payload = extractDraftPayload(parsed);
    const prepared = await prepareDraftPayload(payload);
    applyPayload(prepared.input);
    state.assessment = prepared;
    state.preparedPayload = JSON.stringify(readPayload());
    state.promptCopied = false;
    $("results").hidden = true;
    $("review-recovery").hidden = true;
    syncResultFreshness();
    setStep(7);
    showNotice("Draft loaded. Check your details, then choose " + (state.aiAvailable ? "Get AI review" : "Continue with ChatGPT") + " at the bottom of the form. Your draft has not been evaluated yet.");
  } catch (error) {
    const message = error instanceof TypeError
      ? "Could not reach the local server. Keep the server terminal open, restart it if needed, then try Load draft again."
      : error instanceof SyntaxError ? "The server did not return a valid response. Keep the server terminal open and try Load draft again."
      : error.message || "The draft could not be restored.";
    showNotice(message + "\nIf validation failed, your current form was not changed.", "error");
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
form.addEventListener("submit", (event) => {
  event.preventDefault();
  if (state.busy) return;
  if (state.step !== 7) { setStep(state.step + 1); return; }
  submitAssessment(state.aiAvailable);
});
$("prepare-button").addEventListener("click", () => setStep(7));
$("chat-alternative").addEventListener("click", () => submitAssessment(false));
$("refresh-request").addEventListener("click", () => submitAssessment(false));
$("recover-with-chat").addEventListener("click", () => submitAssessment(false));
for (const id of ["edit-application", "revise-application"]) $(id).addEventListener("click", () => setStep(readPayload().essay.text.trim() ? 6 : 0));
$("validate-review-button").addEventListener("click", validateChatReview);
$("copy-prompt").addEventListener("click", async () => {
  if (state.busy || !isAssessmentCurrent()) return;
  const prompt = state.assessment.evaluation_prompt || "";
  const payloadString = state.preparedPayload;
  try {
    if (!navigator.clipboard) throw new Error("Clipboard unavailable");
    await navigator.clipboard.writeText(prompt);
    if (payloadString !== state.preparedPayload || !isAssessmentCurrent()) { syncResultFreshness(); return; }
    state.promptCopied = true;
    $("copy-prompt").textContent = "Copied ✓";
    $("copy-status").textContent = "Next: open ChatGPT, paste the request, and send it.";
  } catch (_) {
    $("request-details").open = true;
    scrollToElement($("request-details"));
    $("prompt-output").focus({ preventScroll: true });
    $("prompt-output").select();
    $("copy-status").textContent = "Automatic copying is unavailable. The request is selected below: press Ctrl+C or Cmd+C, then open ChatGPT.";
  }
});
$("download-report").addEventListener("click", () => {
  if (!state.assessment) return;
  const blob = new Blob([JSON.stringify(state.assessment, null, 2)], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const download = node("a");
  download.href = url;
  download.download = "admissions-report-" + new Date().toISOString().slice(0, 10) + ".json";
  document.body.append(download);
  download.click();
  download.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showNotice("Download started. The report includes the profile and essay you shared.");
});
populateEntryYears();
addActivity();
addCourse();
updateGradeFields();
setStep(0, false);
updateWordCount();
updateReviewMethod();
loadConfig();
