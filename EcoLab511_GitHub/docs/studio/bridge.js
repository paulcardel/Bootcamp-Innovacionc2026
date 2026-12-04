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
  const keys=constructing ? [...patchKeys,...designs] : patchKeys;
  const {problema, usuario, solucion, hallazgo, ruta, hipotesis, tarea, criterio}=project;
  const v1=project.v1 && withoutMedia(project.v1.proto);
  const context=constructing ? {problema,usuario,solucion,hallazgo,ruta,hipotesis,tarea,criterio} : {
    ruta,hipotesis,tarea,criterio,v1,cambio:project.cambio,motivo:project.motivo,
    evidencia:project.motivo==='prueba externa'?{observacion:project.observacion,sugerencia:project.sugerencia,resultado:project.resultadoPrueba}:project.ensayo,
    cambios_borrador:Object.fromEntries(Object.entries(withoutMedia(project.proto)).filter(([k,v])=>JSON.stringify(v)!==JSON.stringify(v1[k])))
  };
  const data=clipped(context);
  const contract={
    respuesta:{request_id:id,revision:project.revision,fuente:'modulo_no_accesible',patch:{accion:'Ejemplo de acción'}},
    fuentes:['modulo_leido','modulo_no_accesible'],
    campos:keys, limites:limits, especificacion:{
      plantillas:templateFields, camposComunes:sharedKeys, rutas:Object.keys(routes), modos:['simple','doble'], paletas:['bosque','oceano','arcilla'],
      items:[{titulo:'1–60 caracteres',detalle:'1–240 caracteres'}], controles:[{etiqueta:'1–60 caracteres',opciones:['1–6 opciones, hasta 60 caracteres cada una']}],
      cantidades:'Hasta 6 items y hasta 4 controles; configurador: 2–4 controles; reserva: exactamente 2 (tipo y horario); proceso: al menos 2 pasos. Clásico: 3 pasos de hasta 120 caracteres, 1–6 opciones, respuestas vacías o una por opción. Solo en doble incluye segunda_accion y segundo_resultado.',
      calculadora:'Usa una cantidad 0–1000 por un factor fijo 0–1000; unidad y supuestos explícitos. Sin estimaciones de precios o impacto.'
    },
    pauta:constructing?'Propón ruta y diseño si faltan. Vincula la tarea neutral y criterio a controles que sí existan. Incluye nombre, valor, límite, acción y confirmación; configura los campos de una sola plantilla.':'Devuelve cambios mínimos y deja intacto el diseño congelado. Conserva la funcionalidad y respeta cambios de borrador. Si no hubo prueba externa, trata la decisión como revisión propia.'
  };
  const text='ECOLAB BRIDGE 5.1 · capacidades Studio 5.3. '+RULES.format+' '+RULES.safety+' '+RULES.remote+'\n'+JSON.stringify({request_id:id,revision:project.revision,action,modulo,context:data,contrato:contract});
  return {id,action,rev:project.revision,text,modulo,shortened:JSON.stringify(data)!==JSON.stringify(context),raw:'',tool:'',sent:'sin confirmar'};
}
function checkReply(pending,project,raw) {
  if(!pending || pending.rev!==project.revision) throw Error('La tarea ya no corresponde a esta revisión.');
  const parsed=parseReply(raw);
  const {object:o}=parsed;
  if(!record(o)||Object.keys(o).sort().join()!=='fuente,patch,request_id,revision') throw Error('La respuesta debe contener identificador, revisión, fuente y propuesta.');
  if(o.request_id!==pending.id||o.revision!==pending.rev) {
    const error=Error('Identificador o revisión de otra tarea. Pega la respuesta de la tarea vigente.');
    error.foreignReply=true;
    throw error;
  }
  if(!(pending.modulo?['modulo_leido','modulo_no_accesible']:['contrato_local']).includes(o.fuente)) throw Error('Fuente incompatible con la tarea.');
  if(!record(o.patch)||!Object.keys(o.patch).length) throw Error('La propuesta está vacía o no es un objeto.');
  const permitted=pending.action==='construir'?[...patchKeys,...designs]:patchKeys;
  for(const [key,value] of Object.entries(o.patch)) {
    if(!permitted.includes(key)|| !valueValid(key,value)) throw Error('Campo no permitido o inválido: '+(labels[key]||key)+'.');
  }
  const next=clone(project.proto);
  for(const [key,value] of Object.entries(o.patch)) if(!designs.includes(key)) next[key]=value;
  if(o.patch.items) next.imagenes=next.items.map(item=>project.proto.imagenes[project.proto.items.findIndex(old=>old.titulo===item.titulo)]||null);
  if(next.modo==='simple') {next.segunda_accion='';next.segundo_resultado='';}
  const active=activeKeys(next);
  if(Object.keys(o.patch).some(key=>key!=='plantilla'&&!designs.includes(key)&&!active.includes(key))) throw Error('La propuesta incluye campos inactivos para la plantilla o modalidad elegida.');
  if(next.plantilla==='clasico'&&next.respuestas.length&&next.respuestas.length!==next.opciones.length) throw Error('La cantidad de respuestas debe coincidir con las opciones.');
  if(next.plantilla==='configurador'&&next.controles.length<2||next.plantilla==='reserva'&&next.controles.length!==2||next.plantilla==='proceso'&&next.items.length<2) throw Error('La cantidad de controles o pasos no coincide con la plantilla.');
  const old=withoutMedia(project.proto), proposed=withoutMedia(next);
  const changes={};
  const touched=new Set([...Object.keys(o.patch),...Object.keys(old),...Object.keys(proposed)]);
  for(const key of touched) {
    const before=designs.includes(key)?project[key]:old[key];
    const after=designs.includes(key)?o.patch[key]:proposed[key];
    if(JSON.stringify(before,(_,v)=>prose(v)?v.trim().replace(/\s+/g,' '):v)!==JSON.stringify(after,(_,v)=>prose(v)?v.trim().replace(/\s+/g,' '):v)) changes[key]=[before,after];
  }
  if(!Object.keys(changes).length) throw Error('La propuesta no contiene cambios efectivos.');
  return {...parsed,changes,next};
}
