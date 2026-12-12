"""Exporta las colecciones de Steam del PC a data/collections.json y las sube a GitHub.

Steam guarda las colecciones en local (no salen en la API web), en:
  <Steam>/userdata/<cuenta>/config/cloudstorage/cloud-storage-namespace-1.json

Uso:
  python scripts/sync-colecciones.py            # exporta y hace commit + push si hay cambios
  python scripts/sync-colecciones.py --no-push  # solo exporta
"""
import json
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

CUENTA = "164142510"  # carpeta de userdata de la cuenta de Álvaro

# clave interna -> nombre de la colección en Steam (sin distinguir mayúsculas)
COLECCIONES = {
    "completados": "COMPLETADOS",
    "completando": "COMPLETANDO AHORA",
    "acompletar": "Juegos a Completar",
    "buenos": "Juegos buenos",
}

REPO = Path(__file__).resolve().parent.parent
SALIDA = REPO / "data" / "collections.json"


def ruta_steam() -> Path:
    try:
        import winreg

        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, r"Software\Valve\Steam") as k:
            return Path(winreg.QueryValueEx(k, "SteamPath")[0])
    except OSError:
        return Path(r"C:\Program Files (x86)\Steam")


def leer_colecciones() -> dict:
    fichero = ruta_steam() / "userdata" / CUENTA / "config" / "cloudstorage" / "cloud-storage-namespace-1.json"
    datos = json.loads(fichero.read_text(encoding="utf-8"))
    por_nombre = {}
    for clave, entrada in datos:
        if not clave.startswith("user-collections.") or entrada.get("is_deleted") or not entrada.get("value"):
            continue
        valor = json.loads(entrada["value"])
        por_nombre[valor.get("name", "").strip().lower()] = valor

    resultado = {}
    for clave, nombre in COLECCIONES.items():
        col = por_nombre.get(nombre.lower())
        resultado[clave] = sorted(set(col.get("added", []))) if col else []
    return resultado


def git(*args: str) -> subprocess.CompletedProcess:
    # CREATE_NO_WINDOW: la tarea programada corre con pythonw, y sin esto cada git abre una consola
    # que roba el foco (saca de los juegos a pantalla completa).
    return subprocess.run(
        ["git", *args],
        cwd=REPO,
        capture_output=True,
        text=True,
        creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
    )


def main() -> int:
    push = "--no-push" not in sys.argv
    tiene_remoto = bool(git("remote").stdout.strip())
    if push and tiene_remoto:
        git("pull", "--rebase", "--autostash", "-q")

    colecciones = leer_colecciones()
    anterior = {}
    if SALIDA.exists():
        anterior = json.loads(SALIDA.read_text(encoding="utf-8")).get("collections", {})

    if anterior == colecciones:
        print("Colecciones sin cambios.")
        return 0

    SALIDA.parent.mkdir(parents=True, exist_ok=True)
    SALIDA.write_text(
        json.dumps(
            {"updated": datetime.now(timezone.utc).isoformat(timespec="seconds"), "collections": colecciones},
            ensure_ascii=False,
            indent=1,
        ),
        encoding="utf-8",
    )
    print("Colecciones exportadas:", {k: len(v) for k, v in colecciones.items()})

    if push and tiene_remoto:
        git("add", str(SALIDA))
        git("commit", "-q", "-m", "Colecciones actualizadas desde el PC")
        r = git("push", "-q")
        print("Subido a GitHub." if r.returncode == 0 else "Error al subir: " + r.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
