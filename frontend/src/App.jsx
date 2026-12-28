import { useEffect, useMemo, useState } from "react";
import {
  Area, AreaChart, CartesianGrid, Cell, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { subscribe } from "./api.js";
import Heartbeat from "./Heartbeat.jsx";
import Auth from "./Auth.jsx";
import Alarms from "./Alarms.jsx";
import Sim from "./Sim.jsx";
import Network from "./Network.jsx";
import "./dashboard.css";

const ACTIVE_MINUTES = 15; // no heartbeat for this long = inactive
const COLORS = { VPN: "#22c3dd", SIM: "#8b5cf6" };

const routerId = (r) => {
  const id = r.router_id && r.router_id !== "unknown" ? r.router_id : r.topic?.split("/")[2];
  return id || null;
};
const timeOf = (r) => Date.parse(String(r.received_at ?? "").replace(" ", "T"));
const clock = (t) => new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });


function summarise(sheets) {
  const rows = Object.values(sheets).flat();
  const topics = new Set();
  const lastSeen = new Map();
  let latest = 0;

  for (const r of rows) {
    if (r.topic) topics.add(r.topic);
    const id = routerId(r);
    if (!id) continue;
    const t = timeOf(r) || 0;
    lastSeen.set(id, Math.max(lastSeen.get(id) ?? 0, t));
    latest = Math.max(latest, t);
  }

  // Only heartbeats decide whether a router is active
  const heartName = Object.keys(sheets).find((n) => /heart/i.test(n));
  const beat = new Map();
  for (const r of heartName ? sheets[heartName] : []) {
    const id = routerId(r);
    if (id) beat.set(id, Math.max(beat.get(id) ?? 0, timeOf(r) || 0));
  }

  // "Now" is the newest message in the file
  const routers = [...lastSeen].map(([id, seen]) => ({
    id, seen, beat: beat.get(id),
    active: beat.has(id) && latest - beat.get(id) <= ACTIVE_MINUTES * 60000,
  }));

  // Distinct routers heard from in each time slot
  const timed = rows.filter((r) => routerId(r) && timeOf(r));
  let first = latest;
  for (const r of timed) first = Math.min(first, timeOf(r));
  const slot = Math.max(60000, Math.ceil((latest - first) / 48 / 60000) * 60000);
  const slots = new Map();
  for (const r of timed) {
    const key = Math.floor(timeOf(r) / slot) * slot;
    if (!slots.has(key)) slots.set(key, new Set());
    slots.get(key).add(routerId(r));
  }
  const timeline = [...slots].sort((a, b) => a[0] - b[0])
    .map(([t, set]) => ({ time: clock(t), routers: set.size }));

  // Connection types, from the alarm sheet if there is one
  const alarmName = Object.keys(sheets).find((n) => /alarm/i.test(n));
  const kinds = { VPN: new Set(), SIM: new Set() };
  for (const r of alarmName ? sheets[alarmName] : rows) {
    const text = Object.values(r).join(" ");
    const id = routerId(r);
    if (!id) continue;
    if (/vpn/i.test(text)) kinds.VPN.add(id);
    if (/sim/i.test(text)) kinds.SIM.add(id);
  }
  const connections = Object.entries(kinds).map(([name, set]) => ({ name, value: set.size }));

  // Latest CPU reading for each router
  const cpu = new Map();
  for (const r of [...rows].sort((a, b) => (timeOf(a) || 0) - (timeOf(b) || 0))) {
    const value = r["payload.cpu_use"];
    if (value != null) cpu.set(routerId(r), value);
  }

  // Dropped payloads only if the data marks them
  const dropSheet = Object.keys(sheets).find((n) => /drop/i.test(n));
  const marked = rows.filter((r) => /drop/i.test(`${r.category} ${r["payload.status"]}`)).length;
  const dropped = dropSheet ? sheets[dropSheet].length : marked || null;
  const received = rows.length - (dropSheet ? sheets[dropSheet].length : marked);

  const connected = routers.filter((r) => r.active)
    .map((r) => ({ ...r, cpu: cpu.get(r.id) }))
    .sort((a, b) => (b.cpu != null) - (a.cpu != null) || b.seen - a.seen);

  const inactive = routers.filter((r) => !r.active)
    .map((r) => ({ ...r, cpu: cpu.get(r.id) }))
    .sort((a, b) => (b.cpu != null) - (a.cpu != null) || (a.beat ?? 0) - (b.beat ?? 0));

  return {
    cpuCount: cpu.size,
    inactiveList: inactive,
    active: connected.length, inactive: routers.length - connected.length,
    topics: topics.size, received, dropped, timeline, connections, connected,
  };
}

