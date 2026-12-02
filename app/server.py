#!/usr/bin/env python3
"""Local server for CPS: compiles and runs C++ solutions against test inputs.

    python3 server.py            # opens http://127.0.0.1:7777
    python3 server.py --no-open

Standard library only. Needs a C++ compiler: the Windows build ships g++, on a Mac Apple clang
from the Command Line Tools works and Homebrew g++ is preferred.
"""
import hashlib
import json
import os
import platform
import re
import shutil
import signal
import subprocess
import sys
import tempfile
import threading
import time
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs

ROOT = os.environ.get("CPS_ROOT") or os.path.dirname(os.path.abspath(__file__))
WEB = os.path.join(ROOT, "web")
INCLUDE = os.path.join(ROOT, "include")
DATA = os.path.expanduser(os.environ.get("CPS_DATA", os.path.join(ROOT, ".data")))
CACHE = os.path.join(DATA, ".cache")
BIN_DIR = os.path.join(CACHE, "bin")
PCH_ROOT = os.path.join(CACHE, "pch")
TEMPLATE_FILE = os.path.join(DATA, "template.cpp")
CONFIG_FILE = os.path.join(DATA, "config.json")
DEFAULT_WS = os.path.join(DATA, "code")
PORT = int(os.environ.get("CPS_PORT", "7777"))
IS_MAC = platform.system() == "Darwin"
IS_WIN = os.name == "nt"
if not IS_WIN:
    import resource
# Keep compiler and program windows from flashing up when the app runs without a console.
NOWIN = {"creationflags": 0x08000000} if IS_WIN else {}  # CREATE_NO_WINDOW
EXE = ".exe" if IS_WIN else ""
OUT_LIMIT = 16 * 1024 * 1024
SHOW_LIMIT = 256 * 1024

for d in (DATA, BIN_DIR, PCH_ROOT):
    os.makedirs(d, exist_ok=True)
if not os.path.exists(TEMPLATE_FILE) and os.path.exists(os.path.join(ROOT, "template.cpp")):
    shutil.copy(os.path.join(ROOT, "template.cpp"), TEMPLATE_FILE)

def read_text(path):
    with open(path, encoding="utf-8", errors="replace") as f:
        return f.read()


def write_text(path, text):
    with open(path, "w", encoding="utf-8", newline="") as f:
        f.write(text)


def sh(cmd, **kw):
    """subprocess.run that always decodes output as UTF-8 (Windows would use the ANSI code page)."""
    return subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace", **NOWIN, **kw)

# --- compilers ---

def _version(cmd):
    try:
        out = sh([cmd, "--version"], timeout=10)
        return (out.stdout or out.stderr).splitlines()[0]
    except Exception:
        return None


def _which_all(name):
    extra = ["/opt/homebrew/bin", "/usr/local/bin", os.path.expanduser("~/.homebrew/bin"),
             "/home/linuxbrew/.linuxbrew/bin"]
    path = os.environ.get("PATH", "") + os.pathsep + os.pathsep.join(extra)
    return shutil.which(name, path=path)


def _short_version(v):
    """'g++ (Ubuntu 13.3.0-6ubuntu2) 13.3.0' -> 'GCC 13.3.0', 'Apple clang version 17.0.0 (...)' -> 'Apple clang 17.0.0'."""
    nums = re.findall(r"\b\d+\.\d+(?:\.\d+)?\b", v)
    if "clang" in v.lower():
        name = "Apple clang" if "apple" in v.lower() else "clang"
        num = nums[0] if nums else ""
    else:
        name, num = "GCC", nums[-1] if nums else ""
    return f"{name} {num}".strip()


def _bundled():
    """Compilers shipped with the Windows app: compilers/<id>/bin/g++.exe, labelled by cps-compiler.json."""
    out = []
    for base in (os.path.dirname(ROOT), ROOT):
        folder = os.path.join(base, "compilers")
        if not os.path.isdir(folder):
            continue
        for name in sorted(os.listdir(folder)):
            gxx = os.path.join(folder, name, "bin", "g++" + EXE)
            if not os.path.isfile(gxx):
                continue
            meta = {}
            try:
                meta = json.loads(read_text(os.path.join(folder, name, "cps-compiler.json")))
            except (OSError, ValueError):
                pass
            out.append((meta.get("rank", 50), name, meta.get("label"), gxx))
        break
    return [(name, label, gxx) for _, name, label, gxx in sorted(out)]


