import { CommandCenter } from "@/components/command-center";

export default function DashboardPage() {
  return (
    <>
      <section className="page-header">
        <span className="eyebrow">Command Center</span>
        <h1>Run the company from one operating surface</h1>
        <p>
          Understand what changed, see what is risky, inspect evidence, approve recommended actions,
          run operating workflows, and audit what the AI did and why.
        </p>
      </section>
      <CommandCenter />
    </>
  );
}
