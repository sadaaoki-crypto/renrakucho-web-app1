const STORAGE_KEY = "kodomoen-renrakucho-v1";
const API_STATE_URL = "/api/state";

const defaultStaff = [
  { id: "u-director", name: "園長先生", role: "園長" },
  { id: "u-lead", name: "主任先生", role: "主任" },
  { id: "u-sato", name: "佐藤先生", role: "職員" },
  { id: "u-suzuki", name: "鈴木先生", role: "職員" },
];

const sampleNotices = [
  {
    id: "n-sample-1",
    date: todayString(),
    title: "朝の受け入れ時の確認",
    body: "発熱や咳がある場合は、受け入れ時に主任へ声をかけてください。",
    writerId: "u-lead",
    writerName: "主任先生",
    createdById: "u-lead",
    createdByName: "主任先生",
    createdAt: new Date().toISOString(),
    status: "確認中",
    views: [],
  },
];

let state = createInitialState();
let currentUser = null;
let currentFilter = "today";
let speechRecognition = null;
let isListening = false;

const elements = {
  loginScreen: document.querySelector("#loginScreen"),
  appScreen: document.querySelector("#appScreen"),
  loginUser: document.querySelector("#loginUser"),
  loginButton: document.querySelector("#loginButton"),
  logoutButton: document.querySelector("#logoutButton"),
  currentUserName: document.querySelector("#currentUserName"),
  currentUserRole: document.querySelector("#currentUserRole"),
  adminTabButton: document.querySelector("#adminTabButton"),
  noticeForm: document.querySelector("#noticeForm"),
  noticeDate: document.querySelector("#noticeDate"),
  noticeTime: document.querySelector("#noticeTime"),
  writerSelect: document.querySelector("#writerSelect"),
  noticeTitle: document.querySelector("#noticeTitle"),
  noticeBody: document.querySelector("#noticeBody"),
  pencilField: document.querySelector("#pencilField"),
  pencilModeButton: document.querySelector("#pencilModeButton"),
  voiceInputButton: document.querySelector("#voiceInputButton"),
  voiceStatus: document.querySelector("#voiceStatus"),
  noticeStatus: document.querySelector("#noticeStatus"),
  noticeList: document.querySelector("#noticeList"),
  noticeCountText: document.querySelector("#noticeCountText"),
  staffForm: document.querySelector("#staffForm"),
  editingStaffId: document.querySelector("#editingStaffId"),
  staffNameInput: document.querySelector("#staffNameInput"),
  staffRoleInput: document.querySelector("#staffRoleInput"),
  staffSubmitButton: document.querySelector("#staffSubmitButton"),
  staffCancelButton: document.querySelector("#staffCancelButton"),
  staffTableBody: document.querySelector("#staffTableBody"),
  noticeDialog: document.querySelector("#noticeDialog"),
  closeDialogButton: document.querySelector("#closeDialogButton"),
  dialogDate: document.querySelector("#dialogDate"),
  dialogTitle: document.querySelector("#dialogTitle"),
  dialogWriter: document.querySelector("#dialogWriter"),
  dialogCreatedBy: document.querySelector("#dialogCreatedBy"),
  dialogCreatedAt: document.querySelector("#dialogCreatedAt"),
  dialogStatus: document.querySelector("#dialogStatus"),
  dialogBody: document.querySelector("#dialogBody"),
  dialogViews: document.querySelector("#dialogViews"),
  dialogReadUsers: document.querySelector("#dialogReadUsers"),
  dialogUnreadUsers: document.querySelector("#dialogUnreadUsers"),
  toast: document.querySelector("#toast"),
};

initialize();

async function initialize() {
  state = await loadState();
  renderLoginUsers();
  updateAutoDateTime();
  window.setInterval(updateAutoDateTime, 30000);
  window.setInterval(refreshStateFromServer, 10000);
  setupVoiceInput();
  bindEvents();
}

