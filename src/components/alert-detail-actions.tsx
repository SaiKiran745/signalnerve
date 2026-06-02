"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { AlertStatus } from "@/types/company-brain";

type Props = {
  alertId: string;
};

export function AlertDetailActions({ alertId }: Props) {
  const router = useRouter();
  const [isSaving, setIsSaving] = useState(false);

  async function patchAlert(body: unknown) {
    setIsSaving(true);
    await fetch(`/api/alerts/${alertId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    setIsSaving(false);
    router.refresh();
  }

  async function proposeActions() {
    setIsSaving(true);
    await fetch(`/api/alerts/${alertId}/actions`, { method: "POST" });
    setIsSaving(false);
    router.push("/actions");
  }

  return (
    <div className="stack">
      <div className="button-row">
        <button
          className="primary-button"
          disabled={isSaving}
          onClick={() => void proposeActions()}
        >
          Propose actions
        </button>
        {(["acknowledged", "resolved", "dismissed"] as AlertStatus[]).map((status) => (
          <button
            className={status === "resolved" ? "primary-button" : "secondary-button"}
            disabled={isSaving}
            key={status}
            onClick={() => void patchAlert({ status })}
          >
            {status === "acknowledged"
              ? "Acknowledge alert"
              : status === "resolved"
                ? "Resolve alert"
                : "Dismiss alert"}
          </button>
        ))}
      </div>

      <div className="button-row">
        <button
          className="secondary-button"
          disabled={isSaving}
          onClick={() =>
            void patchAlert({
              feedback: { useful: true, correct: true, actionTaken: false, resolved: false },
            })
          }
        >
          Mark useful/correct
        </button>
        <button
          className="secondary-button"
          disabled={isSaving}
          onClick={() =>
            void patchAlert({
              feedback: { useful: false, correct: false, actionTaken: false, resolved: false },
            })
          }
        >
          Mark not useful
        </button>
        <button
          className="secondary-button"
          disabled={isSaving}
          onClick={() =>
            void patchAlert({
              feedback: { useful: true, correct: true, actionTaken: true, resolved: true },
            })
          }
        >
          Mark action taken
        </button>
      </div>
    </div>
  );
}
