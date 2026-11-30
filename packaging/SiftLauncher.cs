using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Net.Http;
using System.Net.Sockets;
using System.Text;
using System.Threading;
using System.Windows.Forms;
using System.Reflection;

[assembly: AssemblyTitle("Sift")]
[assembly: AssemblyDescription("Sift desktop launcher")]
[assembly: AssemblyProduct("Sift")]
[assembly: AssemblyCompany("Sneg HQ")]
[assembly: AssemblyCopyright("Copyright (c) 2026 Sneg HQ")]
[assembly: AssemblyVersion("0.1.0.0")]
[assembly: AssemblyFileVersion("0.1.0.0")]

namespace Sift
{
    internal static class Program
    {
        private const string AppName = "Sift";
        private const string MutexName = @"Local\Sift.App.7f4d2c6a";
        private const string RuntimeFile = "runtime.txt";

        private static Mutex appMutex;
        private static NotifyIcon tray;
        private static Process server;
        private static string baseDir;
        private static string appDir;
        private static string dataDir;
        private static string nodeExe;
        private static string serverScript;
        private static string webDir;
        private static string logFile;
        private static int port = 8787;
        private static bool startupMode;
        private static bool quitting;

        [STAThread]
        private static void Main(string[] args)
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);

            baseDir = AppDomain.CurrentDomain.BaseDirectory.TrimEnd(Path.DirectorySeparatorChar);
            bool portable = File.Exists(Path.Combine(baseDir, "portable.flag"));
            dataDir = portable
                ? Path.Combine(baseDir, "data")
                : Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Sift");

            bool created;
            appMutex = new Mutex(true, MutexName, out created);
            if (!created)
            {
                OpenExistingInstance();
                return;
            }

            startupMode = args.Any(arg => string.Equals(arg, "--startup", StringComparison.OrdinalIgnoreCase));
            appDir = Path.Combine(baseDir, "app");
            nodeExe = Path.Combine(baseDir, "runtime", "node.exe");
            serverScript = Path.Combine(appDir, "server.mjs");
            webDir = Path.Combine(appDir, "web");
            logFile = Path.Combine(dataDir, "logs", "server.log");

            try
            {
                Directory.CreateDirectory(dataDir);
                Directory.CreateDirectory(Path.GetDirectoryName(logFile));
            }
            catch (Exception error)
            {
                Fail("Sift could not create its data folder.\n\n" + error.Message);
                return;
            }

            if (!File.Exists(nodeExe) || !File.Exists(serverScript))
            {
                Fail("Sift is incomplete.\n\nMissing runtime or server files. Reinstall Sift or extract the portable zip again.");
                return;
            }

            if (!StartServer())
            {
                Fail("Sift could not start.\n\nLog: " + logFile);
                return;
            }

            BuildTray();

            if (!startupMode)
            {
                OpenSift();
            }
            else
            {
                tray.ShowBalloonTip(2200, "Sift is running", "Open Sift from the tray when you need it.", ToolTipIcon.Info);
            }

