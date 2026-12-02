"""End-to-end smoke test of the in-browser demo, all roles and both languages.

Usage:
    python3 -m http.server 8000 &            # from the repository root
    pip install playwright && playwright install chromium
    BASE_URL=http://localhost:8000 python3 tests/e2e/smoke.py

Optional: CHROME_PATH to use an installed Chrome, SHOTS_DIR to save screenshots.
"""

import asyncio
import os
import re

from playwright.async_api import async_playwright, expect

BASE_URL = os.environ.get("BASE_URL", "http://localhost:8000").rstrip("/") + "/?demo=1"
SHOTS = os.environ.get("SHOTS_DIR")
IGNORED_ERRORS = ("fonts.g", "cdn.jsdelivr", "ERR_TUNNEL", "ERR_NAME_NOT_RESOLVED", "ERR_INTERNET_DISCONNECTED")


async def shot(page, name):
    if SHOTS:
        await page.screenshot(path=f"{SHOTS}/{name}.png", full_page=True)


async def sign_in(page, name, pin):
    await page.get_by_role("button", name=re.compile(f"^{name}")).first.click()
    for digit in pin:
        await page.locator(f'[data-action="pin-key"][data-key="{digit}"]').click()


async def sign_out(page):
    await page.get_by_role("button", name=re.compile("Cerrar sesión|Log out")).click()


async def tab(page, name):
    await page.locator('nav.tabs [data-action="tab"]', has_text=name).click()


