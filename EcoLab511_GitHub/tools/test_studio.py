"""Aceptación EcoLab 5.3. Las respuestas de Bridge son fixtures técnicos."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
from struct import pack
import subprocess
from tempfile import TemporaryDirectory
from threading import Thread
from zipfile import ZipFile
from zlib import compress, crc32

from playwright.sync_api import sync_playwright, expect
from preparar_distribucion import AGENT, AGENT_TEXT, ARCHIVE, BACKUP_FILES, DOCS, TOOLS, backup_content, studio_config

CONFIG = studio_config()
DEMO = json.loads((DOCS / "examples/ecomochila.json").read_text(encoding="utf-8"))
FENCE = chr(96) * 3

class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


def nav(page, name):
    page.locator(f'#nav [data-go="{name}"]').click()


def saved(page):
    return page.evaluate("JSON.parse(JSON.stringify(s))")


def download(page, trigger, directory):
    with page.expect_download() as event:
        trigger.click()
    path = directory / event.value.suggested_filename
    event.value.save_as(path)
    return path


def onboarding(page, directory):
    expect(page.locator("#nav button")).to_have_count(7)
    expect(page.locator("#migration")).to_be_hidden()
    expect(page.locator("#inicio button").filter(has_text="Descargar")).to_have_count(1)
    expect(page.locator("#baseUrl, #copySkill, #downloadSkillTxt, a[href*='SUPER_SKILL']")).to_have_count(0)
    agent = download(page, page.locator("#downloadAgent"), directory)
    assert agent.name == "ACTIVAR_ECOLAB.md" and agent.read_bytes() == backup_content(AGENT)
    instructions=agent.read_text(encoding="utf-8")
    introduction, modes=instructions.split("## Modo conversacional\n", 1)
    conversation, bridge=modes.split("## Modo Bridge\n", 1)
    assert "nunca se aplican a saludos, activaciones ni preguntas conversacionales normales" in introduction
    assert all(fragment in conversation for fragment in (
        "pregunta normal","lenguaje natural","no uses JSON ni bloques de código","no consultes módulos",
        "25 minutos","10 para la prueba","10 para mejora y entrega","esta misma conversación",CONFIG["portal"],
    ))
    assert "devuelve exclusivamente" not in conversation
    assert all(fragment in bridge for fragment in (
        "tarea estructurada válida","request_id","revision","action","contrato","construir","mejorar",
        "directamente la tarea, sin bienvenida","Solo en modo Bridge","un único objeto JSON válido",CONFIG["knowledgeBase"],
    ))
    start = page.get_by_role("button", name="Comenzar en Studio")
    page.locator("#downloadAgent").focus()
    page.keyboard.press("Tab")
    expect(start).to_be_focused()
    assert page.evaluate("getComputedStyle(document.activeElement).outlineStyle") != "none"
    page.keyboard.press("Enter")
    expect(page.locator("#idea h2")).to_be_focused()
    assert saved(page)["proto"]["nombre"] == "" and saved(page)["solucion"] == ""


def parser_regressions(page):
    payload = {"request_id":"1","revision":2,"fuente":"modulo_no_accesible",
               "patch":{"valor":'Literal &#x20; · C:\\ruta · "sí"\nLínea · á🌿'}}
    raw = json.dumps(payload, ensure_ascii=False, indent=2)
    damaged = raw.replace("\n  ", "\\\n&#x20;&#32;").replace("\n}", "\\\n}")
    cases = [(raw, False), (FENCE+"json\n"+raw+"\n"+FENCE, True),
             ("Respuesta:\n"+FENCE+"json\n"+raw+"\n"+FENCE+"\nFin.", True),
             ("Esta es la propuesta:\n"+raw+"\nRevísala en Studio.", True),
             ("Propuesta:\n"+damaged+"\nRevísala en Studio.", True),
             ("\ufeff"+raw, True), (damaged, True)]
    for text, changed in cases:
        result = page.evaluate("parseReply", text)
        assert result["object"] == payload and result["changed"] == changed
    for text, message in [
        (FENCE+"json\n{}\n"+FENCE+"\n"+FENCE+"json\n{}\n"+FENCE, "candidatos"),
        ("{}\n"+FENCE+"json\n{}\n"+FENCE, "candidatos"), ("{} {}", "candidatos"), ('{"x":', "incompleto"),
        ("export default "+raw, "ambiguo"), ("["+raw+"] texto", "ambiguo"),
        ('{"x":{},"x":1}', "duplicada"), ('{"patch":{"construc\\u0074or":1}}', "peligrosa"),
        ('{"patch":{"__proto__":{"polluted":true}}}', "peligrosa"),
        ('{"patch":{"prototype":{}}}', "peligrosa"), (" " * 64001, "extensa"),
    ]:
        assert message in page.evaluate("(v)=>{try{parseReply(v);return ''}catch(e){return e.message}}",text)
    print("C · parser estricto, formato dañado, escapes, entidades dentro de cadenas y rechazos")


def open_task(page, action):
    page.locator(f'section:visible [data-task="{action}"]').click()
    expect(page.locator("#bridge")).to_be_visible()
    head, body = page.locator("#packet").input_value().split("\n",1)
    packet = json.loads(body)
    assert packet["modulo"] == CONFIG["knowledgeBase"]+"core/"+action+".txt"
    assert "bloque de código" in head and "declara modulo_no_accesible" in head
    return packet


def review(page, packet, patch, *, error=None, formatter=None, **overrides):
    obj = {**packet["contrato"]["respuesta"], "patch":patch, **overrides}
    reply = json.dumps(obj, ensure_ascii=False, indent=2)
    page.locator("#toolName").fill("Fixture de respuesta técnica")
    page.locator("#reply").fill(formatter(reply) if formatter else reply)
    page.locator("#reviewReply").click()
    if error:
        expect(page.locator("#applyReply")).to_be_disabled()
        expect(page.locator("#diff")).to_contain_text(error)
    else:
        expect(page.locator("#applyReply")).to_be_enabled()
        expect(page.locator("#diff")).to_contain_text("Revisa antes de aplicar")


def replace_via_control(page, directory, obj, name):
    path=directory/name
    path.write_text(json.dumps(obj,ensure_ascii=False),encoding="utf-8")
    page.locator("#restore").set_input_files(path)
    if page.locator("#replaceDialog").is_visible():
        page.locator("#replaceConfirm").click()
    else:
        expect(page.locator("#restore")).to_have_value("")
        if page.locator("#replaceDialog").is_visible(): page.locator("#replaceConfirm").click()


def workshop(page, browser, directory):
    source = {k:DEMO[k] for k in ("problema","usuario","solucion","hallazgo","recursos","pagador")}
    page.locator("#f_nombre").fill("EcoMochila")
    for key in ("problema","usuario","solucion","hallazgo"):
        page.locator("#f_"+key).fill("Borrador previo")
        page.locator("#f_"+key).select_text()
        page.keyboard.insert_text(source[key])
    assert saved(page)["solucion"] == source["solucion"]
    original=source["hallazgo"]
    long=original+"\n"+("á🌿 " * 800)
    page.locator("#f_hallazgo").fill(long)
    expect(page.locator("#f_hallazgo_count")).to_contain_text("Se conserva completo")
    page.reload()
    nav(page,"idea")
    expect(page.locator("#f_hallazgo")).to_have_value(long)
    draft=download(page,page.locator("#backup"),directory)
    assert json.loads(draft.read_bytes())["hallazgo"]==long
    nav(page,"diseno")
    build = open_task(page,"construir")
    assert build["context"]["hipotesis"] == "" and build["context"]["hallazgo"].endswith(" […]")
    expect(page.locator("#copyPacket")).to_be_disabled()
    page.locator("#acceptContext").check()
    expect(page.locator("#copyPacket")).to_be_enabled()
    if page.context.browser.browser_type.name=="chromium":
        page.context.grant_permissions(["clipboard-read","clipboard-write"])
        page.locator("#copyPacket").click()
        assert json.loads(page.evaluate("navigator.clipboard.readText()").split("\n",1)[1]) == build
    page.locator("#sent").select_option("enviada")
    page.locator("#reply").fill("Borrador de respuesta")
    page.locator("#pauseBridge").click()
    page.reload()
    page.locator("#resumeBridge").click()
    expect(page.locator("#reply")).to_have_value("Borrador de respuesta")
    expect(page.locator("#sent")).to_have_value("enviada")
    review(page,build,{"valor":"X"},request_id="de otro proyecto",error="Identificador")
    review(page,build,{"valor":"X"},revision=-1,error="revisión")
    review(page,build,{"valor":"X"},fuente="contrato_local",error="Fuente")
    review(page,build,{"valor":"<script>alert(1)</script>"},error="Contenido no permitido")
    review(page,build,{"valor":"alert(1)"},error="Contenido no permitido")
    review(page,build,{"valor":"https://example.invalid/a"},error="Contenido no permitido")
    review(page,build,{"observacion":"falsa"},error="Campo")
    review(page,build,{"plantilla":"calculadora","factor":"12"},error="debe ser un número")
    review(page,build,{"plantilla":"reserva","controles":[{"etiqueta":"Tipo","opciones":["Turno"]}]},error="cantidad")
    assert page.evaluate("!Object.hasOwn(Object.prototype,'polluted')")
    patch = {k:DEMO["v1"]["proto"][k] for k in ["plantilla","nombre","valor","limite","accion","resultado","items","controles"]}
    patch.update({k:DEMO[k] for k in ["ruta","hipotesis","tarea","criterio"]})
    # El fixture reproduce la copia dañada observada en 5.2.
    broken=lambda r:FENCE+"json\n"+r.replace("\n  ","\\\n&#x20;&#32;")+"\n"+FENCE
    review(page,build,patch,formatter=broken)
    expect(page.locator("#diff")).to_contain_text("Texto original")
    page.locator("#reply").press("End")
    page.keyboard.insert_text(" ")
    expect(page.locator("#applyReply")).to_be_disabled()
    review(page,build,patch,formatter=broken)
    page.locator("#applyReply").click()
    expect(page.locator("#constructorTitle")).to_have_text("Revisa tu prototipo V1")
    assert saved(page)["hallazgo"] == long
    nav(page,"idea")
    page.locator("#f_hallazgo").fill(original)
    nav(page,"constructor")
    assert not page.locator("#customize").evaluate("e=>e.open")
    page.locator("#customize summary").click()
    invalid = {"name":"falsa.png","mimeType":"image/png","buffer":b"<svg onload=alert(1)>"}
    page.locator("#protoFields input[type=file]").last.set_input_files(invalid)
    expect(page.locator("#message")).to_contain_text("no coincide")
    image = sample_png()
    page.locator("#protoFields input[type=file]").last.set_input_files({"name":"ok.png","mimeType":"image/png","buffer":image})
    expect(page.locator("#message")).to_contain_text("comprimida")
    page.locator("#alt").fill("Boceto local de muestra")
    page.locator("#protoFields input[type=file]").first.set_input_files({"name":"tarjeta.png","mimeType":"image/png","buffer":image})
    expect(page.locator("#alt_0")).to_be_visible()
    expect(page.locator("#preview .cards img").first).to_be_visible()
    page.locator("#alt_0").fill("Boceto de la primera tarjeta")
    finish_selection(page.locator("#preview"))
    page.locator("#verified").check()
    page.locator("#saveVersion").click()
    expect(page.locator("#prueba")).to_be_visible()
    first = saved(page)["v1"]
    page.locator('#prueba [data-visit=v1]').click()
    expect(page.locator("#visitor")).to_be_visible()
    expect(page.locator("#visitor")).not_to_contain_text(DEMO["criterio"])
    assert page.evaluate("document.querySelector('#visitor').matches(':modal')")
    finish_selection(page.locator("#visitorPreview"))
    page.keyboard.press("Escape")
    expect(page.locator("#visitor")).not_to_be_visible()
    expect(page.locator("#f_visitante")).to_have_count(0)
    page.locator("#f_visitaTipo").select_option("externa")
    expect(page.locator("#f_visitante")).to_have_count(0)
    for status in ("sin ayuda","con ayuda","no completada","no realizada"):
        page.locator("#f_resultadoPrueba").select_option(status)
        assert saved(page)["resultadoPrueba"] == status
    page.locator("#f_resultadoPrueba").select_option("no completada")
    page.locator("#f_visitante").select_option("E02")
    page.locator("#f_colegio").select_option("si")
    page.locator("#f_observacion").fill("Hecho ficticio para la prueba técnica.")
    page.locator("#f_tiempo").fill("1:20")
    assert page.evaluate("evidenceReady(s)")
    assert not page.evaluate("reportHTML({...s,resultadoPrueba:'no realizada'}).includes('Hecho ficticio')")
    nav(page,"mejora")
    page.locator("#f_motivo").select_option("prueba externa")
    page.locator("#f_cambio").fill("Aclarar la confirmación.")
    nav(page,"constructor")
    expect(page.locator("#saveVersion")).to_have_text("Guardar V2 y comparar")
    page.locator("#verified").check()
    page.locator("#saveVersion").click()
    expect(page.locator("#message")).to_contain_text("característica efectiva")
    nav(page,"mejora")
    improve = open_task(page,"mejorar")
    assert "imagen" not in improve["context"]["v1"] and "ficticio" in improve["context"]["evidencia"]["observacion"]
    review(page,improve,{"criterio":"otro"},error="Campo")
    review(page,improve,{"accion":" Confirmar "},error="cambios efectivos")
    review(page,improve,{"accion":"Confirmar configuración","resultado":"Confirmación ficticia. No hay pedido."},
           fuente="modulo_leido")
    page.locator("#applyReply").click()
    page.locator("#verified").check()
    page.locator("#saveVersion").click()
    expect(page.locator("#mejora")).to_be_visible()
    expect(page.locator("#delta")).to_contain_text("Botón principal")
    assert saved(page)["v1"] == first
    assert saved(page)["reprueba"] == "no realizada"
    nav(page,"entrega")
    for key in ("recursos","pagador"):page.locator("#f_"+key).fill(source[key])
    complete = download(page,page.locator("#exportBundle"),directory)
    assert complete.name == "E01_EcoMochila.zip"
    with ZipFile(complete) as z:
        assert z.testzip() is None and len(z.namelist()) == 6
        d=json.loads(z.read("05_Proyecto.json"))
        assert d["pagador"] == source["pagador"] and d["solucion"] == source["solucion"]
        assert d["hallazgo"] == original and d["v1"] == first and d["v2"]["proto"]["imagen"]
        assert d["log"][0]["original"] and d["log"][0]["normalizado"]
        log=z.read("04_Registro_IA.txt").decode()
        assert json.loads(log.split("\n\n",1)[1])==d["log"]
        report=z.read("03_Informe_emprendimiento.html").decode()
        assert "@media print" in report and source["recursos"] in report and source["pagador"] in report
        for name in ("01_Prototipo_inicial.html","02_Prototipo_final.html"):
            assert source["pagador"] not in z.read(name).decode()
        z.extractall(directory/"delivery")
    offline=browser.new_context(offline=True)
    view=offline.new_page()
    view.goto((directory/"delivery/02_Prototipo_final.html").as_uri())
    finish_selection(view.locator("#sim"))
    view.emulate_media(media="print")
    view.goto((directory/"delivery/03_Informe_emprendimiento.html").as_uri())
    expect(view.get_by_text(source["pagador"],exact=True)).to_be_visible()
    offline.close()
    print("B–G · textos, contexto confirmado, Bridge, V1/V2, visita, imagen comprimida, ZIP autónomo e informe")
    page.locator("#newProject").click()
    page.locator("#replaceCancel").click()
    assert saved(page)["v2"] is not None
    page.locator("#newProject").click()
    recovery=download(page,page.locator("#backupBefore"),directory)
    assert json.loads(recovery.read_bytes())["v2"]
    page.locator("#replaceConfirm").click()
    assert saved(page)["proto"]["nombre"]=="" and not saved(page)["log"]
    replace_via_control(page,directory,d,"roundtrip.json")
    assert saved(page)["pagador"]==source["pagador"] and saved(page)["v2"] is not None


def sample_png():
    def chunk(kind, data):
        return pack(">I", len(data)) + kind + data + pack(">I", crc32(kind + data))
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", pack(">IIBBBBB",1,1,8,2,0,0,0))
            + chunk(b"IDAT", compress(b"\x00\x00\x7f\x62")) + chunk(b"IEND", b""))


def finish_selection(root):
    for select in root.locator("select").all(): select.select_option(index=1)
    root.locator("button[type=submit]").click()
    expect(root.locator(".result")).to_contain_text("Compacta")
    root.locator("select").last.select_option(index=2)
    expect(root.locator(".result")).to_contain_text("Confirma de nuevo")
    root.locator("button[type=reset]").click()
    expect(root.locator(".result")).to_contain_text("pendiente")


def legacy_and_partial(page, directory):
    legacy=page.evaluate("fresh()")
    legacy.pop("schema")
    prototype=json.loads((TOOLS/"fixtures/revaso.json").read_text(encoding="utf-8"))
    proto={**prototype,"modo":"simple","segunda_accion":"Devolver vaso","segundo_resultado":"Devolución simulada"}
    design={k:prototype[k] for k in ("ruta","hipotesis","tarea","criterio")}
    oldlog=[{"prompt":"Preserva el prompt histórico íntegro","response":{"patch":{"resultado":"texto original"}}}]
    legacy.update(design,proto=proto,v1={**design,"proto":proto},log=oldlog)
    legacy.update({k:prototype[k] for k in ("problema","usuario","solucion","hallazgo")})
    legacy["hallazgo"]="x"*240
    replace_via_control(page,directory,legacy,"legacy.json")
    expect(page.locator("#migration")).to_be_visible()
    assert saved(page)["log"]==oldlog and saved(page)["v1"]["proto"]["segunda_accion"]=="Devolver vaso"
    nav(page,"constructor")
    expect(page.locator("#preview")).not_to_contain_text("Devolver vaso")
    page.locator("#customize summary").click()
    expect(page.locator("#p_segunda_accion")).to_have_count(0)
    page.locator("#p_modo").select_option("doble")
    page.locator("#p_segunda_accion").fill("Segundo botón")
    page.locator("#p_modo").select_option("simple")
    assert saved(page)["proto"]["segunda_accion"]=="" and saved(page)["v1"]["proto"]["segunda_accion"]=="Devolver vaso"
    nav(page,"mejora")
    page.locator("#f_cambio").fill("Cambio por revisión propia.")
    p=open_task(page,"mejorar")
    assert "segunda_accion" not in p["context"]["v1"] and not p["context"]["evidencia"]
    page.locator("#sent").select_option("enviada")
    page.locator("#cancelTask").click()
    assert saved(page)["log"][-1]["status"].endswith("enviada")
    p=open_task(page,"mejorar")
    page.locator("#pauseBridge").click()
    page.locator("#f_cambio").fill("Cambio que invalida la tarea")
    assert saved(page)["pending"] is None
    assert "invalidada" in saved(page)["log"][-1]["status"]
    nav(page,"entrega")
    partial=download(page,page.locator("#exportBundle"),directory)
    with ZipFile(partial) as z:
        assert z.testzip() is None and "02_Prototipo_final.html" not in z.namelist()
        assert b"Devolver vaso" not in z.read("01_Prototipo_inicial.html")
    print("B/F/G · migración histórica, acciones inactivas, cancelación, revisión y entrega parcial")


def templates(page):
    common={"nombre":"Taller ficticio","valor":"Comprueba una interacción","limite":"Pendiente","accion":"Confirmar","resultado":"Confirmación simulada"}
    items=[{"titulo":"Entrada","detalle":"Descripción A"},{"titulo":"Salida","detalle":"Descripción B"}]
    controls=[{"etiqueta":"Tipo","opciones":["Sencillo","Completo"]},{"etiqueta":"Horario","opciones":["Mañana","Tarde"]}]
    classic={"pregunta":"Operación","opciones":["Opción A","Opción B"],"pasos":["Preparar","Elegir","Confirmar"],
             "modo":"doble","segunda_accion":"Finalizar","segundo_resultado":"Segunda acción completada","respuestas":[]}
    configurations={"catalogo":{"items":items},"configurador":{"items":items,"controles":controls},
                    "comercial":{"items":items},"reserva":{"controles":controls},"aplicacion":{"controles":controls[:1]},
                    "proceso":{"items":items},"explorador":{"items":items},
                    "calculadora":{"factor":1.333,"unidad":"unidades","supuestos":"Factor de demostración"},
                    "clasico":classic,"simple":{**classic,"modo":"simple"}}
    nav(page,"constructor")
    standalone=page.context.new_page()
    for name,specific in configurations.items():
        proto={**common,"plantilla":"clasico" if name=="simple" else name,**specific}
        assert not page.evaluate("(v)=>prototypeProblem(normalizeProto(v))",proto),name
        page.evaluate("(v)=>renderPrototype(document.getElementById('preview'),effective(normalizeProto(v)))",proto)
        view=page.locator("#preview")
        rendered=page.evaluate("(v)=>prototypeHTML({proto:normalizeProto(v)})",proto)
        standalone.set_content(rendered)
        assert standalone.locator("#sim .sim").inner_text()==view.locator(".sim").inner_text()
        if name=="explorador":
            view.get_by_text("Explorar Entrada",exact=True).click()
            expect(view.get_by_text("Descripción A")).to_be_visible()
        for select in view.locator("select").all(): select.select_option(index=1)
        if name=="calculadora":
            quantity=view.get_by_label("Cantidad",exact=False)
            for value in ("-1","1001",""):
                quantity.fill(value)
                assert not quantity.evaluate("e=>e.validity.valid")
            for value,expected in [("0","0 unidades"),("2","2,67 unidades"),("1000","1333 unidades")]:
                quantity.fill(value)
                view.locator("button[type=submit]").click()
                assert expected.replace(".","") in view.locator(".result").inner_text().replace(".","")
        view.locator("button[type=submit]").click()
        expect(view.locator(".result")).not_to_have_text("Interacción pendiente.")
        if name=="proceso":
            expect(view.locator("article")).to_contain_text("Salida")
            view.get_by_role("button",name="Retroceder").click()
            expect(view.locator("article")).to_contain_text("Entrada")
        if name=="clasico":
            view.get_by_role("button",name="Finalizar").click()
            expect(view.locator(".result")).to_contain_text("Segunda acción completada")
        view.locator("button[type=reset]").click()
        expect(view.locator(".result")).to_contain_text("pendiente")
    # Una etiqueta maliciosa se muestra como texto en la vista visual exportada.
    escaped=page.evaluate("(p)=>prototypeHTML({proto:normalizeProto(p)})",{**common,**classic,"nombre":"</script><img src=x onerror=alert(1)>","plantilla":"clasico"})
    assert "\\u003c/script>" in escaped and "&lt;/script&gt;" in escaped
    standalone.set_content(escaped)
    assert standalone.locator("img").count()==0
    standalone.close()
    print("E · ocho plantillas, simple/doble, estados, cantidades, límites, redondeo y escape")


def baseline(browser):
    result=subprocess.run(["git","show","origin/main:EcoLab511_GitHub/docs/index.html"],capture_output=True,check=True)
    page=browser.new_page()
    page.set_content(result.stdout.decode("utf-8"))
    if "5.2" not in page.title():
        page.close()
        return
    page.locator('#nav [data-go="1"]').click()
    for key,limit in [("hallazgo",240),("solucion",240)]:
        page.locator("#f_"+key).fill("á"*(limit+20))
        assert len(page.locator("#f_"+key).input_value())==limit
    page.locator('#nav [data-go="7"]').click()
    page.locator("#f_pagador").fill("á"*260)
    assert len(page.locator("#f_pagador").input_value())==200
    assert page.evaluate("(()=>{try{JSON.parse('{&#x20;\"a\":1}');return false}catch{return true}})()")
    fixture=json.loads((TOOLS/"fixtures/revaso.json").read_text(encoding="utf-8"))
    assert page.evaluate("(f)=>{s.proto={...s.proto,...f,modo:'simple'};return snapshot().proto.segunda_accion}",fixture)=="Devolver vaso"
    page.close()
    print("5.2 · se reprodujo truncamiento de campos, error de JSON y residuo de segunda acción")


def main():
    assert backup_content(AGENT)==backup_content(AGENT_TEXT)
    assert "5.3" in backup_content("core/construir.txt").decode()
    with TemporaryDirectory() as tmp, ZipFile(DOCS/ARCHIVE) as z:
        directory=Path(tmp)
        assert z.testzip() is None and set(z.namelist()) == set(BACKUP_FILES)
        for path in BACKUP_FILES: assert z.read(path)==backup_content(path),path
        z.extractall(directory/"kit")
        handler=partial(QuietHandler,directory=str(DOCS))
        with ThreadingHTTPServer(("127.0.0.1",0),handler) as server,sync_playwright() as playwright:
            thread=Thread(target=server.serve_forever,daemon=True)
            thread.start()
            try:
                engine=os.environ.get("ECOLAB_ENGINE","chromium")
                browser=getattr(playwright,engine).launch(executable_path=os.environ.get("CHROMIUM") if engine=="chromium" else None)
                context=browser.new_context(accept_downloads=True)
                page=context.new_page()
                page.set_default_timeout(5500)
                errors=[]
                page.on("pageerror",lambda err:(errors.append(str(err)),print(err.stack)))
                if os.environ.get("ECOLAB_TEST_BASELINE"): baseline(browser)
                page.goto(f"http://127.0.0.1:{server.server_port}/")
                onboarding(page,directory)
                parser_regressions(page)
                workshop(page,browser,directory)
                legacy_and_partial(page,directory)
                templates(page)
                assert not errors,errors
                offline=browser.new_context(offline=True,accept_downloads=True)
                page=offline.new_page()
                page.on("pageerror",lambda err:errors.append(str(err)))
                page.goto((directory/"kit/index.html").as_uri())
                onboarding(page,directory)
                page.locator("#idea summary").click()
                page.locator("#demo").click()
                assert not saved(page)["log"] and saved(page)["demo"]
                nav(page,"mejora")
                assert page.locator("#comparison .sim").count()==2
                finish_selection(page.locator("#comparison .sim").last)
                for width in (320,390,768,1440):
                    page.set_viewport_size({"width":width,"height":900})
                    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"), width
                page.evaluate("document.body.style.zoom=2")
                page.set_viewport_size({"width":768,"height":900})
                assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
                assert not errors,errors
                print("A/D/E/H · arranque HTTP y file:// offline, teclado, ZIP, EcoMochila única, tamaños y zoom")
                browser.close()
            finally:
                server.shutdown()
                thread.join()
    print("OK · aceptación EcoLab 5.3 en "+engine)


if __name__=="__main__":
    main()
