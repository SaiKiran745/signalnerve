"use client";

import { useState } from "react";

export function LoginForm() {
  const [message, setMessage] = useState("Use AUTH_PASSWORD from your environment.");

  async function submit(formData: FormData) {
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
      return;
    }

    setMessage("Logged in. Opening command center...");
    window.location.href = "/";
  }

  return (
    <form className="panel stack" action={(formData) => void submit(formData)}>
      <label className="field-label">
        Email
        <input name="email" type="email" defaultValue="founder@example.com" required />
      </label>
      <label className="field-label">
        Name
        <input name="name" defaultValue="Design Partner" />
      </label>
      <label className="field-label">
        Organization ID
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
      <label className="field-label">
        Password
        <input name="password" type="password" required />
      </label>
      <div className="action-bar">
        <button className="primary-button" type="submit">
          Log in
        </button>
        <span className="muted">{message}</span>
      </div>
    </form>
  );
}
