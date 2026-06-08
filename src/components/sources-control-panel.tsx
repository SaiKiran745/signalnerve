"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  FeedbackBanner,
  FormField,
  LoadingState,
  SourceStatusCard,
  TextInput,
} from "@/components/premium-ui";
import type { SourceConnectionView, SourceType } from "@/types/company-brain";

type SourcesResponse = {
  adapters: SourceType[];
  connections: SourceConnectionView[];
  github?: {
    connected: boolean;
    activeRepo?: string;
    lastSyncedAt?: string;
    artifactCount: number;
    repoOverviewReady: boolean;
    tokenConfigured: boolean;
    syncScope: Record<string, unknown>;
  };
};

type GitHubQASummary = {
  repoOverviewAnswerable: boolean;
  readmeIngested: boolean;
  fileTreeIngested: boolean;
  packageJsonIngested: boolean;
  generatedOverviewIngested: boolean;
  appSourceSummaryCount: number;
  sampleRealArtifacts: Array<{ id: string; title: string; kind: string }>;
};

export function SourcesControlPanel({ demoEnabled = true }: { demoEnabled?: boolean }) {
  const [connections, setConnections] = useState<SourceConnectionView[]>([]);
  const [qaSummary, setQaSummary] = useState<GitHubQASummary | null>(null);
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

  function hydrateScopeFromServer(syncScope?: Record<string, unknown>) {
    if (!syncScope) {
      return;
    }

    setIncludeIssues(hydrateScopeValue(syncScope.includeIssues, includeIssues));
    setIncludePullRequests(hydrateScopeValue(syncScope.includePullRequests, includePullRequests));
    setIncludeComments(hydrateScopeValue(syncScope.includeComments, includeComments));
    setIncludeReadme(hydrateScopeValue(syncScope.includeReadme, includeReadme));
    setIncludeFileTree(hydrateScopeValue(syncScope.includeFileTree, includeFileTree));
    setIncludeKeyFiles(hydrateScopeValue(syncScope.includeKeyFiles, includeKeyFiles));
    setIncludeAppSourceSummaries(
      hydrateScopeValue(syncScope.includeAppSourceSummaries, includeAppSourceSummaries),
    );
    setIncludeClosed(hydrateScopeValue(syncScope.includeClosed, includeClosed));
    if (typeof syncScope.dateFrom === "string") setGithubDateFrom(syncScope.dateFrom);
    if (typeof syncScope.dateTo === "string") setGithubDateTo(syncScope.dateTo);
    if (typeof syncScope.maxItems === "number") setGithubMaxItems(syncScope.maxItems);
  }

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
      if (data.github?.activeRepo) {
        setGithubRepository(data.github.activeRepo);
      }
      hydrateScopeFromServer(data.github?.syncScope);
      await loadGitHubQa();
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

  async function loadGitHubQa() {
    try {
      const response = await fetch("/api/sources/github/qa", { cache: "no-store" });
      if (!response.ok) {
        return;
      }
      setQaSummary((await response.json()) as GitHubQASummary);
    } catch {
      setQaSummary(null);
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
        title: sourceType === "GITHUB" ? "GitHub synced" : "Source synced",
        body:
          sourceType === "GITHUB"
            ? "GitHub synced. Ask SignalNerve what changed or review QA."
            : `${artifactCount} artifacts are ready for questions.`,
      });
      await loadSources();
    } catch {
      setBanner({ tone: "error", title: "Sync failed", body: "Try again in a moment." });
    } finally {
      setIsSyncing(null);
    }
  }

  async function connectGithub() {
    if (!isValidRepository(githubRepository)) {
      setBanner({
        tone: "error",
        title: "Check repository format",
        body: "Use owner/repo format, for example SaiKiran745/signalnerve.",
      });
      return;
    }

    if (!githubToken.trim()) {
      setBanner({
        tone: "error",
        title: "GitHub token required",
        body: "Use a fine-grained read-only token with access to this repository.",
      });
      return;
    }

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
          body: friendlyGitHubError(data.error ?? data.message ?? ""),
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

  async function syncGithubOverview() {
    if (githubToken.trim() && isValidRepository(githubRepository)) {
      setIncludeReadme(true);
      setIncludeFileTree(true);
      setIncludeKeyFiles(true);
      setIncludeAppSourceSummaries(true);
      setIsSyncing("GITHUB_OVERVIEW");
      setBanner({
        tone: "info",
        title: "Preparing repo overview",
        body: "Syncing file tree, package.json, and source summaries.",
      });
      try {
        const response = await fetch("/api/sources/github", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            repository: githubRepository,
            token: githubToken,
            includeIssues: false,
            includePullRequests: false,
            includeComments: false,
            includeReadme: true,
            includeFileTree: true,
            includeKeyFiles: true,
            includeAppSourceSummaries: true,
            includeClosed: false,
            maxItems: githubMaxItems,
          }),
        });
        const data = (await response.json()) as { error?: string };
        if (!response.ok) {
          setBanner({
            tone: "error",
            title: "Repo overview sync failed",
            body: friendlyGitHubError(data.error ?? ""),
          });
          return;
        }
      } finally {
        setIsSyncing(null);
      }
    }

    await syncSource("GITHUB");
    await loadGitHubQa();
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
          <span>2. Choose scope</span>
          <span>3. Sync repo</span>
          <span>4. Verify in QA</span>
          <span>5. Ask about repo</span>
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
          qaSummary={qaSummary}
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
          onSyncOverview={() => void syncGithubOverview()}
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