            Application.Run();
            Cleanup();
        }

        private static void OpenExistingInstance()
        {
            int existingPort = ReadRuntimePort();
            if (existingPort > 0 && IsSift(existingPort))
            {
                OpenUrl(existingPort, "/");
                return;
            }

            if (IsSift(8787))
            {
                OpenUrl(8787, "/");
                return;
            }

            MessageBox.Show(
                "Sift is already running. Open it from the Sift tray icon.",
                "Sift",
                MessageBoxButtons.OK,
                MessageBoxIcon.Information);
        }

        private static bool StartServer()
        {
            for (int attempt = 0; attempt < 4; attempt++)
            {
                port = NextFreePort(8787 + attempt * 10);
                if (port <= 0) continue;

                try
                {
                    Directory.CreateDirectory(Path.GetDirectoryName(logFile));
                    Log("Starting Sift on 127.0.0.1:" + port + (startupMode ? " (startup)" : ""));

                    var info = new ProcessStartInfo
                    {
                        FileName = nodeExe,
                        Arguments = Quote(serverScript),
                        WorkingDirectory = appDir,
                        UseShellExecute = false,
                        CreateNoWindow = true,
                        RedirectStandardOutput = true,
                        RedirectStandardError = true,
                    };
                    info.EnvironmentVariables["SIFT_APP_DIR"] = appDir;
                    info.EnvironmentVariables["SIFT_DATA_DIR"] = dataDir;
                    info.EnvironmentVariables["SIFT_WEB_DIR"] = webDir;
                    info.EnvironmentVariables["SIFT_ENV_FILE"] = Path.Combine(dataDir, ".env");
                    info.EnvironmentVariables["SIFT_LAUNCHER"] = Application.ExecutablePath;
                    info.EnvironmentVariables["SIFT_PACKAGED"] = "1";
                    info.EnvironmentVariables["NODE_ENV"] = "production";
                    info.EnvironmentVariables["PORT"] = port.ToString();
                    info.EnvironmentVariables["HOST"] = "127.0.0.1";

                    server = new Process { StartInfo = info, EnableRaisingEvents = true };
                    server.OutputDataReceived += (_, eventArgs) => { if (eventArgs.Data != null) Log(eventArgs.Data); };
                    server.ErrorDataReceived += (_, eventArgs) => { if (eventArgs.Data != null) Log("ERR " + eventArgs.Data); };
                    server.Start();
                    server.BeginOutputReadLine();
                    server.BeginErrorReadLine();

                    if (WaitForServer(25000))
                    {
                        File.WriteAllText(Path.Combine(dataDir, RuntimeFile), port.ToString());
                        Log("Sift ready on " + Url(port, "/"));
                        return true;
                    }

                    Log("Sift did not become ready on port " + port + ".");
                    StopServer();
                }
                catch (Exception error)
                {
                    Log("Start failed: " + error.Message);
                    StopServer();
                }
            }

            return false;
        }

        private static bool WaitForServer(int timeoutMs)
        {
            var deadline = DateTime.UtcNow.AddMilliseconds(timeoutMs);
            using (var client = new HttpClient { Timeout = TimeSpan.FromSeconds(1) })
            {
                while (DateTime.UtcNow < deadline)
                {
                    if (server == null || server.HasExited) return false;
                    try
                    {
                        using (var response = client.GetAsync(Url(port, "/api/health")).GetAwaiter().GetResult())
                        {
                            if (response.IsSuccessStatusCode) return true;
                        }
                    }
                    catch
                    {
                        // The server is still booting.
                    }
                    Thread.Sleep(250);
                }
            }
            return false;
        }

        private static void BuildTray()
        {
            Icon icon = SystemIcons.Application;
            string iconPath = Path.Combine(baseDir, "Sift.ico");
            if (File.Exists(iconPath))
            {
                try { icon = new Icon(iconPath); }
                catch { icon = SystemIcons.Application; }
            }

            var menu = new ContextMenuStrip();
            menu.Items.Add("Open Sift", null, (_, __) => OpenSift());
            menu.Items.Add("Set up credentials", null, (_, __) => OpenUrl(port, "/setup"));
            menu.Items.Add("Open data folder", null, (_, __) => OpenFolder(dataDir));
            menu.Items.Add(new ToolStripSeparator());
            menu.Items.Add("Restart Sift", null, (_, __) => RestartServer());
            menu.Items.Add("Quit Sift", null, (_, __) => Quit());

            tray = new NotifyIcon
            {
                Icon = icon,
                Text = "Sift",
                Visible = true,
                ContextMenuStrip = menu,
            };
            tray.DoubleClick += (_, __) => OpenSift();
        }

        private static void OpenSift()
        {
            OpenUrl(port, "/");
        }

        private static void RestartServer()
        {
            StopServer();
            if (StartServer())
            {
                OpenSift();
                if (tray != null) tray.ShowBalloonTip(1800, "Sift restarted", "Your inbox is ready.", ToolTipIcon.Info);
            }
            else
            {
                MessageBox.Show("Sift could not restart.\n\nLog: " + logFile, "Sift", MessageBoxButtons.OK, MessageBoxIcon.Error);
            }
        }

        private static void StopServer()
        {
            if (server == null) return;
            try
            {
                if (!server.HasExited)
                {
                    var killer = Process.Start(new ProcessStartInfo
                    {
                        FileName = "taskkill.exe",
                        Arguments = "/PID " + server.Id + " /T /F",
                        UseShellExecute = false,
                        CreateNoWindow = true,
                    });
                    if (killer != null) killer.WaitForExit(5000);
                }
            }
            catch
            {
                try { if (!server.HasExited) server.Kill(); } catch { }
            }
            finally
            {
                try { server.Dispose(); } catch { }
                server = null;
            }
        }

        private static void Quit()
        {
            quitting = true;
            StopServer();
            if (tray != null)
            {
                tray.Visible = false;
                tray.Dispose();
                tray = null;
            }
            Application.Exit();
        }

        private static void Cleanup()
        {
            if (quitting) return;
            StopServer();
            if (tray != null)
            {
                tray.Visible = false;
                tray.Dispose();
                tray = null;
            }
            try { appMutex.ReleaseMutex(); } catch { }
        }

        private static void OpenUrl(int targetPort, string path)
        {
            try
            {
                Process.Start(new ProcessStartInfo(Url(targetPort, path)) { UseShellExecute = true });
            }
            catch (Exception error)
            {
                Log("Could not open browser: " + error.Message);
            }
        }

        private static string Url(int targetPort, string path)
        {
            return "http://127.0.0.1:" + targetPort + path;
        }

        private static void OpenFolder(string folder)
        {
            try
            {
                Directory.CreateDirectory(folder);
                Process.Start(new ProcessStartInfo(folder) { UseShellExecute = true });
            }
            catch { }
        }

        private static int ReadRuntimePort()
        {
            try
            {
                string text = File.ReadAllText(Path.Combine(dataDir, RuntimeFile)).Trim();
                int value;
                if (int.TryParse(text, out value) && value > 0 && value < 65536) return value;
            }
            catch { }
            return 0;
        }

        private static bool IsSift(int targetPort)
        {
            try
            {
                using (var client = new HttpClient { Timeout = TimeSpan.FromSeconds(1) })
                using (var response = client.GetAsync(Url(targetPort, "/api/health")).GetAwaiter().GetResult())
                {
                    return response.IsSuccessStatusCode;
                }
            }
            catch { return false; }
        }

        private static int NextFreePort(int start)
        {
            for (int candidate = start; candidate < start + 10 && candidate < 65536; candidate++)
            {
                TcpListener listener = null;
                try
                {
                    listener = new TcpListener(System.Net.IPAddress.Loopback, candidate);
                    listener.Start();
                    return candidate;
                }
                catch { }
                finally
                {
                    if (listener != null) listener.Stop();
                }
            }
            return 0;
        }

        private static void Log(string message)
        {
            try
            {
                var line = DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss") + "  " + message + Environment.NewLine;
                Directory.CreateDirectory(Path.GetDirectoryName(logFile));
                FileInfo info = new FileInfo(logFile);
                if (info.Exists && info.Length > 2 * 1024 * 1024)
                {
                    string old = logFile + ".old";
                    try { File.Delete(old); } catch { }
                    try { File.Move(logFile, old); } catch { }
                }
                File.AppendAllText(logFile, line, Encoding.UTF8);
            }
            catch { }
        }

        private static string Quote(string value)
        {
            return "\"" + value.Replace("\"", "\\\"") + "\"";
        }

        private static void Fail(string message)
        {
            MessageBox.Show(message, "Sift", MessageBoxButtons.OK, MessageBoxIcon.Error);
            try { appMutex.ReleaseMutex(); } catch { }
        }
    }
}

