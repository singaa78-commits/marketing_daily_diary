import { initializeApp } from "https://www.gstatic.com/firebasejs/12.17.1/firebase-app.js";
import { doc, initializeFirestore, onSnapshot, setDoc } from "https://www.gstatic.com/firebasejs/12.17.1/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyAKhx3ZU3DPb0Pd3FVj-vm4Bm0HRPMJxRc",
  authDomain: "planner-a868a.firebaseapp.com",
  projectId: "planner-a868a",
  storageBucket: "planner-a868a.firebasestorage.app",
  messagingSenderId: "115731897867",
  appId: "1:115731897867:web:0c4fee82eca6db51f9310e",
  measurementId: "G-8VPTZL6STG"
};

const firebaseApp = initializeApp(firebaseConfig);
// ignoreUndefinedProperties: a field explicitly set to undefined (e.g. clearing
// completedAt when a checklist item is un-checked) must not silently fail the
// whole write — Firestore otherwise rejects any document containing undefined.
const firestoreDb = initializeFirestore(firebaseApp, { ignoreUndefinedProperties: true });
const plannerStateRef = doc(firestoreDb, "plannerState", "main");
let isApplyingRemoteState = false;
const influencerSteps = [
  { id: "listed", label: "리스트업" },
  { id: "meReview", label: "ME 체크" },
  { id: "contact", label: "컨택" },
  { id: "shipment", label: "제품 발송" },
  { id: "uploaded", label: "콘텐츠 업로드" },
  { id: "finalReview", label: "ME 최종 체크" },
];

const seedTasks = [];


const ownerNameMap = {
  "me (박현주)": "ME",
  "김민준": "이슬기",
  "이지은": "석정은",
  "박서연": "이경숙",
  "최현우": "박정연",
};
const priorityLabels = { high: "높음", medium: "보통", low: "낮음" };
const eventKindLabels = {
  meeting: "회의",
  check: "체크",
  schedule: "일정",
  deadline: "마감",
  review: "리뷰",
};
const categoryLabels = {
  message: "마케팅메시지",
  performance: "성과 체크",
  meta: "메타광고",
  influencer: "인플루언서 협업",
  content: "콘텐츠",
  general: "기타",
};
const now = new Date();
const baseToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
let calendarEvents = loadCalendarEvents();
let tasks = loadTasks();
let meetingChecklists = loadMeetingChecklists();
let memoChecks = loadMemoChecks();
let quickNotes = loadQuickNotes();
let workLogs = loadWorkLogs();
let meetingNotes = loadMeetingNotes();

let activeFilter = "all";
let selectedTaskDate = formatDateKey(baseToday);
let calendarView = "week";
let editingEventId = null;
let visibleMonth = new Date(baseToday.getFullYear(), baseToday.getMonth(), 1);
let activeProgressMonth = null;
let editingQuickNoteId = null;
const UNCATEGORIZED = "미분류";
const openNoteCategories = new Set();
let selectedQuickNoteId = null;
let lastLocalMutationAt = 0;

const taskList = document.querySelector("#taskList");
const taskForm = document.querySelector("#taskForm");
const filters = document.querySelectorAll(".filter");
const resetButton = document.querySelector("#resetButton");
const viewButtons = document.querySelectorAll(".view-button");
const prevMonthButton = document.querySelector("#prevMonthButton");
const nextMonthButton = document.querySelector("#nextMonthButton");
const todayButton = document.querySelector("#todayButton");
const eventForm = document.querySelector("#eventForm");
const eventDate = document.querySelector("#eventDate");
const eventSubmitButton = document.querySelector("#eventSubmitButton");
const eventCancelButton = document.querySelector("#eventCancelButton");
const memoCheckForm = document.querySelector("#memoCheckForm");
const memoCheckList = document.querySelector("#memoCheckList");
const thisWeekList = document.querySelector("#thisWeekList");
const nextWeekList = document.querySelector("#nextWeekList");
const monthlyProgressTabs = document.querySelector("#monthlyProgressTabs");
const monthlyProgressCurrent = document.querySelector("#monthlyProgressCurrent");
const monthlyProgressList = document.querySelector("#monthlyProgressList");
const scratchNoteForm = document.querySelector("#scratchNoteForm");
const scratchNoteText = document.querySelector("#scratchNoteText");
const scratchNoteCategory = document.querySelector("#scratchNoteCategory");
const scratchNoteCategoryOptions = document.querySelector("#scratchNoteCategoryOptions");
const scratchNoteSubmitButton = document.querySelector("#scratchNoteSubmitButton");
const clearScratchNoteButton = document.querySelector("#clearScratchNoteButton");
const cancelScratchNoteEditButton = document.querySelector("#cancelScratchNoteEditButton");
const scratchNoteList = document.querySelector("#scratchNoteList");
const scratchNoteDetail = document.querySelector("#scratchNoteDetail");
const workLogForm = document.querySelector("#workLogForm");
const workLogDate = document.querySelector("#workLogDate");
const workLogText = document.querySelector("#workLogText");
const workLogSubmitButton = document.querySelector("#workLogSubmitButton");
const workLogList = document.querySelector("#workLogList");
const meetingNoteForm = document.querySelector("#meetingNoteForm");
const meetingNoteWeek = document.querySelector("#meetingNoteWeek");
const meetingNoteText = document.querySelector("#meetingNoteText");
const meetingNoteSubmitButton = document.querySelector("#meetingNoteSubmitButton");
const meetingNoteList = document.querySelector("#meetingNoteList");
const importWorkLogsButton = document.querySelector("#importWorkLogsButton");
const toggleWorkLogListButton = document.querySelector("#toggleWorkLogListButton");
const toggleMeetingNoteListButton = document.querySelector("#toggleMeetingNoteListButton");





function serializePlannerState(updatedAt = new Date().toISOString()) {
  return {
    tasks,
    calendarEvents,
    meetingChecklists,
    memoChecks,
    quickNotes,
    workLogs,
    meetingNotes,
    updatedAt
  };
}

function normalizeCalendarEvent(eventItem) {
  if (!eventItem || typeof eventItem !== "object") return null;
  const date = typeof eventItem.date === "string" ? eventItem.date : "";
  const time = typeof eventItem.time === "string" ? eventItem.time : "";
  const title = typeof eventItem.title === "string" ? eventItem.title.trim() : "";
  const kind = eventKindLabels[eventItem.kind] ? eventItem.kind : "schedule";
  if (!date || !time || !title) return null;
  return { id: eventItem.id || crypto.randomUUID(), date, time, title, kind };
}

