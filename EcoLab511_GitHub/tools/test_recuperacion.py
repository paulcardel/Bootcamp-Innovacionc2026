"""Auditoría de recuperación con Chrome persistente y cierre abrupto de su proceso."""
from functools import partial
from http.server import ThreadingHTTPServer
import json
import os
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
from threading import Thread
from time import monotonic, sleep
from zipfile import ZipFile

from playwright.sync_api import sync_playwright, expect
from test_studio import DOCS, DEMO, QuietHandler, download, nav, saved, open_task, review, replace_via_control
from test_concurrencia import picture


def start(context,url):
    page=context.pages[0] if context.pages else context.new_page()
    page.goto(url)
    page.set_default_timeout(7000)
    return page


def recover(page,expected,stage):
    expect(page.locator("#restorePanel")).to_be_visible()
    summary=page.locator("#restoreSummary")
    expect(summary).to_contain_text(expected["equipo"])
    actual=saved(page)
    assert actual==expected, "Campos diferentes: "+", ".join(key for key,value in expected.items() if actual.get(key)!=value)
    page.locator("#continueProject").click()
    expect(page.locator("#"+stage)).to_be_visible()


def prep(page):
    nav(page,"idea")
    page.locator("#f_equipo").select_option("E04")
    page.locator("#f_arista").select_option("Agua y ríos")
    for key in ("problema","usuario","solucion","hallazgo"):page.locator("#f_"+key).fill(DEMO[key])
    nav(page,"diseno")
    page.locator("#f_ruta").select_option("hibrido")
    for key in ("hipotesis","tarea","criterio"):page.locator("#f_"+key).fill(DEMO[key])
    page.locator("#timer").click()
    nav(page,"constructor")
    page.locator("#customize summary").click()
    page.locator("#p_nombre").fill("Fixture de recuperación")
    page.locator("#protoFields input[type=file]").last.set_input_files({"name":"inicio.png","mimeType":"image/png","buffer":picture(2,1600,800)})
    expect(page.locator("#message")).to_contain_text("comprimida")
    assert page.locator("#preview img").evaluate("async image=>{await image.decode();return [image.naturalWidth,image.naturalHeight]}")==[900,450]
    page.locator("#alt").fill("Imagen inicial fixture")