def detect_compilers():
    """Every C++ compiler we can find, best first. The user picks one in Settings."""
    cands = []  # (id, label or None, path)
    if os.environ.get("CPS_CXX"):
        cands.append(("custom", None, os.environ["CPS_CXX"]))
    bundled = _bundled()
    cands += bundled
    # On Windows the installed compilers are all we use: a clang or another MinGW on the PATH
    # may expect Visual Studio's headers or other DLLs and break in confusing ways.
    if not (IS_WIN and bundled):
        for ver in range(20, 8, -1):  # Homebrew GCC: same compiler family as Codeforces
            p = _which_all(f"g++-{ver}")
            if p:
                cands.append((f"g++-{ver}", None, p))
        for name in (("g++",) if IS_WIN else ("g++", "clang++", "c++")):
            p = _which_all(name)
            if p:
                cands.append((name, None, p))
    found, seen, ids = [], set(), set()
    for cid, label, path in cands:
        real = os.path.realpath(path)
        if real in seen:
            continue
        v = _version(path)
        if not v:
            continue
        kind = "clang" if "clang" in v.lower() else "gcc"
        if cid != "custom" and any(c["version"] == v for c in found):
            continue  # the same compiler under another name (on a Mac, g++ and c++ are clang)
        seen.add(real)
        while cid in ids:
            cid += "+"
        ids.add(cid)
        short = _short_version(v)
        found.append({"id": cid, "path": path, "kind": kind, "version": v,
                      "label": label or (f"{short} ({os.path.basename(path)})")})
    return found


ALL_COMPILERS = detect_compilers()


def current_compiler():
    """The compiler chosen in Settings, or the best one found. Returned as (path, kind, version)."""
    want = (CONFIG.get("settings") or {}).get("compiler") if "CONFIG" in globals() else None
    c = next((c for c in ALL_COMPILERS if c["id"] == want), None) or (ALL_COMPILERS[0] if ALL_COMPILERS else None)
    return (c["path"], c["kind"], c["version"]) if c else None


def clang_compiler():
    c = next((c for c in ALL_COMPILERS if c["kind"] == "clang"), None)
    return (c["path"], c["kind"], c["version"]) if c else None


STD_FLAGS = ["-std=c++17", "-O2", "-DLOCAL"]
if IS_WIN:
    # MinGW has no AddressSanitizer and no UBSan runtime. Undefined behaviour (int overflow, bad shifts)
    # traps instead, the STL checks container indexes, and cps_crash.h prints addresses for addr2line.
    SAN_FLAGS = ["-std=c++17", "-O1", "-g", "-DLOCAL", "-fsanitize=undefined",
                 "-fsanitize-undefined-trap-on-error", "-D_GLIBCXX_ASSERTIONS", "-fno-omit-frame-pointer"]
else:
    SAN_FLAGS = ["-std=c++17", "-O1", "-g", "-DLOCAL", "-fsanitize=address,undefined",
                 "-fno-omit-frame-pointer", "-fno-sanitize-recover=undefined"]
WARN_FLAGS = ["-Wall", "-Wextra", "-Wno-unused-parameter", "-Wno-sign-compare"]


def compiler_env(comp):
    """Put the compiler's own bin folder first on PATH, so it finds its own tools and DLLs
    even when another MinGW is installed on the machine."""
    env = dict(os.environ)
    env["PATH"] = os.path.dirname(comp[0]) + os.pathsep + env.get("PATH", "")
    return env


def pick_compiler(sanitize):
    main = current_compiler()
    if sanitize and IS_MAC and main and main[1] == "gcc" and clang_compiler():
        return clang_compiler()  # GCC on Apple Silicon ships without AddressSanitizer
    return main


def link_flags():
    """256 MB stack like Codeforces, so deep recursion behaves the same as on the judge."""
    if IS_MAC:
        return ["-Wl,-stack_size,0x10000000"]
    if IS_WIN:
        # static: no DLLs to find at run time. Fixed base: crash addresses map straight to addr2line.
        return ["-static", "-Wl,--stack,268435456", "-Wl,--disable-dynamicbase"]
    return []

# --- PCH ---

SHIM = r"""#ifndef CPS_BITS_STDCXX_SHIM
#define CPS_BITS_STDCXX_SHIM
#if defined(__has_include_next) && __has_include_next(<bits/stdc++.h>)
#include_next <bits/stdc++.h>
#else
#include <algorithm>
#include <array>
#include <bitset>
#include <cassert>
#include <cctype>
#include <chrono>
#include <climits>
#include <cmath>
#include <complex>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <deque>
#include <functional>
#include <iomanip>
#include <iostream>
#include <iterator>
#include <limits>
#include <list>
#include <map>
#include <memory>
#include <numeric>
#include <optional>
#include <queue>
#include <random>
#include <set>
#include <sstream>
#include <stack>
#include <string>
#include <string_view>
#include <tuple>
#include <unordered_map>
#include <unordered_set>
#include <utility>
#include <variant>
#include <vector>
#endif
#if defined(LOCAL) && defined(CPS_PCH)
#include "cps_debug_impl.h"
#endif
#endif
"""

_pch_lock = threading.Lock()
_pch_state = {}


