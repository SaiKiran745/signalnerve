"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { ProposedAction } from "@/types/company-brain";

type Props = {
  action: ProposedAction;
};

export function ActionDetailControls({ action }: Props) {
  const router = useRouter();
  const [payloadText, setPayloadText] = useState(JSON.stringify(action.inputPayload, null, 2));
  const [reason, setReason] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");

  async function patch(body: unknown) {
    setIsSaving(true);
    setError("");
    const response = await fetch(`/api/actions/${action.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      setError(await response.text());
    }

    setIsSaving(false);
    router.refresh();
  }

  async function savePayload() {
    try {
      await patch({ inputPayload: JSON.parse(payloadText) as Record<string, unknown> });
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
          onClick={() => void patch({ transition: "approve", reason })}
        >
          Approve action
        </button>
        <button
          className="secondary-button"
          disabled={isSaving || !["proposed", "pending_approval"].includes(action.status)}
          onClick={() => void patch({ transition: "reject", reason })}
        >
          Reject action
        </button>
        <button
          className="primary-button"
          disabled={isSaving || action.status !== "approved"}
          onClick={() => void patch({ transition: "execute" })}
        >
          Execute mock action
        </button>
      </div>
      {error ? <p className="muted">{error}</p> : null}
    </div>
  );
}
