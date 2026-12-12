const crypto = require("crypto");

const secret = () => {
  const s = process.env.AUTH_SECRET || process.env.BLOB_READ_WRITE_TOKEN;
  if (!s) throw new Error("Server is not configured");
  return crypto.createHash("sha256").update("auth-v1:" + s).digest();
};
const b64u = (x) => Buffer.from(x).toString("base64url");
const mac = (label, s) => crypto.createHmac("sha256", secret()).update(label + ":" + s).digest("base64url").slice(0, 43);
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };

// ---- sessions (signed cookie, 30 days)
const SESSION_DAYS = 30;
const makeSession = (username) => { const p = b64u(JSON.stringify({ u: username, exp: Date.now() + SESSION_DAYS * 864e5 })); return p + "." + mac("sess", p); };
const cookies = (req) => { const o = {}; String((req.headers && req.headers.cookie) || "").split(/;\s*/).forEach((c) => { const i = c.indexOf("="); if (i > 0) o[c.slice(0, i)] = c.slice(i + 1); }); return o; };
const getSession = (req) => {
  try {
    const t = cookies(req).sid; if (!t) return null;
    const [p, sig] = t.split("."); if (!p || !sig || !same(mac("sess", p), sig)) return null;
    const d = JSON.parse(Buffer.from(p, "base64url").toString());
    if (!d || typeof d.u !== "string" || !(d.exp > Date.now())) return null;
    return { u: d.u };
  } catch (e) { return null; }
};
const cookieHeader = (token, maxAge) => "sid=" + token + "; Path=/; Max-Age=" + maxAge + "; HttpOnly; Secure; SameSite=Strict";

// ---- tiny JSON store on Vercel Blob (paths are secret / HMAC'd; never listed publicly)
const blob = () => require("@vercel/blob");
const readJSON = async (path) => {
  const { head } = blob(); let info;
  try { info = await head(path); } catch (e) { return null; }
  const r = await fetch(info.url + "?t=" + Date.now(), { cache: "no-store" });
  return r.ok ? r.json() : null;
};
const writeJSON = (path, obj) => blob().put(path, JSON.stringify(obj), { access: "public", addRandomSuffix: false, allowOverwrite: true, contentType: "application/json", cacheControlMaxAge: 60 });
const remove = async (path) => { const { head, del } = blob(); try { const i = await head(path); await del(i.url); } catch (e) {} };

// ---- passwords
const hashPw = (pw, salt) => new Promise((res, rej) => crypto.scrypt(String(pw), salt, 32, { N: 16384, r: 8, p: 1 }, (e, k) => (e ? rej(e) : res(k.toString("base64")))));

// ---- Gmail address -> canonical address + username (Gmail ignores dots and +tags)
const normEmail = (e) => {
  const m = /^([a-z0-9.+]{1,64})@(gmail\.com|googlemail\.com)$/.exec(String(e || "").trim().toLowerCase());
  if (!m) return null;
  const local = m[1].split("+")[0].replace(/\./g, "");
  if (local.length < 3 || local.length > 30) return null;
  return { email: local + "@gmail.com", username: local };
};

const TOOLS = /curl|wget|httpie|powershell|python|go-http|libwww|aiohttp|axios|node-fetch|undici|okhttp|java\/|ruby|perl|postman|insomnia/i;

module.exports = { mac, same, makeSession, getSession, cookieHeader, readJSON, writeJSON, remove, hashPw, normEmail, TOOLS };