async def main():
    async with async_playwright() as p:
        launch = {"executable_path": os.environ["CHROME_PATH"]} if os.environ.get("CHROME_PATH") else {}
        browser = await p.chromium.launch(**launch)
        ctx = await browser.new_context(viewport={"width": 390, "height": 844}, locale="es-ES",
                                        timezone_id="Europe/Madrid", accept_downloads=True)
        page = await ctx.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: m.type == "error" and not any(x in m.text for x in IGNORED_ERRORS) and errors.append(m.text))
        page.on("dialog", lambda d: asyncio.ensure_future(d.accept()))

        await page.goto(BASE_URL)
        await page.get_by_role("button", name="Reiniciar demo").click()
        await expect(page.locator(".people")).to_be_visible()
        await shot(page, "01-login")

        # Worker: full cycle, PIN change, receipt of last month.
        await sign_in(page, "Luis", "2222")
        for label in ["Entrar", "Pausa", "Volver", "Salir"]:
            await page.get_by_role("button", name=label, exact=True).click()
            await expect(page.locator(".flash.ok")).to_be_visible()
        await expect(page.locator(".card-stamp")).to_have_count(4)
        await shot(page, "02-luis-punched")
        await tab(page, "Ajustes")
        await page.locator('input[name="pin"]').fill("2468")
        await page.locator('input[name="pin2"]').fill("2468")
        await page.get_by_role("button", name="Guardar PIN").click()
        await expect(page.locator(".flash.ok")).to_contain_text("PIN guardado")
        await tab(page, "Mi mes")
        await page.get_by_role("button", name="Mes anterior").click()
        await page.get_by_role("button", name="He recibido mi resumen").click()
        await expect(page.locator(".receipt.ok")).to_be_visible()
        print("ok - worker punches, changes PIN and acknowledges last month's summary")

        # Offline: the punch is queued and sent as a correction when back online.
        await tab(page, "Fichar")
        await ctx.set_offline(True)
        await page.get_by_role("button", name="Entrar", exact=True).click()
        await expect(page.locator(".flash.warn")).to_be_visible()
        await expect(page.locator(".reminders")).to_contain_text("sin conexión")
        await shot(page, "03-offline")
        await ctx.set_offline(False)
        await expect(page.locator(".flash.ok")).to_contain_text("enviado")
        await tab(page, "Correcciones")
        await expect(page.locator(".corrections").first).to_contain_text("Incidencia técnica")
        print("ok - offline punch is queued and sent as an incident")
        await sign_out(page)

        # Marta rejects the manager's proposal.
        await sign_in(page, "Marta", "3333")
        await tab(page, "Correcciones")
        await page.get_by_role("button", name="Rechazar").first.click()
        await page.locator('textarea[name="note"]').fill("Estuve recogiendo la sala hasta las 00:30")
        await page.locator('.reject-form button[type="submit"]').click()
        await sign_out(page)

        # The workers' representatives see the disagreement, and nothing outside the record.
        await sign_in(page, "Comité", "8888")
        await expect(page.locator(".disputes")).to_contain_text("recogiendo la sala")
        await expect(page.locator('nav.tabs [data-action="tab"]', has_text="Ausencias")).to_have_count(0)
        await expect(page.locator('nav.tabs [data-action="tab"]', has_text="Fichar")).to_have_count(0)
        await tab(page, "Exportar")
        await expect(page.get_by_role("button", name="Descargar fichajes del mes (CSV)")).to_be_visible()
        await expect(page.locator(".log")).to_have_count(0)
        await shot(page, "07-representatives")
        await sign_out(page)
        print("ok - representatives see disagreements, export, and no absences or access log")

        # Manager: enforce with discrepancy, warnings, absences, inspector access.
        await sign_in(page, "Ana", "1111")
        await tab(page, "Correcciones")
        await page.get_by_role("button", name="Aplicar igualmente").click()
        await expect(page.locator(".content")).to_contain_text("Aplicada con discrepancia")
        await expect(page.locator(".content")).to_contain_text("recogiendo la sala")
        await tab(page, "Avisos")
        await expect(page.locator(".warning").first).to_be_visible()
        await shot(page, "04-warnings")
        await tab(page, "Ausencias")
        await page.locator('select[name="workerId"]').select_option(label="Marta")
        await page.locator('select[name="kind"]').select_option("vacation")
        await page.get_by_role("button", name="Guardar ausencia").click()
        await expect(page.locator(".absences li")).to_have_count(3)
        await page.locator('[data-action="cancel-absence"]').first.click()
        await expect(page.locator(".absences li")).to_have_count(2)
        await shot(page, "05-absences")
        await tab(page, "Exportar")
        await page.get_by_role("button", name="Retirar acceso").click()
        await expect(page.locator(".access-list")).to_contain_text("Sin acceso")
        await expect(page.locator(".log")).to_contain_text("Retiró el acceso")
        await shot(page, "06-export")
        print("ok - manager enforces, sees warnings, manages absences and revokes inspector access")

        # Administration: add a person, create their account, then they sign in.
        await tab(page, "Administración")
        await page.locator('form[data-form="person"] input[name="name"]').fill("Pepe")
        await page.locator('form[data-form="person"] select[name="schedule"]').select_option("part")
        await page.locator('form[data-form="person"] input[name="weeklyHours"]').fill("20")
        await page.get_by_role("button", name="Añadir persona").click()
        await expect(page.locator(".flash.ok")).to_contain_text("Persona añadida")
        row = page.locator(".staff-admin > li", has_text="Pepe")
        await row.get_by_role("button", name="Crear cuenta").click()
        await page.locator('form[data-form="admin-invite"] input[name="email"]').fill("pepe@example.com")
        await page.get_by_role("button", name="Generar enlace de alta").click()
        panel = (await page.locator(".link-panel").inner_text())
        demo_pin = re.search(r"PIN temporal (\d{4})", panel).group(1)
        await shot(page, "05b-admin")
        await sign_out(page)
        await sign_in(page, "Pepe", demo_pin)
        await expect(page.get_by_role("button", name="Entrar", exact=True)).to_be_visible()
        await sign_out(page)
        await sign_in(page, "Ana", "1111")
        await tab(page, "Administración")
        await page.locator(".staff-admin > li", has_text="Pepe").get_by_role("button", name="Dar de baja").click()
        await expect(page.locator(".staff-admin > li", has_text="Pepe")).to_contain_text("De baja")
        print("ok - manager adds a person, creates their account, they sign in, then are deactivated")
        await sign_out(page)

        # Inspector without access is refused.
        await sign_in(page, "Inspección", "9999")
        await expect(page.locator(".pin-box .error")).to_contain_text("no tiene acceso")
        await page.locator('[data-action="pin-cancel"]').click()

        # Manager grants access again.
        await sign_in(page, "Ana", "1111")
        await tab(page, "Exportar")
        await page.get_by_role("button", name="Dar acceso 7 días").click()
        await sign_out(page)

        # Inspector: export, verify.
        await sign_in(page, "Inspección", "9999")
        await tab(page, "Exportar")
        async with page.expect_download() as d:
            await page.get_by_role("button", name="Descargar fichajes del mes (CSV)").click()
        assert (await d.value).suggested_filename.startswith("fichajes-")
        await page.get_by_role("button", name="Verificar integridad").first.click()
        await expect(page.locator(".flash.ok")).to_contain_text("Cadena intacta")
        assert await page.locator(".punch-button").count() == 0
        print("ok - inspector needs granted access, exports and verifies")
        await sign_out(page)

        # Bar tablet: wrong PIN, right PIN, punch, and the rotating code.
        await sign_in(page, "Tablet del bar", "0000")
        await expect(page.locator(".kiosk-qr")).to_be_visible()
        await shot(page, "07-tablet")
        await page.locator('[data-action="kiosk-pick"]', has_text="Marta").click()
        for digit in "0000":
            await page.locator(f'[data-action="pin-key"][data-key="{digit}"]').click()
        await page.locator('[data-action="kiosk-pin-ok"]').click()  # PINs of 4 to 6 digits: OK sends a short one
        await expect(page.locator(".pin-box .error")).to_contain_text("PIN incorrecto")
        for digit in "3333":
            await page.locator(f'[data-action="pin-key"][data-key="{digit}"]').click()
        await page.locator('[data-action="kiosk-pin-ok"]').click()
        await page.locator('.kiosk-actions [data-action="kiosk-punch"]').first.click()
        await expect(page.locator(".flash.ok")).to_contain_text("Marta")
        code = await page.locator(".qr-image").get_attribute("data-code")
        assert re.fullmatch(r"[0-9a-f]{10}", code), f"unexpected code {code!r}"
        print("ok - tablet: wrong PIN refused, right PIN clocks in, code shown")
        await sign_out(page)

        # Phone with the tablet's code.
        await page.goto(f"{BASE_URL}&code={code}")
        await sign_in(page, "Luis", "2468")
        await expect(page.locator(".code-note")).to_be_visible()
        await page.locator('[data-action="punch-code"]').first.click()
        await expect(page.locator(".flash.ok")).to_be_visible()
        await expect(page.locator(".card-stamp").last).to_contain_text("código QR")
        print("ok - phone clocks in with the tablet's code")

        # English.
        await page.get_by_role("button", name="EN", exact=True).click()
        await expect(page.locator("nav.tabs")).to_contain_text("Clock")
        assert await page.evaluate("document.documentElement.lang") == "en"
        await shot(page, "08-english")
        print("ok - English interface")

        # Day and night colours, remembered after reloading.
        await page.locator('[data-action="theme"]').click()
        theme = await page.evaluate("document.documentElement.dataset.theme")
        assert theme in ("day", "night"), theme
        await page.reload()
        assert await page.evaluate("document.documentElement.dataset.theme") == theme
        await page.locator('[data-action="theme"]').click()
        assert await page.evaluate("document.documentElement.dataset.theme") != theme
        print("ok - day and night colours switch and are remembered")

        await browser.close()
        if errors:
            raise SystemExit(f"Console errors: {errors}")
        print("ALL END-TO-END TESTS PASSED")


asyncio.run(main())
