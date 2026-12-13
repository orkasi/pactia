export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.JOBS_ENABLED === "0" || process.env.NEXT_PHASE === "phase-production-build") return;
  const { runJobs } = await import("./lib/jobs");
  const minutes = Number(process.env.JOBS_INTERVAL_MINUTES || 60);
  const tick = () => runJobs().then((r) => console.log("[jobs]", JSON.stringify(r))).catch((e) => console.error("[jobs]", e));
  setTimeout(tick, 30_000);
  setInterval(tick, minutes * 60_000).unref();
}
