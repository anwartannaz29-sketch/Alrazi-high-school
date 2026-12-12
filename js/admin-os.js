/* admin-os.js — RAZI OS: Liquid Navigation + لوحة الأوامر + الداشبورد التنفيذي. يعتمد على window.ADM (admin.js) ولا يضيف أي مسار بيانات جديد:
   كل الأرقام من استعلامات Supabase القائمة بصلاحيات المشرف (RLS)، وكل أمر يُشغّل زرًا موجودًا فعلًا في الوحدة. */
(() => {
  if (!window.ADM) return;
  const { $, esc, fmt, db } = window.ADM, root = document.documentElement;
  const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches, fine = matchMedia("(pointer: fine)").matches;
  const I = { dash: "M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z", tt: "M4 5h16v15H4zM4 10h16M9 5v15", news: "M5 4h11v16H5zM16 8h3v9a3 3 0 0 1-3 3M8 8h5M8 12h5M8 16h3", ann: "M4 10v4h3l7 4V6l-7 4zM18 9a4 4 0 0 1 0 6", bell: "M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0", file: "M7 3h8l4 4v14H7zM14 3v5h5", people: "M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20a6 6 0 0 1 12 0M16 6a3 3 0 0 1 0 6M18 20a6 6 0 0 0-3-5", img: "M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M9 9.5h.01", star: "M12 3l2.8 5.8 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.3l1.1-6.2L3 9.7l6.2-.9z", life: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM8 14s1.5 2 4 2 4-2 4-2M9 9.5h.01M15 9.5h.01", inst: "M3 20h18M5 20V9l7-5 7 5v11M9 20v-6h6v6", cog: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12a7 7 0 0 0-.1-1.2l2-1.5-2-3.4-2.3.9a7 7 0 0 0-2-1.2L14 3h-4l-.6 2.6a7 7 0 0 0-2 1.2l-2.3-.9-2 3.4 2 1.5a7 7 0 0 0 0 2.4l-2 1.5 2 3.4 2.3-.9a7 7 0 0 0 2 1.2L10 21h4l.6-2.6a7 7 0 0 0 2-1.2l2.3.9 2-3.4-2-1.5c.1-.4.1-.8.1-1.2z", search: "M11 18a7 7 0 1 1 0-14 7 7 0 0 1 0 14zM21 21l-5-5", plus: "M12 5v14M5 12h14", spark: "M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z", grid: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z", out: "M10 4H5v16h5M15 8l4 4-4 4M19 12H9", globe: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" };
  const ic = n => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${I[n]}"/></svg>`;
  /* الأقسام الفعلية فقط. المجموعات تنظيمية؛ لا يوجد في المشروع قسم للتلاميذ ولا للمستخدمين/الصلاحيات ولا لسجل النشاط، فلم تُضَف. */
  const NAV = [
    ["COMMAND", "القيادة", [["dash", "dash", "الرئيسية", "Accueil"], ["notifications", "bell", "إدارة الإشعارات", "Notifications"]]],
    ["ACADEMIC", "الأكاديمي", [["timetables", "tt", "استعمال الزمن", "Emplois du temps"], ["resources", "file", "الدروس والملفات", "Cours et fichiers"]]],
    ["PEOPLE", "الأشخاص", [["teachers", "people", "الأساتذة", "Enseignants"], ["inst", "inst", "الأطر والإحصائيات", "Équipe et chiffres"]]],
    ["PUBLISHING", "النشر", [["news", "news", "الأخبار", "Actualités"], ["announcements", "ann", "الإعلانات", "Annonces"], ["gallery", "img", "المعرض", "Galerie"], ["life", "life", "الأنشطة والأندية", "Activités"], ["achievements", "star", "الإنجازات", "Réalisations"]]],
    ["SYSTEM", "النظام", [["settings", "cog", "معلومات المؤسسة", "Paramètres"]]]
  ];
  const FR = { "القيادة": "COMMANDE", "الأكاديمي": "ACADÉMIQUE", "الأشخاص": "PERSONNES", "النشر": "PUBLICATION", "النظام": "SYSTÈME" };
  const fr = () => root.lang === "fr", L = (ar, f) => (fr() ? f : ar);
  const flat = NAV.flatMap(g => g[2]);

  /* ---------- أمر يشغّل زرًا قائمًا في الوحدة ---------- */
  function act(tab, sel) {
    ADM.go(tab); if (!sel) return; let n = 0;
    const t = setInterval(() => { const b = document.querySelector("#view " + sel); if (b || ++n > 30) { clearInterval(t); if (b) b.click(); } }, 50);
  }
  const CMDS = [
    ["news", "plus", "إنشاء خبر", "Créer une actualité", () => act("news", "#addBtn")], ["announcements", "plus", "إنشاء إعلان", "Créer une annonce", () => act("announcements", "#addBtn")],
    ["resources", "plus", "إضافة مورد تعليمي", "Ajouter une ressource", () => act("resources", "[data-add]")], ["teachers", "plus", "إضافة أستاذ", "Ajouter un enseignant", () => act("teachers", "[data-add]")],
    ["timetables", "plus", "جدول استعمال زمن جديد", "Nouvel emploi du temps", () => act("timetables", "#ttNew")], ["timetables", "spark", "إنشاء جدول بالذكاء الاصطناعي", "Créer par IA", () => act("timetables", "#ttAi")],
    ["notifications", "plus", "إشعار جديد", "Nouvelle notification", () => act("notifications", "[data-add]")], ["gallery", "img", "فتح مكتبة الصور", "Ouvrir la galerie", () => ADM.go("gallery")]
  ];

  /* ---------- بناء القشرة ---------- */
  const navBtn = (k, i, ar, f) => `<button type="button" class="os-nav" data-tab="${k}" aria-pressed="false" title="${esc(L(ar, f))}">${ic(i)}<span data-l="${esc(ar)}|${esc(f)}">${esc(L(ar, f))}</span></button>`;
  function build() {
    $("#tabs").innerHTML = NAV.map(([, g, items]) => `<div class="os-grp" data-l="${g}|${FR[g]}">${esc(L(g, FR[g]))}</div>` + items.map(x => navBtn(...x)).join("")).join("");
    $("#osMob").innerHTML = navBtn("dash", "dash", "الرئيسية", "Accueil") + navBtn("news", "news", "الأخبار", "Actus") + `<button type="button" class="os-fab" id="osFab" aria-label="${esc(L("الأوامر والأقسام", "Commandes"))}">${ic("grid")}</button>` + navBtn("timetables", "tt", "الجداول", "Horaires") + navBtn("announcements", "ann", "الإعلانات", "Annonces");
    $("#osMob").onclick = e => { const b = e.target.closest("[data-tab]"); if (b) ADM.go(b.dataset.tab); };
    $("#osSearchBtn").insertAdjacentHTML("afterbegin", ic("search")); $("#osBell").innerHTML = ic("bell"); $("#osSite").insertAdjacentHTML("afterbegin", ic("globe")); $("#logoutBtn").insertAdjacentHTML("afterbegin", ic("out"));
  }
  function paintUser() { const s = window.SB && SB.session(), e = (s && s.user && s.user.email) || "?"; $("#osAv").textContent = e[0]; $("#osAv").title = e; }
  addEventListener("razi:tab", e => { document.querySelectorAll(".os-nav[data-tab]").forEach(b => b.setAttribute("aria-pressed", b.dataset.tab === e.detail)); paintUser(); const s = $("#osSheet"); if (s && s.open) s.close(); });
  function relabel() { document.querySelectorAll("[data-l]").forEach(el => { const [a, f] = el.dataset.l.split("|"); el.textContent = L(a, f); }); document.querySelectorAll(".os-nav[title]").forEach(b => { const s = b.querySelector("span"); if (s) b.title = s.textContent; }); $("#osSearchTxt").textContent = L("بحث وأوامر…", "Rechercher…"); $("#osLang").textContent = fr() ? "AR" : "FR"; }
  $("#osLang").onclick = () => { const n = fr() ? "ar" : "fr"; root.lang = n; root.dir = n === "fr" ? "ltr" : "rtl"; try { localStorage.setItem("lang", n); } catch (e) {} relabel(); ADM.go(window.ADM.tab ? ADM.tab() : "dash"); };

  build(); relabel(); paintUser();

  /* ---------- لوحة الأوامر ---------- */
  const REC = "razi_os_recent";
  const recent = () => { try { return JSON.parse(localStorage.getItem(REC) || "[]"); } catch { return []; } };
  const pal = $("#osPal"), pin = pal.querySelector("input"), plist = pal.querySelector("ul"); let sel = 0, rows = [];
  const items = () => [...CMDS.map(c => ({ id: "c:" + c[2], icon: c[1], t: L(c[2], c[3]), g: L("أوامر", "Commandes"), run: c[4] })), ...flat.map(n => ({ id: "n:" + n[0], icon: n[1], t: L(n[2], n[3]), g: L("الأقسام", "Sections"), run: () => ADM.go(n[0]) }))];
  function draw() {
    const q = pin.value.trim().toLowerCase(), all = items(), rec = recent();
    rows = q ? all.filter(x => x.t.toLowerCase().includes(q)) : [...rec.map(id => all.find(x => x.id === id)).filter(Boolean).map(x => ({ ...x, g: L("الأخيرة", "Récents") })), ...all.filter(x => !rec.includes(x.id))];
    sel = Math.min(sel, Math.max(0, rows.length - 1)); let g = "";
    plist.innerHTML = rows.length ? rows.map((r, i) => { const h = r.g !== g ? `<li class="os-pal__g" aria-hidden="true">${esc(r.g)}</li>` : ""; g = r.g; return h + `<li><button type="button" data-i="${i}" class="${i === sel ? "on" : ""}">${ic(r.icon)}<span>${esc(r.t)}</span>${i < 9 && !q ? `<kbd>${i + 1}</kbd>` : ""}</button></li>`; }).join("") : `<li class="os-pal__g">${L("لا نتائج", "Aucun résultat")}</li>`;
  }
  const run = i => { const r = rows[i]; if (!r) return; localStorage.setItem(REC, JSON.stringify([r.id, ...recent().filter(x => x !== r.id)].slice(0, 4))); pal.close(); r.run(); };
  const openPal = () => { if ($("#app").hidden || pal.open) return; pin.value = ""; sel = 0; draw(); pal.showModal(); pin.focus(); };
  pin.oninput = () => { sel = 0; draw(); }; plist.onclick = e => { const b = e.target.closest("[data-i]"); if (b) run(+b.dataset.i); };
  pal.addEventListener("click", e => { if (e.target === pal) pal.close(); });
  pin.onkeydown = e => { if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); sel = (sel + (e.key === "ArrowDown" ? 1 : -1) + rows.length) % rows.length; draw(); plist.querySelector(".on")?.scrollIntoView({ block: "nearest" }); } else if (e.key === "Enter") { e.preventDefault(); run(sel); } else if (/^[1-9]$/.test(e.key) && !pin.value) { e.preventDefault(); run(+e.key - 1); } };
  addEventListener("keydown", e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); openPal(); } });
  $("#osSearchBtn").onclick = openPal; $("#osBell").onclick = () => ADM.go("notifications");
  $("#osFab").onclick = () => { const s = $("#osSheet"); $("#osSheetGrid").innerHTML = flat.map(x => navBtn(...x)).join(""); $("#osSheetCmds").innerHTML = CMDS.slice(0, 6).map((c, i) => `<button type="button" class="os-cmd" data-c="${i}">${ic(c[1])}<span>${esc(L(c[2], c[3]))}</span></button>`).join(""); s.showModal(); };
  $("#osSheet").addEventListener("click", e => { const t = e.target.closest("[data-tab]"), c = e.target.closest("[data-c]"); if (e.target === $("#osSheet")) $("#osSheet").close(); if (t) { $("#osSheet").close(); ADM.go(t.dataset.tab); } if (c) { $("#osSheet").close(); CMDS[+c.dataset.c][4](); } });
  $("#osSearchSheet").onclick = () => { $("#osSheet").close(); openPal(); };

  /* ---------- حركة: إضاءة محيطية + مغناطيسية (سطح المكتب فقط) ---------- */
  if (fine && !reduced()) {
    let raf = 0, px = 0, py = 0;
    addEventListener("pointermove", e => { px = e.clientX; py = e.clientY; if (!raf) raf = requestAnimationFrame(() => { raf = 0; document.body.style.setProperty("--mx", px + "px"); document.body.style.setProperty("--my", py + "px"); }); }, { passive: true });
    document.addEventListener("pointermove", e => { const t = e.target.closest && e.target.closest(".os-nav,.os-cmd,.os-kpi,.os-ib,.os-fab"); if (!t) return; const r = t.getBoundingClientRect(); t.style.translate = `${((e.clientX - r.left) / r.width - .5) * 6}px ${((e.clientY - r.top) / r.height - .5) * 6}px`; });
    document.addEventListener("pointerout", e => { const t = e.target.closest && e.target.closest(".os-nav,.os-cmd,.os-kpi,.os-ib,.os-fab"); if (t) t.style.translate = ""; });
  }

  /* ---------- الداشبورد التنفيذي (بيانات حقيقية فقط) ---------- */
  const SRC = [["news", "الأخبار", "Actualités", "news"], ["announcements", "الإعلانات", "Annonces", "announcements"], ["timetables", "استعمال الزمن", "Emplois du temps", "timetables"], ["resources", "الدروس والملفات", "Ressources", "resources"], ["teachers", "الأساتذة", "Enseignants", "teachers"], ["staff_profiles", "الأطر", "Équipe", "inst"], ["gallery_items", "المعرض", "Galerie", "gallery"], ["activities", "الأنشطة", "Activités", "life"], ["achievements", "الإنجازات", "Réalisations", "achievements"]];
  const count = (el, n) => { if (reduced() || n < 2) { el.textContent = n; return; } const t0 = performance.now(); const f = t => { const p = Math.min(1, (t - t0) / 700); el.textContent = Math.round(n * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(f); }; requestAnimationFrame(f); };
  ADM.views.dash = async v => {
    v.innerHTML = `<p class="muted">${L("جارٍ التحميل…", "Chargement…")}</p>`;
    try {
      const res = await Promise.all(SRC.map(async s => { try { const r = await db(`${s[0]}?select=status&limit=1000`); return { s, p: r.filter(x => x.status === "published").length, d: r.filter(x => x.status === "draft").length }; } catch (e) { if (e.code === "SESSION_EXPIRED") throw e; return { s, off: true }; } }));
      const feedSrc = [["news", "title", "news"], ["announcements", "title", "announcements"], ["resources", "title", "resources"]];
      const feed = (await Promise.all(feedSrc.map(async ([t, k, tab]) => { try { return (await db(`${t}?select=${k},status,updated_at&order=updated_at.desc&limit=4`)).map(r => ({ title: r[k], status: r.status, at: r.updated_at, tab })); } catch (e) { if (e.code === "SESSION_EXPIRED") throw e; return []; } }))).flat().sort((a, b) => new Date(b.at) - new Date(a.at)).slice(0, 6);
      const g = k => res.find(r => r.s[0] === k), off = res.filter(r => r.off), drafts = res.filter(r => !r.off && r.d).map(r => [r.s, r.d]);
      const kpi = [["news", g("news")], ["announcements", g("announcements")], ["timetables", g("timetables")], ["resources", g("resources")], ["teachers", { p: (g("teachers").p || 0) + (g("staff_profiles").p || 0), off: g("teachers").off && g("staff_profiles").off, s: ["", "الأساتذة والأطر", "Enseignants et équipe", "teachers"] }], ["gallery_items", g("gallery_items")], ["activities", g("activities")], ["achievements", g("achievements")]];
      const nm = s => L(s[1], s[2]), max = Math.max(1, ...res.filter(r => !r.off).map(r => r.p + r.d)), s = SB.session(), who = (s && s.user && s.user.email || "").split("@")[0];
      v.innerHTML = `<div class="os-hero"><div><p>${L("مرحبًا", "Bienvenue")}، ${esc(who)}</p><h1>RAZI OS</h1></div><span class="os-status ${off.length ? "warn" : ""}"><i></i>${off.length ? L(`متصل — ${off.length} قسم غير مفعّل`, `Connecté — ${off.length} module(s) inactif(s)`) : L("متصل بقاعدة البيانات — كل الأقسام تعمل", "Base de données connectée")}</span></div>
      <div class="os-kpis">${kpi.map(([, r]) => `<button type="button" class="os-kpi glass glass--crystal" data-go="${r.s[3]}"><small>${esc(nm(r.s))}</small><b data-n="${r.off ? "" : r.p}">${r.off ? "—" : 0}</b><em>${r.off ? L("غير مفعّل بعد", "Non activé") : L("منشور", "publié")}</em></button>`).join("")}</div>
      <div class="os-cols"><section class="glass glass--solid"><h2 class="os-h">${L("أوامر سريعة", "Commandes rapides")}</h2><div class="os-cmds">${CMDS.map((c, i) => `<button type="button" class="os-cmd" data-c="${i}">${ic(c[1])}<span>${esc(L(c[2], c[3]))}</span></button>`).join("")}</div></section>
      <section class="glass glass--solid"><h2 class="os-h">${L("آخر التحديثات", "Activité récente")}</h2>${feed.length ? `<ul class="os-feed">${feed.map(f => `<li><div><b>${esc(f.title)}</b><small>${esc(fmt(f.at))}</small></div><span class="tag st-${esc(f.status)}">${esc(window.ADM.ST ? ADM.ST[f.status] : f.status)}</span></li>`).join("")}</ul>` : `<p class="muted">${L("لا نشاط مسجّل بعد.", "Aucune activité.")}</p>`}</section></div>
      <div class="os-cols"><section class="glass glass--solid"><h2 class="os-h">${L("المنشور والمسودات حسب القسم", "Publié et brouillons par section")}</h2>${res.filter(r => !r.off).map(r => `<div class="os-bar"><span>${esc(nm(r.s))}</span><svg class="os-bar__t" viewBox="0 0 100 4" preserveAspectRatio="none" role="img" aria-label="${r.p} / ${r.d}"><rect width="100" height="4" rx="2" class="os-bar__bg"/><rect width="${(r.p / max * 100).toFixed(1)}" height="4" rx="2" class="os-bar__p"/><rect x="${(r.p / max * 100).toFixed(1)}" width="${(r.d / max * 100).toFixed(1)}" height="4" class="os-bar__d"/></svg><span>${r.p} · ${r.d}</span></div></div>`).join("")}</section>
      <section class="glass glass--solid"><h2 class="os-h">${L("تنبيهات النظام", "Alertes")}</h2>${off.map(r => `<div class="os-alert">${esc(nm(r.s))}: ${L("غير مفعّل بعد في قاعدة البيانات (نفّذ الترحيل المناسب).", "pas encore activé (exécuter la migration).")}</div>`).join("")}${drafts.length ? drafts.map(([s, d]) => `<div class="os-alert"><button type="button" class="link" data-go="${s[3]}">${esc(nm(s))}</button>: ${d} ${L("مسودة بانتظار النشر", "brouillon(s) en attente")}</div>`).join("") : ""}${!off.length && !drafts.length ? `<p class="muted">${L("لا تنبيهات.", "Aucune alerte.")}</p>` : ""}</section></div>`;
      v.querySelectorAll("[data-n]").forEach(el => el.dataset.n !== "" && count(el, +el.dataset.n)); v.querySelectorAll("[data-go]").forEach(b => (b.onclick = () => ADM.go(b.dataset.go))); v.querySelectorAll("[data-c]").forEach(b => (b.onclick = () => CMDS[+b.dataset.c][4]()));
    } catch (e) { if (e.code !== "SESSION_EXPIRED") { v.innerHTML = `<p class="msg" role="alert">${L("تعذّر تحميل البيانات.", "Chargement impossible.")} <button class="btn btn--sm btn--primary" id="rt">${L("إعادة المحاولة", "Réessayer")}</button></p>`; $("#rt").onclick = () => ADM.views.dash(v); } }
  };
})();
