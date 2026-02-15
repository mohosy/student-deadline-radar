const STORAGE_KEY = "student-deadline-radar.tasks.v1";

const taskForm = document.getElementById("taskForm");
const taskListEl = document.getElementById("taskList");
const heatmapEl = document.getElementById("heatmap");
const radarPanel = document.getElementById("radarPanel");
const planEl = document.getElementById("todayPlan");
const availableMinutesInput = document.getElementById("availableMinutes");

const openTaskCountEl = document.getElementById("openTaskCount");
const overdueTaskCountEl = document.getElementById("overdueTaskCount");
const minutesDueSevenEl = document.getElementById("minutesDueSeven");

const exportBtn = document.getElementById("exportBtn");
const importFile = document.getElementById("importFile");
const generatePlanBtn = document.getElementById("generatePlanBtn");

let tasks = loadTasks();
let filter = "all";

function loadTasks() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveTasks() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
}

function formatDateShort(iso) {
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));
}

function daysUntil(iso) {
  const now = Date.now();
  const due = new Date(iso).getTime();
  return (due - now) / (1000 * 60 * 60 * 24);
}

function countdownLabel(iso) {
  const diffHours = (new Date(iso).getTime() - Date.now()) / (1000 * 60 * 60);
  if (diffHours < 0) {
    const h = Math.max(1, Math.round(Math.abs(diffHours)));
    return `Overdue ${h}h`;
  }
  if (diffHours < 1) return "Due <1h";
  if (diffHours < 24) return `Due ${Math.round(diffHours)}h`;
  return `Due ${Math.round(diffHours / 24)}d`;
}

function scoreTask(task) {
  const days = daysUntil(task.dueAt);

  let timePressure;
  if (days < 0) {
    timePressure = 240 + Math.min(96, Math.abs(days) * 24) * 2;
  } else {
    timePressure = Math.max(0, 190 - days * 22);
  }

  const weightPressure = Number(task.weight) * 20;
  const difficultyPressure = Number(task.difficulty) * 14;
  const sizePressure = Math.min(Number(task.estimateMin), 300) / 5;
  const progressCredit = (task.sessionsDone || 0) * 12;

  return Math.round(timePressure + weightPressure + difficultyPressure + sizePressure - progressCredit);
}

function getOpenTasksSorted() {
  return tasks
    .filter((task) => !task.done)
    .sort((a, b) => scoreTask(b) - scoreTask(a));
}

function isToday(date) {
  const now = new Date();
  return (
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()
  );
}

function getFilteredTasks(sortedOpenTasks) {
  if (filter === "all") return sortedOpenTasks;
  if (filter === "done") return tasks.filter((t) => t.done);

  return sortedOpenTasks.filter((task) => {
    const due = new Date(task.dueAt);
    if (filter === "today") return isToday(due);
    if (filter === "overdue") return due.getTime() < Date.now();
    return true;
  });
}

function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function renderStats(sortedOpen) {
  const overdue = sortedOpen.filter((task) => new Date(task.dueAt).getTime() < Date.now()).length;
  const weekCutoff = Date.now() + 7 * 24 * 60 * 60 * 1000;
  const minutesDueSeven = sortedOpen
    .filter((task) => new Date(task.dueAt).getTime() <= weekCutoff)
    .reduce((sum, task) => sum + Number(task.estimateMin), 0);

  openTaskCountEl.textContent = String(sortedOpen.length);
  overdueTaskCountEl.textContent = String(overdue);
  minutesDueSevenEl.textContent = String(minutesDueSeven);
}