function normalizeCalendarEvents(items) {
  return Array.isArray(items) ? items.map(normalizeCalendarEvent).filter(Boolean) : [];
}
function hasLocalPlannerState() {
  return tasks.length || calendarEvents.length || Object.keys(meetingChecklists).length || memoChecks.length || quickNotes.length || workLogs.length || meetingNotes.length;
}
function readStoredJson(key, fallback) {
  const saved = localStorage.getItem(key);
  if (!saved) return fallback;
  try {
    return JSON.parse(saved);
  } catch (error) {
    console.warn(`${key} 로컬 저장값 복구 실패`, error);
    localStorage.removeItem(key);
    return fallback;
  }
}

function writeStoredJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    console.warn(`${key} 로컬 저장 실패`, error);
  }
}

function applyPlannerState(state) {
  // Whole-document last-write-wins: if this snapshot is older than (or an echo of) our
  // own most recent local edit, ignore it. Otherwise trust it completely. Merging remote
  // with local by id (local always winning) used to mean a stale device could resurrect
  // items deleted elsewhere, or overwrite a newer edit from another device — never fully
  // adopting the latest state.
  const remoteUpdatedAt = Date.parse(state.updatedAt || "") || 0;
  if (remoteUpdatedAt < lastLocalMutationAt) return;
  isApplyingRemoteState = true;
  tasks = (Array.isArray(state.tasks) ? state.tasks : []).map(normalizeTask);
  calendarEvents = normalizeCalendarEvents(state.calendarEvents);
  meetingChecklists = state.meetingChecklists && typeof state.meetingChecklists === "object" ? state.meetingChecklists : {};
  const incomingMemoChecks = Array.isArray(state.memoChecks) ? state.memoChecks : [];
  memoChecks = backfillWhenAnchors(incomingMemoChecks);
  quickNotes = Array.isArray(state.quickNotes) ? state.quickNotes : [];
  workLogs = Array.isArray(state.workLogs) ? state.workLogs : [];
  meetingNotes = Array.isArray(state.meetingNotes) ? state.meetingNotes : [];
  writeStoredJson("leaderDashboardTasks", tasks);
  writeStoredJson("leaderDashboardCalendarEvents", calendarEvents);
  writeStoredJson("leaderDashboardMeetingChecklists", meetingChecklists);
  writeStoredJson("leaderDashboardMemoChecks", memoChecks);
  writeStoredJson("leaderDashboardQuickNotes", quickNotes);
  writeStoredJson("leaderDashboardWorkLogs", workLogs);
  writeStoredJson("leaderDashboardMeetingNotes", meetingNotes);
  render();
  isApplyingRemoteState = false;
  if (memoChecks !== incomingMemoChecks) saveMemoChecks();
}

function savePlannerFields(fields) {
  if (isApplyingRemoteState) return;
  const updatedAt = new Date().toISOString();
  lastLocalMutationAt = Date.parse(updatedAt);
  try {
    setDoc(plannerStateRef, { ...fields, updatedAt }, { merge: true }).catch((error) => {
      console.warn("Firebase 저장 실패", error);
    });
  } catch (error) {
    console.warn("Firebase 저장 시작 실패", error);
  }
}

function savePlannerState() {
  savePlannerFields(serializePlannerState());
}

function startFirebaseSync() {
  onSnapshot(plannerStateRef, (snapshot) => {
    if (!snapshot.exists()) {
      if (hasLocalPlannerState()) savePlannerState();
      return;
    }
    applyPlannerState(snapshot.data());
  }, (error) => {
    console.warn("Firebase 동기화 실패", error);
  });
}
function loadCalendarEvents() {
  return normalizeCalendarEvents(readStoredJson("leaderDashboardCalendarEvents", []));
}

function saveCalendarEvents() {
  calendarEvents = normalizeCalendarEvents(calendarEvents);
  writeStoredJson("leaderDashboardCalendarEvents", calendarEvents);
  savePlannerFields({ calendarEvents });
}

function loadMemoChecks() {
  const items = readStoredJson("leaderDashboardMemoChecks", []);
  return backfillWhenAnchors(Array.isArray(items) ? items : []);
}

function saveMemoChecks() {
  writeStoredJson("leaderDashboardMemoChecks", memoChecks);
  savePlannerFields({ memoChecks });
}


function loadQuickNotes() {
  const items = readStoredJson("leaderDashboardQuickNotes", []);
  return Array.isArray(items) ? items : [];
}

function saveQuickNotes() {
  writeStoredJson("leaderDashboardQuickNotes", quickNotes);
  savePlannerFields({ quickNotes });
}

function loadWorkLogs() {
  const items = readStoredJson("leaderDashboardWorkLogs", []);
  return Array.isArray(items) ? items : [];
}

function saveWorkLogs() {
  writeStoredJson("leaderDashboardWorkLogs", workLogs);
  savePlannerFields({ workLogs });
}

function loadMeetingNotes() {
  const items = readStoredJson("leaderDashboardMeetingNotes", []);
  return Array.isArray(items) ? items : [];
}

function saveMeetingNotes() {
  writeStoredJson("leaderDashboardMeetingNotes", meetingNotes);
  savePlannerFields({ meetingNotes });
}
function loadMeetingChecklists() {
  const items = readStoredJson("leaderDashboardMeetingChecklists", {});
  return items && typeof items === "object" && !Array.isArray(items) ? items : {};
}

function saveMeetingChecklists() {
  writeStoredJson("leaderDashboardMeetingChecklists", meetingChecklists);
  savePlannerFields({ meetingChecklists });
}

eventDate.value = formatDateKey(baseToday);
if (workLogDate) {
  workLogDate.value = formatDateKey(baseToday);
  loadWorkLogForDate(workLogDate.value);
}
if (meetingNoteWeek) {
  meetingNoteWeek.value = formatDateKey(addDays(startOfWeek(baseToday), 1));
  loadMeetingNoteForWeek(meetingNoteWeek.value);
}

function createWorkflow() {
  return Object.fromEntries(influencerSteps.map((step) => [step.id, false]));
}

function normalizeTask(task) {
  const category = task.category || "general";
  const due = /^\d{4}-\d{2}-\d{2}$/.test(task.due || "") ? task.due : formatDateKey(baseToday);
  const normalized = { ...task, due, owner: ownerNameMap[task.owner] || task.owner, category };
  if (category === "influencer") normalized.workflow = { ...createWorkflow(), ...(task.workflow || {}) };
  else delete normalized.workflow;
  return normalized;
}

function loadTasks() {
  const items = readStoredJson("leaderDashboardTasks", seedTasks);
  return (Array.isArray(items) ? items : seedTasks).map(normalizeTask);
}

function saveTasks() {
  writeStoredJson("leaderDashboardTasks", tasks);
  savePlannerFields({ tasks });
}

