const crypto = require("crypto");
const L = require("./_lib");

const RESERVED = new Set(["raw", "api", "tools", "login", "logout", "admin", "scripts", "static"]);
const ALPHA = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const newCode = () => Array.from({ length: 6 }, () => ALPHA[crypto.randomInt(ALPHA.length)]).join("");
const reply = (res, status, obj) => { res.setHeader("cache-control", "no-store"); res.status(status).json(obj); };
const fail = (m, s) => Object.assign(new Error(m), { status: s || 400 });

async function sendCode(to, code) {
  const user = process.env.GMAIL_USER, pass = String(process.env.GMAIL_APP_PASSWORD || "").replace(/\s+/g, "");
  if (!user || !pass) throw fail("Email sending is not set up yet (GMAIL_USER / GMAIL_APP_PASSWORD).", 503);
  const t = require("nodemailer").createTransport({ service: "gmail", auth: { user, pass } });
  await t.sendMail({ from: '"HIMA_NONE SAY" <' + user + ">", to, subject: "Your code: " + code, text: "Your verification code is " + code + "\n\nIt expires in 10 minutes. If you did not ask for it, you can ignore this email.\n" });
}

// at most 5 codes per address per hour
async function takeCode(email) {
  const p = "rl/" + L.mac("rl", email) + ".json", now = Date.now();
  let r = await L.readJSON(p); if (!r || now - r.t0 > 36e5) r = { t0: now, n: 0 };
  if (r.n >= 5) throw fail("Too many codes were requested. Please try again in an hour.", 429);
  r.n++; await L.writeJSON(p, r);
}

async function issue(mode, n, extra, existingId) {
  const id = existingId || crypto.randomBytes(24).toString("hex"), code = newCode();
  const prev = existingId ? await L.readJSON("c/" + id + ".json") : null;
  if (existingId && !prev) throw fail("This code request expired. Please start again.");
  if (prev && Date.now() - prev.sent < 45000) throw fail("Please wait a little before asking for another code.", 429);
  const rec = Object.assign({}, prev || { mode, email: n.email, username: n.username, tries: 0, exp: Date.now() + 6e5 }, extra || {}, { ch: L.mac("code", id + ":" + code), sent: Date.now(), tries: 0, exp: Date.now() + 6e5 });
  await takeCode(n.email);
  await L.writeJSON("c/" + id + ".json", rec);
  try { await sendCode(n.email, code); } catch (e) { if (!existingId) await L.remove("c/" + id + ".json"); throw e; }
  return id;
}

module.exports = async (req, res) => {
  try {
    if (req.method === "GET") { const s = L.getSession(req); return reply(res, 200, { ok: true, user: s ? s.u : null }); }
    if (req.method !== "POST") return reply(res, 405, { ok: false, error: "POST only" });
    const o = req.headers.origin; if (o) { let h = ""; try { h = new URL(o).host; } catch (e) {} if (h !== req.headers.host) return reply(res, 403, { ok: false, error: "Forbidden" }); }
    let b = req.body; if (typeof b === "string") { try { b = JSON.parse(b); } catch (e) { b = {}; } } b = b || {};
    const action = String(b.action || "");

    if (action === "logout") { res.setHeader("set-cookie", L.cookieHeader("", 0)); return reply(res, 200, { ok: true }); }

    if (action === "signup" || action === "login") {
      const n = L.normEmail(b.email); if (!n) throw fail("Please use a Gmail address (name@gmail.com).");
      if (RESERVED.has(n.username)) throw fail("This address cannot be used.");
      const pw = String(b.password || ""); if (pw.length < 8 || pw.length > 128) throw fail("The password must be 8 to 128 characters.");
      const upath = "u/" + L.mac("user", n.email) + ".json", user = await L.readJSON(upath);
      if (action === "signup") {
        if (user) throw fail("This account already exists. Please log in.");
        const salt = crypto.randomBytes(16).toString("base64");
        const cid = await issue("signup", n, { salt, hash: await L.hashPw(pw, salt) });
        return reply(res, 200, { ok: true, cid });
      }
      const bad = () => fail("Wrong email or password.", 401);
      if (!user) { await L.hashPw(pw, "x"); throw bad(); }
      if (user.lockUntil && user.lockUntil > Date.now()) throw fail("Too many tries. Please wait a few minutes.", 429);
      if (!L.same(await L.hashPw(pw, user.salt), user.hash)) {
        user.fails = (user.fails || 0) + 1; if (user.fails >= 8) { user.lockUntil = Date.now() + 9e5; user.fails = 0; }
        await L.writeJSON(upath, user); throw bad();
      }
      const cid = await issue("login", n);
      return reply(res, 200, { ok: true, cid });
    }

    if (action === "resend") {
      const cid = String(b.cid || ""); if (!/^[a-f0-9]{48}$/.test(cid)) throw fail("Invalid request.");
      const rec = await L.readJSON("c/" + cid + ".json"); if (!rec) throw fail("This code request expired. Please start again.");
      await issue(rec.mode, { email: rec.email, username: rec.username }, null, cid);
      return reply(res, 200, { ok: true });
    }

    if (action === "verify") {
      const cid = String(b.cid || ""), code = String(b.code || "").trim().toUpperCase();
      if (!/^[a-f0-9]{48}$/.test(cid) || !/^[A-Z0-9]{6}$/.test(code)) throw fail("Enter the 6-character code.");
      const cpath = "c/" + cid + ".json", rec = await L.readJSON(cpath);
      if (!rec || Date.now() > rec.exp) throw fail("This code expired. Please start again.");
      if (rec.tries >= 5) { await L.remove(cpath); throw fail("Too many wrong codes. Please start again.", 429); }
      if (!L.same(L.mac("code", cid + ":" + code), rec.ch)) { rec.tries++; await L.writeJSON(cpath, rec); throw fail("That code is not right (" + (5 - rec.tries) + " tries left)."); }
      await L.remove(cpath);
      const upath = "u/" + L.mac("user", rec.email) + ".json";
      if (rec.mode === "signup") {
        if (await L.readJSON(upath)) throw fail("This account already exists. Please log in.");
        await L.writeJSON(upath, { email: rec.email, username: rec.username, salt: rec.salt, hash: rec.hash, created: Date.now(), fails: 0 });
      } else {
        const u = await L.readJSON(upath); if (!u) throw fail("Account not found.");
        if (u.fails) { u.fails = 0; await L.writeJSON(upath, u); }
      }
      res.setHeader("set-cookie", L.cookieHeader(L.makeSession(rec.username), 30 * 86400));
      return reply(res, 200, { ok: true, user: rec.username });
    }
    throw fail("Unknown action.");
  } catch (e) {
    if (!e.status) console.error("auth error", e);
    reply(res, e.status || 500, { ok: false, error: e.status ? e.message : "Something went wrong. Please try again." });
  }
};
