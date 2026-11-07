"""End-to-end test against a real (local) Supabase stack.

The same web app, in Supabase mode: real sign-in, the Edge Function that
creates accounts, Row Level Security, server time and the integrity check.

Expects the stack from `supabase start` and these variables (from
`supabase status -o env`): API_URL, DB_URL, and BASE_URL
for the web. js/config.js must point to API_URL (the CI job rewrites it).
Only fictional data.
"""

import asyncio
import os
import re
import subprocess

from playwright.async_api import async_playwright, expect

BASE_URL = os.environ.get("BASE_URL", "http://localhost:8000").rstrip("/") + "/"
API_URL = os.environ["API_URL"].rstrip("/")
DB_URL = os.environ["DB_URL"]
PASSWORD = "prueba-segura-2026"
SHOTS = os.environ.get("SHOTS_DIR")


async def shot(page, name):
    if SHOTS:
        await page.screenshot(path=f"{SHOTS}/{name}.png", full_page=True)


def sql(query):
    out = subprocess.run(["psql", DB_URL, "-qAtX", "-v", "ON_ERROR_STOP=1", "-c", query],
                         check=True, capture_output=True, text=True)
    return out.stdout.strip()


def seed():
    """The operator hands out an invitation code; everything else happens in the app."""
    sql("insert into public.signup_codes (code, note) values ('CI-PRUEBA-01', 'CI')")


async def tab(page, name):
    await page.locator('nav.tabs [data-action="tab"]', has_text=name).click()


async def invite(page, name, role, email):
    """Manager adds a person and returns their one-time sign-up link."""
    await tab(page, "Administración")
    form = page.locator('form[data-form="person"]')
    await form.locator('input[name="name"]').fill(name)
    await form.locator('select[name="role"]').select_option(role)
    await page.get_by_role("button", name="Añadir persona").click()
    await expect(page.locator(".flash.ok")).to_contain_text("Persona añadida")
    row = page.locator(".staff-admin > li", has_text=name)
    await row.get_by_role("button", name="Crear cuenta").click()
    await page.locator('form[data-form="admin-invite"] input[name="email"]').fill(email)
    await page.get_by_role("button", name="Generar enlace de alta").click()
    link = await page.locator(".link-box").input_value()
    assert "/auth/v1/verify" in link, link
    await page.locator('[data-action="admin-link-close"]').first.click()
    return link


PAGES = []
LOGS = []


async def new_page(browser):
    page = await (await browser.new_context(locale="es-ES", timezone_id="Europe/Madrid")).new_page()
    page.on("console", lambda m: LOGS.append(f"console {m.type}: {m.text}"))
    page.on("pageerror", lambda e: LOGS.append(f"page error: {e}"))
    page.on("response", lambda r: LOGS.append(f"HTTP {r.status} {r.url}") if r.status >= 400 else None)
    PAGES.append(page)
    return page


async def accept_invite(browser, link):
    """The person opens the link on their own phone and chooses a password."""
    page = await new_page(browser)
    await page.goto(link)
    await page.locator('form[data-form="set-password"] input[name="password"]').fill(PASSWORD)
    await shot(page, "s4-set-password")
    await page.locator('form[data-form="set-password"] input[name="password2"]').fill(PASSWORD)
    await page.get_by_role("button", name="Guardar contraseña y entrar").click()
    return page


async def main():
    seed()
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        manager = await new_page(browser)
        try:
            await steps(browser, manager)
        except Exception:
            for log in LOGS:
                print(log)
            for page in PAGES:
                print(f"--- {page.url}\n{await page.locator('body').inner_text()}")
            raise
        await browser.close()
    print("ALL SUPABASE END-TO-END TESTS PASSED")


