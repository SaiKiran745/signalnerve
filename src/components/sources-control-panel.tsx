"use client";

import { useEffect, useState } from "react";
import type { SourceConnectionView, SourceType } from "@/types/company-brain";

type SourcesResponse = {
  adapters: SourceType[];
  connections: SourceConnectionView[];
};

export function SourcesControlPanel() {
  const [connections, setConnections] = useState<SourceConnectionView[]>([]);
  const [isSyncing, setIsSyncing] = useState<string | null>(null);
  const [message, setMessage] = useState("No sources synced yet.");
  const [githubRepository, setGithubRepository] = useState("owner/repo");
  const [githubToken, setGithubToken] = useState("");
  const [includeIssues, setIncludeIssues] = useState(true);
  const [includePullRequests, setIncludePullRequests] = useState(true);
  const [includeComments, setIncludeComments] = useState(false);
  const [includeClosed, setIncludeClosed] = useState(false);
  const [githubDateFrom, setGithubDateFrom] = useState("");
  const [githubDateTo, setGithubDateTo] = useState("");
  const [githubMaxItems, setGithubMaxItems] = useState(50);

  async function loadSources() {
    const response = await fetch("/api/sources", { cache: "no-store" });
    const data = (await response.json()) as SourcesResponse;
    setConnections(data.connections);
  }

  async function syncSource(sourceType?: SourceType) {
    setIsSyncing(sourceType ?? "ALL");
    const response = await fetch("/api/sources/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(sourceType ? { sourceType } : {}),
    });
    const data = (await response.json()) as { summaries: Array<{ artifactCount: number }> };
    const artifactCount = data.summaries.reduce((sum, summary) => sum + summary.artifactCount, 0);
    setMessage(`Synced ${artifactCount} artifacts.`);
    await loadSources();
    setIsSyncing(null);
  }

  async function connectGithub() {
    setIsSyncing("GITHUB_CONNECT");
    const response = await fetch("/api/sources/github", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        repository: githubRepository,
        token: githubToken,
        includeIssues,
        includePullRequests,
        includeComments,
        includeClosed,
        dateFrom: githubDateFrom,
        dateTo: githubDateTo,
        maxItems: githubMaxItems,
      }),
    });
    const data = (await response.json()) as { message?: string };
    setMessage(data.message ?? (response.ok ? "GitHub connected." : "GitHub connection failed."));
    await loadSources();
    setIsSyncing(null);
  }

  async function disconnectGithub() {
    setIsSyncing("GITHUB_DISCONNECT");
    await fetch("/api/sources/github", { method: "DELETE" });
    setMessage("GitHub disconnected and GitHub artifacts removed for this organization.");
    await loadSources();
    setIsSyncing(null);
  }

  useEffect(() => {
    void loadSources();
  }, []);

  return (
    <section className="stack">
      <div className="action-bar">
        <button
          className="primary-button"
          onClick={() => void syncSource()}
          disabled={Boolean(isSyncing)}
        >
          Sync all demo sources
        </button>
        <span className="muted">{isSyncing ? "Syncing..." : message}</span>
      </div>

      <h2>Real sources</h2>
      <div className="source-grid">
        <GitHubCard
          connection={connections.find((connection) => connection.sourceType === "GITHUB")}
          disabled={Boolean(isSyncing)}
          repository={githubRepository}
          token={githubToken}
          includeIssues={includeIssues}
          includePullRequests={includePullRequests}
          includeComments={includeComments}
          includeClosed={includeClosed}
          dateFrom={githubDateFrom}
          dateTo={githubDateTo}
          maxItems={githubMaxItems}
          onRepositoryChange={setGithubRepository}
          onTokenChange={setGithubToken}
          onIncludeIssuesChange={setIncludeIssues}
          onIncludePullRequestsChange={setIncludePullRequests}
          onIncludeCommentsChange={setIncludeComments}
          onIncludeClosedChange={setIncludeClosed}
          onDateFromChange={setGithubDateFrom}
          onDateToChange={setGithubDateTo}
          onMaxItemsChange={setGithubMaxItems}
          onConnect={() => void connectGithub()}
          onSync={() => void syncSource("GITHUB")}
          onDisconnect={() => void disconnectGithub()}
        />
      </div>

      <h2>Demo sources</h2>
      <div className="source-grid">
        {connections
          .filter((connection) => connection.sourceType !== "GITHUB")
          .map((connection) => (
            <SourceCard
              connection={connection}
              disabled={Boolean(isSyncing)}
              onSync={() => void syncSource(connection.sourceType)}
              key={connection.id}
            />
          ))}
      </div>

      <h2>Coming soon</h2>
      <div className="source-grid">
        {["Slack OAuth", "Linear/Jira OAuth", "Notion OAuth", "Transcript upload"].map((source) => (
          <article className="panel" key={source}>
            <div className="row-between">
              <span className="source-type">{source}</span>
              <span className="status-pill">coming soon</span>
            </div>
            <p>Adapter boundary exists. Real setup UI and OAuth will follow after GitHub.</p>
          </article>
        ))}
      </div>
    </section>
  );
}

function SourceCard({
  connection,
  disabled,
  onSync,
}: {
  connection: SourceConnectionView;
  disabled: boolean;
  onSync: () => void;
}) {
  return (
    <article className="panel">
      <div className="row-between">
        <span className="source-type">{connection.sourceType}</span>
        <span className="status-pill">{connection.status.toLowerCase()}</span>
      </div>
      <h2>{connection.displayName}</h2>
      <p>
        Demo source. {connection.artifactCount} artifacts
        {connection.lastSyncedAt
          ? ` synced ${new Date(connection.lastSyncedAt).toLocaleString()}`
          : " ready to sync"}
      </p>
      <button className="secondary-button" onClick={onSync} disabled={disabled}>
        Sync demo source
      </button>
    </article>
  );
}