function bindEvents() {
  elements.loginButton.addEventListener("click", login);
  elements.logoutButton.addEventListener("click", logout);
  elements.noticeForm.addEventListener("submit", saveNotice);
  elements.pencilModeButton.addEventListener("click", togglePencilMode);
  elements.voiceInputButton.addEventListener("click", toggleVoiceInput);
  elements.staffForm.addEventListener("submit", saveStaff);
  elements.staffCancelButton.addEventListener("click", resetStaffForm);
  elements.closeDialogButton.addEventListener("click", () => elements.noticeDialog.close());
  window.addEventListener("resize", updateAdminAccessDisplay);

  document.querySelectorAll("[data-tab]").forEach((button) => {
    button.addEventListener("click", () => showTab(button.dataset.tab));
  });

  document.querySelectorAll("[data-tab-shortcut]").forEach((button) => {
    button.addEventListener("click", () => showTab(button.dataset.tabShortcut));
  });

  document.querySelectorAll("[data-filter]").forEach((button) => {
    button.addEventListener("click", () => {
      currentFilter = button.dataset.filter;
      document.querySelectorAll("[data-filter]").forEach((item) => item.classList.remove("active"));
      button.classList.add("active");
      renderNotices();
    });
  });
}

function createInitialState() {
  return {
    staff: defaultStaff.map((person) => ({ ...person })),
    notices: sampleNotices.map((notice) => ({ ...notice, views: [...notice.views] })),
  };
}

async function loadState() {
  const sharedState = await loadSharedState();
  if (sharedState) return sharedState;

  const saved = localStorage.getItem(STORAGE_KEY);

  if (!saved) {
    return createInitialState();
  }

  try {
    const parsed = JSON.parse(saved);
    return {
      staff: Array.isArray(parsed.staff) && parsed.staff.length ? parsed.staff : defaultStaff,
      notices: Array.isArray(parsed.notices) ? parsed.notices : [],
    };
  } catch {
    return createInitialState();
  }
}

async function loadSharedState() {
  if (location.protocol === "file:") return null;

  try {
    const response = await fetch(API_STATE_URL, { cache: "no-store" });
    if (!response.ok) return null;
    return normalizeState(await response.json());
  } catch {
    return null;
  }
}

function normalizeState(value) {
  return {
    staff: Array.isArray(value.staff) && value.staff.length ? value.staff : defaultStaff,
    notices: Array.isArray(value.notices) ? value.notices : [],
  };
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));

  if (location.protocol === "file:") return;

  fetch(API_STATE_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(state),
  }).catch(() => {
    showToast("共有保存に失敗しました。この端末内には保存されています。");
  });
}

async function refreshStateFromServer() {
  if (!currentUser || location.protocol === "file:") return;

  const sharedState = await loadSharedState();
  if (!sharedState) return;

  state = sharedState;
  const updatedUser = state.staff.find((person) => person.id === currentUser.id);
  if (updatedUser) {
    currentUser = updatedUser;
    elements.currentUserName.textContent = currentUser.name;
    elements.currentUserRole.textContent = currentUser.role;
  }

  renderLoginUsers();
  renderWriterOptions();
  renderNotices();
  renderStaffTable();
  updateAdminAccessDisplay();
}

function renderLoginUsers() {
  elements.loginUser.innerHTML = state.staff
    .map((person) => `<option value="${person.id}">${escapeHtml(person.name)}（${person.role}）</option>`)
    .join("");
}

function login() {
  const userId = elements.loginUser.value;
  currentUser = state.staff.find((person) => person.id === userId);

  if (!currentUser) {
    showToast("職員を選んでください。");
    return;
  }

  elements.loginScreen.classList.add("hidden");
  elements.appScreen.classList.remove("hidden");
  elements.currentUserName.textContent = currentUser.name;
  elements.currentUserRole.textContent = currentUser.role;
  updateAdminAccessDisplay();
  renderWriterOptions();
  renderNotices();
  renderStaffTable();
  showTab("noticesTab");
}

function logout() {
  currentUser = null;
  elements.appScreen.classList.add("hidden");
  elements.loginScreen.classList.remove("hidden");
  elements.noticeDialog.close();
}

function canUseAdmin() {
  return currentUser && ["園長", "主任"].includes(currentUser.role) && isDesktopForAdmin();
}

