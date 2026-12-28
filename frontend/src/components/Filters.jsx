import { Input, Select, Space } from "antd";

export default function Filters({ numbers, texts, value, group, search, onChange }) {
  return (
    <Space wrap>
      Value
      <Select value={value} style={{ width: 180 }}
        options={numbers.map((c) => ({ value: c }))}
        onChange={(v) => onChange({ value: v })} />
      Group by
      <Select value={group} style={{ width: 180 }}
        options={texts.map((c) => ({ value: c }))}
        onChange={(v) => onChange({ group: v })} />
      <Input.Search placeholder="Search rows" allowClear value={search}
        onChange={(e) => onChange({ search: e.target.value })} />
    </Space>
  );
}