function Stat({ label, value, color }) {
  return (
    <div className="card">
      <div className="muted">{label}</div>
      <div className="big" style={{ color }}>{value ?? "N/A"}</div>
    </div>
  );
}

export default function App() {
  const [sheets, setSheets] = useState({});
  const [tab, setTab] = useState("Dashboard");
  useEffect(() => subscribe(setSheets), []);
  const d = useMemo(() => summarise(sheets), [sheets]);

  return (
    <div className="layout">
      <aside>
        <h2>Rmap</h2>
        {["Dashboard", "Heartbeat", "Authentication", "Alarms", "SIM cards", "Network"].map((name) => (
          <button key={name} className={tab === name ? "nav on" : "nav"} onClick={() => setTab(name)}>
            {name}
          </button>
        ))}
      </aside>
      <main>
        {tab === "Heartbeat" ? <Heartbeat sheets={sheets} />
          : tab === "Authentication" ? <Auth sheets={sheets} />
          : tab === "Alarms" ? <Alarms sheets={sheets} />
          : tab === "SIM cards" ? <Sim sheets={sheets} />
          : tab === "Network" ? <Network sheets={sheets} /> : <>
        <h1>Router overview</h1>

        <section className="stats">
          <Stat label="Active routers" value={d.active} color="#34d399" />
          <Stat label="Inactive routers" value={d.inactive} color="#f59e0b" />
          <Stat label="Topics" value={d.topics} />
          <Stat label="Payloads received" value={d.received.toLocaleString()} />
          <Stat label="Payloads dropped" value={d.dropped} color="#f87171" />
        </section>

        <section className="charts">
          <div className="card">
            <h3>Active routers over time</h3>
            <ResponsiveContainer width="100%" height={260}>
              <AreaChart data={d.timeline}>
                <CartesianGrid stroke="#23232f" vertical={false} />
                <XAxis dataKey="time" stroke="#71717a" />
                <YAxis stroke="#71717a" allowDecimals={false} />
                <Tooltip contentStyle={{ background: "#15151f", border: "1px solid #2a2a38" }} />
                <Area type="monotone" dataKey="routers" stroke="#8b5cf6" fill="#8b5cf633" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="card">
            <h3>Connection type</h3>
            <ResponsiveContainer width="100%" height={200}>
              <PieChart>
                <Pie data={d.connections} dataKey="value" innerRadius={55} outerRadius={85}>
                  {d.connections.map((c) => <Cell key={c.name} fill={COLORS[c.name]} />)}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
            {d.connections.map((c) => (
              <div className="legend" key={c.name}>
                <span style={{ color: COLORS[c.name] }}>● {c.name}</span>
                <span>{c.value} routers</span>
              </div>
            ))}
          </div>
        </section>

        <section className="card list">
          <h3>Connected routers</h3>
          <p className="muted">
            CPU readings: {d.connected.filter((r) => r.cpu != null).length} connected,{" "}
            {d.cpuCount} routers in total
          </p>
          <div className="scroll">
            <table>
              <thead>
                <tr><th>Router</th><th>CPU used</th><th>Last seen</th></tr>
              </thead>
              <tbody>
                {d.connected.map((r) => (
                  <tr key={r.id}>
                    <td><span className="dot" />{r.id}</td>
                    <td>{r.cpu ?? "–"}</td>
                    <td className="muted">{clock(r.seen)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="card list" style={{ marginTop: 16 }}>
          <h3>Inactive routers ({d.inactive})</h3>
          <div className="scroll">
            <table>
              <thead><tr><th>Router</th><th>CPU used</th><th>Last heartbeat</th><th>Last seen</th></tr></thead>
              <tbody>
                {d.inactiveList.map((r) => (
                  <tr key={r.id}>
                    <td><span className="dot" style={{ background: "#f87171" }} />{r.id}</td>
                    <td>{r.cpu ?? "–"}</td>
                    <td>{r.beat ? clock(r.beat) : "Never"}</td>
                    <td className="muted">{clock(r.seen)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        </>}
      </main>
    </div>
  );
}