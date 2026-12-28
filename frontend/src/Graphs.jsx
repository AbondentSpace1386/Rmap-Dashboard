import {
  Bar, BarChart, CartesianGrid, Cell, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";

const COLORS = ["#8b5cf6", "#22c3dd", "#34d399", "#f59e0b", "#f87171", "#60a5fa"];
const TIP = { background: "#15151f", border: "1px solid #2a2a38" };

// count(["a","b","a"]) -> [{name:"a",value:2},{name:"b",value:1}]
export const count = (list) => {
  const totals = {};
  for (const item of list) totals[item ?? "Not reported"] = (totals[item ?? "Not reported"] || 0) + 1;
  return Object.entries(totals).map(([name, value]) => ({ name, value }));
};

export function Donut({ title, data }) {
  return (
    <div className="card">
      <h3>{title}</h3>
      {data.length === 0 ? <div className="muted">No data yet.</div> : (
        <ResponsiveContainer width="100%" height={240}>
          <PieChart>
            <Pie data={data} dataKey="value" innerRadius={50} outerRadius={80} label={(d) => d.value}>
              {data.map((d, i) => <Cell key={d.name} fill={COLORS[i % COLORS.length]} />)}
            </Pie>
            <Tooltip contentStyle={TIP} itemStyle={{ color: "#e4e4e7" }} />
          </PieChart>
        </ResponsiveContainer>
      )}
      {data.map((d, i) => (
        <div className="legend" key={d.name}>
          <span style={{ color: COLORS[i % COLORS.length] }}>● {d.name}</span>
          <span>{d.value}</span>
        </div>
      ))}
    </div>
  );
}

// Horizontal bars, so long names stay readable. Shows at most 10.
export function Bars({ title, data, lowestFirst = false }) {
  const top = [...data]
    .sort((a, b) => (lowestFirst ? a.value - b.value : b.value - a.value))
    .slice(0, 10);

  return (
    <div className="card">
      <h3>{title}</h3>
      {top.length === 0 ? <div className="muted">No data yet.</div> : (
        <ResponsiveContainer width="100%" height={Math.max(200, top.length * 34 + 40)}>
          <BarChart data={top} layout="vertical" margin={{ right: 40 }}>
            <CartesianGrid stroke="#23232f" horizontal={false} />
            <XAxis type="number" stroke="#71717a" allowDecimals={false} />
            <YAxis type="category" dataKey="name" width={150} interval={0}
              stroke="#71717a" tick={{ fontSize: 11 }} />
            <Tooltip contentStyle={TIP} cursor={{ fill: "#ffffff10" }} />
            <Bar dataKey="value" fill="#8b5cf6" minPointSize={3}
              label={{ position: "right", fill: "#e4e4e7", fontSize: 11 }} />
          </BarChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}