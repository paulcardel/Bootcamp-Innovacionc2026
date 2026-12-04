'use strict';
const banned = new Set(['__proto__','constructor','prototype']);
function strictJSON(text) {
  let value;
  try { value=JSON.parse(text); } catch { throw Error('El JSON está incompleto o tiene una sintaxis inválida.'); }
  const tokens=/"(?:\\[\s\S]|[^"\\])*"|[{}\[\]:,]|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null/g;
  let token;
  const next=()=>{token=tokens.exec(text)?.[0];};
  function walk(depth) {
    if (depth>64) throw Error('El JSON tiene demasiados niveles.');
    if (token==='{') {
      const keys=new Set();
      next();
      while(token!=='}') {
        const key=JSON.parse(token);
        if (banned.has(key)) throw Error('El JSON contiene una clave peligrosa.');
        if (keys.has(key)) throw Error('El JSON contiene una clave duplicada: '+key+'.');
        keys.add(key);
        next(); next(); walk(depth+1);
        if(token===',') next();
      }
    } else if(token==='[') {
      next();
      while(token!==']') { walk(depth+1); if(token===',') next(); }
    }
    next();
  }
  next(); walk(0);
  return value;
}
function repairWhitespace(text) {
  let out='', quoted=false, escaped=false;
  for(let i=0;i<text.length;i++) {
    const c=text[i];
    if(quoted) {
      out+=c;
      if(escaped) escaped=false;
      else if(c==='\\') escaped=true;
      else if(c==='"') quoted=false;
      continue;
    }
    if(c==='"') quoted=true;
    const space=c==='&' && /^(?:&nbsp;|&#0*(?:9|10|13|32|160);|&#x0*(?:9|a|d|20|a0);)/i.exec(text.slice(i));
    if(space) { out+=' '; i+=space[0].length-1; continue; }
    const continuation=c==='\\' && /^\\[ \t]*(?=\r?\n|$)/.exec(text.slice(i));
    if(continuation) { i+=continuation[0].length-1; continue; }
    out+=c==='\u00a0'?' ':c;
  }
  return out;
}
function countObjectRoots(text) {
  let depth=0,count=0;
  for(const match of text.matchAll(/"(?:\\[\s\S]|[^"\\])*"|[{}\[\]]/g)) {
    const token=match[0];
    if(token==='{' && depth===0)count++;
    if(token==='{'||token==='[')depth++;
    if(token==='}'||token===']')depth--;
  }
  return count;
}
function unwrapProse(text) {
  const start=text.indexOf('{');
  const end=text.lastIndexOf('}');
  if(start<0||end<=start)return text;
  const surrounding=[text.slice(0,start),text.slice(end+1)].map(part=>part.trim()).filter(Boolean);
  if(!surrounding.length)return text;
  const safe=surrounding.every(part=>/\p{L}/u.test(part) && !/[{}\[\]<>`\\]/.test(part) &&
    !/^(?:true|false|null)$|^(?:export|import|const|let|var|return|function)\b|^\/\//i.test(part));
  if(!safe)throw Error('Hay contenido ambiguo alrededor del JSON. Copia solo el objeto o el bloque de código.');
  return text.slice(start,end+1);
}
function parseReply(raw) {
  if (raw.length>64000) throw Error('Respuesta demasiado extensa.');
  const text=raw.replace(/^\uFEFF/,'').trim();
  const initial=()=>strictJSON(text);
  let error;
  try { return {object:initial(),normalized:text,changed:raw.startsWith('\uFEFF')}; }
  catch(e) { if(!e.message.includes('sintaxis')) throw e; error=e; }
  const fence=String.fromCharCode(96).repeat(3);
  let candidate=text;
  const fences=[...text.matchAll(new RegExp('^[ \\t]{0,3}'+fence+'([^\r\n]*)','gm'))];
  if(fences.length) {
    if(fences.length!==2 || /[{}]/.test(text.slice(0,fences[0].index)+text.slice(fences[1].index+fences[1][0].length))) throw Error('Hay varios bloques u objetos candidatos, o un cierre incompleto.');
    if(!/^(?:json)?[ \t]*$/i.test(fences[0][1]) || fences[1][1].trim()) throw Error('Usa un bloque delimitado con lenguaje json.');
    candidate=text.slice(fences[0].index+fences[0][0].length,fences[1].index).trim();
  }
  if(countObjectRoots(candidate)>1) throw Error('Hay varios objetos JSON candidatos.');
  try { return {object:strictJSON(candidate), normalized:candidate, changed:true}; }
  catch(e) { if(!e.message.includes('sintaxis')) throw e; error=e; }
  let normalized=repairWhitespace(candidate).trim();
  if(normalized!==candidate) {
    try { return {object:strictJSON(normalized),normalized,changed:true}; }
    catch(e) {if(!e.message.includes('sintaxis')) throw e; error=e;}
  }
  if(!fences.length) {
    const objectText=unwrapProse(normalized);
    if(objectText!==normalized)return {object:strictJSON(objectText),normalized:objectText,changed:true};
  }
  throw error;
}
const withoutMedia = p => effective(p,false);
const bridgeKeys = action => action==='construir'?[...patchKeys,...designs]:patchKeys;
function clipped(value) {
  if(prose(value)) {
    const characters=Array.from(value);
    return characters.length>1600 ? characters.slice(0,1600).join('')+' […]' : value;
  }
  if(Array.isArray(value)) return value.map(clipped);
  if(record(value)) return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,clipped(v)]));
  return value;
}
function taskFor(project,action) {
  const bytes=crypto.getRandomValues(new Uint8Array(16));
  const id=Array.from(bytes,v=>v.toString(16).padStart(2,'0')).join('');
  const modulo=CONFIG.knowledgeBase+'core/'+action+'.txt';
  const constructing=action==='construir';
  const keys=bridgeKeys(action);
  const nombre=project.proto.nombre;
  const {problema, usuario, solucion, hallazgo, ruta, hipotesis, tarea, criterio}=project;
  const v1=project.v1 && withoutMedia(project.v1.proto);
  const context=constructing ? {nombre,problema,usuario,solucion,hallazgo,ruta,hipotesis,tarea,criterio} : {
    nombre,ruta,hipotesis,tarea,criterio,v1,cambio:project.cambio,motivo:project.motivo,
    evidencia:project.motivo==='prueba externa'?{observacion:project.observacion,sugerencia:project.sugerencia,resultado:project.resultadoPrueba}:project.ensayo,
    cambios_borrador:Object.fromEntries(Object.entries(withoutMedia(project.proto)).filter(([k,v])=>JSON.stringify(v)!==JSON.stringify(v1[k])))
  };
  const data=clipped(context);
  const contract={
    respuesta:{request_id:id,revision:project.revision,fuente:'modulo_no_accesible',patch:{accion:'Ejemplo de acción'}},
    fuentes:['modulo_leido','modulo_no_accesible'],
    campos:keys, limites:Object.fromEntries(Object.entries(limits).filter(([key])=>keys.includes(key))), especificacion:{
      plantillas:templateFields, camposComunes:sharedKeys.filter(key=>key!=='nombre'), rutas:Object.keys(routes), modos:['simple','doble'], paletas:['bosque','oceano','arcilla'],
      items:[{titulo:'1–60 caracteres',detalle:'1–240 caracteres'}], controles:[{etiqueta:'1–60 caracteres',opciones:['1–6 opciones, hasta 60 caracteres cada una']}],
      cantidades:'Hasta 6 items y hasta 4 controles; configurador: 2–4 controles; reserva: exactamente 2 (tipo y horario); proceso: al menos 2 pasos. Clásico: 3 pasos de hasta 120 caracteres, 1–6 opciones, respuestas vacías o una por opción. Solo en doble incluye segunda_accion y segundo_resultado.',
      calculadora:'Usa una cantidad 0–1000 por un factor fijo 0–1000; unidad y supuestos explícitos. Sin estimaciones de precios o impacto.'
    },
    pauta:constructing?'Propón ruta y diseño si faltan. Vincula la tarea neutral y criterio a controles que sí existan. Conserva el nombre del equipo. Incluye valor, límite, acción y confirmación; configura una plantilla. Respeta los límites y revisa el JSON.':'Devuelve cambios mínimos. Conserva el nombre y el diseño de prueba congelado. Respeta los límites y los cambios del borrador. Mantén coherentes los controles y sus mensajes. Si no hubo prueba externa, trata el cambio como revisión propia. Revisa el JSON antes de responder.'
  };
  const text='ECOLAB BRIDGE 5.1 · capacidades Studio 5.3. '+RULES.format+' '+RULES.safety+' '+RULES.remote+'\n'+JSON.stringify({request_id:id,revision:project.revision,action,modulo,context:data,contrato:contract});
  return {id,action,rev:project.revision,text,modulo,shortened:JSON.stringify(data)!==JSON.stringify(context),raw:'',tool:'',sent:'sin confirmar'};
}
function fieldIssue(key,value,required) {
  const title=labels[key];
  if(own(limits,key)) {
    if(!prose(value))return title+' debe ser texto.';
    if(required&&!hasText(value))return title+' está vacío. Escribe un texto.';
    if(value.length>limits[key])return title+' tiene '+value.length+' caracteres. El máximo es '+limits[key]+'. Acorta el texto.';
  }
  if(key==='factor'&&typeof value!=='number')return title+' debe ser un número.';
  if(['pasos','opciones','respuestas','items','controles'].includes(key)&&!Array.isArray(value))return title+' debe ser una lista.';
  if(['ruta','plantilla','modo','paleta'].includes(key)&&!prose(value))return title+' debe ser texto.';
  return valueValid(key,value)?'':title+' no cumple el tipo, las opciones o los límites del contrato.';
}
function safePatch(value) {
  if(prose(value))return cleanText(value);
  if(Array.isArray(value))return value.every(safePatch);
  if(record(value))return Object.values(value).every(safePatch);
  return true;
}
function replyError(message,retry=message) {
  const error=Error(message);error.retry=retry;return error;
}
function checkReply(pending,project,raw,edits=new Map()) {
  if(!pending || pending.rev!==project.revision) throw replyError('Revisión obsoleta. Genera la tarea de la versión vigente.');
  let parsed;
  try {parsed=parseReply(raw);}
  catch(error) {
    error.retry='Estructura inválida: devuelve un único objeto JSON completo, sin claves duplicadas ni peligrosas.';
    throw error;
  }
  const {object:o}=parsed;
  if(!record(o)||Object.keys(o).sort().join()!=='fuente,patch,request_id,revision') throw replyError('Estructura inválida. Usa exactamente request_id, revision, fuente y patch.');
  if(o.request_id!==pending.id||o.revision!==pending.rev) {
    const error=replyError(o.request_id!==pending.id?'Identificador incorrecto: la respuesta es de otra tarea.':'La revisión de otra tarea está obsoleta. Usa la revisión vigente.');
    error.foreignReply=true;
    throw error;
  }
  if(!(pending.modulo?['modulo_leido','modulo_no_accesible']:['contrato_local']).includes(o.fuente)) throw replyError('Fuente incompatible con la tarea. Usa una fuente permitida por el contrato.');
  if(!record(o.patch)||!Object.keys(o.patch).length) throw replyError('Estructura inválida: patch debe ser un objeto con campos.');
  const permitted=bridgeKeys(pending.action), patch={}, corrections=[], issues=[];
  for(const [key,original] of Object.entries(o.patch)) {
    if(key!=='nombre'&&!permitted.includes(key)) throw replyError('Campo no permitido en esta tarea: '+(own(labels,key)?labels[key]:'campo desconocido')+'. Incluye solo campos autorizados.');
    if(!safePatch(original))throw replyError('Contenido no permitido en «'+labels[key]+'». Pide una respuesta sin código, HTML ni enlaces.');
    if(key==='nombre'){
      if(!prose(original))throw replyError('El nombre tiene un tipo incorrecto. La IA debe omitir el campo nombre.');
      if(original!==project.proto.nombre) corrections.push({campo:key,accion:'conservar nombre del equipo',original,valor:project.proto.nombre});
      continue;
    }
    if(edits.has(key)) {
      const value=edits.get(key);
      if(value!==null&&!safePatch(value))throw replyError('Contenido no permitido en «'+labels[key]+'». Quita código, HTML y enlaces.');
      if(value!==null)patch[key]=value;
      corrections.push({campo:key,accion:value===null?'excluir propuesta':'editar texto',original,valor:value});
    } else patch[key]=original;
  }
  const next=clone(project.proto);
  for(const [key,value] of Object.entries(patch)) {
    if(!designs.includes(key)&&!fieldIssue(key,value,false))next[key]=value;
  }
  if(next.modo==='simple'){next.segunda_accion='';next.segundo_resultado='';}
  const active=activeKeys(next), required=requiredPrototypeText(next);
  for(const [key,value] of Object.entries(patch)) {
    if(key!=='plantilla'&&!designs.includes(key)&&!active.includes(key)) {
      issues.push({key,value,message:labels[key]+' no se usa en la plantilla o modalidad elegida.',omit:true});
      continue;
    }
    const message=fieldIssue(key,value,required.includes(key)||designs.slice(1).includes(key));
    if(message) {
      const previous=designs.includes(key)?project[key]:project.proto[key];
      issues.push({key,value,message,edit:own(limits,key),omit:!fieldIssue(key,previous,required.includes(key)||designs.slice(1).includes(key))});
    }
  }
  if(issues.length)return {...parsed,issues,corrections};
  if(patch.items)next.imagenes=next.items.map(item=>project.proto.imagenes[project.proto.items.findIndex(old=>old.titulo===item.titulo)]||null);
  const incompatible=(key,message)=>issues.push({key,value:patch[key],message,omit:own(patch,key)});
  if(next.plantilla==='clasico'&&next.respuestas.length&&next.respuestas.length!==next.opciones.length)
    incompatible(own(patch,'respuestas')?'respuestas':'opciones','Inconsistencia: debe haber una respuesta por opción o ninguna respuesta individual.');
  if(next.plantilla==='configurador'&&next.controles.length<2||next.plantilla==='reserva'&&next.controles.length!==2)
    incompatible(own(patch,'controles')?'controles':'plantilla','Inconsistencia en la cantidad de controles. Configurador requiere de 2 a 4; reserva, exactamente 2.');
  if(next.plantilla==='proceso'&&next.items.length<2)
    incompatible(own(patch,'items')?'items':'plantilla','Inconsistencia en la cantidad de pasos. El proceso requiere al menos 2.');
  if(project.v1) {
    const missing=required.find(key=>!hasText(next[key]));
    if(missing)incompatible(own(patch,'modo')?'modo':'plantilla',labels[missing]+' está vacío y es obligatorio para esta mejora.');
    for(const key of active) {
      if(key===missing||own(patch,key)||issues.some(issue=>issue.key===key))continue;
      if(!valueValid(key,next[key]))issues.push({key,message:labels[key]+' ya era inválido en el borrador. Corrígelo en el constructor o pide que la IA lo incluya en la propuesta.'});
    }
  }
  if(issues.length)return {...parsed,issues,corrections};
  const old=withoutMedia(project.proto), proposed=withoutMedia(next);
  const changes={};
  const touched=new Set([...Object.keys(patch),...Object.keys(old),...Object.keys(proposed)]);
  const comparable=value=>JSON.stringify(value,(_,v)=>prose(v)?v.trim().replace(/\s+/g,' '):v);
  for(const key of touched) {
    const before=designs.includes(key)?project[key]:old[key];
    const after=designs.includes(key)?patch[key]:proposed[key];
    if(comparable(before)!==comparable(after))changes[key]=[before,after];
  }
  if(!Object.keys(changes).length) {
    const suffix=corrections.some(change=>change.campo==='nombre')?' Se conserva el nombre elegido por el equipo.':'';
    throw replyError('La propuesta no contiene cambios efectivos.'+suffix);
  }
  return {...parsed,object:{...o,patch},issues,corrections,changes,next};
}
