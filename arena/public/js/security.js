// Fills the security page with the latest run of tests/attacks.mjs.
const summary = document.querySelector("#run-summary");
try {
  const run = await fetch(new URL("../security-results.json", import.meta.url), { cache: "no-store" }).then((r) => r.json());
  summary.textContent = `${run.passed} of ${run.total} attacks failed as they should, on ${run.arena}, ${new Date(run.ran_at).toLocaleString()}.`;
  for (const r of run.results) {
    const cell = document.querySelector(`tr[data-id="${CSS.escape(r.id)}"] td:last-child`);
    if (!cell) continue;
    const mark = document.createElement("span");
    mark.className = r.pass ? "pass" : "fail";
    mark.textContent = r.pass ? "PASS" : "FAIL";
    const detail = document.createElement("p");
    detail.className = "muted small";
    detail.textContent = r.detail;
    cell.replaceChildren(mark, detail);
  }
} catch {
  summary.textContent = "No run published yet. Run node tests/attacks.mjs <arena URL>.";
}