def pch_for(comp, base_flags):
    """Precompile bits/stdc++.h once per compiler and flag set; this is what keeps builds under a second."""
    cxx, kind, _ = comp
    # Anything baked into the PCH is part of the key, so an updated header gets a fresh PCH.
    deps = "".join(f"{n}:{os.path.getmtime(os.path.join(INCLUDE, n))};" for n in sorted(os.listdir(INCLUDE))
                   if n.endswith(".h"))
    key = hashlib.sha1((cxx + "|" + comp[2] + "|" + " ".join(base_flags) + "|" + SHIM + "|" + deps)
                       .encode()).hexdigest()[:12]
    with _pch_lock:
        st = _pch_state.get(key)
        if st is not None:
            return st
        d = os.path.join(PCH_ROOT, key)
        bits = os.path.join(d, "bits")
        os.makedirs(bits, exist_ok=True)
        hdr = os.path.join(bits, "stdc++.h")
        out = hdr + (".gch" if kind == "gcc" else ".pch")
        try:
            same = read_text(hdr) == SHIM
        except OSError:
            same = False
        if not same:  # clang rejects a PCH whose header is newer, so only write when it changed
            write_text(hdr, SHIM)
            if os.path.exists(out):
                os.remove(out)
        ok = os.path.exists(out) and os.path.getmtime(out) >= os.path.getmtime(hdr)
        if not ok:
            t = time.time()
            r = sh([cxx, *base_flags, "-DCPS_PCH", "-I", INCLUDE, "-x", "c++-header", hdr, "-o", out],
                   env=compiler_env(comp))
            ok = r.returncode == 0
            print(f"[pch] {os.path.basename(cxx)} {' '.join(base_flags)} -> "
                  f"{'ok' if ok else 'FAILED'} in {time.time() - t:.1f}s", flush=True)
            if not ok:
                print(r.stderr[-2000:], flush=True)
        st = {"dir": d, "file": out, "ok": ok, "kind": kind, "key": key}
        _pch_state[key] = st
        return st


def drop_pch(st):
    """Forget a PCH the compiler rejected so the next pch_for() rebuilds it."""
    with _pch_lock:
        _pch_state.pop(st.get("key"), None)
        try:
            os.remove(st["file"])
        except OSError:
            pass


def pch_flags(st):
    if not st:
        return []
    if not st["ok"]:  # still put the shim on the path: Apple clang has no bits/stdc++.h of its own
        return ["-I", st["dir"]]
    if st["kind"] == "gcc":
        return ["-DCPS_PCH", "-I", st["dir"], "-include", "bits/stdc++.h"]
    return ["-DCPS_PCH", "-I", st["dir"], "-include-pch", st["file"]]

# --- compile/run ---

_compile_locks = {}
_compile_locks_guard = threading.Lock()


NO_COMPILER = ("No C++ compiler found. Run `xcode-select --install` in Terminal, then restart CPS."
               if IS_MAC else "No C++ compiler found. The mingw folder next to CPS.exe is missing; "
               "download CPS again." if IS_WIN else "No C++ compiler found. Install g++.")


def compile_code(code, sanitize):
    comp = pick_compiler(sanitize)
    if not comp:
        return {"ok": False, "log": NO_COMPILER, "ms": 0}
    base = SAN_FLAGS if sanitize else STD_FLAGS
    st = pch_for(comp, base)
    key = hashlib.sha1((comp[0] + "|" + " ".join(base) + "|" + code).encode()).hexdigest()[:16]
    exe = os.path.join(BIN_DIR, key + EXE)
    with _compile_locks_guard:
        lock = _compile_locks.setdefault(key, threading.Lock())
    with lock:
        if os.path.exists(exe):
            return {"ok": True, "exe": exe, "log": "", "ms": 0, "cached": True,
                    "cmd": os.path.basename(comp[0]), "comp": comp}
        src_dir = tempfile.mkdtemp(prefix="cps-")
        src = os.path.join(src_dir, "main.cpp")
        write_text(src, code)
        # Flushes output when the program crashes. Sanitizer builds on Mac/Linux have their own handlers.
        crash_hook = [] if sanitize and not IS_WIN else ["-include", "cps_crash.h"]
        tmp = exe[:-len(EXE)] + ".tmp" + EXE if EXE else exe + ".tmp"
        # On macOS line numbers live in the .o file, not the program. A one-step build deletes the
        # .o, so AddressSanitizer reports would have no lines: build sanitizer runs in two steps and
        # keep the debug info next to the program with dsymutil.
        two_step = sanitize and IS_MAC
        obj = os.path.join(src_dir, "main.o")

        def build(st):
            common = [comp[0], *base, *WARN_FLAGS, "-I", INCLUDE, *pch_flags(st), *crash_hook, src]
            if not two_step:
                return sh([*common, "-o", tmp, *link_flags()], env=compiler_env(comp))
            r = sh([*common, "-c", "-o", obj])
            if r.returncode != 0:
                return r
            r = sh([comp[0], *base, obj, "-o", tmp, *link_flags()])
            if r.returncode == 0:
                try:
                    sh(["dsymutil", tmp, "-o", exe + ".dSYM"], timeout=60)
                except (OSError, subprocess.TimeoutExpired):
                    pass
            return r

        t = time.perf_counter()
        r = build(st)
        if r.returncode != 0 and st and st["ok"] and re.search(
                r"precompiled header|PCH file|\.pch'? (was|is)|\.gch", r.stderr or ""):
            print("[pch] rejected by the compiler, rebuilding", flush=True)
            drop_pch(st)
            st = pch_for(comp, base)
            r = build(st)
        ms = int((time.perf_counter() - t) * 1000)
        log = clean_paths((r.stderr or "").replace(src, "main.cpp"))
        shutil.rmtree(src_dir, ignore_errors=True)
        if r.returncode != 0:
            return {"ok": False, "log": log, "ms": ms}
        for attempt in range(20):  # antivirus scanners on Windows briefly lock new .exe files
            try:
                os.replace(tmp, exe)
                break
            except PermissionError:
                if attempt == 19:
                    raise
                time.sleep(0.1)
        return {"ok": True, "exe": exe, "log": log, "ms": ms, "cached": False,
                "cmd": os.path.basename(comp[0]), "comp": comp}


