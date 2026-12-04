'use strict';
const escapeHTML = value => String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const scriptJSON = value => JSON.stringify(value).replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029');
const prototypeCSS = '.sim{--accent:#14564c;color:#17322d;background:#fff;border:1px solid #cbdcd5;border-radius:20px;overflow:hidden;font:16px/1.55 system-ui;overflow-wrap:break-word}.sim *{box-sizing:border-box}.sim.oceano{--accent:#244780}.sim.arcilla{--accent:#873e2e}.sim header{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr));gap:20px;align-items:center;background:var(--accent);padding:clamp(18px,4vw,36px);color:#fff}.sim header h2{font-size:clamp(1.7rem,4vw,2.6rem);margin:0}.sim header p{margin:8px 0}.sim .sim-body{padding:clamp(14px,3vw,28px)}.sim small{display:block}.sim figure{margin:0}.sim figure img,.sim svg{width:100%;max-height:235px;object-fit:contain;display:block;border-radius:14px}.sim figcaption{font-size:.82rem;margin-top:6px}.sim .cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,190px),1fr));gap:12px;margin:12px 0}.sim article,.sim fieldset{background:#f4f8f6;border:1px solid #cbdcd5;border-radius:12px;padding:14px;min-width:0}.sim article h3{margin:.4em 0}.sim article p{margin:.4em 0}.sim form{display:grid;gap:12px}.sim label{display:block;font-weight:600}.sim select,.sim input[type=number]{width:100%;font:inherit;padding:8px;margin-top:4px;border:1px solid #627972;border-radius:8px;background:white;color:#17322d}.sim button{font:inherit;font-weight:650;padding:8px 14px;border:1px solid var(--accent);border-radius:8px;color:white;background:var(--accent);cursor:pointer}.sim button[type=reset]{background:white;color:var(--accent)}.sim button:disabled{opacity:.5;cursor:default}.sim :focus-visible{outline:3px solid #b4721d;outline-offset:3px}.sim .sim-actions{display:flex;gap:8px;flex-wrap:wrap}.sim .result,.sim output{display:block;background:#e8f3ee;border-radius:8px;padding:10px;margin:0;color:#17322d}.sim .limits{margin-bottom:0;font-size:.88rem}';
function renderPrototype(root,p) {
  const make=(tag,text)=>{const node=document.createElement(tag);if(text!==undefined) node.textContent=text;return node;};
  const add=(to,tag,text)=>{const node=make(tag,text);to.append(node);return node;};
  const button=(to,text,type,action)=>{
    const el=add(to,'button',text);el.type=type;
    if(action) el.addEventListener('click',action);
    return el;
  };
  const illustration = (model=1,style=0,pockets=1) => {
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 320 168');
    svg.setAttribute('aria-hidden','true');
    const shape=['M117 144V74Q117 53 139 53H181Q203 53 203 74V144Z','M106 144V63Q106 40 133 40H187Q214 40 214 63V144Z','M93 144V58Q93 31 125 31H195Q227 31 227 58V144Z'][model]||'';
    const colors=[['#91c5ad','#d2e8ac'],['#8fbfe3','#d1e5fa'],['#dca99a','#f5cb72']][style]||['#91c5ad','#d2e8ac'];
    const top=[53,40,31][model]||40;
    const pathFor=(d,fill)=>{
      const path=document.createElementNS(svg.namespaceURI,'path');
      path.setAttribute('d',d);path.setAttribute('stroke','#17322d');path.setAttribute('stroke-width','4');
      path.setAttribute('fill',fill);svg.append(path);return path;
    };
    pathFor('M148 '+top+'q12 -31 24 0','none');
    const body=pathFor(shape,colors[0]);body.dataset.model=String(model);
    if(style===2)pathFor('M132 '+(top+13)+'h28v23h-28Z',colors[1]);
    for(let i=0;i<pockets;i++){
      const x=160-(pockets*24+Math.max(0,pockets-1)*5)/2+i*29;
      pathFor('M'+x+' 132v-27q12 -7 24 0v27Z',colors[1]).dataset.pocket='';
    }
    svg.style.background='#e1eee7';
    return svg;
  };
  const media=(to,src,alt,draw,index=0)=>{
    if(!src&&!draw) return;
    const figure=add(to,'figure');
    if(draw&&!src){
      figure.append(illustration(index%3));
      add(figure,'figcaption','Ilustración vectorial propia · representación conceptual');
    } else {
      const image=add(figure,'img');image.src=src;image.alt=alt||'Representación conceptual del proyecto';
      add(figure,'figcaption','Imagen aportada por el equipo · representación conceptual');
    }
    return figure;
  };
  root.replaceChildren();
  const shell=add(root,'div');shell.className='sim '+p.paleta;
  const header=add(shell,'header');
  const intro=add(header,'div');
  add(intro,'small','PROTOTIPO CONCEPTUAL · SIMULACIÓN');
  add(intro,'h2',p.nombre||'Tu prototipo');
  add(intro,'p',p.valor||'Describe la propuesta de valor.');
  const visualDemo=p.ilustracion==='ecomochila'&&p.plantilla==='configurador'&&!p.imagen;
  const concept=media(header,p.imagen,p.alt,visualDemo);
  const body=add(shell,'div');body.className='sim-body';
  const form=add(body,'form');
  const fields=[];
  function select(label,options) {
    const caption=add(form,'label',label||'Elige una opción');
    const el=add(caption,'select');el.required=true;
    const empty=add(el,'option','Selecciona…');empty.value='';
    options.forEach((text,i)=>{add(el,'option',text).value=String(i);});
    fields.push({label,el,options});
    return el;
  }
  function cards(items,choose=false) {
    const group=add(form,'div');group.className='cards';
    items.forEach((item,i)=>{
      const card=add(group,'article');
      const img=p.imagenes?.[i];
      if(['catalogo','configurador','explorador'].includes(p.plantilla)) media(card,img?.src,img?.alt,p.ilustracion==='ecomochila',i);
      add(card,'h3',item.titulo);
      if(choose==='explorador') {
        const info=add(card,'details');add(info,'summary','Explorar '+item.titulo);add(info,'p',item.detalle);
      } else add(card,'p',item.detalle);
    });
  }
  let quantity, step=0, progress, panel, previous, second, prior;
  switch(p.plantilla){
    case 'clasico':
      if(p.pasos.length) cards(p.pasos.map((detalle,i)=>({titulo:'Paso '+(i+1),detalle})));
      select(p.pregunta,p.opciones); break;
    case 'catalogo': case 'configurador': case 'explorador':
      cards(p.items,p.plantilla==='explorador'?'explorador':false);
      select(p.plantilla==='explorador'?'Componente':'Modelo',p.items.map(item=>item.titulo));
      if(p.plantilla==='configurador') p.controles.forEach(c=>select(c.etiqueta,c.opciones));
      break;
    case 'comercial': add(form,'h3','Beneficios por comprobar');cards(p.items);break;
    case 'reserva': case 'aplicacion': p.controles.forEach(c=>select(c.etiqueta,c.opciones)); break;
    case 'proceso':
      progress=add(form,'p');progress.setAttribute('aria-live','polite');
      panel=add(form,'article'); break;
    case 'calculadora': {
      add(form,'p',p.supuestos);
      const label=add(form,'label','Cantidad (0 a 1.000)');
      quantity=add(label,'input');quantity.type='number';quantity.min='0';quantity.max='1000';quantity.step='any';quantity.required=true;
      break;
    }
  }
  const summary=add(form,'output');summary.setAttribute('aria-live','polite');
  summary.hidden=p.plantilla!=='configurador';
  const actions=add(form,'div');actions.className='sim-actions';
  const submit=button(actions,p.accion||'Continuar','submit');
  const result=add(form,'p','Interacción pendiente.');result.className='result';result.setAttribute('role','status');
  const selected=()=>fields.every(f=>f.el.value!=='');
  const selection=()=>fields.map(f=>f.label+' — '+(f.options[Number(f.el.value)]||'')).join(' · ');
  const refresh=()=>{
    if(!summary.hidden) summary.textContent=selected()?selection():'Selecciona el modelo y todas las opciones.';
    if(visualDemo){
      const at=(index,fallback)=>fields[index]?.el.value!==undefined&&fields[index].el.value!==''?Number(fields[index].el.value):fallback;
      const model=at(0,1),style=at(1,0),pockets=Math.min(3,at(2,0)+1);
      const svg=concept.querySelector('svg');
      svg.replaceWith(illustration(model,style,pockets));
      concept.querySelector('figcaption').textContent='Representación conceptual · '+(selected()?selection():'Vista inicial. Cambia los controles para explorar las opciones.');
    }
    if(progress) {
      progress.textContent='Paso '+Math.min(step+1,p.items.length)+' de '+p.items.length;
      panel.textContent=p.items[step] ? p.items[step].titulo+' · '+p.items[step].detalle : 'Agrega pasos para visualizar el proceso.';
      previous.disabled=step===0;
      submit.disabled=!p.items.length;
    }
  };
  if(progress) previous=button(actions,'Retroceder','button',()=>{step=Math.max(0,step-1);result.textContent='Interacción pendiente.';refresh();});
  if(p.plantilla==='clasico'&&p.modo==='doble') {
    second=button(actions,p.segunda_accion||'Siguiente acción','button',()=>{
      result.textContent=p.segundo_resultado.replaceAll('{opcion}',prior);
      second.disabled=true;submit.disabled=false;fields[0].el.disabled=false;
    });
    second.disabled=true;
  }
  button(actions,'Reiniciar','reset');
  form.addEventListener('input',()=>{
    result.textContent='Selección modificada. Confirma de nuevo.';
    refresh();
  });
  form.addEventListener('reset',event=>{
    event.preventDefault();
    for(const {el} of fields)el.value='';
    if(quantity)quantity.value='';
    step=0;
    if(second){second.disabled=true;submit.disabled=false;fields[0].el.disabled=false;}
    result.textContent='Interacción pendiente.';
    refresh();
  });
  form.addEventListener('submit',event=>{
    event.preventDefault();
    let message=p.resultado||'Acción simulada.';
    if(quantity) {
      const n=quantity.valueAsNumber;
      if(!Number.isFinite(n)||n<0||n>1000||!Number.isFinite(p.factor)||p.factor<0||p.factor>1000){result.textContent='Comprueba que cantidad y factor sean números entre 0 y 1.000.';return;}
      message+=' '+new Intl.NumberFormat('es-EC',{maximumFractionDigits:2}).format(n*p.factor)+' '+p.unidad;
    } else if(progress) {
      if(step+1<p.items.length){step++;message='Ahora puedes revisar el siguiente paso.';}
    } else if(p.plantilla==='clasico') {
      prior=fields[0].options[Number(fields[0].el.value)]||'';
      message=(p.respuestas[Number(fields[0].el.value)]||message).replaceAll('{opcion}',prior);
      if(second){submit.disabled=true;second.disabled=false;fields[0].el.disabled=true;second.focus();}
    } else if(fields.length) message+=' '+selection();
    result.textContent=message;
    refresh();
  });
  refresh();
  add(body,'p','Por comprobar · '+(p.limite||'Pendiente de definir')).className='limits';
  if(p.plantilla==='reserva') add(body,'p','Esta simulación no crea reservas ni realiza cobros.').className='limits';
}
function prototypeHTML(version) {
  const data=effective(version.proto);
  return '<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+escapeHTML(data.nombre||'Prototipo EcoLab')+'</title><style>body{margin:16px auto;padding:0 12px;max-width:960px;background:#f2f6f3}'+prototypeCSS+'</style><div id="sim"></div><script>('+renderPrototype.toString()+')(document.getElementById("sim"),'+scriptJSON(data)+');</'+'script></html>';
}
$('prototype-style').textContent=prototypeCSS;