function isDesktopForAdmin() {
  const userAgent = navigator.userAgent || "";
  const isIPad = /iPad/.test(userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isMobileOrTablet = /iPhone|iPod|Android|Mobile|Tablet/.test(userAgent);

  return !isIPad && !isMobileOrTablet && window.matchMedia("(min-width: 900px)").matches;
}

function updateAdminAccessDisplay() {
  elements.adminTabButton.classList.toggle("hidden", !canUseAdmin());

  const adminPanelIsOpen = !document.querySelector("#adminTab").classList.contains("hidden");
  if (adminPanelIsOpen && !canUseAdmin()) {
    showTab("noticesTab");
  }
}

function showTab(tabId) {
  if (tabId === "adminTab" && !canUseAdmin()) {
    showToast("管理画面はパソコンの園長・主任だけが使えます。");
    tabId = "noticesTab";
  }

  document.querySelectorAll(".tab-panel").forEach((panel) => {
    panel.classList.toggle("hidden", panel.id !== tabId);
  });

  document.querySelectorAll(".tab-button").forEach((button) => {
    button.classList.toggle("active", button.dataset.tab === tabId);
  });

  if (tabId === "formTab") {
    updateAutoDateTime();
  }
}

function renderWriterOptions() {
  elements.writerSelect.innerHTML = state.staff
    .map((person) => `<option value="${person.id}">${escapeHtml(person.name)}</option>`)
    .join("");

  if (currentUser) {
    elements.writerSelect.value = currentUser.id;
  }
}

function saveNotice(event) {
  event.preventDefault();
  const createdAt = new Date();
  updateAutoDateTime(createdAt);

  const writer = state.staff.find((person) => person.id === elements.writerSelect.value);

  if (!writer || !currentUser) {
    showToast("記入者を選んでください。");
    return;
  }

  const notice = {
    id: createId(),
    date: dateInputValue(createdAt),
    title: elements.noticeTitle.value.trim(),
    body: elements.noticeBody.value.trim(),
    writerId: writer.id,
    writerName: writer.name,
    createdById: currentUser.id,
    createdByName: currentUser.name,
    createdAt: createdAt.toISOString(),
    status: elements.noticeStatus.value,
    views: [],
  };

  state.notices.unshift(notice);
  saveState();
  elements.noticeForm.reset();
  updateAutoDateTime();
  elements.writerSelect.value = currentUser.id;
  renderNotices();
  showTab("noticesTab");
  showToast("連絡を登録しました。");
}

function updateAutoDateTime(date = new Date()) {
  elements.noticeDate.value = dateInputValue(date);
  elements.noticeTime.value = timeDisplayValue(date);
}

function togglePencilMode() {
  const isExpanded = elements.pencilField.classList.toggle("expanded");
  elements.pencilModeButton.textContent = isExpanded ? "通常サイズに戻す" : "手書き入力モード";
  elements.noticeBody.focus();
  elements.noticeBody.scrollIntoView({ behavior: "smooth", block: "center" });
}

function setupVoiceInput() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

  if (!SpeechRecognition) {
    elements.voiceInputButton.disabled = true;
    elements.voiceStatus.textContent =
      "このブラウザでは音声入力ボタンが使えません。iPadのキーボードにあるマイクボタンを使ってください。";
    return;
  }

  speechRecognition = new SpeechRecognition();
  speechRecognition.lang = "ja-JP";
  speechRecognition.interimResults = false;
  speechRecognition.continuous = true;

  speechRecognition.addEventListener("result", (event) => {
    const spokenText = Array.from(event.results)
      .slice(event.resultIndex)
      .map((result) => result[0].transcript)
      .join("");

    appendToNoticeBody(spokenText);
  });

  speechRecognition.addEventListener("start", () => {
    isListening = true;
    elements.voiceInputButton.textContent = "音声入力を止める";
    elements.voiceInputButton.classList.add("listening");
    elements.voiceStatus.textContent = "聞き取り中です。話した内容が内容欄に入ります。";
  });

  speechRecognition.addEventListener("end", () => {
    isListening = false;
    elements.voiceInputButton.textContent = "音声入力";
    elements.voiceInputButton.classList.remove("listening");
    elements.voiceStatus.textContent = "音声入力を止めました。続ける場合はもう一度押してください。";
  });

  speechRecognition.addEventListener("error", (event) => {
    isListening = false;
    elements.voiceInputButton.textContent = "音声入力";
    elements.voiceInputButton.classList.remove("listening");
    elements.voiceStatus.textContent = voiceErrorMessage(event.error);
  });
}

