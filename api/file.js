const { Readable } = require("stream");
const zlib = require("zlib");
const { T, SANDBOX, TEXTLIKE, extOf } = require("./_types");
const TOOLS = /curl|wget|httpie|powershell|python|go-http|libwww|aiohttp|axios|node-fetch|undici|okhttp|java\/|ruby|perl|postman|insomnia/i;

const notFound = (res) => { res.statusCode = 302; res.setHeader("location", "/404"); res.setHeader("cache-control", "no-store"); res.end(); };
const BLOCKED_DEST = new Set(["document", "script", "style", "worker", "sharedworker", "serviceworker", "audioworklet", "paintworklet", "embed", "object", "frame", "iframe", "manifest", "xslt"]);

// Protected links: a browser that opens them as a page (or another site that loads them) only sees a fake
// "404: Not Found". Programs that fetch the exact link get the real content. Command-line tools never do.
const fake404 = (res) => { res.statusCode = 404; res.setHeader("content-type", "text/plain; charset=utf-8"); res.setHeader("cache-control", "no-store"); res.setHeader("x-robots-tag", "noindex, nofollow"); res.end("404: Not Found"); };
function mayRead(req) {
  const h = req.headers || {}, ua = String(h["user-agent"] || "");
  if (!ua || TOOLS.test(ua)) return false;
  const site = h["sec-fetch-site"]; if (site && site !== "same-origin") return false;
  if (h["sec-fetch-mode"] === "navigate" || BLOCKED_DEST.has(String(h["sec-fetch-dest"] || ""))) return false;
  if (h.origin) { let o = ""; try { o = new URL(h.origin).host; } catch (e) {} if (o !== h.host) return false; }
  return true;
}

module.exports = async (req, res) => {
  const q = req.query || {};
  const id = String(q.id || ""), name = String(q.name || ""), prot = q.protect === "1", raw = q.raw === "1" || prot, ext = extOf(name);
  if (!/^[a-z0-9]{16,48}$/.test(id) || !/^[\w.\-]{1,200}$/.test(name) || !T[ext] || (prot && id.length < 32)) return prot ? fake404(res) : notFound(res);
  if (prot && !mayRead(req)) return fake404(res);
  try {
    const { head } = require("@vercel/blob");
    const find = async (p) => { try { return { info: await head(p), gz: false }; } catch (e) {} try { return { info: await head(p + ".gz"), gz: true }; } catch (e) {} return null; };
    const found = await find((prot ? "p/" : "files/") + id + "/" + name);
    if (!found) return prot ? fake404(res) : notFound(res);
    const gz = found.gz;
    const h = {};
    if (req.headers.range && !gz) h.range = req.headers.range;
    const up = await fetch(found.info.url, { headers: h });
    if (!up.ok && up.status !== 206) return prot ? fake404(res) : notFound(res);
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
      res.setHeader("vary", "Sec-Fetch-Site, Sec-Fetch-Dest, Origin, User-Agent");
      res.setHeader("cross-origin-resource-policy", "same-origin");
      res.setHeader("referrer-policy", "no-referrer");
      res.setHeader("x-robots-tag", "noindex, nofollow, noarchive");
    } else {
      res.setHeader("cache-control", "public, max-age=3600");
      res.setHeader("access-control-allow-origin", "*");
    }
    const body = Readable.fromWeb(up.body);
    if (gz) {
      if (/\bgzip\b/.test(String(req.headers["accept-encoding"] || ""))) { res.setHeader("content-encoding", "gzip"); res.setHeader("vary", (prot ? "Sec-Fetch-Site, Sec-Fetch-Dest, Origin, User-Agent, " : "") + "Accept-Encoding"); body.pipe(res); }
      else body.pipe(zlib.createGunzip()).pipe(res);
    } else { const l = up.headers.get("content-length"); if (l) res.setHeader("content-length", l); body.pipe(res); }
  } catch (e) { prot ? fake404(res) : notFound(res); }
};
