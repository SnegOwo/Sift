import "./env";
import path from "node:path";
import express from "express";
import {
  fetchActivity,
  fetchInbox,
  fetchItemDetail,
  fetchUserProfile,
  getTokenInfo,
  GitHubError,
  resetGitHubCache,
} from "./github";
import {
  buildAgentPrompt,
  createAgentSession,
  discoverOpencode,
  ensureClient,
  getOpencodeStatus,
  openDeepLink,
  sendPrompt,
  startOpencode,
  subscribeAgentEvents,
} from "./opencode";
import {
  inspectDirectory,
  mappingFor,
  mappingsWithStatus,
  readSettings,
  updateSettings,
} from "./settings";
import { autoMapFolders } from "./mapper";
import {
  addLooker,
  listLooker,
  loadAllLooker,
  removeLooker,
  unloadAllLooker,
} from "./looker";
import {
  createLinearIssue,
  getLinearOptions,
  resetLinearCache,
} from "./linear";
import { getStartupStatus, setStartupEnabled } from "./startup";
import { WEB_DIR } from "./env";
import { SETUP_HTML } from "./setup-page";
import { writeStoredCredentials } from "./vault";
import type {
  AgentIntent,
  Comment,
  InboxItem,
} from "../shared/types";

const PORT = Number(process.env.PORT || 8787);
const HOST = process.env.HOST || "127.0.0.1";
const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "2mb" }));
app.use((req, res, next) => {
  if (req.method === "GET" || req.method === "HEAD") return next();
  const origin = req.headers.origin;
  if (!origin) return next();
  try {
    if (new URL(origin).host !== req.headers.host) {
      res.status(403).json({ error: "Cross-origin write blocked." });
      return;
    }
  } catch {
    res.status(403).json({ error: "Cross-origin write blocked." });
    return;
  }
  next();
});

app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=(), payment=()",
  );
  res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
  next();
});

app.get("/setup", (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  );
  res.type("html").send(SETUP_HTML);
});

app.post("/api/setup", async (req, res) => {
  const githubToken =
    typeof req.body?.githubToken === "string"
      ? req.body.githubToken.trim()
      : "";
  const linearKey =
    typeof req.body?.linearKey === "string" ? req.body.linearKey.trim() : "";

  if (!githubToken) {
    res.status(400).json({ error: "A GitHub token is required." });
    return;
  }
  if (githubToken.length > 500 || linearKey.length > 500) {
    res.status(400).json({ error: "That token is too long." });
    return;
  }

  try {
    const response = await fetch("https://api.github.com/user", {
      headers: {
        authorization: `bearer ${githubToken}`,
        accept: "application/vnd.github+json",
        "user-agent": "sift-local-inbox",
      },
      signal: AbortSignal.timeout(15_000),
    });

    if (!response.ok) {
      res.status(400).json({
        error:
          response.status === 401
            ? "GitHub rejected that token. Check that it is copied fully and has repo + notifications access."
            : `GitHub returned HTTP ${response.status} while checking the token.`,
      });
      return;
    }

    const profile = (await response.json()) as { login?: string };

    if (linearKey) {
      const linear = await fetch("https://api.linear.app/graphql", {
        method: "POST",
        headers: {
          authorization: linearKey,
          "content-type": "application/json",
          "user-agent": "sift-local-inbox",
        },
        body: JSON.stringify({ query: "query { viewer { id } }" }),
        signal: AbortSignal.timeout(15_000),
      });
      const payload = (await linear.json().catch(() => null)) as
        | { errors?: unknown }
        | null;
      if (!linear.ok || payload?.errors) {
        res.status(400).json({ error: "Linear rejected that API key." });
        return;
      }
    }

    await writeStoredCredentials({
      githubToken,
      ...(linearKey ? { linearKey } : {}),
    });
    resetGitHubCache();
    resetLinearCache();

    res.json({
      ok: true,
      login: profile.login ?? null,
      scopes: response.headers.get("x-oauth-scopes") ?? "",
    });
  } catch (error) {
    res.status(500).json({
      error:
        error instanceof Error
          ? `Could not store the credentials securely: ${error.message}`
          : "Could not store the credentials securely.",
    });
  }
});

app.get("/", async (_req, res, next) => {
  try {
    await getTokenInfo();
    next();
  } catch {
    res.redirect("/setup");
  }
});

app.get("/api/health", async (_req, res) => {
  let tokenSource: string | null = null;
  let tokenError: string | null = null;
  try {
    tokenSource = (await getTokenInfo()).source;
  } catch (error) {
    tokenError =
      error instanceof Error ? error.message : "No GitHub token available.";
  }
  res.json({
    ok: true,
    tokenSource,
    tokenError,
    opencode: getOpencodeStatus(),
    cwd: process.cwd(),
  });
});

app.get("/api/inbox", async (req, res) => {
  const response = await fetchInbox(req.query.force === "1");
  res.json(response);
});

app.get("/api/user/:login", async (req, res) => {
  const login = String(req.params.login || "");
  try {
    res.json(await fetchUserProfile(login));
  } catch (error) {
    res.status(404).json({
      error:
        error instanceof Error ? error.message : "That profile is unavailable.",
    });
  }
});

