const { Readable } = require("stream");
module.exports = async (req, res) => {
  const name = String((req.query && req.query.name) || "");
  if (!/^[\w.\-]{1,200}\.(mp3|mp4)$/i.test(name)) { res.status(404).send("Not found"); return; }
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
    Readable.fromWeb(up.body).pipe(res);
  } catch (e) { res.status(404).send("Not found"); }
};
