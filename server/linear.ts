import type {
  LinearLabel,
  LinearMember,
  LinearOptions,
  LinearProject,
  LinearState,
  LinearTeam,
  LinearCreatedIssue,
} from "../shared/types";
import { IS_PACKAGED } from "./env";
import { getStoredLinearKey } from "./vault";

const LINEAR_API = "https://api.linear.app/graphql";

interface GraphQLResponse<T> {
  data?: T;
  errors?: Array<{ message: string; extensions?: { code?: string } }>;
}

async function apiKey(): Promise<string | null> {
  const key = process.env.LINEAR_API_KEY?.trim();
  if (key) return key;
  return getStoredLinearKey();
}

async function graphql<T>(
  query: string,
  variables: Record<string, unknown> = {},
): Promise<T> {
  const token = await apiKey();
  if (!token) throw new Error("LINEAR_API_KEY is not configured.");

  const response = await fetch(LINEAR_API, {
    method: "POST",
    headers: {
      authorization: token,
      "content-type": "application/json",
      "user-agent": "sift-local-inbox",
    },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(20_000),
  });

  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw new Error(
      response.status === 401
        ? "Linear rejected the API key."
        : `Linear returned HTTP ${response.status}. ${text.slice(0, 160)}`.trim(),
    );
  }

  const payload = (await response.json()) as GraphQLResponse<T>;
  if (!payload.data) {
    throw new Error(
      payload.errors?.map((error) => error.message).join(" · ") ||
        "Linear returned no data.",
    );
  }
  return payload.data;
}

function isYoutubeTeam(team: LinearTeam): boolean {
  return /(^|\b)(ytb|youtube)(\b|$)/i.test(`${team.key} ${team.name}`);
}

interface TeamSummary {
  id: string;
  key: string;
  name: string;
}

interface TeamDetail extends TeamSummary {
  labels: { nodes: LinearLabel[] };
  states: { nodes: LinearState[] };
  projects: { nodes: LinearProject[] };
  members: { nodes: LinearMember[] };
}

interface ViewerPayload {
  viewer: { id: string; name: string; email: string };
  teams: { nodes: TeamSummary[] };
}

let optionsCache:
  | { value: LinearOptions; at: number; token: string }
  | null = null;

export function resetLinearCache() {
  optionsCache = null;
}

const EMPTY_OPTIONS: LinearOptions = {
  configured: false,
  viewer: null,
  teams: [],
  defaultTeamId: null,
  team: null,
  labels: [],
  states: [],
  projects: [],
  members: [],
};

export async function getLinearOptions(): Promise<LinearOptions> {
  const token = await apiKey();
  if (!token) {
    return {
      ...EMPTY_OPTIONS,
      error: IS_PACKAGED
        ? "Add a Linear API key in Setup to create issues from Sift."
        : "Set LINEAR_API_KEY in .env to create issues from Sift. The key stays on the local server.",
    };
  }

  if (optionsCache && optionsCache.token === token && Date.now() - optionsCache.at < 60_000) {
    return optionsCache.value;
  }

  try {
    const viewerData = await graphql<ViewerPayload>(`
      query LinearOptions {
        viewer { id name email }
        teams(first: 50) {
          nodes { id key name }
        }
      }
    `);

    const teams = viewerData.teams.nodes
      .filter((team) => !isYoutubeTeam(team))
      .sort((left, right) => left.name.localeCompare(right.name));
    const defaultTeam =
      teams.find((team) => team.key.toUpperCase() === "DEV") ?? teams[0];

    if (!defaultTeam) {
      const value: LinearOptions = {
        ...EMPTY_OPTIONS,
        configured: true,
        viewer: viewerData.viewer,
        error: "No non-YouTube Linear team is available to Sift.",
      };
      optionsCache = { value, at: Date.now(), token };
      return value;
    }

    const detailData = await graphql<{ team: TeamDetail }>(
      `
        query LinearTeam($id: String!) {
          team(id: $id) {
            id key name
            labels(first: 100) { nodes { id name color } }
            states(first: 50) { nodes { id name type color position } }
            projects(first: 50) { nodes { id name state } }
            members(first: 50) { nodes { id name displayName email avatarUrl } }
          }
        }
      `,
      { id: defaultTeam.id },
    );

    const team = detailData.team;
    const value: LinearOptions = {
      configured: true,
      viewer: viewerData.viewer,
      teams,
      defaultTeamId: team.id,
      team: { id: team.id, key: team.key, name: team.name },
      labels: [...team.labels.nodes].sort((left, right) =>
        left.name.localeCompare(right.name),
      ),
      states: [...team.states.nodes].sort(
        (left, right) => left.position - right.position,
      ),
      projects: [...team.projects.nodes].sort((left, right) =>
        left.name.localeCompare(right.name),
      ),
      members: [...team.members.nodes].sort((left, right) =>
        (left.displayName || left.name).localeCompare(right.displayName || right.name),
      ),
    };
    optionsCache = { value, at: Date.now(), token };
    return value;
  } catch (error) {
    return {
      ...EMPTY_OPTIONS,
      configured: true,
      error:
        error instanceof Error
          ? error.message
          : "Linear could not be reached.",
    };
  }
}

