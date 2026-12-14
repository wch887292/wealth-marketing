import { useEffect, useState } from "react";
import { leadApi } from "../api";
import type { Lead } from "../types";
import FollowUpTimeline from "../components/FollowUpTimeline";

const SOURCES = ["referral", "social", "event", "outbound", "inbound", "other"];
const STATUS_SEQ = ["new", "contacted", "qualifying", "proposal", "closed_won", "closed_lost", "nurturing"];
const STATUS_LABEL: Record<string, string> = {
  new: "新建", contacted: "已联系", qualifying: "资格判定", proposal: "方案沟通",
  closed_won: "已成交", closed_lost: "已丢单", nurturing: "培育中",
};
const empty = { source: "referral", clientId: "", channel: "", amount: "", priority: "medium", expectedCloseDate: "", notes: "" };

export default function Leads() {
  const [list, setList] = useState<Lead[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [timelineLead, setTimelineLead] = useState<number | null>(null);
  const [form, setForm] = useState<any>(empty);

  async function load(p = page, sf = statusFilter) {
    const r = await leadApi.list({ page: p, pageSize: 10, status: sf || undefined });
    setList(r.list);
    setTotal(r.total);
  }
  useEffect(() => { load(); /* eslint-disable-next-line */ }, []);

  function openCreate() { setForm(empty); setShowModal(true); }
  async function save() {
    const payload = {
      source: form.source,
      clientId: form.clientId ? Number(form.clientId) : undefined,
      channel: form.channel || undefined,
      amount: form.amount ? Number(form.amount) : undefined,
      priority: form.priority,
      expectedCloseDate: form.expectedCloseDate || undefined,
      notes: form.notes || undefined,
    };
    await leadApi.create(payload);
    setShowModal(false);
    load();
  }
  async function advance(l: Lead) {
    const idx = STATUS_SEQ.indexOf(l.status);
    const next = STATUS_SEQ[(idx + 1) % STATUS_SEQ.length];
    await leadApi.update(l.id, { status: next });
    load();
  }
  async function remove(l: Lead) {
    if (!confirm(`确认删除线索 #${l.id}？`)) return;
    await leadApi.remove(l.id);
    load();
  }

  const totalPages = Math.max(1, Math.ceil(total / 10));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">营销线索</h1>
        <button className="bg-brand-700 text-white rounded px-3 py-1.5 text-sm" onClick={openCreate}>新建线索</button>
      </div>
      <div className="flex gap-2 text-sm">
        <button className={`border rounded px-2 py-1 ${!statusFilter ? "bg-brand-700 text-white" : ""}`} onClick={() => { setStatusFilter(""); load(1, ""); }}>全部</button>
        {STATUS_SEQ.map((s) => (
          <button key={s} className={`border rounded px-2 py-1 ${statusFilter === s ? "bg-brand-700 text-white" : ""}`} onClick={() => { setStatusFilter(s); load(1, s); }}>{STATUS_LABEL[s]}</button>
        ))}
      </div>
      <div className="bg-white rounded shadow overflow-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-gray-500">
            <tr><th className="text-left p-2">ID</th><th className="text-left p-2">客户</th><th className="text-left p-2">来源</th>
              <th className="text-left p-2">金额</th><th className="text-left p-2">状态</th><th className="text-left p-2">优先级</th><th className="text-left p-2">操作</th></tr>
          </thead>
          <tbody>
            {list.map((l) => (
              <tr key={l.id} className="border-t">
                <td className="p-2">{l.id}</td><td className="p-2">{l.client_name || "—"}</td><td className="p-2">{l.source}</td>
                <td className="p-2">{l.amount ? `¥${l.amount.toLocaleString()}` : "—"}</td>
                <td className="p-2">{STATUS_LABEL[l.status]}</td><td className="p-2">{l.priority}</td>
                <td className="p-2 space-x-2">
                  <button className="text-brand-700 hover:underline" onClick={() => setTimelineLead(l.id)}>跟进</button>
                  <button className="text-brand-700 hover:underline" onClick={() => advance(l)}>推进</button>
                  <button className="text-red-600 hover:underline" onClick={() => remove(l)}>删除</button>
                </td>
              </tr>
            ))}
            {list.length === 0 && <tr><td colSpan={7} className="p-4 text-center text-gray-400">暂无线索</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="flex justify-between text-sm text-gray-500">
        <span>共 {total} 条</span>
        <div className="space-x-2">
          <button className="border rounded px-2 py-1 disabled:opacity-40" disabled={page <= 1} onClick={() => { setPage(p => p - 1); load(page - 1); }}>上一页</button>
          <span>{page}/{totalPages}</span>
          <button className="border rounded px-2 py-1 disabled:opacity-40" disabled={page >= totalPages} onClick={() => { setPage(p => p + 1); load(page + 1); }}>下一页</button>
        </div>
      </div>

      {showModal && (
        <div className="fixed inset-0 bg-black/30 flex items-center justify-center z-50" onClick={() => setShowModal(false)}>
          <div className="bg-white rounded shadow-lg p-5 w-[560px] max-w-[92vw]" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-3"><h2 className="font-bold">新建线索</h2><button className="text-gray-400 hover:text-black" onClick={() => setShowModal(false)}>✕</button></div>
            <div className="grid grid-cols-2 gap-3">
              <Lbl label="来源*"><select className="inp" value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })}>
                {SOURCES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select></Lbl>
              <Lbl label="优先级"><select className="inp" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
                {["low", "medium", "high", "urgent"].map((p) => <option key={p} value={p}>{p}</option>)}
              </select></Lbl>
              <Lbl label="渠道"><input className="inp" value={form.channel} onChange={(e) => setForm({ ...form, channel: e.target.value })} /></Lbl>
              <Lbl label="预计金额"><input type="number" className="inp" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></Lbl>
              <Lbl label="预计成交日"><input type="date" className="inp" value={form.expectedCloseDate} onChange={(e) => setForm({ ...form, expectedCloseDate: e.target.value })} /></Lbl>
              <Lbl label="备注" full><textarea className="inp" rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Lbl>
            </div>
            <div className="mt-4 text-right"><button className="bg-brand-700 text-white rounded px-4 py-1.5 text-sm" onClick={save}>创建</button></div>
          </div>
        </div>
      )}

      {timelineLead != null && (
        <FollowUpTimeline leadId={timelineLead} onClose={() => setTimelineLead(null)} />
      )}
    </div>
  );
}

function Lbl({ label, children, full }: { label: string; children: React.ReactNode; full?: boolean }) {
  return (<label className={`block ${full ? "col-span-2" : ""}`}><span className="text-xs text-gray-500">{label}</span>{children}</label>);
}