function toggleVoiceInput() {
  if (!speechRecognition) {
    showToast("このブラウザでは音声入力ボタンが使えません。");
    return;
  }

  if (isListening) {
    speechRecognition.stop();
    return;
  }

  elements.noticeBody.focus();

  try {
    speechRecognition.start();
  } catch {
    elements.voiceStatus.textContent = "音声入力を開始できませんでした。少し待ってからもう一度押してください。";
  }
}

function appendToNoticeBody(text) {
  const cleanText = text.trim();
  if (!cleanText) return;

  const currentText = elements.noticeBody.value.trimEnd();
  const nextText = currentText ? `${currentText}\n${cleanText}` : cleanText;
  elements.noticeBody.value = nextText;
  elements.noticeBody.dispatchEvent(new Event("input", { bubbles: true }));
}

function voiceErrorMessage(errorCode) {
  const messages = {
    "not-allowed": "マイクの使用が許可されませんでした。Safariの設定でマイクを許可してください。",
    "no-speech": "音声が聞き取れませんでした。もう一度押して、少し大きめに話してください。",
    "audio-capture": "マイクを使えませんでした。iPadのマイク設定を確認してください。",
  };

  return messages[errorCode] || "音声入力でエラーが起きました。もう一度試してください。";
}

function renderNotices() {
  const notices = getFilteredNotices().sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    return new Date(b.createdAt) - new Date(a.createdAt);
  });

  elements.noticeCountText.textContent = `${filterLabel(currentFilter)}：${notices.length}件`;

  if (!notices.length) {
    elements.noticeList.innerHTML = '<div class="empty-state">表示する連絡はありません。</div>';
    return;
  }

  const grouped = groupByDate(notices);
  elements.noticeList.innerHTML = Object.entries(grouped)
    .map(([date, items]) => renderDateGroup(date, items))
    .join("");

  elements.noticeList.querySelectorAll("[data-open-notice]").forEach((button) => {
    button.addEventListener("click", () => openNotice(button.dataset.openNotice));
  });
}

function getFilteredNotices() {
  const today = todayString();
  const yesterday = addDays(today, -1);
  const weekStart = startOfWeek(new Date());

  return state.notices.filter((notice) => {
    if (currentFilter === "today") return notice.date === today;
    if (currentFilter === "yesterday") return notice.date === yesterday;
    if (currentFilter === "week") return new Date(`${notice.date}T00:00:00`) >= weekStart;
    if (currentFilter === "unread") return currentUser && !hasUserViewed(notice, currentUser.id);
    return true;
  });
}

function renderDateGroup(date, notices) {
  const rows = notices.map(renderNoticeRow).join("");

  return `
    <section class="date-group">
      <div class="date-heading">
        <span>${formatDate(date)}</span>
        <span>${notices.length}件</span>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>案件名</th>
              <th>内容</th>
              <th>記入者</th>
              <th>入力者</th>
              <th>入力時間</th>
              <th>確認状況</th>
              <th>自分の確認</th>
              <th>未確認者</th>
              <th class="viewer-count-cell">閲覧人数</th>
              <th class="action-cell">操作</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </section>
  `;
}

function renderNoticeRow(notice) {
  const viewed = currentUser && hasUserViewed(notice, currentUser.id);
  const readLabel = viewed ? "確認済み" : "未確認";
  const readClass = viewed ? "read" : "unread";
  const unreadStaff = getUnreadStaff(notice);

  return `
    <tr>
      <td class="title-cell">${escapeHtml(notice.title)}</td>
      <td class="content-preview">${escapeHtml(shorten(notice.body, 70))}</td>
      <td>${escapeHtml(notice.writerName)}</td>
      <td>${escapeHtml(notice.createdByName)}</td>
      <td>${formatDateTime(notice.createdAt)}</td>
      <td><span class="status-badge">${escapeHtml(notice.status)}</span></td>
      <td><span class="status-badge ${readClass}">${readLabel}</span></td>
      <td class="name-cell">${renderCompactNames(unreadStaff)}</td>
      <td class="viewer-count-cell"><strong>${notice.views.length}人</strong></td>
      <td class="action-cell"><button class="small-button open-button" data-open-notice="${notice.id}">開く</button></td>
    </tr>
  `;
}