function hydrateScopeValue(value: unknown, fallback: boolean) {
  return typeof value === "boolean" ? value : fallback;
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
  qaSummary,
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
  onSyncOverview,
  onDisconnect,
}: {
  connection?: SourceConnectionView;
  qaSummary: GitHubQASummary | null;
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
  onSyncOverview: () => void;
  onDisconnect: () => void;
}) {
  const repositoryMetadata = Array.isArray(connection?.metadata?.repositoryMetadata)
    ? (connection.metadata.repositoryMetadata as Array<Record<string, unknown>>)
    : [];
  const firstRepository = repositoryMetadata[0];
  const connectedRepo = firstRepository?.fullName
    ? String(firstRepository.fullName)
    : firstConnectionRepo(connection) || repository;
  const isConnected = Boolean(
    connection?.metadata.connected || connection?.metadata.activeRepo || connection?.artifactCount,
  );
  const repoIsValid = isValidRepository(repository);

  return (
    <article className="panel github-setup-card">
      <div className="github-setup-header">
        <div>
          <span className="eyebrow">Available now</span>
          <h2>GitHub workspace setup</h2>
          <p>Connect one read-only repository, sync evidence, then ask cited questions.</p>
        </div>
        <span className="status-pill">{connection?.status.toLowerCase() ?? "not connected"}</span>
      </div>

      <div className="github-flow">
        <section className="setup-step">
          <StepTitle step="1" title="Connect GitHub" />
          <div className="form-grid two-column">
            <FormField label="Repository">
              <TextInput
                value={repository}
                onChange={(event) => onRepositoryChange(event.target.value)}
                placeholder="SaiKiran745/signalnerve"
                aria-invalid={!repoIsValid}
              />
              <span className={repoIsValid ? "field-help" : "field-help error-text"}>
                {repoIsValid
                  ? "Use owner/repo format."
                  : "Use owner/repo format, for example SaiKiran745/signalnerve."}
              </span>
            </FormField>
            <FormField label="Access token">
              <TextInput
                type="password"
                value={token}
                onChange={(event) => onTokenChange(event.target.value)}
                placeholder="Fine-grained read-only token"
              />
              <span className="field-help">Read-only fine-grained tokens are recommended.</span>
            </FormField>
          </div>
          <details className="disclosure">
            <summary>Security details</summary>
            <p>
              Use repository metadata, Issues, Pull Requests, and Contents read access. SignalNerve
              does not write to GitHub in this flow.
            </p>
            {typeof connection?.metadata?.tokenStorageWarning === "string" ? (
              <p>{connection.metadata.tokenStorageWarning}</p>
            ) : null}
          </details>
          <button
            className="primary-button"
            onClick={onConnect}
            disabled={disabled || !repoIsValid}
          >
            Test connection
          </button>
        </section>

        <section className="setup-step">
          <StepTitle step="2" title="Choose sync scope" />
          <div className="option-grid scope-grid">
            <ScopeOption label="Issues" checked={includeIssues} onChange={onIncludeIssuesChange} />
            <ScopeOption
              label="Pull requests"
              checked={includePullRequests}
              onChange={onIncludePullRequestsChange}
            />
            <ScopeOption
              label="Comments"
              checked={includeComments}
              onChange={onIncludeCommentsChange}
            />
            <ScopeOption label="README" checked={includeReadme} onChange={onIncludeReadmeChange} />
            <ScopeOption
              label="File tree"
              checked={includeFileTree}
              onChange={onIncludeFileTreeChange}
            />
            <ScopeOption
              label="Key project files"
              checked={includeKeyFiles}
              onChange={onIncludeKeyFilesChange}
            />
            <ScopeOption
              label="App/source summaries"
              checked={includeAppSourceSummaries}
              onChange={onIncludeAppSourceSummariesChange}
            />
            <ScopeOption
              label="Closed items"
              checked={includeClosed}
              onChange={onIncludeClosedChange}
            />
          </div>
          <div className="form-grid three-column">
            <FormField label="Updated after">
              <TextInput
                type="date"
                value={dateFrom}
                onChange={(event) => onDateFromChange(event.target.value)}
              />
            </FormField>
            <FormField label="Updated before">
              <TextInput
                type="date"
                value={dateTo}
                onChange={(event) => onDateToChange(event.target.value)}
              />
            </FormField>
            <FormField label="Max items">
              <TextInput
                type="number"
                min={1}
                max={100}
                value={maxItems}
                onChange={(event) => onMaxItemsChange(Number(event.target.value))}
              />
            </FormField>
          </div>
        </section>

        <section className="setup-step">
          <StepTitle step="3" title="Sync repo" />
          <dl className="metadata-list repo-summary">
            <div>
              <dt>Connected repo</dt>
              <dd>{isConnected ? connectedRepo : "Not connected"}</dd>
            </div>
            <div>
              <dt>Last synced</dt>
              <dd>
                {connection?.lastSyncedAt
                  ? new Date(connection.lastSyncedAt).toLocaleString()
                  : "Never"}
              </dd>
            </div>
            <div>
              <dt>Artifacts</dt>
              <dd>{connection?.artifactCount ?? 0}</dd>
            </div>
            <div>
              <dt>Repo overview</dt>
              <dd>{connection?.metadata.repoOverviewReady ? "Ready" : "Not ready"}</dd>
            </div>
          </dl>
          {connection?.lastError ? (
            <p className="error-text">{friendlyGitHubError(connection.lastError)}</p>
          ) : null}
          <div className="action-bar aligned-actions">
            <button className="primary-button" onClick={onSync} disabled={disabled}>
              {disabled ? "Working..." : "Sync issues and pull requests"}
            </button>
            <button className="secondary-button" onClick={onSyncOverview} disabled={disabled}>
              Sync repo overview
            </button>
            <button className="secondary-button" onClick={onDisconnect} disabled={disabled}>
              Disconnect/delete
            </button>
          </div>
        </section>

        <section className="setup-step">
          <StepTitle step="4" title="Verify understanding" />
          <span className="status-pill">
            {qaSummary?.repoOverviewAnswerable ? "Repo overview ready" : "Repo overview not ready"}
          </span>
          {!qaSummary?.repoOverviewAnswerable ? (
            <p className="muted">
              Sync README, file tree, and source summaries to answer repo overview questions.
            </p>
          ) : null}
          <div className="mini-list">
            <span>What does this repo contain?</span>
            <span>What changed recently in this repo?</span>
            <span>Which issues are stale?</span>
          </div>
          <div className="button-row">
            <Link className="secondary-button compact-button" href="/qa">
              Review sync quality
            </Link>
            <Link className="primary-button compact-button" href="/ask">
              Ask about this repo
            </Link>
          </div>
        </section>
      </div>
    </article>
  );
}