def persistent(playwright,chrome,url,directory):
    profile=directory/"persistente"
    def launch():return playwright.chromium.launch_persistent_context(profile,executable_path=chrome,headless=True,accept_downloads=True)
    context=launch()
    page=start(context,url)
    prep(page)
    first=saved(page)
    assert first["v1"] is None and first["proto"]["imagen"]
    page.reload()
    recover(page,first,"constructor")
    print("A/F · recarga y construcción de V1 recuperadas antes de guardar versión")
    page.close()
    page=start(context,url)
    recover(page,first,"constructor")
    print("B · pestaña cerrada y abierta con el mismo perfil")
    nav(page,"diseno")
    packet=open_task(page,"construir")
    page.locator("#sent").select_option("enviada")
    page.locator("#pauseBridge").click()
    waiting=saved(page)
    page.reload()
    expect(page.locator("#restoreSummary")).to_contain_text("Tarea de IA pendiente")
    recover(page,waiting,"diseno")
    page.locator("#resumeBridge").click()
    assert packet["request_id"] in page.locator("#packet").input_value()
    patch={key:DEMO["v1"]["proto"][key] for key in ("plantilla","items","controles","valor","limite","accion","resultado")}
    review(page,packet,patch)
    after_paste=saved(page)
    assert after_paste["pending"]["raw"] and after_paste["v1"] is None
    context.close()
    sleep(1.1)
    context=launch()
    page=start(context,url)
    expect(page.locator("#restoreSummary")).to_contain_text("La respuesta pegada se conservó")
    recover(page,after_paste,"diseno")
    assert int(page.evaluate("Date.now()-s.inicioReloj"))>=1000
    page.locator("#resumeBridge").click()
    expect(page.locator("#applyReply")).to_be_disabled()
    expect(page.locator("#reply")).to_have_value(after_paste["pending"]["raw"])
    page.locator("#reviewReply").click()
    page.locator("#applyReply").click()
    print("C/G/H · cierre normal y reapertura persistente; tarea enviada y respuesta pegada recuperadas; nueva revisión requerida")
    page.locator("#verified").check()
    page.locator("#saveVersion").click()
    # Una interrupción de red mantiene operativo el Studio ya cargado.
    context.set_offline(True)
    page.locator("#f_ensayo").fill("Revisión propia técnica sin conexión")
    nav(page,"mejora")
    page.locator("#f_cambio").fill("Aclarar el cierre sin perder la primera imagen")
    nav(page,"constructor")
    page.locator("#customize summary").click()
    page.locator("#p_accion").fill("Confirmar mejora fixture")
    page.locator("#protoFields input[type=file]").last.set_input_files({"name":"final.png","mimeType":"image/png","buffer":picture(6)})
    expect(page.locator("#message")).to_contain_text("comprimida")
    page.locator("#alt").fill("Imagen final fixture")
    draft=saved(page)
    assert draft["v1"]["proto"]["imagen"] != draft["proto"]["imagen"]
    context.set_offline(False)
    page.reload()
    recover(page,draft,"constructor")
    print("E/I · edición de V2 offline, vuelta a la conexión y recuperación de imágenes distintas")
    page.locator("#verified").check()
    page.locator("#saveVersion").click()
    nav(page,"entrega")
    page.locator("#f_recursos").fill("Recursos propios \n"+DEMO["recursos"])
    page.locator("#f_pagador").fill(DEMO["pagador"])
    delivery=saved(page)
    assert delivery["v1"] and delivery["v2"]
    fields=page.evaluate("""() => {
      const encoded=JSON.parse(localStorage.getItem('ecolab5'));
      return [encoded.images.length, encoded.project.proto.imagen,encoded.project.v2.proto.imagen];
    }""")
    assert fields[0]==2 and fields[1]==fields[2]
    page.reload()
    recover(page,delivery,"entrega")
    path=download(page,page.locator("#backupQuick"),directory)
    other=playwright.chromium.launch(executable_path=chrome)
    independent=other.new_context(accept_downloads=True)
    receiving=start(independent,url)
    receiving.locator("#restore").set_input_files(path)
    expect(receiving.locator("#entrega")).to_be_visible()
    assert saved(receiving)==delivery
    other.close()
    context.close()
    print("J/K · entrega recuperada y traslado JSON a otro navegador; dos imágenes únicas en el guardado local")

    # El navegador externo usa literalmente el mismo directorio de perfil reabierto.
    port_file=profile/"DevToolsActivePort"
    port_file.unlink(missing_ok=True)
    process=subprocess.Popen([chrome,"--headless=new","--disable-gpu","--no-first-run","--disable-background-networking",
                              "--remote-debugging-port=0","--user-data-dir="+str(profile),"about:blank"],
                             stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    try:
        end=monotonic()+15
        while not port_file.exists():
            if process.poll() is not None or monotonic()>end:raise RuntimeError("Chrome no abrió el puerto local de prueba.")
            sleep(.08)
        port=port_file.read_text().splitlines()[0]
        connected=playwright.chromium.connect_over_cdp("http://127.0.0.1:"+port)
        scratch=connected.contexts[0]
        page=start(scratch,url)
        recover(page,delivery,"entrega")
        page.locator("#f_pagador").fill(delivery["pagador"]+"\nÚltima edición antes de interrumpir Chrome.")
        expect(page.locator("#storage")).to_have_text("Guardado en este navegador.")
        latest=saved(page)
        # Chrome puede confirmar localStorage antes de consolidar su escritura en disco.
        sleep(7)
    finally:
        process.kill()
        process.wait(timeout=10)
    context=launch()
    page=start(context,url)
    recover(page,latest,"entrega")
    context.close()
    print("D · proceso de Chrome terminado abruptamente y último estado persistido recuperado en el mismo perfil")


def storage_failures(browser,url,directory):
    context=browser.new_context(accept_downloads=True)
    page=start(context,url)
    nav(page,"idea")
    page.locator("#f_problema").fill("Persistido antes del límite")
    room=page.evaluate("""() => {
      let low=0,high=8000000;
      while(high-low>256){const middle=(low+high)>>1;
        try {localStorage.setItem('rellenoAuditoria','x'.repeat(middle));low=middle;}
        catch(e){if(e.name!=='QuotaExceededError')throw e;high=middle;}
      }
      return low;
    }""")
    assert room>0
    excess="Borrador aún en memoria "+("á🌱"*320)
    page.locator("#f_hallazgo").fill(excess)
    expect(page.locator("#storageAlertText")).to_contain_text("podrías perderlos")
    expect(page.locator("#storage")).not_to_contain_text("Guardado en este navegador")
    path=download(page,page.locator("#backupFailure"),directory)
    assert json.loads(path.read_bytes())["hallazgo"]==excess
    independent=browser.new_context()
    other=start(independent,url)
    other.locator("#restore").set_input_files(path)
    expect(other.locator("#f_hallazgo")).to_have_value(excess)
    independent.close()
    context.close()

    blocked=browser.new_context(accept_downloads=True)
    blocked.add_init_script("""Object.defineProperty(window,'localStorage',{get(){throw new DOMException('Bloqueado para la prueba','SecurityError');}});""")
    page=start(blocked,url)
    nav(page,"idea")
    page.locator("#f_problema").fill("Fixture sin almacenamiento")
    expect(page.locator("#storageAlert")).to_be_visible()
    path=download(page,page.locator("#backupFailure"),directory)
    assert json.loads(path.read_bytes())["problema"]=="Fixture sin almacenamiento"
    blocked.close()

    denied=browser.new_context(accept_downloads=True)
    denied.add_init_script("""Storage.prototype.setItem=function(){throw new DOMException('Operación rechazada','SecurityError');};""")
    page=start(denied,url)
    nav(page,"idea")
    page.locator("#f_problema").fill("Fixture con escritura rechazada")
    expect(page.locator("#storageAlert")).to_be_visible()
    path=download(page,page.locator("#backupFailure"),directory)
    assert json.loads(path.read_bytes())["problema"]=="Fixture con escritura rechazada"
    denied.close()
    print("Cuota real agotada por relleno, almacenamiento deshabilitado y escritura rechazada simulados; copia completa recuperable")


def duplicate_tab(browser,url,directory):
    context=browser.new_context(accept_downloads=True)
    primary=start(context,url)
    nav(primary,"idea")
    primary.locator("#f_problema").fill("Estado compartido inicial")
    duplicate=context.new_page()
    duplicate.goto(url)
    duplicate.locator("#continueProject").click()
    primary.locator("#f_problema").fill("Edición de la primera pestaña")
    expect(duplicate.locator("#storageAlertText")).to_contain_text("Otra pestaña")
    duplicate.locator("#f_problema").fill("Borrador de la pestaña duplicada")
    backup=download(duplicate,duplicate.locator("#backupFailure"),directory)
    assert json.loads(backup.read_bytes())["problema"]=="Borrador de la pestaña duplicada"
    primary.reload()
    assert saved(primary)["problema"]=="Edición de la primera pestaña"
    assert saved(duplicate)["problema"]=="Borrador de la pestaña duplicada"
    context.close()
    print("Pestañas duplicadas: copia reciente intacta, guardado obsoleto detenido y borrador descargable")


def historical(browser,url,directory):
    context=browser.new_context(accept_downloads=True)
    page=start(context,url)
    source={k:DEMO[k] for k in ("equipo","arista","ruta","hipotesis","tarea","criterio","problema","usuario","recursos")}
    source.update(format="ecolab5",revision=24,solucion="Préstamo ReVaso / EcoMochila / mezcla de ensayo",
                  pagador="La disposición a pagar y el p",hallazgo="Pendiente de validación mediante e",
                  observacion="En revisión propia faltó detalle. \nSe conserva íntegra.",
                  sugerencia="Propuesta propia de desplazamiento de bolsillos.",
                  hechoReprueba="Segunda lectura propia, sin usuarios.",
                  resultadoPrueba="no realizada",reprueba="no realizada",motivo="revision propia",
                  log=[{"prompt":"Tarea histórica literal","response":{"patch":{"accion":"Devolver vaso"}},"status":"histórico"}])
    design={k:source[k] for k in ("ruta","hipotesis","tarea","criterio")}
    proto={"nombre":"EcoMochila","valor":"Caso histórico sintético","limite":"Pendiente","accion":"Elegir",
           "resultado":"Simulación","modo":"simple","pregunta":"Modelo","pasos":["Uno","Dos","Tres"],
           "opciones":["Escolar"],"segunda_accion":"Devolver vaso","segundo_resultado":"Devolución simulada"}
    source.update(proto=proto,v1={**design,"proto":proto},v2={**design,"proto":{**proto,"accion":"Confirmar"}})
    replace_via_control(page,directory,source,"historico.json")
    migrated=saved(page)
    assert migrated["v1"]==source["v1"] and migrated["v2"]==source["v2"] and migrated["log"]==source["log"]
    assert source["observacion"] in migrated["ensayo"] and source["sugerencia"] in migrated["ensayo"]
    assert source["hechoReprueba"] in migrated["ensayo2"]
    assert migrated["visitaTipo"]=="propia" and not migrated["notasSinClasificar"]
    assert migrated["proto"]["segunda_accion"]==""
    assert page.evaluate("reportHTML(s).includes('Segunda lectura propia') && !evidenceReady(s)")
    expect(page.locator("#migration")).to_contain_text("Proyecto de una versión anterior")
    expect(page.locator("#migration")).to_contain_text("Algunos textos antiguos podrían necesitar revisión")
    expect(page.locator("#storageAlert")).to_be_hidden()
    expect(page.locator("#recoverMigration")).to_be_hidden()
    page.locator("#migration summary").click()
    original=download(page,page.locator("#recoverMigration"),directory)
    assert json.loads(original.read_bytes())==source
    nav(page,"idea")
    page.locator("#documentCorrection").click()
    page.locator("#correctionText").fill("Corrección documental íntegra de EcoMochila 🧵\nSin validación externa.")
    page.locator("#cancelCorrection").click()
    assert saved(page)["solucion"]==source["solucion"]
    page.locator("#documentCorrection").click()
    page.locator("#correctionText").fill("Descripción revisada por el equipo. Costos pendientes.")
    page.locator("#confirmCorrection").click()
    corrected=saved(page)
    assert corrected["correcciones"][0]["original"]==source["solucion"]
    assert corrected["v1"]==source["v1"] and corrected["v2"]==source["v2"] and corrected["log"]==source["log"]
    replace_via_control(page,directory,corrected,"migrado.json")
    assert saved(page)["ensayo"]==migrated["ensayo"] and len(saved(page)["correcciones"])==1
    assert page.evaluate("reportHTML(s).includes('Correcciones documentales')")
    ambiguous={**source,"reprueba":"con ayuda"}
    replace_via_control(page,directory,ambiguous,"ambiguo.json")
    unsure=saved(page)
    assert unsure["notasSinClasificar"][0]["texto"]==source["hechoReprueba"] and not unsure["ensayo2"]
    assert page.evaluate("reportHTML(s).includes('Información histórica pendiente de clasificación')")
    page.locator("#newProject").click()
    page.locator("#replaceConfirm").click()
    expect(page.locator("#migration")).to_be_hidden()
    page.reload()
    expect(page.locator("#migration")).to_be_hidden()
    expect(page.locator("#storageAlert")).to_be_hidden()
    context.close()

    protected=browser.new_context(accept_downloads=True)
    protected.add_init_script("""(() => {
      const write=Storage.prototype.setItem;
      if(localStorage.getItem('ecolab5')===null)write.call(localStorage,'ecolab5',"""+json.dumps(json.dumps(source))+""");
      Storage.prototype.setItem=function(key,value){
        if(key==='ecolab5_migration')throw new DOMException('Sin espacio para el original','QuotaExceededError');
        return write.call(this,key,value);
      };
    })();""")
    page=start(protected,url)
    expect(page.locator("#storageAlertText")).to_contain_text("proteger el proyecto antiguo")
    page.locator("#continueProject").click()
    assert page.evaluate("JSON.parse(localStorage.getItem('ecolab5')).schema === undefined")
    page.locator("#migration summary").click()
    preserved=download(page,page.locator("#recoverMigration"),directory)
    assert json.loads(preserved.read_bytes())==source
    assert page.evaluate("JSON.parse(localStorage.getItem('ecolab5')).project.schema === 2")
    protected.close()
    print("Migración histórica: notas propias, origen dudoso sin atribución, corrección aprobada, original, snapshots y log intactos")


def illustrated(browser,url,directory):
    context=browser.new_context(accept_downloads=True,offline=False)
    page=start(context,url)
    nav(page,"idea")
    page.locator("#idea summary").click()
    page.locator("#demo").click()
    nav(page,"mejora")
    page.locator('#mejora [data-visit="v2"]').click()
    def check(root):
        selects=root.locator("select")
        svg=root.locator("header svg")
        shape=svg.locator("[data-model]").get_attribute("d")
        color=svg.locator("[data-model]").get_attribute("fill")
        selects.nth(0).select_option(index=3)
        assert svg.locator("[data-model]").get_attribute("d")!=shape
        selects.nth(1).select_option(index=2)
        assert svg.locator("[data-model]").get_attribute("fill")!=color
        selects.nth(2).select_option(index=3)
        assert svg.locator("[data-pocket]").count()==3
        root.locator("button[type=submit]").click()
        expect(root.locator(".result")).to_contain_text("Amplia")
        root.locator("button[type=reset]").click()
        expect(svg.locator("[data-pocket]")).to_have_count(1)
    check(page.locator("#visitorPreview"))
    page.locator("#exitVisitor").click()
    nav(page,"entrega")
    bundle=download(page,page.locator("#exportBundle"),directory)
    with ZipFile(bundle) as z:z.extract("02_Prototipo_final.html",directory)
    context.set_offline(True)
    page.goto((directory/"02_Prototipo_final.html").as_uri())
    check(page.locator("#sim"))
    context.close()
    print("EcoMochila: silueta, estilo, bolsillos, confirmación y reinicio en visitante y HTML autónomo offline")


if __name__=="__main__":
    with TemporaryDirectory() as tmp, ThreadingHTTPServer(("127.0.0.1",0),partial(QuietHandler,directory=str(DOCS))) as server, sync_playwright() as p:
        worker=Thread(target=server.serve_forever,daemon=True);worker.start()
        url=f"http://127.0.0.1:{server.server_port}/"
        chrome=os.getenv("CHROMIUM") or p.chromium.executable_path
        try:
            directory=Path(tmp)
            browser=p.chromium.launch(executable_path=chrome)
            historical(browser,url,directory)
            storage_failures(browser,url,directory)
            duplicate_tab(browser,url,directory)
            illustrated(browser,url,directory)
            browser.close()
            persistent(p,chrome,url,directory)
        finally:server.shutdown();worker.join()
    print("OK · Recuperación, auditoría histórica y almacenamiento.")
