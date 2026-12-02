"""Windows entry point: starts the server in-process and shows the editor in a WebView2 window.

The installed folder looks like this (see build.py and installer.iss):
    CPS.exe            this file, frozen by PyInstaller
    app/               web page, headers, starter files
    compilers/<id>/    one folder per g++ version chosen in the installer

    CPS.exe                 normal start
    CPS.exe --server-only   no window, used by the CI smoke test
"""
import os
import socket
import sys
import time
import urllib.request

HERE = os.path.dirname(sys.executable if getattr(sys, "frozen", False) else os.path.abspath(__file__))
if not os.path.isdir(os.path.join(HERE, "app")):  # running from the source tree
    HERE = os.path.dirname(HERE)
os.environ.setdefault("CPS_ROOT", os.path.join(HERE, "app"))
os.environ.setdefault("CPS_DATA", os.path.join(os.path.expanduser("~"), "CPS"))
PORT = int(os.environ.setdefault("CPS_PORT", "7777"))
URL = f"http://127.0.0.1:{PORT}/?app=win"


def already_running():
    try:
        with urllib.request.urlopen(f"http://127.0.0.1:{PORT}/api/info", timeout=1) as r:
            return r.status == 200
    except Exception:
        return False


def port_busy():
    with socket.socket() as s:
        return s.connect_ex(("127.0.0.1", PORT)) == 0


def log_to_file():
    """A windowed exe has no console, so keep the server's messages in ~/CPS/server.log."""
    if sys.stdout is None or not sys.stdout.isatty():
        os.makedirs(os.environ["CPS_DATA"], exist_ok=True)
        f = open(os.path.join(os.environ["CPS_DATA"], "server.log"), "w", encoding="utf-8", buffering=1)
        sys.stdout = sys.stderr = f


def main():
    log_to_file()
    srv = None
    if not already_running():
        if port_busy():
            fail(f"Port {PORT} is used by another program, so CPS can't start its local server.")
        import server  # noqa: E402  (needs the environment variables above)
        srv = server.start()

    if "--server-only" in sys.argv:
        while True:
            time.sleep(3600)

    try:
        import webview
        # Open files are saved by the page itself (autosave, and a beacon when the page goes away).
        webview.create_window("CPS", URL, width=1440, height=900, min_size=(820, 520),
                              background_color="#0a0a0a", text_select=True, zoomable=False)
        webview.start(private_mode=False, storage_path=os.path.join(os.environ["CPS_DATA"], ".webview"))
    except Exception as ex:  # no WebView2 runtime: use the browser instead
        print("window failed:", ex, flush=True)
        import webbrowser
        webbrowser.open(URL.replace("?app=win", ""))
        while srv:
            time.sleep(3600)
        return
    if srv:
        time.sleep(0.5)  # let the page's last save requests arrive
        srv.shutdown()


def fail(msg):
    try:
        import ctypes
        ctypes.windll.user32.MessageBoxW(None, msg, "CPS", 0x10)
    except Exception:
        print(msg)
    sys.exit(1)


if __name__ == "__main__":
    main()