function renderRadar(sortedOpen) {
  if (!sortedOpen.length) {
    radarPanel.innerHTML = `
      <h2>Radar Ping</h2>
      <p class="muted">No active deadlines yet.</p>
    `;
    return;
  }

  const top = sortedOpen[0];
  const score = scoreTask(top);
  const level = score >= 250 ? "high" : score >= 170 ? "medium" : "low";
  const className = level === "high" ? "danger" : "safe";
  const text =
    level === "high"
      ? "Immediate action recommended"
      : level === "medium"
        ? "Should be worked on today"
        : "Stable but keep momentum";

  radarPanel.innerHTML = `
    <h2>Radar Ping</h2>
    <p class="ping-title">${escapeHtml(top.course)} - ${escapeHtml(top.title)}</p>
    <p class="ping-meta">${countdownLabel(top.dueAt)} | Score ${score}</p>
    <p class="${className}">${text}</p>
  `;
}

function renderTaskList(filteredTasks) {
  if (!filteredTasks.length) {
    taskListEl.innerHTML = '<p class="empty">No tasks for this filter.</p>';
    return;
  }

  taskListEl.innerHTML = filteredTasks
    .map((task) => {
      const score = scoreTask(task);
      return `
        <article class="task-item ${task.done ? "done" : ""}">
          <div>
            <p class="tag-row">${escapeHtml(task.course)} <span>${countdownLabel(task.dueAt)}</span></p>
            <h3>${escapeHtml(task.title)}</h3>
            <p class="task-line">Due ${formatDateShort(task.dueAt)} | Est ${task.estimateMin}m | Difficulty ${task.difficulty}/5 | Weight ${task.weight}/5</p>
            <p class="task-line">Urgency score: ${score} | Focus sessions done: ${task.sessionsDone || 0}</p>
          </div>
          <div class="task-actions">
            <button class="btn" data-action="session" data-id="${task.id}" type="button">+ Focus Session</button>
            <button class="btn" data-action="toggle" data-id="${task.id}" type="button">${task.done ? "Reopen" : "Mark Done"}</button>
            <button class="btn" data-action="delete" data-id="${task.id}" type="button">Delete</button>
          </div>
        </article>
      `;
    })
    .join("");

  taskListEl.querySelectorAll("button[data-action]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const { action, id } = btn.dataset;
      if (!action || !id) return;
      if (action === "delete") deleteTask(id);
      if (action === "toggle") toggleTaskDone(id);
      if (action === "session") addSession(id);
    });
  });
}

function bucketLoad(value) {
  if (value === 0) return "#fffdf9";
  if (value <= 60) return "#d8f4ee";
  if (value <= 120) return "#aee8d9";
  if (value <= 180) return "#ffd7bb";
  if (value <= 260) return "#ffbe92";
  return "#ff9a62";
}

function renderHeatmap() {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const buckets = [];
  for (let i = 0; i < 14; i += 1) {
    const day = new Date(today);
    day.setDate(today.getDate() + i);
    const dayStart = day.getTime();
    const dayEnd = dayStart + 24 * 60 * 60 * 1000;

    const dueTasks = tasks.filter((task) => {
      if (task.done) return false;
      const due = new Date(task.dueAt).getTime();
      return due >= dayStart && due < dayEnd;
    });

    const minutes = dueTasks.reduce((sum, task) => sum + Number(task.estimateMin), 0);

    buckets.push({ day, minutes, count: dueTasks.length });
  }

  heatmapEl.innerHTML = buckets
    .map((bucket) => {
      const dateLabel = new Intl.DateTimeFormat(undefined, {
        weekday: "short",
        month: "numeric",
        day: "numeric",
      }).format(bucket.day);
      const plural = bucket.count === 1 ? "task" : "tasks";
      return `
        <article class="heat-cell" style="background:${bucketLoad(bucket.minutes)};">
          <p class="date">${dateLabel}</p>
          <p class="mins">${bucket.minutes}m</p>
          <p class="count">${bucket.count} ${plural}</p>
        </article>
      `;
    })
    .join("");
}

