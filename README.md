# CPS

A small C++ editor for competitive programming on Windows and Mac. Paste the sample tests next to your code, press Ctrl+Enter (⌘↵ on a Mac), and see the output of every test at once.

![CPS](docs/screenshot.png)

## Install

Download it from [Releases](../../releases).

- **Windows 10/11**: run `CPS-Setup.exe` and pick a g++ version. If Windows shows a warning, click **More info**, then **Run anyway**.
- **macOS 11+**: open `CPS-mac.dmg`, drag CPS into Applications, then run this once in Terminal:

  ```bash
  xattr -dr com.apple.quarantine /Applications/CPS.app
  ```

To check a download: `gh attestation verify <file> --repo minhhoang2007/cps`

## Run from source

With Python 3 and g++ installed:

```bash
./run.sh
```

## License

MIT. CodeMirror (MIT) and the Geist fonts (SIL Open Font License) keep their own licenses, in `app/web/vendor/`. The Windows installer includes GCC builds from [WinLibs](https://winlibs.com) and [w64devkit](https://github.com/skeeto/w64devkit), which keep theirs.