function openNotice(noticeId) {
  const notice = state.notices.find((item) => item.id === noticeId);
  if (!notice || !currentUser) return;

  const existingView = notice.views.find((view) => view.userId === currentUser.id);
  const viewedAt = new Date().toISOString();

  if (existingView) {
    existingView.viewedAt = viewedAt;
  } else {
    notice.views.push({
      userId: currentUser.id,
      userName: currentUser.name,
      role: currentUser.role,
      viewedAt,
    });
  }

  saveState();
  fillNoticeDialog(notice);
  renderNotices();
  openDialog();
}

function fillNoticeDialog(notice) {
  const readStaff = getReadStaff(notice);
  const unreadStaff = getUnreadStaff(notice);

  elements.dialogDate.textContent = formatDate(notice.date);
  elements.dialogTitle.textContent = notice.title;
  elements.dialogWriter.textContent = notice.writerName;
  elements.dialogCreatedBy.textContent = notice.createdByName;
  elements.dialogCreatedAt.textContent = formatDateTime(notice.createdAt);
  elements.dialogStatus.textContent = notice.status;
  elements.dialogBody.textContent = notice.body;
  elements.dialogReadUsers.innerHTML = renderNameChips(readStaff, "全員未確認です。");
  elements.dialogUnreadUsers.innerHTML = renderNameChips(unreadStaff, "全員確認済みです。");

  if (!notice.views.length) {
    elements.dialogViews.innerHTML = '<p class="muted">まだ閲覧履歴はありません。</p>';
    return;
  }

  elements.dialogViews.innerHTML = notice.views
    .slice()
    .sort((a, b) => new Date(b.viewedAt) - new Date(a.viewedAt))
    .map(
      (view) => `
        <div class="view-row">
          <strong>${escapeHtml(view.userName)}（${view.role}）</strong>
          <span>${formatDateTime(view.viewedAt)}</span>
        </div>
      `,
    )
    .join("");
}

function renderStaffTable() {
  elements.staffTableBody.innerHTML = state.staff
    .map(
      (person) => `
        <tr>
          <td>${escapeHtml(person.name)}</td>
          <td>${person.role}</td>
          <td>
            <div class="staff-actions">
              <button class="small-button" data-edit-staff="${person.id}">編集</button>
              <button class="danger-button" data-delete-staff="${person.id}">削除</button>
            </div>
          </td>
        </tr>
      `,
    )
    .join("");

  elements.staffTableBody.querySelectorAll("[data-edit-staff]").forEach((button) => {
    button.addEventListener("click", () => editStaff(button.dataset.editStaff));
  });

  elements.staffTableBody.querySelectorAll("[data-delete-staff]").forEach((button) => {
    button.addEventListener("click", () => deleteStaff(button.dataset.deleteStaff));
  });
}

function saveStaff(event) {
  event.preventDefault();

  if (!canUseAdmin()) {
    showToast("管理画面はパソコンの園長・主任だけが使えます。");
    return;
  }

  const name = elements.staffNameInput.value.trim();
  const role = elements.staffRoleInput.value;
  const editingId = elements.editingStaffId.value;

  if (!name) {
    showToast("職員名を入力してください。");
    return;
  }

  if (editingId) {
    const person = state.staff.find((item) => item.id === editingId);
    if (person) {
      person.name = name;
      person.role = role;
      updateNoticeNames(person);
      if (currentUser.id === person.id) currentUser = person;
    }
    showToast("職員情報を更新しました。");
  } else {
    state.staff.push({
      id: createId(),
      name,
      role,
    });
    showToast("職員を追加しました。");
  }

  saveState();
  resetStaffForm();
  renderLoginUsers();
  renderWriterOptions();
  renderStaffTable();
  renderNotices();
  elements.currentUserName.textContent = currentUser.name;
  elements.currentUserRole.textContent = currentUser.role;
  updateAdminAccessDisplay();
}

function editStaff(staffId) {
  const person = state.staff.find((item) => item.id === staffId);
  if (!person) return;

  elements.editingStaffId.value = person.id;
  elements.staffNameInput.value = person.name;
  elements.staffRoleInput.value = person.role;
  elements.staffSubmitButton.textContent = "更新する";
  elements.staffCancelButton.classList.remove("hidden");
  elements.staffNameInput.focus();
}

