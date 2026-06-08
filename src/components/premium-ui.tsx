import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from "react";
import type { Route } from "next";
import Link from "next/link";

export function AppShell({ children }: { children: ReactNode }) {
  return <div className="app-shell">{children}</div>;
}

export function SidebarNav({
  primary,
  activePath,
}: {
  primary: Array<{ href: Route; label: string }>;
  activePath?: string;
}) {
  return (
    <aside className="sidebar">
      <Link className="brand" href="/command-center">
        <span className="brand-mark">SN</span>
        <strong>SignalNerve</strong>
        <span>Operating intelligence</span>
      </Link>
      <nav className="nav" aria-label="Primary navigation">
        {primary.map((item) => (
          <Link
            className={activePath?.startsWith(item.href) ? "is-active" : ""}
            key={item.href}
            href={item.href}
          >
            {item.label}
          </Link>
        ))}
      </nav>
    </aside>
  );
}

export const AppSidebar = SidebarNav;

export function TopBar({
  secondary = [],
  developer = [],
}: {
  secondary?: Array<{ href: Route; label: string }>;
  developer?: Array<{ href: Route; label: string }>;
}) {
  return (
    <div className="topbar">
      <span>Operating intelligence for your company</span>
      <div className="topbar-links">
        {secondary.length ? (
          <div className="topbar-group" aria-label="Explore">
            <span>Explore</span>
            {secondary.map((item) => (
              <Link key={item.href} href={item.href}>
                {item.label}
              </Link>
            ))}
          </div>
        ) : null}
        {developer.length ? (
          <div className="topbar-group topbar-group-muted" aria-label="Founder tools">
            <span>Founder tools</span>
            {developer.map((item) => (
              <Link key={item.href} href={item.href}>
                {item.label}
              </Link>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export const AppTopBar = TopBar;

export function PublicNav({
  showLogin = true,
  ctaLabel = "Request access",
  ctaHref = "/login",
}: {
  showLogin?: boolean;
  ctaLabel?: string;
  ctaHref?: Route;
}) {
  return (
    <nav className="landing-nav" aria-label="Public navigation">
      <Link className="landing-brand" href="/">
        <span className="brand-mark">SN</span>
        <strong>SignalNerve</strong>
      </Link>
      <div className="public-links">
        <a href="/#product">Product</a>
        <Link href="/trust">Trust</Link>
        <a href="/#pricing">Pricing</a>
      </div>
      <div className="button-row">
        {showLogin ? <SecondaryButton href="/login">Log in</SecondaryButton> : null}
        <CTAButton href={ctaHref}>{ctaLabel}</CTAButton>
      </div>
    </nav>
  );
}

export function PageContent({ children }: { children: ReactNode }) {
  return <section className="page-content">{children}</section>;
}

export function PageHeader({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <header className="page-header">
      <div>
        {eyebrow ? <span className="eyebrow">{eyebrow}</span> : null}
        <h1>{title}</h1>
        {description ? <p>{description}</p> : null}
      </div>
      {action ? <div className="page-action">{action}</div> : null}
    </header>
  );
}

export function PageSection({
  title,
  eyebrow,
  children,
  action,
}: {
  title?: string;
  eyebrow?: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <section className="page-section">
      {title || eyebrow || action ? (
        <div className="section-heading">
          <div>
            {eyebrow ? <span className="eyebrow">{eyebrow}</span> : null}
            {title ? <h2>{title}</h2> : null}
          </div>
          {action}
        </div>
      ) : null}
      {children}
    </section>
  );
}

export function SectionHeader({ title, eyebrow }: { title: string; eyebrow?: string }) {
  return (
    <div className="section-header">
      {eyebrow ? <span className="eyebrow">{eyebrow}</span> : null}
      <h2>{title}</h2>
    </div>
  );
}

export function MetricCard({
  label,
  value,
  detail,
}: {
  label: string;
  value: string | number;
  detail?: string;
}) {
  return (
    <article className="panel metric-card">
      <span className="metric">{value}</span>
      <h2>{label}</h2>
      {detail ? <p>{detail}</p> : null}
    </article>
  );
}

export function InsightCard({
  title,
  body,
  href,
  children,
}: {
  title: string;
  body?: string;
  href?: Route;
  children?: ReactNode;
}) {
  const content = (
    <>
      <strong>{title}</strong>
      {body ? <span>{body}</span> : null}
      {children}
    </>
  );

  return href ? (
    <Link className="citation insight-card" href={href}>
      {content}
    </Link>
  ) : (
    <div className="citation insight-card">{content}</div>
  );
}

export function RiskBadge({ level }: { level?: string }) {
  const normalized = (level ?? "medium").toLowerCase();
  return <span className={`severity severity-${normalized}`}>{labelize(normalized)}</span>;
}

export function EvidenceChip({ label }: { label: string }) {
  return <span className="evidence-chip">{label}</span>;
}

export function StatusPill({ label }: { label: string }) {
  return <span className="status-pill">{label}</span>;
}

export function EmptyState({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <article className="empty-state">
      <h2>{title}</h2>
      <p>{body}</p>
      {action ? <div className="empty-action">{action}</div> : null}
    </article>
  );
}

export function LoadingState({ label = "Loading" }: { label?: string }) {
  return (
    <div className="loading-state" aria-live="polite">
      <span />
      {label}
    </div>
  );
}

export function FeedbackBanner({
  tone = "info",
  title,
  body,
}: {
  tone?: "info" | "success" | "warning" | "error";
  title: string;
  body?: string;
}) {
  return (
    <div
      className={`feedback-banner feedback-${tone}`}
      role={tone === "error" ? "alert" : "status"}
    >
      <strong>{title}</strong>
      {body ? <span>{body}</span> : null}
    </div>
  );
}

export function ErrorBanner({ title, body }: { title: string; body?: string }) {
  return <FeedbackBanner tone="error" title={title} body={body} />;
}

export function TimelineItem({
  title,
  detail,
  time,
}: {
  title: string;
  detail?: string;
  time?: string;
}) {
  return (
    <div className="timeline-item">
      <strong>{title}</strong>
      {detail ? <span>{detail}</span> : null}
      {time ? <time>{time}</time> : null}
    </div>
  );
}

export function ActionCard({
  title,
  body,
  status,
  href,
}: {
  title: string;
  body: string;
  status: string;
  href: Route;
}) {
  return (
    <Link className="citation action-card" href={href}>
      <span className="status-pill">{labelize(status)}</span>
      <strong>{title}</strong>
      <span>{body}</span>
    </Link>
  );
}

export function AlertCard({
  title,
  body,
  severity,
  href,
}: {
  title: string;
  body: string;
  severity: string;
  href: Route;
}) {
  return (
    <Link className="citation insight-card" href={href}>
      <RiskBadge level={severity} />
      <strong>{title}</strong>
      <span>{body}</span>
    </Link>
  );
}

export function SourceStatusCard({
  title,
  status,
  body,
  children,
}: {
  title: string;
  status: string;
  body: string;
  children?: ReactNode;
}) {
  return (
    <article className="panel source-status-card">
      <div className="row-between">
        <h2>{title}</h2>
        <span className="status-pill">{status}</span>
      </div>
      <p>{body}</p>
      {children}
    </article>
  );
}

export const SourceCard = SourceStatusCard;

export function CommandInput({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  return (
    <textarea
      className="command-input"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      placeholder={placeholder}
      rows={4}
    />
  );
}

export function CTAButton({ href, children }: { href: Route; children: ReactNode }) {
  return (
    <Link className="primary-button compact-button" href={href}>
      {children}
    </Link>
  );
}

export function SecondaryButton({ href, children }: { href: Route; children: ReactNode }) {
  return (
    <Link className="secondary-button compact-button" href={href}>
      {children}
    </Link>
  );
}

export function CardGrid({ children, columns = 3 }: { children: ReactNode; columns?: 2 | 3 | 4 }) {
  return <div className={`card-grid card-grid-${columns}`}>{children}</div>;
}

export function FormField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="field-label">
      {label}
      {children}
    </label>
  );
}

export function TextInput(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} />;
}

export function SelectInput(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} />;
}

function labelize(value: string) {
  return value
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}
