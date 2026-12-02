# CPS

CPS (Competitive Programming Studio) is a small C++ editor made for Codeforces-style practice. You write a solution, paste the sample tests next to it, press Ctrl+Enter, and see what your program prints for every test at once. It runs on Windows and macOS. The Windows installer includes g++ (you choose the version), so there is nothing else to install.

![CPS running the samples of Codeforces 4A](docs/screenshot.png)

I built it for my own practice because I wanted something lighter than VS Code with a proper place for inputs and outputs.

## Download

Get the latest version from the [Releases](../../releases) page.

### Windows

Requirements: Windows 10 or 11, 64-bit.

1. Download `CPS-Setup.exe` and run it. The app isn't signed, so Windows may show "Windows protected your PC" first: click **More info**, then **Run anyway**.
2. Choose which g++ to install. Every option is a complete compiler, nothing else to download:
   - **GCC 14.2** (recommended), the same version as Codeforces' "GNU G++23 14.2" compiler.
   - **GCC 13.2**, the same version as Codeforces' "GNU G++20 13.2".
   - **The newest GCC**, for the latest C++ features.

   You can install more than one and switch between them later in **Settings → Compiler**.
3. Open CPS from the Start menu or the desktop shortcut.

CPS installs for your user only, so it doesn't ask for administrator rights. To add or remove a compiler later, run the installer again. To uninstall, use **Settings → Apps** in Windows; your solutions are kept.

### macOS

Requirements: macOS 11 (Big Sur) or later, Apple Silicon or Intel.

1. Download `CPS-mac.dmg`, open it and drag **CPS** onto the **Applications** folder.
2. macOS blocks apps that aren't notarized by Apple, so before the first launch open Terminal and run:

   ```bash
   xattr -dr com.apple.quarantine /Applications/CPS.app
   ```

   This only removes the "downloaded from the internet" mark from CPS. If you prefer clicking: try to open CPS once, then go to **System Settings → Privacy & Security**, scroll down and click **Open Anyway**.
3. Open CPS. It needs Apple's Command Line Tools, which contain the C++ compiler. If your Mac doesn't have them yet, CPS opens Apple's installer: click **Install**, wait until it finishes (a few minutes), then open CPS again. If you have used `git` in Terminal or installed Xcode, you already have them.