def clean_paths(text):
    """Replace the temporary source path (cps-xxxx/main.cpp) in compiler and sanitizer output."""
    text = re.sub(r"[A-Za-z]:[\\/](?:[^\\/:*?\"<>|\r\n]*[\\/])*cps-[A-Za-z0-9_]+[\\/]main\.cpp", "main.cpp", text)
    return re.sub(r"[^\s:()\"']*cps-[A-Za-z0-9_]+/main\.cpp", "main.cpp", text)


def _limits():
    try:
        os.setsid()
    except Exception:
        pass
    try:
        resource.setrlimit(resource.RLIMIT_STACK, (resource.RLIM_INFINITY, resource.RLIM_INFINITY))
    except Exception:
        try:
            resource.setrlimit(resource.RLIMIT_STACK, (512 << 20, 512 << 20))
        except Exception:
            pass


def _read(path, limit):
    with open(path, "rb") as f:
        data = f.read(limit + 1)
    cut = len(data) > limit
    return data[:limit].decode("utf-8", "replace"), cut


MEM_HINT = ": out-of-bounds access (index too large or negative) or very deep recursion"
SIGNAL_HINTS = {"SIGSEGV": MEM_HINT, "SIGBUS": MEM_HINT,
                "SIGABRT": ": failed assert or uncaught exception",
                "SIGFPE": ": division by zero",
                "SIGILL": ": a function that should return a value doesn't, or the sanitizer stopped it"}
# Windows reports crashes as NTSTATUS exit codes instead of signals.
WIN_CRASHES = {
    0xC0000005: "Access violation" + MEM_HINT,
    0xC00000FD: "Stack overflow: recursion too deep",
    0xC0000094: "Division by zero",
    0xC0000095: "Integer overflow in division (INT_MIN / -1)",
    0xC000008E: "Floating-point division by zero",
    0xC000001D: "Illegal instruction: a function that should return a value doesn't, or the sanitizer stopped it",
    0xC0000409: "Program aborted (failed check or uncaught exception)",
    0xC0000374: "Heap corruption: writing outside an array or freeing memory twice",
    0xC0000017: "Out of memory",
    3: "abort(): failed assert or uncaught exception",
}


def _win_usage(handle):
    """CPU seconds and peak memory (KB) of a finished Windows process."""
    import ctypes
    from ctypes import wintypes
    k32 = ctypes.WinDLL("kernel32", use_last_error=True)
    ft = [wintypes.FILETIME() for _ in range(4)]
    cpu = 0.0
    if k32.GetProcessTimes(wintypes.HANDLE(int(handle)), *(ctypes.byref(f) for f in ft)):
        ticks = lambda f: (f.dwHighDateTime << 32) | f.dwLowDateTime  # noqa: E731  (100 ns units)
        cpu = (ticks(ft[2]) + ticks(ft[3])) / 1e7

    class PMC(ctypes.Structure):
        _fields_ = [("cb", wintypes.DWORD), ("PageFaultCount", wintypes.DWORD),
                    ("PeakWorkingSetSize", ctypes.c_size_t), ("WorkingSetSize", ctypes.c_size_t),
                    ("QuotaPeakPagedPoolUsage", ctypes.c_size_t), ("QuotaPagedPoolUsage", ctypes.c_size_t),
                    ("QuotaPeakNonPagedPoolUsage", ctypes.c_size_t), ("QuotaNonPagedPoolUsage", ctypes.c_size_t),
                    ("PagefileUsage", ctypes.c_size_t), ("PeakPagefileUsage", ctypes.c_size_t)]
    pmc = PMC()
    pmc.cb = ctypes.sizeof(PMC)
    mem = 0
    if k32.K32GetProcessMemoryInfo(wintypes.HANDLE(int(handle)), ctypes.byref(pmc), pmc.cb):
        mem = max(pmc.PeakWorkingSetSize, pmc.PeakPagefileUsage) // 1024
    return cpu, mem


