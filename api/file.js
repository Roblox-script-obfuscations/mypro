const { Readable } = require("stream");
const zlib = require("zlib");
const { T, SANDBOX, TEXTLIKE, extOf } = require("./_types");
const L = require("./_lib");

const notFound = (res) => { res.statusCode = 302; res.setHeader("location", "/404"); res.setHeader("cache-control", "no-store"); res.end(); };
const BLOCKED_DEST = new Set(["script", "style", "worker", "sharedworker", "serviceworker", "audioworklet", "paintworklet", "embed", "object", "frame", "iframe", "manifest", "xslt"]);

// Protected files: only their owner, in a real browser, from this site (or typed into the address bar).
function mayReadProtected(req, owner) {
  const h = req.headers || {}, ua = String(h["user-agent"] || "");
  const s = L.getSession(req); if (!s || s.u !== owner) return false;
  if (!ua || L.TOOLS.test(ua)) return false;
  const site = h["sec-fetch-site"]; if (site !== "same-origin" && site !== "none") return false;
  if (BLOCKED_DEST.has(String(h["sec-fetch-dest"] || ""))) return false;
  if (h.origin) { let o = ""; try { o = new URL(h.origin).host; } catch (e) {} if (o !== h.host) return false; }
  return true;
}

module.exports = async (req, res) => {
  const q = req.query || {};
  const id = String(q.id || ""), name = String(q.name || ""), user = String(q.user || ""), raw = q.raw === "1", ext = extOf(name);
  if (!/^[a-z0-9]{16,48}$/.test(id) || !/^[\w.\-]{1,200}$/.test(name) || !T[ext] || (user && !/^[a-z0-9]{3,30}$/.test(user))) return notFound(res);
  try {
    const { head } = require("@vercel/blob");
    const find = async (p) => { try { return { info: await head(p), gz: false }; } catch (e) {} try { return { info: await head(p + ".gz"), gz: true }; } catch (e) {} return null; };
    let found = null, prot = false;
    if (user) {
      const p = await find("p/" + user + "/" + id + "/" + name);
      if (p) { if (!mayReadProtected(req, user)) return notFound(res); found = p; prot = true; }
      else found = await find("f/" + user + "/" + id + "/" + name);
    } else found = await find("files/" + id + "/" + name);
    if (!found) return notFound(res);
    const gz = found.gz;
    const h = {};
    if (req.headers.range && !gz) h.range = req.headers.range;
    const up = await fetch(found.info.url, { headers: h });
    if (!up.ok && up.status !== 206) return notFound(res);
    res.status(up.status);
    for (const k of ["content-range", "etag", "last-modified"]) { const v = up.headers.get(k); if (v) res.setHeader(k, v); }
    const asText = raw && TEXTLIKE.has(ext);
    let ct = asText ? "text/plain" : T[ext]; if (ct.startsWith("text/") || /json|xml/.test(ct)) ct += "; charset=utf-8";
    res.setHeader("content-type", ct);
    res.setHeader("accept-ranges", gz ? "none" : "bytes");
    res.setHeader("content-disposition", "inline");
    res.setHeader("x-content-type-options", "nosniff");
    if (SANDBOX.has(ext) && !asText) res.setHeader("content-security-policy", "sandbox allow-scripts allow-forms allow-popups allow-modals");
    if (prot) {
      res.setHeader("cache-control", "private, no-store, max-age=0");
      res.setHeader("vary", "Cookie, Sec-Fetch-Site, Sec-Fetch-Dest, Origin");
      res.setHeader("cross-origin-resource-policy", "same-origin");
      res.setHeader("referrer-policy", "no-referrer");
      res.setHeader("x-robots-tag", "noindex, nofollow, noarchive");
    } else {
      res.setHeader("cache-control", "public, max-age=3600");
      res.setHeader("access-control-allow-origin", "*");
    }
    const body = Readable.fromWeb(up.body);
    if (gz) {
      if (/\bgzip\b/.test(String(req.headers["accept-encoding"] || ""))) { res.setHeader("content-encoding", "gzip"); res.setHeader("vary", (prot ? "Cookie, Sec-Fetch-Site, Sec-Fetch-Dest, Origin, " : "") + "Accept-Encoding"); body.pipe(res); }
      else body.pipe(zlib.createGunzip()).pipe(res);
    } else { const l = up.headers.get("content-length"); if (l) res.setHeader("content-length", l); body.pipe(res); }
  } catch (e) { notFound(res); }
};