function render() {
  renderTasks();
  renderTaskDateTabs();
  renderTodaySummary();
  renderFocus();
  renderOwners();
  renderCalendar();
  renderMemoChecks();
  renderUpcomingWork();
  renderMonthlyProgress();
  renderQuickNotes();
  renderWorkLogs();
  renderMeetingNotes();
}


function renderMemoChecks() {
  // Checked items move to the "월별 진행된 일" panel instead of staying listed here.
  const openItems = memoChecks.filter((item) => !item.done);
  memoCheckList.innerHTML = openItems.map((item) => `
    <li class="memo-check-item">
      <button class="memo-toggle" type="button" data-memo-toggle="${item.id}"></button>
      <span class="memo-text">${item.text}</span>
      <span class="memo-date">${formatWhenLabel(item)}</span>
      <button class="memo-remove" type="button" data-memo-delete="${item.id}">×</button>
    </li>
  `).join("");
  if (!openItems.length) memoCheckList.innerHTML = `<li class="empty">회의 때 나온 일정 체크 항목을 추가하세요.</li>`;
}


function renderUpcomingWork() {
  const thisWeek = getEventsInRange(startOfWeek(baseToday), addDays(startOfWeek(baseToday), 6));
  const nextWeekStart = addDays(startOfWeek(baseToday), 7);
  const nextWeek = getEventsInRange(nextWeekStart, addDays(nextWeekStart, 6));
  thisWeekList.innerHTML = renderUpcomingItems(thisWeek, "이번 주 등록된 일정이 없습니다.");
  nextWeekList.innerHTML = renderUpcomingItems(nextWeek, "다음 주 등록된 일정이 없습니다.");
}

function renderUpcomingItems(events, emptyText) {
  if (!events.length) return `<li class="empty">${emptyText}</li>`;
  const todayKey = formatDateKey(baseToday);
  const dates = [...new Set(events.map((event) => event.date))];
  return dates.map((dateKey) => {
    const dateItem = new Date(`${dateKey}T00:00:00`);
    const state = dateKey < todayKey ? " is-past" : dateKey === todayKey ? " is-today" : "";
    const items = events.filter((event) => event.date === dateKey).map((event) => `
      <li class="upcoming-item">
        <span class="upcoming-dot kind-${event.kind}" title="${eventKindLabels[event.kind] || "일정"}"></span>
        <span class="upcoming-time">${event.time}</span>
        <strong>${event.title}</strong>
      </li>`).join("");
    return `<li class="upcoming-day${state}"><p class="upcoming-date">${formatShortDate(dateItem)} ${formatWeekday(dateItem)}${state === " is-today" ? " · 오늘" : ""}</p><ul>${items}</ul></li>`;
  }).join("");
}

function getEventsInRange(start, end) {
  return calendarEvents
    .filter((event) => {
      const eventDate = new Date(`${event.date}T00:00:00`);
      return eventDate >= start && eventDate <= end;
    })
    .sort((first, second) => `${first.date} ${first.time}`.localeCompare(`${second.date} ${second.time}`));
}

function renderMonthlyProgress() {
  if (!monthlyProgressTabs || !monthlyProgressList) return;
  const completedItems = memoChecks.filter((item) => item.done);
  const baseMonth = formatMonthKey(baseToday);
  const nextMonth = formatMonthKey(new Date(baseToday.getFullYear(), baseToday.getMonth() + 1, 1));
  const months = [...new Set([baseMonth, nextMonth, ...completedItems.map((item) => item.completedMonth || monthFromWhen(item.when) || baseMonth)])].sort();
  if (!activeProgressMonth || !months.includes(activeProgressMonth)) activeProgressMonth = baseMonth;
  if (monthlyProgressCurrent) monthlyProgressCurrent.textContent = `선택 월: ${formatMonthLabel(activeProgressMonth)}`;
  monthlyProgressTabs.innerHTML = months.map((month) => {
    const isActive = month === activeProgressMonth;
    return `<button type="button" class="monthly-tab ${isActive ? "is-active" : ""}" data-progress-month="${month}" aria-pressed="${isActive}">${formatMonthLabel(month)}</button>`;
  }).join("");
  const visibleItems = completedItems.filter((item) => (item.completedMonth || monthFromWhen(item.when) || baseMonth) === activeProgressMonth);
  monthlyProgressList.innerHTML = visibleItems.length ? visibleItems.map((item) => `<li><span class="progress-check">✓</span><strong>${item.text}</strong><small>${formatProgressDate(item.completedAt) || item.when || "완료"}</small></li>`).join("") : `<li class="empty">해당 월에 완료 체크된 항목이 없습니다.</li>`;
}

function formatProgressDate(value) {
  const match = /^\d{4}-(\d{2})-(\d{2})/.exec(value || "");
  return match ? `${Number(match[1])}/${Number(match[2])}` : "";
}

function formatMonthKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function formatMonthLabel(monthKey) {
  const [, month] = monthKey.split("-");
  return `${Number(month)}월`;
}

function monthFromWhen(when) {
  if (when === "다음 달") return formatMonthKey(new Date(baseToday.getFullYear(), baseToday.getMonth() + 1, 1));
  return formatMonthKey(baseToday);
}

// "이번 주"/"다음 주" etc. describe a point in time relative to when the item was
// created. Storing only that label made it go stale as real time passed it by, so
// we anchor it to a concrete day/week/month at creation time and recompute the
// relative label on every render instead.
function computeWhenAnchor(when) {
  if (when === "오늘") return { unit: "day", key: formatDateKey(baseToday) };
  if (when === "이번 주") return { unit: "week", key: formatDateKey(startOfWeek(baseToday)) };
  if (when === "다음 주") return { unit: "week", key: formatDateKey(addDays(startOfWeek(baseToday), 7)) };
  if (when === "이번 달") return { unit: "month", key: formatMonthKey(baseToday) };
  if (when === "다음 달") return { unit: "month", key: formatMonthKey(new Date(baseToday.getFullYear(), baseToday.getMonth() + 1, 1)) };
  return null;
}

// One-time migration for items saved before whenUnit/whenKey existed: since their
// original creation date was never stored, anchor them relative to today instead of
// leaving them frozen on their original label forever.
function backfillWhenAnchors(items) {
  let changed = false;
  const next = items.map((item) => {
    if (item.whenUnit || item.whenKey || !item.when) return item;
    const anchor = computeWhenAnchor(item.when);
    if (!anchor) return item;
    changed = true;
    return { ...item, whenUnit: anchor.unit, whenKey: anchor.key };
  });
  return changed ? next : items;
}

