const BASE = "http://localhost:8000";

// Live rows from GET /dashboard, delivered in batches
export function subscribe(onData) {
  let all = {};
  let changed = false;
  const source = new EventSource(`${BASE}/dashboard`);
  source.addEventListener("reset", () => { all = {}; changed = true; });
  source.onmessage = (e) => {
    const { sheet, ...row } = JSON.parse(e.data);
    (all[sheet] ||= []).push(row);
    changed = true;
  };
  const timer = setInterval(() => {
    if (!changed) return;
    changed = false;
    onData(Object.fromEntries(Object.entries(all).map(([k, v]) => [k, [...v]])));
  }, 500);
  return () => { source.close(); clearInterval(timer); };
}
