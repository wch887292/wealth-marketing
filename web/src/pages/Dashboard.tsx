import { useEffect, useState } from "react";
import {
  ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid,
  PieChart, Pie, Cell, BarChart, Bar, Legend,
} from "recharts";
import { statsApi } from "../api";
import type { StatsOverview, StatsFilterOptions } from "../types";

const CAT_LABEL: Record<string, string> = {
  life: "人寿", health: "健康", wealth: "财富", pension: "养老", education: "教育", comprehensive: "综合",
};
const STATUS_LABEL: Record<string, string> = {
  new: "新建", contacted: "已联系", qualifying: "资格判定", proposal: "方案沟通",
  closed_won: "已成交", closed_lost: "已丢单", nurturing: "培育中",
};
const STATUS_COLOR: Record<string, string> = {
  new: "#94a3b8", contacted: "#60a5fa", qualifying: "#38bdf8", proposal: "#a78bfa",
  closed_won: "#22c55e", closed_lost: "#f87171", nurturing: "#fbbf24",
};
const PIE_COLORS = ["#2563eb", "#22c55e", "#f59e0b", "#a78bfa", "#ec4899", "#14b8a6"];
const SOURCE_LABEL: Record<string, string> = {
  referral: "转介绍", social: "社交媒体", event: "活动", outbound: "陌拜", inbound: "主动咨询", other: "其他",
};

export default function Dashboard() {
  const [data, setData] = useState<StatsOverview | null>(null);
  const [opts, setOpts] = useState<StatsFilterOptions>({ sources: [], tags: [] });
  const [source, setSource] = useState("");
  const [tag, setTag] = useState("");

  useEffect(() => { statsApi.filters().then(setOpts).catch(() => {}); }, []);
  useEffect(() => {
    statsApi
      .overview({ source: source || undefined, tag: tag || undefined })
      .then(setData)
      .catch(() => {});
  }, [source, tag]);

  const leadChart = data
    ? Object.keys(STATUS_LABEL).map((k) => ({
        name: STATUS_LABEL[k],
        count: data.leadByStatus[k]?.count ?? 0,
        fill: STATUS_COLOR[k],
      }))
    : [];

  const planChart = data
    ? data.plansByCategory.map((p, i) => ({
        name: CAT_LABEL[p.category] || p.category,
        value: p.count,
        fill: PIE_COLORS[i % PIE_COLORS.length],
      }))
    : [];

  const t = data?.totals;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">概览看板</h1>

      <div className="bg-white p-4 rounded shadow flex items-center gap-3 flex-wrap text-sm">
        <span className="font-medium text-gray-600">多维筛选：</span>
        <label className="flex items-center gap-1.5">
          <span className="text-gray-500">客户来源</span>
          <select className="border rounded px-2 py-1.5" value={source} onChange={(e) => setSource(e.target.value)}>
            <option value="">全部</option>
            {opts.sources.map((s) => <option key={s} value={s}>{SOURCE_LABEL[s] || s}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-1.5">
          <span className="text-gray-500">标签</span>
          <select className="border rounded px-2 py-1.5" value={tag} onChange={(e) => setTag(e.target.value)}>
            <option value="">全部</option>
            {opts.tags.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </label>
        {(source || tag) && (
          <button className="text-brand-700 hover:underline" onClick={() => { setSource(""); setTag(""); }}>
            清除筛选
          </button>
        )}
        {(source || tag) && (
          <span className="text-xs text-gray-400">筛选作用于全部图表（方案/线索按其关联客户过滤）</span>
        )}
      </div>

      <div className="grid grid-cols-4 gap-4">
        <Card title="客户总数" value={t?.clients ?? 0} />
        <Card title="线索总数" value={t?.leads ?? 0} />
        <Card title="方案总数" value={t?.plans ?? 0} />
        <Card title="成交赢单率" value={`${(t?.winRate ?? 0).toFixed(1)}%`} />
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="bg-white p-5 rounded shadow">
          <h2 className="font-bold mb-3">客户增长（近 6 月）</h2>
          <ResponsiveContainer width="100%" height={240}>
            <LineChart data={data?.clientsByMonth ?? []}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="month" />
              <YAxis allowDecimals={false} />
              <Tooltip />
              <Line type="monotone" dataKey="count" stroke="#2563eb" strokeWidth={2} dot={{ r: 3 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>

        <div className="bg-white p-5 rounded shadow">
          <h2 className="font-bold mb-3">方案类别分布</h2>
          <ResponsiveContainer width="100%" height={240}>
            <PieChart>
              <Pie data={planChart} dataKey="value" nameKey="name" outerRadius={82} label>
                {planChart.map((e, i) => <Cell key={i} fill={e.fill} />)}
              </Pie>
              <Tooltip />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="bg-white p-5 rounded shadow">
        <h2 className="font-bold mb-3">线索状态分布</h2>
        <ResponsiveContainer width="100%" height={280}>
          <BarChart data={leadChart} layout="vertical" margin={{ left: 24, right: 16 }}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis type="number" allowDecimals={false} />
            <YAxis type="category" dataKey="name" width={72} />
            <Tooltip />
            <Bar dataKey="count" radius={[0, 4, 4, 0]}>
              {leadChart.map((e, i) => <Cell key={i} fill={e.fill} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function Card({ title, value }: { title: string; value: number | string }) {
  return (
    <div className="bg-white p-5 rounded shadow">
      <div className="text-sm text-gray-400">{title}</div>
      <div className="text-3xl font-bold text-brand-700 mt-1">{value}</div>
    </div>
  );
}
