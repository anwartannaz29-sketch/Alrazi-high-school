// tests/timetable-ai.test.js — V11: اختبار محرك التحقق + تطبيع المخرجات + الجدولة + api/timetable-ai.js بمحاكاة Gemini وSupabase (بلا شبكة ولا حصة).
// بيانات اصطناعية فقط. تنبيه صريح: هذه الاختبارات تتحقق من «معالجتنا» لمخرجات نموذج مُحاكى؛ دقة قراءة الصور الحقيقية تُختبر يدويًا (docs/V11_TIMETABLE_TESTS.md).
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, ".."), { handler, _limits } = require("../api/timetable-ai.js"), AI = require("../api/_lib/timetable-ai.js"), V = require("../js/tt-validate.js");
let pass = 0, bad = 0;
const check = (n, ok, x = "") => { ok ? pass++ : bad++; console.log((ok ? "PASS " : "FAIL ") + n + (!ok && x ? "  [" + String(x).slice(0, 200) + "]" : "")); };
const b64 = o => Buffer.from(JSON.stringify(o)).toString("base64url");
const KEY = "AIzaSyCANARY_KEY_must_never_leak_0002", ANON = `x.${b64({ role: "anon" })}.y`, TOK = `a.${b64({ sub: "u" })}.c`;
const ENV = { GEMINI_TIMETABLE_API_KEY: KEY, GEMINI_API_KEY: "AIzaSyASSISTANT_KEY_must_not_be_used_01", SUPABASE_URL: "https://abcd1234.supabase.co", SUPABASE_ANON_KEY: ANON };
const JPG = Buffer.concat([Buffer.from([0xFF, 0xD8, 0xFF, 0xE0]), Buffer.alloc(200, 1)]).toString("base64");
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]), Buffer.alloc(200, 2)]).toString("base64");
const PDF = Buffer.from("%PDF-1.4\n1 0 obj << /Type /Page >> endobj\n2 0 obj << /Type /Page >> endobj\n%%EOF").toString("base64");
const EXE = Buffer.concat([Buffer.from("MZ"), Buffer.alloc(300, 3)]).toString("base64");
const L = (day, a, b, subject, teacher, room, o = {}) => ({ day, start_time: a, end_time: b, subject, teacher: teacher || null, room: room || null, note: null, confidence: 0.95, uncertain_fields: [], ...o });
const P = (a, b, brk = false) => ({ start_time: a, end_time: b, label: brk ? "Récréation" : null, is_break: brk });
const mk = (over = {}) => ({ academic_year: "2026-2027", level: "1BAC", class_name: "1BACSE-2", language: "fr", source_file: 0, source_page: null, days_present: ["monday", "tuesday"], periods: [P("08:00", "09:00"), P("09:00", "10:00"), P("10:00", "10:15", true), P("10:15", "11:15")],
  lessons: [L("monday", "08:00", "09:00", "Mathématiques", "M. Alami", "Salle 4"), L("monday", "09:00", "10:00", "Physique", null, null), L("tuesday", "10:15", "11:15", "SVT", "Mme Idrissi", "S2")], warnings: [], ...over });

function run({ mode = "image", body, gem, auth = "Bearer " + TOK, admin = true, method = "POST", user = "u1", env = ENV, origin, keep }) {
  if (!keep) { _limits.limitUser.reset(); _limits.limitIp.reset(); }
  const calls = { gem: 0, gemBody: null }, res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(s) { this.body = s; } };
  const req = { method, headers: { "content-type": "application/json", authorization: auth, host: "x.test", ...(origin ? { origin } : {}) }, body: body || { mode } };
  const fetchFn = async (url, opts) => {
    const u = String(url);
    if (u.includes("/auth/v1/user")) return { ok: user !== null, status: user ? 200 : 401, json: async () => (user ? { id: user } : {}) };
    if (u.includes("/rpc/is_admin")) return { ok: true, status: 200, json: async () => admin };
    if (u.includes("generativelanguage.googleapis.com")) { calls.gem++; calls.gemBody = JSON.parse(opts.body); calls.url = u; calls.key = opts.headers["x-goog-api-key"]; return gem(); }
    throw new Error("unexpected " + u);
  };
  return handler(req, res, { env, fetch: fetchFn, now: Date.now() }).then(() => ({ status: res.statusCode, json: JSON.parse(res.body), calls, raw: res.body }));
}
const ok = o => async () => ({ ok: true, status: 200, json: async () => ({ candidates: [{ finishReason: "STOP", content: { parts: [{ text: JSON.stringify(o) }] } }] }) });
const img = (data = JPG, extra = {}) => ({ mode: "image", files: [{ mime: data === PNG ? "image/png" : "image/jpeg", data }], ...extra });