def run_one(exe, inp, tl, comp=None):
    d = tempfile.mkdtemp(prefix="cpr-")
    fi, fo, fe = (os.path.join(d, n) for n in ("in", "out", "err"))
    with open(fi, "w", encoding="utf-8", newline="") as f:
        f.write(inp if inp.endswith("\n") or not inp else inp + "\n")
    killed = {"v": False}
    with open(fi, "rb") as i, open(fo, "wb") as o, open(fe, "wb") as e:
        t0 = time.perf_counter()
        stop_at = max(tl * 2, tl + 1.0)
        env = {**os.environ, "ASAN_OPTIONS": "detect_leaks=0"}
        if IS_WIN:  # cps_crash.h flushes and stops the program a moment before we would kill it
            env["CPS_DEADLINE_MS"] = str(int(stop_at * 1000) - 250)
        extra = NOWIN if IS_WIN else {"preexec_fn": _limits}
        p = subprocess.Popen([exe], stdin=i, stdout=o, stderr=e, **extra, env=env)

        def kill():
            killed["v"] = True
            if IS_WIN:
                try:
                    p.kill()
                except Exception:
                    pass
                return
            try:
                os.killpg(p.pid, signal.SIGTERM)  # give the crash hook a chance to flush output
                time.sleep(0.3)
                os.killpg(p.pid, signal.SIGKILL)
            except Exception:
                try:
                    p.kill()
                except Exception:
                    pass
        timer = threading.Timer(stop_at, kill)
        timer.start()
        if IS_WIN:
            code = p.wait()
            wall = time.perf_counter() - t0
            cpu, mem_kb = _win_usage(p._handle)
        else:
            _, status, ru = os.wait4(p.pid, 0)
            wall = time.perf_counter() - t0
            p.returncode = 0  # reaped by wait4 above
            cpu = ru.ru_utime + ru.ru_stime
            mem_kb = ru.ru_maxrss // 1024 if IS_MAC else ru.ru_maxrss
        timer.cancel()
    out, out_cut = _read(fo, OUT_LIMIT)
    err, _ = _read(fe, SHOW_LIMIT)
    shutil.rmtree(d, ignore_errors=True)
    res = {"time": int(cpu * 1000), "wall": int(wall * 1000), "mem": mem_kb, "stderr": err,
           "stdout": out[:SHOW_LIMIT], "truncated": out_cut or len(out) > SHOW_LIMIT}
    if killed["v"] or cpu > tl or (IS_WIN and code & 0xFFFFFFFF == 0xC000013A):
        res["verdict"] = "TLE"
    elif IS_WIN:
        code &= 0xFFFFFFFF
        if code == 0:
            res["verdict"] = "OK"
        else:
            res["verdict"] = "RE"
            res["detail"] = WIN_CRASHES.get(code) or (f"exit code 0x{code:08X}" if code > 0xFFFF
                                                      else f"exit code {code}")
    elif os.WIFSIGNALED(status):
        sig = os.WTERMSIG(status)
        try:
            name = signal.Signals(sig).name
        except Exception:
            name = f"signal {sig}"
        res["verdict"] = "RE"
        res["detail"] = name + SIGNAL_HINTS.get(name, "")
    elif os.WEXITSTATUS(status) != 0:
        res["verdict"] = "RE"
        if "runtime error:" in err or "AddressSanitizer" in err:
            res["detail"] = "Stopped by the sanitizer"
        else:
            res["detail"] = f"exit code {os.WEXITSTATUS(status)}"
    else:
        res["verdict"] = "OK"
    if IS_WIN and "cps-crash-at" in err:
        res["stderr"] = explain_crash(exe, err, comp or current_compiler())
    return res, out


def _image_base(exe):
    """The preferred load address written in a PE file's header."""
    import struct
    with open(exe, "rb") as f:
        head = f.read(4096)
    pe = struct.unpack_from("<I", head, 0x3C)[0]
    magic = struct.unpack_from("<H", head, pe + 24)[0]
    return struct.unpack_from("<Q" if magic == 0x20B else "<I", head, pe + 24 + (24 if magic == 0x20B else 28))[0]


def explain_crash(exe, err, comp):
    """Turn the addresses printed by cps_crash.h into main.cpp line numbers using addr2line."""
    m = re.search(r"cps-crash-at base=(\S+)([^\n]*)", err)
    if not m:
        return err
    err = (err[:m.start()] + err[m.end():]).rstrip("\n")
    where = ""
    try:
        shift = _image_base(exe) - int(m.group(1), 16)
        addrs = [hex(int(a, 16) + shift) for a in m.group(2).split()]
        a2l = os.path.join(os.path.dirname(comp[0]), "addr2line" + EXE)
        r = sh([a2l, "-e", exe, "-f", "-i", "-C", *addrs], timeout=10)
        lines = r.stdout.splitlines()
        for fn, loc in zip(lines[0::2], lines[1::2]):
            loc = clean_paths(loc)
            if re.search(r"main\.cpp:\d+", loc):
                where = f"{loc.split(' ')[0]} in {fn}"
                break
    except Exception as ex:
        print("[crash] addr2line failed:", ex, flush=True)
    note = f"crashed at {where}" if where else "crashed (the line could not be found)"
    return (err + "\n" if err.strip() else "") + note + "\n"

