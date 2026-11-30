import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const version = JSON.parse(
  fs.readFileSync(path.join(root, "package.json"), "utf8"),
).version;
const release = path.join(root, "release");
const payload = path.join(release, "payload");
const appDir = path.join(payload, "app");
const portableDir = path.join(release, "portable", `Sift-${version}`);
const zipPath = path.join(release, `Sift-${version}-win-x64-portable.zip`);
const installerPath = path.join(release, `Sift-${version}-win-x64-setup.exe`);

function run(command, args, options = {}) {
  console.log(`\n> ${command} ${args.join(" ")}`);
  execFileSync(command, args, { stdio: "inherit", ...options });
}

function copy(source, destination) {
  fs.cpSync(source, destination, { recursive: true });
}

console.log(`Building Sift ${version}`);

fs.rmSync(release, { recursive: true, force: true });
fs.mkdirSync(appDir, { recursive: true });
fs.mkdirSync(path.join(payload, "runtime"), { recursive: true });

run("cmd.exe", ["/d", "/s", "/c", "npm run build"], { cwd: root });
copy(path.join(root, "dist"), path.join(appDir, "web"));

await build({
  entryPoints: [path.join(root, "server", "index.ts")],
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node20",
  outfile: path.join(appDir, "server.mjs"),
  external: ["vite", "lightningcss"],
  define: { "process.env.NODE_ENV": '"production"' },
  banner: {
    js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);',
  },
  logLevel: "warning",
});

fs.copyFileSync(
  process.execPath,
  path.join(payload, "runtime", "node.exe"),
);
fs.copyFileSync(
  path.join(here, "Node-LICENSE.txt"),
  path.join(payload, "runtime", "LICENSE.txt"),
);
fs.copyFileSync(path.join(here, "Sift.ico"), path.join(payload, "Sift.ico"));
fs.copyFileSync(path.join(root, "LICENSE"), path.join(payload, "LICENSE"));
fs.writeFileSync(
  path.join(payload, "README.txt"),
  `Sift ${version}
=============

Double-click Sift.exe. Sift starts in the tray and opens your browser.
Quit it from the Sift tray icon when you are done.

First run
---------
Sift asks for a GitHub token once. Use a classic PAT with:
  repo
  notifications

The token is encrypted with Windows DPAPI for your Windows user and stored
locally. It is never sent to Sift, analytics, or any service other than GitHub.
A Linear API key is optional and stored the same way.

Data
----
Portable build: a "data" folder next to Sift.exe.
Installed build: %LOCALAPPDATA%\\Sift.

Remove the data folder to reset Sift. No telemetry is collected.

Optional
--------
OpenCode CLI and a Linear key enable the handoff and issue features.
Sift binds to 127.0.0.1 only.
`,
);

const csc = "C:\\Windows\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe";
run(csc, [
  "/nologo",
  "/target:winexe",
  "/optimize+",
  `/out:${path.join(payload, "Sift.exe")}`,
  `/win32icon:${path.join(here, "Sift.ico")}`,
  "/reference:System.Windows.Forms.dll",
  "/reference:System.Drawing.dll",
  "/reference:System.Net.Http.dll",
  path.join(here, "SiftLauncher.cs"),
]);

fs.cpSync(payload, portableDir, { recursive: true });
fs.writeFileSync(path.join(portableDir, "portable.flag"), "portable\n");

run("powershell.exe", [
  "-NoProfile",
  "-NonInteractive",
  "-Command",
  `Compress-Archive -LiteralPath '${portableDir}' -DestinationPath '${zipPath}' -Force`,
]);
console.log(`Portable: ${zipPath}`);

const innoCandidates = [
  path.join(
    process.env.LOCALAPPDATA || "",
    "Programs",
    "Inno Setup 7",
    "ISCC.exe",
  ),
  "C:\\Program Files (x86)\\Inno Setup 7\\ISCC.exe",
  "C:\\Program Files\\Inno Setup 7\\ISCC.exe",
];
const inno = innoCandidates.find((candidate) => fs.existsSync(candidate));

if (inno) {
  run(inno, ["/Qp", `/DMyVersion=${version}`, path.join(here, "installer.iss")], {
    cwd: here,
  });
  console.log(`Installer: ${installerPath}`);
} else {
  const makensis = ["makensis.exe", "makensis"].find((name) => {
    try {
      execFileSync("where.exe", [name], { stdio: "ignore" });
      return true;
    } catch {
      return false;
    }
  });

  if (makensis) {
    run("makensis.exe", [
      `/DVERSION=${version}`,
      `/DPAYLOAD=${payload}`,
      `/DOUTFILE=${installerPath}`,
      "/DAPP_ICON=" + path.join(here, "Sift.ico"),
      path.join(here, "installer.nsi"),
    ]);
    console.log(`Installer: ${installerPath}`);
  } else {
    console.log("Installer skipped: Inno Setup or makensis.exe was not found.");
  }
}

console.log("\nDone. Nothing was uploaded.");
