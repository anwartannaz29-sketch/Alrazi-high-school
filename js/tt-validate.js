/* js/tt-validate.js — محرك التحقق البرمجي لاستعمالات الزمن (V11). مستقل تمامًا عن الذكاء الاصطناعي.
   يعمل في المتصفح (window.TTV) وفي الخادم (require). لا يعتمد على أي مكتبة.
   شكل الجدول: { school_year, level, class_name, days:[1..7], periods:[{slot_no,label,starts_at,ends_at,is_break}],
                 entries:[{day,slot_no,subject,teacher_name,room,note,needs_review?,fields?,confidence?}], unplaced?:[] }
   مستويات المشكلات: error = يمنع الحفظ · warning = تحذير يحتاج مراجعة · incomplete = معلومة غير مكتملة · note = ملاحظة لا تمنع الحفظ.
   القيود تطابق قيود قاعدة البيانات (002_cms_timetable.sql) كي لا يفاجَأ المسؤول عند الحفظ. */
(function (root, factory) { const api = factory(); if (typeof module === "object" && module.exports) module.exports = api; else root.TTV = api; })(typeof self !== "undefined" ? self : this, function () {
  const DAY_AR = { 1: "الاثنين", 2: "الثلاثاء", 3: "الأربعاء", 4: "الخميس", 5: "الجمعة", 6: "السبت", 7: "الأحد" };
  const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
  const LIM = { subject: 80, teacher: 100, room: 40, note: 200, label: 40, level: 60, cls: 60, slots: 20 };
  const LV = { error: 0, warning: 1, incomplete: 2, note: 3 };

  const digits = s => String(s == null ? "" : s).replace(/[\u0660-\u0669]/g, c => c.charCodeAt(0) - 0x660).replace(/[\u06F0-\u06F9]/g, c => c.charCodeAt(0) - 0x6F0);
  const toMin = t => (typeof t === "string" && TIME_RE.test(t.slice(0, 5)) ? +t.slice(0, 2) * 60 + +t.slice(3, 5) : null);
  const hm = t => String(t || "").slice(0, 5);
  /* يقبل: 8:00 · 08h30 · 8h · 8.30 · 8 h 30 · 2:00 PM · أرقام عربية. لا يخمّن وقتًا غامضًا (رقم وحده ⇒ null). */
  function normTime(raw) {
    if (raw == null) return null;
    let s = digits(raw).trim().toLowerCase().replace(/\s+/g, " ");
    let pm = null; const ap = /\s*(am|pm|a\.m\.|p\.m\.)$/.exec(s); if (ap) { pm = ap[1][0] === "p"; s = s.slice(0, ap.index); }
    const m = /^(\d{1,2})\s*(?:[:.h]|\s)\s*(\d{2})?$/.exec(s) || /^(\d{1,2})\s*h$/.exec(s); if (!m) return null;
    let h = +m[1]; const mi = m[2] === undefined ? 0 : +m[2];
    if (pm !== null) { if (h < 1 || h > 12) return null; h = (h % 12) + (pm ? 12 : 0); }
    if (h > 23 || mi > 59) return null;
    return String(h).padStart(2, "0") + ":" + String(mi).padStart(2, "0");
  }
  const NAMES = {
    1: ["monday", "mon", "lundi", "lun", "الاثنين", "الإثنين", "اثنين", "اتنين"], 2: ["tuesday", "tue", "mardi", "mar", "الثلاثاء", "ثلاثاء"],
    3: ["wednesday", "wed", "mercredi", "mer", "الأربعاء", "الاربعاء", "أربعاء", "اربعاء"], 4: ["thursday", "thu", "jeudi", "jeu", "الخميس", "خميس"],
    5: ["friday", "fri", "vendredi", "ven", "الجمعة", "جمعة"], 6: ["saturday", "sat", "samedi", "sam", "السبت", "سبت"], 7: ["sunday", "sun", "dimanche", "dim", "الأحد", "الاحد", "أحد", "احد"]
  };
  function dayFrom(v) {
    if (typeof v === "number" && v >= 1 && v <= 7) return v | 0;
    const s = String(v == null ? "" : v).trim().toLowerCase().replace(/[.\s]+$/g, "").replace(/\s+/g, " ");
    if (/^[1-7]$/.test(s)) return +s;
    for (const [n, arr] of Object.entries(NAMES)) if (arr.includes(s)) return +n;
    return null;
  }
  const normName = s => String(s == null ? "" : s).normalize("NFKD").replace(/[\u064B-\u065F\u0670\u0300-\u036F]/g, "").replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const blank = v => v == null || String(v).trim() === "";

  function validateTable(t, o = {}) {
    const I = [], add = (level, code, msg, x) => I.push(Object.assign({ level, code, msg }, x || {}));
    t = t || {};
    const y = String(t.school_year || "").trim();
    if (!/^\d{4}-\d{4}$/.test(y)) add("error", "E_YEAR", "السنة الدراسية مطلوبة بصيغة 2026-2027.", { field: "school_year" });
    else if (+y.slice(5) !== +y.slice(0, 4) + 1) add("error", "E_YEAR", "السنة الثانية يجب أن تساوي الأولى + 1.", { field: "school_year" });
    const lv = String(t.level || "").trim(), cl = String(t.class_name || "").trim();
    if (!lv) add("error", "E_LEVEL", "المستوى مطلوب (لم يُستخرج من المصدر ولن يُخمَّن).", { field: "level" }); else if (lv.length > LIM.level) add("error", "E_LEVEL", "المستوى أطول من 60 حرفًا.", { field: "level" });
    if (!cl) add("error", "E_CLASS", "اسم القسم مطلوب (لم يُحدَّد من المصدر).", { field: "class_name" }); else if (cl.length > LIM.cls) add("error", "E_CLASS", "اسم القسم أطول من 60 حرفًا.", { field: "class_name" });

    const days = Array.isArray(t.days) ? t.days : [];
    const daysOk = days.length >= 1 && days.length <= 7 && days.every(d => Number.isInteger(d) && d >= 1 && d <= 7) && new Set(days).size === days.length;
    if (!daysOk) add("error", "E_DAYS", "أيام الدراسة غير صالحة: اختر يومًا واحدًا على الأقل.", { field: "days" });
    else if (days.includes(7)) add("note", "N_SUNDAY", "الجدول يتضمن يوم الأحد. تأكد أنه يوم دراسة في مؤسستك.");

    const ps = Array.isArray(t.periods) ? t.periods : [], es = Array.isArray(t.entries) ? t.entries : [];
    if (!ps.length) add("error", "E_NO_PERIODS", "لا توجد حصص معرّفة (أوقات). أضف حصة واحدة على الأقل.");
    if (ps.length > LIM.slots) add("error", "E_TOO_MANY_PERIODS", "عدد الحصص والاستراحات يتجاوز 20.");
    const slots = new Map(), good = [];
    ps.forEach(p => {
      const lab = `${hm(p.starts_at) || "؟"}–${hm(p.ends_at) || "؟"}`;
      if (!Number.isInteger(p.slot_no) || p.slot_no < 1 || p.slot_no > LIM.slots) add("error", "E_SLOT_NO", `رقم الحصة غير صالح (${lab}).`);
      else if (slots.has(p.slot_no)) add("error", "E_SLOT_DUP", `رقم الحصة ${p.slot_no} مكرر.`); else slots.set(p.slot_no, p);
      if (p.label && String(p.label).length > LIM.label) add("error", "E_LABEL", `اسم الحصة ${lab} أطول من 40 حرفًا.`, { slot_no: p.slot_no });
      const a = toMin(hm(p.starts_at)), b = toMin(hm(p.ends_at));
      if (a === null || b === null) return add("error", "E_TIME_FMT", `صيغة التوقيت غير صالحة (${lab}). المطلوب HH:MM.`, { slot_no: p.slot_no });
      if (b <= a) return add("error", "E_TIME_ORDER", `بداية الحصة يجب أن تسبق نهايتها (${lab}).`, { slot_no: p.slot_no });
      if (!p.is_break && (b - a < 20 || b - a > 240)) add("warning", "W_PERIOD_LEN", `مدة الحصة ${lab} غير معتادة (${b - a} دقيقة). تأكد من قراءتها.`, { slot_no: p.slot_no });
      good.push({ p, a, b });
    });
    const sorted = [...good].sort((x, y2) => x.a - y2.a || x.b - y2.b); let prev = null;
    sorted.forEach(c => { if (prev && c.a < prev.b) add("error", "E_PERIOD_OVERLAP", `حصتان متداخلتان زمنيًا: ${hm(prev.p.starts_at)}–${hm(prev.p.ends_at)} و ${hm(c.p.starts_at)}–${hm(c.p.ends_at)}.`, { slot_no: c.p.slot_no }); if (!prev || c.b > prev.b) prev = c; });

    const seen = new Set(); let noT = 0, noR = 0;
    const where = e => `${DAY_AR[e.day] || "يوم؟"} ${slots.get(e.slot_no) ? hm(slots.get(e.slot_no).starts_at) : ""}`.trim();
    es.forEach(e => {
      const ref = { day: e.day, slot_no: e.slot_no }, p = slots.get(e.slot_no);
      if (!Number.isInteger(e.day) || e.day < 1 || e.day > 7) add("error", "E_ENTRY_DAY", "يوم غير صالح في إحدى الحصص.", ref); else if (daysOk && !days.includes(e.day)) add("error", "E_ENTRY_DAY", `حصة في ${DAY_AR[e.day]} وهو ليس ضمن أيام الدراسة.`, ref);
      if (!p) add("error", "E_ENTRY_SLOT", `حصة (${where(e)}) مرتبطة بفترة غير موجودة.`, ref); else if (p.is_break) add("error", "E_ENTRY_BREAK", `مادة «${e.subject || "؟"}» موضوعة في فترة استراحة (${where(e)}).`, ref);
      const k = e.day + "/" + e.slot_no; if (seen.has(k)) add("error", "E_DUP_CELL", `خانة مكررة: ${where(e)} فيها أكثر من مادة (لا يمكن دمج حصتين).`, ref); seen.add(k);
      if (blank(e.subject)) add("error", "E_SUBJECT", `اسم المادة ناقص أو غير مقروء في ${where(e)}. أكمله أو احذف الحصة.`, ref);
      else if (String(e.subject).trim().length > LIM.subject) add("error", "E_LEN", `اسم المادة أطول من 80 حرفًا (${where(e)}).`, ref);
      if (e.teacher_name && String(e.teacher_name).length > LIM.teacher) add("error", "E_LEN", `اسم الأستاذ أطول من 100 حرف (${where(e)}).`, ref);
      if (e.room && String(e.room).length > LIM.room) add("error", "E_LEN", `القاعة أطول من 40 حرفًا (${where(e)}).`, ref);
      if (e.note && String(e.note).length > LIM.note) add("error", "E_LEN", `الملاحظة أطول من 200 حرف (${where(e)}).`, ref);
      if (e.needs_review) add("warning", "W_REVIEW", `تحتاج مراجعة: ${e.subject || "حصة"} — ${where(e)}${e.fields && e.fields.length ? " (" + e.fields.join("، ") + ")" : ""}.`, ref);
      else if (typeof e.confidence === "number" && e.confidence < 0.75) add("warning", "W_LOW_CONF", `قراءة ضعيفة الثقة: ${e.subject || "حصة"} — ${where(e)}. (الثقة مؤشر فقط وليست ضمانًا.)`, ref);
      if (!blank(e.subject) && blank(e.teacher_name)) noT++; if (!blank(e.subject) && blank(e.room)) noR++;
    });
    if (noT) add("incomplete", "I_NO_TEACHER", `${noT} حصة بلا اسم أستاذ (مسموح؛ أكمله إن كان ظاهرًا في مصدرك).`);
    if (noR) add("note", "N_NO_ROOM", `${noR} حصة بلا قاعة (مسموح).`);
    (t.unplaced || []).forEach(u => add("incomplete", "I_UNPLACED", `حصة لم توضع في الجدول: ${u.subject || "؟"}${u.day ? " — " + DAY_AR[u.day] : ""}${u.start_time ? " " + u.start_time : ""} — السبب: ${u.reason}. أضفها يدويًا إن لزم.`, { unplaced: true }));

    /* تعارض الأستاذ/القاعة داخل الجدول نفسه (ممكن فقط مع حصص متداخلة) */
    const clash = (kind, f, label) => {
      const by = new Map();
      es.forEach(e => { const n = normName(e[f]); const p = slots.get(e.slot_no); if (!n || !p || toMin(hm(p.starts_at)) === null || toMin(hm(p.ends_at)) === null) return; const key = e.day + "|" + n; (by.get(key) || by.set(key, []).get(key)).push({ e, a: toMin(hm(p.starts_at)), b: toMin(hm(p.ends_at)) }); });
      by.forEach(arr => { for (let i = 0; i < arr.length; i++) for (let j = i + 1; j < arr.length; j++) if (arr[i].a < arr[j].b && arr[j].a < arr[i].b && !(arr[i].e.slot_no === arr[j].e.slot_no)) add("warning", kind, `${label} «${arr[i].e[f]}» في حصتين متداخلتين يوم ${DAY_AR[arr[i].e.day]}.`, { day: arr[i].e.day }); });
    };
    clash("W_TEACHER_CLASH", "teacher_name", "الأستاذ"); clash("W_ROOM_CLASH", "room", "القاعة");

    /* تكرار مادة في اليوم نفسه بحصص غير متجاورة (ملاحظة فقط) */
    const order = [...good].filter(c => !c.p.is_break).sort((x, y2) => x.a - y2.a).map(c => c.p.slot_no), pos = Object.fromEntries(order.map((s, i) => [s, i]));
    const perDay = {}; es.forEach(e => { if (!blank(e.subject) && pos[e.slot_no] !== undefined) (perDay[e.day + "|" + normName(e.subject)] = perDay[e.day + "|" + normName(e.subject)] || []).push(pos[e.slot_no]); });
    Object.entries(perDay).forEach(([k, arr]) => { arr.sort((x, y2) => x - y2); if (arr.some((v, i) => i && v - arr[i - 1] > 1)) add("note", "N_REPEAT", `مادة تتكرر في ${DAY_AR[+k.split("|")[0]]} بحصص غير متجاورة. تأكد أنه مقصود.`); });
    if (o.emptyWarn !== false && !es.length && !(t.unplaced || []).length) add("warning", "W_EMPTY", "لا توجد حصص مستخرجة في هذا الجدول.");
    return I.sort((x, y2) => LV[x.level] - LV[y2.level]);
  }

  /* فحص مجموعة جداول: لكل جدول مشكلاته + تعارضات الأساتذة/القاعات بين الجداول + تكرار القسم نفسه */
  function validateBatch(tables) {
    const per = (tables || []).map(t => validateTable(t)), batch = [], label = t => `${t.level || "؟"} — ${t.class_name || "؟"}`;
    const rows = [];
    (tables || []).forEach((t, ti) => {
      const st = new Map((t.periods || []).map(p => [p.slot_no, p]));
      (t.entries || []).forEach(e => { const p = st.get(e.slot_no); if (p && toMin(hm(p.starts_at)) !== null && toMin(hm(p.ends_at)) !== null) rows.push({ ti, y: t.school_year, e, a: toMin(hm(p.starts_at)), b: toMin(hm(p.ends_at)) }); });
    });
    const sig = new Set();
    for (let i = 0; i < rows.length; i++) for (let j = i + 1; j < rows.length; j++) {
      const A = rows[i], B = rows[j]; if (A.ti === B.ti || A.y !== B.y || A.e.day !== B.e.day || !(A.a < B.b && B.a < A.b)) continue;
      for (const [f, kind, lab] of [["teacher_name", "W_X_TEACHER", "الأستاذ"], ["room", "W_X_ROOM", "القاعة"]]) {
        const n = normName(A.e[f]); if (!n || n !== normName(B.e[f])) continue;
        const key = [kind, n, A.e.day, Math.min(A.ti, B.ti), Math.max(A.ti, B.ti), Math.max(A.a, B.a)].join("|"); if (sig.has(key)) continue; sig.add(key);
        batch.push({ level: "warning", code: kind, msg: `${lab} «${A.e[f]}» مستعمل(ة) في وقت واحد يوم ${DAY_AR[A.e.day]} في جدولي ${label(tables[A.ti])} و ${label(tables[B.ti])}.`, tables: [A.ti, B.ti] });
      }
    }
    const ids = new Map();
    (tables || []).forEach((t, i) => { const k = [t.school_year, normName(t.level), normName(t.class_name)].join("|"); if (normName(t.class_name)) { if (ids.has(k)) batch.push({ level: "warning", code: "W_DUP_CLASS", msg: `جدولان بنفس القسم (${label(t)}): لن تُدمج حصصهما. راجع اسم القسم في أحدهما.`, tables: [ids.get(k), i] }); else ids.set(k, i); } });
    return { perTable: per, batch };
  }
  const summary = issues => issues.reduce((a, i) => (a[i.level]++, a), { error: 0, warning: 0, incomplete: 0, note: 0 });
  const canSave = issues => !issues.some(i => i.level === "error");
  return { validateTable, validateBatch, summary, canSave, normTime, dayFrom, toMin, hm, normName, digits, DAY_AR, LIM };
});
