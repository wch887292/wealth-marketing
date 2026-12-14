import { useEffect, useState } from "react";
import { leadApi } from "../api";
import type { Funnel } from "../types";

const STAGE: { key: string; label: string }[] = [
  { key: "new", label: "新建" }, { key: "contacted", label: "已联系" }, { key: "qualifying", label: "资格判定" },
  { key: "proposal", label: "方案沟通" }, { key: "closed_won", label: "已成交" },
];
const SCALE = ["closed_lost", "nurturing"];

export default function LeadFunnel() {
  const [data, setData] = useState<Funnel | null>(null);
  useEffect(() => { leadApi.funnel().then(setData).catch(() => {}); }, []);

  const by = data?.byStatus || {};
  const max = Math.max(1, ...STAGE.map((s) => by[s.key]?.count || 0));

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">转化漏斗</h1>
      <div className="bg-white rounded shadow p-5">
        <div className="space-y-2">
          {STAGE.map((s) => {
            const v = by[s.key] || { count: 0, amount: 0 };
            return (
              <div key={s.key} className="flex items-center gap-3">
                <div className="w-20 text-sm text-gray-500">{s.label}</div>
                <div className="flex-1 h-8 bg-gray-100 rounded overflow-hidden">
                  <div className="h-full bg-gradient-to-r from-brand-600 to-brand-700 flex items-center px-2 text-white text-xs" style={{ width: `${(v.count / max) * 100}%` }}>
                    {v.count > 0 ? `${v.count} 条` : ""}
                  </div>
                </div>
                <div className="w-28 text-right text-sm text-gray-500">¥{v.amount.toLocaleString()}</div>
              </div>
            );
          })}
        </div>
        <div className="mt-4 grid grid-cols-3 gap-3 text-sm">
          {SCALE.map((k) => (
            <div key={k} className="border rounded p-3">
              <div className="text-gray-500">{k === "closed_lost" ? "已丢单" : "培育中"}</div>
              <div className="text-xl font-bold">{(by[k]?.count) || 0} 条</div>
            </div>
          ))}
        </div>
        <div className="mt-3 text-sm text-gray-500">
          赢单率：<b className="text-brand-700">{data?.funnel.winRate ?? 0}%</b> （成交 {data?.funnel.won ?? 0} / 关闭 {data?.funnel.totalClosed ?? 0}）
        </div>
      </div>
    </div>
  );
}
