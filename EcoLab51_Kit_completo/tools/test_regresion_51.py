"""Pruebas de regresión adicionales. Chromium, contenido inyectado, sin IA real."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import json, tempfile
root=Path(__file__).resolve().parents[1]
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=__import__('os').environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
 q=b.new_page(accept_downloads=True); q.on('dialog',lambda d:d.accept()); q.set_content((root/'docs/index.html').read_text());
 # freshly started draft and partial multiline text recover
 assert q.evaluate('normalizeProject(fresh()).proto.pasos.length')==3
 q.locator('#nav button').nth(3).click();q.locator('#f_pasos').fill('Paso inicial\n');q.locator('#f_respuestas').fill('x'*500)
 with tempfile.TemporaryDirectory() as temp:
  with q.expect_download() as event:q.locator('#backup').click()
  f=Path(temp)/'draft.json';event.value.save_as(str(f)); q.locator('#restore').set_input_files(str(f));q.wait_for_timeout(200);assert 'Proyecto recuperado' in q.locator('#toast').inner_text();assert q.locator('#f_pasos').input_value()=='Paso inicial\n';assert len(q.locator('#f_respuestas').input_value())==500
 print('PASS: recuperación real por archivo de borrador incompleto y texto largo aún no validado.')
 q.locator('summary').filter(has_text='Explorar').click();q.locator('[data-example=biociclo]').click();q.locator('#nav button').nth(3).click();q.locator('#preview [data-opt]').select_option(label='Tapa');q.locator('#preview [data-first]').click();assert 'acceso' in q.locator('#preview [data-result]').inner_text();q.locator('#preview [data-opt]').select_option(label='Zona de ventilación');q.locator('#preview [data-first]').click();assert 'no garantiza' in q.locator('#preview [data-result]').inner_text()
 print('PASS: producto físico con tres componentes y respuestas distintas.')
 q.locator('#nav button').nth(4).click();q.locator('#knowledgeMode').select_option('local');q.locator('section[data-page="4"] [data-task=construir]').click();packet=json.loads(q.locator('#packet').input_value().split('\n',1)[1]);assert packet['modulo'] is None
 q.locator('#toolName').fill('respuesta preparada de prueba');reply={'request_id':packet['request_id'],'revision':packet['revision'],'fuente':'modulo_leido','patch':{'valor':'Prueba'}}
 def check(obj,ok):
  q.locator('#reply').fill(json.dumps(obj,ensure_ascii=False));q.locator('#reviewReply').click();assert q.locator('#applyReply').is_enabled()==ok,q.locator('#diff').inner_text()
 check(reply,False);reply['fuente']='contrato_local';check({**reply,'patch':{'opciones':['Solo una']}},False);check(reply,True);q.locator('#cancelTask').click();assert q.evaluate('s.log.at(-1).status')=='cancelada; ejecución no confirmada'
 print('PASS: modo sin consulta, fuente incompatible, cardinalidad de respuestas y cancelación sin falsificar estado.')
 q.locator('#nav button').nth(3).click();q.locator('#saveV1').click();assert q.evaluate('!!s.v1');q.locator('#nav button').nth(6).click();q.locator('#f_cambio').fill('Aclarar parte');q.locator('#nav button').nth(3).click();q.locator('#f_valor').fill('Borrador ya editado');q.locator('#nav button').nth(4).click();q.locator('section[data-page="4"] [data-task=mejorar]').click();packet=json.loads(q.locator('#packet').input_value().split('\n',1)[1]);assert packet['context']['cambios_borrador']['valor']=='Borrador ya editado';q.locator('#cancelTask').click();q.locator('#nav button').nth(6).click();q.locator('#saveV2').click();assert q.evaluate('!!s.v2');assert q.locator('#f_cambio').is_disabled()
 assert q.evaluate('()=>{let d=clone(s);delete d.v1;try{normalizeProject(d);return false}catch{return true}}')
 assert q.evaluate('()=>{let d=clone(s);d.v2=clone(d.v1);try{normalizeProject(d);return false}catch{return true}}')
 assert q.evaluate('()=>{let d=clone(s);d.motivo="prueba externa";try{normalizeProject(d);return false}catch{return true}}')
 assert q.evaluate('()=>{let d=clone(s);delete d.v1.proto.respuestas;delete d.v2.proto.respuestas;delete d.proto.respuestas;return !!normalizeProject(d).v2}')
 print('PASS: cambios previos en tarea de mejora, conservación de evidencia, rechazo V2 sin V1/idéntica/sin evidencia externa, migración de campos V5.0.')
 b.close()
