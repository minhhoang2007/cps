"""Build the Windows app and its installer. Run on Windows from the repository root:

    pip install pyinstaller pywebview
    python windows/build.py --compiler gcc-latest=C:/w64devkit --compiler gcc-14.2=C:/winlibs14/mingw64 --installer

Each --compiler is ID=FOLDER, where FOLDER has bin/g++.exe (w64devkit or a WinLibs mingw64 folder).
Produces dist/CPS/ (CPS.exe, app/, compilers/<id>/) and, with --installer, dist/CPS-Setup.exe,
which needs Inno Setup 6. The GitHub Actions workflow does all of this.
"""
import argparse
import json
import os
import re
import shutil
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST = os.path.join(ROOT, "dist")
OUT = os.path.join(DIST, "CPS")

# Shown in the installer and in Settings → Compiler. A lower rank is listed first and is the default.
COMPILERS = {
    "gcc-14.2": ("GCC 14.2 (Codeforces G++23, recommended)", 1),
    "gcc-13.2": ("GCC 13.2 (Codeforces G++20)", 2),
    "gcc-latest": ("GCC {version} (newest)", 3),
}

# Only the programs a contest compiler needs; WinLibs also ships gdb, cmake, ninja, python and more.
KEEP_BIN = re.compile(r"^(g\+\+|c\+\+|gcc|cpp|gcc-ar|gcc-nm|gcc-ranlib|as|ld|ld\.bfd|addr2line|ar|nm|ranlib|"
                      r"objdump|objcopy|strip|size|strings|c\+\+filt|windres|dlltool)\.exe$", re.I)
SKIP_DIRS = {"share", "opt", "doc", "man", "info"}


def copy_compiler(src, dst):
    for dirpath, dirnames, names in os.walk(src):
        rel = os.path.relpath(dirpath, src)
        if rel == ".":
            dirnames[:] = [d for d in dirnames if d.lower() not in SKIP_DIRS]
        os.makedirs(os.path.join(dst, rel), exist_ok=True)
        for n in names:
            if rel == "bin" and not (n.lower().endswith(".dll") or KEEP_BIN.match(n)):
                continue
            shutil.copy2(os.path.join(dirpath, n), os.path.join(dst, rel, n))


def gcc_version(folder):
    out = subprocess.run([os.path.join(folder, "bin", "g++.exe"), "-dumpfullversion"],
                         capture_output=True, text=True, check=True).stdout.strip()
    return out


def find_iscc():
    for p in (shutil.which("iscc"), r"C:\Program Files (x86)\Inno Setup 6\ISCC.exe",
              r"C:\Program Files\Inno Setup 6\ISCC.exe"):
        if p and os.path.isfile(p):
            return p
    sys.exit("Inno Setup 6 not found (ISCC.exe). Install it from https://jrsoftware.org/isinfo.php")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--compiler", action="append", default=[], metavar="ID=FOLDER",
                    help=f"one of {', '.join(COMPILERS)}; repeat for several")
    ap.add_argument("--installer", action="store_true", help="also build dist/CPS-Setup.exe")
    args = ap.parse_args()
    comps = dict(c.split("=", 1) for c in args.compiler)
    if not comps:
        sys.exit("give at least one --compiler")
    for cid, folder in comps.items():
        if cid not in COMPILERS:
            sys.exit(f"unknown compiler id {cid}")
        if not os.path.isfile(os.path.join(folder, "bin", "g++.exe")):
            sys.exit(f"{folder}/bin/g++.exe not found")

    shutil.rmtree(DIST, ignore_errors=True)
    subprocess.run([sys.executable, "-m", "PyInstaller", "--noconfirm", "--clean", "--windowed",
                    "--name", "CPS", "--icon", os.path.join(ROOT, "windows", "cps.ico"),
                    "--paths", os.path.join(ROOT, "app"), "--hidden-import", "server",
                    "--distpath", DIST, "--workpath", os.path.join(ROOT, "build", "pyinstaller"),
                    "--specpath", os.path.join(ROOT, "build"),
                    os.path.join(ROOT, "windows", "cps_windows.py")], check=True)

    app = os.path.join(OUT, "app")
    for part in ("web", "include", "starter"):
        shutil.copytree(os.path.join(ROOT, "app", part), os.path.join(app, part))
    shutil.copy2(os.path.join(ROOT, "app", "template.cpp"), app)
    shutil.copy2(os.path.join(ROOT, "LICENSE"), OUT)

    for cid, folder in comps.items():
        version = gcc_version(folder)
        label, rank = COMPILERS[cid]
        dst = os.path.join(OUT, "compilers", cid)
        print(f"copying {cid} (GCC {version})...", flush=True)
        copy_compiler(folder, dst)
        with open(os.path.join(dst, "cps-compiler.json"), "w", encoding="utf-8") as f:
            json.dump({"label": label.format(version=version), "rank": rank, "version": version}, f)

    if args.installer:
        defines = [f"/DHas_{cid.replace('-', '_').replace('.', '_')}=1" for cid in comps]
        version = gcc_version(comps["gcc-latest"]) if "gcc-latest" in comps else ""
        subprocess.run([find_iscc(), *defines, f"/DLatestVersion={version}",
                        os.path.join(ROOT, "windows", "installer.iss")], check=True)
        print("done:", os.path.join(DIST, "CPS-Setup.exe"))


if __name__ == "__main__":
    main()