# --- config ---

DEFAULT_SETTINGS = {"theme": "vercel-dark", "codeFont": "Geist Mono", "uiFont": "system",
                    "fontSize": 14, "autosave": True, "tl": 2}
_cfg_lock = threading.Lock()


def load_config():
    try:
        c = json.loads(read_text(CONFIG_FILE))
    except Exception:
        c = {}
    c.setdefault("workspace", DEFAULT_WS)
    c["settings"] = {**DEFAULT_SETTINGS, **c.get("settings", {})}
    return c


def save_config(c):
    with _cfg_lock:
        tmp = CONFIG_FILE + ".tmp"
        write_text(tmp, json.dumps(c, indent=1, ensure_ascii=False))
        os.replace(tmp, CONFIG_FILE)


CONFIG = load_config()


def seed_workspace():
    """On the very first run, fill the default folder with the welcome file and the library."""
    starter = os.path.join(ROOT, "starter")
    if CONFIG["workspace"] != DEFAULT_WS or os.path.exists(DEFAULT_WS) or not os.path.isdir(starter):
        return
    tests = json.loads(read_text(os.path.join(starter, "tests.json")))
    for dirpath, _, names in os.walk(starter):
        for n in names:
            if not n.endswith(".cpp"):
                continue
            src = os.path.join(dirpath, n)
            rel = os.path.relpath(src, starter).replace(os.sep, "/")
            dst = os.path.join(DEFAULT_WS, *rel.split("/"))
            os.makedirs(os.path.dirname(dst), exist_ok=True)
            write_text(dst, read_text(src))
            if rel in tests:
                meta = os.path.join(DEFAULT_WS, ".cps", *(rel + ".json").split("/"))
                os.makedirs(os.path.dirname(meta), exist_ok=True)
                write_text(meta, json.dumps({"tests": [{"input": t} for t in tests[rel]]}, indent=1))
    CONFIG["session"] = {"open": ["welcome.cpp"], "active": "welcome.cpp"}
    save_config(CONFIG)


seed_workspace()


def ws():
    p = os.path.expanduser(CONFIG["workspace"])
    os.makedirs(p, exist_ok=True)
    return p


def load_template():
    if os.path.exists(TEMPLATE_FILE):
        return read_text(TEMPLATE_FILE)
    return ""

# --- workspace files ---

TEXT_EXT = {".cpp", ".cc", ".cxx", ".c", ".h", ".hpp", ".txt", ".in", ".out", ".md", ".py", ".ans"}
HIDDEN = {".cps", ".trash", ".git", ".DS_Store", "node_modules", ".cache"}


class PathError(Exception):
    pass


def resolve(rel):
    """Map a workspace-relative path to an absolute one, refusing anything outside the workspace."""
    rel = (rel or "").replace("\\", "/").strip("/")
    root = os.path.realpath(ws())
    full = os.path.realpath(os.path.join(root, rel))
    if full != root and not full.startswith(root + os.sep):
        raise PathError("path outside workspace")
    return full


def meta_path(rel):
    return os.path.join(ws(), ".cps", rel.strip("/") + ".json")


def read_meta(rel):
    try:
        return json.loads(read_text(meta_path(rel)))
    except Exception:
        return {}


def write_meta(rel, meta):
    p = meta_path(rel)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    write_text(p, json.dumps(meta, ensure_ascii=False, indent=1))


def tree():
    root = ws()

    def walk(d, rel):
        items = []
        try:
            names = sorted(os.listdir(d), key=lambda n: (not os.path.isdir(os.path.join(d, n)), n.lower()))
        except OSError:
            return items
        for n in names:
            if n in HIDDEN or n.startswith("."):
                continue
            full = os.path.join(d, n)
            r = f"{rel}/{n}" if rel else n
            if os.path.isdir(full):
                items.append({"name": n, "path": r, "dir": True, "children": walk(full, r)})
            elif os.path.splitext(n)[1].lower() in TEXT_EXT:
                items.append({"name": n, "path": r, "dir": False})
        return items
    return walk(root, "")


def unique_path(rel):
    base, ext = os.path.splitext(rel)
    cand, i = rel, 2
    while os.path.exists(resolve(cand)):
        cand = f"{base}-{i}{ext}"
        i += 1
    return cand


def create_entry(rel, is_dir, content=None):
    full = resolve(rel)
    if os.path.exists(full):
        raise PathError(f"{rel} already exists")
    if is_dir:
        os.makedirs(full)
    else:
        os.makedirs(os.path.dirname(full), exist_ok=True)
        if content is None:
            content = load_template() if rel.endswith((".cpp", ".cc", ".cxx")) else ""
        write_text(full, content)
    return rel