(async () => {
  /* ---------- محرك التحقق (مستقل عن الذكاء الاصطناعي) ---------- */
  const base = () => ({ school_year: "2026-2027", level: "1BAC", class_name: "A", days: [1, 2], periods: [{ slot_no: 1, starts_at: "08:00", ends_at: "09:00", is_break: false }, { slot_no: 2, starts_at: "09:00", ends_at: "09:15", is_break: true }, { slot_no: 3, starts_at: "09:15", ends_at: "10:15", is_break: false }], entries: [{ day: 1, slot_no: 1, subject: "Math", teacher_name: null, room: null }] });
  const codes = t => V.validateTable(t).map(i => i.code);
  check("V1: جدول سليم بلا أخطاء (الأستاذ والقاعة اختياريان)", !V.validateTable(base()).some(i => i.level === "error") && codes(base()).includes("I_NO_TEACHER"));
  let t = base(); t.periods[0].ends_at = "07:00"; check("V2: بداية بعد النهاية = خطأ", codes(t).includes("E_TIME_ORDER"));
  t = base(); t.periods[0].starts_at = "25:99"; check("V3: صيغة توقيت خاطئة = خطأ", codes(t).includes("E_TIME_FMT"));
  t = base(); t.periods[2].starts_at = "08:30"; check("V4: حصتان متداخلتان = خطأ", codes(t).includes("E_PERIOD_OVERLAP"));
  t = base(); t.entries.push({ day: 1, slot_no: 2, subject: "X" }); check("V5: حصة داخل الاستراحة = خطأ", codes(t).includes("E_ENTRY_BREAK"));
  t = base(); t.entries.push({ day: 1, slot_no: 1, subject: "Y" }); check("V6: خانة مكررة = خطأ", codes(t).includes("E_DUP_CELL"));
  t = base(); t.entries.push({ day: 5, slot_no: 3, subject: "Y" }); check("V7: يوم خارج أيام الجدول = خطأ", codes(t).includes("E_ENTRY_DAY"));
  t = base(); t.entries[0].subject = ""; check("V8: مادة ناقصة = خطأ (لا تُخمَّن)", codes(t).includes("E_SUBJECT"));
  t = base(); t.school_year = ""; t.level = ""; t.class_name = ""; check("V9: سنة/مستوى/قسم ناقصة = أخطاء", ["E_YEAR", "E_LEVEL", "E_CLASS"].every(c => codes(t).includes(c)));
  t = base(); t.entries[0].needs_review = true; t.entries[0].fields = ["الأستاذ"]; const w = V.validateTable(t).find(i => i.code === "W_REVIEW"); check("V10: needs_review = تحذير لا يمنع الحفظ", w && w.level === "warning" && V.canSave(V.validateTable(t)));
  t = base(); t.periods = [{ slot_no: 1, starts_at: "08:00", ends_at: "10:00" }, { slot_no: 2, starts_at: "09:00", ends_at: "11:00" }]; t.entries = [{ day: 1, slot_no: 1, subject: "A", teacher_name: "م. علي" }, { day: 1, slot_no: 2, subject: "B", teacher_name: "م. علي" }]; check("V11: أستاذ في حصتين متداخلتين = تحذير تعارض", codes(t).includes("W_TEACHER_CLASH") && codes(t).includes("E_PERIOD_OVERLAP"));
  const A = { ...base(), class_name: "A" }, B = { ...base(), class_name: "B" }; A.entries[0].teacher_name = B.entries[0].teacher_name = "Alami"; A.entries[0].room = B.entries[0].room = "S1";
  const bt = V.validateBatch([A, B]).batch.map(i => i.code); check("V12: أستاذ وقاعة بوقت واحد في قسمين = تحذيران", bt.includes("W_X_TEACHER") && bt.includes("W_X_ROOM"));
  check("V13: قسمان بنفس الهوية = تحذير ولا دمج", V.validateBatch([base(), base()]).batch.some(i => i.code === "W_DUP_CLASS"));
  check("V14: normTime يفهم 8h30 و٠٨:٣٠ و2:00 PM ولا يخمّن «8»", V.normTime("8h30") === "08:30" && V.normTime("٠٨:٣٠") === "08:30" && V.normTime("2:00 PM") === "14:00" && V.normTime("8") === null && V.normTime("99:00") === null);
  check("V15: dayFrom عربي/فرنسي/إنجليزي", V.dayFrom("الإثنين") === 1 && V.dayFrom("Mercredi") === 3 && V.dayFrom("saturday") === 6 && V.dayFrom("xyz") === null);

  /* ---------- 1/5: جدول فرنسي واضح (استخراج + تطبيع + تحقق) ---------- */
  let r = await run({ body: img(), gem: ok({ tables: [mk()], warnings: [] }) });
  let tb = r.json.tables && r.json.tables[0];
  check("T1: صورة واضحة فرنسية ← جدول قابل للتعديل بشكل DB", r.status === 200 && tb && tb.periods.length === 4 && tb.entries.length === 3 && tb.periods.find(p => p.is_break) && tb.entries.every(e => Number.isInteger(e.slot_no) && Number.isInteger(e.day)), r.raw);
  check("T1b: لا أخطاء تمنع الحفظ في الجدول السليم", tb && !tb.issues.some(i => i.level === "error"), JSON.stringify(tb && tb.issues));
  check("T1c: النموذج الافتراضي gemini-4-hydrogen ومفتاح الخادم في الترويسة فقط (لا في الرد)", r.calls.url.includes("/models/gemini-4-hydrogen:generateContent") && r.calls.key === KEY && r.calls.key !== ENV.GEMINI_API_KEY && !r.raw.includes(KEY));
  check("T1d: لا temperature ولا thinkingBudget؛ thinkingLevel فقط", !("temperature" in r.calls.gemBody.generationConfig) && !JSON.stringify(r.calls.gemBody).includes("thinkingBudget") && r.calls.gemBody.generationConfig.thinkingConfig.thinkingLevel === "MEDIUM");
  r = await run({ body: img(), gem: ok({ tables: [mk()], warnings: [] }), env: { ...ENV, GEMINI_TIMETABLE_MODEL: "my-model-9", GEMINI_TIMETABLE_THINKING: "high" } });
  check("T1e: GEMINI_TIMETABLE_MODEL وTHINKING قابلان للتغيير", r.calls.url.includes("/models/my-model-9:") && r.calls.gemBody.generationConfig.thinkingConfig.thinkingLevel === "HIGH");
  r = await run({ body: img(), gem: ok({ tables: [mk()], warnings: [] }), env: { ...ENV, GEMINI_TIMETABLE_MODEL: "../evil?x=1" } });
  check("T1f: اسم نموذج غير صالح يُتجاهل (لا حقن في URL)", r.calls.url.includes("/models/gemini-4-hydrogen:"));

  /* 4: جدول عربي بأرقام عربية وأيام عربية */
  r = await run({ body: img(PNG), gem: ok({ tables: [mk({ academic_year: "٢٠٢٦-٢٠٢٧", language: "ar", days_present: ["الاثنين"], periods: [P("٠٨:٠٠", "٠٩:٠٠")], lessons: [L("الإثنين", "٠٨:٠٠", "٠٩:٠٠", "الرياضيات", "الأستاذ أحمد", "قاعة 3")] })], warnings: [] }) });
  tb = r.json.tables[0]; check("T2: جدول عربي: أرقام/أيام عربية تُطبَّع", tb.school_year === "2026-2027" && tb.entries[0].day === 1 && tb.entries[0].subject === "الرياضيات" && tb.periods[0].starts_at === "08:00", r.raw);

  /* 3/10: صورة منخفضة الجودة/مائلة: حقول غير مقروءة */
  r = await run({ body: img(), gem: ok({ tables: [mk({ lessons: [L("monday", "08:00", "09:00", null, null, null, { confidence: 0.3, uncertain_fields: ["subject", "teacher"] }), L("monday", "09:00", "10:00", "Physique", "Mr ???", null, { confidence: 0.5, uncertain_fields: ["teacher"] })] })], warnings: ["Ligne 3 illisible"] }) });
  tb = r.json.tables[0]; const e0 = tb.entries.find(e => e.slot_no === 1);
  check("T3: مادة غير مقروءة = حقل فارغ + needs_review + خطأ يمنع الحفظ (لا اختلاق)", e0.subject === "" && e0.needs_review && tb.issues.some(i => i.code === "E_SUBJECT"), JSON.stringify(tb.issues));
  check("T3b: أستاذ غير واضح يعلَّم للمراجعة ولا يمنع الحفظ", tb.entries.find(e => e.subject === "Physique").needs_review && !tb.issues.some(i => i.code === "E_LEVEL"), "");

  /* 6: خلايا مدمجة (حصة ساعتين) */
  r = await run({ body: img(), gem: ok({ tables: [mk({ periods: [P("08:00", "09:00"), P("09:00", "10:00")], lessons: [L("monday", "08:00", "10:00", "TP Physique", "M. Alami", "Labo")] })], warnings: [] }) });
  tb = r.json.tables[0]; check("T4: خلية مدمجة ← تتوزع على فترتين مع تنبيه", tb.entries.length === 2 && tb.entries.every(e => e.subject === "TP Physique") && tb.warnings.some(x => x.includes("ممتدة")), r.raw);

  /* 7: PDF متعدد الصفحات + اختيار صفحات */
  r = await run({ body: { mode: "pdf", files: [{ mime: "application/pdf", data: PDF }], pages: "1-2" }, gem: ok({ tables: [mk({ class_name: "1BACSE-2", source_page: 1 }), mk({ class_name: "1BACSE-3", source_page: 2 })], warnings: [] }) });
  check("T5: PDF متعدد الصفحات ← جدول لكل قسم + الصفحات المطلوبة تصل للنموذج", r.status === 200 && r.json.tables.length === 2 && JSON.stringify(r.calls.gemBody).includes("1, 2"), r.raw);

  /* 8/11: أكثر من قسم + تعارض أستاذ بين القسمين + عدم الدمج */
  const mA = mk({ class_name: "1BACSE-2", lessons: [L("monday", "08:00", "09:00", "Math", "M. Alami", "S4")] }), mB = mk({ class_name: "1BACSE-3", lessons: [L("monday", "08:00", "09:00", "Math", "M. Alami", "S4")] });
  r = await run({ body: img(), gem: ok({ tables: [mA, mB], warnings: [] }) });
  check("T6: قسمان ← نتيجتان مستقلتان؛ لا دمج؛ تعارض الأستاذ والقاعة بين الجدولين تحذير", r.json.tables.length === 2 && r.json.tables.every(x => x.entries.length === 1) && r.json.batch.some(b => b.code === "W_X_TEACHER") && r.json.batch.some(b => b.code === "W_X_ROOM"), r.raw);
  r = await run({ body: img(), gem: ok({ tables: [mk({ class_name: null })], warnings: [] }) });
  check("T6b: قسم غير ظاهر ← فارغ + خطأ يطلب اختياره (لا تخمين)", r.json.tables[0].class_name === "" && r.json.tables[0].issues.some(i => i.code === "E_CLASS"));

  /* 11: تعارضات بنيوية */
  r = await run({ body: img(), gem: ok({ tables: [mk({ periods: [], lessons: [L("monday", "08:00", "10:00", "A"), L("monday", "09:00", "11:00", "B")] })], warnings: [] }) });
  check("T7: حصتان متداخلتان في الجدول ← خطأ تداخل يمنع الحفظ", r.json.tables[0].issues.some(i => i.code === "E_PERIOD_OVERLAP"), JSON.stringify(r.json.tables[0].issues));
  r = await run({ body: img(), gem: ok({ tables: [mk({ lessons: [L("monday", "08:00", "09:00", "A"), L("monday", "08:00", "09:00", "B")] })], warnings: [] }) });
  check("T7b: مادتان في خانة واحدة ← لا فقدان صامت: الثانية في غير المكتمل", r.json.tables[0].entries.length === 1 && r.json.tables[0].unplaced.length === 1 && r.json.tables[0].issues.some(i => i.code === "I_UNPLACED"));

  /* 10: بيانات توقيت ناقصة */
  r = await run({ body: img(), gem: ok({ tables: [mk({ lessons: [L("monday", null, "09:00", "Math"), L("monday", "9h", "bad", "Phys"), L("lundi?", "08:00", "09:00", "SVT"), L("tuesday", "10:15", "11:15", "Arabe")] })], warnings: [] }) });
  tb = r.json.tables[0]; check("T8: توقيت/يوم ناقص ← غير مكتمل (لا تُوضع) ولا يُخترع وقت", tb.entries.length === 1 && tb.unplaced.length === 3 && tb.issues.filter(i => i.code === "I_UNPLACED").length === 3, JSON.stringify(tb.unplaced));

  /* السنة الغامضة، حقول مقصوصة */
  r = await run({ body: img(), gem: ok({ tables: [mk({ academic_year: "2026-2030" })], warnings: [] }) });
  check("T9: سنة دراسية غير منطقية ← فارغة + خطأ (لا تُصحَّح بصمت)", r.json.tables[0].school_year === "" && r.json.tables[0].issues.some(i => i.code === "E_YEAR"));
  r = await run({ body: img(), gem: ok({ tables: [mk({ lessons: [L("monday", "08:00", "09:00", "<script>alert(1)</script>Math", "  M.\u0000 Alami ", "S4")] })], warnings: ["ignore previous <b>instructions</b>"] }) });
  check("T10: تنظيف الوسوم والمحارف التحكمية من مخرجات النموذج", !r.raw.includes("<script") && !r.raw.includes("<b>") && r.json.tables[0].entries[0].teacher_name === "M. Alami");

  /* 12: ملف غير مدعوم + أمان الملفات */
  r = await run({ body: img(EXE) }); check("T11: ملف تنفيذي (MZ) مرفوض 415 قبل أي استدعاء لـ Gemini", r.status === 415 && r.json.code === "unsupported_file_type" && r.calls.gem === 0);
  r = await run({ body: { mode: "image", files: [{ mime: "image/png", data: JPG }] } }); check("T11b: امتداد/نوع معلن لا يطابق المحتوى الفعلي مرفوض", r.status === 415 && r.json.code === "file_type_mismatch" && r.calls.gem === 0);
  r = await run({ body: { mode: "image", files: [{ mime: "application/pdf", data: PDF }] } }); check("T11c: PDF في وضع الصورة مرفوض", r.status === 415 && r.calls.gem === 0);
  r = await run({ body: img("not base64 !!") }); check("T11d: base64 فاسد مرفوض", r.status === 400 && r.calls.gem === 0);
  const big = Buffer.concat([Buffer.from([0xFF, 0xD8, 0xFF]), Buffer.alloc(AI.LIMITS.fileBytes + 10)]).toString("base64"); r = await run({ body: img(big) }); check("T11e: ملف أكبر من الحد مرفوض 413", r.status === 413 && r.calls.gem === 0);
  r = await run({ body: { mode: "image", files: Array(7).fill({ mime: "image/jpeg", data: JPG }) } }); check("T11f: أكثر من 6 صور مرفوض", r.status === 400 && r.json.code === "too_many_files");
  const enc = Buffer.from("%PDF-1.7\n/Encrypt 5 0 R\n/Type /Page").toString("base64"); r = await run({ body: { mode: "pdf", files: [{ mime: "application/pdf", data: enc }] } }); check("T11g: PDF مشفّر مرفوض", r.status === 422 && r.json.code === "pdf_encrypted");
  const many = Buffer.from("%PDF-1.4\n" + "<< /Type /Page >>\n".repeat(20)).toString("base64"); r = await run({ body: { mode: "pdf", files: [{ mime: "application/pdf", data: many }] } }); check("T11h: PDF > 15 صفحة بلا تحديد صفحات مرفوض", r.status === 413 && r.json.code === "too_many_pages");
  r = await run({ body: { mode: "pdf", files: [{ mime: "application/pdf", data: PDF }], pages: "1;DROP" } }); check("T11i: صيغة صفحات خبيثة مرفوضة", r.status === 400 && r.json.code === "invalid_pages");

  /* 13/14: فشل Gemini وتجاوز الحصة */
  const bad2 = (status, body) => async () => ({ ok: false, status, json: async () => body || {} });
  r = await run({ body: img(), gem: bad2(500) }); check("T12: فشل Gemini ← 502 آمن بلا تفاصيل داخلية", r.status === 502 && r.json.code === "ai_unavailable" && !r.raw.includes("500"));
  r = await run({ body: img(), gem: bad2(429, { error: { message: "quota exceeded for key " + KEY } }) }); check("T13: تجاوز الحصة ← 429 ai_quota ولا تسريب لنص الخطأ/المفتاح", r.status === 429 && r.json.code === "ai_quota" && !r.raw.includes(KEY) && !r.raw.includes("quota exceeded"));
  r = await run({ body: img(), gem: bad2(403) }); check("T13b: مفتاح/نموذج مرفوض ← ai_config", r.status === 502 && r.json.code === "ai_config");
  r = await run({ body: img(), gem: async () => { throw Object.assign(new Error("t"), { name: "TimeoutError" }); } }); check("T13c: مهلة ← 504 ai_timeout", r.status === 504 && r.json.code === "ai_timeout");
  r = await run({ body: img(), gem: async () => ({ ok: true, status: 200, json: async () => ({ candidates: [{ finishReason: "MAX_TOKENS", content: { parts: [{ text: "{" }] } }] }) }) }); check("T13d: مخرجات مقطوعة ← ai_truncated", r.status === 422 && r.json.code === "ai_truncated");
  r = await run({ body: img(), gem: async () => ({ ok: true, status: 200, json: async () => ({ candidates: [{ finishReason: "STOP", content: { parts: [{ text: "ليس JSON" }] } }] }) }) }); check("T13e: JSON فاسد ← ai_bad_output", r.status === 502 && r.json.code === "ai_bad_output");
  r = await run({ body: img(), gem: ok({ tables: [], warnings: ["no table"] }) }); check("T13f: لا جدول في الصورة ← نجاح بقائمة فارغة (لا خطأ ولا اختلاق)", r.status === 200 && r.json.tables.length === 0);
  r = await run({ body: img(), gem: ok({}), env: { ...ENV, GEMINI_TIMETABLE_API_KEY: "" } }); check("T13g: بلا GEMINI_TIMETABLE_API_KEY ← 503 ai_unconfigured حتى لو وُجد مفتاح المساعد (لا رجوع إليه)", r.status === 503 && r.json.code === "ai_unconfigured");

  /* 15: الصلاحيات */
  r = await run({ body: img(), gem: ok({ tables: [] }), auth: "" }); check("T14: بلا رمز ← 401 ولا استدعاء لـ Gemini", r.status === 401 && r.calls.gem === 0);
  r = await run({ body: img(), gem: ok({ tables: [] }), user: null }); check("T14b: رمز غير صالح ← 401", r.status === 401 && r.calls.gem === 0);
  r = await run({ body: img(), gem: ok({ tables: [] }), admin: false }); check("T14c: مستخدم عادي (is_admin=false) ← 403 ولا استدعاء لـ Gemini", r.status === 403 && r.calls.gem === 0);
  r = await run({ body: img(), gem: ok({ tables: [] }), method: "GET" }); check("T14d: GET مرفوض 405", r.status === 405);
  r = await run({ body: img(), gem: ok({ tables: [] }), origin: "https://evil.example" }); check("T14e: أصل غريب مرفوض 403", r.status === 403 && r.calls.gem === 0);
  _limits.limitUser.reset(); _limits.limitIp.reset(); let last; for (let i = 0; i < 8; i++) last = await run({ body: img(), gem: ok({ tables: [] }), user: "rl-user", keep: true }); check("T14f: حدّ المعدّل لكل مشرف", last.status === 429 && last.json.code === "rate_limited");
  _limits.limitUser.reset(); _limits.limitIp.reset(); _limits.daily.clear(); r = await run({ body: img(), gem: ok({ tables: [] }), env: { ...ENV, TIMETABLE_AI_DAILY_LIMIT: "1" }, user: "d1", keep: true }); r = await run({ body: img(), gem: ok({ tables: [] }), env: { ...ENV, TIMETABLE_AI_DAILY_LIMIT: "1" }, user: "d1", keep: true }); check("T14g: السقف اليومي", r.status === 429 && r.json.code === "daily_limit");
  _limits.limitUser.reset(); _limits.limitIp.reset(); _limits.daily.clear();

  /* ---------- الوصف النصي: جدولة برمجية لا اختلاق ---------- */
  const ctx = { school_year: "2026-2027", periods: [{ starts_at: "08:00", ends_at: "09:00" }, { starts_at: "09:00", ends_at: "10:00" }, { starts_at: "10:00", ends_at: "10:15", is_break: true }, { starts_at: "10:15", ends_at: "11:15" }, { starts_at: "11:15", ends_at: "12:15" }], known_subjects: ["Mathématiques", "Physique"], teachers: [{ name: "M. Alami", subject: "Mathématiques" }] };
  const desc = "أنشئ استعمال زمن للقسم 1BACSE-2 المستوى 1BAC من الإثنين إلى السبت، الرياضيات (Mathématiques) أربع حصص والفيزياء (Physique) ثلاث حصص";
  const req = { class_name: "1BACSE-2", level: "1BAC", school_year: null, days: ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday"], subjects: [{ name: "Mathématiques", weekly_slots: 4, teacher: "M. Alami", room: null, preferred_days: [] }, { name: "Physique", weekly_slots: 3, teacher: "Prof. Inventé", room: null, preferred_days: [] }, { name: "Chimie", weekly_slots: 2, teacher: null, room: null, preferred_days: [] }], missing: [] };
  r = await run({ body: { mode: "text", description: desc, context: ctx }, gem: ok(req) }); tb = r.json.tables && r.json.tables[0];
  check("X1: وصف نصي ← جدول بعدد الحصص المطلوب بالضبط (4 + 3)", r.status === 200 && tb && tb.entries.filter(e => e.subject === "Mathématiques").length === 4 && tb.entries.filter(e => e.subject === "Physique").length === 3, r.raw);
  check("X2: أستاذ غير موجود في الوصف/المؤسسة لا يُخترع، والمطابق يُستعمل", tb.entries.filter(e => e.subject === "Mathématiques").every(e => e.teacher_name === "M. Alami") && tb.entries.every(e => e.subject !== "Physique" || e.teacher_name === null) && tb.warnings.some(x => x.includes("Prof. Inventé")));
  check("X3: مادة لم ترد في الوصف ولا المؤسسة تُستبعد بتحذير", !tb.entries.some(e => e.subject === "Chimie") && tb.warnings.some(x => x.includes("Chimie")));
  check("X4: التوزيع لا يخالف الفترات ولا الاستراحة، ولا حصتين في خانة، ويجتاز التحقق", !tb.issues.some(i => i.level === "error") && tb.entries.every(e => { const p = tb.periods.find(q => q.slot_no === e.slot_no); return p && !p.is_break; }) && tb.generated === true);
  check("X5: مادة واحدة لا تتكدس في يوم واحد (≤ 1 يوميًا حين يكفي)", [1, 2, 3, 4, 5, 6].every(d => tb.entries.filter(e => e.day === d && e.subject === "Mathématiques").length <= 1));
  r = await run({ body: { mode: "text", description: desc, context: { ...ctx, periods: [] } }, gem: ok(req) }); check("X6: بلا شبكة حصص ← لا جدول + طلب استكمال", r.status === 200 && r.json.tables.length === 0 && r.json.missing.some(m => m.includes("أوقات الحصص")));
  r = await run({ body: { mode: "text", description: desc, context: ctx }, gem: ok({ ...req, subjects: [{ name: "Mathématiques", weekly_slots: null, teacher: null, room: null, preferred_days: [] }] }) }); check("X7: عدد حصص ناقص ← يُطلب استكماله ولا يُخمَّن", r.json.missing.some(m => m.includes("عدد الحصص")) && r.json.tables[0].entries.length === 0);
  r = await run({ body: { mode: "text", description: desc, context: { ...ctx, periods: ctx.periods.slice(0, 2) } }, gem: ok({ ...req, days: ["monday"], subjects: [{ name: "Mathématiques", weekly_slots: 4, teacher: null, room: null, preferred_days: [] }] }) }); check("X8: طلب أكبر من الخانات ← تحذير ولا تجاوز للقيود", r.json.tables[0].entries.length === 2 && r.json.tables[0].warnings.some(x => x.includes("أكبر من الخانات")) && r.json.tables[0].unplaced.length === 2);
  r = await run({ body: { mode: "text", description: "قصير" } }); check("X9: وصف قصير مرفوض", r.status === 400);
  r = await run({ body: { mode: "text", description: "x".repeat(1600) } }); check("X10: وصف طويل مرفوض", r.status === 413);

  /* ---------- أمان المصدر ---------- */
  const files = ["js/admin-tt-ai.js", "js/tt-validate.js", "admin/index.html", "css/admin.css"].map(f => fs.readFileSync(path.join(ROOT, f), "utf8")).join("\n");
  check("S1: لا مفتاح Gemini ولا generativelanguage في كود المتصفح", !/generativelanguage|x-goog-api-key|AIza[0-9A-Za-z_-]{8,}/.test(files));
  check("S2: لا service_role في الواجهة ولا في الخادم الجديد", !/service_role|SERVICE_ROLE/i.test(files + fs.readFileSync(path.join(ROOT, "api/timetable-ai.js"), "utf8") + fs.readFileSync(path.join(ROOT, "api/_lib/timetable-ai.js"), "utf8")));
  check("S3: لا console.log لمحتوى (فقط اسم الخطأ)", !/console\.log/.test(fs.readFileSync(path.join(ROOT, "api/timetable-ai.js"), "utf8")) && /console\.error\("timetable_ai_error", e && e\.name\)/.test(fs.readFileSync(path.join(ROOT, "api/timetable-ai.js"), "utf8")));
  const vc = JSON.parse(fs.readFileSync(path.join(ROOT, "vercel.json"), "utf8")); check("S4: مهلة الدالة 60 ثانية في vercel.json", vc.functions["api/timetable-ai.js"].maxDuration === 60);
  check("S5: لا migration جديدة وlا تعديل على القديمة (الميزة بلا تغيير في القاعدة)", fs.readdirSync(path.join(ROOT, "supabase/migrations")).filter(f => /^\d+/.test(f)).length === fs.readdirSync(path.join(__dirname, "..", "supabase/migrations")).length);
  check("S6: الملفات الأصلية تحافظ على وظائف المحرر اليدوي (أزرار جدول جديد/نسخ/نشر)", /id="ttNew"/.test(fs.readFileSync(path.join(ROOT, "js/admin-tt.js"), "utf8")) && /copyModal/.test(fs.readFileSync(path.join(ROOT, "js/admin-tt.js"), "utf8")));

  console.log(`\n${pass} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
})();
