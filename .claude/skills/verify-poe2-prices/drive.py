#!/usr/bin/python3
"""Conduce Precios de PoE2 en una pantalla virtual con portapapeles propio.

Usa el Python del sistema (/usr/bin/python3): necesita gi con Atspi.
Lee la ventana por accesibilidad, así que ve el mismo texto que un lector de pantalla.
"""
import argparse, json, os, re, shutil, signal, subprocess, sys, tempfile, time
from pathlib import Path

REPO = Path(__file__).resolve().parents[3]
BIN = REPO / "src-tauri/target/release/poe2-prices"
CAPTURES = REPO / "core/captures.json"
FIXTURES = Path(__file__).resolve().parent / "fixtures"
EVIDENCE = REPO / ".verify"
POINTER = EVIDENCE / "current"  # carpeta de la sesión en marcha
SOURCES = ["core", "src", "src-tauri/src", "src-tauri/Cargo.toml", "src-tauri/Cargo.lock", "src-tauri/tauri.conf.json", "src-tauri/capabilities", "package-lock.json"]


def die(message):
    sys.exit(f"ERROR: {message}")


def alive(pid):
    try:
        return Path(f"/proc/{pid}/stat").read_text().rsplit(")", 1)[1].split()[0] != "Z"
    except OSError:
        return False


def started(pid):
    """Momento de arranque: distingue el proceso de otro que herede su número."""
    return Path(f"/proc/{pid}/stat").read_text().rsplit(")", 1)[1].split()[19]


def ours(proc):
    return alive(proc["pid"]) and started(proc["pid"]) == proc["started"]


def load():
    if not POINTER.exists():
        die("no hay sesión. Ejecuta: drive.py up")
    return json.loads((Path(POINTER.read_text()) / "session.json").read_text())


def stale_sources():
    built = BIN.stat().st_mtime
    files = [f for s in SOURCES for f in ([REPO / s] if (REPO / s).is_file() else (REPO / s).rglob("*"))]
    return [str(f.relative_to(REPO)) for f in files if f.is_file() and f.suffix != ".md" and not f.name.endswith(".test.ts") and f.name not in ("demo.ts", "captures.json") and f.stat().st_mtime > built]


def wait_for(check, seconds, what):
    end = time.monotonic() + seconds
    while time.monotonic() < end:
        value = check()
        if value:
            return value
        time.sleep(0.1)
    die(f"tras {seconds} s no aparece: {what}")


# --- Sesión ----------------------------------------------------------------

def up(args):
    if POINTER.exists():
        die(f"ya hay una sesión en {POINTER.read_text()}. Ejecuta: drive.py down")
    if not BIN.exists() or stale_sources():
        print("Compilando el binario...", flush=True)
        build = subprocess.run(["mise", "exec", "--", "npm", "run", "tauri", "build", "--", "--no-bundle"], cwd=REPO, capture_output=True, text=True)
        if build.returncode:
            die("no compila:\n" + build.stderr[-3000:])
        os.utime(BIN)  # cargo no toca el binario si el cambio no le afecta

    run = Path(tempfile.mkdtemp(prefix="vpoe2-"))
    for name in ("run", "cache", "data", "config"):
        (run / name).mkdir(mode=0o700)
    session = {"dir": str(run), "procs": {}, "env": {}, "offline": args.offline}
    EVIDENCE.mkdir(exist_ok=True)
    POINTER.write_text(str(run))
    save(session)

    if args.cache_hours is not None:
        seed_cache(run / "cache/local.poe2-prices", args.cache_hours)

    env = {k: v for k, v in os.environ.items() if k not in ("WAYLAND_DISPLAY", "DISPLAY", "HYPRLAND_INSTANCE_SIGNATURE", "SWAYSOCK", "AT_SPI_BUS_ADDRESS", "DBUS_SESSION_BUS_ADDRESS")}
    env |= {"XDG_RUNTIME_DIR": f"{run}/run", "XDG_CACHE_HOME": f"{run}/cache", "XDG_DATA_HOME": f"{run}/data", "XDG_CONFIG_HOME": f"{run}/config",
            "ATSPI_DBUS_IMPLEMENTATION": "dbus-daemon",  # el otro, dbus-broker, usaría el systemd del usuario
            "DBUS_SESSION_BUS_ADDRESS": f"unix:path={run}/run/bus"}
    spawn(session, "dbus", ["dbus-daemon", "--session", "--nofork", "--nopidfile", f"--address=unix:path={run}/run/bus"], env)
    wait_for(lambda: (run / "run/bus").exists(), 5, "bus de sesión")

    (run / "sway.conf").write_text(f"output HEADLESS-1 resolution {args.size}\ndefault_border none\nexec sh -c 'echo $WAYLAND_DISPLAY > {run}/display'\n")
    spawn(session, "sway", ["sway", "-c", f"{run}/sway.conf"], env | {"WLR_BACKENDS": "headless", "WLR_LIBINPUT_NO_DEVICES": "1", "WLR_RENDERER": "pixman"})
    display = run / "display"
    wait_for(lambda: display.exists() and display.read_text().strip(), 10, "pantalla virtual")
    env["WAYLAND_DISPLAY"] = display.read_text().strip()
    session["env"] = env
    save(session)

    if args.no_wl_paste:
        # Un PATH con lo que la app ejecuta, menos wl-paste.
        (run / "bin").mkdir()
        for tool in ("sh", "cat", "timeout"):
            (run / "bin" / tool).symlink_to(shutil.which(tool))
        session["app_path"] = f"{run}/bin"
    launch(session)
    print(f"LISTA. Sesión en {run}")