def move_meta(src, dst):
    a, b = meta_path(src), meta_path(dst)
    if os.path.exists(a):
        os.makedirs(os.path.dirname(b), exist_ok=True)
        os.replace(a, b)
    da, db = a[:-5], b[:-5]  # when a folder moves, its metadata folder moves too
    if os.path.isdir(da):
        os.makedirs(os.path.dirname(db), exist_ok=True)
        os.replace(da, db)


def rename_entry(src, dst):
    a, b = resolve(src), resolve(dst)
    if not os.path.exists(a):
        raise PathError(f"{src} not found")
    if os.path.exists(b):
        raise PathError(f"{dst} already exists")
    os.makedirs(os.path.dirname(b), exist_ok=True)
    os.replace(a, b)
    move_meta(src, dst)


def delete_entry(rel):
    """Move to <workspace>/.trash instead of deleting."""
    a = resolve(rel)
    if a == os.path.realpath(ws()):
        raise PathError("can't delete the workspace")
    trash = os.path.join(ws(), ".trash", time.strftime("%Y%m%d-%H%M%S"))
    os.makedirs(trash, exist_ok=True)
    shutil.move(a, os.path.join(trash, os.path.basename(a)))
    mp = meta_path(rel)
    if os.path.exists(mp):
        os.remove(mp)


def choose_folder():
    if IS_MAC:
        r = sh(["osascript", "-e", 'POSIX path of (choose folder with prompt "Choose a folder for your solutions")'])
        p = r.stdout.strip()
        return p.rstrip("/") if r.returncode == 0 and p else None
    if IS_WIN:
        ps = ("Add-Type -AssemblyName System.Windows.Forms;"
              "$d = New-Object System.Windows.Forms.FolderBrowserDialog;"
              "$d.Description = 'Choose a folder for your solutions';"
              "if ($d.ShowDialog() -eq 'OK') { $d.SelectedPath }")
        r = sh(["powershell", "-NoProfile", "-STA", "-Command", ps])
        p = r.stdout.strip()
        return p if r.returncode == 0 and p else None
    return None


def reveal(full):
    if IS_MAC:
        subprocess.Popen(["open", "-R", full] if os.path.isfile(full) else ["open", full])
    elif IS_WIN:
        subprocess.Popen(f'explorer /select,"{full}"' if os.path.isfile(full) else ["explorer", full])
    else:
        return False
    return True

# --- HTTP ---

