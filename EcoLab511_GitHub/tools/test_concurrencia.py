"""Siete talleres concurrentes, sin cuentas: los intercambios y pruebas son fixtures."""
import asyncio
from functools import partial
from http.server import ThreadingHTTPServer
import json
import os
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread
from zipfile import ZipFile
from struct import pack
from zlib import compress, crc32

from playwright.async_api import async_playwright, expect
from test_studio import CONFIG, DOCS, QuietHandler

CASES = [
    ("RaizCircular","catalogo","Reducir y reutilizar"),
    ("RutaInclusiva","reserva","Reciclar con inclusión"),
    ("CicloOrganico","aplicacion","Orgánicos que se transforman"),
    ("RiberaClara","proceso","Agua y ríos"),
    ("ModuloTextil","explorador","Reducir y reutilizar"),
    ("CuentaCompost","calculadora","Orgánicos que se transforman"),
    ("VitrinaRio","comercial","Agua y ríos"),
]
ROUTES = ["producto","servicio","aplicacion","hibrido","producto","aplicacion","servicio"]
STAGES = ["idea","diseno","constructor","prueba","mejora","entrega"]


def picture(index,width=1,height=1):
    def chunk(kind,data):
        return pack(">I", len(data))+kind+data+pack(">I",crc32(kind+data))
    pixel=bytes([31*index,251-31*index,27*index])
    scanlines=(b"\x00"+pixel*width)*height
    return (b"\x89PNG\r\n\x1a\n"+chunk(b"IHDR",pack(">IIBBBBB",width,height,8,2,0,0,0))+
            chunk(b"IDAT",compress(scanlines))+chunk(b"IEND",b""))


def fixture(index):
    name,template,_=CASES[index]
    common={"plantilla":template,"nombre":name,"valor":name+" · interacción técnica","limite":"Simulación "+name,
            "accion":"Confirmar "+name,"resultado":"Simulación confirmada "+name,"ruta":ROUTES[index],
            "hipotesis":"Hipótesis técnica "+name,"tarea":"Realiza la selección "+name,"criterio":"Confirma y explica "+name}
    if template in ("catalogo","proceso","explorador","comercial"):
        common["items"]=[{"titulo":name+" inicio","detalle":"Primer concepto "+name},{"titulo":name+" cierre","detalle":"Segundo concepto "+name}]
    if template in ("reserva","aplicacion"):
        common["controles"]=[{"etiqueta":"Tipo "+name,"opciones":["Alternativa A","Alternativa B"]}]
        if template=="reserva":common["controles"].append({"etiqueta":"Hora "+name,"opciones":["Mañana","Tarde"]})
    if template=="calculadora":common.update(unidad="unidades",factor=2,supuestos="Factor ficticio "+name)
    return common


async def nav(page,stage):
    await page.locator(f'#nav [data-go={stage}]').click()


async def state(page):
    return await page.evaluate("JSON.parse(JSON.stringify(s))")


async def task(page,action):
    await page.locator(f'section:visible [data-task={action}]').click()
    await expect(page.locator("#bridge")).to_be_visible()
    packet=json.loads((await page.locator("#packet").input_value()).split("\n",1)[1])
    assert packet["modulo"]==CONFIG["knowledgeBase"]+"core/"+action+".txt"
    return packet


def response(packet,patch):
    return {**packet["contrato"]["respuesta"],"patch":patch}


async def review(page,reply,valid):
    await page.locator("#reply").fill(json.dumps(reply,ensure_ascii=False))
    await page.locator("#reviewReply").click()
    button=page.locator("#applyReply")
    if valid:
        await expect(button).to_be_enabled()
        await button.click()
    else:
        await expect(button).to_be_disabled()
        await expect(page.locator("#diff")).to_contain_text("otra tarea")


