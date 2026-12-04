'use strict';
const $ = id => document.getElementById(id);
const clone = value => JSON.parse(JSON.stringify(value));
const CONFIG = Object.freeze(JSON.parse($('ecolab-config').textContent));
const RULES = JSON.parse($('bridge-rules').textContent);
const routes = {producto:'Producto físico', servicio:'Servicio', aplicacion:'Aplicación', hibrido:'Solución híbrida'};
const templates = {
  clasico:'Interacción simple o doble', catalogo:'Catálogo', configurador:'Configurador de catálogo',
  comercial:'Página comercial', reserva:'Reserva de servicio', aplicacion:'Aplicación',
  proceso:'Simulador de procesos', explorador:'Explorador de producto', calculadora:'Calculadora'
};
const results = {'no realizada':'La prueba todavía no se ha realizado','sin ayuda':'Completó la tarea sin ayuda','con ayuda':'Completó la tarea con ayuda','no completada':'Intentó la tarea, pero no logró completarla'};
const sourceLabels = {modulo_leido:'Módulo leído',modulo_no_accesible:'Módulo inaccesible, se usó el contrato',contrato_local:'Contrato local'};
const teams = ['E01','E02','E03','E04','E05','E06','E07'];
const sides = ['Reducir y reutilizar','Reciclar con inclusión','Orgánicos que se transforman','Agua y ríos'];
const designs = ['ruta','hipotesis','tarea','criterio'];
const descriptive = {problema:'Problema',usuario:'Usuario',solucion:'Solución',hallazgo:'Hallazgo',recursos:'Recursos',pagador:'Posible pagador'};
const labels = {
  ruta:'Ruta conceptual', hipotesis:'Hipótesis', tarea:'Tarea neutral', criterio:'Criterio observable',
  plantilla:'Plantilla', nombre:'Nombre', valor:'Propuesta de valor', limite:'Límites de la simulación',
  pregunta:'Pregunta', pasos:'Pasos', opciones:'Opciones', respuestas:'Respuestas por opción',
  accion:'Botón principal', resultado:'Mensaje de confirmación', modo:'Tipo de interacción',
  segunda_accion:'Segundo botón', segundo_resultado:'Mensaje de la segunda acción',
  items:'Tarjetas o pasos', controles:'Controles independientes', unidad:'Unidad del resultado',
  factor:'Multiplicador ilustrativo', supuestos:'Supuestos del cálculo', paleta:'Paleta'
};
const prototypes = {
  plantilla:'clasico', nombre:'', valor:'', limite:'', paleta:'bosque', accion:'', resultado:'',
  modo:'simple', pregunta:'', pasos:[], opciones:[], respuestas:[], segunda_accion:'', segundo_resultado:'',
  items:[], controles:[], unidad:'', factor:1, supuestos:'', imagen:'', alt:'', imagenes:[]
};
const narrative = ['problema','usuario','solucion','hallazgo','hipotesis','tarea','criterio','observacion','sugerencia','ensayo',
  'tiempo','ayuda','explicacion','cambio','hechoReprueba','sugerencia2','ensayo2','tiempo2','ayuda2','explicacion2','recursos','pagador'];
