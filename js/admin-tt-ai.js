/* admin-tt-ai.js (V11) — «إنشاء بالذكاء الاصطناعي» داخل إدارة استعمالات الزمن الحالية.
   المسار: استخراج (الخادم/Gemini) ← مراجعة وتصحيح هنا ← محرك التحقق (TTV) ← حفظ مسودة بنفس جداول/صلاحيات المحرر الحالي ← يُفتح المحرر اليدوي.
   لا نشر تلقائي أبدًا: النشر يبقى زرًا يدويًا في المحرر الحالي. الملف الأصلي يبقى في ذاكرة الصفحة فقط ولا يُخزَّن في أي مكان. */
(() => {
  if (!window.ADM || !window.TTV || !window.TT) return;
  const { $, esc, toast, busy, db, modal, confirmBox } = window.ADM, Q = encodeURIComponent, V = window.TTV, DAYS = V.DAY_AR;
  const DRAFT = "razi_draft_ttai_", LV = { error: "خطأ يمنع الحفظ", warning: "تحذير", incomplete: "غير مكتمل", note: "ملاحظة" };
  const MB = 1024 * 1024, MAX_IN = 20 * MB, MAX_SEND = 2.4 * MB, MAX_SIDE = 1800;
  const defYear = () => { const d = new Date(), y = d.getFullYear(); return d.getMonth() >= 6 ? `${y}-${y + 1}` : `${y - 1}-${y}`; };
  const ERR = { unauthorized: "انتهت جلسة الدخول. سجّل الدخول من جديد.", forbidden: "هذه الميزة للمشرفين فقط.", forbidden_origin: "طلب مرفوض (أصل غير مسموح).", rate_limited: "طلبات كثيرة. انتظر دقيقة ثم أعد المحاولة.", daily_limit: "بلغت السقف اليومي لاستعمال الميزة. استعمل المحرر اليدوي أو أعد المحاولة غدًا.",
    ai_quota: "تجاوزت حصة الذكاء الاصطناعي (Gemini) أو حدّ الاستعمال. أعد المحاولة لاحقًا أو راجع الفوترة/الحصة. المحرر اليدوي يعمل كالمعتاد.", ai_timeout: "استغرق التحليل وقتًا أطول من المسموح. جرّب صفحات أقل أو صورة أبسط أو خفّض عمق التفكير في إعدادات الخادم.", ai_config: "إعداد الذكاء الاصطناعي في الخادم غير صحيح (المفتاح أو النموذج). راجع docs/V11_GEMINI_SETUP.md.", ai_unconfigured: "الذكاء الاصطناعي غير مفعّل: مفتاح Gemini غير مضبوط في إعدادات Vercel (انظر docs/V11_GEMINI_SETUP.md).",
    ai_truncated: "الجدول أكبر من أن يُستخرج دفعة واحدة. قلّل عدد الصفحات/الصور.", ai_blocked: "رفض النموذج معالجة هذا المحتوى. جرّب ملفًا آخر.", ai_bad_output: "أعاد النموذج نتيجة غير قابلة للقراءة. أعد المحاولة.", ai_unavailable: "خدمة الذكاء الاصطناعي غير متاحة مؤقتًا. أعد المحاولة بعد قليل.",
    unsupported_file_type: "نوع الملف غير مدعوم. المسموح: JPG وPNG وPDF (يُفحص المحتوى الفعلي).", file_type_mismatch: "محتوى الملف لا يطابق نوعه المعلن.", file_too_large: "الملف أكبر من الحد المسموح (3 ميغابايت بعد التجهيز).", payload_too_large: "حجم الطلب كبير. قلّل عدد الملفات.", too_many_files: "عدد الملفات أكبر من المسموح.", too_many_pages: "عدد صفحات PDF أكبر من 15. حدّد الصفحات المطلوبة.", pdf_encrypted: "ملف PDF محمي بكلمة مرور.", invalid_pages: "صيغة الصفحات غير صالحة. مثال: 1-3,5", no_files: "لم تُرفق ملفات.", invalid_file: "ملف غير صالح.", description_too_short: "الوصف قصير جدًا.", description_too_long: "الوصف أطول من 1500 حرف.", unavailable: "الخدمة غير مهيّأة.", internal_error: "خطأ غير متوقع في الخادم." };
  let W = null;   // حالة الجلسة الحالية (في الذاكرة فقط)
  const view = () => $("#view");
  const sizeTxt = n => (n / 1024 < 1000 ? Math.round(n / 1024) + " ك.ب" : (n / MB).toFixed(1) + " م.ب");

  /* ================= 1) شاشة الإدخال ================= */
  function open() {
    W = { mode: "image", files: [], pages: "", desc: "", enhance: true, ref: "", grid: { start: "08:00", len: 55, count: 8, brk_after: 4, brk_len: 15 }, year: defYear(), level: "", cls: "", refs: [], abort: null, tables: [], batch: [], cur: 0, reviewed: [], saved: [] };
    renderInput();
    db("timetables?select=id,school_year,level,class_name&order=school_year.desc,level.asc,class_name.asc&limit=80").then(r => { if (W) { W.refs = r; const s = $("#aiRef"); if (s) s.innerHTML = refOpts(); } }).catch(() => {});
  }
  const refOpts = () => `<option value="">— عرّف الشبكة يدويًا —</option>${W.refs.map(r => `<option value="${esc(r.id)}" ${W.ref === r.id ? "selected" : ""}>${esc(r.school_year)} · ${esc(r.level)} · ${esc(r.class_name)}</option>`).join("")}`;

  function renderInput() {
    const m = W.mode, g = W.grid;
    view().innerHTML = `<div class="head"><h1>إنشاء استعمال زمن بالذكاء الاصطناعي</h1><button class="btn btn--outline btn--sm" id="aiBack" type="button">رجوع إلى المحرر</button></div>
    <p class="muted">النتيجة لا تُحفظ ولا تُنشر تلقائيًا: تراجعها هنا ثم تُحفظ كمسودة في المحرر الحالي، والنشر يبقى بموافقتك.</p>
    <div class="ai-modes" role="tablist" aria-label="طريقة الإنشاء">
      ${[["image", "استخراج من صورة"], ["pdf", "استخراج من PDF"], ["text", "إنشاء من وصف نصي"]].map(([k, t]) => `<button type="button" role="tab" class="chip ${m === k ? "is-on" : ""}" aria-selected="${m === k}" data-mode="${k}">${t}</button>`).join("")}</div>
    <div class="ai-box" id="aiBox">${m === "text" ? textForm() : fileForm()}</div>
    <div id="aiProg" aria-live="polite"></div>
    <div class="ai-actions"><button class="btn btn--primary" id="aiGo" type="button">${m === "text" ? "إنشاء الجدول المقترح" : "ابدأ التحليل"}</button><button class="btn btn--outline" id="aiCancel" type="button" hidden>إلغاء التحليل</button></div>`;
    $("#aiBack").onclick = () => { if (W && W.abort) W.abort.abort(); W = null; window.ADM.go("timetables"); };
    view().querySelectorAll("[data-mode]").forEach(b => (b.onclick = () => { if (W.busy) return; W.mode = b.dataset.mode; W.files = []; renderInput(); }));
    $("#aiGo").onclick = analyze; wire();
  }
  const fileForm = () => {
    const pdf = W.mode === "pdf";
    return `<div class="ai-drop" id="aiDrop" tabindex="0"><p><b>${pdf ? "اسحب ملف PDF هنا" : "اسحب الصور هنا"}</b> أو</p>
      <label class="btn btn--outline btn--sm" for="aiFile">اختر ${pdf ? "ملف PDF" : "صورة أو أكثر (JPG / PNG)"}</label>
      <input id="aiFile" class="sr" type="file" ${pdf ? 'accept="application/pdf"' : 'accept="image/jpeg,image/png" multiple'}>
      <small class="muted">${pdf ? "حتى 3 م.ب و15 صفحة. يدعم الجداول الرقمية والممسوحة ضوئيًا." : "حتى 6 صور. تُصغَّر داخل المتصفح قبل الإرسال والأصل لا يُرسل ولا يتغير."}</small></div>
      ${pdf ? `<label class="f">الصفحات المطلوب تحليلها (اختياري)<input id="aiPages" type="text" dir="ltr" inputmode="numeric" placeholder="1-3,5" value="${esc(W.pages)}"></label>` : `<label class="f f--chk"><input type="checkbox" id="aiEnh" ${W.enhance ? "checked" : ""}> تحسين التباين قبل الإرسال (يفيد مع الإضاءة الضعيفة)</label>`}
      <div id="aiFiles" class="ai-files">${filesHTML()}</div>`;
  };
  const filesHTML = () => W.files.map((f, i) => `<figure class="ai-file">${f.dataUrl ? `<img src="${f.dataUrl}" alt="معاينة ${esc(f.name)}">` : `<div class="ai-pdf" aria-hidden="true">PDF</div>`}
    <figcaption><b>${esc(f.name)}</b><small>${sizeTxt(f.bytes)}</small><span class="ai-file__a"><button type="button" class="btn btn--outline btn--sm" data-rm="${i}">حذف</button><label class="btn btn--outline btn--sm" for="aiRep${i}">استبدال</label><input id="aiRep${i}" class="sr" type="file" data-rep="${i}" accept="${f.kind === "pdf" ? "application/pdf" : "image/jpeg,image/png"}"></span></figcaption></figure>`).join("");
  const textForm = () => { const g = W.grid; return `<label class="f">وصف الجدول المطلوب *<textarea id="aiDesc" rows="5" maxlength="1500" placeholder="مثال: أنشئ استعمال زمن للقسم 1BACSE-2، من الإثنين إلى السبت، الرياضيات 4 حصص أسبوعيًا والفيزياء 3 حصص.">${esc(W.desc)}</textarea></label>
    <div class="ai-grid3"><label class="f">السنة الدراسية<input id="aiY" dir="ltr" value="${esc(W.year)}" placeholder="2026-2027"></label><label class="f">المستوى<input id="aiL" value="${esc(W.level)}" maxlength="60"></label><label class="f">القسم<input id="aiC" value="${esc(W.cls)}" maxlength="60"></label></div>
    <label class="f">شبكة الحصص (الأوقات)<select id="aiRef">${refOpts()}</select></label>
    <fieldset class="f" id="aiGridF" ${W.ref ? "hidden" : ""}><legend>أو عرّف الشبكة</legend><div class="ai-grid3">
      <label class="f">بداية اليوم<input id="gS" type="time" value="${esc(g.start)}"></label><label class="f">مدة الحصة (دقيقة)<input id="gLen" type="number" min="20" max="180" value="${g.len}"></label><label class="f">عدد الحصص<input id="gN" type="number" min="1" max="12" value="${g.count}"></label>
      <label class="f">استراحة بعد الحصة رقم (0 = بلا)<input id="gB" type="number" min="0" max="12" value="${g.brk_after}"></label><label class="f">مدة الاستراحة (دقيقة)<input id="gBL" type="number" min="5" max="60" value="${g.brk_len}"></label></div></fieldset>
    <p class="muted">النموذج يفهم طلبك فقط؛ توزيع الحصص برمجي ولا يخترع أساتذة. أسماء المواد والأساتذة تُطابَق مع وصفك ومع جداولك الحالية.</p>`; };

  function wire() {
    const drop = $("#aiDrop"), file = $("#aiFile");
    if (drop) { ["dragenter", "dragover"].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add("is-over"); })); ["dragleave", "drop"].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove("is-over"); }));
      drop.addEventListener("drop", e => addFiles([...(e.dataTransfer.files || [])])); drop.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); file.click(); } }); }
    if (file) file.onchange = () => { addFiles([...file.files]); file.value = ""; };
    const files = $("#aiFiles"); if (files) { files.onclick = e => { const b = e.target.closest("[data-rm]"); if (b) { W.files.splice(+b.dataset.rm, 1); redrawFiles(); } };
      files.onchange = async e => { const i = e.target.dataset && e.target.dataset.rep; if (i === undefined) return; const f = e.target.files[0]; if (!f) return; const r = await prep(f); if (r) { W.files[+i] = r; redrawFiles(); } e.target.value = ""; }; }
    const pg = $("#aiPages"); if (pg) pg.oninput = () => (W.pages = pg.value); const en = $("#aiEnh"); if (en) en.onchange = () => (W.enhance = en.checked);
    const ref = $("#aiRef"); if (ref) ref.onchange = () => { W.ref = ref.value; $("#aiGridF").hidden = !!W.ref; };
    ["aiDesc:desc", "aiY:year", "aiL:level", "aiC:cls"].forEach(p => { const [id, k] = p.split(":"), el = $("#" + id); if (el) el.oninput = () => (W[k] = el.value); });
    [["gS", "start"], ["gLen", "len"], ["gN", "count"], ["gB", "brk_after"], ["gBL", "brk_len"]].forEach(([id, k]) => { const el = $("#" + id); if (el) el.oninput = () => (W.grid[k] = el.type === "number" ? +el.value : el.value); });
  }
  const redrawFiles = () => { const b = $("#aiFiles"); if (b) b.innerHTML = filesHTML(); };

  /* ---------- تجهيز الملفات: فحص النوع الفعلي + تصغير الصور (الأصل لا يُمس) ---------- */
  async function magic(file) { const b = new Uint8Array(await file.slice(0, 8).arrayBuffer()); if (b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF) return "jpeg"; if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4E && b[3] === 0x47) return "png"; if (b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46) return "pdf"; return null; }
  const toB64 = blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = no; r.readAsDataURL(blob); });
  async function prep(file) {
    const k = await magic(file), want = W.mode === "pdf" ? "pdf" : null;
    if (!k || (want ? k !== "pdf" : k === "pdf")) { toast("نوع الملف غير مدعوم (المسموح: " + (want ? "PDF" : "JPG وPNG") + ").", true); return null; }
    if (file.size > MAX_IN) { toast("الملف أكبر من 20 م.ب.", true); return null; }
    if (k === "pdf") { if (file.size > 3 * MB) { toast("ملف PDF أكبر من 3 م.ب. قسّمه أو اضغطه.", true); return null; } const d = await toB64(file); return { name: file.name, bytes: file.size, kind: "pdf", b64: d.split(",")[1], dataUrl: null, mime: "application/pdf" }; }
    let bmp; try { bmp = await createImageBitmap(file); } catch { toast("تعذّر فتح الصورة. قد تكون تالفة.", true); return null; }
    const sc = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height)), w = Math.max(1, Math.round(bmp.width * sc)), h = Math.max(1, Math.round(bmp.height * sc));
    const cv = document.createElement("canvas"); cv.width = w; cv.height = h; const cx = cv.getContext("2d", { willReadFrequently: true }); cx.fillStyle = "#fff"; cx.fillRect(0, 0, w, h); cx.drawImage(bmp, 0, 0, w, h); if (bmp.close) bmp.close();
    if (W.enhance) stretch(cx, w, h);
    let q = 0.88, blob; for (; q > 0.4; q -= 0.12) { blob = await new Promise(r => cv.toBlob(r, "image/jpeg", q)); if (blob && blob.size <= MAX_SEND) break; }
    if (!blob || blob.size > MAX_SEND) { toast("تعذّر تصغير الصورة بما يكفي. جرّب صورة أقل دقة.", true); return null; }
    const d = await toB64(blob); return { name: file.name, bytes: blob.size, kind: "image", b64: d.split(",")[1], dataUrl: d, mime: "image/jpeg" };
  }
  function stretch(cx, w, h) {   // تمديد التباين بين المئينين 2% و98% للإضاءة (لا يصحّح الميل)
    const im = cx.getImageData(0, 0, w, h), a = im.data, hist = new Uint32Array(256);
    for (let i = 0; i < a.length; i += 4) hist[(a[i] * 0.3 + a[i + 1] * 0.59 + a[i + 2] * 0.11) | 0]++;
    const n = w * h; let lo = 0, hi = 255, s = 0; while (lo < 255 && (s += hist[lo]) < n * 0.02) lo++; s = 0; while (hi > 0 && (s += hist[hi]) < n * 0.02) hi--;
    if (hi - lo < 40) return; const k = 255 / (hi - lo);
    for (let i = 0; i < a.length; i += 4) { a[i] = Math.max(0, Math.min(255, (a[i] - lo) * k)); a[i + 1] = Math.max(0, Math.min(255, (a[i + 1] - lo) * k)); a[i + 2] = Math.max(0, Math.min(255, (a[i + 2] - lo) * k)); }
    cx.putImageData(im, 0, 0);
  }
  async function addFiles(list) {
    if (!list.length) return; if (W.mode === "pdf") list = list.slice(0, 1);
    for (const f of list) { if (W.mode === "pdf") W.files = []; else if (W.files.length >= 6) { toast("الحد الأقصى 6 صور.", true); break; } const r = await prep(f); if (r) W.files.push(r); }
    redrawFiles();
  }

  /* ================= 2) التحليل (حالة فعلية لا وهمية) ================= */
  const STEPS = ["قراءة الملف وتجهيزه", "إرسال الطلب إلى الخادم", "تحليل الذكاء الاصطناعي (قد يستغرق حتى دقيقة)", "التحقق البرمجي من البيانات", "تجهيز النتيجة للمراجعة"];
  function progress(state, failMsg) {   // state: [0..4] الخطوة الجارية؛ 5 = اكتمل
    const box = $("#aiProg"); if (!box) return;
    box.innerHTML = `<ol class="ai-steps">${STEPS.map((s, i) => `<li class="${i < state ? "is-done" : i === state ? (failMsg ? "is-fail" : "is-now") : ""}">${esc(s)}${i === 2 && state === 2 && !failMsg ? ` <span id="aiTick" class="muted"></span>` : ""}</li>`).join("")}</ol>${state < 5 && !failMsg ? '<progress aria-label="التحليل جارٍ"></progress>' : ""}${failMsg ? `<p class="msg" role="alert">${esc(failMsg)}</p>` : ""}`;
  }
  async function buildContext() {
    const c = { school_year: W.year, level: W.level, class_name: W.cls, periods: [], known_subjects: [], teachers: [] };
    try {
      const [es] = await Promise.all([db("timetable_entries?select=subject,teacher_name&limit=3000")]);
      c.known_subjects = [...new Set(es.map(e => e.subject))].slice(0, 60); const seen = new Set();
      es.forEach(e => { if (e.teacher_name && !seen.has(e.teacher_name)) { seen.add(e.teacher_name); c.teachers.push({ name: e.teacher_name, subject: e.subject }); } }); c.teachers = c.teachers.slice(0, 100);
    } catch (e) { if (e.code === "SESSION_EXPIRED") throw e; }
    if (W.ref) { const ps = await db(`timetable_periods?timetable_id=eq.${Q(W.ref)}&select=label,starts_at,ends_at,is_break&order=starts_at.asc`); c.periods = ps.map(p => ({ label: p.label, starts_at: V.hm(p.starts_at), ends_at: V.hm(p.ends_at), is_break: p.is_break })); }
    else { const g = W.grid; let t = V.toMin(g.start || ""); if (t === null) throw new Error("grid"); const len = Math.max(20, g.len | 0), n = Math.min(12, Math.max(1, g.count | 0)), f = x => String(Math.floor(x / 60)).padStart(2, "0") + ":" + String(x % 60).padStart(2, "0");
      for (let i = 1; i <= n; i++) { c.periods.push({ label: null, starts_at: f(t), ends_at: f(t + len), is_break: false }); t += len; if (g.brk_after === i && i < n && g.brk_len > 0) { c.periods.push({ label: "استراحة", starts_at: f(t), ends_at: f(t + g.brk_len), is_break: true }); t += g.brk_len; } } }
    return c;
  }
  async function analyze() {
    if (W.busy) return; const m = W.mode;
    if (m !== "text" && !W.files.length) return toast("اختر ملفًا أولًا.", true);
    if (m === "text" && (W.desc || "").trim().length < 8) return toast("اكتب وصفًا للجدول.", true);
    if (m === "pdf" && W.pages && !/^\d{1,3}(\s*-\s*\d{1,3})?(\s*,\s*\d{1,3}(\s*-\s*\d{1,3})?)*$/.test(W.pages.trim())) return toast("صيغة الصفحات غير صالحة. مثال: 1-3,5", true);
    W.busy = true; $("#aiGo").disabled = true; $("#aiCancel").hidden = false; progress(0);
    const ac = W.abort = new AbortController(); let tick = null, t0 = 0;
    $("#aiCancel").onclick = () => ac.abort();
    try {
      const body = { mode: m }; if (m === "text") { body.description = W.desc.trim(); body.context = await buildContext(); } else { body.files = W.files.map(f => ({ mime: f.mime, data: f.b64 })); if (m === "pdf" && W.pages.trim()) body.pages = W.pages.trim(); }
      progress(1); const token = await SB.token(); progress(2); t0 = Date.now(); tick = setInterval(() => { const e = $("#aiTick"); if (e) e.textContent = Math.round((Date.now() - t0) / 1000) + " ث"; }, 500);
      const to = setTimeout(() => ac.abort(), 70000);
      let r; try { r = await fetch("/api/timetable-ai", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token }, body: JSON.stringify(body), signal: ac.signal }); } finally { clearTimeout(to); clearInterval(tick); }
      let j = null; try { j = await r.json(); } catch {}
      if (!r.ok || !j || !j.success) { const c = j && j.code; throw Object.assign(new Error(c || "http_" + r.status), { aiCode: c || (r.status === 413 ? "payload_too_large" : "internal_error") }); }
      progress(3); await new Promise(r2 => setTimeout(r2, 0));
      W.tables = j.tables || []; W.missing = j.missing || []; W.warnings = j.warnings || []; revalidate(); progress(4);
      if (!W.tables.length) { progress(5); W.busy = false; $("#aiGo").disabled = false; $("#aiCancel").hidden = true; const why = W.missing.length ? "معلومات ناقصة لإنشاء الجدول:" : "لم يُعثر على جدول في المصدر."; return noResult(why); }
      W.reviewed = W.tables.map(() => false); W.cur = 0; progress(5); W.busy = false; renderReview();
    } catch (e) {
      clearInterval(tick); W.busy = false; if (!$("#aiGo")) return; $("#aiGo").disabled = false; $("#aiCancel").hidden = true;
      if (e.code === "SESSION_EXPIRED") return;
      const msg = e.name === "AbortError" ? "أُلغي التحليل أو انتهت المهلة. بياناتك الحالية لم تتأثر." : e.message === "grid" ? "وقت بداية اليوم غير صالح." : ERR[e.aiCode] || (e.aiCode ? "تعذّر التحليل (" + e.aiCode + ")." : "تعذّر الاتصال بالخادم. تحقق من الإنترنت."); progress(2, msg);
    }
  }
  function noResult(why) {
    const m = W.missing || []; $("#aiProg").innerHTML = `<div class="msg" role="status"><b>${esc(why)}</b>${m.length ? `<ul>${m.map(x => `<li>${esc(x)}</li>`).join("")}</ul><p>أكمل هذه المعلومات في الوصف أو الحقول أعلاه ثم أعد المحاولة.</p>` : `<p>جرّب صورة أوضح أو حدّد الصفحات الصحيحة، أو استعمل المحرر اليدوي.</p>`}${(W.warnings || []).map(x => `<p>${esc(x)}</p>`).join("")}</div>`;
  }
  function revalidate() { const v = V.validateBatch(W.tables); W.tables.forEach((t, i) => (t.issues = v.perTable[i])); W.batch = v.batch; }

  /* ================= 3) المراجعة والتصحيح ================= */
  const tname = (t, i) => `${t.level || "؟"} — ${t.class_name || "قسم غير محدد"}`;
  function renderReview() {
    const t = W.tables[W.cur], img = srcImage(t);
    const bt = W.tables.map((x, i) => { const s = V.summary(x.issues); return `<button type="button" role="tab" class="chip ${i === W.cur ? "is-on" : ""}" aria-selected="${i === W.cur}" data-tab="${i}">${esc(tname(x, i))}${s.error ? ` <span class="ai-bad">${s.error}</span>` : ""}${W.saved[i] ? " ✓" : W.reviewed[i] ? " ◦" : ""}</button>`; }).join("");
    view().innerHTML = `<div class="head"><h1>مراجعة الجداول المستخرجة</h1><button class="btn btn--outline btn--sm" id="aiRBack" type="button">إلغاء</button></div>
    <p class="muted">لم يُحفظ شيء بعد. صحّح ما يلزم، ثم علّم الجدول «راجعته» واحفظه كمسودة. لن يُنشر أي جدول دون ضغطك على «نشر» في المحرر.</p>
    ${W.warnings && W.warnings.length ? `<div class="msg" role="status">${W.warnings.map(x => `<p>${esc(x)}</p>`).join("")}</div>` : ""}
    <div class="ai-tabs" role="tablist" aria-label="الجداول المستخرجة">${bt}</div>
    <div id="aiBatchIss"></div>
    <section class="ai-rev ${img ? "ai-rev--split" : ""}"><div class="ai-rev__main">
      <div class="ai-grid3"><label class="f">السنة الدراسية *<input data-h="school_year" dir="ltr" value="${esc(t.school_year)}" placeholder="2026-2027"></label><label class="f">المستوى *<input data-h="level" maxlength="60" value="${esc(t.level)}"></label><label class="f">القسم *<input data-h="class_name" maxlength="60" value="${esc(t.class_name)}"></label></div>
      <fieldset class="f"><legend>أيام الدراسة</legend><div class="chk-row">${[1, 2, 3, 4, 5, 6, 7].map(n => `<label class="f f--chk"><input type="checkbox" data-day="${n}" ${t.days.includes(n) ? "checked" : ""}> ${DAYS[n]}</label>`).join("")}</div></fieldset>
      <details class="ai-det"><summary>الحصص والاستراحات (${t.periods.length})</summary><div id="aiPer">${periodsHTML(t)}</div><button type="button" class="btn btn--outline btn--sm" data-act="padd">إضافة حصة</button></details>
      <div id="aiIss"></div><div class="ttg-wrap" id="aiGrid"></div>
      <h2 class="ai-h2">الحصص <button type="button" class="btn btn--outline btn--sm" data-act="ladd">إضافة حصة</button></h2><div id="aiLes"></div>
      <label class="f f--chk ai-rv"><input type="checkbox" id="aiRv" ${W.reviewed[W.cur] ? "checked" : ""}> راجعتُ هذا الجدول بنفسي وقارنته بالمصدر</label>
      <div class="ai-actions"><button class="btn btn--primary" id="aiSave" type="button">حفظ كمسودة وفتحه في المحرر</button>${W.tables.length > 1 ? '<button class="btn btn--outline" id="aiSaveAll" type="button">حفظ كل الجداول المراجَعة كمسودات</button>' : ""}</div></div>
      ${img ? `<aside class="ai-rev__src"><h2 class="ai-h2">المصدر الأصلي</h2><img src="${img}" alt="الصورة الأصلية للجدول للمقارنة"></aside>` : ""}</section>`;
    $("#aiRBack").onclick = async () => { if (await confirmBox("ستفقد النتيجة المستخرجة غير المحفوظة. المتابعة؟", "مغادرة", true)) { W = null; window.ADM.go("timetables"); } };
    const root = view(); root.onclick = onClick; root.oninput = onInput; root.onchange = onInput; refresh();
  }
  const srcImage = t => { if (W.mode !== "image") return null; const i = t.source && Number.isInteger(t.source.file) ? t.source.file : (W.files.length === 1 ? 0 : -1); return W.files[i] && W.files[i].dataUrl || null; };
  const periodsHTML = t => t.periods.map((p, i) => `<div class="ai-per"><input data-p="${i}" data-k="label" value="${esc(p.label || "")}" placeholder="اسم (اختياري)" maxlength="40" aria-label="اسم الحصة">
    <input data-p="${i}" data-k="starts_at" type="time" value="${esc(V.hm(p.starts_at))}" aria-label="بداية الحصة"><input data-p="${i}" data-k="ends_at" type="time" value="${esc(V.hm(p.ends_at))}" aria-label="نهاية الحصة">
    <label class="f f--chk"><input type="checkbox" data-p="${i}" data-k="is_break" ${p.is_break ? "checked" : ""}> استراحة</label><button type="button" class="btn btn--outline btn--sm" data-act="pdel" data-i="${i}" aria-label="حذف الحصة">حذف</button></div>`).join("");
  function refresh() {
    const t = W.tables[W.cur]; revalidate();
    const g = $("#aiGrid"); if (g) g.innerHTML = window.TT.gridHTML(t, t.periods.map(p => ({ ...p })), t.entries);
    const flag = {}; t.issues.forEach(x => { if (x.day && x.slot_no && x.level !== "note") flag[x.day + "/" + x.slot_no] = true; });
    const sorted = [...t.entries.keys()].sort((a, b) => t.entries[a].day - t.entries[b].day || ((p => p ? V.hm(p.starts_at) : "")(t.periods.find(q => q.slot_no === t.entries[a].slot_no))).localeCompare((p => p ? V.hm(p.starts_at) : "")(t.periods.find(q => q.slot_no === t.entries[b].slot_no))));
    const les = $("#aiLes"); if (les) les.innerHTML = sorted.length ? sorted.map(i => { const e = t.entries[i], p = t.periods.find(q => q.slot_no === e.slot_no), bad = flag[e.day + "/" + e.slot_no] || e.needs_review;
      return `<article class="ai-les ${bad ? "is-flag" : ""}"><div><b>${esc(e.subject || "— بلا مادة —")}</b><small>${esc(DAYS[e.day] || "؟")} · ${p ? esc(V.hm(p.starts_at) + "–" + V.hm(p.ends_at)) : "؟"}${e.teacher_name ? " · " + esc(e.teacher_name) : ""}${e.room ? " · " + esc(e.room) : ""}</small>${bad ? `<small class="ai-warn">⚠ تحتاج مراجعة${e.fields && e.fields.length ? " (" + esc(e.fields.join("، ")) + ")" : ""}</small>` : ""}</div>
      <span class="ai-les__a"><button type="button" class="btn btn--outline btn--sm" data-act="ledit" data-i="${i}">تعديل</button><button type="button" class="btn btn--outline btn--sm" data-act="ldel" data-i="${i}">حذف</button></span></article>`; }).join("") : '<p class="empty">لا توجد حصص. أضف حصة.</p>';
    const s = V.summary(t.issues), iss = $("#aiIss");
    if (iss) iss.innerHTML = `<div class="ai-sum"><b>${s.error ? "يوجد " + s.error + " خطأ يمنع الحفظ" : "لا أخطاء تمنع الحفظ"}</b> · ${s.warning} تحذير · ${s.incomplete} غير مكتمل · ${s.note} ملاحظة</div>
      ${t.issues.length ? `<ul class="ai-iss">${t.issues.map((x, k) => `<li class="ai-iss--${x.level}"><span class="tag">${LV[x.level]}</span> ${esc(x.msg)}${x.unplaced ? ` <button type="button" class="btn btn--outline btn--sm" data-act="unp" data-i="${k}">أضفها</button>` : ""}</li>`).join("")}</ul>` : ""}
      ${(t.warnings || []).length ? `<details class="ai-det"><summary>ملاحظات الاستخراج (${t.warnings.length})</summary><ul>${t.warnings.map(x => `<li>${esc(x)}</li>`).join("")}</ul></details>` : ""}
      <p class="muted">${s.error ? "" : "اجتاز الفحص البرمجي لقيود الحفظ، لكن صحة المحتوى (الأسماء والأوقات) مسؤوليتك: قارنه بالمصدر."}</p>`;
    const bi = $("#aiBatchIss"); if (bi) bi.innerHTML = W.batch.length ? `<ul class="ai-iss">${W.batch.map(x => `<li class="ai-iss--${x.level}"><span class="tag">${LV[x.level]}</span> ${esc(x.msg)}</li>`).join("")}</ul>` : "";
    document.querySelectorAll("[data-tab] .ai-bad").forEach(() => {});
  }
  function onInput(e) {
    const t = W.tables[W.cur], el = e.target;
    if (el.dataset.h !== undefined) { t[el.dataset.h] = el.value.trim(); W.reviewed[W.cur] = false; const rv = $("#aiRv"); if (rv) rv.checked = false; return refresh(); }
    if (el.dataset.day !== undefined && e.type === "change") { const n = +el.dataset.day; t.days = el.checked ? [...new Set([...t.days, n])].sort((a, b) => a - b) : t.days.filter(d => d !== n); return refresh(); }
    if (el.dataset.p !== undefined) { const p = t.periods[+el.dataset.p]; if (!p) return; const k = el.dataset.k; p[k] = el.type === "checkbox" ? el.checked : (k === "label" ? (el.value.trim() || null) : el.value); return refresh(); }
    if (el.id === "aiRv") { W.reviewed[W.cur] = el.checked; const tb = document.querySelector(`[data-tab="${W.cur}"]`); if (tb) tb.textContent = tname(t) + (el.checked ? " ◦" : ""); }
  }
  async function onClick(e) {
    const tb = e.target.closest("[data-tab]"); if (tb) { W.cur = +tb.dataset.tab; return renderReview(); }
    if (e.target.id === "aiSave") return saveOne(W.cur, e.target); if (e.target.id === "aiSaveAll") return saveAll(e.target);
    const b = e.target.closest("[data-act]"); if (!b) return; const t = W.tables[W.cur], i = +b.dataset.i;
    if (b.dataset.act === "padd") { const used = new Set(t.periods.map(p => p.slot_no)); let n = 1; while (used.has(n) && n <= 20) n++; if (n > 20) return toast("الحد الأقصى 20 حصة/استراحة.", true); const last = [...t.periods].sort((a, c) => V.hm(a.starts_at).localeCompare(V.hm(c.starts_at))).pop(), s = last ? V.hm(last.ends_at) : "08:00", sm = V.toMin(s) ?? 480, f = x => String(Math.floor(x / 60) % 24).padStart(2, "0") + ":" + String(x % 60).padStart(2, "0");
      t.periods.push({ slot_no: n, label: null, starts_at: f(sm), ends_at: f(sm + 55), is_break: false }); $("#aiPer").innerHTML = periodsHTML(t); return refresh(); }
    if (b.dataset.act === "pdel") { const p = t.periods[i], k = t.entries.filter(x => x.slot_no === p.slot_no); if (k.length && !(await confirmBox(`حذف هذه الحصة سيُخرج ${k.length} مادة من الجدول (تُحفظ في قائمة «غير مكتمل» لإعادة إضافتها).`, "حذف", true))) return;
      k.forEach(x => t.unplaced.push({ subject: x.subject, day: x.day, start_time: V.hm(p.starts_at), reason: "حُذفت الحصة", teacher_name: x.teacher_name, room: x.room })); t.entries = t.entries.filter(x => x.slot_no !== p.slot_no); t.periods.splice(i, 1); $("#aiPer").innerHTML = periodsHTML(t); return refresh(); }
    if (b.dataset.act === "ldel") { t.entries.splice(i, 1); return refresh(); }
    if (b.dataset.act === "ledit") return lessonModal(t, t.entries[i], false);
    if (b.dataset.act === "ladd") return lessonModal(t, { day: t.days[0] || 1, slot_no: (t.periods.find(p => !p.is_break) || {}).slot_no || 1, subject: "", teacher_name: null, room: null, note: null }, true);
    if (b.dataset.act === "unp") { const k = t.issues.filter(x => x.unplaced); const idx = [...document.querySelectorAll('[data-act="unp"]')].indexOf(b), u = t.unplaced[idx]; if (!u) return;
      const slot = (t.periods.find(p => !p.is_break && V.hm(p.starts_at) === u.start_time) || t.periods.find(p => !p.is_break) || {}).slot_no || 1; return lessonModal(t, { day: u.day || t.days[0] || 1, slot_no: slot, subject: u.subject || "", teacher_name: u.teacher_name || null, room: u.room || null, note: null }, true, u); }
  }
  async function lessonModal(t, e, isNew, unp) {
    const slots = t.periods.filter(p => !p.is_break).sort((a, b) => V.hm(a.starts_at).localeCompare(V.hm(b.starts_at))), days = t.days.length ? t.days : [1, 2, 3, 4, 5, 6];
    if (!slots.length) return toast("عرّف حصة واحدة على الأقل أولًا (قسم «الحصص والاستراحات»).", true);
    await modal({ title: isNew ? "إضافة حصة" : "تعديل الحصة", wide: false, body: `<label class="f">المادة *<input name="s" maxlength="80" value="${esc(e.subject)}" required></label>
      <label class="f">اليوم<select name="d">${days.map(d => `<option value="${d}" ${d === e.day ? "selected" : ""}>${DAYS[d]}</option>`).join("")}</select></label>
      <label class="f">الحصة<select name="sl">${slots.map(p => `<option value="${p.slot_no}" ${p.slot_no === e.slot_no ? "selected" : ""}>${esc((p.label ? p.label + " · " : "") + V.hm(p.starts_at) + "–" + V.hm(p.ends_at))}</option>`).join("")}</select></label>
      <label class="f">الأستاذ<input name="t" maxlength="100" value="${esc(e.teacher_name || "")}"></label><label class="f">القاعة<input name="r" maxlength="40" value="${esc(e.room || "")}"></label><label class="f">ملاحظة<input name="n" maxlength="200" value="${esc(e.note || "")}"></label>`,
      onSubmit: (f, fail) => { const s = f.s.value.trim(); if (!s) return fail("اسم المادة مطلوب."); const d = +f.d.value, sl = +f.sl.value; if (t.entries.some(x => x !== e && x.day === d && x.slot_no === sl)) return fail("هذه الخانة مشغولة بمادة أخرى. احذفها أو اختر خانة أخرى.");
        Object.assign(e, { subject: s, day: d, slot_no: sl, teacher_name: f.t.value.trim() || null, room: f.r.value.trim() || null, note: f.n.value.trim() || null, needs_review: false, fields: [], confidence: null, from_span: false }); if (isNew) t.entries.push(e); if (unp) t.unplaced.splice(t.unplaced.indexOf(unp), 1); } });
    refresh();
  }

  /* ================= 4) الحفظ كمسودة (نفس الجداول/RLS؛ لا نشر) ================= */
  async function createDraft(t) {
    const same = await db(`timetables?school_year=eq.${Q(t.school_year)}&level=eq.${Q(t.level)}&class_name=eq.${Q(t.class_name)}&select=id,status`).catch(() => []);
    if (same.some(x => x.status === "published") && !(await confirmBox(`يوجد جدول منشور لـ «${t.level} — ${t.class_name}». ستُنشأ مسودة جديدة ولن يُستبدل المنشور ولن يتغير.`, "إنشاء مسودة"))) return null;
    const [nt] = await db("timetables", { method: "POST", body: { school_year: t.school_year, level: t.level, class_name: t.class_name, days: t.days, notes: null } });
    try {
      await db("timetable_periods", { method: "POST", body: t.periods.map(p => ({ timetable_id: nt.id, slot_no: p.slot_no, label: p.label || null, starts_at: V.hm(p.starts_at), ends_at: V.hm(p.ends_at), is_break: !!p.is_break })) });
      if (t.entries.length) await db("timetable_entries", { method: "POST", body: t.entries.map(x => ({ timetable_id: nt.id, day: x.day, slot_no: x.slot_no, subject: x.subject.trim(), teacher_name: x.teacher_name || null, room: x.room || null, note: x.note || null })) });
    } catch (er) { try { await db(`timetables?id=eq.${Q(nt.id)}`, { method: "DELETE" }); } catch {} throw er; }   // لا مسودة نصف مكتملة
    try { const keep = t.issues.filter(x => x.level !== "note").map(x => ({ level: x.level, msg: x.msg })); if (keep.length) sessionStorage.setItem(DRAFT + nt.id, JSON.stringify({ gen: !!t.generated, issues: keep.slice(0, 40), warnings: (t.warnings || []).slice(0, 20) })); } catch {}
    return nt.id;
  }
  function gate(i) {
    const t = W.tables[i]; if (W.saved[i]) return "حُفظ هذا الجدول سابقًا.";
    if (!V.canSave(t.issues)) return "أصلح الأخطاء الحمراء أولًا (القائمة أعلاه).";
    if (!W.reviewed[i]) return "علّم الجدول «راجعتُه» أولًا.";
    if (t.entries.some(x => x.needs_review) && !W.reviewed[i]) return "راجع الحصص المعلّمة.";
    return "";
  }
  async function saveOne(i, btn) {
    const m = gate(i); if (m) return toast(m, true); busy(btn, true);
    try { const id = await createDraft(W.tables[i]); if (!id) return; W.saved[i] = id; toast("حُفظ كمسودة. راجعه في المحرر ثم انشره عند الجاهزية."); const left = W.tables.some((_, k) => !W.saved[k]); if (!left || W.tables.length === 1) { const go = W.tables.length === 1 ? id : null; W = null; return go ? window.ADM.ttOpen(go) : window.ADM.go("timetables"); } renderReview(); }
    catch (e) { if (e.code !== "SESSION_EXPIRED") toast(window.ADM.apiErr(e), true); } finally { busy(btn, false); }
  }
  async function saveAll(btn) {
    const idx = W.tables.map((_, i) => i).filter(i => !gate(i)); if (!idx.length) return toast("لا جدول جاهز: علّم الجداول «راجعتُها» وأصلح أخطاءها.", true);
    const skipped = W.tables.length - idx.length - W.saved.filter(Boolean).length; busy(btn, true); let ok = 0;
    try { for (const i of idx) { const id = await createDraft(W.tables[i]); if (id) { W.saved[i] = id; ok++; } } }
    catch (e) { if (e.code !== "SESSION_EXPIRED") toast(window.ADM.apiErr(e), true); } finally { busy(btn, false); }
    toast(`حُفظت ${ok} مسودة.${skipped > 0 ? ` بقي ${skipped} جدول غير جاهز.` : ""}`); if (W.tables.every((_, k) => W.saved[k])) { W = null; return window.ADM.go("timetables"); } renderReview();
  }

  /* تنبيهات المسودة داخل المحرر الحالي (من sessionStorage؛ تُمسح مع تسجيل الخروج) */
  function banner(id, box) {
    if (!box) return; let d = null; try { d = JSON.parse(sessionStorage.getItem(DRAFT + id) || "null"); } catch {}
    if (!d) { box.innerHTML = ""; return; }
    box.innerHTML = `<div class="msg" role="status"><b>${d.gen ? "هذه مسودة مقترحة بالذكاء الاصطناعي" : "هذه مسودة مستخرجة بالذكاء الاصطناعي"} — راجعها قبل النشر.</b>${d.issues.length ? `<details><summary>${d.issues.length} تنبيه من الفحص</summary><ul>${d.issues.map(x => `<li>${esc(x.msg)}</li>`).join("")}</ul></details>` : ""}<button type="button" class="btn btn--outline btn--sm" id="aiBnX">إخفاء</button></div>`;
    $("#aiBnX").onclick = () => { try { sessionStorage.removeItem(DRAFT + id); } catch {} box.innerHTML = ""; };
  }
  window.ADM.ttAi = { open, banner };
})();
