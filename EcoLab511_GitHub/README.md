# EcoLab 5.2 · Ciudad Sostenible

Taller de la Universidad de Cuenca del 4 de diciembre de 2026. Los equipos tienen 25 minutos para construir, 10 para probar y 10 para mejorar y entregar. Usan asistentes gratuitos autorizados y supervisados.

- **EcoLab Core** conserva la super skill, módulos, ejemplos y recursos en GitHub.
- **EcoLab Agent** es el Markdown que el estudiante adjunta al chat. Lleva las direcciones preconfiguradas.
- **EcoLab Studio** crea tareas y conserva borradores, V1, V2 y evidencias en el navegador.
- **EcoLab Bridge** mantiene el contrato 5.1. Copia una tarea, pega el JSON, revisa y aplica. El formato de proyecto sigue siendo `ecolab5`.

## Publicación en GitHub Pages

1. Integra en `main` el PR de EcoLab 5.2 en [este repositorio](https://github.com/paulcardel/Bootcamp-Innovacionc2026).
2. Con permisos de administración o mantenimiento, abre [Settings → Pages](https://github.com/paulcardel/Bootcamp-Innovacionc2026/settings/pages). En **Build and deployment → Source**, selecciona **GitHub Actions**.
3. Abre **Actions → Publicar EcoLab Studio → Run workflow**, selecciona **main** y pulsa **Run workflow**. Si el despliegue del merge ya está en curso, revisa esa ejecución. El flujo publica exclusivamente `EcoLab511_GitHub/docs/`. [Configurar la fuente de GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
4. Cuando el despliegue indique éxito, abre [el portal previsto](https://paulcardel.github.io/Bootcamp-Innovacionc2026/) en una ventana privada. Descarga el Agent y verifica que el chat autorizado abre una tarea ficticia de construcción y otra de mejora. Prueba también la respuesta con el contrato autocontenido si el chat carece de navegación. [Construcción](https://raw.githubusercontent.com/paulcardel/Bootcamp-Innovacionc2026/main/EcoLab511_GitHub/docs/core/construir.txt) · [Mejora](https://raw.githubusercontent.com/paulcardel/Bootcamp-Innovacionc2026/main/EcoLab511_GitHub/docs/core/mejorar.txt)

Las direcciones de Studio están en el bloque `ecolab-config` de `docs/index.html`. Si se modifica una, actualiza el Agent Markdown y regenera los respaldos. Los archivos del kit docente siguen visibles en GitHub si el repositorio es público.

## Contingencia y distribución docente

- Descarga [el ZIP local](docs/student/kit-local.zip), extráelo completo y abre `index.html`. El Agent Markdown se descarga también desde ese Studio local. Conserva el ZIP en los equipos para trabajar durante una caída del portal o de la conexión.
- Si un chat no admite adjuntos Markdown, usa [el Agent TXT](docs/student/ACTIVAR_ECOLAB.txt). Si la IA no accede al módulo, usa el contrato de la misma tarea. Cuando no haya acceso a ningún chat autorizado, registra la contingencia y trabaja con el constructor.
- Desde la raíz del repositorio, ejecuta `python EcoLab511_GitHub/tools/preparar_distribucion.py zip` tras editar Studio o la guía. El comando sincroniza el TXT con el Markdown y empaqueta Studio, Agent, guía y material de apoyo del estudiante.
- Tras publicar, puedes generar un QR verificado. Instala con `python -m pip install "qrcode[pil]"` y ejecuta `python EcoLab511_GitHub/tools/preparar_distribucion.py qr`. Escanea el QR antes de compartirlo.