def launch(session):
    env = session["env"] | {"GDK_BACKEND": "wayland", "WEBKIT_DISABLE_DMABUF_RENDERER": "1"}
    command = [str(BIN)]
    if "app_path" in session:
        command = ["env", f"PATH={session['app_path']}", *command]
    if session["offline"]:
        # Sin red de verdad: espacio de red vacío, con el mismo usuario para que el bus lo acepte.
        command = ["unshare", "--user", "--net", "--map-current-user", *command]
    spawn(session, "app", command, env)
    os.environ.clear()
    os.environ.update(session["env"])

    # Leer la ventana mientras se llena el selector lo deja sin opciones toda la sesión: WebKit se queda
    # con la primera lectura. Por eso se espera, sin mirar, a que la lista de ligas haya llegado.
    leagues = Path(session["dir"], "cache/local.poe2-prices/leagues.json")
    if not session["offline"]:
        wait_for(leagues.exists, 25, "lista de ligas de poe.ninja. ¿Hay red?")
    time.sleep(1.5)
    wait_for(lambda: has(r"Última lectura"), 20, "ventana")
    wait_for(lambda: has(r"Última lectura") and not has(r"Cargando…"), 40, "fin de la carga de precios")
    if leagues.exists() and not has(r"menu item: (?!Automática|Divine|Chaos|Exalted)"):
        die("el selector de liga se lee vacío. Ejecuta down y up otra vez")
    if "app_path" not in session:
        wait_for(lambda: watcher(session), 5, "wl-paste de la app")


def stop(proc):
    if not ours(proc):
        return
    os.kill(proc["pid"], signal.SIGTERM)
    for _ in range(30):
        if not alive(proc["pid"]):
            return
        time.sleep(0.1)
    os.killpg(proc["pid"], signal.SIGKILL)


def restart(_):
    """Cierra y abre la app con los mismos datos, como haría el usuario."""
    session = load()
    stop(session["procs"]["app"])
    launch(session)
    print("LISTA, reabierta")


def seed_cache(target, hours):
    """Copia la caché del prototipo o de la última prueba con red, con la antigüedad pedida."""
    source = EVIDENCE / "cache-seed"
    if not source.exists():
        die("no hay caché de partida. Haz antes una sesión con red: drive.py up && drive.py down")
    target.mkdir(parents=True)
    at = int((time.time() - hours * 3600) * 1000)
    for file in source.glob("*.json"):
        (target / file.name).write_text(json.dumps(json.loads(file.read_text()) | {"at": at}))


def spawn(session, name, command, env):
    log = open(f"{session['dir']}/{name}.log", "w")
    child = subprocess.Popen(command, env=env, stdin=subprocess.DEVNULL, stdout=log, stderr=log, start_new_session=True)
    session["procs"][name] = {"pid": child.pid, "started": started(child.pid)}
    save(session)


def save(session):
    Path(session["dir"], "session.json").write_text(json.dumps(session))


def watcher(session):
    """Los wl-paste que ha lanzado esta app, nunca los del escritorio."""
    app = session["procs"]["app"]["pid"]
    out = subprocess.run(["pgrep", "-P", str(app), "-x", "wl-paste"], capture_output=True, text=True).stdout
    return [int(p) for p in out.split()]


