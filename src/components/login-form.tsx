"use client";

import { useState } from "react";
import { FeedbackBanner } from "@/components/premium-ui";

export function LoginForm() {
  const [message, setMessage] = useState("Enter your workspace credentials.");
  const [messageTone, setMessageTone] = useState<"info" | "success" | "error">("info");

  async function submit(formData: FormData) {
    setMessage("Signing in...");
    setMessageTone("info");
    const response = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: formData.get("email"),
        password: formData.get("password"),
        organizationId: formData.get("organizationId"),
        role: formData.get("role"),
        name: formData.get("name"),
      }),
    });

    if (!response.ok) {
      setMessage("Login failed. Check the password and try again.");
      setMessageTone("error");
      return;
    }

    setMessage("Logged in. Opening command center...");
    setMessageTone("success");
    window.location.href = "/command-center";
  }

  return (
    <form className="panel login-card stack" action={(formData) => void submit(formData)}>
      <div>
        <span className="eyebrow">Workspace login</span>
        <h2>Sign in to SignalNerve</h2>
        <p>Access sources, intelligence, approvals, and audit history.</p>
      </div>
      <div className="form-grid two-column">
        <label className="field-label">
          Email
          <input name="email" type="email" defaultValue="founder@example.com" required />
        </label>
        <label className="field-label">
          Name
          <input name="name" defaultValue="Design Partner" />
        </label>
      </div>
      <div className="form-grid two-column">
        <label className="field-label">
          Workspace
          <input name="organizationId" defaultValue="local-org" required />
        </label>
        <label className="field-label">
          Role
          <select name="role" defaultValue="admin">
            <option value="admin">Admin</option>
            <option value="operator">Operator</option>
            <option value="viewer">Viewer</option>
          </select>
        </label>
      </div>
      <label className="field-label">
        Password
        <input name="password" type="password" required />
      </label>
      <button className="primary-button full-button" type="submit">
        Log in
      </button>
      <FeedbackBanner tone={messageTone} title={message} />
    </form>
  );
}