async def steps(browser, manager):
    """The whole journey; main() prints what the browser saw if a step fails."""
    await manager.goto(BASE_URL)
    await expect(manager.locator('form[data-form="login"]')).to_be_visible()
    await expect(manager.locator(".demo-banner")).to_have_count(0)

    # A bar signs itself up with an invitation code.
    await manager.get_by_role("button", name="Crear mi empresa").click()
    form = manager.locator('form[data-form="signup"]')
    await form.locator('input[name="company"]').fill("Bar de CI")
    await form.locator('input[name="owner"]').fill("Ana")
    await form.locator('input[name="email"]').fill("ana@example.com")
    await form.locator('input[name="password"]').fill(PASSWORD)
    await form.locator('input[name="code"]').fill("ci-prueba-99")
    await shot(manager, "s1-signup")
    await form.locator('button[type="submit"]').click()
    create = manager.locator('form[data-form="create-company"]')
    await expect(create.locator('input[name="company"]')).to_have_value("Bar de CI")
    await shot(manager, "s2-create-company")
    await create.locator('button[type="submit"]').click()
    await expect(manager.locator('[role="alert"]')).to_contain_text("código de invitación no es válido")
    await create.locator('input[name="code"]').fill("ci-prueba-01")
    await create.locator('button[type="submit"]').click()
    await expect(manager.locator(".flash.ok")).to_contain_text("Empresa creada")
    await expect(manager.locator(".getting-started")).to_be_visible()
    await shot(manager, "s3-first-steps")
    assert sql("select count(*) from public.companies where name = 'Bar de CI'") == "1"
    assert sql("select used from public.signup_codes where code = 'CI-PRUEBA-01'") == "1"
    print("ok - a bar signs itself up with an invitation code and its owner becomes the manager")

    await manager.get_by_role("button", name="Cerrar sesión").click()
    await manager.locator('form[data-form="login"] input[name="email"]').fill("ana@example.com")
    await manager.locator('form[data-form="login"] input[name="password"]').fill(PASSWORD)
    await manager.locator('form[data-form="login"] button[type="submit"]').click()
    await expect(manager.locator('nav.tabs [data-action="tab"]', has_text="Administración")).to_be_visible()
    print("ok - the manager signs in again with email and password")

    link = await invite(manager, "Luis", "worker", "luis@example.com")
    assert sql("select auth_user_id is not null from public.workers where name = 'Luis'") == "t"
    print("ok - the Edge Function creates the account and returns a one-time link")

    luis = await accept_invite(browser, link)
    await luis.get_by_role("button", name="Entrar", exact=True).click()
    await expect(luis.locator(".status-working .status-label")).to_contain_text("Trabajando")
    row = sql("select via || ' ' || (abs(extract(epoch from now() - at)) < 120)::text from public.punches")
    assert row == "app true", row
    print("ok - the new worker sets their password and clocks in; the server sets the time")

    assert sql("select count(*) from public.punches where at < now() - interval '1 day'") == "0"
    try:
        sql("delete from public.punches")
        raise AssertionError("punches must not be deletable")
    except subprocess.CalledProcessError as error:
        assert re.search(r"append-only|not allowed|cannot", error.stderr), error.stderr
    print("ok - punches cannot be deleted, even directly in the database")

    await manager.reload()
    await tab(manager, "Ahora")
    await expect(manager.locator(".content")).to_contain_text("Luis")
    print("ok - the manager sees who is working now")

    link = await invite(manager, "Comité", "representative", "comite@example.com")
    rep = await accept_invite(browser, link)
    await expect(rep.locator(".disputes")).to_be_visible()
    await tab(rep, "Exportar")
    await rep.get_by_role("button", name="Verificar integridad").click()
    await expect(rep.locator(".flash.ok")).to_contain_text("Cadena intacta: 1 fichajes")
    await expect(rep.locator(".log")).to_have_count(0)
    print("ok - the representative signs in, sees the record and verifies it")

    logged = sql("select string_agg(distinct action, ',' order by action) from public.access_log")
    for action in ("account_invited", "company_created", "login", "verify", "worker_created"):
        assert action in logged, logged
    print("ok - account creation, sign-ins and the check are in the access log")

    assert not [log for log in LOGS if log.startswith("page error")], LOGS


asyncio.run(main())
