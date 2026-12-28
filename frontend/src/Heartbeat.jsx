import {
  Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";

const LIMIT = 15 * 60000;

const routerId = (r) =>
  r.router_id && r.router_id !== "unknown" ? r.router_id : r.topic?.split("/")[2];
const timeOf = (r) => Date.parse(String(r.received_at ?? "").replace(" ", "T"));
const stamp = (t) =>
  new Date(t).toLocaleString([], { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

function analyse(sheets) {
  const name = Object.keys(sheets).find((n) => /heart/i.test(n));
  const beats = (name ? sheets[name] : []).filter((r) => routerId(r) && timeOf(r));
  const last = new Map(); // router -> newest heartbeat (null = never sent one)
  let now = 0; // newest message in the file; use Date.now() for a live feed

  for (const r of Object.values(sheets).flat()) {
    const id = routerId(r);
    if (id && !last.has(id)) last.set(id, null);
    now = Math.max(now, timeOf(r) || 0);
  }
  let first = now;
  for (const r of beats) {
    const id = routerId(r);
    last.set(id, Math.max(last.get(id) ?? 0, timeOf(r)));
    first = Math.min(first, timeOf(r));
  }

  // Packets per time slot, keeping empty slots so gaps are visible
  const slot = Math.max(60000, Math.ceil((now - first) / 48 / 60000) * 60000);
  const counts = new Map();
  if (beats.length) {
    for (let t = Math.floor(first / slot) * slot; t <= now; t += slot) counts.set(t, 0);
    for (const r of beats) {
      const t = Math.floor(timeOf(r) / slot) * slot;
      counts.set(t, counts.get(t) + 1);
    }
  }
  const timeline = [...counts].map(([t, packets]) => ({ time: stamp(t), packets }));

  const routers = [...last].map(([id, seen]) => ({ id, seen }));
  const alive = routers.filter((r) => r.seen && now - r.seen <= LIMIT)
    .sort((a, b) => b.seen - a.seen);
  const alerts = routers.filter((r) => !r.seen || now - r.seen > LIMIT)
    .map((r) => ({ ...r, minutes: r.seen ? Math.floor((now - r.seen) / 60000) : null }))
    .sort((a, b) => (b.minutes ?? Infinity) - (a.minutes ?? Infinity));

  return { timeline, alive, alerts, total: beats.length };
}

export default function Heartbeat({ sheets }) {
  const d = analyse(sheets);

  return (
    <>
      <h1>Heartbeat</h1>
      <div className="card">
        <h3>Heartbeat packets received ({d.total.toLocaleString()})</h3>
        <ResponsiveContainer width="100%" height={260}>
          <AreaChart data={d.timeline}>
            <CartesianGrid stroke="#23232f" vertical={false} />
            <XAxis dataKey="time" stroke="#71717a" />
            <YAxis stroke="#71717a" allowDecimals={false} />
            <Tooltip contentStyle={{ background: "#15151f", border: "1px solid #2a2a38" }} />
            <Area type="monotone" dataKey="packets" stroke="#ff9b06" fill="#faa53633" />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      <section className="charts">
        <div className="card">
          <h3>Alive routers ({d.alive.length})</h3>
          <div className="scroll">
            <table>
              <thead><tr><th>Router</th><th>Last heartbeat</th></tr></thead>
              <tbody>
                {d.alive.map((r) => (
                  <tr key={r.id}>
                    <td><span className="dot" />{r.id}</td>
                    <td>{stamp(r.seen)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <div className="card" role="alert">
          <h3>Alerts ({d.alerts.length})</h3>
          <div className="scroll">
            {d.alerts.length === 0 && <div className="muted">All routers are sending heartbeats.</div>}
            {d.alerts.map((r) => (
              <div className="alert" key={r.id}>
                <strong>{r.id}</strong>
                <div>{r.minutes === null ? "No heartbeat received" : `No heartbeat for ${r.minutes} min`}</div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}