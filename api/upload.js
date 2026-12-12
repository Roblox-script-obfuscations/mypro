const { T, TEXTLIKE, extOf } = require("./_types");
let blobClient = null;
async function getBlob() {
  if (blobClient) return blobClient;
  try { blobClient = require("@vercel/blob/client"); }
  catch (e) { blobClient = await import("@vercel/blob/client"); }
  return blobClient;
}

module.exports = async (req, res) => {
  if (req.method === "GET") {
    if (!process.env.BLOB_READ_WRITE_TOKEN) {
      res.status(200).json({ ok: false, hint: "Blob store is not connected: in Vercel > Storage > Blob, connect it to this project with a read-write token (BLOB_READ_WRITE_TOKEN), then redeploy." });
      return;
    }
    try { await getBlob(); res.status(200).json({ ok: true }); }
    catch (e) { res.status(200).json({ ok: false, hint: "@vercel/blob is not installed (" + e.message + "). Check package.json is deployed." }); }
    return;
  }
  if (req.method !== "POST") { res.status(405).json({ error: "POST only" }); return; }
  try {
    const { handleUpload } = await getBlob();
    let body = req.body;
    if (typeof body === "string") body = JSON.parse(body);
    const json = await handleUpload({
      body, request: req,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        const gzp = /\.gz$/i.test(pathname), base = gzp ? pathname.slice(0, -3) : pathname, ext = extOf(base);
        // files/<id>/<name>   normal upload;   p/<id>/<name>   protected upload (32+ random characters)
        const m = /^(files|p)\/([a-z0-9]{16,48})\/[\w.\-]{1,200}$/.exec(base);
        if (!m || !T[ext] || (gzp && !TEXTLIKE.has(ext)) || (m[1] === "p" && m[2].length < 32)) throw new Error("This file type is not allowed");
        const secret = process.env.TURNSTILE_SECRET;
        if (secret) {
          if (!clientPayload) throw new Error("Human check missing");
          const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body: new URLSearchParams({ secret, response: String(clientPayload) }) });
          const j = await r.json(); if (!j.success) throw new Error("Human check failed");
        }
        return { allowedContentTypes: Object.values(T).concat(["application/gzip"]), maximumSizeInBytes: 1024*1024*1024, addRandomSuffix: false, allowOverwrite: false };
      },
      onUploadCompleted: async () => {},
    });
    res.status(200).json(json);
  } catch (e) { console.error("upload error", e); res.status(400).json({ error: e.message }); }
};
