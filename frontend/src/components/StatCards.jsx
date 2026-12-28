import { Card, Col, Row, Statistic } from "antd";

export const fmt = (n) =>
  Number(n).toLocaleString(undefined, { maximumFractionDigits: 2 });

export default function StatCards({ rows, count, value }) {
  const cards = [["Rows", count]];
  if (rows.length) {
    let total = 0, max = -Infinity, min = Infinity;
    for (const r of rows) {
      total += r[value];
      max = Math.max(max, r[value]);
      min = Math.min(min, r[value]);
    }
    cards.push(["Total", total], ["Average", total / rows.length],
      ["Highest", max], ["Lowest", min]);
  }
  return (
    <Row gutter={[16, 16]}>
      {cards.map(([title, n]) => (
        <Col key={title} flex="1 1 160px">
          <Card><Statistic title={title} value={fmt(n)} /></Card>
        </Col>
      ))}
    </Row>
  );
}
