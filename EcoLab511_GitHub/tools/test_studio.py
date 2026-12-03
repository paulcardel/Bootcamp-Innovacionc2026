"""Pruebas de Studio y del ZIP. Las respuestas JSON son datos de prueba."""

from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread
from zipfile import ZipFile

from playwright.sync_api import sync_playwright, expect

from preparar_distribucion import (
    AGENT, AGENT_TEXT, ARCHIVE, BACKUP_FILES, DOCS, backup_content, studio_config,
)


KNOWLEDGE = "https://raw.githubusercontent.com/paulcardel/Bootcamp-Innovacionc2026/main/EcoLab511_GitHub/docs/"
PORTAL = "https://paulcardel.github.io/Bootcamp-Innovacionc2026/"


def download(page, trigger, directory, name):
    with page.expect_download() as event:
        trigger.click()
    assert event.value.suggested_filename == name
    path = directory / name
    event.value.save_as(path)
    return path


def onboarding(page, directory):
    start = page.locator('[data-page="0"]')
    expect(start.locator("ol > li")).to_have_count(3)
    expect(start.get_by_role("button", name="Descargar EcoLab Agent (.md)")).to_have_count(1)
    expect(page.locator("#baseUrl, #saveBase, #copySkill, #downloadSkillTxt")).to_have_count(0)
    skill = download(page, start.locator("#downloadAgent"), directory, "ACTIVAR_ECOLAB.md")
    agent = skill.read_text(encoding="utf-8")
    assert agent.encode("utf-8") == backup_content(AGENT)
    assert PORTAL in agent and KNOWLEDGE in agent
    assert "modulo_no_accesible" in agent and "SUPER_SKILL" not in agent
    page.get_by_role("button", name="Comenzar en Studio").focus()
    page.keyboard.press("Enter")
    expect(page.get_by_role("heading", name="Recupera tu idea")).to_be_focused()


def nav(page, index):
    page.locator(f'#nav [data-go="{index}"]').click()


def example(page, name):
    nav(page, 1)
    button = page.locator(f"[data-example={name}]")
    if not button.is_visible():
        page.get_by_text("Explorar un ejemplo ficticio", exact=False).click()
    button.click()


def packet(page, action):
    page.locator(f'section:visible [data-task="{action}"]').click()
    header, payload = page.locator("#packet").input_value().split("\n", 1)
    assert header.startswith("ECOLAB BRIDGE 5.1")
    data = json.loads(payload)
    assert data["modulo"] == f"{KNOWLEDGE}core/{action}.txt"
    assert data["action"] == action
    assert data["contrato"]["enums"]["fuente"] == ["modulo_leido", "modulo_no_accesible"]
    assert "modulo_no_accesible" in header
    return data


def review(page, response, error=None):
    page.locator("#reply").fill(json.dumps(response, ensure_ascii=False))
    page.locator("#reviewReply").click()
    if error:
        expect(page.locator("#applyReply")).to_be_disabled()
        expect(page.locator("#diff")).to_contain_text(error)
    else:
        expect(page.locator("#applyReply")).to_be_enabled()
        expect(page.locator("#diff")).to_contain_text("Revisa antes de aplicar")


