# Windows packaging

Build both artifacts locally:

```bash
npm run package:win
```

Outputs (nothing is uploaded):

- `release/Sift-<version>-win-x64-portable.zip`
- `release/Sift-<version>-win-x64-setup.exe`

The payload bundles a Node runtime, the Vite client and the compiled server. It
does not need Node, npm or a terminal on the target machine.

## Security

- GitHub and Linear credentials are encrypted with Windows DPAPI for the current
  Windows user and stored under the app data folder.
- The server binds to `127.0.0.1` only.
- The setup form has a strict CSP and no external scripts.
- No telemetry, analytics, crash reporting or update pings are included.
- The installer is per-user and needs no administrator rights.

## Modes

- Portable: `portable.flag` next to `Sift.exe` keeps `data/` beside the app.
- Installed: data lives in `%LOCALAPPDATA%\Sift`.

The launcher is a small .NET Framework WinForms tray app. Inno Setup 7 compiles
the installer. Neither is code-signed; Windows SmartScreen will warn until a
signing certificate is supplied.
