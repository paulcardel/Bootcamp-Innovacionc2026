'use strict';
// El archivo de respaldo conserva el JSON completo. Solo el guardado del navegador comparte imágenes idénticas.
const storageKey='ecolab5';
function imageSlots(project) {
  return [project.proto,project.v1?.proto,project.v2?.proto].filter(record).flatMap(proto=>[
    [proto,'imagen'],...(Array.isArray(proto.imagenes)?proto.imagenes.filter(record).map(image=>[image,'src']):[])
  ]);
}
function encodeLocal(project) {
  const copyProto=proto=>({...proto, ...(Array.isArray(proto.imagenes)?{
    imagenes:proto.imagenes.map(image=>record(image)?{...image}:image)
  }:{})});
  const copyVersion=version=>version&&({...version,proto:copyProto(version.proto)});
  const compact={...project,proto:copyProto(project.proto),v1:copyVersion(project.v1),v2:copyVersion(project.v2)};
  const images=[], index=new Map();
  for(const [owner,key] of imageSlots(compact)) {
    const src=owner[key];
    if(!src||!prose(src))continue;
    if(!index.has(src)){index.set(src,images.length);images.push(src);}
    owner[key]=index.get(src);
  }
  return JSON.stringify({local:1,project:compact,images});
}
function decodeLocal(data) {
  if(data?.local!==1)return data;
  if(!record(data.project)||!Array.isArray(data.images))throw Error('La copia guardada no es válida.');
  for(const [owner,key] of imageSlots(data.project)) {
    const index=owner[key];
    if(typeof index!=='number')continue;
    if(!Number.isInteger(index)||index<0||!imageData(data.images[index]))throw Error('Falta una imagen de la copia guardada.');
    owner[key]=data.images[index];
  }
  return data.project;
}
function studioStorage(display) {
  let baseline=null,conflict=false;
  function diverged() {
    conflict=true;
    display('conflicto');
  }
  window.addEventListener('storage',event=>{
    if(event.key!==storageKey&&event.key!==null)return;
    try {if(event.storageArea===localStorage&&localStorage.getItem(storageKey)!==baseline)diverged();}
    catch {display('fallo');}
  });
  return {
    read() {
      baseline=localStorage.getItem(storageKey);
      return baseline;
    },
    save(project) {
      if(conflict)return false;
      try {
        if(localStorage.getItem(storageKey)!==baseline){diverged();return false;}
        const next=encodeLocal(project);
        if(next!==baseline){localStorage.setItem(storageKey,next);baseline=next;}
        display('guardado');
        return true;
      } catch {
        display('fallo');
        return false;
      }
    }
  };
}
