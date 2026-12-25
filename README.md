# CPS

CPS is a lightweight C++ editor for competitive programming. Paste the sample tests next to your code, press Ctrl+Enter (⌘↵ on a Mac), and every test runs at once, with its output, time and memory.

![CPS](docs/screenshot.png)

## Install

Get the latest version from [Releases](../../releases).

- **Windows 10/11**: run `CPS-Setup.exe` and pick a g++ version. The app isn't signed, so Windows may show a warning. Click **More info**, then **Run anyway**.
- **macOS 11+**: open `CPS-mac.dmg` and drag CPS into Applications. The app isn't notarized by Apple, so run this once in Terminal before opening it:

  ```bash
  xattr -dr com.apple.quarantine /Applications/CPS.app
  ```

To verify a download, run `gh attestation verify <file> --repo minhhoang2007/cps`.

## Run from source

You need Python 3 and g++.

```bash
./run.sh
```

## License

MIT. CodeMirror (MIT) and the Geist fonts (SIL Open Font License) keep their own licenses, in `app/web/vendor/`. The Windows installer includes GCC builds from [WinLibs](https://winlibs.com) and [w64devkit](https://github.com/skeeto/w64devkit), which keep theirs.
