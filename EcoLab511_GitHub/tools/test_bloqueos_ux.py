"""Recorrido de estudiante con respuestas JSON de prueba y portapapeles controlado."""
from functools import partial
from http.server import ThreadingHTTPServer
import json
import os
from pathlib import Path
import ssl
import subprocess
from tempfile import TemporaryDirectory
from threading import Thread
from zipfile import ZipFile

from playwright.sync_api import sync_playwright, expect
from preparar_distribucion import ARCHIVE, DOCS
from test_studio import DEMO, QuietHandler, download, nav, open_task, review, saved

NAME = "EcoReto Hogar · fixture"


def capture(page,name):
    destination=os.getenv("ECOLAB_UX_CAPTURES")
    if destination:page.screenshot(path=Path(destination)/name)


def choose(page, action, patch):
    packet = open_task(page, action)
    assert packet["context"]["nombre"] == saved(page)["proto"]["nombre"]
    assert "nombre" not in packet["contrato"]["campos"]
    review(page, packet, patch)
    page.locator("#applyReply").click()
    return packet


def build_fixture():
    return {key:DEMO["v1"]["proto"][key] for key in (
        "plantilla","valor","accion","resultado","limite","items","controles"
    )} | {key:DEMO[key] for key in ("ruta","hipotesis","tarea","criterio")}


def clipboard_denied(page):
    page.evaluate("""() => {
      Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:()=>Promise.reject(new Error('denegado'))}});
      document.execCommand=()=>false;
    }""")


def assert_selection(page, selector):
    field=page.locator(selector)
    expect(field).to_be_focused()
    assert field.evaluate("e => e.selectionStart===0 && e.selectionEnd===e.value.length")


def save_version(page):
    page.locator("#verified").check()
    page.locator("#saveVersion").click()


def assure_bundle(page, directory, name):
    nav(page,"entrega")
    artifact=download(page,page.locator("#exportBundle"),directory)
    with ZipFile(artifact) as bundle:
        assert bundle.testzip() is None
        project=json.loads(bundle.read("05_Proyecto.json"))
        assert project["v1"]["proto"]["nombre"]==project["v2"]["proto"]["nombre"]==name
        assert name in bundle.read("03_Informe_emprendimiento.html").decode("utf-8")
        assert name in bundle.read("02_Prototipo_final.html").decode("utf-8")
    return project


