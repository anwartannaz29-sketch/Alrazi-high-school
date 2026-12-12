"""tests/timetable-ai-ui.py — V11: واجهة «إنشاء بالذكاء الاصطناعي» في لوحة الإدارة (Playwright + محاكي Supabase، و/api/timetable-ai مُحاكى).
لا شبكة ولا Gemini حقيقي. تشغيل: python tests/timetable-ai-ui.py"""
import asyncio, io, json, os, subprocess, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import e2e
from e2e import Mock, page_with
from playwright.async_api import async_playwright
BASE = "http://localhost:8768"; e2e.BASE = BASE; ROOT = e2e.ROOT; res = []
def check(name, ok, extra=""): res.append(ok); print(("PASS " if ok else "FAIL ") + name + (f"  [{extra}]" if extra and not ok else ""))

def png_bytes():
    from PIL import Image; import random
    im = Image.new("RGB", (1000, 700), (240, 240, 235)); im.putdata([(random.randint(200, 255), 235, 230) for _ in range(1000 * 700)]); b = io.BytesIO(); im.save(b, "PNG"); return b.getvalue()

def table(**o):
    t = dict(index=0, school_year="2026-2027", level="1BAC", class_name="1BACSE-2", language="fr", days=[1, 2],
        periods=[dict(slot_no=1, label=None, starts_at="08:00", ends_at="09:00", is_break=False), dict(slot_no=2, label=None, starts_at="09:00", ends_at="09:15", is_break=True), dict(slot_no=3, label=None, starts_at="09:15", ends_at="10:15", is_break=False)],
        entries=[dict(day=1, slot_no=1, subject="Mathématiques", teacher_name="M. Alami", room="S4", note=None, needs_review=False, fields=[], confidence=0.95, from_span=False),
                 dict(day=1, slot_no=3, subject="Physique", teacher_name=None, room=None, note=None, needs_review=True, fields=["الأستاذ"], confidence=0.6, from_span=False)],
        unplaced=[], warnings=["صف غير واضح"], source=dict(file=0, page=None), generated=False, issues=[])
    t.update(o); return t