export interface CreateIssueInput {
  title: string;
  description?: string;
  teamId?: string;
  labelIds?: string[];
  priority?: number;
  stateId?: string;
  projectId?: string;
  assigneeId?: string;
}

interface CreatePayload {
  issueCreate: {
    success: boolean;
    issue: {
      id: string;
      identifier: string;
      title: string;
      url: string;
      team: { id: string; key: string; name: string };
      state: { name: string } | null;
    } | null;
  };
}

export async function createLinearIssue(
  input: CreateIssueInput,
): Promise<LinearCreatedIssue> {
  const title = input.title.trim();
  if (title.length < 3) {
    throw new Error("Give the issue a title of at least 3 characters.");
  }
  if (title.length > 250) {
    throw new Error("Keep the issue title under 250 characters.");
  }
  const description = (input.description ?? "").trim().slice(0, 20_000);
  const priority = Number.isInteger(input.priority)
    ? Math.max(0, Math.min(4, input.priority as number))
    : 0;

  const options = await getLinearOptions();
  if (!options.configured) throw new Error(options.error ?? "Linear is not configured.");
  if (!options.teams.length) {
    throw new Error(options.error ?? "No Linear team is available.");
  }

  const requestedTeam = input.teamId
    ? options.teams.find((entry) => entry.id === input.teamId)
    : options.teams.find((entry) => entry.id === options.defaultTeamId);
  if (input.teamId && !requestedTeam) {
    throw new Error("Issues from Sift can only be created in the Dev team.");
  }
  const team = requestedTeam ?? options.teams.find(
    (entry) => entry.id === options.defaultTeamId,
  );
  if (!team || isYoutubeTeam(team)) {
    throw new Error("Issues from Sift can only be created in the Dev team.");
  }

  const allowedLabels = new Set(options.labels.map((label) => label.id));
  const labelIds = (input.labelIds ?? []).filter((id) => allowedLabels.has(id));
  const allowedStates = new Set(options.states.map((state) => state.id));
  const allowedProjects = new Set(options.projects.map((project) => project.id));
  const allowedMembers = new Set(options.members.map((member) => member.id));

  const issueInput: Record<string, unknown> = {
    title,
    teamId: team.id,
    priority,
  };
  if (description) issueInput.description = description;
  if (labelIds.length) issueInput.labelIds = labelIds;
  if (input.stateId && allowedStates.has(input.stateId)) {
    issueInput.stateId = input.stateId;
  }
  if (input.projectId && allowedProjects.has(input.projectId)) {
    issueInput.projectId = input.projectId;
  }
  if (input.assigneeId && allowedMembers.has(input.assigneeId)) {
    issueInput.assigneeId = input.assigneeId;
  }

  const payload = await graphql<CreatePayload>(
    `
      mutation SiftCreateIssue($input: IssueCreateInput!) {
        issueCreate(input: $input) {
          success
          issue {
            id
            identifier
            title
            url
            team { id key name }
            state { name }
          }
        }
      }
    `,
    { input: issueInput },
  );

  const created = payload.issueCreate;
  if (!created.success || !created.issue) {
    throw new Error("Linear did not create the issue.");
  }

  optionsCache = null;
  return {
    id: created.issue.id,
    identifier: created.issue.identifier,
    title: created.issue.title,
    url: created.issue.url,
    teamKey: created.issue.team.key,
    teamName: created.issue.team.name,
    stateName: created.issue.state?.name ?? null,
  };
}
