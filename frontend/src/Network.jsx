import { Bars, Donut, count } from "./Graphs.jsx";

const timeOf = (r) => Date.parse(String(r.received_at ?? "").replace(" ", "T"));
const PORTS = { WAN: "Internet (WAN)", LAN: "Local network (LAN)", WLAN: "Wi-Fi" };

const parse = (text) => {
  try {
    return JSON.parse(text) ?? {};
  } catch {
    return {};
  }
};

function collect(sheets) {
  const rows = Object.values(sheets).flat().sort((a, b) => timeOf(a) - timeOf(b));
  const vpn = new Map();
  const ports = new Map();
  const files = [];

  for (const r of rows) {
    const topic = r.topic ?? "";
    const router = topic.split("/")[2] ?? r.router_id;
    const data = parse(r.payload_raw);
    const port = topic.match(/DEVINFO\/(WAN|LAN|WLAN)$/i)?.[1].toUpperCase();

    if (/VPNSTATUS/i.test(topic)) {
      vpn.set(router, { router, type: data.type, status: data.status,
        devices: data.network ?? [], time: timeOf(r) });
    } else if (port) {
      const details = Object.entries(data).filter(([, v]) => v !== "")
        .map(([k, v]) => `${k}: ${v}`).join(", ");
      ports.set(`${router} ${port}`, { router, port: PORTS[port], details, state: data.status ?? data.mode, time: timeOf(r) });
    } else if (/^\/RX\/.*(CONFIG|GETFILE)/i.test(topic)) {
      const text = data.filename ? `File requested: ${data.filename}`
        : `Settings update: ${data.diff ?? r.payload_raw}`;
      files.push({ router, text, time: timeOf(r) });
    }
  }
  return { vpn: [...vpn.values()], ports: [...ports.values()], files: files.reverse() };
}

function Panel({ title, heads, rows }) {
  return (
    <div className="card" style={{ marginBottom: 16 }}>
      <h3>{title} ({rows.length})</h3>
      <div className="scroll">
        <table>
          <thead><tr>{heads.map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>
            {rows.map((cells, i) => (
              <tr key={i}>{cells.map((c, j) => <td key={j}>{c}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function Network({ sheets }) {
  const d = collect(sheets);
  const when = (t) => new Date(t).toLocaleString();

  return (
    <section>
      <h1>Network</h1>
      <div className="stats">
        {[["Routers reporting VPN", d.vpn.length],
          ["Devices behind routers", d.vpn.reduce((s, v) => s + v.devices.length, 0)],
          ["Connections reported", d.ports.length],
          ["File and settings messages", d.files.length]].map(([label, value]) => (
          <div className="card" key={label}>
            <div className="muted">{label}</div>
            <div className="big">{value}</div>
          </div>
        ))}
      </div>
      <div className="graphs">
        <Bars title="10 routers with the most devices"
          data={d.vpn.map((v) => ({ name: v.router, value: v.devices.length }))} />
        <Donut title="VPN status codes" data={count(d.vpn.map((v) => `Code ${v.status}`))} />
        <Donut title="Connection states" data={count(d.ports.map((p) => `${p.port}: ${p.state ?? "not reported"}`))} />
      </div>
      <Panel title="VPN and connected devices"
        heads={["Router", "VPN type", "Status code", "Devices behind router", "Updated"]}
        rows={d.vpn.map((v) => [v.router, v.type, v.status,
          v.devices.length === 0 ? "None" : (
            <details>
              <summary>{v.devices.length} devices</summary>
              {v.devices.map((x) => <div key={x.mac}>{x.ip} ({x.mac})</div>)}
            </details>
          ), when(v.time)])} />
      <Panel title="Internet, local network and Wi-Fi"
        heads={["Router", "Connection", "Details", "Updated"]}
        rows={d.ports.map((p) => [p.router, p.port, p.details, when(p.time)])} />
      <Panel title="Settings and file messages"
        heads={["Router", "Message", "Time"]}
        rows={d.files.map((f) => [f.router, f.text, when(f.time)])} />
    </section>
  );
}