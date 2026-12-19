const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = Number(process.env.PORT || 4175);
const HOST = process.env.HOST || "127.0.0.1";
const ROOT_DIR = __dirname;

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".ico": "image/x-icon",
};

function sendNotFound(response) {
  response.statusCode = 404;
  response.setHeader("Content-Type", "text/plain; charset=utf-8");
  response.end("Not found");
}

function sendForbidden(response) {
  response.statusCode = 403;
  response.setHeader("Content-Type", "text/plain; charset=utf-8");
  response.end("Forbidden");
}

function resolvePath(urlPath) {
  const normalized = decodeURIComponent(urlPath.split("?")[0] || "/");
  const requestPath = normalized.endsWith("/") ? normalized + "index.html" : normalized;
  const relativePath = requestPath.replace(/^\/+/, "");

  if (relativePath.includes("..")) {
    return null;
  }

  return path.join(ROOT_DIR, relativePath);
}

const server = http.createServer((request, response) => {
  const targetPath = resolvePath(request.url || "/");

  if (!targetPath) {
    sendForbidden(response);
    return;
  }

  fs.readFile(targetPath, (error, data) => {
    if (error) {
      sendNotFound(response);
      return;
    }

    const extension = path.extname(targetPath).toLowerCase();
    response.statusCode = 200;
    response.setHeader(
      "Content-Type",
      MIME_TYPES[extension] || "application/octet-stream"
    );
    response.end(data);
  });
});

server.listen(PORT, HOST, () => {
  console.log(`Dev server rodando em http://${HOST}:${PORT}`);
});

