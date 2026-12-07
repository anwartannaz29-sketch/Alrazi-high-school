"use strict";
/* api/timetable-ai.js (V11) — POST JSON + Authorization: Bearer <access token المشرف>.
   mode: "image" | "pdf" | "text". كل طلبات Gemini من هنا فقط؛ المفتاح (GEMINI_TIMETABLE_API_KEY، منفصل عن مفتاح المساعد) لا يغادر الخادم.
   الأمان: أصل الطلب → حدّ معدّل بالـ IP → رمز صالح لدى Supabase Auth → is_admin() بالرمز نفسه (RLS محترمة، لا service-role)
   → حدّ معدّل ويومي لكل مشرف → فحص الملفات (magic bytes + حجم + صفحات) → Gemini → تطبيع → محرك التحقق. لا تخزين للملفات ولا تسجيل لمحتواها. */
const { send, fail, originOk, ipOf, makeLimiter, rpc, cfgFrom } = require("./_lib/http");
const AI = require("./_lib/timetable-ai");
const TTV = require("../js/tt-validate.js");
const limitIp = makeLimiter(20), limitUser = makeLimiter(6), TOKEN = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
const daily = new Map(), B64 = /^[A-Za-z0-9+/]+={0,2}$/, MAX_BODY = 4.4 * 1024 * 1024;
const KIND_STATUS = { quota: [429, "ai_quota"], timeout: [504, "ai_timeout"], auth: [502, "ai_config"], unconfigured: [503, "ai_unconfigured"], truncated: [422, "ai_truncated"], blocked: [422, "ai_blocked"], bad: [502, "ai_bad_output"], upstream: [502, "ai_unavailable"] };

