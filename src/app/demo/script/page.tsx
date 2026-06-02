import fs from "node:fs";
import path from "node:path";

export default function DemoScriptPage() {
  const script = fs.readFileSync(path.join(process.cwd(), "docs", "DEMO_SCRIPT.md"), "utf8");

  return (
    <>
      <section className="page-header">
        <span className="eyebrow">Demo script</span>
        <h1>YC demo script and talking points</h1>
        <p>Short scripts, architecture summary, and current limitations for early-user demos.</p>
      </section>
      <article className="panel">
        <pre className="code-block">{script}</pre>
      </article>
    </>
  );
}