def new_project(page,context,url,directory,engine):
    page.goto(url)
    nav(page,"idea")
    for key,value in {"problema":"Materiales sin reutilizar","usuario":"Vecinos","solucion":"Reto semanal"}.items():
        page.locator("#f_"+key).fill(value)
    nav(page,"diseno")
    page.locator('[data-task="construir"]').click()
    expect(page.locator("#message")).to_contain_text("un nombre válido")
    nav(page,"idea")
    page.locator("#f_nombre").fill(NAME)
    nav(page,"diseno")
    build=open_task(page,"construir")
    assert build["context"]["nombre"]==NAME and "nombre" not in build["contrato"]["campos"]
    if engine=="chromium":
        context.grant_permissions(["clipboard-read","clipboard-write"],origin=url.rstrip("/"))
        page.locator("#copyPacket").click()
        expect(page.locator("#bridgeStatus")).to_have_text("Tarea copiada. Pégala ahora en tu asistente de IA")
        copied=page.evaluate("navigator.clipboard.readText()").replace("\r\n","\n")
        assert copied==page.locator("#packet").input_value(),repr(copied[:100])
    page.locator("#pauseBridge").click()
    page.locator("#resumeBridge").click()
    assert build["request_id"] in page.locator("#packet").input_value()
    clipboard_denied(page)
    page.locator("#copyPacket").click()
    expect(page.locator("#bridgeStatus")).to_contain_text("No se pudo copiar automáticamente")
    assert_selection(page,"#packet")
    capture(page,"copia-manual.png")
    assert page.locator("#bridge textarea").count()==3
    page.locator("#selectPacket").click()
    assert_selection(page,"#packet")
    review(page,build,build_fixture()|{"nombre":"Nombre que propuso la IA"})
    expect(page.locator("#diff")).to_contain_text("Se conserva el elegido por el equipo")
    page.locator("#applyReply").click()
    expect(page.locator("#preview h2")).to_have_text(NAME)
    for select in page.locator("#preview select").all():select.select_option(index=1)
    page.locator("#preview button[type=submit]").click()
    expect(page.locator("#preview .result")).to_contain_text("Compacta")
    page.locator("#preview button[type=reset]").click()
    expect(page.locator("#preview .result")).to_contain_text("pendiente")
    page.locator("#customize summary").click()
    page.get_by_role("button",name="Copiar prompt de imagen").click()
    assert_selection(page,"#imagePrompt")
    expect(page.locator("#protoFields [role=status]").last).to_contain_text("No se pudo copiar automáticamente")
    if engine=="chromium":
        page.evaluate("delete navigator.clipboard")
        page.get_by_role("button",name="Copiar prompt de imagen").click()
        expect(page.locator("#protoFields [role=status]").last).to_have_text("Prompt de imagen copiado.")
        assert page.evaluate("navigator.clipboard.readText()")==page.locator("#imagePrompt").input_value()
        clipboard_denied(page)
    save_version(page)
    page.locator('#prueba [data-visit="v1"]').click()
    for select in page.locator("#visitorPreview select").all():select.select_option(index=2)
    page.locator("#visitorPreview button[type=submit]").click()
    expect(page.locator("#visitorPreview .result")).to_contain_text("Escolar")
    page.locator("#exitVisitor").click()
    expect(page.locator("#visitor")).to_be_hidden()
    page.locator("#f_visitaTipo").select_option("externa")
    page.locator("#f_resultadoPrueba").select_option("con ayuda")
    page.locator("#f_visitante").select_option("E02")
    page.locator("#f_colegio").select_option("si")
    page.locator("#f_observacion").fill("Fixture: la confirmación fue difícil de identificar.")
    page.locator("#f_sugerencia").fill("Fixture: mencionar que el reto es simulado.")
    nav(page,"mejora")
    expect(page.locator("#improveEvidence")).to_contain_text("Fue difícil",ignore_case=True)
    expect(page.locator("#improveEvidence")).to_contain_text(DEMO["tarea"])
    page.locator("#f_motivo").select_option("prueba externa")
    page.locator("#improveCategory").select_option("Aclarar el resultado de una acción")
    page.get_by_role("button",name="Preparar una propuesta editable").click()
    expect(page.locator("#f_cambio")).to_have_value("Aclarar el resultado de una acción. Punto de partida: Fixture: la confirmación fue difícil de identificar. / Fixture: mencionar que el reto es simulado.")
    capture(page,"mejora-guiada.png")
    improvement=open_task(page,"mejorar")
    page.locator("#copyPacket").click()
    expect(page.locator("#bridgeStatus")).to_contain_text("No se pudo copiar automáticamente")
    assert_selection(page,"#packet")
    review(page,improvement,{"resultado":"Retos guardados."},request_id="de otres",error="Identificador incorrecto")
    review(page,improvement,{"resultado":"Retos guardados."},revision=-1,error="obsoleta")
    review(page,improvement,{"resultado":"<script>algo</script>"},error="Contenido no permitido")
    expect(page.locator("#diff textarea")).to_have_count(0)
    invalid={"resultado":"x"*251,"valor":42,"pregunta":"Solo en clásica","limite":"","accion":"Confirmar reto","nombre":"Renombre de la IA"}
    review(page,improvement,invalid,error="tiene 251 caracteres")
    panel=page.locator("#diff")
    expect(panel).to_contain_text("El máximo es 240")
    expect(panel).to_contain_text("Propuesta de valor debe ser texto")
    expect(panel).to_contain_text("Pregunta no se usa")
    expect(panel).to_contain_text("está vacío")
    page.locator("#requestFixButton").click()
    prompt=page.locator("#fixText").input_value()
    assert improvement["request_id"] in prompt and "251" in prompt and "contrato" in prompt
    retry=json.loads(prompt.rsplit("\n",1)[1])
    assert retry=={**improvement,"context":{"nombre":NAME}}
    page.locator("#copyFix").click()
    expect(page.locator("#fixStatus")).to_contain_text("No se pudo copiar automáticamente")
    assert_selection(page,"#fixText")
    if engine=="chromium":
        page.evaluate("delete navigator.clipboard")
        page.locator("#copyFix").click()
        expect(page.locator("#fixStatus")).to_contain_text("Instrucción copiada")
        assert page.evaluate("navigator.clipboard.readText()").replace("\r\n","\n")==prompt
    review(page,improvement,{"resultado":"Respuesta corregida desde el chat simulado."})
    # Vuelve al original para probar la reparación local y el registro del resultado.
    review(page,improvement,invalid,error="tiene 251 caracteres")
    capture(page,"revision-v2.png")
    panel.get_by_label("Editar Mensaje de confirmación").fill("Reto guardado en esta simulación.")
    panel.get_by_label("Editar Propuesta de valor").fill("Elige un reto de reutilización doméstica.")
    panel.locator(".callout").filter(has_text="Límites de la simulación está vacío").get_by_role("button",name="Conservar valor anterior").click()
    panel.locator(".callout").filter(has_text="Pregunta no se usa").get_by_role("button",name="Excluir este cambio").click()
    panel.get_by_role("button",name="Volver a revisar la propuesta").click()
    expect(page.locator("#applyReply")).to_be_enabled()
    page.locator("#applyReply").click()
    save_version(page)
    payload=assure_bundle(page,directory,NAME)
    assert payload["v2"]["proto"]["resultado"]=="Reto guardado en esta simulación."
    assert payload["v2"]["proto"]["limite"]==payload["v1"]["proto"]["limite"]
    assert payload["v2"]["proto"]["accion"]=="Confirmar reto"
    entry=payload["log"][-1]
    assert len(entry["correcciones"])==5 and entry["normalizado"] and entry["original"] and entry["intentos"]
    assert "nombre" not in entry["response"]["patch"] and "pregunta" not in entry["response"]["patch"]
    with page.expect_popup() as final: page.locator("#openFinal").click()
    expect(final.value.locator(".sim h2")).to_have_text(NAME)
    with page.expect_popup() as report: page.locator("#openReport").click()
    expect(report.value.locator("h1")).to_have_text(NAME)
    print("A/B/D: nombre, copia, pausa, modalidad visitante, reparación múltiple, reintento, revisión, V2 y exportación.")