function StepTitle({ step, title }: { step: string; title: string }) {
  return (
    <div className="step-title">
      <span>{step}</span>
      <h3>{title}</h3>
    </div>
  );
}

function ScopeOption({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="scope-option">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span>{label}</span>
    </label>
  );
}

function isValidRepository(repository: string) {
  return /^[^/\s]+\/[^/\s]+$/.test(repository.trim());
}

function firstConnectionRepo(connection?: SourceConnectionView) {
  const activeRepo = connection?.metadata.activeRepo;
  const repository = connection?.metadata.repository;
  const repositories = connection?.metadata.repositories;

  if (typeof activeRepo === "string" && activeRepo.length > 0) return activeRepo;
  if (typeof repository === "string" && repository.length > 0) return repository;
  if (Array.isArray(repositories)) {
    return repositories.find((item): item is string => typeof item === "string" && item.length > 0);
  }

  return "";
}

function friendlyGitHubError(message: string) {
  if (message.includes("Repository not found")) {
    return "Repository not found or token does not have access.";
  }

  if (message.includes("lacks read access") || message.includes("403")) {
    return "Your token may not include this repository or required read permissions.";
  }

  if (message.includes("owner/repo")) {
    return "Use owner/repo format, for example SaiKiran745/signalnerve.";
  }

  return message || "GitHub could not complete this request.";
}
