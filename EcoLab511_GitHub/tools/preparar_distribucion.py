#!/usr/bin/env python3
"""Genera QR y skill configurada DESPUÉS de verificar la URL publicada."""
import argparse, pathlib, urllib.parse, urllib.request
p=argparse.ArgumentParser();p.add_argument('url',help='URL HTTPS real de GitHub Pages, con / final');p.add_argument('--out',default='distribucion');a=p.parse_args()
u=urllib.parse.urlsplit(a.url);assert u.scheme=='https' and u.netloc and not (u.query or u.fragment or u.username or u.password),'Usa una URL HTTPS sin parámetros ni credenciales.'
base=a.url.rstrip('/')+'/'
for path,needle in [('','EcoLab Studio'),('core/SUPER_SKILL.txt','ECOLAB CORE 5.1'),('core/construir.txt','CONSTRUIR'),('core/mejorar.txt','MEJORAR')]:
 with urllib.request.urlopen(base+path,timeout=15) as r:
  if needle not in r.read().decode('utf-8',errors='replace'):raise SystemExit('No se verificó '+base+path)
import qrcode
out=pathlib.Path(a.out);out.mkdir(parents=True,exist_ok=True);qr=qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_M,box_size=12,border=4);qr.add_data(base);qr.make(fit=True);qr.make_image(fill_color='black',back_color='white').save(out/'QR_EcoLab.png')
root=pathlib.Path(__file__).resolve().parents[1];skill=(root/'docs/student/ACTIVAR_ECOLAB.txt').read_text()+f'\nRepositorio: {base}core/SUPER_SKILL.txt\nÍndice: {base}core/manifest.json\nConsulta únicamente el módulo de la tarea.\nPortal: {base}\n';(out/'ACTIVAR_ECOLAB.md').write_text(skill);(out/'ACTIVAR_ECOLAB.txt').write_text(skill);(out/'ENLACE.txt').write_text(base+'\n');print('Verificado y generado:',out.resolve())
