'use strict';
const deliverableNames = {
  v1:'01_Prototipo_inicial.html',v2:'02_Prototipo_final.html',report:'03_Informe_emprendimiento.html',log:'04_Registro_IA.txt',project:'05_Proyecto.json'
};
function saveFile(name,contents,type='text/plain;charset=utf-8') {
  const url=URL.createObjectURL(contents instanceof Blob?contents:new Blob([contents],{type}));
  const link=document.createElement('a');link.href=url;link.download=name;link.click();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function previewFile(contents) {
  const url=URL.createObjectURL(new Blob([contents],{type:'text/html;charset=utf-8'}));
  window.open(url,'_blank','noopener');
  setTimeout(()=>URL.revokeObjectURL(url),60000);
}
function safeName(name) {
  return name.normalize('NFD').replace(/\p{M}/gu,'').replace(/[^a-zA-Z0-9_-]+/g,'_').replace(/^_+|_+$/g,'').slice(0,56)||'Proyecto';
}
function evidenceReady(s,second=false) {
  const suffix=second?'2':'';
  const status=s[second?'reprueba':'resultadoPrueba'];
  return s['visitaTipo'+suffix]==='externa' && status!=='no realizada'
    && s['colegio'+suffix]==='si' && teams.includes(s['visitante'+suffix]) && s['visitante'+suffix]!==s.equipo
    && hasText(s[second?'hechoReprueba':'observacion']);
}
function evidenceSummary(s,second=false) {
  const suffix=second?'2':'';
  if(s['visitaTipo'+suffix]!=='externa') return hasText(s['ensayo'+suffix])?'Revisión propia. Prueba externa pendiente.':'Prueba externa pendiente.';
  const outcome=results[s[second?'reprueba':'resultadoPrueba']];
  return evidenceReady(s,second)?outcome+' · Colegio distinto confirmado por el mentor según el equipo.':outcome+' · Evidencia externa pendiente de completar.';
}
function reportStatus(s) {
  return ['V1: '+(s.v1?'guardada':'pendiente'),'V2: '+(s.v2?'guardada':'pendiente'),
    'Prueba V1: '+evidenceSummary(s), 'Reprueba V2: '+evidenceSummary(s,true),
    'Recursos: '+(hasText(s.recursos)?'descritos; costos por estimar':'pendientes'), 'Pagador: '+(hasText(s.pagador)?'hipótesis registrada':'pendiente')];
}
function deliveryState(s) {
  if(s.descargaIniciada)return 'Descarga de archivos iniciada';
  if(s.v1&&s.v2&&hasText(s.recursos)&&hasText(s.pagador))return 'Proyecto preparado para entregar';
  if(s.v1||s.v2||hasText(s.proto.nombre))return 'Entrega parcial disponible';
  return 'Proyecto en construcción';
}
function changesBetween(a,b) {
  if(!a||!b) return [];
  const before=effective(a.proto),after=effective(b.proto);
  const normalized=v=>JSON.stringify(v,(_,value)=>prose(value)?value.trim().replace(/\s+/g,' '):value);
  return [...new Set([...Object.keys(before),...Object.keys(after)])]
    .filter(k=>normalized(before[k])!==normalized(after[k]))
    .map(k=>({key:k,label:labels[k]||'Imagen conceptual',before:before[k],after:after[k]}));
}
function journal(s) {
  const active=s.pending ? {id:s.pending.id,action:s.pending.action,status:'tarea pendiente · '+s.pending.sent,tool:s.pending.tool,prompt:s.pending.text,original:s.pending.raw} : null;
  const entries=active?[...s.log,active]:s.log;
  return 'EcoLab Studio 5.3 · '+s.equipo+' · Registro de instrucciones\nLas fuentes son declaradas por el chat.\n\n'+(entries.length?JSON.stringify(entries,null,2):'Sin instrucciones registradas.')+'\n';
}
function reportHTML(s) {
  const current=s.v2||s.v1||{proto:s.proto};
  const f=(label,value)=>'<dt>'+escapeHTML(label)+'</dt><dd>'+escapeHTML(value||'Pendiente')+'</dd>';
  const group=(title,fields)=>'<section><h2>'+title+'</h2><dl>'+fields.map(([k,v])=>f(k,v)).join('')+'</dl></section>';
  const proof=(second=false)=>{
    const suffix=second?'2':'';
    const external=s['visitaTipo'+suffix]==='externa';
    const result=s[second?'reprueba':'resultadoPrueba'];
    return [['Estado',evidenceSummary(s,second)],...(external && result!=='no realizada'?
      [['Equipo visitante',s['visitante'+suffix]],['Hecho observado',s[second?'hechoReprueba':'observacion']],['Sugerencia',s['sugerencia'+suffix]],
       ['Tiempo observado',s['tiempo'+suffix]],['Ayuda observada',s['ayuda'+suffix]],['Explicación observada',s['explicacion'+suffix]]]:
      external?[]:[['Notas de revisión propia',s['ensayo'+suffix]]])];
  };
  const entries=s.log.map(entry=>[
    prose(entry?.tool)?entry.tool:'Intercambio registrado', [entry?.status,entry?.fuente?'Fuente declarada por el chat, sin verificación: '+(sourceLabels[entry.fuente]||entry.fuente):''].filter(prose).join(' · ')
  ]);
  const sections=[
    group('Idea y propuesta', [['Arista',s.arista],['Ruta',routes[s.ruta]],['Problema',s.problema],['Usuario',s.usuario],['Solución',s.solucion],['Propuesta de valor',current.proto.valor],['Hallazgo',s.hallazgo]]),
    '<section><h2>Representación visual</h2><div id="sim"></div></section>',
    group('Diseño de prueba', [['Hipótesis',s.hipotesis],['Tarea neutral',s.tarea],['Criterio observable',s.criterio]]),
    group('Prueba de V1',proof()),group('Cambio y reprueba de V2',[
      ['V1',s.v1?'Guardada':'Pendiente'],['V2',s.v2?'Guardada':'Pendiente'],['Cambio elegido',s.cambio],['Motivo',s.motivo],
      ['Diferencias',changesBetween(s.v1,s.v2).map(change=>change.label).join(', ')],...proof(true),['Límites por comprobar',current.proto.limite]
    ]),
    group('Recursos y posible pagador',[['Recursos y costos por estimar',s.recursos],['Pagador (hipótesis)',s.pagador],
      ['Próximo paso para finanzas','Identificar recursos y comprobar los costos con datos del equipo.'],['Próximo paso para el pitch','Explicar la propuesta, mostrar el prototipo y distinguir evidencia de hipótesis.']]),
    ...(s.notasSinClasificar.length?[group('Información histórica pendiente de clasificación',s.notasSinClasificar.filter(note=>note&&prose(note.texto)).map(note=>[note.version+' · '+note.label,note.texto]))]:[]),
    ...(s.correcciones.length?[group('Correcciones documentales',s.correcciones.filter(change=>change&&own(descriptive,change.campo)).flatMap(change=>[
      [descriptive[change.campo]+' · Original',change.original],[descriptive[change.campo]+' · Corrección en revisión '+change.revision,change.corregido]
    ]))]:[]),
    group('Uso de IA y otras instrucciones',entries.length?entries:[['Registro','Sin instrucciones registradas']])
  ];
  return '<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Informe · '+escapeHTML(s.proto.nombre||'EcoLab')+'</title><style>body{font:16px/1.55 system-ui;max-width:900px;margin:20px auto;padding:0 16px;background:#f0f5f2;color:#17322d}body>header,section{background:white;padding:18px 24px;margin-bottom:12px;border:1px solid #c4d4cc;border-radius:12px}body>header{background:#16493f;color:white}dt{font-weight:bold}dd{margin:0 0 8px;white-space:pre-wrap;overflow-wrap:anywhere}h1,h2{margin:0 0 8px}@media print{body{background:white;margin:0}section{border:0;break-inside:auto}h2,dt{break-after:avoid}body>header{background:white;color:#17322d}.sim-actions{display:none!important}}'+prototypeCSS+'</style><header><p>ECOLAB · INFORME DE EMPRENDIMIENTO</p><h1>'+escapeHTML(s.proto.nombre||'Proyecto sin nombre')+'</h1><p>'+escapeHTML(s.equipo)+(s.practica?' · Práctica con ejemplo ficticio':s.demo?' · Demostración ficticia preparada':'')+'</p></header>'+sections.join('')+'<script>('+renderPrototype.toString()+')(document.getElementById("sim"),'+scriptJSON(effective(current.proto))+');</'+'script></html>';
}
function exportFiles(s) {
  const files={};
  for(const key of ['v1','v2']) if(s[key]) files[deliverableNames[key]]=prototypeHTML(s[key]);
  files[deliverableNames.report]=reportHTML(s);
  files[deliverableNames.log]=journal(s);
  files[deliverableNames.project]=JSON.stringify(s,null,2);
  files['LEEME.txt']=['EcoLab 5.3 · '+s.equipo+(s.practica?' · Práctica con ejemplo ficticio':s.demo?' · Demostración ficticia':''),'Entrega por el canal privado indicado por el docente.','',...reportStatus(s),'','Archivos incluidos:',...Object.keys(files),'LEEME.txt'].join('\n');
  return files;
}