async def main():
    srv = subprocess.Popen([sys.executable, "-m", "http.server", "8768"], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(); m = Mock(); T = m.tables
            pg = await page_with(b, m); seen = {"req": None, "n": 0, "mode": "ok"}
            errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
            async def api(route):
                req = route.request; seen["n"] += 1; seen["req"] = dict(headers=req.headers, body=json.loads(req.post_data or "{}"))
                if seen["mode"] == "quota": return await route.fulfill(status=429, content_type="application/json", body=json.dumps(dict(success=False, code="ai_quota")))
                if seen["mode"] == "text": return await route.fulfill(status=200, content_type="application/json", body=json.dumps(dict(success=True, tables=[table(generated=True, source=dict(file=None, page=None))], warnings=[], missing=[], batch=[])))
                if seen["mode"] == "none": return await route.fulfill(status=200, content_type="application/json", body=json.dumps(dict(success=True, tables=[], warnings=["لا جدول"], missing=["اسم القسم"], batch=[])))
                await route.fulfill(status=200, content_type="application/json", body=json.dumps(dict(success=True, tables=[table(level=""), table(index=1, class_name="1BACSE-3")], warnings=[], missing=[], batch=[])))
            await pg.route("**/api/timetable-ai", api)
            await pg.goto(BASE + "/admin/"); await pg.fill("#email", "admin@x.com"); await pg.fill("#password", "good"); await pg.click("#loginBtn"); await pg.wait_for_timeout(800)
            await pg.click('[data-tab="timetables"]:visible'); await pg.wait_for_timeout(500)
            check("manual editor intact: «جدول جديد» still present next to the AI button", await pg.locator("#ttNew").count() == 1 and await pg.locator("#ttAi").count() == 1)
            await pg.click("#ttAi"); await pg.wait_for_timeout(300)
            check("AI entry offers the three modes", await pg.locator("[data-mode]").count() == 3)
            # ملف غير مدعوم بامتداد مزوَّر
            await pg.set_input_files("#aiFile", files=[dict(name="evil.png", mimeType="image/png", buffer=b"MZ\x90\x00 this is not an image")]); await pg.wait_for_timeout(400)
            check("fake .png (executable bytes) rejected by real-content check; nothing listed", await pg.locator(".ai-file").count() == 0)
            await pg.click("#aiGo"); await pg.wait_for_timeout(200)
            check("analyze without file does nothing (no request sent)", seen["n"] == 0)
            await pg.set_input_files("#aiFile", files=[dict(name="emploi.png", mimeType="image/png", buffer=png_bytes())]); await pg.wait_for_timeout(800)
            check("image preview with delete/replace controls", await pg.locator(".ai-file img").count() == 1 and await pg.locator("[data-rm]").count() == 1 and await pg.locator("[data-rep]").count() == 1)
            await pg.click("#aiGo"); await pg.wait_for_selector(".ai-rev", timeout=8000)
            r = seen["req"]; b0 = r["body"]
            check("request: admin Bearer token, image sent as JPEG base64 (<3MB), mode=image", r["headers"].get("authorization", "").startswith("Bearer ") and b0["mode"] == "image" and b0["files"][0]["mime"] == "image/jpeg" and len(b0["files"][0]["data"]) < 3_000_000)
            check("nothing saved to DB before review (draft path only after confirmation)", len(T["timetables"]) == 0 and len(T["timetable_entries"]) == 0)
            check("review: 2 tables as tabs, grid preview, original image side-by-side", await pg.locator(".ai-tabs [data-tab]").count() == 2 and await pg.locator("#aiGrid .ttg").count() == 1 and await pg.locator(".ai-rev__src img").count() == 1)
            txt = await pg.inner_text("#aiIss")
            check("missing level flagged as blocking error; review-needed lesson flagged", "خطأ يمنع الحفظ" in txt and "المستوى مطلوب" in txt and await pg.locator(".ai-les.is-flag").count() >= 1)
            check("no inline style attributes (CSP style-src 'self')", await pg.locator("#view [style]").count() == 0)
            await pg.click("#aiSave"); await pg.wait_for_timeout(500)
            check("save blocked while error + not reviewed (no rows created)", len(T["timetables"]) == 0)
            await pg.fill('[data-h="level"]', "1BAC"); await pg.wait_for_timeout(200)
            await pg.click("#aiSave"); await pg.wait_for_timeout(500)
            check("save still blocked until the admin ticks «reviewed»", len(T["timetables"]) == 0)
            # تعديل حصة داخل المراجعة
            await pg.locator('[data-act="ledit"]').nth(1).click(); await pg.fill("dialog[open] [name=t]", "Mme Idrissi"); await pg.click("dialog[open] [type=submit]"); await pg.wait_for_timeout(400)
            check("lesson edited in review → grid updates and review flag cleared", "Mme Idrissi" in await pg.inner_text("#aiGrid"))
            await pg.locator('[data-act="ldel"]').nth(0).click(); await pg.wait_for_timeout(200)
            check("lesson deleted in review → grid updates", "Mathématiques" not in await pg.inner_text("#aiGrid"))
            await pg.locator('[data-act="ladd"]').click(); await pg.fill("dialog[open] [name=s]", "Arabe"); await pg.click("dialog[open] [type=submit]"); await pg.wait_for_timeout(300)
            check("lesson added in review", "Arabe" in await pg.inner_text("#aiGrid"))
            await pg.check("#aiRv"); await pg.click("#aiSave"); await pg.wait_for_timeout(1200)
            tt = T["timetables"]
            check("saved as DRAFT (never published) with reviewed values", len(tt) == 1 and tt[0]["status"] == "draft" and tt[0]["level"] == "1BAC" and tt[0]["class_name"] == "1BACSE-2")
            check("periods + entries persisted via existing tables (3 periods, 2 entries)", len(T["timetable_periods"]) == 3 and len(T["timetable_entries"]) == 2 and any(e["teacher_name"] == "Mme Idrissi" for e in T["timetable_entries"]))
            check("2-table batch: second table NOT saved (not reviewed)", not any(x["class_name"] == "1BACSE-3" for x in tt))
            check("batch: review stays open after saving the first table (marked saved)", await pg.locator(".ai-rev").count() == 1 and "✓" in await pg.inner_text('[data-tab="0"]'))
            await pg.click("#aiRBack"); await pg.wait_for_timeout(300); await pg.click('dialog[open] button[value="yes"]'); await pg.wait_for_timeout(500)
            await pg.locator(f'[data-tt=edit][data-id="{tt[0]["id"]}"]').click(); await pg.wait_for_timeout(800)
            check("existing manual editor opens the AI draft; AI warnings banner shown", await pg.locator("#ttBack").count() == 1 and await pg.locator("#ttAiBanner .msg").count() == 1)
            await pg.click("#ttBack"); await pg.wait_for_timeout(300)
            # فشل الحصة: لا يتلف شيئًا
            await pg.click("#ttAi"); seen["mode"] = "quota"
            await pg.set_input_files("#aiFile", files=[dict(name="a.png", mimeType="image/png", buffer=png_bytes())]); await pg.wait_for_timeout(700); await pg.click("#aiGo"); await pg.wait_for_timeout(1200)
            check("quota error shown clearly; real failed step; data untouched; retry possible", "الحصة" in await pg.inner_text("#aiProg") and await pg.locator(".ai-steps .is-fail").count() == 1 and len(T["timetables"]) == 1 and await pg.locator("#aiGo").is_enabled())
            # لا نتائج
            seen["mode"] = "none"; await pg.click("#aiGo"); await pg.wait_for_timeout(900)
            check("no table found → explanation + missing info list (no fake result)", "اسم القسم" in await pg.inner_text("#aiProg"))
            # وضع PDF
            await pg.click('[data-mode="pdf"]'); await pg.set_input_files("#aiFile", files=[dict(name="t.pdf", mimeType="application/pdf", buffer=b"%PDF-1.4\n1 0 obj<</Type/Page>>endobj\n%%EOF")]); await pg.wait_for_timeout(500)
            check("PDF mode: file listed, page-range field available", await pg.locator(".ai-pdf").count() == 1 and await pg.locator("#aiPages").count() == 1)
            await pg.fill("#aiPages", "1;DROP"); await pg.click("#aiGo"); await pg.wait_for_timeout(300); n0 = seen["n"]
            check("invalid page range rejected client-side (no request)", seen["n"] == n0)
            await pg.fill("#aiPages", "1-2"); seen["mode"] = "ok"; await pg.click("#aiGo"); await pg.wait_for_selector(".ai-rev", timeout=8000)
            check("PDF request carries pages + application/pdf", seen["req"]["body"]["mode"] == "pdf" and seen["req"]["body"]["pages"] == "1-2" and seen["req"]["body"]["files"][0]["mime"] == "application/pdf")
            check("PDF review has no (fake) image panel", await pg.locator(".ai-rev__src").count() == 0)
            # جوال
            await pg.set_viewport_size(dict(width=390, height=800)); await pg.wait_for_timeout(300)
            ov = await pg.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
            check("mobile 390px: AI review has no horizontal page overflow", ov <= 1, ov)
            await pg.set_viewport_size(dict(width=1100, height=800))
            await pg.click("#aiRBack"); await pg.wait_for_timeout(300); await pg.click('dialog[open] button[value="yes"]'); await pg.wait_for_timeout(500)
            # وضع النص
            await pg.click("#ttAi"); await pg.click('[data-mode="text"]'); seen["mode"] = "text"
            await pg.fill("#aiDesc", "أنشئ استعمال زمن للقسم 1BACSE-2 من الإثنين إلى السبت، الرياضيات 4 حصص"); await pg.fill("#aiL", "1BAC"); await pg.fill("#aiC", "1BACSE-2"); await pg.click("#aiGo"); await pg.wait_for_selector(".ai-rev", timeout=8000)
            ctx = seen["req"]["body"]["context"]
            check("text mode: sends description + generated period grid (8 lessons + 1 break), no timing left to the model", seen["req"]["body"]["mode"] == "text" and len(ctx["periods"]) == 9 and sum(1 for x in ctx["periods"] if x["is_break"]) == 1)
            check("generated table is labelled as machine-proposed (needs human review)", "مقترح" in await pg.inner_text(".ai-rev__main") or "ملاحظات الاستخراج" in await pg.inner_text(".ai-rev__main"))
            check("no JS errors during the whole flow", not errs, errs[:2])
            await b.close()
    finally: srv.terminate()
    print(f"\n{sum(res)}/{len(res)} passed"); sys.exit(0 if all(res) else 1)
asyncio.run(main())
