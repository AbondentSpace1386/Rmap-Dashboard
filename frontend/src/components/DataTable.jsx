import { Card, Table } from "antd";

export default function DataTable({ rows, columns, value }) {
  return (
    <Card title={value ? `Top ${rows.length} rows by ${value}` : `First ${rows.length} rows`}>
      <Table size="small" rowKey="_id" dataSource={rows} scroll={{ x: true }}
        pagination={{ pageSize: 10 }}
        columns={columns.map((c) => ({ title: c, key: c, dataIndex: [c] }))} />
    </Card>
  );
}