app.get("/api/looker", async (_req, res) => {
  res.json(await listLooker());
});

app.post("/api/looker", async (req, res) => {
  try {
    const item = await addLooker(String(req.body?.reference || ""));
    res.json({ item });
  } catch (error) {
    res.status(400).json({
      error:
        error instanceof Error
          ? error.message
          : "That PR or issue could not be added.",
    });
  }
});

app.post("/api/looker/load-all", async (req, res) => {
  try {
    const input = Array.isArray(req.body?.repos)
      ? req.body.repos.map((repo: unknown) => String(repo))
      : [];
    const repos = await loadAllLooker(input);
    res.json({ repos });
  } catch (error) {
    res.status(400).json({
      error:
        error instanceof Error
          ? error.message
          : "No projects could be loaded.",
    });
  }
});

app.delete("/api/looker/all", async (_req, res) => {
  await unloadAllLooker();
  res.json({ ok: true });
});

app.delete("/api/looker", async (req, res) => {
  const repo = String(req.query.repo || "");
  const number = Number(req.query.number || 0);
  if (!repo || !Number.isInteger(number) || number <= 0) {
    res.status(400).json({ error: "repo and number are required." });
    return;
  }
  await removeLooker(repo, number);
  res.json({ ok: true });
});

app.get("/api/startup", async (_req, res) => {
  res.json(await getStartupStatus());
});

app.post("/api/startup", async (req, res) => {
  try {
    const status = await setStartupEnabled(Boolean(req.body?.enabled));
    res.json(status);
  } catch (error) {
    res.status(400).json({
      error:
        error instanceof Error
          ? error.message
          : "The startup shortcut could not be changed.",
    });
  }
});

app.get("/api/linear/options", async (_req, res) => {
  res.json(await getLinearOptions());
});

app.post("/api/linear/issues", async (req, res) => {
  try {
    const issue = await createLinearIssue({
      title: String(req.body?.title || ""),
      description:
        typeof req.body?.description === "string"
          ? req.body.description
          : "",
      teamId: typeof req.body?.teamId === "string" ? req.body.teamId : undefined,
      labelIds: Array.isArray(req.body?.labelIds)
        ? req.body.labelIds.map((id: unknown) => String(id))
        : [],
      priority: Number(req.body?.priority ?? 0),
      stateId:
        typeof req.body?.stateId === "string" ? req.body.stateId : undefined,
      projectId:
        typeof req.body?.projectId === "string"
          ? req.body.projectId
          : undefined,
      assigneeId:
        typeof req.body?.assigneeId === "string"
          ? req.body.assigneeId
          : undefined,
    });
    res.json({ issue });
  } catch (error) {
    res.status(400).json({
      error:
        error instanceof Error
          ? error.message
          : "Linear could not create the issue.",
    });
  }
});

app.get("/api/activity", async (_req, res) => {
  try {
    res.json(await fetchActivity());
  } catch (error) {
    res.json({
      login: null,
      total: 0,
      weeks: [],
      from: "",
      to: "",
      error:
        error instanceof Error
          ? error.message
          : "Contribution activity is unavailable.",
    });
  }
});

app.get("/api/item", async (req, res) => {
  const repo = String(req.query.repo || "");
  const number = Number(req.query.number || 0);
  const kind = req.query.kind === "pr" ? "pr" : "issue";
  const detail = await fetchItemDetail(repo, number, kind);
  res.json(detail);
});

app.get("/api/settings", async (_req, res) => {
  const settings = await readSettings();
  res.json({
    ...settings,
    mappings: await mappingsWithStatus(),
  });
});

app.put("/api/settings", async (req, res) => {
  try {
    const settings = await updateSettings({
      repoMappings: req.body?.repoMappings,
      refreshSeconds: req.body?.refreshSeconds,
    });
    res.json({
      ...settings,
      mappings: await mappingsWithStatus(),
    });
  } catch (error) {
    res.status(400).json({
      error:
        error instanceof Error ? error.message : "Those settings are not valid.",
    });
  }
});

app.post("/api/settings/validate", async (req, res) => {
  const folder = String(req.body?.path || "");
  res.json({
    ...(await inspectDirectory(folder)),
    path: folder,
  });
});

app.post("/api/mappings/auto", async (_req, res) => {
  try {
    res.json(await autoMapFolders());
  } catch (error) {
    res.status(400).json({
      error:
        error instanceof Error
          ? error.message
          : "The folder mapper could not finish.",
    });
  }
});

app.get("/api/opencode/status", async (_req, res) => {
  res.json(await discoverOpencode());
});

app.post("/api/opencode/start", async (_req, res) => {
  try {
    res.json(await startOpencode());
  } catch (error) {
    res.status(503).json({
      state: "error",
      error:
        error instanceof Error ? error.message : "Could not start OpenCode.",
    });
  }
});

