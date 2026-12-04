'use strict';
const pageNames={inicio:'Inicio',idea:'Idea',diseno:'Diseño',constructor:'Constructor',prueba:'Prueba',mejora:'Mejora',entrega:'Entrega'};
let s=fresh(), page='inicio', approved=null, replacement=null, recovery='', migrationSource='', migrationBlocked=false, noticeTimer;
const replyEdits=new Map();
const create=(tag,text)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;return el;};
function action(root,label,run) {
  const button=create('button',label);button.type='button';button.className='secondary';button.onclick=run;root.append(button);return button;
}
function notice(text) {
  $('message').textContent=text;$('message').hidden=false;
  clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>$('message').hidden=true,10000);
}
function storageStatus(status) {
  const message=status==='conflicto'?'Otra pestaña modificó el proyecto guardado. Studio pausó el guardado de esta pestaña. Descarga tu borrador, cierra las demás pestañas y abre el proyecto guardado.':
    status==='original'?'Studio pausó el guardado para proteger el proyecto antiguo. Descarga primero el original de la migración en Proyecto local.':
    'El navegador no pudo guardar los cambios. Siguen disponibles en esta pestaña. Si la cierras sin descargar el JSON, podrías perderlos.';
  $('storageAlert').hidden=status==='guardado';
  $('storageAlertText').textContent=status==='guardado'?'':message;
  $('openLatest').hidden=status!=='conflicto';
  $('storage').textContent=status==='guardado'?'Guardado en este navegador.':'Guardado automático pausado.';
}
const storage=studioStorage(storageStatus);
function persist(){if(migrationBlocked)storageStatus('original');else storage.save(s);}
function recover(raw) {
  recovery=raw;
  try {localStorage.setItem('ecolab5_recovery',raw);} catch { /* La copia sigue disponible en memoria. */ }
}
function storeMigration(raw) {
  migrationSource=raw;
  try {localStorage.setItem('ecolab5_migration',raw);return true;}
  catch {return false;}
}
function invalidate(reset=true) {
  approved=null;$('applyReply').disabled=true;$('diff').replaceChildren();
  $('requestFix').hidden=$('fixInstructions').hidden=true;
  if(reset)replyEdits.clear();
}
function archivePending(reason,validation=null) {
  const t=s.pending;if(!t)return;
  s.log.push({id:t.id,action:t.action,status:reason+' · '+t.sent,tool:t.tool,prompt:t.text,original:t.raw,
    ...(t.normalized?{normalizado:t.normalized}:{}),
    ...(t.intentos?.length?{intentos:t.intentos}:{}),
    ...(validation?{fuente:validation.object.fuente,response:validation.object,
      ...(validation.corrections.length?{correcciones:validation.corrections}:{}),cambios:validation.changes}:{})});
  s.pending=null;s.descargaIniciada=false;invalidate();
}
function touch() {
  archivePending('Tarea invalidada por edición');
  ++s.revision;s.descargaIniciada=false;$('verified').checked=false;
  persist();renderNavigation();
}
function hasProject(project) {
  return project.revision>0||project.v1||project.v2||project.pending||project.log.length||hasText(project.problema)||hasText(project.proto.nombre);
}
function replaceWith(next,label,original=null) {
  if(migrationBlocked){notice('Descarga el original de la migración antes de reemplazar el proyecto.');return;}
  const hasWork=hasProject(s);
  replacement=()=>{
    if(hasWork) recover(JSON.stringify(s,null,2));
    if(original) storeMigration(original);
    s=next;
    invalidate();$('restorePanel').hidden=true;
    showMigration();
    go(original||label==='Proyecto recuperado.'?resumeStage(s):'idea');notice(label);
  };
  if(hasWork) {$('replaceStatus').hidden=true;$('replaceDialog').showModal();}
  else {replacement();replacement=null;}
}
function showMigration() {
  const note=$('migration');
  note.hidden=!s.migracion;
  note.querySelector('details').open=false;
}
function openProject(raw) {
  if(raw.length>24000000) throw Error('El proyecto supera 24 MB. La copia original sigue en tu archivo.');
  const data=decodeLocal(strictJSON(raw.replace(/^\uFEFF/,'')));
  const next=normalizeProject(data);
  const legacy=data.schema===undefined;
  if(legacy) {
    next.migracion.advertir=legacyWarning(data);
    next.migracion.descriptivos=Object.keys(descriptive).filter(key=>hasText(data[key]));
    if(next.proto.modo==='simple'){next.proto.segunda_accion='';next.proto.segundo_resultado='';}
  }
  return {next,legacy};
}
const hints={
  problema:['Problema de sostenibilidad','Ejemplo: saber qué material se descarta y por qué. Distingue la hipótesis de un hecho.'],
  usuario:['Usuario o cliente','Describe un grupo anónimo y su necesidad. Evita nombres y datos de contacto.'],
  solucion:['Solución propuesta','Explica qué haría la persona con tu producto o servicio.'],
  hallazgo:['Hallazgo anónimo','Resume lo observado o escribe pendiente de validación. Una hipótesis aún se debe comprobar.'],
  hipotesis:['Hipótesis','Ejemplo: creemos que la persona podrá elegir y confirmar sin ayuda.'],
  tarea:['Tarea neutral','Describe qué debe lograr la persona sin indicar dónde pulsar.'],
  criterio:['Criterio observable','Ejemplo: completa la acción en dos minutos sin ayuda y explica lo que entendió.'],
  recursos:['Recursos y costos por estimar','Enumera materiales, tiempo y operación. Deja pendientes los precios sin fundamento.'],
  pagador:['Posible pagador (hipótesis)','Describe quién podría pagar y qué necesitas preguntar o comprobar.'],
  cambio:['Cambio concreto elegido','Ejemplo: aclarar qué ocurre al confirmar, porque el siguiente paso causó dudas.']
};
function control(root,{id,title,value,set,options,hint='',limit=0,type='textarea',disabled=false}) {
  const label=create('label',title);label.htmlFor=id;
  const help=create('small',hint);help.id=id+'_help';help.className='hint';
  const field=create(options?'select':type==='textarea'?'textarea':'input');field.id=id;field.disabled=disabled;
  if(options) for(const [k,v] of options){const o=create('option',v);o.value=k;field.append(o);}
  else if(type==='textarea') field.rows=type==='textarea'?2:1;
  else field.type=type;
  field.value=value;
  const count=create('small');count.id=id+'_count';count.className='field-warning';
  const update=()=>{
    count.textContent=limit&&field.value.length>limit ? 'Supera '+limit+' caracteres. Se conserva completo; revisa si puedes resumirlo.' : '';
  };
  const description=[hint?help.id:'',limit?count.id:''].filter(Boolean).join(' ');
  if(description)field.setAttribute('aria-describedby',description);
  const event=options?'change':'input';
  field.addEventListener(event,()=>{set(field.value);update();});
  root.append(label);
  if(hint)root.append(help);
  root.append(field);
  if(limit){root.append(count);update();}
  return field;
}
function text(root,key,{title,hint,disabled=false,onEdit=null}={}) {
  const [caption,help]=hints[key]||[key,''];
  return control(root,{id:'f_'+key,title:title||caption,hint:(hint||help)+' Hasta '+textLimit+' caracteres recomendados; se conserva lo que escribas.',
    value:s[key],limit:textLimit,disabled,set:value=>{s[key]=value;touch();onEdit?.();}});
}
function choice(root,key,title,options,{hint='',disabled=false,update=null}={}) {
  return control(root,{id:'f_'+key,title,hint,options,value:s[key],disabled,set:value=>{s[key]=value;touch();update?.();}});
}
function nameReady(project){return hasText(project.proto.nombre)&&valueValid('nombre',project.proto.nombre);}
function ideaReady(){return nameReady(s)&&['problema','usuario','solucion'].every(k=>hasText(s[k]));}
function designReady(){return own(routes,s.ruta)&&designs.slice(1).every(k=>hasText(s[k]));}
function stages(project) {
  return {inicio:hasProject(project),idea:nameReady(project)&&['problema','usuario','solucion'].every(k=>hasText(project[k])),
    diseno:own(routes,project.ruta)&&designs.slice(1).every(k=>hasText(project[k])),
    constructor:!!project.v1,prueba:evidenceReady(project),mejora:!!project.v2};
}
function renderNavigation() {
  const done=stages(s);
  for(const button of $('nav').children) {
    const key=button.dataset.go;
    if(key===page)button.setAttribute('aria-current','step');else button.removeAttribute('aria-current');
    const status=key==='entrega'?deliveryState(s):key===page?'Actual':done[key]?'Completada':'Pendiente';
    button.querySelector('small').textContent=status;
    button.setAttribute('aria-label',pageNames[key]+' · '+status);
  }
  $('progress').textContent=s.equipo+' · '+(s.practica?'Práctica ficticia · ':s.demo?'Demostración ficticia · ':'')+(s.v2?'V1 y V2 guardadas':s.v1?'V1 guardada':'Borrador');
  const resume=$('resumeBridge');
  resume.hidden=!s.pending;
  $('recoverMigration').hidden=!migrationSource;
}
function go(key,focus=true,remember=true) {
  page=key;
  if(remember){s.ultimaEtapa=key;$('restorePanel').hidden=true;persist();}
  for(const section of $('workspace').querySelectorAll(':scope > section'))section.hidden=section.id!==key;
  renderPage();renderNavigation();
  if(focus){const heading=$(key).querySelector('h2');heading.tabIndex=-1;heading.focus({preventScroll:true});window.scrollTo(0,0);}
}
function resumeStage(project) {
  if(own(pageNames,project.ultimaEtapa))return project.ultimaEtapa;
  return project.v2?'entrega':project.v1?'prueba':stages(project).diseno?'constructor':stages(project).idea?'diseno':'idea';
}
function showRestored() {
  if(!hasProject(s))return;
  $('restorePanel').hidden=false;
  $('restoreSummary').textContent=[
    s.equipo+' · '+(s.proto.nombre||'Emprendimiento sin nombre'),
    'Última etapa: '+pageNames[resumeStage(s)],
    'Etapas completadas: '+(Object.entries(stages(s)).filter(([k,done])=>k!=='inicio'&&done).map(([k])=>pageNames[k]).join(', ')||'pendientes'),
    'V1 '+(s.v1?'guardada':'pendiente')+' · V2 '+(s.v2?'guardada':'pendiente'),
    s.pending?'Tarea de IA pendiente. '+(s.pending.raw?'La respuesta pegada se conservó.':'Pega la respuesta cuando la tengas en el chat.'):''
  ].filter(Boolean).join('\n');
}
function drawPreview() {
  renderPrototype($('preview'),effective(s.v2?s.v2.proto:s.proto));
  $('alignment').textContent='Tarea neutral · '+(s.tarea||'pendiente')+'\nCriterio observable · '+(s.criterio||'pendiente')+
    '\nPlantilla · '+templates[s.proto.plantilla]+'. Si la tarea pide una acción que no puedes ejecutar aquí, revisa la plantilla o el diseño antes de congelar V1.';
}
function protoField(root,key,title=labels[key]) {
  const p=s.proto,value=p[key];
  const options=key==='plantilla'?Object.entries(templates):key==='paleta'?[['bosque','Bosque'],['oceano','Océano'],['arcilla','Arcilla']]:key==='modo'?[['simple','Una acción'],['doble','Dos acciones consecutivas']]:null;
  const list=Array.isArray(value);
  const help={
    nombre:'Usa un nombre corto para el proyecto.',valor:'Explica en una frase qué podrá hacer la persona.',limite:'Enumera lo que aún debe comprobarse fuera de la simulación.',
    accion:'Usa un verbo que describa la acción que ejecuta el botón.',resultado:'Escribe qué ocurrió en la simulación y mantén claras sus limitaciones.',
    pasos:'Escribe exactamente tres líneas, de hasta 120 caracteres.',opciones:'Escribe de una a seis opciones, una por línea.',
    respuestas:'Opcional. Escribe una por opción y en el mismo orden.',factor:'Número entre 0 y 1.000 por el cual se multiplica la cantidad.',
    supuestos:'Explica de dónde sale el factor y qué representa de manera ilustrativa.',pregunta:'Introduce la elección que hará quien prueba.'
  };
  control(root,{id:'p_'+key,title,value:list?value.join('\n'):value,options,limit:limits[key],
    hint:[help[key],limits[key]?'Hasta '+limits[key]+' caracteres en el prototipo.':''].filter(Boolean).join(' '),
    type:key==='factor'?'number':'textarea',set:v=>{
      p[key]=list?(v===''?[]:v.split('\n')):key==='factor'?(v===''?'':Number(v)):v;
      if(key==='modo'&&v==='simple'){p.segunda_accion='';p.segundo_resultado='';}
      touch();drawPreview();
      if(key==='plantilla'||key==='modo') {renderEditor();$('p_'+key).focus();}
    }});
}
function images(root,index=null) {
  const p=s.proto;
  const media=()=>index===null?{src:p.imagen,alt:p.alt}:p.imagenes[index]||{src:'',alt:''};
  const write=value=>{
    if(index===null){p.imagen=value.src;p.alt=value.alt;}
    else {while(p.imagenes.length<=index)p.imagenes.push(null);p.imagenes[index]=value.src||value.alt?value:null;}
  };
  const label=create('label',index===null?'Cargar imagen principal':'Cargar imagen para esta tarjeta');
  const field=create('input');field.type='file';field.accept='image/png,image/jpeg,image/webp';label.append(field);root.append(label);
  if(media().src){
    const image=create('img');image.src=media().src;image.alt=media().alt;image.width=120;root.append(image);
    action(root,'Quitar imagen',()=>{write({src:'',alt:''});touch();drawPreview();renderEditor();});
  }
  control(root,{id:index===null?'alt':'alt_'+index,title:'Texto alternativo',value:media().alt,hint:'Describe qué muestra el boceto.',
    type:'text',set:alt=>{write({...media(),alt});touch();drawPreview();}});
  field.onchange=async()=>{
    const file=field.files[0];if(!file)return;
    try {
      if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>8000000)throw Error('Elige PNG, JPEG o WebP de hasta 8 MB.');
      const bytes=new Uint8Array(await file.slice(0,16).arrayBuffer());
      const signature=Array.from(bytes.slice(0,8)).join(',');
      const webp=String.fromCharCode(...bytes.slice(0,4))==='RIFF'&&String.fromCharCode(...bytes.slice(8,12))==='WEBP';
      if(file.type==='image/png'&&signature!=='137,80,78,71,13,10,26,10'||file.type==='image/jpeg'&&signature.split(',').slice(0,3).join(',')!=='255,216,255'||file.type==='image/webp'&&!webp) throw Error('El contenido no coincide con el formato de imagen.');
      const bitmap=await createImageBitmap(file).catch(()=>{throw Error('No se pudo leer la imagen. Prueba con un archivo PNG, JPEG o WebP válido.');});
      const scale=Math.min(1,900/Math.max(bitmap.width,bitmap.height));
      const canvas=create('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
      canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
      const src=canvas.toDataURL('image/webp',.72);
      if(src.length>360000||!imageData(src))throw Error('La imagen sigue siendo muy pesada. Usa una imagen más pequeña.');
      if(s.proto!==p||s.v2||!root.isConnected)throw Error('El borrador cambió mientras se cargaba la imagen.');
      write({...media(),src});touch();drawPreview();renderEditor();
      notice('Imagen conceptual comprimida para guardar y exportar. Añade su texto alternativo.');
    } catch(error){notice(error.message);}
  };
}
function rowsEditor(root,key) {
  const p=s.proto,array=p[key],isItem=key==='items';
  const group=create('div');group.append(create('h3',labels[key]));root.append(group);
  const append=()=>{drawPreview();renderEditor();$('add_'+key).focus();};
  array.forEach((row,i)=>{
    const box=create('fieldset');box.className='row-editor';box.append(create('legend',(isItem?'Tarjeta o paso ':'Control ')+(i+1)));group.append(box);
    const field=(prop,title,limit)=>control(box,{id:key+'_'+i+'_'+prop,title,limit,value:Array.isArray(row[prop])?row[prop].join('\n'):row[prop],
      hint:prop==='opciones'?'Una opción por línea, hasta seis; cada opción de hasta 60 caracteres.':'Hasta '+limit+' caracteres.',
      set:v=>{row[prop]=prop==='opciones'?(v===''?[]:v.split('\n')):v;touch();drawPreview();}});
    if(isItem) {
      field('titulo','Título',60);field('detalle','Descripción',240);
      if(['catalogo','configurador','explorador'].includes(p.plantilla))images(box,i);
    } else {field('etiqueta','Etiqueta',60);field('opciones','Opciones',0);}
    action(box,'Quitar '+(isItem?'tarjeta o paso':'control'),()=>{
      array.splice(i,1);if(isItem)p.imagenes.splice(i,1);touch();append();
    });
  });
  const addButton=action(group,'Añadir '+(isItem?'tarjeta o paso':'control'),()=>{
    array.push(isItem?{titulo:'',detalle:''}:{etiqueta:'',opciones:[]});touch();append();
  });
  addButton.id='add_'+key;addButton.disabled=array.length>=(isItem?6:4);
}
function renderEditor() {
  const root=$('protoFields');root.replaceChildren();
  if(s.v2){root.append(create('p','V2 está guardada para conservar la comparación y su evidencia.'));return;}
  protoField(root,'plantilla');
  for(const key of activeKeys(s.proto)) {
    if(key==='nombre'&&s.v1)continue;
    if(key==='items'||key==='controles')rowsEditor(root,key);
    else protoField(root,key);
  }
  const box=create('fieldset');box.className='row-editor';box.append(create('legend','Imagen conceptual'));root.append(box);
  box.append(create('p','Opcional. Usa el prompt en una herramienta autorizada, sin datos personales. Studio admite PNG, JPEG y WebP.'));
  const prompt=create('textarea');prompt.id='imagePrompt';prompt.readOnly=true;prompt.rows=4;prompt.hidden=true;
  prompt.setAttribute('aria-label','Prompt de imagen');
  const status=create('p');status.setAttribute('role','status');status.hidden=true;
  action(box,'Copiar prompt de imagen',()=>{
    prompt.hidden=false;selectPrompt.hidden=false;
    prompt.value='Ilustra conceptualmente '+(s.proto.nombre||s.solucion||'la idea del equipo')+' para '+(s.usuario||'el público descrito')+'. '+(s.proto.items.length?'Muestra estas variantes o partes: '+s.proto.items.map(x=>x.titulo).join(', ')+'. ':'')+'Fondo simple, sin personas identificables, marcas, datos reales ni medidas inventadas. Indica que es un boceto conceptual.';
    copyText(prompt,status,'Prompt de imagen copiado.');
  });
  const selectPrompt=action(box,'Seleccionar todo el prompt',()=>selectText(prompt,status));
  selectPrompt.hidden=true;box.append(prompt,status);
  images(box);
}
function renderEvidence(second=false) {
  const root=$(second?'retestFields':'testFields');root.replaceChildren();
  const suffix=second?'2':'', version=second?s.v2:s.v1;
  if(!version){root.append(create('p','Guarda '+(second?'V2':'V1')+' para registrar esta prueba.'));return;}
  if(second) root.append(create('h3','Registrar la reprueba de V2'));
  for(const note of s.notasSinClasificar.filter(item=>item?.version===(second?'V2':'V1')&&prose(item.texto))) {
    const archived=create('p','Información histórica pendiente de clasificación · '+note.label+'\n'+note.texto);
    archived.className='callout';root.append(archived);
  }
  const blocked=!second&&!!s.v2;
  const select=(key,title,options,hint)=>choice(root,key,title,options,{hint,disabled:blocked,update:()=>renderEvidence(second)});
  select('visitaTipo'+suffix,'Quién realiza la prueba',[['propia','Revisión propia o prueba externa pendiente'],['externa','Equipo visitante de otro colegio']],'En revisión propia no se atribuyen resultados a visitantes.');
  if(s['visitaTipo'+suffix]!=='externa') {
    text(root,'ensayo'+suffix,{title:'Notas de revisión propia',hint:'Anota qué revisó tu equipo. Es opcional.',disabled:blocked});
    return;
  }
  const resultKey=second?'reprueba':'resultadoPrueba';
  select(resultKey,'Resultado observado',Object.entries(results),'Elige el resultado de la prueba, sin deducirlo de los clics.');
  if(s[resultKey]==='no realizada')return;
  select('visitante'+suffix,'Código de equipo visitante',[['','Selecciona'],...teams.filter(x=>x!==s.equipo).map(x=>[x,x])],'Usa el código del equipo, sin nombres.');
  select('colegio'+suffix,'¿El mentor confirmó otro colegio?',[['pendiente','Pendiente'],['si','Sí'],['no','No']]);
  const entries=[[second?'hechoReprueba':'observacion','Hecho observado','Describe lo que ocurrió, sin interpretar.'],['sugerencia'+suffix,'Sugerencia del visitante','Registra solo lo que indicó.'],['tiempo'+suffix,'Tiempo observado','Inclúyelo si el criterio requiere medirlo.'],['ayuda'+suffix,'Ayuda observada','Anota qué ayuda recibió, si ocurrió.'],['explicacion'+suffix,'Explicación observada','Anota lo que la persona explicó con sus palabras.']];
  entries.forEach(([key,title,hint])=>text(root,key,{title,hint,disabled:blocked}));
}
function renderImprovement() {
  const root=$('improveFields');root.replaceChildren();
  const observed=s.visitaTipo==='externa'&&s.resultadoPrueba!=='no realizada';
  $('improveEvidence').textContent=[
    'Resultado · '+(observed?evidenceSummary(s):'Sin prueba externa registrada. El cambio parte de una revisión propia.'),
    observed&&s.observacion?'Hecho registrado · '+s.observacion:'',
    observed&&s.sugerencia?'Sugerencia registrada en Prueba · '+s.sugerencia:'',
    s.ensayo?'Notas de revisión propia · '+s.ensayo:'',
    'Tarea original · '+(s.v1?.tarea||s.tarea||'Pendiente'),
    'Limitaciones · '+(s.v1?.proto.limite||s.proto.limite||'Pendientes')
  ].filter(Boolean).join('\n');
  choice(root,'motivo','Origen del cambio',[['revision propia','Revisión propia (sin atribuir a usuarios)'],['prueba externa','Prueba externa registrada']],{disabled:!!s.v2});
  const categories=['Hacer más claras las instrucciones','Mejorar la presentación visual','Agregar o modificar una opción',
    'Mejorar la interacción','Aclarar el resultado de una acción','Otro cambio'];
  const category=control(root,{id:'improveCategory',title:'¿Qué quieren mejorar?',value:'',options:[['','Elijan una ayuda opcional'],...categories.map(x=>[x,x])],disabled:!!s.v2,set:()=>{}});
  const prepare=action(root,'Preparar una propuesta editable',()=>{
    if(!category.value){notice('Elijan qué quieren mejorar y luego revisen el cambio propuesto.');category.focus();return;}
    if(hasText(s.cambio)&&!confirm('¿Reemplazar el texto del cambio con la propuesta editable?'))return;
    const evidence=s.motivo==='prueba externa'&&observed?[s.observacion,s.sugerencia].filter(hasText).join(' / '):s.ensayo;
    const field=$('f_cambio');
    field.value=category.value+'.'+(hasText(evidence)?' Punto de partida: '+evidence:'');
    field.dispatchEvent(new Event('input'));field.focus();
  });
  prepare.disabled=!!s.v2;
  text(root,'cambio',{title:'Cambio elegido por el equipo',disabled:!!s.v2});
}
function renderPage() {
  for(const button of document.querySelectorAll('[data-visit]'))button.disabled=!s[button.dataset.visit];
  if(page==='idea'){
    const root=$('ideaFields');root.replaceChildren();
    choice(root,'equipo','Código de equipo',teams.map(x=>[x,x]),{disabled:!!s.v1});
    choice(root,'arista','Arista oficial',sides.map(x=>[x,x]),{disabled:!!s.v1});
    control(root,{id:'f_nombre',title:'Nombre del emprendimiento',value:s.proto.nombre,disabled:!!s.v1,
      hint:'Elijan un nombre para su proyecto. Puede ser provisional. La decisión corresponde al equipo.',
      limit:limits.nombre,type:'text',set:value=>{s.proto.nombre=value;touch();}});
    ['problema','usuario','solucion','hallazgo'].forEach(k=>text(root,k,{disabled:!!s.v1}));
    $('documentCorrection').hidden=!(s.migracion&&s.v1);
  }
  if(page==='diseno'){
    const root=$('designFields');root.replaceChildren();
    choice(root,'ruta','Ruta conceptual',[['','Pendiente o pedir propuesta a la IA'],...Object.entries(routes)],{disabled:!!s.v1,hint:'Describe el tipo de solución. La plantilla decide cómo se representa y se prueba.'});
    designs.slice(1).forEach(k=>text(root,k,{disabled:!!s.v1}));
    $('diseno').querySelector('[data-task]').disabled=!!s.v1;
  }
  if(page==='constructor'){
    $('constructorTitle').textContent=s.v1?'Revisa tu prototipo V2':'Revisa tu prototipo V1';
    $('constructorTime').textContent=s.v1?'Mejora · dentro de los 10 min de mejora y entrega':'Construcción · dentro de los 25 min';
    $('constructorGuide').textContent=s.v1?'V1 se conserva. Comprueben la misma tarea en la versión mejorada antes de comparar.':'El equipo comprueba la tarea en la vista previa. Revisen si los controles permiten observar el criterio de Diseño.';
    $('saveVersion').textContent=s.v1?'Guardar V2 y comparar':'Guardar V1 y continuar a la prueba';
    $('saveVersion').hidden=$('verified').parentElement.hidden=!!s.v2;
    $('verified').checked=false;$('customize').open=false;
    drawPreview();renderEditor();
  }
  if(page==='prueba'){
    $('testTask').textContent=s.v1?'Tarea neutral · '+s.v1.tarea+'\nCriterio para el equipo que observa · '+s.v1.criterio:'V1 está pendiente.';
    renderEvidence();
  }
  if(page==='mejora'){
    renderImprovement();
    $('mejora').querySelector('[data-task]').disabled=!!s.v2;
    const delta=changesBetween(s.v1,s.v2);
    $('delta').textContent=delta.length?'Cambios guardados · '+delta.map(change=>change.label).join(', '):'La comparación se completa al guardar V2.';
    const visible=delta.filter(change=>own(labels,change.key));
    if(visible.length) {
      const details=create('details');
      details.append(create('summary','Ver textos y controles que cambiaron'));
      for(const change of visible) {
        const line=create('p',change.label+'\nV1 · '+displayValue(change.key,change.before)+'\nV2 · '+displayValue(change.key,change.after));
        details.append(line);
      }
      $('delta').append(details);
    }
    $('comparison').replaceChildren();
    for(const [key,version] of [['v1',s.v1],['v2',s.v2]]){
      const card=create('div');card.append(create('h3',key.toUpperCase()+(version?' guardada':' pendiente')));$('comparison').append(card);
      if(version){const view=create('div');card.append(view);renderPrototype(view,effective(version.proto));}
    }
    renderEvidence(true);
  }
  if(page==='entrega'){
    const root=$('financeFields');root.replaceChildren();
    const locked=['recursos','pagador'].filter(key=>s.v1&&s.migracion?.descriptivos?.includes(key));
    for(const key of ['recursos','pagador'])text(root,key,{onEdit:updateDelivery,disabled:locked.includes(key)});
    $('financeCorrection').hidden=!locked.length;
    updateDelivery();
  }
}
function updateDelivery(){
  const names=[...(s.v1?[deliverableNames.v1]:[]),...(s.v2?[deliverableNames.v2]:[]),deliverableNames.report,deliverableNames.log,deliverableNames.project,'LEEME.txt'];
  $('delivery').textContent=deliveryState(s)+'\n'+reportStatus(s).join('\n')+'\n\nSe incluyen:\n'+names.join('\n');
  $('openFinal').disabled=!s.v2;
  $('individual').replaceChildren();
  for(const name of names.filter(n=>n!=='LEEME.txt')) action($('individual'),name,()=>saveFile(name,exportFiles(s)[name],name.endsWith('.html')?'text/html;charset=utf-8':undefined));
}
function snapshot() {
  return {...Object.fromEntries(designs.map(k=>[k,s[k]])),proto:clone(effective(s.proto))};
}
function saveVersion() {
  if(s.v2)return;
  if(!ideaReady()||!designReady())return notice('Completa Idea y las decisiones de Diseño antes de guardar.');
  const problem=prototypeProblem(s.proto);if(problem){$('customize').open=true;return notice(problem);}
  if(!$('verified').checked)return notice('Prueba la tarea y marca la comprobación del equipo antes de guardar.');
  if(s.v1){
    if(!hasText(s.cambio))return notice('Describe el cambio concreto en Mejora.');
    if(s.motivo==='prueba externa'&&!evidenceReady(s))return notice('Completa la evidencia externa o elige Revisión propia.');
    if(meaningful(s.proto)===meaningful(s.v1.proto))return notice('V2 debe cambiar una característica efectiva del prototipo.');
    s.v2=normalizeSnapshot(snapshot());touch();
    if(s.mejoraManual||!s.log.some(entry=>entry.action==='mejorar'&&entry.response))
      s.log.push({action:'mejorar',status:'V2 guardada con mejora manual',cambio:s.cambio});
    s.mejoraManual=false;go('mejora');notice('V2 guardada. Compara y repite la tarea si hay tiempo.');
  } else {
    s.v1=normalizeSnapshot(snapshot());touch();go('prueba');notice('V1 congelada. Guarda una copia de seguridad antes de invitar a otro equipo.');
  }
}
function normalizeSnapshot(version){return {...version,proto:normalizeProto(version.proto)};}
function begin(actionName) {
  if(actionName==='construir'&&!nameReady(s))return notice('Registra en Idea un nombre válido de hasta 60 caracteres antes de pedir la construcción.');
  if(s.pending?.action===actionName){showBridge();return;}
  if(actionName==='construir'&&(!ideaReady()||s.v1))return notice('Completa problema, usuario y solución antes de generar la tarea.');
  if(actionName==='mejorar'&&(!s.v1||s.v2||!hasText(s.cambio)))return notice('Guarda V1 y describe el cambio antes de generar la tarea.');
  if(actionName==='mejorar'&&s.motivo==='prueba externa'&&!evidenceReady(s))return notice('Completa evidencia externa o selecciona Revisión propia.');
  archivePending('Tarea sustituida');
  s.pending=taskFor(s,actionName);s.descargaIniciada=false;persist();renderNavigation();showBridge();
}
function showBridge() {
  const t=s.pending;if(!t)return;
  if(t.action==='construir'&&!nameReady(s)){go('idea');notice('Elijan un nombre antes de reanudar la construcción.');return;}
  invalidate();
  $('bridgeTitle').textContent=t.action==='construir'?'Diseñar y construir con la IA':'Pedir un cambio a la IA';
  $('packet').value=t.text;$('reply').value=t.raw;$('toolName').value=t.tool;$('sent').value=t.sent;
  $('contextWarning').hidden=$('contextConfirm').hidden=!t.shortened;
  $('acceptContext').checked=false;
  $('copyPacket').disabled=$('selectPacket').disabled=!!t.shortened;
  $('bridgeStatus').hidden=true;
  $('manualImprove').hidden=t.action!=='mejorar';
  $('bridge').showModal();
}
function feedback(status,text) {
  status.textContent=text;status.hidden=false;
}
function selectText(field,status) {
  field.focus();field.select();
  feedback(status,'Texto seleccionado. Usa Ctrl+C (o ⌘+C en Mac) para copiarlo.');
}
async function copyText(field,status,success) {
  const text=field.value;
  try {await navigator.clipboard.writeText(text);}
  catch {
    if(!field.getClientRects().length||field.value!==text)return;
    selectText(field,status);
    try {if(!document.execCommand('copy'))throw Error();}
    catch {feedback(status,'No se pudo copiar automáticamente. El texto está seleccionado. Usa Ctrl+C (o ⌘+C en Mac).');return;}
  }
  feedback(status,success);
}
function displayValue(key,value) {
  if(value===undefined||value==='')return 'Sin definir';
  if(key==='ruta')return routes[value]||value;
  if(key==='plantilla')return templates[value]||value;
  if(Array.isArray(value))return value.map(x=>typeof x==='string'?x:x.titulo?x.titulo+' · '+x.detalle:x.etiqueta+' · '+x.opciones.join(', ')).join('\n');
  return String(value);
}
function offerRetry(reasons,validation) {
  $('requestFix').hidden=false;
  $('requestFixButton').onclick=()=>{
    const t=s.pending;
    if(!t)return;
    const task=JSON.parse(t.text.slice(t.text.indexOf('\n')+1));
    const retry={...task,context:{nombre:s.proto.nombre}};
    if(validation) {
      if(!Array.isArray(t.intentos))t.intentos=[];
      if(!t.intentos.some(attempt=>attempt?.original===$('reply').value))
        t.intentos.push({original:$('reply').value,normalizado:validation.normalized,observaciones:reasons});
      persist();
    }
    $('fixText').value='Corrige tu respuesta para EcoLab Studio en esta misma conversación. Tarea '+t.id+', revisión '+t.rev+
      '. Estos son los problemas que debes resolver:\n'+reasons.map(reason=>'– '+reason).join('\n')+
      '\nUsa el contexto previo de esta misma conversación. Conserva los demás cambios válidos, el nombre del equipo y su diseño congelado. Devuelve el objeto JSON completo corregido en un único bloque de código json, sin texto adicional. Misma tarea estructurada y contrato:\n'+JSON.stringify(retry);
    $('fixStatus').hidden=true;$('fixInstructions').hidden=false;$('fixText').focus();
  };
}
function showReplyIssues(validation) {
  const diff=$('diff');
  diff.append(create('h3','Ajusta la propuesta antes de aplicarla'));
  validation.issues.forEach(({key,value,message,edit,omit},index)=>{
    const group=create('div');group.className='callout';diff.append(group);
    group.append(create('p',message));
    let field;
    if(edit) {
      const id='replyRepair_'+index;
      field=control(group,{id,title:'Editar '+labels[key],value:prose(value)?value:'',
        hint:'Máximo '+limits[key]+' caracteres.',set:next=>replyEdits.set(key,next)});
      const counter=create('small');
      const count=()=>counter.textContent=field.value.length+' de '+limits[key]+' caracteres';
      field.addEventListener('input',count);count();group.append(counter);
    }
    if(omit)action(group,edit?'Conservar valor anterior':'Excluir este cambio',event=>{
      replyEdits.set(key,null);
      if(field)field.disabled=true;
      event.currentTarget.disabled=true;
      group.append(create('p','Se conservará el borrador para este campo.'));
    });
  });
  action(diff,'Volver a revisar la propuesta',reviewReply);
  offerRetry(validation.issues.map(issue=>labels[issue.key]+': '+issue.message),validation);
}
function reviewReply() {
  invalidate(false);
  try {
    if(!hasText($('toolName').value))throw Error('Indica qué herramienta produjo esta respuesta.');
    const validation=checkReply(s.pending,s,$('reply').value,replyEdits);
    const diff=$('diff');
    if(validation.issues.length){showReplyIssues(validation);diff.focus();return;}
    diff.append(create('h3','Revisa antes de aplicar'),create('p','Fuente declarada por el chat, sin verificación: '+sourceLabels[validation.object.fuente]));
    for(const change of validation.corrections) {
      diff.append(create('p',change.campo==='nombre'?'La IA propuso otro nombre. Se conserva el elegido por el equipo: '+s.proto.nombre+'.':
        labels[change.campo]+' · '+(change.valor===null?'Se mantiene el valor del borrador.':'Texto editado por el equipo.')));
    }
    for(const [key,[before,after]] of Object.entries(validation.changes)) {
      const card=create('div');card.className='callout';
      card.append(create('strong',labels[key]),create('div','Antes · '+displayValue(key,before)),create('div','Propuesta · '+displayValue(key,after)));diff.append(card);
    }
    if(validation.changed){
      const details=create('details');details.open=true;details.append(create('summary','Formato ajustado para la revisión'),create('h4','Texto original'),
        create('pre',$('reply').value),create('h4','JSON recuperado'),create('pre',validation.normalized));diff.append(details);
    }
    s.pending.normalized=validation.changed||validation.corrections.length?validation.normalized:'';
    approved={...validation,raw:$('reply').value,tool:$('toolName').value};persist();
    $('applyReply').disabled=false;
  } catch(error) {
    if(error.foreignReply&&s.pending){
      s.pending.raw='';s.pending.normalized='';persist();
    }
    $('diff').append(create('p',error.message));
    if(s.pending&&hasText($('toolName').value))offerRetry([error.retry||'Revisa la estructura, identidad y seguridad de la respuesta con el contrato.'],null);
  }
  $('diff').focus();
}
function applyReply() {
  if(!approved||!s.pending||s.pending.rev!==s.revision||approved.raw!==$('reply').value||approved.tool!==$('toolName').value)return;
  const {object,next}=approved;
  for(const key of designs) if(own(object.patch,key))s[key]=object.patch[key];
  if(s.pending.action==='mejorar')s.mejoraManual=false;
  s.proto=next;s.pending.sent='enviada';
  archivePending('Respuesta revisada y aplicada',approved);
  $('bridge').close();touch();go('constructor');notice('Propuesta aplicada al borrador. Prueben los controles antes de guardar.');
}
function visitor(key) {
  const version=s[key];if(!version)return;
  $('visitorTitle').textContent='Modo visitante · '+key.toUpperCase();
  $('visitorTask').textContent='Tu tarea · '+version.tarea;
  renderPrototype($('visitorPreview'),effective(version.proto));
  $('visitor').showModal();
}
function saveProject(){saveFile(s.equipo+'_EcoLab.json',JSON.stringify(s,null,2),'application/json');}
function openCorrection() {
  if(!s.migracion||!s.v1)return;
  const root=$('correctionFields');root.replaceChildren();
  let field;
  function readOriginal(key){field.value=s[key];$('correctionMessage').textContent='';}
  const select=control(root,{id:'correctionKey',title:'Dato que quieres corregir',value:'solucion',
    options:Object.entries(descriptive),set:readOriginal});
  field=control(root,{id:'correctionText',title:'Texto completo corregido',value:s[select.value],
    hint:'Conserva los hechos conocidos. Deja explícitamente pendiente lo que no sabes.',limit:textLimit,set:()=>{}});
  $('correctionMessage').textContent='';
  $('confirmCorrection').onclick=()=>{
    const key=select.value,after=field.value,before=s[key];
    if(!own(descriptive,key)||before===after){$('correctionMessage').textContent='Edita el texto para registrar un cambio.';return;}
    if(!hasText(after)){$('correctionMessage').textContent='Escribe la corrección o indica que el dato está pendiente.';return;}
    s.correcciones.push({campo:key,original:before,corregido:after,revision:s.revision+1,fecha:new Date().toISOString()});
    s[key]=after;touch();$('correctionDialog').close();renderPage();
    notice('Corrección documental registrada. Las versiones y las pruebas originales se conservan.');
  };
  $('correctionDialog').showModal();
}
for(const [key,title] of Object.entries(pageNames)) {
  const button=create('button',title);button.dataset.go=key;button.append(create('small'));$('nav').append(button);
}
const resume=action(document.querySelector('.project .actions'),'Reanudar propuesta IA',showBridge);
resume.id='resumeBridge';
document.addEventListener('click',event=>{
  const button=event.target.closest('button');
  if(!button)return;
  if(button.dataset.go)go(button.dataset.go);
  if(button.dataset.task)begin(button.dataset.task);
  if(button.dataset.visit)visitor(button.dataset.visit);
});
$('downloadAgent').onclick=()=>saveFile('ACTIVAR_ECOLAB.md',JSON.parse($('ecolab-agent').textContent),'text/markdown;charset=utf-8');
$('demo').onclick=()=>{
  const data=normalizeProject(JSON.parse($('ecolab-demo').textContent));
  replaceWith(data,'EcoMochila es una demostración preparada. La prueba y el registro de IA están pendientes.');
};
$('practice').onclick=()=>{
  const demo=JSON.parse($('ecolab-demo').textContent);
  const draft=fresh();
  for(const key of ['problema','usuario','solucion','hallazgo',...designs])draft[key]=demo[key];
  draft.arista=demo.arista;draft.practica=true;draft.proto=normalizeProto(demo.v1.proto);
  replaceWith(draft,'Copia ficticia editable de EcoMochila. Las versiones y evidencias empiezan vacías.');
};
$('saveVersion').onclick=saveVersion;
$('constructorBack').onclick=()=>go(s.v1?'mejora':'diseno');
$('exportDraft').onclick=()=>saveFile(s.equipo+'_borrador.html',prototypeHTML(snapshot()),'text/html;charset=utf-8');
$('exitVisitor').onclick=()=>$('visitor').close();
$('pauseBridge').onclick=()=>$('bridge').close();
$('acceptContext').onchange=()=>$('copyPacket').disabled=$('selectPacket').disabled=!$('acceptContext').checked;
$('copyPacket').onclick=()=>copyText($('packet'),$('bridgeStatus'),'Tarea copiada. Pégala ahora en tu asistente de IA');
$('selectPacket').onclick=()=>selectText($('packet'),$('bridgeStatus'));
$('copyFix').onclick=()=>copyText($('fixText'),$('fixStatus'),'Instrucción copiada. Pégala en la misma conversación.');
$('selectFix').onclick=()=>selectText($('fixText'),$('fixStatus'));
$('sent').onchange=()=>{s.pending.sent=$('sent').value;s.descargaIniciada=false;persist();renderNavigation();};
for(const [id,key] of [['reply','raw'],['toolName','tool']]) $(id).oninput=()=>{
  s.pending[key]=$(id).value;if(key==='raw')s.pending.normalized='';s.descargaIniciada=false;invalidate();persist();
};
$('reviewReply').onclick=reviewReply;$('applyReply').onclick=applyReply;
$('cancelTask').onclick=()=>{archivePending('Tarea descartada');$('bridge').close();persist();renderNavigation();};
$('manualImprove').onclick=()=>{
  archivePending('Tarea descartada; el equipo continuará V2 manualmente');
  s.mejoraManual=true;$('bridge').close();go('constructor');
  $('customize').open=true;notice('Edita el borrador, comprueba el cambio y guarda V2. V1 queda disponible.');
};
$('backup').onclick=$('backupQuick').onclick=$('backupFailure').onclick=$('backupRecovered').onclick=saveProject;
$('backupBefore').onclick=()=>{saveProject();feedback($('replaceStatus'),'Descarga del respaldo iniciada.');};
$('continueProject').onclick=()=>go(resumeStage(s));
$('documentCorrection').onclick=openCorrection;
$('financeCorrection').onclick=openCorrection;
$('cancelCorrection').onclick=()=>$('correctionDialog').close();
$('openLatest').onclick=()=>{
  if(confirm('Cierra las demás pestañas de Studio. Si quieres conservar este borrador, cancela y descarga primero el JSON. ¿Abrir la copia guardada?'))location.reload();
};
$('newProject').onclick=$('ownProject').onclick=()=>replaceWith(fresh(),'Proyecto nuevo listo.');
$('replaceConfirm').onclick=()=>{
  const replace=replacement;replacement=null;
  $('replaceDialog').close();replace?.();
};
$('replaceCancel').onclick=()=>{replacement=null;$('replaceDialog').close();};
$('replaceDialog').oncancel=()=>{replacement=null;};
$('recoverRaw').onclick=()=>{
  let raw=recovery;
  try {raw=raw||localStorage.getItem('ecolab5_recovery');}catch{ /* Puede usarse la copia en memoria. */ }
  if(raw)saveFile('ecolab_recuperacion.json',raw,'application/json');else notice('Aún no hay una copia de recuperación anterior.');
};
$('recoverMigration').onclick=()=>{
  if(!migrationSource)return;
  saveFile('ecolab_original.json',migrationSource,'application/json');
  if(migrationBlocked){migrationBlocked=false;persist();}
};
$('restore').onchange=async()=>{
  const file=$('restore').files[0];if(!file)return;
  try {
    if(file.size>24000000)throw Error('El proyecto supera 24 MB.');
    const raw=await file.text();
    const {next,legacy}=openProject(raw);
    replaceWith(next,'Proyecto recuperado.',legacy?raw:null);
  } catch(error){notice(error.message);}
  finally{$('restore').value='';}
};
$('exportBundle').onclick=()=>{
  const previous=s.descargaIniciada;
  try{
    s.descargaIniciada=true;
    saveFile(s.equipo+'_'+safeName(s.proto.nombre)+'.zip',zipFiles(exportFiles(s)));
    persist();updateDelivery();renderNavigation();
  } catch {
    s.descargaIniciada=previous;
    notice('No se pudo generar el ZIP. Guarda una copia de seguridad y usa las descargas individuales.');
  }
};
$('openFinal').onclick=()=>{if(s.v2)previewFile(prototypeHTML(s.v2));};
$('openReport').onclick=()=>previewFile(reportHTML(s));
control($('extraFields'),{id:'extraTool',title:'Herramienta o aporte propio',value:'',set:()=>{}});
control($('extraFields'),{id:'extraPrompt',title:'Instrucción literal',value:'',set:()=>{}});
control($('extraFields'),{id:'extraStatus',title:'Estado declarado',value:'enviada',options:[['enviada','Enviada'],['no enviada','No enviada'],['texto propio','Texto propio']],set:()=>{}});
$('extraSave').onclick=()=>{
  if(!$('extraTool').value.trim()||!$('extraPrompt').value.trim())return notice('Escribe la herramienta y la instrucción.');
  s.log.push({action:'otra instrucción',status:$('extraStatus').value,tool:$('extraTool').value,prompt:$('extraPrompt').value});
  $('extraTool').value=$('extraPrompt').value='';s.descargaIniciada=false;persist();updateDelivery();renderNavigation();notice('Instrucción registrada.');
};
$('timer').onclick=()=>{
  if(s.inicioReloj&&!confirm('¿Reiniciar el reloj del taller?'))return;
  s.inicioReloj=Date.now();persist();renderClock();
};
function renderClock() {
  $('timer').textContent=s.inicioReloj?'Reiniciar reloj':'Iniciar reloj';
  if(!s.inicioReloj){$('clock').textContent='25 / 10 / 10 min';return;}
  const elapsed=Math.max(0,Math.floor((Date.now()-s.inicioReloj)/1000)),end=elapsed<1500?1500:elapsed<2100?2100:2700;
  const left=Math.max(0,end-elapsed);
  $('clock').textContent=(elapsed<1500?'Construir':elapsed<2100?'Probar':elapsed<2700?'Mejorar':'Fin')+' · '+Math.floor(left/60)+':'+String(left%60).padStart(2,'0');
}
setInterval(renderClock,500);
let startup='';
try {
  const raw=storage.read();
  migrationSource=localStorage.getItem('ecolab5_migration')||'';
  if(raw) {
    try {
      const {next,legacy}=openProject(raw);s=next;
      if(legacy)migrationBlocked=!storeMigration(raw);
      showMigration();storageStatus(migrationBlocked?'original':'guardado');showRestored();
    }
    catch(error){recover(raw);startup='El navegador conserva una copia del proyecto previo para recuperación. '+error.message;}
  } else $('storage').textContent='El guardado automático empieza al trabajar.';
} catch{storageStatus('fallo');}
go('inicio',false,false);renderClock();if(startup)notice(startup);