Optional: the Mac comes with clang, while Codeforces judges with GCC. With [Homebrew](https://brew.sh), `brew install gcc` adds GCC, and you can pick it in **Settings → Compiler**. Without it everything still works, including `#include <bits/stdc++.h>`.

### Checking a download

Every release file is built by GitHub Actions from the code in this repository, and GitHub records that with a signed build attestation. To check that a file you downloaded is exactly what the workflow built, install the [GitHub CLI](https://cli.github.com) and run:

```bash
gh attestation verify CPS-Setup.exe --repo minhhoang2007/cps
```

(or `CPS-mac.dmg`). It prints the commit and workflow the file came from, and fails if the file was changed after the build.

## Getting started

The first time you open CPS, it creates a folder for your solutions with two things in it:

- `welcome.cpp`, a tiny problem with two tests already filled in. Press Ctrl+Enter (⌘↵ on a Mac) to run it.
- `library`, a set of data structures and algorithms you can copy from: DSU, Fenwick tree, segment tree, lazy segment tree, sparse table, Dijkstra, LCA, binomial coefficients modulo a prime, a sieve and KMP. Each one is a full program with a sample test, so you can run it to see how it works.

To start a problem, press Ctrl+N (⌘N), type a name like `1990A.cpp` and press Enter. New files start from a template with fast input/output and a loop over test cases. You can replace the template with your own: open a file you like and choose **Settings → Use this file as template**.

## Tests

The Input pane on the right has numbered tabs. Each tab is one test, which means one complete input for your program. When you press Run, CPS compiles the file once and runs the program separately on every tab. The tabs are not split from one input: if the problem gives three samples, you make three tabs and paste one sample into each.

- **+** or Ctrl+T (⌘T) adds a test, the trash icon deletes the current one.
- Alt+1 to Alt+9 switch between tests.
- The dot on each tab shows the result of the last run: green for a normal finish, orange for time limit exceeded, red for a crash.
- Ctrl+Shift+Enter (⌘⇧↵) runs only the test you are looking at.

The Output pane shows what your program printed to `cout` for the selected test, with its running time and memory. Everything printed to `cerr` goes to the Console at the bottom, so debug output never mixes with the answer.

### Time limit

The **TL** box at the top is the time limit, in seconds, for the open file. Each file remembers its own. It measures CPU time, like the judge does. A test that takes longer is marked **Time limit exceeded**. The program is stopped completely at twice the limit (and at least one second more), so an infinite loop never freezes the app, and whatever it printed before that is still shown.

Memory is measured and shown next to the time, but it is not limited.

## Compiler settings

Every run is compiled with `g++ -std=c++17 -O2 -DLOCAL` and a 256 MB stack, the same settings family Codeforces uses, so deep recursion behaves the same as on the judge. `bits/stdc++.h` is precompiled the first time you open CPS, which takes a few seconds once and makes every later build fast. Running unchanged code again doesn't recompile it at all.

The status bar at the bottom shows which compiler is in use. **Settings → Compiler** lists every compiler CPS found (the ones you installed with CPS on Windows, Homebrew GCC and Apple clang on a Mac) and switches between them.

## Debugging

### dbg()

The template includes `debug.h` when the file is compiled on your machine:

```cpp
dbg(n, a, mp);     // [L12] n = 5 | a = {1, 2, 3} | mp = {(1, 2), (3, 4)}
dbga(a, 0, n);     // prints a[0..n)
```

It prints variable names and values to the Console and understands vectors, maps, sets, pairs, tuples and nested containers. `LOCAL` is only defined by CPS, and the template turns `dbg` into nothing otherwise, so you can submit without deleting your debug lines.

### Crashes

When a program crashes, the result says what kind of crash it was, for example an out-of-bounds access, a division by zero or a stack overflow, and the output printed before the crash is kept. To find the exact line, turn on Sanitize and run again.

### Sanitize

Some bugs don't crash where they happen. Reading `a[n]`, an `int` that overflows, a function that forgets to `return`: the program keeps going with a wrong value, and you get Wrong Answer on the judge even though the samples pass. With **Sanitize** switched on (top bar, or Ctrl+Shift+U / ⌘⇧U), CPS rebuilds your code with extra checks. The first bad operation stops the program, the Console shows the line, and the line is marked in the editor.

- On macOS it uses AddressSanitizer and UndefinedBehaviorSanitizer. They catch out-of-bounds access on arrays and vectors, integer overflow, use of freed memory and more.
- On Windows the compiler (MinGW) has no AddressSanitizer, so CPS uses GCC's undefined-behaviour checks together with the bounds checks built into `vector`, `string` and the other containers. Integer overflow and out-of-range indexes into a `vector` are caught. Plain arrays such as `int a[100]` are not checked on Windows, so use `vector` while you hunt a bug.

Programs run 2 to 5 times slower with Sanitize on, so leave it off normally. Turn it on when something crashes, when you get a wrong answer you can't explain, or when the result changes from run to run.

## Keyboard shortcuts

Press F1 in the app (⌘⇧/ on a Mac) to see this list at any time.

| Action | Windows | Mac |
|---|---|---|
| Run all tests | Ctrl+Enter | ⌘↵ |
| Run the selected test | Ctrl+Shift+Enter | ⌘⇧↵ |
| Go to file (search your files) | Ctrl+P | ⌘P |
| New file | Ctrl+N | ⌘N |
| New test | Ctrl+T | ⌘T |
| Switch to test 1 to 9 | Alt+1 ... Alt+9 | ⌥1 ... ⌥9 |
| Close tab | Ctrl+W | ⌘W |
| Next / previous tab | Ctrl+Tab / Ctrl+Shift+Tab | ⌘⇧] / ⌘⇧[ |
| Turn Sanitize on or off | Ctrl+Shift+U | ⌘⇧U |
| Comment or uncomment lines | Ctrl+/ | ⌘/ |
| Copy the whole file | Alt+C | ⌥C |
| Save now | Ctrl+S | ⌘S |
| Show or hide the file list | Ctrl+B | ⌘B |
| Show or hide the console | Ctrl+J | ⌘J |
| Bigger / smaller code | Ctrl+= / Ctrl+- | ⌘= / ⌘- |
| Open another folder | Ctrl+O | ⌘O |
| Settings | Ctrl+, | ⌘, |
| Guide | F1 | ⌘⇧/ |

## Your files

Solutions are kept in a `CPS` folder in your home folder:

- Windows: `C:\Users\<your name>\CPS\code`
- macOS: `~/CPS/code`

You can switch to any other folder with **Change folder** at the bottom of the file list. Files save by themselves a moment after you stop typing. Deleting a file in CPS doesn't erase it: it is moved to a `.trash` folder inside your solutions folder. Tests and time limits are stored next to your files in a hidden `.cps` folder, so copying the whole folder to another computer keeps them.

## Building from source

The app is a small Python server (standard library only) and a plain JavaScript editor, wrapped in a native window.

Run it in a browser on any system with Python 3 and g++:

```bash
./run.sh
```

It opens `http://127.0.0.1:7777`. In a browser tab Ctrl+N, Ctrl+T and Ctrl+W belong to the browser, so there they are Ctrl+Alt+N, Alt+T and Alt+W.

Build the Mac app (needs the Command Line Tools):

```bash
./build.sh           # builds CPS.app and installs it into /Applications
./build.sh --dist    # builds build/CPS-mac.dmg instead
```

Build the Windows installer (needs Python 3, [Inno Setup 6](https://jrsoftware.org/isinfo.php) and at least one MinGW-w64 GCC unpacked somewhere, such as [WinLibs](https://winlibs.com) or [w64devkit](https://github.com/skeeto/w64devkit)):

```bash
pip install pyinstaller pywebview
python windows/build.py --installer --compiler gcc-14.2=C:\path\to\mingw64
```

Every push runs `.github/workflows/build.yml`. It downloads the three compilers, builds both apps, installs the Windows app and runs `tests/smoke.py` once per compiler, and runs the same tests on macOS and Linux. The tests cover compiling, the time limit, crashes, Sanitize and file handling. Pushing a tag such as `v1.0.0` also publishes `CPS-Setup.exe` and `CPS-mac.dmg` as a release.

Project layout:

- `app/server.py` compiles and runs code and serves the editor.
- `app/web/` is the editor, plain JavaScript with [CodeMirror 5](https://codemirror.net/5/).
- `app/include/` has `debug.h` and `cps_crash.h`, which keeps output when a program crashes and, on Windows, reports where it crashed.
- `app/starter/` is what a new user's folder starts with.
- `macos/` is the Mac window (Swift). `windows/` is the Windows window (Python with pywebview) and the installer script.

## License

MIT. CodeMirror (MIT) and the Geist fonts (SIL Open Font License) are included with their licenses in `app/web/vendor/`. The Windows installer includes GCC builds from [WinLibs](https://winlibs.com) and [w64devkit](https://github.com/skeeto/w64devkit) (GCC, binutils and mingw-w64), which keep their own licenses.