function GitHubCard({
  connection,
  disabled,
  repository,
  token,
  includeIssues,
  includePullRequests,
  includeComments,
  includeClosed,
  dateFrom,
  dateTo,
  maxItems,
  onRepositoryChange,
  onTokenChange,
  onIncludeIssuesChange,
  onIncludePullRequestsChange,
  onIncludeCommentsChange,
  onIncludeClosedChange,
  onDateFromChange,
  onDateToChange,
  onMaxItemsChange,
  onConnect,
  onSync,
  onDisconnect,
}: {
  connection?: SourceConnectionView;
  disabled: boolean;
  repository: string;
  token: string;
  includeIssues: boolean;
  includePullRequests: boolean;
  includeComments: boolean;
  includeClosed: boolean;
  dateFrom: string;
  dateTo: string;
  maxItems: number;
  onRepositoryChange: (value: string) => void;
  onTokenChange: (value: string) => void;
  onIncludeIssuesChange: (value: boolean) => void;
  onIncludePullRequestsChange: (value: boolean) => void;
  onIncludeCommentsChange: (value: boolean) => void;
  onIncludeClosedChange: (value: boolean) => void;
  onDateFromChange: (value: string) => void;
  onDateToChange: (value: string) => void;
  onMaxItemsChange: (value: number) => void;
  onConnect: () => void;
  onSync: () => void;
  onDisconnect: () => void;
}) {
  const repositoryMetadata = Array.isArray(connection?.metadata?.repositoryMetadata)
    ? (connection.metadata.repositoryMetadata as Array<Record<string, unknown>>)
    : [];
  const firstRepository = repositoryMetadata[0];

  return (
    <article className="panel">
      <div className="row-between">
        <span className="source-type">GITHUB</span>
        <span className="status-pill">{connection?.status.toLowerCase() ?? "disconnected"}</span>
      </div>
      <h2>GitHub repository</h2>
      <p>
        Real source. Use a fine-grained read-only token for Issues and Pull Requests. Set
        ALLOW_REAL_GITHUB_INGESTION=true before connecting a real repository.
      </p>
      <p className="muted">
        Token storage is plaintext in this local readiness build. Use a scoped token for one repo
        only.
      </p>
      <p className="muted">
        Minimum permissions: repository metadata read, Issues read, Pull Requests read. No GitHub
        write action is performed in this phase. Avoid broad classic tokens.
      </p>
      <p className="muted">
        {connection?.artifactCount ?? 0} artifacts
        {connection?.lastSyncedAt
          ? ` synced ${new Date(connection.lastSyncedAt).toLocaleString()}`
          : " not synced yet"}
        {connection?.lastError ? ` · ${connection.lastError}` : ""}
      </p>
      {typeof connection?.metadata?.tokenStorageWarning === "string" ? (
        <p className="muted">{connection.metadata.tokenStorageWarning}</p>
      ) : null}
      {firstRepository ? (
        <dl className="metadata-list">
          <div>
            <dt>Validated repo</dt>
            <dd>{String(firstRepository.fullName ?? repository)}</dd>
          </div>
          <div>
            <dt>Visibility</dt>
            <dd>{String(firstRepository.visibility ?? "unknown")}</dd>
          </div>
          <div>
            <dt>Default branch</dt>
            <dd>{String(firstRepository.defaultBranch ?? "unknown")}</dd>
          </div>
        </dl>
      ) : null}
      <label className="field-label">
        Repository
        <input value={repository} onChange={(event) => onRepositoryChange(event.target.value)} />
      </label>
      <label className="field-label">
        GitHub token
        <input
          type="password"
          value={token}
          onChange={(event) => onTokenChange(event.target.value)}
          placeholder="ghp_..."
        />
      </label>
      <div className="option-grid">
        <label>
          <input
            type="checkbox"
            checked={includeIssues}
            onChange={(event) => onIncludeIssuesChange(event.target.checked)}
          />
          Issues
        </label>
        <label>
          <input
            type="checkbox"
            checked={includePullRequests}
            onChange={(event) => onIncludePullRequestsChange(event.target.checked)}
          />
          Pull requests
        </label>
        <label>
          <input
            type="checkbox"
            checked={includeComments}
            onChange={(event) => onIncludeCommentsChange(event.target.checked)}
          />
          Comments
        </label>
        <label>
          <input
            type="checkbox"
            checked={includeClosed}
            onChange={(event) => onIncludeClosedChange(event.target.checked)}
          />
          Closed items
        </label>
      </div>
      <div className="form-grid">
        <label className="field-label">
          Updated after
          <input
            type="date"
            value={dateFrom}
            onChange={(event) => onDateFromChange(event.target.value)}
          />
        </label>
        <label className="field-label">
          Updated before
          <input
            type="date"
            value={dateTo}
            onChange={(event) => onDateToChange(event.target.value)}
          />
        </label>
        <label className="field-label">
          Max items
          <input
            type="number"
            min={1}
            max={100}
            value={maxItems}
            onChange={(event) => onMaxItemsChange(Number(event.target.value))}
          />
        </label>
      </div>
      <div className="action-bar">
        <button className="primary-button" onClick={onConnect} disabled={disabled}>
          Connect GitHub
        </button>
        <button className="secondary-button" onClick={onSync} disabled={disabled}>
          Sync repo
        </button>
        <button className="secondary-button" onClick={onDisconnect} disabled={disabled}>
          Disconnect and delete imported data
        </button>
      </div>
    </article>
  );
}