def doctor(_):
    session = load()
    checks = {f"proceso {n}": ours(p) for n, p in session["procs"].items()}
    checks["binario al día"] = BIN.exists() and not stale_sources()
    checks["portapapeles aislado"] = session["env"].get("WAYLAND_DISPLAY") and session["env"]["XDG_RUNTIME_DIR"].startswith(session["dir"])
    if all(checks.values()):
        checks["un solo wl-paste"] = len(watcher(session)) == (0 if "app_path" in session else 1)
        checks["ventana legible"] = has(r"Última lectura")
    for name, ok in checks.items():
        print("ok   " if ok else "FALLO", name)
    sys.exit(0 if all(checks.values()) else 1)


def down(_):
    session = load()
    run = Path(session["dir"])
    cache = run / "cache/local.poe2-prices"
    if not session["offline"] and (cache / "leagues.json").exists():
        # Solo la liga inicial: así las demás sirven para probar "sin precios guardados".
        first = json.loads((cache / "leagues.json").read_text())["data"][0]["id"]
        shutil.rmtree(EVIDENCE / "cache-seed", ignore_errors=True)
        (EVIDENCE / "cache-seed").mkdir()
        for file in [cache / "leagues.json", *cache.glob(f"{first.replace(' ', '%20')}-*.json")]:
            shutil.copy(file, EVIDENCE / "cache-seed")
    for name in ("app", "sway", "dbus"):
        if name in session["procs"]:
            stop(session["procs"][name])
    # wl-copy y los servicios de accesibilidad se separan de su padre: se reconocen por la carpeta de la sesión.
    for entry in Path("/proc").iterdir():
        if entry.name.isdigit() and int(entry.name) != os.getpid():
            try:
                if f"XDG_RUNTIME_DIR={run}/run".encode() in (entry / "environ").read_bytes().split(b"\0"):
                    os.kill(int(entry.name), signal.SIGKILL)
            except OSError:
                pass
    shutil.rmtree(run, ignore_errors=True)
    POINTER.unlink()
    print(f"Cerrada. Las pruebas siguen en {EVIDENCE}")


# --- Ventana ---------------------------------------------------------------

def nodes():
    import gi
    gi.require_version("Atspi", "2.0")
    from gi.repository import Atspi

    def walk(node, depth):
        if node is None:
            return
        yield node, depth
        if node.get_role_name() == "list item":
            return  # su texto ya incluye el de sus hijos
        for i in range(node.get_child_count()):
            yield from walk(node.get_child_at_index(i), depth + 1)

    desktop = Atspi.get_desktop(0)
    for i in range(desktop.get_child_count()):
        app = desktop.get_child_at_index(i)
        if app and app.get_name() == "poe2-prices":
            yield from walk(app, 0)


def describe(node):
    from gi.repository import Atspi
    text = node.get_name() or ""
    iface = node.get_text_iface()
    if iface:
        text = Atspi.Text.get_text(iface, 0, -1) or text
    states = node.get_state_set()
    flags = [n for n, s in (("desactivado", Atspi.StateType.ENABLED),) if node.get_role_name() == "button" and not states.contains(s)]
    if node.get_role_name() == "menu item" and states.contains(Atspi.StateType.SELECTED):
        flags.append("elegida")
    return " | ".join(l.strip() for l in text.replace("\ufffc", "").splitlines() if l.strip()), flags


def tree():
    """Lectura completa de la ventana. Si cambia a media lectura, vuelve a empezar."""
    from gi.repository import GLib
    for _ in range(20):
        out = []
        try:
            for node, depth in nodes():
                text, flags = describe(node)
                if text and node.get_role_name() != "panel":  # un panel solo repite lo que contiene
                    out.append(f"{'  ' * depth}{node.get_role_name()}: {text}{' [' + ', '.join(flags) + ']' if flags else ''}")
            return out
        except (GLib.Error, AttributeError):  # un nodo desapareció
            time.sleep(0.05)
    die("la ventana no deja de cambiar o no responde")


def has(pattern):
    return next((line.strip() for line in tree() if re.search(pattern, line)), None)


def show(_):
    print("\n".join(tree()))


def expect(args):
    if args.absent:
        # El pie siempre está: sin él, la lectura no sirve para afirmar una ausencia.
        wait_for(lambda: has(r"Son precios de anuncios") and not has(args.pattern), args.timeout, f"desaparición de /{args.pattern}/")
        print(f"ok, ausente: {args.pattern}")
    else:
        print("ok:", wait_for(lambda: has(args.pattern), args.timeout, f"/{args.pattern}/"))


