'use strict';
// ZIP de archivos sin compresión, nombres UTF-8, CRC-32 (APPNOTE 4.3).
function zipFiles(files) {
  const encode = new TextEncoder();
  const local=[], central=[];
  let offset=0, centralSize=0;
  const table=Uint32Array.from({length:256},(_,i)=>{
    for(let b=0;b<8;b++) i=(i>>>1)^((i&1)?0xedb88320:0);
    return i;
  });
  for(const [name,text] of Object.entries(files)) {
    const filename=encode.encode(name), contents=encode.encode(text);
    let crc=0xffffffff;
    for(const byte of contents) crc=(crc>>>8)^table[(crc^byte)&255];
    crc=(crc^0xffffffff)>>>0;
    const header=new Uint8Array(30), h=new DataView(header.buffer);
    h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);h.setUint16(6,0x800,true);h.setUint16(12,33,true);
    h.setUint32(14,crc,true);h.setUint32(18,contents.length,true);h.setUint32(22,contents.length,true);h.setUint16(26,filename.length,true);
    const entry=new Uint8Array(46), e=new DataView(entry.buffer);
    e.setUint32(0,0x02014b50,true);e.setUint16(4,20,true);entry.set(header.slice(4,30),6);e.setUint32(42,offset,true);
    local.push(header,filename,contents);central.push(entry,filename);
    offset+=header.length+filename.length+contents.length;centralSize+=entry.length+filename.length;
  }
  const end=new Uint8Array(22), v=new DataView(end.buffer), count=Object.keys(files).length;
  v.setUint32(0,0x06054b50,true);v.setUint16(8,count,true);v.setUint16(10,count,true);v.setUint32(12,centralSize,true);v.setUint32(16,offset,true);
  return new Blob([...local,...central,end],{type:'application/zip'});
}
