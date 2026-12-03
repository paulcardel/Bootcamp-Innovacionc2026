# EcoLab 5.1 | Ciudad Sostenible
Repositorio listo para publicar como sitio estático. **No está publicado todavía**. Material para el taller del 4 de diciembre de 2026, 08:30–09:45. La aplicación, la skill y los módulos constituyen un ecosistema híbrido; no hay servidor de inferencia, API, credenciales, telemetría ni envío automático de proyectos.

## Publicación (docente)
1. Crea un repositorio público en tu cuenta GitHub (nombre sugerido `ecolab`). Sube los archivos de este repositorio, con `docs/` en la raíz. No publiques archivos personales, invitación firmada, ni entregas estudiantiles. Revisa permisos de publicación institucional.
2. En Settings → Pages → Build and deployment, elige Deploy from a branch, rama `main`, carpeta `/docs`, Save. Usa la URL que GitHub muestre, no inventes una. Referencia: https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site
3. Abre esa URL sin sesión (incógnito); confirma que la portada, `core/SUPER_SKILL.txt`, `core/construir.txt`, `core/mejorar.txt` y descargas funcionan. En github.io la aplicación detecta su URL base. En HTML local o un dominio personalizado, pega la URL pública real en Inicio y guárdala. La copia/descarga de la skill exige una URL válida.
4. Prueba desde una cuenta gratuita autorizada, con una tarea ficticia. Si no lee la URL o se agota la cuota, sigue con el contrato autocontenido o constructor local. GitHub no reduce por sí mismo las cuotas.
5. Para generar QR real y archivos de entrada ya configurados: instala `qrcode[pil]` (`python -m pip install 'qrcode[pil]'`), y ejecuta `python tools/preparar_distribucion.py https://TU-URL-REAL/`. El script verifica HTTP y contenido de los módulos antes de generar PNG y skill. Escanea el QR en un teléfono, verifica enlace y proyecta también la URL. Si prefieres, comparte directamente el enlace sin QR. No uses un QR que codifique un placeholder.
6. Congela el código para el taller con una etiqueta Git `v5.1` y evita cambios mientras los equipos trabajan. Conserva una copia ZIP local de `docs/` en cada computadora. El proyecto se guarda localmente (según navegador), además de exportación JSON. No es un PWA ni garantiza recarga offline desde Pages: abre la copia HTML local si se pierde red.

## Estructura
- `docs/index.html`: portal y aplicación autocontenida (HTML/CSS/JS); publicar desde `/docs`.
- `docs/core/`: super skill, índice, módulos TXT cortos, protocolo y esquema.
- `docs/student/`: skill ligera MD/TXT y guía. El portal añade las URLs reales al copiar o descargar la skill.
- `docs/examples/`: cuatro casos ficticios JSON; `docs/assets/`: diagramas originales SVG.
- `teacher/`: planificación, presentación LaTeX, ficha y control de calidad (no se sirven por Pages). En un repo público, estos archivos seguirán siendo visibles en GitHub; si requieren privacidad, mantenlos fuera del repo público.
- `tools/`: generador QR y pruebas.

## Referencias
Invitación de la Carrera de Emprendimiento e Innovación, Universidad de Cuenca, 23/11/2026 (no se redistribuye el documento firmado); versiones docentes 3 y 4 (material local). Eric Ries, *The Lean Startup* (2011); https://leanstartup.co/resources/articles/what-is-an-mvp/. GitHub Pages, documentación anterior; OpenAI https://help.openai.com/en/articles/9275245-chatgpt-free-tier-faq y Google https://support.google.com/gemini/answer/16275805 para límites. Verificar permisos/condiciones de acceso de menores con la organización.

## Cambios 5.1
Los módulos operativos incorporan reglas Core; el puente registra fuente declarada. El modo sin consulta usa una pauta breve. Se conserva el formato de proyecto ecolab5, con validación adicional. Las respuestas 5.0 no se aceptan: regenera la tarea. Descarga ZIP offline y verifica apertura real. El ZIP GitHub contiene solo material público (docs, README y herramienta QR); guía docente y pruebas van en el kit privado.

## Ajuste de interfaz 5.1.1
IA en construcción y mejora; contingencia local solo ante falta de acceso. Protocolo Bridge 5.1 y formato ecolab5 sin cambios. La prueba de URL desde HTML local puede fallar por CORS; verificar también los módulos directamente. No usar github.com/usuario/repo como base.