const textLimit = 2000;
const own = (object,key) => Object.hasOwn(object,key);
const prose = value => typeof value === 'string';
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const hasText = value => prose(value) && Boolean(value.trim());
const legacyKeys = ['nombre','valor','limite','accion','resultado','modo','pregunta','pasos','opciones','respuestas','segunda_accion','segundo_resultado'];
const limits = {nombre:60,valor:240,pregunta:120,accion:48,resultado:240,segunda_accion:48,segundo_resultado:180,limite:300,hipotesis:1600,tarea:1600,criterio:1600,unidad:36,supuestos:300};
const mediaKeys = ['imagen','alt','imagenes','ilustracion'];
const patchKeys = Object.keys(prototypes).filter(key => key!=='nombre' && !mediaKeys.includes(key));
const sharedKeys = ['nombre','valor','limite','paleta','accion','resultado'];
const templateFields = {
  clasico:['modo','pregunta','pasos','opciones','respuestas'],
  catalogo:['items'], configurador:['items','controles'], comercial:['items'],
  reserva:['controles'], aplicacion:['controles'], proceso:['items'],
  explorador:['items'], calculadora:['unidad','factor','supuestos']
};
const fresh = () => ({
  format:'ecolab5', schema:2, revision:0, equipo:'E01', arista:sides[0], ruta:'',
  ...Object.fromEntries(narrative.map(key => [key,''])), proto:clone(prototypes),
  v1:null,v2:null,log:[],demo:false,visitaTipo:'propia',visitante:'',colegio:'pendiente',resultadoPrueba:'no realizada',
  visitaTipo2:'propia',visitante2:'',colegio2:'pendiente',reprueba:'no realizada',motivo:'revision propia',pending:null,
  ultimaEtapa:'',inicioReloj:null,descargaIniciada:false,correcciones:[],notasSinClasificar:[],mejoraManual:false,practica:false
});
function cleanText(value) {
  return prose(value) && !/[<>]|(?:https?:|data:|javascript:|www\.)\S|\b(?:alert|eval|fetch|Function)\s*\(|\b(?:document|window)\s*\./i.test(value);
}
function imageData(value) {
  if (value === '') return true;
  if (!prose(value) || value.length > 1400000) return false;
  const match=/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if(!match || match[2].length%4) return false;
  const decoded=atob(match[2].slice(0,24));
  if(match[1]==='png') return decoded.startsWith('\x89PNG\r\n\x1a\n');
  if(match[1]==='jpeg') return decoded.startsWith('\xff\xd8\xff');
  return decoded.startsWith('RIFF') && decoded.slice(8,12)==='WEBP';
}
function listOf(value, max, check) {
  return Array.isArray(value) && value.length <= max && value.every(check);
}
const small = (value, limit) => cleanText(value) && value.length <= limit;
const nonempty = (value, limit) => small(value,limit) && hasText(value);
function valueValid(key, value) {
  switch (key) {
    case 'ruta': return own(routes,value);
    case 'plantilla': return own(templates,value);
    case 'modo': return ['simple','doble'].includes(value);
    case 'paleta': return ['bosque','oceano','arcilla'].includes(value);
    case 'factor': return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1000;
    case 'pasos': return listOf(value,3,x=>nonempty(x,120)) && value.length === 3;
    case 'opciones': return listOf(value,6,x=>nonempty(x,60)) && value.length > 0;
    case 'respuestas': return listOf(value,6,x=>nonempty(x,180));
    case 'items': return listOf(value,6,x=>record(x) && Object.keys(x).sort().join() === 'detalle,titulo' && nonempty(x.titulo,60) && nonempty(x.detalle,240)) && value.length > 0;
    case 'controles': return listOf(value,4,x=>record(x) && Object.keys(x).sort().join() === 'etiqueta,opciones' && nonempty(x.etiqueta,60) && listOf(x.opciones,6,y=>nonempty(y,60)) && x.opciones.length > 0) && value.length > 0;
    default: return small(value,limits[key] || 240);
  }
}
function activeKeys(p) {
  return [...sharedKeys,...templateFields[p.plantilla],...(p.plantilla==='clasico' && p.modo==='doble' ? ['segunda_accion','segundo_resultado'] : [])];
}
function effective(p, media = true) {
  p={...prototypes,...p};
  const result = {plantilla:p.plantilla};
  for (const key of activeKeys(p)) result[key] = p[key];
  if (media) {
    result.imagen = p.imagen;
    result.alt = p.imagen ? p.alt : '';
    result.imagenes = ['catalogo','configurador','explorador'].includes(p.plantilla) ? p.items.map((_,i)=>p.imagenes[i]?.src ? p.imagenes[i] : null) : [];
    result.ilustracion = p.ilustracion || '';
  }
  return result;
}
function meaningful(p) {
  return JSON.stringify(effective(p),(_,v)=>prose(v)?v.trim().replace(/\s+/g,' '):v);
}
function requiredPrototypeText(p) {
  return ['nombre','valor','limite','accion','resultado',...(p.plantilla==='clasico'?['pregunta']:[]),
    ...(p.plantilla==='clasico' && p.modo==='doble'?['segunda_accion','segundo_resultado']:[]),
    ...(p.plantilla==='calculadora'?['unidad','supuestos']:[])];
}
function prototypeProblem(p) {
  const missing = requiredPrototypeText(p).find(k=>!hasText(p[k]));
  if (missing) return 'Completa «'+labels[missing]+'» en Personalizar prototipo.';
  const invalid = activeKeys(p).find(k=>!valueValid(k,p[k]));
  if (invalid) return 'Revisa el formato, la cantidad y la longitud de «'+labels[invalid]+'». Tu texto se conserva.';
  if (p.plantilla==='clasico' && p.respuestas.length && p.respuestas.length!==p.opciones.length) return 'Cada opción necesita una respuesta, o deja vacía la lista de respuestas.';
  if (p.plantilla==='configurador' && p.controles.length<2 || p.plantilla==='reserva' && p.controles.length!==2) return 'Incluye dos controles independientes.';
  if (p.plantilla==='proceso' && p.items.length<2) return 'Incluye al menos dos pasos para simular las transiciones.';
  if (p.imagen && !hasText(p.alt) || effective(p).imagenes.some(x=>x?.src && !hasText(x.alt))) return 'Describe las imágenes cargadas con texto alternativo.';
  return '';
}
function normalizeProto(value) {
  if (!record(value)) throw Error('Prototipo inválido.');
  const result=clone(prototypes);
  for (const key of Object.keys(result)) {
    if (!own(value,key)) continue;
    const v=value[key];
    if (key==='imagen' && !imageData(v)) throw Error('Imagen principal inválida.');
    if (key==='imagenes' && !listOf(v,6,x=>x===null || (record(x) && imageData(x.src) && prose(x.alt)))) throw Error('Imágenes de tarjetas inválidas.');
    if (['plantilla','modo','paleta'].includes(key) && !valueValid(key,v)) throw Error('Tipo de prototipo inválido.');
    if (key==='factor' && v!=='' && (typeof v!=='number'||!Number.isFinite(v))) throw Error('Factor de prototipo inválido.');
    if (['pasos','opciones','respuestas'].includes(key) && (!Array.isArray(v)||!v.every(prose))) throw Error('Lista de prototipo inválida.');
    if (key==='items' && (!Array.isArray(v)||!v.every(x=>record(x)&&prose(x.titulo)&&prose(x.detalle)))) throw Error('Tarjetas inválidas.');
    if (key==='controles' && (!Array.isArray(v)||!v.every(x=>record(x)&&prose(x.etiqueta)&&Array.isArray(x.opciones)&&x.opciones.every(prose)))) throw Error('Controles inválidos.');
    if (prose(result[key]) && !prose(v)) throw Error('Texto de prototipo inválido.');
    result[key]=clone(v);
  }
  if (value.ilustracion==='ecomochila') result.ilustracion='ecomochila';
  return result;
}
function normalizeProject(data) {
  if (!record(data)|| data.format!=='ecolab5'|| ![undefined,2].includes(data.schema)) throw Error('Se requiere un proyecto EcoLab 5.x compatible.');
  const result=fresh();
  for (const key of Object.keys(result)) if (prose(result[key]) && prose(data[key])) result[key]=data[key];
  if (!teams.includes(result.equipo)||!sides.includes(result.arista)||result.ruta&&!own(routes,result.ruta)) throw Error('Equipo, arista o ruta inválidos.');
  for (const key of ['resultadoPrueba','reprueba']) if (!own(results,result[key])) throw Error('Resultado de prueba inválido.');
  for (const key of ['visitaTipo','visitaTipo2']) if (!['propia','externa'].includes(result[key])) throw Error('Tipo de prueba inválido.');
  for (const key of ['colegio','colegio2']) if (!['pendiente','si','no'].includes(result[key])) throw Error('Confirmación de colegio inválida.');
  if (!['revision propia','prueba externa'].includes(result.motivo)) throw Error('Motivo inválido.');
  result.proto=normalizeProto(data.proto);
  for (const key of ['v1','v2']) {
    if (!data[key]) continue;
    const version=data[key];
    if (!record(version)||!own(routes,version.ruta)||!designs.slice(1).every(k=>hasText(version[k]))) throw Error('Diseño de versión guardada inválido.');
    normalizeProto(version.proto);
    result[key]=clone(version);
  }
  if (result.v2&&!result.v1 || result.v1&&designs.some(k=>result[k]!==result.v1[k]) || result.v2&&designs.some(k=>result.v2[k]!==result.v1[k])) throw Error('El diseño congelado de las versiones no coincide.');
  result.revision=Number.isSafeInteger(data.revision)&&data.revision>=0&&data.revision<Number.MAX_SAFE_INTEGER-10000?data.revision:0;
  result.log=Array.isArray(data.log)?clone(data.log):[];
  result.demo=data.demo===true;
  result.practica=data.practica===true;
  result.mejoraManual=data.mejoraManual===true;
  if(data.migracion?.origen==='ecolab5 sin esquema explícito') {
    const {revision,advertir,evidencia,descriptivos}=data.migracion;
    result.migracion={origen:data.migracion.origen,revision:Number.isSafeInteger(revision)?revision:result.revision,
      advertir:advertir===true,evidencia:evidencia===true,
      descriptivos:Array.isArray(descriptivos)?descriptivos.filter(key=>prose(key)&&own(descriptive,key)):[]};
  }
  if(Array.isArray(data.correcciones)) result.correcciones=data.correcciones.filter(change=>record(change)&&prose(change.campo)&&own(descriptive,change.campo)
    &&prose(change.original)&&prose(change.corregido)&&Number.isSafeInteger(change.revision)).map(clone);
  if(Array.isArray(data.notasSinClasificar)) result.notasSinClasificar=data.notasSinClasificar.filter(note=>record(note)&&['V1','V2'].includes(note.version)
    &&prose(note.label)&&prose(note.texto)).map(clone);
  result.descargaIniciada=data.descargaIniciada===true;
  if(Number.isSafeInteger(data.inicioReloj)&&data.inicioReloj>0&&data.inicioReloj<=Date.now()) result.inicioReloj=data.inicioReloj;
  if(data.schema===undefined||result.migracion&&!result.migracion.evidencia) {
    migrateEvidence(data,result);
    result.migracion={...result.migracion,origen:'ecolab5 sin esquema explícito',revision:result.migracion?.revision??result.revision,evidencia:true};
  }
  if (record(data.pending) && prose(data.pending.text) && prose(data.pending.raw) && prose(data.pending.tool) && ['sin confirmar','enviada','no enviada'].includes(data.pending.sent)
      && ['construir','mejorar'].includes(data.pending.action) && /^[a-f0-9]{32}$/.test(data.pending.id) && data.pending.rev===result.revision) {
    const offset=data.pending.text.indexOf('\n');
    try {
      const body=JSON.parse(data.pending.text.slice(offset+1));
      if (offset>0 && body.request_id===data.pending.id && body.revision===result.revision && body.action===data.pending.action && body.modulo===CONFIG.knowledgeBase+'core/'+body.action+'.txt') result.pending=clone(data.pending);
    } catch { /* Una tarea incompleta no se reanuda. */ }
  }
  return result;
}
function migrateEvidence(source,result) {
  for(const phase of [
    {version:'V1',result:'resultadoPrueba',suffix:'',notes:{observacion:'Observación histórica',sugerencia:'Sugerencia histórica'}},
    {version:'V2',result:'reprueba',suffix:'2',notes:{hechoReprueba:'Observación histórica'}}
  ]) {
    const {version,suffix,notes}=phase;
    const outcome=result[phase.result], visitor=result['visitante'+suffix], school=result['colegio'+suffix];
    const declared=source['visitaTipo'+suffix];
    const external=outcome!=='no realizada' && teams.includes(visitor) && visitor!==result.equipo && school==='si' && declared!=='propia';
    const externalHint=declared==='externa'||version==='V1'&&result.motivo==='prueba externa';
    const ownReview=!external && (declared==='propia'||!externalHint&&outcome==='no realizada'&&!visitor&&school!=='si');
    result['visitaTipo'+suffix]=external?'externa':'propia';
    if(external)continue;
    const entries=Object.entries(notes).filter(([key])=>hasText(result[key]));
    if(ownReview) {
      const existing=result['ensayo'+suffix];
      const added=entries.filter(([key],i)=>result[key]!==existing && !entries.slice(0,i).some(([prior])=>result[prior]===result[key]));
      result['ensayo'+suffix]=[existing,...added.map(([key,label])=>label+'\n'+result[key])].filter(hasText).join('\n\n');
    } else if(entries.length||outcome!=='no realizada') {
      for(const [key,label] of entries) result.notasSinClasificar.push({version,label,texto:result[key]});
      if(outcome!=='no realizada')result.notasSinClasificar.push({version,label:'Resultado histórico sin origen confirmado',texto:results[outcome]});
    }
  }
}
function legacyWarning(data) {
  return data.schema===undefined && (['problema','usuario','solucion','hallazgo','hipotesis','tarea','criterio','pagador'].some(k=>data[k]?.length===(k==='pagador'?200:240))
    || [data.proto,data.v1?.proto,data.v2?.proto].some(p=>p?.modo==='simple' && (p.segunda_accion||p.segundo_resultado)));
}