function formatWhenLabel(item) {
  if (!item.whenUnit || !item.whenKey) return item.when || item.date || "시점 미정";
  if (item.whenUnit === "day") {
    const diffDays = Math.round((new Date(`${item.whenKey}T00:00:00`) - baseToday) / 86400000);
    if (diffDays === 0) return "오늘";
    if (diffDays < 0) return `지난 일정 (${formatShortDate(new Date(`${item.whenKey}T00:00:00`))})`;
    return formatShortDate(new Date(`${item.whenKey}T00:00:00`));
  }
  if (item.whenUnit === "week") {
    const diffWeeks = Math.round((new Date(`${item.whenKey}T00:00:00`) - startOfWeek(baseToday)) / (7 * 86400000));
    if (diffWeeks === 0) return "이번 주";
    if (diffWeeks === 1) return "다음 주";
    if (diffWeeks < 0) return "지난 주";
    return `${diffWeeks}주 후`;
  }
  if (item.whenUnit === "month") {
    const [keyYear, keyMonth] = item.whenKey.split("-").map(Number);
    const [nowYear, nowMonth] = formatMonthKey(baseToday).split("-").map(Number);
    const diffMonths = (keyYear - nowYear) * 12 + (keyMonth - nowMonth);
    if (diffMonths === 0) return "이번 달";
    if (diffMonths === 1) return "다음 달";
    if (diffMonths < 0) return "지난 달";
    return `${keyMonth}월`;
  }
  return item.when || "시점 미정";
}

function escapeHtml(value) {
  return value.replace(/[&<>"]/g, (char) => {
    if (char === "&") return "&amp;";
    if (char === "<") return "&lt;";
    if (char === ">") return "&gt;";
    return "&quot;";
  });
}

function linkifyText(value) {
  const safe = escapeHtml(value);
  return safe.replace(/(https?:\/\/[^\s<]+)/g, `<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>`).replace(/\n/g, "<br />");
}

function noteCategory(note) {
  return note.category?.trim() || UNCATEGORIZED;
}

function renderQuickNotes() {
  if (!scratchNoteList) return;
  const groups = new Map();
  quickNotes.forEach((note) => {
    const category = noteCategory(note);
    if (!groups.has(category)) groups.set(category, []);
    groups.get(category).push(note);
  });
  const categories = [...groups.keys()].sort((a, b) => (a === UNCATEGORIZED) - (b === UNCATEGORIZED) || a.localeCompare(b, "ko"));
  if (scratchNoteCategoryOptions) {
    scratchNoteCategoryOptions.innerHTML = categories.filter((category) => category !== UNCATEGORIZED).map((category) => `<option value="${escapeHtml(category)}"></option>`).join("");
  }
  scratchNoteList.innerHTML = categories.map((category) => {
    const isOpen = openNoteCategories.has(category);
    const notes = groups.get(category);
    return `
      <li class="note-folder${isOpen ? " is-open" : ""}">
        <button class="note-folder-head" type="button" data-note-folder="${escapeHtml(category)}" aria-expanded="${isOpen}">
          <span class="note-folder-name">${escapeHtml(category)}</span>
          <span class="note-folder-count">${notes.length}</span>
          <span class="note-folder-chevron" aria-hidden="true">›</span>
        </button>
        <ul class="note-folder-items" ${isOpen ? "" : "hidden"}>
          ${notes.map((note) => `
            <li>
              <button class="note-index-item${note.id === selectedQuickNoteId ? " is-selected" : ""}" type="button" data-note-select="${note.id}" aria-current="${note.id === selectedQuickNoteId}">
                <span class="note-index-title">${escapeHtml(noteTitle(note))}</span>
                <small>${note.createdAt}</small>
              </button>
            </li>
          `).join("")}
        </ul>
      </li>
    `;
  }).join("");
  if (!quickNotes.length) scratchNoteList.innerHTML = `<li class="empty">아직 저장된 메모가 없습니다.</li>`;
  renderQuickNoteDetail();
}

function noteTitle(note) {
  return note.text.split("\n").map((line) => line.trim()).find(Boolean) || "(빈 메모)";
}

function renderQuickNoteDetail() {
  if (!scratchNoteDetail) return;
  const note = quickNotes.find((item) => item.id === selectedQuickNoteId);
  if (!note) {
    scratchNoteDetail.innerHTML = `<p class="empty">왼쪽 목록에서 메모를 선택하세요.</p>`;
    return;
  }
  scratchNoteDetail.innerHTML = `
    <div class="scratch-note-detail-head">
      <span class="scratch-note-detail-category">${escapeHtml(noteCategory(note))}</span>
      <small>${note.createdAt}${note.updatedAt ? ` · 수정 ${note.updatedAt}` : ""}</small>
    </div>
    <div class="scratch-note-content">${linkifyText(note.text)}</div>
    <div class="scratch-note-detail-actions">
      <button class="scratch-note-delete" type="button" data-note-delete="${note.id}">삭제</button>
      <button class="scratch-note-edit" type="button" data-note-edit="${note.id}">수정</button>
    </div>
  `;
}

function hasWorkLog(dateKey) {
  return workLogs.some((log) => log.date === dateKey);
}

function renderWorkLogs() {
  if (!workLogList) return;
  const sorted = [...workLogs].sort((first, second) => second.date.localeCompare(first.date));
  workLogList.innerHTML = sorted.map((log) => {
    const logDate = new Date(`${log.date}T00:00:00`);
    return `
    <li class="worklog-item">
      <div class="worklog-item-head">
        <strong>${formatShortDate(logDate)} (${formatWeekday(logDate)})</strong>
        <div class="worklog-item-actions">
          <button class="worklog-edit" type="button" data-worklog-edit="${log.date}">수정</button>
          <button class="worklog-delete" type="button" data-worklog-delete="${log.date}">삭제</button>
        </div>
      </div>
      <div class="worklog-content">${linkifyText(log.text)}</div>
    </li>`;
  }).join("");
  if (!sorted.length) workLogList.innerHTML = `<li class="empty">아직 작성된 업무일지가 없습니다. 캘린더에서 날짜를 클릭하거나 아래에서 바로 작성하세요.</li>`;
}

function loadWorkLogForDate(dateKey) {
  if (!workLogText) return;
  const entry = workLogs.find((log) => log.date === dateKey);
  workLogText.value = entry ? entry.text : "";
  if (workLogSubmitButton) workLogSubmitButton.textContent = entry ? "일지 수정" : "일지 저장";
}

function openWorkLogForDate(dateKey) {
  if (!workLogDate) return;
  workLogDate.value = dateKey;
  loadWorkLogForDate(dateKey);
  workLogForm.scrollIntoView({ behavior: "smooth", block: "center" });
  workLogText.focus();
}

