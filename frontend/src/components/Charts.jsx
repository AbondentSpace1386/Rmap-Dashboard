import { Card, Col, Row } from "antd";
import {
  Bar, BarChart, CartesianGrid, LabelList, Line, LineChart, ReferenceDot,
  ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { fmt } from "./StatCards.jsx";

export default function Charts({ rows, value, group }) {
  // Average all rows into at most 200 points
  const size = Math.ceil(rows.length / 200);
  const trend = [];
  for (let i = 0; i < rows.length; i += size) {
    const part = rows.slice(i, i + size);
    trend.push({ row: i + 1, value: part.reduce((s, r) => s + r[value], 0) / part.length });
  }
  const average = rows.reduce((s, r) => s + r[value], 0) / rows.length;
  const sorted = [...trend].sort((a, b) => a.value - b.value);

  const sums = {};
  if (group) {
    for (const r of rows) {
      const key = String(r[group] ?? "Blank");
      sums[key] = (sums[key] || 0) + r[value];
    }
  }
  const groups = Object.entries(sums)
    .map(([name, sum]) => ({ name, sum }))
    .sort((a, b) => b.sum - a.sum);
  if (groups.length > 15) {
    const rest = groups.splice(14);
    groups.push({ name: "Others", sum: rest.reduce((s, g) => s + g.sum, 0) });
  }

  return (
    <Row gutter={[16, 16]}>
      {group && (
        <Col xs={24} xl={12}>
          <Card title={`Total ${value} by ${group}`}>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={groups} margin={{ top: 20 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="name" />
                <YAxis />
                <Tooltip formatter={fmt} />
                <Bar dataKey="sum" fill="#1d6f5c">
                  <LabelList dataKey="sum" position="top" formatter={fmt} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </Card>
        </Col>
      )}
      <Col xs={24} xl={group ? 12 : 24}>
        <Card title={`${value} across all rows`}>
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={trend} margin={{ top: 20, right: 30 }}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="row" type="number" domain={["dataMin", "dataMax"]} />
              <YAxis />
              <Tooltip formatter={fmt} />
              <Line dataKey="value" stroke="#1d6f5c" dot={false} isAnimationActive={false} />
              <ReferenceLine y={average} stroke="#888" strokeDasharray="6 4"
                label={`Average ${fmt(average)}`} />
              {[["Peak", sorted.at(-1), "#c0392b"], ["Low", sorted[0], "#2563eb"]].map(
                ([name, p, color]) => (
                  <ReferenceDot key={name} x={p.row} y={p.value} r={5} fill={color}
                    label={{ value: `${name} ${fmt(p.value)}`, position: "top" }} />
                )
              )}
            </LineChart>
          </ResponsiveContainer>
        </Card>
      </Col>
    </Row>
  );
}
