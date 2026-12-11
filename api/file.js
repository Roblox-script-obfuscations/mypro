const { Readable } = require("stream");
const zlib = require("zlib");
const { T, SANDBOX, extOf } = require("./_types");
module.exports = async (req, res) => {
  const id = String((req.query && req.query.id) || ""), name = String((req.query && req.query.name) || "");
  const ext = extOf(name);
  if (!/^[a-z0-9]{16,40}$/.test(id) || !/^[\w.\-]{1,200}$/.test(name) || !T[ext]) { res.status(404).send("Not found"); return; }
  try {
    const { head } = require("@vercel/blob");
    let info = null, gz = false;
    try { info = await head("files/" + id + "/" + name); } catch (e) { info = await head("files/" + id + "/" + name + ".gz"); gz = true; }
    const h = {};
    if (req.headers.range && !gz) h.range = req.headers.range;
    const up = await fetch(info.url, { headers: h });
    if (!up.ok && up.status !== 206) { res.status(404).send("Not found"); return; }
    res.status(up.status);
    for (const k of ["content-range", "etag", "last-modified"]) { const v = up.headers.get(k); if (v) res.setHeader(k, v); }
    let ct = T[ext]; if (ct.startsWith("text/") || /json|xml/.test(ct)) ct += "; charset=utf-8";
    res.setHeader("content-type", ct);
    res.setHeader("accept-ranges", gz ? "none" : "bytes");
    res.setHeader("cache-control", "public, max-age=3600");
    res.setHeader("access-control-allow-origin", "*");
    res.setHeader("content-disposition", "inline");
    res.setHeader("x-content-type-options", "nosniff");
    if (SANDBOX.has(ext)) res.setHeader("content-security-policy", "sandbox allow-scripts allow-forms allow-popups allow-modals");
    const body = Readable.fromWeb(up.body);
    if (gz) {
      if (/\bgzip\b/.test(String(req.headers["accept-encoding"] || ""))) { res.setHeader("content-encoding", "gzip"); res.setHeader("vary", "accept-encoding"); body.pipe(res); }
      else body.pipe(zlib.createGunzip()).pipe(res);
    } else { const l = up.headers.get("content-length"); if (l) res.setHeader("content-length", l); body.pipe(res); }
  } catch (e) { res.status(404).send("Not found"); }
};
