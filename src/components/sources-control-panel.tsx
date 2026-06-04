"use client";

import { useEffect, useState } from "react";
import { FeedbackBanner, LoadingState, SourceStatusCard } from "@/components/premium-ui";
import type { SourceConnectionView, SourceType } from "@/types/company-brain";

type SourcesResponse = {
  adapters: SourceType[];
  connections: SourceConnectionView[];
};

export function SourcesControlPanel({ demoEnabled = true }: { demoEnabled?: boolean }) {
  const [connections, setConnections] = useState<SourceConnectionView[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSyncing, setIsSyncing] = useState<string | null>(null);
  const [message, setMessage] = useState("No sources synced yet.");
  const [banner, setBanner] = useState<{
    title: string;
    body?: string;
    tone?: "info" | "success" | "warning" | "error";
  } | null>(null);
  const [githubRepository, setGithubRepository] = useState("owner/repo");
  const [githubToken, setGithubToken] = useState("");
  const [includeIssues, setIncludeIssues] = useState(true);
  const [includePullRequests, setIncludePullRequests] = useState(true);
  const [includeComments, setIncludeComments] = useState(false);
  const [includeReadme, setIncludeReadme] = useState(true);
  const [includeFileTree, setIncludeFileTree] = useState(true);
  const [includeKeyFiles, setIncludeKeyFiles] = useState(true);
  const [includeAppSourceSummaries, setIncludeAppSourceSummaries] = useState(true);
  const [includeClosed, setIncludeClosed] = useState(false);
  const [githubDateFrom, setGithubDateFrom] = useState("");
  const [githubDateTo, setGithubDateTo] = useState("");
  const [githubMaxItems, setGithubMaxItems] = useState(50);

  async function loadSources() {
    setIsLoading(true);
    try {
      const response = await fetch("/api/sources", { cache: "no-store" });
      const data = (await response.json()) as SourcesResponse & { error?: string };
      if (response.status === 401) {
        setBanner({
          tone: "warning",
          title: "Please log in",
          body: "Sign in to connect or sync sources.",
        });
        return;
      }
      if (!response.ok) {
        setBanner({ tone: "error", title: "Sources unavailable", body: data.error });
        return;
      }
      setConnections(data.connections);
    } catch {
      setBanner({
        tone: "error",
        title: "Sources unavailable",
        body: "Refresh or try again in a moment.",
      });
    } finally {
      setIsLoading(false);
    }
  }

  async function syncSource(sourceType?: SourceType) {
    setIsSyncing(sourceType ?? "ALL");
    setBanner({ tone: "info", title: "Sync started", body: "Creating cited company memory." });
    try {
      const response = await fetch("/api/sources/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sourceType ? { sourceType } : {}),
      });
      const data = (await response.json()) as {
        summaries?: Array<{ artifactCount: number }>;
        error?: string;
      };
      if (response.status === 401) {
        setBanner({ tone: "warning", title: "Please log in", body: "Sign in to sync sources." });
        return;
      }
      if (!response.ok || !data.summaries) {
        setBanner({ tone: "error", title: "Sync failed", body: data.error });
        return;
      }
      const artifactCount = data.summaries.reduce((sum, summary) => sum + summary.artifactCount, 0);
      setMessage(`Synced ${artifactCount} artifacts.`);
      setBanner({
        tone: "success",
        title: "Source synced",
        body: `${artifactCount} artifacts are ready for questions.`,
      });
      await loadSources();
    } catch {
      setBanner({ tone: "error", title: "Sync failed", body: "Try again in a moment." });
    } finally {
      setIsSyncing(null);
    }
  }

  async function connectGithub() {
    setIsSyncing("GITHUB_CONNECT");
    setBanner({
      tone: "info",
      title: "Testing GitHub access",
      body: "Validating repository access.",
    });
    try {
      const response = await fetch("/api/sources/github", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          repository: githubRepository,
          token: githubToken,
          includeIssues,
          includePullRequests,
          includeComments,
          includeReadme,
          includeFileTree,
          includeKeyFiles,
          includeAppSourceSummaries,
          includeClosed,
          dateFrom: githubDateFrom,
          dateTo: githubDateTo,
          maxItems: githubMaxItems,
        }),
      });
      const data = (await response.json()) as { message?: string; error?: string };
      if (response.status === 401) {
        setBanner({ tone: "warning", title: "Please log in", body: "Sign in to connect GitHub." });
        return;
      }
      if (!response.ok) {
        setBanner({
          tone: "error",
          title: "GitHub connection failed",
          body: data.error ?? data.message,
        });
        return;
      }
      const nextMessage = data.message ?? "GitHub connected.";
      setMessage(nextMessage);
      setBanner({ tone: "success", title: "GitHub connected", body: nextMessage });
      await loadSources();
    } catch {
      setBanner({
        tone: "error",
        title: "GitHub connection failed",
        body: "Try again in a moment.",
      });
    } finally {
      setIsSyncing(null);
    }
  }

  async function disconnectGithub() {
    setIsSyncing("GITHUB_DISCONNECT");
    try {
      const response = await fetch("/api/sources/github", { method: "DELETE" });
      const data = (await response.json()) as { error?: string };
      if (response.status === 401) {
        setBanner({
          tone: "warning",
          title: "Please log in",
          body: "Sign in to disconnect GitHub.",
        });
        return;
      }
      if (!response.ok) {
        setBanner({ tone: "error", title: "Disconnect failed", body: data.error });
        return;
      }
      setMessage("GitHub disconnected and imported GitHub data removed.");
      setBanner({
        tone: "success",
        title: "GitHub disconnected",
        body: "Imported GitHub data was removed for this workspace.",
      });
      await loadSources();
    } catch {
      setBanner({ tone: "error", title: "Disconnect failed", body: "Try again in a moment." });
    } finally {
      setIsSyncing(null);
    }
  }

  useEffect(() => {
    void loadSources();
  }, []);

  return (
    <section className="stack">
      <article className="panel onboarding-card">
        <span className="eyebrow">Connect your first source</span>
        <h2>Start with GitHub</h2>
        <p>
          Use read-only access to create your first company memory from issues, pull requests, and
          comments.
        </p>
        <div className="onboarding-steps" aria-label="Source setup progress">
          <span>1. Connect GitHub</span>
          <span>2. Sync repo</span>
          <span>3. Ask first question</span>
          <span>4. Review first insight</span>
        </div>
        <span className="muted">{isSyncing ? "Syncing..." : message}</span>
      </article>
      {banner ? (
        <FeedbackBanner title={banner.title} body={banner.body} tone={banner.tone} />
      ) : null}
      {isLoading ? <LoadingState label="Loading sources" /> : null}

      <h2>Available now</h2>
      <div className="source-grid">
        <GitHubCard
          connection={connections.find((connection) => connection.sourceType === "GITHUB")}
          disabled={Boolean(isSyncing)}
          repository={githubRepository}
          token={githubToken}
          includeIssues={includeIssues}
          includePullRequests={includePullRequests}
          includeComments={includeComments}
          includeReadme={includeReadme}
          includeFileTree={includeFileTree}
          includeKeyFiles={includeKeyFiles}
          includeAppSourceSummaries={includeAppSourceSummaries}
          includeClosed={includeClosed}
          dateFrom={githubDateFrom}
          dateTo={githubDateTo}
          maxItems={githubMaxItems}
          onRepositoryChange={setGithubRepository}
          onTokenChange={setGithubToken}
          onIncludeIssuesChange={setIncludeIssues}
          onIncludePullRequestsChange={setIncludePullRequests}
          onIncludeCommentsChange={setIncludeComments}
          onIncludeReadmeChange={setIncludeReadme}
          onIncludeFileTreeChange={setIncludeFileTree}
          onIncludeKeyFilesChange={setIncludeKeyFiles}
          onIncludeAppSourceSummariesChange={setIncludeAppSourceSummaries}
          onIncludeClosedChange={setIncludeClosed}
          onDateFromChange={setGithubDateFrom}
          onDateToChange={setGithubDateTo}
          onMaxItemsChange={setGithubMaxItems}
          onConnect={() => void connectGithub()}
          onSync={() => void syncSource("GITHUB")}
          onDisconnect={() => void disconnectGithub()}
        />
      </div>

      {demoEnabled ? (
        <>
          <div className="row-between">
            <h2>Demo sources</h2>
            <button
              className="secondary-button"
              onClick={() => void syncSource()}
              disabled={Boolean(isSyncing)}
            >
              Load sample workspace
            </button>
          </div>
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
        </>
      ) : null}

      <h2>Coming soon</h2>
      <div className="source-grid">
        {["Slack", "Linear/Jira", "Notion", "Meeting transcripts"].map((source) => (
          <SourceStatusCard
            title={source}
            status="Coming soon"
            body="Connection flow planned after the first GitHub workspace proof."
            key={source}
          />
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
    <article className="panel source-status-card">
      <div className="row-between">
        <h2>{connection.displayName}</h2>
        <span className="status-pill">{connection.status.toLowerCase()}</span>
      </div>
      <p>
        Sample workspace source. {connection.artifactCount} artifacts
        {connection.lastSyncedAt
          ? ` synced ${new Date(connection.lastSyncedAt).toLocaleString()}`
          : " ready to sync"}
      </p>
      <button className="secondary-button" onClick={onSync} disabled={disabled}>
        Sync source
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
  includeReadme,
  includeFileTree,
  includeKeyFiles,
  includeAppSourceSummaries,
  includeClosed,
  dateFrom,
  dateTo,
  maxItems,
  onRepositoryChange,
  onTokenChange,
  onIncludeIssuesChange,
  onIncludePullRequestsChange,
  onIncludeCommentsChange,
  onIncludeReadmeChange,
  onIncludeFileTreeChange,
  onIncludeKeyFilesChange,
  onIncludeAppSourceSummariesChange,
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
  includeReadme: boolean;
  includeFileTree: boolean;
  includeKeyFiles: boolean;
  includeAppSourceSummaries: boolean;
  includeClosed: boolean;
  dateFrom: string;
  dateTo: string;
  maxItems: number;
  onRepositoryChange: (value: string) => void;
  onTokenChange: (value: string) => void;
  onIncludeIssuesChange: (value: boolean) => void;
  onIncludePullRequestsChange: (value: boolean) => void;
  onIncludeCommentsChange: (value: boolean) => void;
  onIncludeReadmeChange: (value: boolean) => void;
  onIncludeFileTreeChange: (value: boolean) => void;
  onIncludeKeyFilesChange: (value: boolean) => void;
  onIncludeAppSourceSummariesChange: (value: boolean) => void;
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
    <article className="panel github-setup-card">
      <div className="row-between">
        <div>
          <span className="source-type">GitHub</span>
          <h2>Connect GitHub</h2>
        </div>
        <span className="status-pill">{connection?.status.toLowerCase() ?? "not connected"}</span>
      </div>
      <p>Read-only recommended. Sync issues, pull requests, labels, authors, and comments.</p>
      <p className="muted">
        {connection?.artifactCount ?? 0} artifacts
        {connection?.lastSyncedAt
          ? ` synced ${new Date(connection.lastSyncedAt).toLocaleString()}`
          : " not synced yet"}
        {connection?.lastError ? ` · ${connection.lastError}` : ""}
      </p>
      {typeof connection?.metadata?.tokenStorageWarning === "string" ? (
        <details className="disclosure warning-disclosure">
          <summary>Security details</summary>
          <p>{connection.metadata.tokenStorageWarning}</p>
        </details>
      ) : null}
      {firstRepository ? (
        <dl className="metadata-list repo-summary">
          <div>
            <dt>Repository</dt>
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
      <div className="form-grid two-column">
        <label className="field-label">
          Repository
          <input value={repository} onChange={(event) => onRepositoryChange(event.target.value)} />
        </label>
        <label className="field-label">
          Access token
          <input
            type="password"
            value={token}
            onChange={(event) => onTokenChange(event.target.value)}
            placeholder="Fine-grained read-only token"
          />
        </label>
      </div>
      <details className="disclosure">
        <summary>Advanced setup</summary>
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
              checked={includeReadme}
              onChange={(event) => onIncludeReadmeChange(event.target.checked)}
            />
            README
          </label>
          <label>
            <input
              type="checkbox"
              checked={includeFileTree}
              onChange={(event) => onIncludeFileTreeChange(event.target.checked)}
            />
            File tree
          </label>
          <label>
            <input
              type="checkbox"
              checked={includeKeyFiles}
              onChange={(event) => onIncludeKeyFilesChange(event.target.checked)}
            />
            Key project files
          </label>
          <label>
            <input
              type="checkbox"
              checked={includeAppSourceSummaries}
              onChange={(event) => onIncludeAppSourceSummariesChange(event.target.checked)}
            />
            App/source summaries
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
        <p className="muted">
          Use a fine-grained token with repository metadata, Issues, and Pull Requests read access.
          SignalNerve does not write to GitHub in this flow.
        </p>
      </details>
      <div className="action-bar">
        <button className="primary-button" onClick={onConnect} disabled={disabled}>
          Test and connect
        </button>
        <button className="secondary-button" onClick={onSync} disabled={disabled}>
          Sync repo
        </button>
        <button className="secondary-button" onClick={onDisconnect} disabled={disabled}>
          Disconnect
        </button>
      </div>
    </article>
  );
}
