const timeOf = (r) => Date.parse(String(r.received_at ?? "").replace(" ", "T"));

export default function Auth({ sheets }) {
  const events = Object.values(sheets).flat()
    .filter((r) => /^log(in|out)$/i.test(r.category ?? ""))
    .sort((a, b) => timeOf(b) - timeOf(a)); // newest first

  const logins = events.filter((r) => /login/i.test(r.category)).length;
  const latest = new Map(); // router -> its newest event
  for (const r of events) {
    if (!latest.has(r.router_id)) latest.set(r.router_id, r.category.toUpperCase());
  }
  const loggedIn = [...latest.values()].filter((c) => c === "LOGIN").length;

  return (
    <section>
      <h1>Authentication</h1>
      <div className="stats">
        {[["Logins", logins], ["Logouts", events.length - logins], ["Logged in now", loggedIn]]
          .map(([label, value]) => (
            <div className="card" key={label}>
              <div className="muted">{label}</div>
              <div className="big">{value}</div>
            </div>
          ))}
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <h3>Recent authentication activity</h3>
        <div className="scroll">
          <table>
            <thead><tr><th>Router</th><th>Event</th><th>Time</th></tr></thead>
            <tbody>
              {events.slice(0, 50).map((r, i) => (
                <tr key={i}>
                  <td>{r.router_id}</td>
                  <td style={{ color: /login/i.test(r.category) ? "#34d399" : "#f59e0b" }}>
                    {r.category}
                  </td>
                  <td className="muted">{new Date(timeOf(r)).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}