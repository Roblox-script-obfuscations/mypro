// Verifies a Cloudflare Turnstile token. Needs the TURNSTILE_SECRET environment variable.
module.exports = async (req, res) => {
  if (req.method !== "POST") { res.status(405).json({ ok: false }); return; }
  const secret = process.env.TURNSTILE_SECRET;
  if (!secret) { res.status(200).json({ ok: true, skipped: true }); return; } // not configured: do not lock visitors out
  try {
    const token = req.body && req.body.token;
    if (!token) { res.status(400).json({ ok: false }); return; }
    const body = new URLSearchParams({ secret, response: String(token) });
    const ip = (req.headers["x-forwarded-for"] || "").split(",")[0].trim();
    if (ip) body.set("remoteip", ip);
    const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body });
    const j = await r.json();
    res.status(200).json({ ok: !!j.success });
  } catch (e) {
    res.status(502).json({ ok: false });
  }
};
