const T = {
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif",
  mp3: "audio/mpeg", mp4: "video/mp4", pdf: "application/pdf",
  html: "text/html", json: "application/json", svg: "image/svg+xml", xml: "application/xml",
  txt: "text/plain", md: "text/plain", csv: "text/csv", css: "text/css", js: "text/javascript",
  lua: "text/plain", luau: "text/plain", py: "text/plain", ts: "text/plain", yml: "text/plain",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  epub: "application/epub+zip",
};
const SANDBOX = new Set(["html", "svg", "xml"]);
const TEXTLIKE = new Set(["html", "json", "svg", "xml", "txt", "md", "csv", "css", "js", "lua", "luau", "py", "ts", "yml"]);
const extOf = (n) => (String(n).split(".").pop() || "").toLowerCase();
module.exports = { T, SANDBOX, TEXTLIKE, extOf };