function weekDatesFromMonday(mondayKey) {
  const monday = new Date(`${mondayKey}T00:00:00`);
  return Array.from({ length: 7 }, (_, index) => formatDateKey(addDays(monday, index)));
}

function renderMeetingNotes() {
  if (!meetingNoteList) return;
  const sorted = [...meetingNotes].sort((first, second) => second.weekStart.localeCompare(first.weekStart));
  meetingNoteList.innerHTML = sorted.map((note) => {
    const monday = new Date(`${note.weekStart}T00:00:00`);
    return `
    <li class="meeting-note-item">
      <div class="meeting-note-item-head">
        <strong>${formatShortDate(monday)} 주 미팅노트</strong>
        <div class="meeting-note-item-actions">
          <button class="meeting-note-edit" type="button" data-meeting-edit="${note.weekStart}">수정</button>
          <button class="meeting-note-delete" type="button" data-meeting-delete="${note.weekStart}">삭제</button>
        </div>
      </div>
      <div class="meeting-note-content">${linkifyText(note.text)}</div>
    </li>`;
  }).join("");
  if (!sorted.length) meetingNoteList.innerHTML = `<li class="empty">아직 작성된 미팅노트가 없습니다.</li>`;
}

function loadMeetingNoteForWeek(mondayKey) {
  if (!meetingNoteText) return;
  const entry = meetingNotes.find((note) => note.weekStart === mondayKey);
  meetingNoteText.value = entry ? entry.text : "";
  if (meetingNoteSubmitButton) meetingNoteSubmitButton.textContent = entry ? "미팅노트 수정" : "미팅노트 저장";
}

function setTaskFilter(filterName) {
  activeFilter = filterName;
  filters.forEach((filter) => filter.classList.toggle("is-active", filter.dataset.filter === filterName));
}

function renderTasks() {
  const todayKey = formatDateKey(baseToday);
  const visibleTasks = tasks.filter((task) => {
    const isCarriedOver = selectedTaskDate === todayKey && task.due < todayKey && !task.done;
    if (task.due !== selectedTaskDate && !isCarriedOver) return false;
    if (activeFilter === "todo") return !task.done;
    if (activeFilter === "risk") return task.priority === "high" || task.type === "risk";
    return true;
  });

  taskList.innerHTML = visibleTasks.map((task) => `
    <article class="task-item ${task.done ? "is-done" : ""}">
      <button class="check" type="button" aria-label="${task.title} 완료 상태 변경" data-toggle="${task.id}">${task.done ? "✓" : ""}</button>
      <div>
        <p class="task-title">${task.title}${!task.done && task.due < formatDateKey(baseToday) ? ` <span class="pill overdue">지연</span>` : ""}</p>
        ${task.category === "influencer" ? renderInfluencerFlow(task) : ""}
      </div>
      <button class="delete-button" type="button" aria-label="${task.title} 삭제" data-delete="${task.id}">×</button>
    </article>
  `).join("");

  if (!visibleTasks.length) taskList.innerHTML = `<p class="empty">해당 날짜의 업무가 없습니다.</p>`;
}

function renderTaskDateTabs() {
  const todayKey = formatDateKey(baseToday);
  const tomorrowKey = formatDateKey(addDays(baseToday, 1));
  document.querySelectorAll(".date-tab").forEach((button) => {
    const key = button.dataset.dateTab === "today" ? todayKey : tomorrowKey;
    button.classList.toggle("is-active", selectedTaskDate === key);
  });
  const picker = document.querySelector("#taskDatePicker");
  if (document.activeElement !== picker) picker.value = selectedTaskDate;
  const label = document.querySelector("#taskDateLabel");
  if (selectedTaskDate === todayKey) label.textContent = "오늘 할일";
  else if (selectedTaskDate === tomorrowKey) label.textContent = "내일 할일";
  else label.textContent = `${formatShortDate(new Date(`${selectedTaskDate}T00:00:00`))} 할일`;
}

function renderInfluencerFlow(task) {
  const completed = influencerSteps.filter((step) => task.workflow?.[step.id]).length;
  return `
    <div class="influencer-flow" aria-label="인플루언서 협업 진행 단계">
      <p class="flow-caption">팀원 리스트업 후 ME가 확인하고, 컨택/제품 발송/콘텐츠 업로드까지 추적합니다. ${completed}/${influencerSteps.length}</p>
      <div class="flow-track">
        ${influencerSteps.map((step) => `
          <button class="flow-step ${task.workflow?.[step.id] ? "is-complete" : ""}" type="button" data-step-task="${task.id}" data-step="${step.id}">${step.label}</button>
        `).join("")}
      </div>
    </div>
  `;
}

function getOpenMeetingChecks() {
  return Object.entries(meetingChecklists).flatMap(([key, items]) =>
    items.filter((item) => !item.done).map((item) => ({ key, ...item })),
  );
}

function renderTodaySummary() {
  const today = tasks.filter((task) => task.due === formatDateKey(baseToday) && !task.done).length;
  document.querySelector("#todayCount").textContent = `${today}건`;
  document.querySelector("#todayLabel").textContent = new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric", weekday: "long" }).format(baseToday);
}
function renderFocus() {
  // The right panel is now a single editable checklist; unresolved items live there directly.
}

function renderOwners() {
  // Owner progress panel was removed to keep the sidebar as one checklist.
}

function renderCalendar() {
  if (calendarView === "month") renderMonthCalendar();
  else renderWeekCalendar();
}

function renderWeekCalendar() {
  const weekStart = startOfWeek(baseToday);
  const days = Array.from({ length: 7 }, (_, index) => addDays(weekStart, index));
  const grid = document.querySelector("#calendarGrid");
  const weekdays = document.querySelector("#monthWeekdays");
  document.querySelector("#calendarTitle").textContent = "이번 주 캘린더";
  weekdays.className = "month-weekdays is-visible is-week";
  weekdays.innerHTML = days.map((dateItem) => `<span>${formatWeekday(dateItem)}</span>`).join("");
  grid.className = "calendar-grid week-view";
  grid.innerHTML = days.map((dateItem) => {
    const dateKey = formatDateKey(dateItem);
    const dateEvents = eventsForDate(dateKey);
    const minHeight = Math.max(220, 72 + dateEvents.length * 30);
    return `<article class="day-card ${isSameDate(dateItem, baseToday) ? "is-today" : ""}" data-date="${dateKey}" style="min-height: ${minHeight}px;">${hasWorkLog(dateKey) ? `<span class="worklog-dot" title="업무일지 있음"></span>` : ""}<div class="day-name"><span>${formatShortDate(dateItem)}</span><span class="day-weekday">${formatWeekday(dateItem)}</span></div>${renderEvents(dateEvents, Infinity)}</article>`;
  }).join("");
}

