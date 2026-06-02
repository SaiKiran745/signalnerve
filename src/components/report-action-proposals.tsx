"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function ReportActionProposals() {
  const router = useRouter();
  const [isProposing, setIsProposing] = useState(false);

  async function proposeActions() {
    setIsProposing(true);
    await fetch("/api/actions", { method: "POST" });
    setIsProposing(false);
    router.push("/actions");
  }

  return (
    <button className="primary-button" disabled={isProposing} onClick={() => void proposeActions()}>
      Create recommended action proposals
    </button>
  );
}
