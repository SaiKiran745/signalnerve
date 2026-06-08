"use client";

import { useState } from "react";
import { FeedbackBanner, FormField, SelectInput, TextInput } from "@/components/premium-ui";

export function LoginForm({ showDevDefaults = false }: { showDevDefaults?: boolean }) {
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
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      setMessage(data.error ?? "Login failed. Check the password and try again.");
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
        <FormField label="Email">
          <TextInput
            name="email"
            type="email"
            defaultValue={showDevDefaults ? "founder@example.com" : ""}
            placeholder="you@company.com"
            required
          />
        </FormField>
        <FormField label="Name">
          <TextInput
            name="name"
            defaultValue={showDevDefaults ? "Design Partner" : ""}
            placeholder="Your name"
          />
        </FormField>
      </div>
      <div className="form-grid two-column">
        <FormField label="Workspace">
          <TextInput
            name="organizationId"
            defaultValue={showDevDefaults ? "local-org" : ""}
            placeholder="company-workspace"
            required
          />
        </FormField>
        <FormField label="Role">
          <SelectInput name="role" defaultValue="admin">
            <option value="admin">Admin</option>
            <option value="operator">Operator</option>
            <option value="viewer">Viewer</option>
          </SelectInput>
        </FormField>
      </div>
      <FormField label="Password">
        <TextInput name="password" type="password" required />
      </FormField>
      <button className="primary-button full-button" type="submit">
        Log in
      </button>
      <FeedbackBanner tone={messageTone} title={message} />
    </form>
  );
}