function renderMonthCalendar() {
  const year = visibleMonth.getFullYear();
  const month = visibleMonth.getMonth();
  const firstDay = new Date(year, month, 1);
  const calendarStart = startOfWeek(firstDay);
  const days = Array.from({ length: 42 }, (_, index) => addDays(calendarStart, index));
  const grid = document.querySelector("#calendarGrid");
  const weekdays = document.querySelector("#monthWeekdays");
  document.querySelector("#calendarTitle").textContent = new Intl.DateTimeFormat("ko-KR", { year: "numeric", month: "long" }).format(visibleMonth);
  weekdays.className = "month-weekdays is-visible";
  weekdays.innerHTML = ["일", "월", "화", "수", "목", "금", "토"].map((day) => `<span>${day}</span>`).join("");
  grid.className = "calendar-grid month-view";
  grid.innerHTML = days.map((dateItem) => {
    const muted = dateItem.getMonth() !== month;
    const dateKey = formatDateKey(dateItem);
    return `<article class="day-card ${isSameDate(dateItem, baseToday) ? "is-today" : ""} ${muted ? "is-muted" : ""}" data-date="${dateKey}">${hasWorkLog(dateKey) ? `<span class="worklog-dot" title="업무일지 있음"></span>` : ""}<div class="day-name"><span>${dateItem.getDate()}</span></div>${renderEvents(eventsForDate(dateKey), Infinity)}</article>`;
  }).join("");
}

function renderEvents(events, limit = 4) {
  if (!events.length) return "";
  const visible = events.slice(0, limit);
  const hiddenCount = events.length - visible.length;
  return `${visible.map((event) => {
    const key = eventKey(event);
    return `<div class="event kind-${event.kind}" role="button" tabindex="0" data-event-edit="${event.id || key}" aria-label="${event.title} 일정 수정"><div class="event-line"><span class="event-dot" title="${eventKindLabels[event.kind] || "일정"}"></span><span class="event-time">${event.time}</span><strong>${event.title}</strong><button class="event-remove" type="button" aria-label="${event.title} 일정 삭제" data-event-delete="${event.id || key}">×</button></div></div>`;
  }).join("")}${hiddenCount > 0 ? `<p class="empty">외 ${hiddenCount}건</p>` : ""}`;
}

