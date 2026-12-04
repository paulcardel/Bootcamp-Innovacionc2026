#!/usr/bin/env python3
"""Regenera Agent, módulos operativos y respaldo local de EcoLab."""
import argparse
import json
from pathlib import Path
import urllib.request
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

TOOLS = Path(__file__).resolve().parent
DOCS = TOOLS.parent / "docs"
STUDIO = DOCS / "index.html"
AGENT = "student/ACTIVAR_ECOLAB.md"
AGENT_TEXT = "student/ACTIVAR_ECOLAB.txt"
ARCHIVE = "student/kit-local.zip"
STUDIO_FILES = ("model.js", "bridge.js", "render.js", "zip.js", "export.js", "storage.js", "app.js", "studio.css")
BACKUP_FILES = ("index.html", *(f"studio/{name}" for name in STUDIO_FILES), AGENT, AGENT_TEXT,
                "student/GUIA_RAPIDA.md", "student/Ficha_equipo.pdf")


def marker(name):
    return f'<script type="application/json" id="{name}">'


def studio_config():
    return json.loads(STUDIO.read_text(encoding="utf-8").split(marker("ecolab-config"), 1)[1].split("</script>", 1)[0])


def backup_content(path):
    source = DOCS / path
    if source.suffix in {".html", ".md", ".txt", ".js", ".css"}:
        return source.read_text(encoding="utf-8").encode("utf-8")
    return source.read_bytes()


def write(path, content):
    (DOCS / path).write_text(content, encoding="utf-8", newline="\n")


def embed(html, name, value):
    opening = marker(name)
    head, block = html.split(opening, 1)
    _, tail = block.split("</script>", 1)
    return head + opening + json.dumps(value, ensure_ascii=False).replace("<", "\\u003c") + "</script>" + tail


def build_backup(config):
    rules = json.loads((TOOLS / "bridge_rules.json").read_text(encoding="utf-8"))
    common = "\n".join(rules.values())
    agent = (
        "# EcoLab Agent 5.3\n\n"
        "Actúa como EcoLab, mentor del Bootcamp Intercolegial de la Universidad de Cuenca. "
        "Elige un modo en cada turno. Las reglas de formato JSON del modo Bridge nunca se aplican "
        "a saludos, activaciones ni preguntas conversacionales normales.\n\n"
        "## Modo conversacional\n\n"
        "Usa este modo si recibes solo el Agent, un saludo o una pregunta normal. "
        "Responde en lenguaje natural, claro, amigable y apropiado para estudiantes de bachillerato. "
        "En la bienvenida, no uses JSON ni bloques de código y no consultes módulos. "
        "Preséntate como mentor y explica los tiempos: 25 minutos para diseño y construcción, "
        "10 para la prueba y 10 para mejora y entrega. Indica al equipo que abra "
        f"[EcoLab Studio]({config['portal']}), registre su idea, genere la tarea en Diseño "
        "y vuelva a esta misma conversación para pegarla. No solicites datos personales "
        "ni inventes preguntas, evidencias ni resultados.\n\n"
        "## Modo Bridge\n\n"
        "Activa este modo únicamente al recibir una tarea estructurada válida de EcoLab Studio para procesarla. "
        "Reconoce `request_id` no vacío, `revision` entera no negativa, `action` con valor "
        "`construir` o `mejorar`, `context` y `contrato`. "
        f"Verifica que `modulo` sea la URL de `core/construir.txt` o `core/mejorar.txt` bajo {config['knowledgeBase']} "
        "y corresponda a la acción. Una tarea histórica puede indicar `modulo: null`. "
        "Si el Agent llega junto con una tarea válida, procesa directamente la tarea, sin bienvenida. "
        "Conserva `request_id` y `revision` y devuelve `fuente` y `patch` según el contrato.\n\n"
        + common + "\n"
    )
    core = ("ECOLAB CORE 5.3 · Reglas comunes\n25 min construir, 10 probar con otro colegio, 10 mejorar y entregar. "
            "El equipo revisa y decide. Un ejercicio de comprensión mantiene demanda e impacto pendientes.\n"
            + common + "\n")
    build = ("CONSTRUIR | Propón o complementa ruta, hipótesis, tarea neutral, criterio observable y prototipo en una respuesta. "
             "Respeta las decisiones que el equipo ya consignó. Ruta conceptual y plantilla de interacción son dos decisiones distintas. "
             "Configura una sola plantilla según el contrato y conserva el nombre del equipo. Describe solo opciones y acciones disponibles. "
             "Incluye los límites de la simulación. Devuelve únicamente los campos de esa plantilla.\n")
    improve = ("MEJORAR | Usa la V1 y los cambios del borrador. Propón el patch mínimo para el cambio elegido. "
               "Conserva el nombre y el diseño de prueba congelado. Respeta los límites de longitud y la coherencia de controles y mensajes. Revisa el JSON completo antes de responder. Si no hubo prueba externa, trata el cambio como revisión propia. "
               "Una propuesta queda pendiente de reprueba; no declares que se comprobó ni añadas evidencia.\n")
    for path in (AGENT, AGENT_TEXT):
        write(path, agent)
    for extension in ("md", "txt"):
        write(f"core/SUPER_SKILL.{extension}", core + "Módulos: manifest.json. Usa el módulo de la acción.\n")
    write("core/construir.txt", core + "\n" + build)
    write("core/mejorar.txt", core + "\n" + improve)
    demo = json.loads((DOCS / "examples/ecomochila.json").read_text(encoding="utf-8"))
    html = STUDIO.read_text(encoding="utf-8")
    for name, value in (("ecolab-agent", agent), ("bridge-rules", rules), ("ecolab-demo", demo)):
        html = embed(html, name, value)
    write("index.html", html)
    with ZipFile(DOCS / ARCHIVE, "w", compression=ZIP_DEFLATED) as backup:
        for path in BACKUP_FILES:
            backup.writestr(ZipInfo(path), backup_content(path), compress_type=ZIP_DEFLATED)
    print(f"Agent, Core y ZIP actualizados: {DOCS / ARCHIVE}")


def build_qr(config, output):
    portal = config["portal"]
    core = config["knowledgeBase"] + "core/"
    checks = {
        portal: "EcoLab Studio 5.3",
        portal + AGENT: "EcoLab Agent 5.3",
        core + "construir.txt": "CONSTRUIR",
        core + "mejorar.txt": "MEJORAR",
    }
    for url, expected in checks.items():
        try:
            with urllib.request.urlopen(url, timeout=15) as response:
                if expected not in response.read().decode("utf-8"):
                    raise ValueError("contenido distinto al esperado")
        except (OSError, ValueError) as error:
            raise SystemExit(f"No se verificó {url}: {error}") from error

    import qrcode

    output.mkdir(parents=True, exist_ok=True)
    qr = qrcode.QRCode(box_size=12, border=4)
    qr.add_data(portal)
    qr.make_image(fill_color="black", back_color="white").save(output / "QR_EcoLab.png")
    (output / "ENLACE.txt").write_text(portal + "\n", encoding="utf-8")
    print(f"QR verificado: {output.resolve()}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("zip", help="Regenera Agent, Core y ZIP de contingencia")
    qr_command = commands.add_parser("qr", help="Genera el QR del portal publicado")
    qr_command.add_argument("--out", type=Path, default=Path("distribucion"))
    args = parser.parse_args()
    config = studio_config()
    if args.command == "zip":
        build_backup(config)
    else:
        build_qr(config, args.out)