function dayCap(uid, now, env) {
  const cap = Math.max(1, parseInt(env.TIMETABLE_AI_DAILY_LIMIT, 10) || 150), d = new Date(now).toISOString().slice(0, 10), k = uid + "|" + d;
  if (daily.size > 2000) for (const key of daily.keys()) if (!key.endsWith(d)) daily.delete(key);
  const n = (daily.get(k) || 0) + 1; daily.set(k, n); return n > cap;
}
function readBody(req) {
  if (!/^application\/json/i.test(req.headers["content-type"] || "")) return { status: 415, code: "unsupported_media_type" };
  if (parseInt(req.headers["content-length"] || "0", 10) > MAX_BODY) return { status: 413, code: "payload_too_large" };
  let b; try { b = req.body; } catch { return { status: 400, code: "invalid_request" }; }
  if (typeof b === "string") { if (b.length > MAX_BODY) return { status: 413, code: "payload_too_large" }; try { b = JSON.parse(b); } catch { return { status: 400, code: "invalid_request" }; } }
  if (!b || typeof b !== "object" || Array.isArray(b)) return { status: 400, code: "invalid_request" };
  return { body: b };
}
/* يعيد { files } أو { status, code } — يتحقق من النوع الفعلي لا من الامتداد/المحتوى المعلن */
function checkFiles(b, mode) {
  const L = AI.LIMITS, arr = Array.isArray(b.files) ? b.files : null;
  if (!arr || !arr.length) return { status: 400, code: "no_files" };
  if (arr.length > (mode === "pdf" ? 1 : L.images)) return { status: 400, code: "too_many_files" };
  let total = 0; const files = [];
  for (const f of arr) {
    if (!f || typeof f !== "object" || typeof f.data !== "string" || !B64.test(f.data) || f.data.length % 4 !== 0) return { status: 400, code: "invalid_file" };
    const buf = Buffer.from(f.data, "base64"); if (buf.length > L.fileBytes) return { status: 413, code: "file_too_large" };
    total += buf.length; if (total > L.totalBytes) return { status: 413, code: "payload_too_large" };
    const real = AI.sniff(buf); if (!real) return { status: 415, code: "unsupported_file_type" };
    if (mode === "pdf" ? real !== "application/pdf" : real === "application/pdf") return { status: 415, code: "unsupported_file_type" };
    if (typeof f.mime === "string" && f.mime && f.mime !== real && !(f.mime === "image/jpg" && real === "image/jpeg")) return { status: 415, code: "file_type_mismatch" };
    if (real === "application/pdf") { const i = AI.pdfInfo(buf); if (i.encrypted) return { status: 422, code: "pdf_encrypted" }; if (i.pages && i.pages > L.pdfPages && !(b.pages && String(b.pages).trim())) return { status: 413, code: "too_many_pages" }; }
    files.push({ mime: real, b64: f.data });
  }
  return { files };
}
async function handler(req, res, deps) {
  const env = (deps && deps.env) || process.env, fetchFn = (deps && deps.fetch) || fetch, now = (deps && deps.now) || Date.now(), t0 = Date.now();
  try {
    if (req.method !== "POST") return fail(res, 405, "method_not_allowed", { Allow: "POST" });
    if (!originOk(req, env)) return fail(res, 403, "forbidden_origin");
    if (limitIp(ipOf(req), now)) return fail(res, 429, "rate_limited", { "Retry-After": "60" });
    const m = /^Bearer (\S+)$/.exec(req.headers.authorization || ""); if (!m || m[1].length > 4096 || !TOKEN.test(m[1])) return fail(res, 401, "unauthorized");
    const token = m[1], cfg = cfgFrom(env); if (!cfg) return fail(res, 503, "unavailable");
    const u = await fetchFn(`${cfg.url}/auth/v1/user`, { headers: { apikey: cfg.key, Authorization: "Bearer " + token }, signal: AbortSignal.timeout(5000) });
    let uj = null; try { uj = await u.json(); } catch {}
    if (!u.ok || !uj || !uj.id) return fail(res, 401, "unauthorized");
    const adm = await rpc(cfg, fetchFn, "is_admin", {}, token); if (!adm.ok || adm.data !== true) return fail(res, 403, "forbidden");
    if (limitUser(String(uj.id), now)) return fail(res, 429, "rate_limited", { "Retry-After": "60" });
    if (dayCap(String(uj.id), now, env)) return fail(res, 429, "daily_limit");
    if (!String(env.GEMINI_TIMETABLE_API_KEY || "").trim()) return fail(res, 503, "ai_unconfigured");

    const j = readBody(req); if (!j.body) return fail(res, j.status, j.code);
    const b = j.body, mode = b.mode; if (!["image", "pdf", "text"].includes(mode)) return fail(res, 400, "invalid_request");
    let out;
    if (mode === "text") {
      const d = typeof b.description === "string" ? b.description.replace(/[\u0000-\u001F\u007F]/g, " ").trim() : "";
      if (d.length < 8) return fail(res, 400, "description_too_short"); if (d.length > AI.LIMITS.description) return fail(res, 413, "description_too_long");
      out = await AI.fromText(env, fetchFn, { description: d, context: b.context });
    } else {
      const pg = mode === "pdf" ? AI.parsePages(b.pages) : { list: [] }; if (pg.bad) return fail(res, 400, "invalid_pages"); if (pg.tooMany) return fail(res, 413, "too_many_pages");
      const c = checkFiles(b, mode); if (!c.files) return fail(res, c.status, c.code);
      out = await AI.extract(env, fetchFn, { files: c.files, pages: pg.list, mode });
      if (!out.tables.length) return send(res, 200, { success: true, tables: [], warnings: out.warnings, batch: [], meta: { mode, ms: Date.now() - t0 } });
    }
    const v = TTV.validateBatch(out.tables);
    out.tables.forEach((t, i) => { t.issues = v.perTable[i]; });
    return send(res, 200, { success: true, tables: out.tables, warnings: out.warnings || [], missing: out.missing || [], batch: v.batch, meta: { mode, model: AI.modelName(env), ms: Date.now() - t0 } });
  } catch (e) {
    const k = e && e.kind && KIND_STATUS[e.kind]; if (k) return fail(res, k[0], k[1]);
    console.error("timetable_ai_error", e && e.name); return fail(res, 500, "internal_error");   // لا نسجّل محتوى الملفات ولا المفاتيح
  }
}
module.exports = (req, res) => handler(req, res);
module.exports.handler = handler; module.exports._limits = { limitIp, limitUser, daily };