function eventKey(event) { return `${event.date}|${event.time}|${event.title}`; }
function eventsForDate(dateKey) { return calendarEvents.filter((event) => event.date === dateKey).sort((first, second) => (first.time || "").localeCompare(second.time || "")); }
function startOfWeek(date) { const result = new Date(date); result.setDate(result.getDate() - result.getDay()); return result; }
function addDays(date, days) { const result = new Date(date); result.setDate(result.getDate() + days); return result; }
function formatDateKey(date) { return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`; }
function formatWeekday(date) { return new Intl.DateTimeFormat("ko-KR", { weekday: "short" }).format(date); }
function formatShortDate(date) { return `${date.getMonth() + 1}/${date.getDate()}`; }
function isSameDate(first, second) { return formatDateKey(first) === formatDateKey(second); }

function activateCalendarView(view) {
  calendarView = view;
  viewButtons.forEach((button) => button.classList.toggle("is-active", button.dataset.view === view));
  renderCalendar();
}

function startEditingEvent(eventId) {
  const eventItem = calendarEvents.find((item) => (item.id || eventKey(item)) === eventId);
  if (!eventItem) return;
  editingEventId = eventId;
  document.querySelector("#eventTitle").value = eventItem.title;
  document.querySelector("#eventDate").value = eventItem.date;
  document.querySelector("#eventTime").value = eventItem.time;
  document.querySelector("#eventKind").value = eventItem.kind;
  eventSubmitButton.textContent = "수정 저장";
  eventCancelButton.classList.remove("is-hidden");
  eventForm.classList.add("is-editing");
  eventForm.scrollIntoView({ behavior: "smooth", block: "center" });
}

function resetEventForm(date = formatDateKey(baseToday)) {
  editingEventId = null;
  eventForm.reset();
  document.querySelector("#eventDate").value = date;
  document.querySelector("#eventTime").value = "10:00";
  document.querySelector("#eventKind").value = "meeting";
  eventSubmitButton.textContent = "일정 추가";
  eventCancelButton.classList.add("is-hidden");
  eventForm.classList.remove("is-editing");
}






function startEditingQuickNote(noteId) {
  const note = quickNotes.find((item) => item.id === noteId);
  if (!note) return;
  editingQuickNoteId = noteId;
  scratchNoteText.value = note.text;
  if (scratchNoteCategory) scratchNoteCategory.value = note.category || "";
  scratchNoteSubmitButton.textContent = "수정 저장";
  cancelScratchNoteEditButton.classList.remove("is-hidden");
  scratchNoteText.focus();
}

function resetQuickNoteForm() {
  editingQuickNoteId = null;
  scratchNoteForm.reset();
  scratchNoteSubmitButton.textContent = "메모 저장";
  cancelScratchNoteEditButton.classList.add("is-hidden");
}
scratchNoteForm?.addEventListener("submit", (event) => {
  event.preventDefault();
  const text = scratchNoteText.value.trim();
  if (!text) return;
  const category = scratchNoteCategory?.value.trim() || "";
  if (editingQuickNoteId) {
    quickNotes = quickNotes.map((note) => note.id === editingQuickNoteId ? { ...note, text, category, updatedAt: formatDateKey(baseToday) } : note);
    selectedQuickNoteId = editingQuickNoteId;
  } else {
    const id = crypto.randomUUID();
    quickNotes.unshift({ id, text, category, createdAt: formatDateKey(baseToday) });
    selectedQuickNoteId = id;
  }
  openNoteCategories.add(category || UNCATEGORIZED);
  saveQuickNotes();
  resetQuickNoteForm();
  renderQuickNotes();
});

clearScratchNoteButton?.addEventListener("click", () => {
  scratchNoteText.value = "";
  scratchNoteText.focus();
});

cancelScratchNoteEditButton?.addEventListener("click", () => resetQuickNoteForm());

scratchNoteList?.addEventListener("click", (event) => {
  const folder = event.target.closest("[data-note-folder]")?.dataset.noteFolder;
  if (folder !== undefined) {
    if (openNoteCategories.has(folder)) openNoteCategories.delete(folder);
    else openNoteCategories.add(folder);
    renderQuickNotes();
    return;
  }
  const selectId = event.target.closest("[data-note-select]")?.dataset.noteSelect;
  if (!selectId) return;
  selectedQuickNoteId = selectId;
  renderQuickNotes();
});

scratchNoteDetail?.addEventListener("click", (event) => {
  if (event.target.closest("a")) return;
  const editId = event.target.closest("[data-note-edit]")?.dataset.noteEdit;
  const deleteId = event.target.closest("[data-note-delete]")?.dataset.noteDelete;
  if (editId) {
    startEditingQuickNote(editId);
    return;
  }
  if (!deleteId) return;
  quickNotes = quickNotes.filter((note) => note.id !== deleteId);
  if (selectedQuickNoteId === deleteId) selectedQuickNoteId = null;
  if (editingQuickNoteId === deleteId) resetQuickNoteForm();
  saveQuickNotes();
  renderQuickNotes();
});

workLogDate?.addEventListener("change", () => {
  if (!workLogDate.value) return;
  loadWorkLogForDate(workLogDate.value);
});

workLogForm?.addEventListener("submit", (event) => {
  event.preventDefault();
  const date = workLogDate.value;
  const text = workLogText.value.trim();
  if (!date || !text) return;
  const updatedAt = new Date().toISOString();
  const exists = workLogs.some((log) => log.date === date);
  workLogs = exists
    ? workLogs.map((log) => (log.date === date ? { ...log, text, updatedAt } : log))
    : [...workLogs, { date, text, updatedAt }];
  saveWorkLogs();
  renderWorkLogs();
  renderCalendar();
  loadWorkLogForDate(date);
});

workLogList?.addEventListener("click", (event) => {
  const editDate = event.target.closest("[data-worklog-edit]")?.dataset.worklogEdit;
  const deleteDate = event.target.closest("[data-worklog-delete]")?.dataset.worklogDelete;
  if (editDate) {
    openWorkLogForDate(editDate);
    return;
  }
  if (!deleteDate) return;
  workLogs = workLogs.filter((log) => log.date !== deleteDate);
  saveWorkLogs();
  renderWorkLogs();
  renderCalendar();
  if (workLogDate.value === deleteDate) loadWorkLogForDate(deleteDate);
});

meetingNoteWeek?.addEventListener("change", () => {
  if (!meetingNoteWeek.value) return;
  loadMeetingNoteForWeek(meetingNoteWeek.value);
});

meetingNoteForm?.addEventListener("submit", (event) => {
  event.preventDefault();
  const weekStart = meetingNoteWeek.value;
  const text = meetingNoteText.value.trim();
  if (!weekStart || !text) return;
  const updatedAt = new Date().toISOString();
  const exists = meetingNotes.some((note) => note.weekStart === weekStart);
  meetingNotes = exists
    ? meetingNotes.map((note) => (note.weekStart === weekStart ? { ...note, text, updatedAt } : note))
    : [...meetingNotes, { weekStart, text, updatedAt }];
  saveMeetingNotes();
  renderMeetingNotes();
  loadMeetingNoteForWeek(weekStart);
});

meetingNoteList?.addEventListener("click", (event) => {
  const editWeek = event.target.closest("[data-meeting-edit]")?.dataset.meetingEdit;
  const deleteWeek = event.target.closest("[data-meeting-delete]")?.dataset.meetingDelete;
  if (editWeek) {
    meetingNoteWeek.value = editWeek;
    loadMeetingNoteForWeek(editWeek);
    meetingNoteText.focus();
    meetingNoteForm.scrollIntoView({ behavior: "smooth", block: "center" });
    return;
  }
  if (!deleteWeek) return;
  meetingNotes = meetingNotes.filter((note) => note.weekStart !== deleteWeek);
  saveMeetingNotes();
  renderMeetingNotes();
  if (meetingNoteWeek.value === deleteWeek) loadMeetingNoteForWeek(deleteWeek);
});

toggleWorkLogListButton?.addEventListener("click", () => {
  workLogList.hidden = !workLogList.hidden;
  toggleWorkLogListButton.textContent = workLogList.hidden ? "지난 일지 보기" : "지난 일지 숨기기";
});

toggleMeetingNoteListButton?.addEventListener("click", () => {
  meetingNoteList.hidden = !meetingNoteList.hidden;
  toggleMeetingNoteListButton.textContent = meetingNoteList.hidden ? "지난 노트 보기" : "지난 노트 숨기기";
});

importWorkLogsButton?.addEventListener("click", () => {
  if (!meetingNoteWeek.value) return;
  const weekDates = new Set(weekDatesFromMonday(meetingNoteWeek.value));
  const entries = workLogs.filter((log) => weekDates.has(log.date)).sort((first, second) => first.date.localeCompare(second.date));
  if (!entries.length) {
    meetingNoteText.value = "해당 주에 작성된 업무일지가 없습니다.";
    return;
  }
  meetingNoteText.value = entries.map((log) => {
    const logDate = new Date(`${log.date}T00:00:00`);
    return `[${formatShortDate(logDate)} ${formatWeekday(logDate)}]\n${log.text}`;
  }).join("\n\n");
});

memoCheckForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const text = document.querySelector("#memoCheckText").value.trim();
  const when = document.querySelector("#memoCheckWhen").value;
  if (!text) return;
  const anchor = computeWhenAnchor(when);
  memoChecks.unshift({ id: crypto.randomUUID(), text, when, ...(anchor ? { whenUnit: anchor.unit, whenKey: anchor.key } : {}), done: false });
  saveMemoChecks();
  memoCheckForm.reset();
  render();
});

memoCheckList.addEventListener("click", (event) => {
  const toggleId = event.target.closest("[data-memo-toggle]")?.dataset.memoToggle;
  const deleteId = event.target.closest("[data-memo-delete]")?.dataset.memoDelete;
  if (toggleId) memoChecks = memoChecks.map((item) => {
    if (item.id !== toggleId) return item;
    const nextDone = !item.done;
    return { ...item, done: nextDone, completedAt: nextDone ? formatDateKey(baseToday) : undefined, completedMonth: nextDone ? formatMonthKey(baseToday) : undefined };
  });
  if (deleteId) memoChecks = memoChecks.filter((item) => item.id !== deleteId);
  saveMemoChecks();
  render();
});

monthlyProgressTabs?.addEventListener("click", (event) => {
  const month = event.target.closest("[data-progress-month]")?.dataset.progressMonth;
  if (!month) return;
  activeProgressMonth = month;
  renderMonthlyProgress();
  renderQuickNotes();
});
eventForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const title = document.querySelector("#eventTitle").value.trim();
  const date = document.querySelector("#eventDate").value;
  const time = document.querySelector("#eventTime").value;
  const kind = document.querySelector("#eventKind").value;
  if (!title || !date || !time) return;
  if (editingEventId) {
    const original = calendarEvents.find((eventItem) => (eventItem.id || eventKey(eventItem)) === editingEventId);
    if (original) {
      const oldKey = eventKey(original);
      const nextId = original.id || crypto.randomUUID();
      calendarEvents = calendarEvents.map((eventItem) => (eventItem.id || eventKey(eventItem)) === editingEventId ? normalizeCalendarEvent({ id: nextId, date, time, title, kind }) : eventItem).filter(Boolean);
      const newKey = eventKey({ date, time, title });
      if (oldKey !== newKey && meetingChecklists[oldKey]) {
        meetingChecklists[newKey] = meetingChecklists[oldKey];
        delete meetingChecklists[oldKey];
        saveMeetingChecklists();
      }
    }
  } else {
    calendarEvents.push(normalizeCalendarEvent({ id: crypto.randomUUID(), date, time, title, kind }));
  }
  saveCalendarEvents();
  resetEventForm(date);
  visibleMonth = new Date(`${date}T00:00:00`);
  activateCalendarView("month");
});
taskForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const title = document.querySelector("#taskTitle").value.trim();
  if (!title) return;
  const taskId = crypto.randomUUID();
  tasks.unshift(normalizeTask({ id: taskId, title, owner: "ME", priority: "medium", category: "general", due: selectedTaskDate, done: false, type: "task" }));
  taskForm.reset();
  setTaskFilter("all");
  saveTasks();
  render();
});

document.querySelectorAll(".date-tab").forEach((button) => {
  button.addEventListener("click", () => {
    selectedTaskDate = button.dataset.dateTab === "today" ? formatDateKey(baseToday) : formatDateKey(addDays(baseToday, 1));
    renderTasks();
    renderTaskDateTabs();
  });
});
document.querySelector("#taskDatePicker").addEventListener("change", (event) => {
  if (!event.target.value) return;
  selectedTaskDate = event.target.value;
  renderTasks();
  renderTaskDateTabs();
});

document.querySelector("#calendarGrid").addEventListener("click", (event) => {
  const eventRemove = event.target.closest("[data-event-delete]");
  const eventEdit = event.target.closest("[data-event-edit]");
  if (eventRemove) {
    const eventId = eventRemove.dataset.eventDelete;
    const removed = calendarEvents.find((eventItem) => (eventItem.id || eventKey(eventItem)) === eventId);
    if (removed) delete meetingChecklists[eventKey(removed)];
    calendarEvents = calendarEvents.filter((eventItem) => (eventItem.id || eventKey(eventItem)) !== eventId);
    saveCalendarEvents();
    saveMeetingChecklists();
    render();
    return;
  }
  if (eventEdit && !event.target.closest("button, input, form")) {
    startEditingEvent(eventEdit.dataset.eventEdit);
    return;
  }
  const dayCard = event.target.closest(".day-card");
  if (dayCard?.dataset.date && !event.target.closest("[data-event-edit], [data-event-delete], button")) {
    openWorkLogForDate(dayCard.dataset.date);
  }
});

taskList.addEventListener("click", (event) => {
  const toggleId = event.target.closest("[data-toggle]")?.dataset.toggle;
  const deleteId = event.target.closest("[data-delete]")?.dataset.delete;
  const stepButton = event.target.closest("[data-step-task]");
  if (toggleId) tasks = tasks.map((task) => (task.id === toggleId ? { ...task, done: !task.done } : task));
  if (deleteId) tasks = tasks.filter((task) => task.id !== deleteId);
  if (stepButton) {
    const taskId = stepButton.dataset.stepTask;
    const stepId = stepButton.dataset.step;
    tasks = tasks.map((task) => task.id === taskId ? normalizeTask({ ...task, workflow: { ...task.workflow, [stepId]: !task.workflow?.[stepId] } }) : task);
  }
  saveTasks();
  render();
});

filters.forEach((button) => {
  button.addEventListener("click", () => {
    setTaskFilter(button.dataset.filter);
    renderTasks();
  });
});

viewButtons.forEach((button) => button.addEventListener("click", () => activateCalendarView(button.dataset.view)));
prevMonthButton.addEventListener("click", () => { visibleMonth = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() - 1, 1); activateCalendarView("month"); });
nextMonthButton.addEventListener("click", () => { visibleMonth = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + 1, 1); activateCalendarView("month"); });
todayButton.addEventListener("click", () => { visibleMonth = new Date(baseToday.getFullYear(), baseToday.getMonth(), 1); activateCalendarView("month"); });
eventCancelButton.addEventListener("click", () => resetEventForm(document.querySelector("#eventDate").value || formatDateKey(baseToday)));

document.querySelector("#calendarGrid").addEventListener("keydown", (event) => {
  if (event.key !== "Enter" && event.key !== " ") return;
  const eventEdit = event.target.closest("[data-event-edit]");
  if (!eventEdit) return;
  event.preventDefault();
  startEditingEvent(eventEdit.dataset.eventEdit);
});

resetButton.addEventListener("click", () => { tasks = []; calendarEvents = []; meetingChecklists = {}; memoChecks = []; quickNotes = []; workLogs = []; meetingNotes = []; resetEventForm(); saveTasks(); saveCalendarEvents(); saveMeetingChecklists(); saveMemoChecks(); saveQuickNotes(); saveWorkLogs(); saveMeetingNotes(); render(); });

const VIEW_STORAGE_KEY = "dashboard-view";
const DASHBOARD_VIEWS = ["planner", "memo", "meeting"];
const dashboardMain = document.querySelector(".dashboard");

function setDashboardView(view, { remember = true } = {}) {
  const next = DASHBOARD_VIEWS.includes(view) ? view : "planner";
  if (dashboardMain) dashboardMain.dataset.view = next;
  document.querySelectorAll("[data-view-tab]").forEach((tab) => {
    const active = tab.dataset.viewTab === next;
    tab.classList.toggle("is-active", active);
    tab.setAttribute("aria-selected", String(active));
  });
  if (!remember) return;
  try { localStorage.setItem(VIEW_STORAGE_KEY, next); } catch {}
  history.replaceState(null, "", next === "planner" ? location.pathname + location.search : `#${next}`);
}

document.querySelectorAll("[data-view-tab]").forEach((tab) => {
  tab.addEventListener("click", () => {
    setDashboardView(tab.dataset.viewTab);
    window.scrollTo({ top: 0 });
  });
});

let initialView = location.hash.slice(1) || "planner";
if (!location.hash) {
  try { initialView = localStorage.getItem(VIEW_STORAGE_KEY) || initialView; } catch {}
}
setDashboardView(initialView, { remember: false });

render();
startFirebaseSync();
