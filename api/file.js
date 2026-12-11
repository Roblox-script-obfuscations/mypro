const { Readable } = require("stream");
module.exports = async (req, res) => {
  const name = String((req.query && req.query.name) || "");
  if (!/^[\w.\-]{1,200}\.(mp3|mp4|pdf|html|json)$/i.test(name)) { res.status(404).send("Not found"); return; }
  try {
    const { head } = require("@vercel/blob");
    const info = await head("files/" + name);
    const h = {};
    if (req.headers.range) h.range = req.headers.range;
    const up = await fetch(info.url, { headers: h });
    if (!up.ok && up.status !== 206) { res.status(404).send("Not found"); return; }
    res.status(up.status);
    for (const k of ["content-type", "content-length", "content-range", "etag", "last-modified"]) { const v = up.headers.get(k); if (v) res.setHeader(k, v); }
    res.setHeader("accept-ranges", "bytes");
    res.setHeader("cache-control", "public, max-age=3600");
    res.setHeader("access-control-allow-origin", "*");
    res.setHeader("content-disposition", "inline");
    res.setHeader("x-content-type-options", "nosniff");
    const ext = name.split(".").pop().toLowerCase();
    const CT = { mp3: "audio/mpeg", mp4: "video/mp4", pdf: "application/pdf", html: "text/html; charset=utf-8", json: "application/json; charset=utf-8" };
    res.setHeader("content-type", CT[ext]);
    if (ext === "html") res.setHeader("content-security-policy", "sandbox allow-scripts allow-forms allow-popups allow-modals");
    Readable.fromWeb(up.body).pipe(res);
  } catch (e) { res.status(404).send("Not found"); }
};