async def session(browser,url,index,directory,arrivals,ready,middle,again):
    name,template,sector=CASES[index]
    context=await browser.new_context(accept_downloads=True)
    page=await context.new_page()
    page.set_default_timeout(10000)
    errors, outbound=[],[]
    page.on("pageerror",lambda error:errors.append(str(error)))
    page.on("request",lambda request:outbound.append(request.url) if request.url.startswith(("http:","https:")) and not request.url.startswith(url) else None)
    try:
        await page.goto(url)
        await nav(page,"idea")
        # Emitir el mismo número de ediciones para todos los códigos.
        await page.locator("#f_equipo").select_option("E0"+str(index+1))
        await page.locator("#f_arista").select_option(sector)
        await page.locator("#f_nombre").fill(name)
        for key in ("problema","usuario","solucion","hallazgo"):
            await page.locator("#f_"+key).fill(f"{key} fixture exclusivo {name}")
        await nav(page,"diseno")
        packet=await task(page,"construir")
        await page.locator("#toolName").fill("Fixture IA "+name)
        local=await state(page)
        proposed=response(packet,fixture(index))
        arrivals[index]=(packet,proposed)
        if len(arrivals)==7:ready.set()
        await asyncio.wait_for(ready.wait(),30)
        if index==1:
            other=arrivals[0]
            assert other[0]["revision"]==packet["revision"] and other[0]["request_id"]!=packet["request_id"]
            await review(page,other[1],False)
            # La respuesta identificada como ajena se elimina del modelo y de la persistencia.
            local["pending"]["normalized"]=""
            assert await state(page)==local
        await review(page,proposed,True)
        if index in (0,4,6):
            await page.locator("#customize summary").click()
            await page.locator("#protoFields input[type=file]").last.set_input_files({
                "name":name+".png","mimeType":"image/png","buffer":picture(index+1)})
            await expect(page.locator("#message")).to_contain_text("comprimida")
            await page.locator("#alt").fill("Imagen fixture "+name)
        await page.locator("#verified").check()
        await page.locator("#saveVersion").click()
        await page.locator("#f_visitaTipo").select_option("externa")
        await page.locator("#f_resultadoPrueba").select_option("con ayuda")
        await page.locator("#f_visitante").select_option("E0"+str((index+1)%7+1))
        await page.locator("#f_colegio").select_option("si")
        await page.locator("#f_observacion").fill("Fixture técnico, no prueba real "+name)
        await nav(page,"mejora")
        await page.locator("#f_motivo").select_option("prueba externa")
        await page.locator("#f_cambio").fill("Aclarar el cierre "+name)
        improved=await task(page,"mejorar")
        await page.locator("#toolName").fill("Fixture mejora "+name)
        middle.add(index)
        if len(middle)==7:again.set()
        await asyncio.wait_for(again.wait(),30)
        before=await state(page)
        await review(page,proposed,False)
        before["pending"]["normalized"]=""
        assert await state(page)==before
        await review(page,response(improved,{"accion":"Revisar cierre "+name}),True)
        await page.locator("#verified").check()
        await page.locator("#saveVersion").click()
        await nav(page,"entrega")
        for key in ("recursos","pagador"):await page.locator("#f_"+key).fill(f"{key} fixture exclusivo {name}")
        expected=await state(page)
        await page.reload()
        await expect(page.locator("#restorePanel")).to_be_visible()
        assert await state(page)==expected
        await page.locator("#continueProject").click()
        await expect(page.locator("#entrega")).to_be_visible()
        await expect(page.locator("#delivery")).to_contain_text("Proyecto preparado para entregar")
        async with page.expect_download() as event:await page.locator("#exportBundle").click()
        download=await event.value
        assert download.suggested_filename==f"E0{index+1}_{name}.zip"
        archive=directory/download.suggested_filename
        await download.save_as(archive)
        assert not errors and not outbound,(errors,outbound)
        return archive,packet,improved,await state(page)
    finally:
        await context.close()


async def duplicate_code(browser,url):
    async def work(marker):
        context=await browser.new_context()
        page=await context.new_page()
        await page.goto(url)
        await nav(page,"idea")
        await page.locator("#f_problema").fill(marker)
        await page.reload()
        project=await state(page)
        await context.close()
        return project
    a,b=await asyncio.gather(work("Código repetido A"),work("Código repetido B"))
    assert a["equipo"]==b["equipo"]=="E01" and a["problema"]=="Código repetido A" and b["problema"]=="Código repetido B"


async def run(url,directory):
    async with async_playwright() as p:
        browser=await p.chromium.launch(executable_path=os.getenv("CHROMIUM"))
        ready,again=asyncio.Event(),asyncio.Event()
        arrivals,middle={},set()
        entries=await asyncio.gather(*(session(browser,url,i,directory,arrivals,ready,middle,again) for i in range(7)))
        assert len({packet["request_id"] for _,a,b,_ in entries for packet in (a,b)})==14
        images=[]
        for index,(archive,first,second,project) in enumerate(entries):
            name,template,sector=CASES[index]
            with ZipFile(archive) as z:
                assert z.testzip() is None and len(z.namelist())==6
                data=json.loads(z.read("05_Proyecto.json"))
                assert data==project and data["arista"]==sector and data["proto"]["plantilla"]==template
                image=data["proto"]["imagen"]
                if image:
                    assert image==data["v1"]["proto"]["imagen"]==data["v2"]["proto"]["imagen"]
                    images.append(image)
                assert data["v1"]["proto"]["accion"]!=data["v2"]["proto"]["accion"]
                assert [row["id"] for row in data["log"]]==[first["request_id"],second["request_id"]]
                assert len({row["response"]["revision"] for row in data["log"]})==2
                for file in z.namelist():
                    content=z.read(file).decode("utf8")
                    assert not any(other in content for other,_,_ in CASES if other!=name), file
                for file in ["03_Informe_emprendimiento.html","05_Proyecto.json","04_Registro_IA.txt"]:
                    assert name in z.read(file).decode("utf8")
            print(f"E0{index+1} {name} {template}: aislado, V1/V2 y ZIP íntegro")
        assert len(images)==len(set(images))==3
        await duplicate_code(browser,url)
        await browser.close()
    print("Concurrencia real: siete contextos en dos barreras compartidas, 14 tareas únicas, dos E01 aislados, cruce y obsolescencia rechazados.")


if __name__=="__main__":
    with TemporaryDirectory() as tmp, ThreadingHTTPServer(("127.0.0.1",0),partial(QuietHandler,directory=str(DOCS))) as server:
        worker=Thread(target=server.serve_forever,daemon=True)
        worker.start()
        try:asyncio.run(run(f"http://127.0.0.1:{server.server_port}/",Path(tmp)))
        finally:server.shutdown();worker.join()
