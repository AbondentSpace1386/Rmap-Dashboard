import { useState } from "react";

const LEVELS = {
  urgent: { label: "Needs attention", color: "#f87171" },
  check: { label: "Worth checking", color: "#f59e0b" },
  info: { label: "For information", color: "#60a5fa" },
  ok: { label: "Back to normal", color: "#34d399" },
};
const AREAS = { platform: "Management platform", vpn: "VPN (secure link)", system: "Router system", sim: "Mobile network (SIM)" };

const STORE = "resolvedAlarms";
const loadResolved = () => {
  try {
    return JSON.parse(localStorage.getItem(STORE)) ?? {};
  } catch {
    return {};
  }
};

const timeOf = (r) => Date.parse(String(r.received_at ?? "").replace(" ", "T"));

function eventOf(row) {
  for (const text of [row["payload.event"], row.payload_raw]) {
    try {
      const json = JSON.parse(text);
      const event = json.event ?? json;
      if (event.type || event.object) return event;
    } catch { /* try the next column */ }
  }
  return {};
}

function explain(event) {
  const type = String(event.type ?? "").toLowerCase();
  const words = `${event.object ?? ""} ${event.action ?? ""}`.replace(/[_-]/g, " ").trim().toLowerCase();
  const area = AREAS[type] ?? (type || "Router");
  const make = (level, what, todo) => ({ type, level, title: `${area}: ${what}`, todo });

  // check the object first: a settings change carries the whole file diff in "action"
  if (/config/i.test(event.object ?? ""))
    return make("info", "settings were changed", "Nothing to do if the change was expected.");
  if (/sim-switch/i.test(event.object ?? ""))
    return make("check", "router switched to the other SIM", "Check the SIM signal if this keeps happening.");
  if (/offline|disconnect|down\b|lost/.test(words))
    return make("urgent", "connection lost", "Check that the router has power and internet. Call a technician if it stays off.");
  if (/fail|error|critical/.test(words))
    return make("urgent", "something failed", "Ask a technician to look at this router.");
  if (/online|connected|restored|recover|\bup\b/.test(words))
    return make("ok", "connected again", "Nothing to do.");
  return make("check", words || "new alert", "Ask a technician if this keeps repeating.");
}

function summarise(sheets) {
  const rows = Object.values(sheets).flat()
    .filter((r) => /alarm/i.test(r.category ?? ""))
    .sort((a, b) => timeOf(a) - timeOf(b)); // oldest first

  const groups = new Map(); // one entry per router and problem
  for (const r of rows) {
    const info = explain(eventOf(r));
    if (info.level === "ok") {
      // a reconnection clears earlier urgent alarms of the same kind
      for (const g of groups.values()) {
        if (g.router === r.router_id && g.type === info.type && g.level === "urgent") g.level = "ok";
      }
    }
    const key = `${r.router_id}|${info.title}`;
    const count = (groups.get(key)?.count ?? 0) + 1;
    groups.set(key, { ...info, key, count, router: r.router_id, time: timeOf(r), raw: r.payload_raw });
  }
  const order = Object.keys(LEVELS);
  return [...groups.values()]
    .sort((a, b) => order.indexOf(a.level) - order.indexOf(b.level) || b.time - a.time);
}

export default function Alarms({ sheets }) {
  const [filter, setFilter] = useState(null);
  const [resolved, setResolved] = useState(loadResolved);
  const [notice, setNotice] = useState("");
  // A newer occurrence than the one marked reopens the alarm
  const items = summarise(sheets).filter((i) => !(resolved[i.key] >= i.time));
  const [last, setLast] = useState(null); // for Undo

  const mark = (item, done) => {
    const next = { ...resolved };
    if (done) next[item.key] = item.time;
    else delete next[item.key];
    setResolved(next);
    localStorage.setItem(STORE, JSON.stringify(next));
    setLast(done ? item : null);
    setNotice(`${item.title} on router ${item.router} ${done ? "marked as resolved" : "reopened"}.`);
  };
  const urgent = new Set(items.filter((i) => i.level === "urgent").map((i) => i.router)).size;
  const shown = items.filter((i) => !filter || i.level === filter);

  return (
    <section>
      <h1>Alarms</h1>
      {notice && (
        <div className="card" role="status" style={{ marginBottom: 16 }}>
          {notice}{" "}
          {last && <button className="action" onClick={() => mark(last, false)}>Undo</button>}
        </div>
      )}
      <div className="card" style={{ borderColor: urgent ? "#f87171" : "#34d399" }}>
        <div className="big" style={{ marginTop: 0 }}>
          {urgent ? `${urgent} router${urgent > 1 ? "s need" : " needs"} attention` : "No urgent problems"}
        </div>
      </div>

      <div className="stats" style={{ margin: "16px 0" }}>
        {Object.entries(LEVELS).map(([key, level]) => (
          <button key={key} className="card pick" aria-pressed={filter === key}
            style={filter === key ? { borderColor: level.color } : null}
            onClick={() => setFilter(filter === key ? null : key)}>
            <div className="muted">{level.label}</div>
            <div className="big" style={{ color: level.color }}>
              {items.filter((i) => i.level === key).length}
            </div>
          </button>
        ))}
      </div>

      {shown.length === 0 && <div className="muted">No alarms to show.</div>}
      {shown.slice(0, 100).map((i) => (
        <div className="card" key={i.key} style={{ borderLeft: `4px solid ${LEVELS[i.level].color}`, marginBottom: 8 }}>
          <strong>{i.title}</strong>
          <div>Router {i.router}</div>
          <div className="muted">
            Last happened {new Date(i.time).toLocaleString()}
            {i.count > 1 && `, ${i.count} times in total`}
          </div>
          <p>{i.level === "ok" ? "Nothing to do." : i.todo}</p>
          {i.level !== "ok" && (
            <p>
              <button className="action" onClick={() => mark(i, true)}>
                Mark as resolved
              </button>
            </p>
          )}
          <details className="muted">
            <summary>Technical details</summary>
            <code style={{ wordBreak: "break-all" }}>{i.raw}</code>
          </details>
        </div>
      ))}
    </section>
  );
}