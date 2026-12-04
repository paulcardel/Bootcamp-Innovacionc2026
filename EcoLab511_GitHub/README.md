# EcoLab 5.3 · Ciudad Sostenible

Taller del Bootcamp Intercolegial de Emprendimiento de la Universidad de Cuenca. Después de una charla de 30 minutos, los siete equipos tienen 25 minutos de construcción, 10 de prueba y 10 de mejora y entrega.

## Componentes

- **Core** conserva módulos en GitHub. La IA lee el módulo de la acción si puede acceder; la tarea incluye el contrato para trabajar sin navegación.
- **Agent** es el Markdown que se adjunta al chat autorizado. El TXT se reserva para contingencia docente.
- **Studio** es HTML, CSS y JavaScript estáticos. Guarda localmente cuando el navegador lo permite, abre proyectos JSON y funciona por HTTP o desde el ZIP extraído con file://.
- **Bridge** mantiene la envoltura 5.1. Studio incorpora capacidades declarativas 5.3. La IA propone cambios y el equipo revisa antes de aplicar.

Las rutas conceptuales son producto físico, servicio, aplicación y solución híbrida. Las plantillas disponibles son interacción simple o doble heredada, catálogo, configurador, página comercial, reserva, aplicación, proceso, explorador físico y calculadora. El mismo renderizador se utiliza en edición, visita, comparación y HTML exportado. EcoMochila es el único caso demostrativo que se muestra al equipo.

## Distribución y verificación

Desde la raíz del repositorio:

    python EcoLab511_GitHub/tools/preparar_distribucion.py zip
    python EcoLab511_GitHub/tools/test_studio.py
    python EcoLab511_GitHub/tools/test_concurrencia.py
    python EcoLab511_GitHub/tools/test_recuperacion.py

Las pruebas automatizadas usan Playwright con Chromium. La prueba de concurrencia abre siete contextos independientes con dos barreras de sincronización. La de recuperación utiliza un perfil temporal persistente y termina únicamente el proceso de Chrome que ella misma inicia. Instala Playwright con pip y ejecuta python -m playwright install chromium, o configura CHROMIUM con la ruta de un ejecutable local. Para verificar otro motor, instala Firefox de Playwright y ejecuta test_studio.py con ECOLAB_ENGINE=firefox. La comprobación automatizada de lectura del portapapeles se realiza en Chromium. La prueba identifica sus respuestas de Bridge como datos técnicos. Usa HTTP local y el ZIP extraído offline.

El generador sincroniza Agent MD/TXT y el bloque incrustado, las instrucciones compartidas de Bridge y los módulos operativos a partir de tools/bridge_rules.json. Lee las dos URL del bloque ecolab-config de Studio. El ZIP de contingencia no contiene Core, código docente ni el workflow. La presentación PDF histórica sigue disponible en el repositorio. Usa la guía rápida de 5.3 para la activación.

## Migración y recuperación

Los proyectos anteriores con formato ecolab5 se abren y conservan snapshots, evidencia y prompts. Guarda una copia JSON antes de reemplazar un proyecto. Studio preserva el original para recuperación cuando puede y avisa si un texto legado llegó al límite de longitud u ocultó acciones de otro modo. Revisa esos textos antes de usarlos. Los campos inactivos no participan en el render ni el contexto. Los proyectos guardados por 5.3 incluyen schema: 2. Para reabrir en 5.2 usa el archivo original. El archivo 05_Proyecto.json incluye el proyecto completo incluso cuando la entrega sea parcial.

## Guardado y preparación del taller

Studio guarda en el navegador del equipo y recupera la última etapa, el reloj y la tarea pendiente. El reloj transcurre durante una interrupción. El JSON es una copia independiente que puede abrirse en otra computadora. Una respuesta que permanece solo en el chat queda fuera del proyecto. Usa una sola pestaña de Studio y evita el modo incógnito.

Si otra pestaña modifica el proyecto, Studio detiene el guardado obsoleto y ofrece descargar su borrador. Descarga antes de cerrar y conserva una sola pestaña. La comparación previa a la escritura y los avisos del navegador evitan sobrescrituras habituales. El navegador puede tardar en escribir en disco incluso tras aceptar el guardado. Un cierre inmediato puede perder una edición reciente. Estas operaciones de localStorage carecen de una transacción conjunta para escrituras exactamente simultáneas. No se garantiza recuperar datos que no se guardaron, perfiles eliminados ni almacenamiento dañado.

El guardado local reutiliza imágenes idénticas sin modificar los snapshots. El JSON vuelve a incluir todas las imágenes. Una revisión documental aprobada conserva el texto anterior y registra campo, revisión y fecha. Las notas históricas sin procedencia clara aparecen por separado. La descarga del ZIP indica que fue iniciada, sin confirmación de recepción docente.

## Publicación, prueba manual y reversión

El workflow de GitHub Pages en .github/workflows/ecolab-pages.yml publica solo EcoLab511_GitHub/docs/ desde main. Conserva la [URL oficial](https://paulcardel.github.io/Bootcamp-Innovacionc2026/).

1. Tras revisar e integrar el PR, abre Actions → Publicar EcoLab Studio y comprueba que la ejecución de main finaliza. Si se necesita ejecutar de nuevo, elige Run workflow y selecciona main. La fuente de Pages se mantiene en GitHub Actions.
2. Abre el portal sin sesión. Descarga Agent, abre la demostración y prueba interacciones y entregables en un navegador de escritorio y uno móvil. Después, usa un proyecto ficticio nuevo y un chat gratuito autorizado para confirmar el bloque de código, la respuesta sin navegación y la lectura del único módulo cuando el chat pueda acceder.
3. Comprueba el QR docente después de publicar. Con qrcode[pil] instalado, ejecuta python EcoLab511_GitHub/tools/preparar_distribucion.py qr. El comando comprueba el portal y los módulos antes de generar el QR. La URL del código apunta al portal oficial.
4. Ante una regresión en producción, crea y revisa un PR que revierta la integración de 5.3 y deja que el mismo workflow publique 5.2. Conserva copias previas de los proyectos para abrirlos con 5.2.
