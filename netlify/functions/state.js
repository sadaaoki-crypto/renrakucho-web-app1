const STORE_NAME = "renrakucho";
const DATA_KEY = "state";

const defaultState = {
  staff: [
    { id: "u-director", name: "園長先生", role: "園長" },
    { id: "u-lead", name: "主任先生", role: "主任" },
    { id: "u-sato", name: "佐藤先生", role: "職員" },
    { id: "u-suzuki", name: "鈴木先生", role: "職員" },
  ],
  notices: [
    {
      id: "n-sample-1",
      date: tokyoDateString(),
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
  ],
};

exports.handler = async (event) => {
  if (event.httpMethod === "OPTIONS") {
    return response(204, "");
  }

  try {
    if (event.httpMethod === "GET") {
      const state = await readState();
      return response(200, state);
    }

    if (event.httpMethod === "POST") {
      const nextState = normalizeState(JSON.parse(event.body || "{}"));
      await writeState(nextState);
      return response(200, nextState);
    }

    return response(405, { error: "この操作は使えません。" });
  } catch (error) {
    return response(500, {
      error: "保存データを処理できませんでした。",
      detail: error && error.message ? error.message : String(error),
    });
  }
};

async function readState() {
  const store = await getBlobStore();
  const saved = await store.get(DATA_KEY, { type: "json" });
  return saved ? normalizeState(saved) : defaultState;
}

async function writeState(state) {
  const store = await getBlobStore();
  await store.setJSON(DATA_KEY, normalizeState(state));
}

async function getBlobStore() {
  const { getStore } = await import("@netlify/blobs");
  return getStore(STORE_NAME);
}

function normalizeState(value) {
  return {
    staff: Array.isArray(value.staff) && value.staff.length ? value.staff : defaultState.staff,
    notices: Array.isArray(value.notices) ? value.notices : [],
  };
}

function response(statusCode, body) {
  return {
    statusCode,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  };
}

function tokyoDateString() {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}