app.post("/api/opencode/session", async (req, res) => {
  const repo = String(req.body?.repo || "");
  const title = String(req.body?.title || "GitHub inbox item");

  // The working directory is always the folder mapped for this repository.
  // Never let the request body point the agent at an arbitrary path.
  const directory = repo ? await mappingFor(repo) : null;
  if (!directory) {
    res.status(400).json({
      code: "mapping_missing",
      error: `No local folder is mapped for ${repo || "this repository"}.`,
      hint: "Add a repo → folder mapping in Settings so OpenCode can open the checkout.",
    });
    return;
  }

  try {
    const info = await createAgentSession(directory, title);
    res.json(info);
  } catch (error) {
    res.status(503).json({
      code: "opencode_error",
      error:
        error instanceof Error
          ? error.message
          : "OpenCode could not create the session.",
    });
  }
});

app.post("/api/opencode/prompt", async (req, res) => {
  const sessionID = String(req.body?.sessionID || "");
  if (!sessionID) {
    res.status(400).json({ error: "sessionID is required." });
    return;
  }

  try {
    await ensureClient();

    if (typeof req.body?.text === "string" && req.body.text.trim()) {
      await sendPrompt(sessionID, req.body.text.trim());
      res.json({ ok: true });
      return;
    }

    const item = req.body?.item as InboxItem | undefined;
    const comments = Array.isArray(req.body?.comments)
      ? (req.body.comments as Comment[])
      : [];
    const intent = req.body?.intent as AgentIntent | undefined;
    const question =
      typeof req.body?.question === "string" ? req.body.question.trim() : "";
    if (!item || (!intent && !question)) {
      res.status(400).json({ error: "item and intent or question are required." });
      return;
    }

    const prompt = buildAgentPrompt(item, comments, intent ?? null, question);
    await sendPrompt(sessionID, prompt);
    res.json({ ok: true });
  } catch (error) {
    res.status(503).json({
      code: "opencode_error",
      error:
        error instanceof Error ? error.message : "OpenCode rejected the prompt.",
    });
  }
});

app.get("/api/opencode/events", (req, res) => {
  const sessionID = String(req.query.sessionID || "");
  if (!sessionID) {
    res.status(400).json({ error: "sessionID is required." });
    return;
  }

  res.writeHead(200, {
    "content-type": "text/event-stream; charset=utf-8",
    "cache-control": "no-cache, no-transform",
    connection: "keep-alive",
    "x-accel-buffering": "no",
  });
  res.write(": connected\n\n");

  const headerId = Number(req.headers["last-event-id"] || 0);
  const queryId = Number(req.query.after || 0);
  const lastEventId = Number.isFinite(headerId) && headerId > 0 ? headerId : queryId;
  let alive = true;

  const unsubscribe = subscribeAgentEvents(
    sessionID,
    (event) => {
      if (!alive || res.writableEnded) return;
      try {
        res.write(`id: ${event.seq}\n`);
        res.write("event: agent\n");
        res.write(`data: ${JSON.stringify(event)}\n\n`);
      } catch {
        alive = false;
      }
    },
    Number.isFinite(lastEventId) ? lastEventId : 0,
  );

  const keepAlive = setInterval(() => {
    if (!alive || res.writableEnded) return;
    try {
      res.write(": keepalive\n\n");
    } catch {
      alive = false;
    }
  }, 15_000);

  req.on("close", () => {
    alive = false;
    clearInterval(keepAlive);
    unsubscribe();
  });
});

app.post("/api/opencode/pair", async (_req, res) => {
  const link = await openDeepLink();
  res.json({ link });
});

// In production we serve the built bundle; in development Vite owns the
// client. Do not auto-detect dist here, or a stale build would shadow HMR.
const isProduction = process.env.NODE_ENV === "production";

if (isProduction) {
  const dist = WEB_DIR;
  app.use((req, res, next) => {
    if (req.path.startsWith("/setup")) return next();
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
    );
    next();
  });
  app.use(express.static(dist));
  app.use((req, res, next) => {
    if (req.method !== "GET" || req.path.startsWith("/api/")) return next();
    res.sendFile(path.join(dist, "index.html"));
  });
} else {
  const { createServer } = await import("vite");
  const vite = await createServer({
    server: { middlewareMode: true },
    appType: "spa",
  });
  app.use(vite.middlewares);
}

app.use(
  (
    error: unknown,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction,
  ) => {
    const known = error instanceof GitHubError;
    const status =
      known && (error.code === "token_missing" || error.code === "token_invalid")
        ? 401
        : known && error.code === "not_found"
          ? 404
          : known && error.code === "rate_limited"
            ? 429
            : 500;
    if (res.headersSent) return;
    res.status(status).json({
      error: error instanceof Error ? error.message : "Unexpected server error.",
      code: known ? error.code : "server_error",
      hint: known ? error.hint : undefined,
    });
  },
);

app.listen(PORT, HOST, () => {
  console.log(`\n  Sift - http://localhost:${PORT}\n`);
  console.log(
    `  GitHub - ${
      process.env.GITHUB_TOKEN || process.env.GH_TOKEN
        ? "GITHUB_TOKEN from environment"
        : "falling back to `gh auth token`"
    }`,
  );
  console.log("  OpenCode - discovered when the inbox loads\n");
});