MIME = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
        ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".woff2": "font/woff2"}


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def _json(self, obj, code=200):
        body = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _body(self):
        n = int(self.headers.get("Content-Length", 0))
        return json.loads(self.rfile.read(n) or b"{}")

    def do_GET(self):
        u = urlparse(self.path)
        q = {k: v[0] for k, v in parse_qs(u.query).items()}
        try:
            if u.path == "/api/info":
                main = current_compiler()
                return self._json({
                    "compilers": [{"id": c["id"], "label": c["label"], "short": _short_version(c["version"])}
                                  for c in ALL_COMPILERS],
                    "compilerId": next((c["id"] for c in ALL_COMPILERS if main and c["path"] == main[0]), None),
                    "compiler": main[2] if main else None,
                    "compilerName": os.path.basename(main[0]) if main else None,
                    "kind": main[1] if main else None,
                    "flags": " ".join(STD_FLAGS),
                    "workspace": ws(),
                    "isMac": IS_MAC, "platform": "mac" if IS_MAC else "win" if IS_WIN else "linux",
                    "canReveal": IS_MAC or IS_WIN, "sanFlags": " ".join(SAN_FLAGS),
                    "settings": CONFIG["settings"],
                    "template": load_template(), "tree": tree(),
                    "session": CONFIG.get("session", {}),
                })
            if u.path == "/api/tree":
                return self._json({"workspace": ws(), "tree": tree()})
            if u.path == "/api/file":
                rel = q.get("path", "")
                full = resolve(rel)
                if not os.path.isfile(full):
                    return self._json({"error": f"{rel} not found"}, 404)
                content = read_text(full)
                return self._json({"path": rel, "content": content, "meta": read_meta(rel),
                                   "mtime": os.path.getmtime(full)})
        except PathError as ex:
            return self._json({"error": str(ex)}, 400)
        path = "/index.html" if u.path == "/" else u.path
        full = os.path.normpath(os.path.join(WEB, path.lstrip("/")))
        if not full.startswith(WEB) or not os.path.isfile(full):
            self.send_response(404)
            self.end_headers()
            return
        with open(full, "rb") as f:
            data = f.read()
        self.send_response(200)
        self.send_header("Content-Type", MIME.get(os.path.splitext(full)[1], "application/octet-stream"))
        self.send_header("Cache-Control", "no-cache")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_POST(self):
        u = urlparse(self.path)
        try:
            b = self._body()
            if u.path == "/api/run":
                return self._run(b)
            if u.path == "/api/save":
                rel = b["path"]
                full = resolve(rel)
                if "content" in b:
                    os.makedirs(os.path.dirname(full), exist_ok=True)
                    write_text(full, b["content"])
                if "meta" in b:
                    write_meta(rel, {**read_meta(rel), **b["meta"]})
                return self._json({"ok": True, "mtime": os.path.getmtime(full) if os.path.exists(full) else 0})
            if u.path == "/api/new":
                rel = b["path"]
                if b.get("unique"):
                    rel = unique_path(rel)
                create_entry(rel, bool(b.get("dir")), b.get("content"))
                return self._json({"path": rel, "tree": tree()})
            if u.path == "/api/rename":
                rename_entry(b["from"], b["to"])
                return self._json({"ok": True, "tree": tree()})
            if u.path == "/api/delete":
                delete_entry(b["path"])
                return self._json({"ok": True, "tree": tree()})
            if u.path == "/api/reveal":
                return self._json({"ok": reveal(resolve(b.get("path", "")))})
            if u.path == "/api/workspace":
                p = choose_folder() if b.get("choose") else os.path.expanduser(b.get("path", ""))
                if not p:
                    return self._json({"cancelled": True})
                if not os.path.isdir(p):
                    return self._json({"error": f"{p} is not a folder"}, 400)
                CONFIG["workspace"] = p
                CONFIG["session"] = {}
                save_config(CONFIG)
                return self._json({"workspace": ws(), "tree": tree()})
            if u.path == "/api/settings":
                CONFIG["settings"] = {**CONFIG["settings"], **b}
                save_config(CONFIG)
                if "compiler" in b:  # precompile bits/stdc++.h for the new compiler right away
                    threading.Thread(target=warm_pch, daemon=True).start()
                return self._json(CONFIG["settings"])
            if u.path == "/api/session":
                CONFIG["session"] = b
                save_config(CONFIG)
                return self._json({"ok": True})
            if u.path == "/api/template":
                write_text(TEMPLATE_FILE, b.get("code", ""))
                return self._json({"ok": True})
        except PathError as ex:
            return self._json({"error": str(ex)}, 400)
        except (KeyError, OSError) as ex:
            return self._json({"error": str(ex)}, 400)
        self.send_response(404)
        self.end_headers()

    def _emit(self, obj):
        self.wfile.write((json.dumps(obj) + "\n").encode())
        self.wfile.flush()

    def _run(self, req):
        self.send_response(200)
        self.send_header("Content-Type", "application/x-ndjson")
        self.send_header("Cache-Control", "no-cache")
        self.end_headers()
        try:
            c = compile_code(req.get("code", ""), bool(req.get("sanitize")))
            name = os.path.basename(req.get("path") or "main.cpp")
            log = c.get("log", "").replace("main.cpp:", name + ":") if name != "main.cpp" else c.get("log", "")
            self._emit({"type": "compile", **{k: v for k, v in c.items() if k not in ("exe", "log", "comp")},
                        "log": log, "file": name})
            if not c["ok"]:
                return
            tl = float(req.get("tl") or 2.0)
            for t in req.get("tests", []):
                res, _ = run_one(c["exe"], t.get("input", ""), tl, c.get("comp"))
                if res.get("stderr"):
                    res["stderr"] = clean_paths(res["stderr"])
                    if name != "main.cpp":
                        res["stderr"] = res["stderr"].replace("main.cpp:", name + ":")
                self._emit({"type": "test", "id": t.get("id"), **res})
            self._emit({"type": "done"})
        except (BrokenPipeError, ConnectionResetError):
            pass


def warm_pch():
    if current_compiler():
        pch_for(current_compiler(), STD_FLAGS)


def start():
    """Start the servers in the background and return the main one (the Windows app calls this)."""
    main_c = current_compiler()
    print("CPS")
    print("  compiler :", main_c[2] if main_c else "NOT FOUND")
    print("  flags    :", " ".join(STD_FLAGS))
    if main_c and main_c[1] == "clang" and IS_MAC:
        print("  note     : using clang; `brew install gcc` gives you the same compiler family as Codeforces")
    if not os.path.exists(CONFIG_FILE):
        save_config(CONFIG)
    for f in os.listdir(BIN_DIR):
        p = os.path.join(BIN_DIR, f)
        try:
            shutil.rmtree(p) if os.path.isdir(p) else os.remove(p)
        except OSError:
            pass
    threading.Thread(target=warm_pch, daemon=True).start()
    srv = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    print("  workspace:", ws())
    print("  open     :", f"http://127.0.0.1:{PORT}", flush=True)
    return srv


def main():
    srv = start()
    if "--no-open" not in sys.argv:
        threading.Timer(0.6, lambda: webbrowser.open(f"http://127.0.0.1:{PORT}")).start()
    try:
        while True:
            time.sleep(3600)
    except KeyboardInterrupt:
        srv.shutdown()


if __name__ == "__main__":
    main()
