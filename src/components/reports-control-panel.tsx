"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { OperatingReport } from "@/types/company-brain";

export function ReportsControlPanel() {
  const [reports, setReports] = useState<OperatingReport[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);

  async function loadReports() {
    const response = await fetch("/api/reports", { cache: "no-store" });
    const data = (await response.json()) as { reports: OperatingReport[] };
    setReports(data.reports);
  }

  async function generateReport() {
    setIsGenerating(true);
    await fetch("/api/demo/seed", { method: "POST" });
    await fetch("/api/graph", { method: "POST" });
    const response = await fetch("/api/reports", { method: "POST" });
    const data = (await response.json()) as { report: OperatingReport };
    setReports((current) => [
      data.report,
      ...current.filter((report) => report.id !== data.report.id),
    ]);
    setIsGenerating(false);
  }

  useEffect(() => {
    void loadReports();
  }, []);

  return (
    <section className="stack">
      <div className="action-bar">
        <button
          className="primary-button"
          onClick={() => void generateReport()}
          disabled={isGenerating}
        >
          Generate weekly report
        </button>
        <span className="muted">
          {isGenerating
            ? "Generating..."
            : "Reports are persisted with citations and graph evidence."}
        </span>
      </div>

      <div className="artifact-list">
        {reports.map((report) => (
          <Link className="artifact-row" href={`/reports/${report.id}`} key={report.id}>
            <div>
              <span className="source-type">{report.status}</span>
              <h2>{report.title}</h2>
              <p>{report.summary}</p>
            </div>
            <div className="artifact-meta">
              <span>{report.sections.length} sections</span>
              <span>{new Date(report.createdAt).toLocaleString()}</span>
            </div>
          </Link>
        ))}
      </div>

      {reports.length === 0 ? (
        <div className="empty-state">
          <p>Generate a weekly report after seeding demo data and extracting the graph.</p>
        </div>
      ) : null}
    </section>
  );
}
