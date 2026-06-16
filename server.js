const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = Number(process.env.PORT || 8081);
const HOST = "0.0.0.0";
const ROOT = __dirname;
const DATA_FILE = path.join(ROOT, "data.json");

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
  ],
};

const contentTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
};

ensureDataFile();

const server = http.createServer(async (request, response) => {
  if (request.url === "/api/state" && request.method === "GET") {
    sendJson(response, readState());
    return;
  }

  if (request.url === "/api/state" && request.method === "POST") {
    try {
      const body = await readRequestBody(request);
      const nextState = normalizeState(JSON.parse(body));
      writeState(nextState);
      sendJson(response, nextState);
    } catch {
      sendJson(response, { error: "保存できませんでした。" }, 400);
    }
    return;
  }

  serveStatic(request, response);
});

server.listen(PORT, HOST, () => {
  console.log(`連絡帳サーバーを起動しました: http://localhost:${PORT}`);
});

function ensureDataFile() {
  if (!fs.existsSync(DATA_FILE)) {
    writeState(defaultState);
  }
}

function readState() {
  try {
    return normalizeState(JSON.parse(fs.readFileSync(DATA_FILE, "utf8")));
  } catch {
    writeState(defaultState);
    return defaultState;
  }
}

function writeState(state) {
  fs.writeFileSync(DATA_FILE, `${JSON.stringify(normalizeState(state), null, 2)}\n`);
}

function normalizeState(value) {
  return {
    staff: Array.isArray(value.staff) && value.staff.length ? value.staff : defaultState.staff,
    notices: Array.isArray(value.notices) ? value.notices : [],
  };
}

function readRequestBody(request) {
  return new Promise((resolve, reject) => {
    let body = "";

    request.on("data", (chunk) => {
      body += chunk;
      if (body.length > 5_000_000) {
        request.destroy();
        reject(new Error("Too large"));
      }
    });

    request.on("end", () => resolve(body));
    request.on("error", reject);
  });
}

function serveStatic(request, response) {
  const requestedPath = decodeURIComponent(new URL(request.url, `http://${request.headers.host}`).pathname);
  const cleanPath = requestedPath === "/" ? "/index.html" : requestedPath;
  const filePath = path.normalize(path.join(ROOT, cleanPath));

  if (!filePath.startsWith(ROOT) || filePath === DATA_FILE) {
    response.writeHead(403);
    response.end("Forbidden");
    return;
  }

  fs.readFile(filePath, (error, content) => {
    if (error) {
      response.writeHead(404);
      response.end("Not found");
      return;
    }

    response.writeHead(200, {
      "Content-Type": contentTypes[path.extname(filePath)] || "application/octet-stream",
      "Cache-Control": "no-store",
    });
    response.end(content);
  });
}

function sendJson(response, data, status = 200) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  response.end(JSON.stringify(data));
}

function todayString() {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
}