def workshop(page, context, directory):
    example(page, "revaso")
    build = packet(page, "construir")
    context.grant_permissions(["clipboard-read", "clipboard-write"])
    page.locator("#copyPacket").click()
    assert json.loads(page.evaluate("navigator.clipboard.readText()").split("\n", 1)[1]) == build

    page.locator("#toolName").fill("Respuesta de prueba técnica")
    reply = {**build["contrato"]["respuesta"], "patch": {"accion": "Solicitar vaso"}}
    review(page, {**reply, "request_id": "otro"}, "Identificador")
    review(page, {**reply, "revision": -1}, "revisión")
    review(page, {**reply, "fuente": "contrato_local"}, "Fuente incompatible")
    review(page, {**reply, "patch": {"observacion": "inventada"}}, "Campo no permitido")
    review(page, {**reply, "patch": {"valor": "<script>alert(1)</script>"}}, "Campo no permitido")
    review(page, reply)
    page.locator("#applyReply").click()
    expect(page.locator("#f_accion")).to_have_value("Solicitar vaso")
    page.locator("#preview").get_by_label("Operación").select_option("Vaso reutilizable")
    page.locator("#preview [data-first]").click()
    expect(page.locator("#preview [data-result]")).to_have_text("Préstamo simulado")
    page.locator("#preview [data-second]").click()
    expect(page.locator("#preview [data-result]")).to_have_text("Devolución simulada")
    page.locator("#saveV1").click()
    expect(page.locator("#f_ruta")).to_be_disabled()

    nav(page, 6)
    page.locator("#f_cambio").fill("Aclarar el lugar de devolución.")
    page.locator("#f_motivo").select_option("prueba externa")
    page.locator("#saveV2").click()
    expect(page.locator("#toast")).to_contain_text("Falta evidencia")
    nav(page, 5)
    page.locator("#f_visitante").fill("E02")
    page.locator("#f_colegio").select_option("si")
    page.locator("#f_resultadoPrueba").select_option("con ayuda")
    page.locator("#f_observacion").fill("Observación ficticia para la prueba técnica.")
    nav(page, 6)
    page.locator("#saveV2").click()
    expect(page.locator("#toast")).to_contain_text("V2 debe cambiar")
    improve = packet(page, "mejorar")
    assert "imagen" not in improve["context"]["v1"]
    reply = {**improve["contrato"]["respuesta"], "fuente": "modulo_leido",
             "patch": {"pasos": ["Solicita un vaso", "Usa el vaso", "Devuelve en el mostrador"]}}
    review(page, {**reply, "patch": {"tarea": "otra tarea"}}, "Campo no permitido")
    review(page, reply)
    page.locator("#applyReply").click()
    nav(page, 6)
    page.locator("#saveV2").click()
    expect(page.locator("#c1")).to_contain_text("punto ficticio")
    expect(page.locator("#c2")).to_contain_text("Devuelve en el mostrador")
    nav(page, 7)

    v1 = download(page, page.locator("#exportV1"), directory, "E01_v1.html")
    v2 = download(page, page.locator("#exportV2"), directory, "E01_v2.html")
    assert v1.read_bytes() != v2.read_bytes()
    project = download(page, page.locator("#exportAll"), directory, "E01_ecolab5.json")
    report = download(page, page.locator("#exportReport"), directory, "E01_registro.txt")
    assert "Respuesta de prueba técnica" in report.read_text(encoding="utf-8")
    saved = json.loads(project.read_bytes())
    assert saved["format"] == "ecolab5" and len(saved["log"]) == 2
    assert saved["v1"]["tarea"] == saved["v2"]["tarea"]
    assert saved["v1"]["proto"]["pasos"] != saved["v2"]["proto"]["pasos"]

    page.reload()
    expect(page.locator("#progress")).to_contain_text("V2 guardada")
    page.locator("#newProject").click()
    page.locator("#restore").set_input_files(project)
    expect(page.locator("#progress")).to_contain_text("V2 guardada")
    for prototype in (saved["proto"], saved["v1"]["proto"], saved["v2"]["proto"]):
        prototype.pop("respuestas")
    legacy = directory / "legacy.json"
    legacy.write_text(json.dumps(saved), encoding="utf-8")
    page.locator("#newProject").click()
    page.locator("#restore").set_input_files(legacy)
    expect(page.locator("#progress")).to_contain_text("V2 guardada")

    preview = context.new_page()
    preview.goto(v2.as_uri())
    preview.locator("[data-first]").click()
    preview.locator("[data-second]").click()
    expect(preview.locator("[data-result]")).to_have_text("Devolución simulada")
    preview.close()


def run():
    assert studio_config() == {"portal": PORTAL, "knowledgeBase": KNOWLEDGE}
    assert (DOCS / AGENT).read_bytes() == (DOCS / AGENT_TEXT).read_bytes()
    with TemporaryDirectory() as tmp, ZipFile(DOCS / ARCHIVE) as backup:
        directory = Path(tmp)
        assert backup.testzip() is None
        assert set(backup.namelist()) == set(BACKUP_FILES)
        for path in BACKUP_FILES:
            assert backup.read(path) == backup_content(path)
        local = directory / "kit"
        backup.extractall(local)
        handler = partial(SimpleHTTPRequestHandler, directory=str(DOCS))
        with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server, sync_playwright() as playwright:
            Thread(target=server.serve_forever, daemon=True).start()
            browser = playwright.chromium.launch(executable_path=os.environ.get("CHROMIUM"))
            context = browser.new_context(accept_downloads=True)
            page = context.new_page()
            page.set_default_timeout(10000)
            errors = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.on("dialog", lambda dialog: dialog.accept())
            page.add_init_script('localStorage.setItem("ecolab5_knowledge_base", "https://example.invalid/")')
            page.goto(f"http://127.0.0.1:{server.server_port}/")
            onboarding(page, directory)
            workshop(page, context, directory)
            nav(page, 3)
            page.locator("#f_pasos").fill("Paso inicial\n")
            draft = download(page, page.locator("#backup"), directory, "E01_ecolab5.json")
            page.locator("#newProject").click()
            page.locator("#restore").set_input_files(draft)
            expect(page.locator("#progress")).to_contain_text("V2 guardada")
            nav(page, 3)
            expect(page.locator("#f_pasos")).to_have_value("Paso inicial\n")
            for route in ("reciclaconecta", "biociclo", "rioalerta"):
                example(page, route)
                nav(page, 3)
                page.locator("#preview [data-first]").click()
                expect(page.locator("#preview [data-result]")).not_to_have_text("Sin operación simulada.")
                page.locator("#saveV1").click()
                expect(page.locator("#progress")).to_contain_text("V1 guardada")
            assert not errors, errors
            context.close()

            context = browser.new_context(offline=True, viewport={"width": 320, "height": 844})
            page = context.new_page()
            page.set_default_timeout(10000)
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.on("dialog", lambda dialog: dialog.accept())
            page.goto((local / "index.html").as_uri())
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
            onboarding(page, directory)
            example(page, "revaso")
            data = packet(page, "construir")
            page.locator("#toolName").fill("Respuesta de respaldo de prueba")
            review(page, {**data["contrato"]["respuesta"], "patch": {"valor": "Prueba local"}})
            page.locator("#applyReply").click()
            expect(page.locator("#f_valor")).to_have_value("Prueba local")
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
            assert not errors, errors
            browser.close()
            server.shutdown()
    print("OK: descarga HTTP y local, ZIP, teclado, móvil, cuatro rutas, Bridge, versiones, recuperación y exportación.")


if __name__ == "__main__":
    run()
