import { Bars, Donut, count } from "./Graphs.jsx";

const timeOf = (r) => Date.parse(String(r.received_at ?? "").replace(" ", "T"));
const has = (v) => v !== null && v !== undefined && v !== "";

function signal(s) {
  const csq = has(s.csq) ? Number(s.csq) : NaN; // 0-31, 99 means unknown
  const rsrp = has(s.rsrp) ? Number(s.rsrp) : NaN; // dBm
  if (csq >= 0 && csq <= 31) {
    return csq >= 20 ? ["Excellent", "#34d399"] : csq >= 15 ? ["Good", "#34d399"]
      : csq >= 10 ? ["Fair", "#f59e0b"] : ["Weak", "#f87171"];
  }
  if (!Number.isNaN(rsrp)) {
    return rsrp >= -90 ? ["Good", "#34d399"] : rsrp >= -105 ? ["Fair", "#f59e0b"] : ["Weak", "#f87171"];
  }
  return ["Unknown", "#8b8b99"];
}

// "IND airtel", "airtel Airtel" and similar all count as one operator
function operatorName(text) {
  if (!text) return undefined;
  if (/airtel/i.test(text)) return "Airtel";
  if (/jio/i.test(text)) return "Jio";
  if (/vodafone|idea|\bvi\b/i.test(text)) return "Vi";
  if (/bsnl|cellone/i.test(text)) return "BSNL";
  return text;
}

const FIELDS = [
  ["operator", "Operator"], ["nettype", "Network"], ["netband", "Band"], ["csq", "CSQ"],
  ["rsrp", "RSRP"], ["rsrq", "RSRQ"], ["sinr", "SINR"], ["iccid", "ICCID"],
  ["imsi", "IMSI"], ["imei", "IMEI"], ["lac", "LAC"], ["ci", "Cell ID"],
  ["module_version", "Module"], ["flowrx", "Data received"], ["flowtx", "Data sent"],
];

function collect(sheets) {
  const rows = Object.values(sheets).flat().sort((a, b) => timeOf(a) - timeOf(b));
  const cards = new Map(); // router + slot -> latest value of each field
  const events = [];

  for (const r of rows) {
    const slot = r.topic?.match(/DEVINFO\/(SIM\d)/i)?.[1];
    if (slot) {
      const key = `${r.router_id} ${slot}`;
      const card = cards.get(key) ?? { key, router: r.router_id, slot };
      // messages are partial, so keep the last known value of every field
      for (const [column, value] of Object.entries(r)) {
        if (column.startsWith("payload.") && has(value)) card[column.slice(8)] = value;
      }
      card.time = timeOf(r);
      cards.set(key, card);
    }
    if (/alarm/i.test(r.category ?? "")) {
      let e;
      try {
        e = JSON.parse(r["payload.event"]);
      } catch {
        continue;
      }
      if (!/sim/i.test(`${e.type} ${e.object}`)) continue;
      const card = e.object?.match(/sim\d/i)?.[0].toUpperCase();
      const text = /switch/i.test(e.object)
        ? `Switched SIM card (${String(e.action).toUpperCase().replace("->", " to ")})`
        : `${card ?? "SIM"} ${e.action === "up" ? "started working" : "stopped working"}`;
      events.push({ router: r.router_id, text, time: timeOf(r) });
    }
  }
  return { cards: [...cards.values()], events: events.reverse() };
}

export default function Sim({ sheets }) {
  const { cards, events } = collect(sheets);

  return (
    <section>
      <h1>SIM cards</h1>
      <div className="stats">
        {[["SIM slots reporting", cards.length],
          ["Connected", cards.filter((c) => c.status === "connected").length],
          ["Weak signal", cards.filter((c) => signal(c)[0] === "Weak").length],
          ["SIM events", events.length]].map(([label, value]) => (
          <div className="card" key={label}>
            <div className="muted">{label}</div>
            <div className="big">{value}</div>
          </div>
        ))}
      </div>

      <div className="graphs">
        <Donut title="Signal quality" data={count(cards.map((c) => signal(c)[0]))} />
        <Donut title="SIM status" data={count(cards.map((c) => c.status))} />
        <Bars title="SIM slots by operator" data={count(cards.map((c) => operatorName(c.operator)))} />
        <Bars title="SIM slots by network type" data={count(cards.map((c) => c.nettype))} />
        <Bars title="10 weakest signals (CSQ, higher is better)" lowestFirst
          data={cards.filter((c) => has(c.csq) && Number(c.csq) <= 31)
            .map((c) => ({ name: `${c.router} ${c.slot}`, value: Number(c.csq) }))} />
        <Bars title="SIM events by type" data={count(events.map((e) => e.text))} />
      </div>

      <div className="split">
      <div className="card">
        <h3>SIM cards ({cards.length})</h3>
        <div className="scroll">
          {cards.map((c) => {
            const [quality, color] = signal(c);
            return (
              <details className="row" key={c.key}>
                <summary>
                  <strong>{c.router}</strong>
                  <span>{c.slot}</span>
                  <span>{c.status ?? "Not reported"}</span>
                  <span style={{ color }}>{quality}</span>
                </summary>
                <div className="more">
                  {FIELDS.filter(([f]) => has(c[f])).map(([f, label]) => (
                    <div className="legend" key={f}><span>{label}</span><span>{c[f]}</span></div>
                  ))}
                  <div className="muted">Updated {new Date(c.time).toLocaleString()}</div>
                </div>
              </details>
            );
          })}
        </div>
      </div>

      <div className="card">
        <h3>SIM events</h3>
        <div className="scroll">
          <table>
            <thead><tr><th>Router</th><th>What happened</th><th>Time</th></tr></thead>
            <tbody>
              {events.map((e, i) => (
                <tr key={i}>
                  <td>{e.router}</td>
                  <td>{e.text}</td>
                  <td className="muted">{new Date(e.time).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      </div>
    </section>
  );
}