function buildTodayPlan() {
  const available = parseInt(availableMinutesInput.value, 10);
  if (Number.isNaN(available) || available <= 0) {
    planEl.innerHTML = '<p class="muted">Enter available minutes first.</p>';
    return;
  }

  let remaining = available;
  const sorted = getOpenTasksSorted();
  const blocks = [];

  for (const task of sorted) {
    if (remaining <= 0) break;

    const suggested = Math.min(remaining, Math.max(25, Math.min(90, Number(task.estimateMin) / 2)));
    blocks.push({
      task,
      blockMin: Math.round(suggested / 5) * 5,
    });

    remaining -= suggested;
  }

  if (!blocks.length) {
    planEl.innerHTML = '<p class="muted">No open tasks to plan.</p>';
    return;
  }

  planEl.innerHTML = blocks
    .map(({ task, blockMin }, idx) => {
      return `
        <article class="plan-item">
          <p class="top">${idx + 1}. ${escapeHtml(task.course)} - ${escapeHtml(task.title)}</p>
          <p class="meta">Study block: ${blockMin} min | ${countdownLabel(task.dueAt)} | score ${scoreTask(task)}</p>
        </article>
      `;
    })
    .join("");
}

function deleteTask(id) {
  tasks = tasks.filter((task) => task.id !== id);
  saveTasks();
  renderAll();
}

function toggleTaskDone(id) {
  tasks = tasks.map((task) => (task.id === id ? { ...task, done: !task.done } : task));
  saveTasks();
  renderAll();
}

function addSession(id) {
  tasks = tasks.map((task) =>
    task.id === id ? { ...task, sessionsDone: (task.sessionsDone || 0) + 1 } : task,
  );
  saveTasks();
  renderAll();
}

function renderAll() {
  const sortedOpen = getOpenTasksSorted();
  const filtered = getFilteredTasks(sortedOpen);
  renderStats(sortedOpen);
  renderRadar(sortedOpen);
  renderTaskList(filtered);
  renderHeatmap();
}

function bindEvents() {
  taskForm.addEventListener("submit", (event) => {
    event.preventDefault();

    const course = document.getElementById("course").value.trim();
    const title = document.getElementById("title").value.trim();
    const dueAtRaw = document.getElementById("dueAt").value;
    const estimateMin = parseInt(document.getElementById("estimateMin").value, 10);
    const difficulty = parseInt(document.getElementById("difficulty").value, 10);
    const weight = parseInt(document.getElementById("weight").value, 10);

    if (!course || !title || !dueAtRaw) return;
    if ([estimateMin, difficulty, weight].some((v) => Number.isNaN(v))) return;

    tasks.push({
      id: crypto.randomUUID(),
      course,
      title,
      dueAt: new Date(dueAtRaw).toISOString(),
      estimateMin,
      difficulty,
      weight,
      sessionsDone: 0,
      done: false,
      createdAt: new Date().toISOString(),
    });

    saveTasks();
    renderAll();

    taskForm.reset();
    document.getElementById("estimateMin").value = "120";
    document.getElementById("difficulty").value = "3";
    document.getElementById("weight").value = "3";
  });

  document.querySelectorAll(".chip[data-filter]").forEach((chip) => {
    chip.addEventListener("click", () => {
      filter = chip.dataset.filter || "all";
      document.querySelectorAll(".chip[data-filter]").forEach((el) => el.classList.remove("is-active"));
      chip.classList.add("is-active");
      renderAll();
    });
  });

  generatePlanBtn.addEventListener("click", buildTodayPlan);

  availableMinutesInput.addEventListener("change", buildTodayPlan);

  exportBtn.addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(tasks, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "student-deadline-radar-backup.json";
    a.click();
    URL.revokeObjectURL(url);
  });

  importFile.addEventListener("change", async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (Array.isArray(parsed)) {
        tasks = parsed;
        saveTasks();
        renderAll();
      }
    } catch {
      // ignore invalid import
    }

    importFile.value = "";
  });
}

bindEvents();
renderAll();
buildTodayPlan();
