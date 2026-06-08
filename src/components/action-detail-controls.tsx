"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { FeedbackBanner } from "@/components/premium-ui";
import type { ProposedAction } from "@/types/company-brain";

type Props = {
  action: ProposedAction;
  mockActionsEnabled?: boolean;
};

export function ActionDetailControls({ action, mockActionsEnabled = true }: Props) {
  const router = useRouter();
  const [payloadText, setPayloadText] = useState(JSON.stringify(action.inputPayload, null, 2));
  const [reason, setReason] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function patch(body: unknown, successMessage: string) {
    setIsSaving(true);
    setError("");
    setSuccess("");
    try {
      const response = await fetch(`/api/actions/${action.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      if (response.status === 401) {
        setError("Please log in to update this action.");
        return;
      }
      if (response.status === 403) {
        setError("You do not have permission to update this action.");
        return;
      }
      if (!response.ok) {
        setError(await response.text());
        return;
      }
      setSuccess(successMessage);
      router.refresh();
    } catch {
      setError("Unable to update this action right now.");
    } finally {
      setIsSaving(false);
    }
  }

  async function savePayload() {
    try {
      await patch(
        { inputPayload: JSON.parse(payloadText) as Record<string, unknown> },
        "Preview saved.",
      );
    } catch {
      setError("Payload must be valid JSON.");
    }
  }

  return (
    <div className="stack">
      <label className="field-label" htmlFor="payload">
        Editable payload
      </label>
      <textarea
        id="payload"
        value={payloadText}
        onChange={(event) => setPayloadText(event.target.value)}
        rows={10}
      />
      <label className="field-label" htmlFor="reason">
        Approval or rejection reason
      </label>
      <textarea
        id="reason"
        value={reason}
        onChange={(event) => setReason(event.target.value)}
        rows={3}
      />
      <div className="button-row">
        <button className="secondary-button" disabled={isSaving} onClick={() => void savePayload()}>
          Save preview
        </button>
        <button
          className="primary-button"
          disabled={isSaving || !["proposed", "pending_approval"].includes(action.status)}
          onClick={() => void patch({ transition: "approve", reason }, "Action approved.")}
        >
          Approve action
        </button>
        <button
          className="secondary-button"
          disabled={isSaving || !["proposed", "pending_approval"].includes(action.status)}
          onClick={() => void patch({ transition: "reject", reason }, "Action rejected.")}
        >
          Reject action
        </button>
        <button
          className="primary-button"
          disabled={isSaving || action.status !== "approved" || !mockActionsEnabled}
          onClick={() => void patch({ transition: "execute" }, "Simulation executed.")}
        >
          {mockActionsEnabled ? "Execute simulation" : "External execution unavailable"}
        </button>
      </div>
      {!mockActionsEnabled ? (
        <FeedbackBanner
          tone="info"
          title="Real external actions are not enabled yet."
          body="You can still preview, edit, approve, and reject recommendations."
        />
      ) : null}
      {success ? <FeedbackBanner tone="success" title={success} /> : null}
      {error ? <FeedbackBanner tone="error" title={error} /> : null}
    </div>
  );
}