def practice(page,url,directory):
    page.goto(url)
    nav(page,"idea")
    page.locator("#idea summary").click()
    page.locator("#demo").click()
    original=saved(page)
    assert original["v1"] and original["v2"]
    page.locator("#practice").click()
    page.locator("#replaceCancel").click()
    assert saved(page)==original
    page.locator("#practice").click()
    with page.expect_download() as backup:page.locator("#backupBefore").click()
    assert json.loads(backup.value.path().read_bytes())["v2"]==original["v2"]
    expect(page.locator("#replaceStatus")).to_be_visible()
    page.locator("#replaceConfirm").click()
    draft=saved(page)
    assert draft["practica"] and not draft["demo"] and not draft["v1"] and not draft["v2"] and not draft["log"]
    assert not draft["ensayo"] and draft["resultadoPrueba"]=="no realizada"
    page.locator("#f_nombre").fill("Mochilas de práctica")
    nav(page,"diseno")
    choose(page,"construir",{"valor":"Probamos otra descripción de la práctica."})
    page.locator("#customize summary").click()
    page.locator("#controles_0_etiqueta").fill("Color de prueba")
    save_version(page)
    page.locator("#f_ensayo").fill("Fixture de revisión propia: el botón puede ser más directo.")
    nav(page,"mejora")
    expect(page.locator("#improveEvidence")).to_contain_text("Sin prueba externa")
    expect(page.locator("#improveEvidence")).to_contain_text("Fixture de revisión propia")
    page.locator("#f_cambio").fill("Aclarar qué se confirma.")
    reply=open_task(page,"mejorar")
    review(page,reply,{"resultado":"x"*241},error="241")
    page.locator("#cancelTask").click()
    assert saved(page)["v1"] and saved(page)["proto"]["plantilla"]=="configurador"
    reply=open_task(page,"mejorar")
    review(page,reply,{"resultado":[]},error="debe ser texto")
    page.locator("#manualImprove").click()
    expect(page.locator("#constructor")).to_be_visible()
    expect(page.locator("#p_accion")).to_be_visible()
    page.locator("#p_accion").fill("Confirmar la selección")
    save_version(page)
    payload=assure_bundle(page,directory,"Mochilas de práctica")
    assert any(entry["status"]=="V2 guardada con mejora manual" for entry in payload["log"])
    nav(page,"idea")
    if not page.locator("#demo").is_visible():page.locator("#idea summary").click()
    page.locator("#demo").click()
    page.locator("#replaceConfirm").click()
    assert saved(page)["v2"]==original["v2"]
    page.locator("#ownProject").click()
    page.locator("#replaceConfirm").click()
    assert not any(saved(page)[key] for key in ("v1","v2","demo","practica","log","problema"))
    expect(page.locator("#f_nombre")).to_have_value("")
    print("C: demostración protegida, copia editable, mejora manual honesta y nuevo proyecto limpio.")


def main():
    engine=os.getenv("ECOLAB_ENGINE","chromium")
    with TemporaryDirectory() as temp, sync_playwright() as p:
        temp=Path(temp)
        cert,key=temp/"cert.pem",temp/"key.pem"
        openssl=os.getenv("ECOLAB_OPENSSL","openssl")
        subprocess.run([openssl,"req","-x509","-newkey","rsa:2048","-noenc","-days","1","-subj","/CN=localhost",
                        "-keyout",str(key),"-out",str(cert)],check=True,capture_output=True)
        server=ThreadingHTTPServer(("127.0.0.1",0),partial(QuietHandler,directory=str(DOCS)))
        tls=ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER);tls.load_cert_chain(cert,key)
        server.socket=tls.wrap_socket(server.socket,server_side=True)
        thread=Thread(target=server.serve_forever,daemon=True);thread.start()
        try:
            browser=getattr(p,engine).launch(executable_path=os.getenv("CHROMIUM") if engine=="chromium" else None)
            url=f"https://localhost:{server.server_port}/"
            context=browser.new_context(ignore_https_errors=True,accept_downloads=True)
            page=context.new_page()
            errors=[]
            page.on("pageerror",lambda error:errors.append(str(error)))
            new_project(page,context,url,temp,engine)
            context.close()
            kit=temp/"kit"
            with ZipFile(DOCS/ARCHIVE) as bundle:bundle.extractall(kit)
            offline=browser.new_context(offline=True,accept_downloads=True)
            page=offline.new_page()
            page.on("pageerror",lambda error:errors.append(str(error)))
            practice(page,(kit/"index.html").as_uri(),temp)
            assert not errors,errors
            browser.close()
        finally:
            server.shutdown();server.server_close();thread.join()
    print("OK · HTTPS y archivo local offline en "+engine)


if __name__=="__main__":
    main()
