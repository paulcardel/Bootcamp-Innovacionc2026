#!/usr/bin/env python3
"""Empaqueta la contingencia local o crea el QR del portal verificado."""

import argparse
import json
from pathlib import Path
import urllib.request
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo


DOCS = Path(__file__).resolve().parents[1] / "docs"
STUDIO = DOCS / "index.html"
AGENT_BLOCK = '<script type="application/json" id="ecolab-agent">'
AGENT = "student/ACTIVAR_ECOLAB.md"
AGENT_TEXT = "student/ACTIVAR_ECOLAB.txt"
ARCHIVE = "student/kit-local.zip"
BACKUP_FILES = (
    "index.html",
    AGENT,
    AGENT_TEXT,
    "student/GUIA_RAPIDA.md",
    "student/Ficha_equipo.pdf",
    "student/Presentacion.pdf",
)


def studio_config():
    html = STUDIO.read_text(encoding="utf-8")
    return json.loads(html.split('id="ecolab-config">', 1)[1].split("</script>", 1)[0])


def backup_content(path):
    source = DOCS / path
    if source.suffix in {".html", ".md", ".txt"}:
        return source.read_text(encoding="utf-8").encode("utf-8")
    return source.read_bytes()


def build_backup(config):
    agent_bytes = backup_content(AGENT)
    agent = agent_bytes.decode("utf-8")
    for url in (config["portal"], config["knowledgeBase"]):
        if url not in agent:
            raise SystemExit(f"Actualiza {AGENT} con la dirección configurada en Studio: {url}")
    html = STUDIO.read_text(encoding="utf-8")
    head, block = html.split(AGENT_BLOCK, 1)
    _, tail = block.split("</script>", 1)
    embedded = json.dumps(agent, ensure_ascii=False).replace("<", "\\u003c")
    STUDIO.write_text(head + AGENT_BLOCK + embedded + "</script>" + tail,
                      encoding="utf-8", newline="\n")
    (DOCS / AGENT_TEXT).write_bytes(agent_bytes)
    with ZipFile(DOCS / ARCHIVE, "w", compression=ZIP_DEFLATED) as backup:
        for path in BACKUP_FILES:
            backup.writestr(ZipInfo(path), backup_content(path), compress_type=ZIP_DEFLATED)
    print(f"ZIP actualizado: {DOCS / ARCHIVE}")


def build_qr(config, output):
    portal = config["portal"]
    core = config["knowledgeBase"] + "core/"
    checks = {
        portal: "EcoLab Studio 5.2",
        portal + AGENT: "EcoLab Agent 5.2",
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
    commands.add_parser("zip", help="Actualiza el TXT y el ZIP de contingencia")
    qr_command = commands.add_parser("qr", help="Genera el QR del portal publicado")
    qr_command.add_argument("--out", type=Path, default=Path("distribucion"))
    args = parser.parse_args()
    config = studio_config()
    if args.command == "zip":
        build_backup(config)
    else:
        build_qr(config, args.out)
