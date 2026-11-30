export const SETUP_HTML = String.raw`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <meta name="referrer" content="no-referrer" />
  <title>Set up Sift</title>
  <style>
    :root {
      color-scheme: dark;
      --paper: #0a0f15;
      --panel: #101924;
      --line: #26374a;
      --text: #f4f7fb;
      --muted: #8fa3b8;
      --faint: #5b6a7c;
      --blue: #8fc2ff;
      --green: #8fd9b6;
      --bad: #ff9d9d;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100dvh;
      display: grid;
      place-items: center;
      padding: 24px;
      background:
        radial-gradient(800px 420px at 50% -10%, rgba(116, 170, 255, 0.14), transparent 65%),
        var(--paper);
      color: var(--text);
      font: 14px/1.55 ui-sans-serif, "Segoe UI", system-ui, -apple-system, sans-serif;
    }
    main {
      width: min(540px, 100%);
      padding: 28px;
      border: 1px solid var(--line);
      border-radius: 16px;
      background: color-mix(in srgb, var(--panel) 94%, transparent);
      box-shadow: 0 30px 80px -50px rgba(0, 0, 0, 0.9);
    }
    .kicker {
      margin: 0 0 10px;
      color: var(--blue);
      font: 500 9px/1 ui-monospace, Consolas, monospace;
      letter-spacing: 0.18em;
      text-transform: uppercase;
    }
    h1 {
      margin: 0;
      font: 400 34px/1.05 Georgia, "Times New Roman", serif;
      letter-spacing: -0.025em;
    }
    .sub {
      margin: 10px 0 24px;
      color: var(--muted);
      font-size: 12.5px;
    }
    label {
      display: block;
      margin: 16px 0 6px;
      color: var(--muted);
      font: 500 9px/1 ui-monospace, Consolas, monospace;
      letter-spacing: 0.12em;
      text-transform: uppercase;
    }
    input {
      width: 100%;
      height: 42px;
      padding: 0 12px;
      border: 1px solid var(--line);
      border-radius: 8px;
      background: #0b131c;
      color: var(--text);
      font: 13px/1 ui-monospace, Consolas, monospace;
      outline: none;
      transition: border-color 0.15s, box-shadow 0.15s;
    }
    input:focus {
      border-color: var(--blue);
      box-shadow: 0 0 0 3px rgba(116, 170, 255, 0.12);
    }
    input::placeholder { color: var(--faint); }
    .hint {
      margin: 7px 0 0;
      color: var(--faint);
      font-size: 10.5px;
    }
    .hint a { color: var(--blue); text-decoration: none; }
    .hint a:hover { text-decoration: underline; }
    .optional { color: var(--faint); font-weight: 400; }
    button {
      width: 100%;
      height: 44px;
      margin-top: 24px;
      border: 0;
      border-radius: 9px;
      background: var(--text);
      color: #071019;
      font: 600 12px/1 ui-sans-serif, "Segoe UI", system-ui, sans-serif;
      letter-spacing: 0.01em;
      cursor: pointer;
      transition: transform 0.15s, filter 0.15s;
    }
    button:hover { filter: brightness(1.06); }
    button:active { transform: scale(0.985); }
    button:disabled { opacity: 0.55; cursor: wait; }
    .note {
      display: grid;
      grid-template-columns: auto 1fr;
      gap: 8px;
      margin-top: 22px;
      padding-top: 16px;
      border-top: 1px solid var(--line);
      color: var(--faint);
      font-size: 10.5px;
      line-height: 1.55;
    }
    .note i {
      width: 6px;
      height: 6px;
      margin-top: 5px;
      border-radius: 50%;
      background: var(--green);
      box-shadow: 0 0 0 3px rgba(143, 217, 182, 0.12);
    }
    .error {
      display: none;
      margin: 16px 0 0;
      padding: 10px 12px;
      border: 1px solid rgba(255, 157, 157, 0.35);
      border-radius: 8px;
      background: rgba(255, 120, 120, 0.08);
      color: var(--bad);
      font-size: 11.5px;
      white-space: pre-wrap;
    }
    .ok {
      display: none;
      margin: 16px 0 0;
      padding: 10px 12px;
      border: 1px solid rgba(143, 217, 182, 0.35);
      border-radius: 8px;
      background: rgba(143, 217, 182, 0.08);
      color: var(--green);
      font-size: 11.5px;
    }
    @media (prefers-color-scheme: light) {
      :root {
        color-scheme: light;
        --paper: #f4f7fb;
        --panel: #ffffff;
        --line: #d6e0eb;
        --text: #0c1219;
        --muted: #526174;
        --faint: #7a8898;
        --blue: #2458b3;
        --green: #2f7d5b;
        --bad: #b13b3b;
      }
      body {
        background:
          radial-gradient(800px 420px at 50% -10%, rgba(47, 111, 196, 0.12), transparent 65%),
          var(--paper);
      }
      input { background: #f8fbff; }
    }
    @media (max-width: 560px) {
      body { padding: 14px; }
      main { padding: 22px 18px; border-radius: 14px; }
      h1 { font-size: 29px; }
    }
  </style>
</head>
<body>
  <main>
    <p class="kicker">Sift / first run</p>
    <h1>Connect your GitHub.</h1>
    <p class="sub">One token, stored on this PC. Sift reads GitHub; it never writes to it.</p>

    <form id="form" autocomplete="off">
      <label for="github">GitHub token <span class="optional">(required)</span></label>
      <input id="github" name="github" type="password" placeholder="github_pat_… or ghp_…" spellcheck="false" required />
      <p class="hint">Classic PAT with <strong>repo</strong> + <strong>notifications</strong>. <a href="https://github.com/settings/tokens/new?scopes=repo,notifications&amp;description=Sift" target="_blank" rel="noreferrer">Create one on GitHub</a>.</p>

      <label for="linear">Linear API key <span class="optional">(optional)</span></label>
      <input id="linear" name="linear" type="password" placeholder="lin_api_…" spellcheck="false" />
      <p class="hint">Only needed for “Create Linear issue”. <a href="https://linear.app/settings/account/security" target="_blank" rel="noreferrer">Linear security settings</a>.</p>

      <button id="save" type="submit">Save and open Sift</button>
      <p class="error" id="error" role="alert"></p>
      <p class="ok" id="ok" role="status"></p>
    </form>

    <div class="note">
      <i aria-hidden="true"></i>
      <span>The GitHub token and Linear key are encrypted with Windows DPAPI for your Windows user and stored in your local Sift data folder. They are never sent to this page, to analytics, or anywhere except GitHub and Linear.</span>
    </div>
  </main>

  <script>
    (function () {
      var form = document.getElementById("form");
      var save = document.getElementById("save");
      var error = document.getElementById("error");
      var ok = document.getElementById("ok");
      form.addEventListener("submit", async function (event) {
        event.preventDefault();
        error.style.display = "none";
        ok.style.display = "none";
        var githubToken = document.getElementById("github").value.trim();
        var linearKey = document.getElementById("linear").value.trim();
        if (!githubToken) {
          error.textContent = "Paste a GitHub token first.";
          error.style.display = "block";
          return;
        }
        save.disabled = true;
        save.textContent = "Checking…";
        try {
          var response = await fetch("/api/setup", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ githubToken: githubToken, linearKey: linearKey || undefined })
          });
          var payload = await response.json().catch(function () { return {}; });
          if (!response.ok) throw new Error(payload.error || "Could not save the credentials.");
          ok.textContent = payload.login ? "Connected as " + payload.login + ". Opening Sift…" : "Saved. Opening Sift…";
          ok.style.display = "block";
          save.textContent = "Opening…";
          setTimeout(function () { location.replace("/"); }, 450);
        } catch (failure) {
          error.textContent = failure && failure.message ? failure.message : "Could not save the credentials.";
          error.style.display = "block";
          save.disabled = false;
          save.textContent = "Save and open Sift";
        }
      });
    })();
  </script>
</body>
</html>`;