function deleteStaff(staffId) {
  if (!canUseAdmin()) return;

  const person = state.staff.find((item) => item.id === staffId);
  if (!person) return;

  if (currentUser.id === staffId) {
    showToast("ログイン中の職員は削除できません。");
    return;
  }

  const hasNotice = state.notices.some((notice) => notice.writerId === staffId || notice.createdById === staffId);
  const message = hasNotice
    ? `${person.name}さんを削除します。過去の連絡に表示された名前は残ります。`
    : `${person.name}さんを削除します。`;

  if (!confirm(message)) return;

  state.staff = state.staff.filter((item) => item.id !== staffId);
  saveState();
  renderLoginUsers();
  renderWriterOptions();
  renderStaffTable();
  showToast("職員を削除しました。");
}

function resetStaffForm() {
  elements.editingStaffId.value = "";
  elements.staffForm.reset();
  elements.staffSubmitButton.textContent = "追加する";
  elements.staffCancelButton.classList.add("hidden");
}

function updateNoticeNames(person) {
  state.notices.forEach((notice) => {
    if (notice.writerId === person.id) notice.writerName = person.name;
    if (notice.createdById === person.id) notice.createdByName = person.name;
    notice.views.forEach((view) => {
      if (view.userId === person.id) {
        view.userName = person.name;
        view.role = person.role;
      }
    });
  });
}

function hasUserViewed(notice, userId) {
  return notice.views.some((view) => view.userId === userId);
}

function getReadStaff(notice) {
  return state.staff.filter((person) => hasUserViewed(notice, person.id));
}

function getUnreadStaff(notice) {
  return state.staff.filter((person) => !hasUserViewed(notice, person.id));
}

function renderCompactNames(staff) {
  if (!staff.length) {
    return '<span class="status-badge read">全員確認済み</span>';
  }

  const visibleNames = staff.slice(0, 3).map((person) => escapeHtml(person.name));
  const extraCount = staff.length - visibleNames.length;
  const suffix = extraCount > 0 ? ` ほか${extraCount}人` : "";
  return `<span class="unread-names">${visibleNames.join("、")}${suffix}</span>`;
}

function renderNameChips(staff, emptyText) {
  if (!staff.length) {
    return `<p class="muted">${emptyText}</p>`;
  }

  return staff
    .map((person) => `<span class="name-chip">${escapeHtml(person.name)}<small>${person.role}</small></span>`)
    .join("");
}

function createId() {
  if (window.crypto && typeof window.crypto.randomUUID === "function") {
    return window.crypto.randomUUID();
  }

  return `id-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function openDialog() {
  if (typeof elements.noticeDialog.showModal === "function") {
    elements.noticeDialog.showModal();
    return;
  }

  elements.noticeDialog.setAttribute("open", "");
}

function groupByDate(notices) {
  return notices.reduce((groups, notice) => {
    if (!groups[notice.date]) groups[notice.date] = [];
    groups[notice.date].push(notice);
    return groups;
  }, {});
}

function todayString() {
  return dateInputValue(new Date());
}

function dateInputValue(date) {
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 10);
}

function timeDisplayValue(date) {
  return new Intl.DateTimeFormat("ja-JP", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function addDays(dateString, amount) {
  const date = new Date(`${dateString}T00:00:00`);
  date.setDate(date.getDate() + amount);
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 10);
}

function startOfWeek(date) {
  const start = new Date(date);
  const day = start.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  start.setDate(start.getDate() + diff);
  start.setHours(0, 0, 0, 0);
  return start;
}

function formatDate(dateString) {
  return new Intl.DateTimeFormat("ja-JP", {
    year: "numeric",
    month: "long",
    day: "numeric",
    weekday: "short",
  }).format(new Date(`${dateString}T00:00:00`));
}

function formatDateTime(value) {
  return new Intl.DateTimeFormat("ja-JP", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function filterLabel(filter) {
  const labels = {
    today: "今日の連絡",
    yesterday: "昨日の連絡",
    week: "今週の連絡",
    unread: "未確認の連絡",
    all: "すべての連絡",
  };
  return labels[filter] || "連絡";
}

function shorten(text, maxLength) {
  return text.length > maxLength ? `${text.slice(0, maxLength)}...` : text;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function showToast(message) {
  elements.toast.textContent = message;
  elements.toast.classList.remove("hidden");

  window.clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => {
    elements.toast.classList.add("hidden");
  }, 2600);
}
