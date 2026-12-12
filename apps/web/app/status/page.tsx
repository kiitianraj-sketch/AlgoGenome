"use client";

import "../interior.css";
import { useEffect, useState } from "react";
import { healthSchema } from "@prereq/shared";
import { Icon } from "@/components/ui/icon";
import { AppShell } from "../app-shell";

/** Check the browser-facing API route during local setup. */
export default function StatusPage() {
  const [status, setStatus] = useState("Connecting");
  useEffect(() => {
    const controller = new AbortController();
    async function check() {
      try {
        const response = await fetch("/api/health", {
          signal: controller.signal,
          cache: "no-store",
        });
        if (!response.ok) throw new Error("Health check failed");
        healthSchema.parse(await response.json());
        setStatus("Connected");
      } catch {
        if (!controller.signal.aborted) setStatus("Unavailable");
      }
    }
    void check();
    return () => controller.abort();
  }, []);
  return (
    <AppShell title="System status">
      <main className="account service-studio">
        <h1>System status</h1>
        <dl>
          <dt>Training API</dt>
          <dd role="status">{status}</dd>
        </dl>
        <a className="icon-link" href="/api/docs">
          Open API documentation <Icon name="arrow-up-right" size={16} />
        </a>
      </main>
    </AppShell>
  );
}