def click(args):
    for node, _ in nodes():
        role = node.get_role_name()
        if role not in ("button", "menu item", "unknown") or args.name not in describe(node)[0]:
            continue
        if "desactivado" in describe(node)[1]:
            die(f"el botón {args.name!r} está desactivado")
        if role == "unknown":  # el <summary> de un grupo: WebKit anuncia una acción que no hace nada
            node.get_component_iface().grab_focus()
            press("Return")
        else:
            node.get_action_iface().do_action(0)
        print(f"pulsado: {role} {args.name}")
        return
    die(f"no hay ningún control con el nombre {args.name!r}")


def copy(args):
    captures = json.loads(CAPTURES.read_text())
    texts = []
    for item in args.items:
        if item == "-":
            texts.append(sys.stdin.read())
        elif re.fullmatch(r"\d+(-\d+)?", item):
            first, _, last = item.partition("-")
            texts += [c["raw"] for c in captures[int(first):int(last or first) + 1]]
        else:
            fixture = FIXTURES / f"{item}.txt"
            texts.append((fixture if fixture.exists() else Path(item)).read_text())
    for text in texts:
        subprocess.run(["wl-copy", "--type", args.type], input=text.encode(), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=True)
        time.sleep(0.2)  # más rápido que esto, wl-paste puede saltarse una copia
    print(f"copiados: {len(texts)}")


def press(combo):
    # La espera inicial da tiempo a que la ventana vea el teclado virtual, que nace con cada wtype.
    command = ["wtype", "-s", "800"]
    *mods, name = combo.split("+")
    for mod in mods:
        command += ["-M", mod, "-s", "50"]
    command += ["-k", name, "-s", "50"]
    for mod in reversed(mods):
        command += ["-m", mod]
    subprocess.run(command, check=True)


def key(args):
    press(args.combo)
    print(f"tecla: {args.combo}")


def proof(args):
    target = EVIDENCE / args.name
    target.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(["grim", f"{target}.png"], check=True)
    Path(f"{target}.txt").write_text("\n".join(tree()) + "\n")
    print(f"{target}.png\n{target}.txt")


def kill_watcher(_):
    session = load()
    for pid in watcher(session):
        os.kill(pid, signal.SIGKILL)
        print(f"terminado el wl-paste de la app ({pid})")


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    commands = parser.add_subparsers(required=True, metavar="orden")

    def command(name, run, text):
        sub = commands.add_parser(name, help=text)
        sub.set_defaults(run=run)
        return sub

    sub = command("up", up, "compila si hace falta y abre la app en una pantalla virtual")
    sub.add_argument("--offline", action="store_true", help="sin red")
    sub.add_argument("--cache-hours", type=float, help="empieza con precios guardados de esta antigüedad")
    sub.add_argument("--size", default="440x760")
    sub.add_argument("--no-wl-paste", action="store_true", help="como si wl-clipboard no estuviera instalado")
    command("restart", restart, "cierra y vuelve a abrir la app con los mismos datos")
    command("doctor", doctor, "comprueba la sesión sin cambiar nada")
    command("down", down, "cierra solo lo que abrió esta sesión")
    command("tree", show, "imprime el texto de la ventana")
    sub = command("expect", expect, "espera a que una línea de tree cumpla la expresión regular")
    sub.add_argument("pattern")
    sub.add_argument("--absent", action="store_true")
    sub.add_argument("--timeout", type=float, default=5)
    sub = command("click", click, "pulsa un control por su nombre")
    sub.add_argument("name")
    sub = command("copy", copy, "copia textos como haría el juego: índices de core/captures.json, nombres de fixtures/, archivos o -")
    sub.add_argument("items", nargs="+")
    sub.add_argument("--type", default="text/plain;charset=utf-8")
    sub = command("key", key, "pulsa una tecla, por ejemplo ctrl+z")
    sub.add_argument("combo")
    sub = command("proof", proof, "guarda captura y texto en .verify/<nombre>")
    sub.add_argument("name")
    command("kill-watcher", kill_watcher, "mata el wl-paste de la app para probar el aviso")

    args = parser.parse_args()
    if args.run not in (up, down):
        os.environ.update(load()["env"])
    args.run(args)


if __name__ == "__main__":
    main()
