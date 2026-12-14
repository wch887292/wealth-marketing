import { useEffect, useState } from "react";
import { clientApi, planApi } from "../api";
import type { Client, Plan } from "../types";

const empty = { name: "", phone: "", gender: "", birthDate: "", occupation: "", annualIncome: 0, familySize: 1, healthStatus: "", source: "", tags: "", notes: "" };
const SOURCES = ["referral", "social", "event", "outbound", "inbound", "other"];
const SOURCE_LABEL: Record<string, string> = {
  referral: "转介绍", social: "社交媒体", event: "活动", outbound: "陌拜", inbound: "主动咨询", other: "其他",
};

export default function Clients() {
  const [list, setList] = useState<Client[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [keyword, setKeyword] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<Client | null>(null);
  const [form, setForm] = useState<any>(empty);
  const [detail, setDetail] = useState<{ client: Client; plans: Plan[] } | null>(null);

  async function load(p = page, kw = keyword) {
    const r = await clientApi.list({ page: p, pageSize: 10, keyword: kw });
    setList(r.list);
    setTotal(r.total);
  }
  useEffect(() => { load(); /* eslint-disable-next-line */ }, []);

  function openCreate() { setEditing(null); setForm(empty); setShowModal(true); }
  function openEdit(c: Client) {
    setEditing(c);
    setForm({ ...c, birthDate: c.birth_date || "", annualIncome: c.annual_income || 0, familySize: c.family_size || 1, healthStatus: c.health_status || "", tags: (c.tags || []).join(","), notes: c.notes || "" });
    setShowModal(true);
  }
  async function save() {
    const payload = {
      name: form.name, phone: form.phone || undefined, gender: form.gender || undefined,
      birthDate: form.birthDate || undefined, occupation: form.occupation || undefined,
      annualIncome: form.annualIncome ? Number(form.annualIncome) : undefined,
      familySize: form.familySize ? Number(form.familySize) : undefined,
      healthStatus: form.healthStatus || undefined, source: form.source || undefined,
      tags: form.tags ? form.tags.split(",").map((s: string) => s.trim()).filter(Boolean) : undefined,
      notes: form.notes || undefined,
    };
    if (editing) await clientApi.update(editing.id, payload);
    else await clientApi.create(payload);
    setShowModal(false);
    load();
  }
  async function view(c: Client) {
    const d = await clientApi.get(c.id);
    setDetail(d);
  }
  async function remove(c: Client) {
    if (!confirm(`确认删除客户 ${c.name}？`)) return;
    await clientApi.remove(c.id);
    load();
  }

  const totalPages = Math.max(1, Math.ceil(total / 10));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">客户管理</h1>
        <div className="flex gap-2">
          <input className="border rounded px-3 py-1.5 text-sm" placeholder="搜索姓名/手机/编码" value={keyword}
            onChange={(e) => setKeyword(e.target.value)} onKeyDown={(e) => e.key === "Enter" && (setPage(1), load(1, e.currentTarget.value))} />
          <button className="bg-brand-700 text-white rounded px-3 py-1.5 text-sm" onClick={() => { setPage(1); load(1, keyword); }}>搜索</button>
          <button className="bg-brand-700 text-white rounded px-3 py-1.5 text-sm" onClick={openCreate}>新建客户</button>
        </div>
      </div>

      <div className="bg-white rounded shadow overflow-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-gray-500">
            <tr>
              <th className="text-left p-2">编码</th><th className="text-left p-2">姓名</th><th className="text-left p-2">手机</th>
              <th className="text-left p-2">来源</th><th className="text-left p-2">年收入</th><th className="text-left p-2">健康</th><th className="text-left p-2">操作</th>
            </tr>
          </thead>
          <tbody>
            {list.map((c) => (
              <tr key={c.id} className="border-t">
                <td className="p-2">{c.code}</td><td className="p-2">{c.name}</td><td className="p-2">{c.phone || "—"}</td>
                <td className="p-2">{SOURCE_LABEL[c.source || ""] || "—"}</td>
                <td className="p-2">{c.annual_income ? `¥${c.annual_income.toLocaleString()}` : "—"}</td>
                <td className="p-2">{c.health_status || "—"}</td>
                <td className="p-2 space-x-2">
                  <button className="text-brand-700 hover:underline" onClick={() => view(c)}>详情</button>
                  <button className="text-brand-700 hover:underline" onClick={() => openEdit(c)}>编辑</button>
                  <button className="text-red-600 hover:underline" onClick={() => remove(c)}>删除</button>
                </td>
              </tr>
            ))}
            {list.length === 0 && <tr><td colSpan={7} className="p-4 text-center text-gray-400">暂无数据</td></tr>}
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
        <Modal title={editing ? "编辑客户" : "新建客户"} onClose={() => setShowModal(false)}>
          <div className="grid grid-cols-2 gap-3">
            <Field label="姓名*"><input className="inp" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
            <Field label="手机"><input className="inp" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
            <Field label="性别"><select className="inp" value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })}>
              <option value="">未填</option><option value="male">男</option><option value="female">女</option><option value="other">其他</option>
            </select></Field>
            <Field label="生日"><input type="date" className="inp" value={form.birthDate} onChange={(e) => setForm({ ...form, birthDate: e.target.value })} /></Field>
            <Field label="职业"><input className="inp" value={form.occupation} onChange={(e) => setForm({ ...form, occupation: e.target.value })} /></Field>
            <Field label="家庭规模"><input type="number" className="inp" value={form.familySize} onChange={(e) => setForm({ ...form, familySize: e.target.value })} /></Field>
            <Field label="年收入"><input type="number" className="inp" value={form.annualIncome} onChange={(e) => setForm({ ...form, annualIncome: e.target.value })} /></Field>
            <Field label="健康状况"><input className="inp" value={form.healthStatus} onChange={(e) => setForm({ ...form, healthStatus: e.target.value })} /></Field>
            <Field label="客户来源"><select className="inp" value={form.source || ""} onChange={(e) => setForm({ ...form, source: e.target.value })}>
              <option value="">未填</option>{SOURCES.map((s) => <option key={s} value={s}>{SOURCE_LABEL[s]}</option>)}
            </select></Field>
            <Field label="标签(逗号分隔)"><input className="inp" value={form.tags} onChange={(e) => setForm({ ...form, tags: e.target.value })} /></Field>
            <Field label="备注" full><textarea className="inp" rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
          </div>
          <div className="mt-4 text-right">
            <button className="bg-brand-700 text-white rounded px-4 py-1.5 text-sm" onClick={save}>保存</button>
          </div>
        </Modal>
      )}

      {detail && (
        <Modal title={`客户详情 · ${detail.client.name}`} onClose={() => setDetail(null)}>
          <div className="text-sm space-y-1">
            <p>编码：{detail.client.code}</p>
            <p>手机：{detail.client.phone || "—"}</p>
            <p>来源：{SOURCE_LABEL[detail.client.source || ""] || "—"}</p>
            <p>年收入：{detail.client.annual_income ? `¥${detail.client.annual_income.toLocaleString()}` : "—"}</p>
            <p>健康：{detail.client.health_status || "—"}</p>
            <p>标签：{(detail.client.tags || []).join("、") || "—"}</p>
          </div>
          <h3 className="font-bold mt-4 mb-2">规划方案（{detail.plans.length}）</h3>
          <div className="space-y-2">
            {detail.plans.map((p) => (
              <div key={p.id} className="border rounded p-2 text-sm">
                <div className="font-medium">{p.title}（{categoryLabel(p.category)}）</div>
                <div className="text-gray-500">保额 {p.coverage_amount ? `¥${p.coverage_amount.toLocaleString()}` : "—"} · 保费 {p.premium ? `¥${p.premium.toLocaleString()}` : "—"} · {p.insurer || "—"}</div>
              </div>
            ))}
            {detail.plans.length === 0 && <p className="text-gray-400 text-sm">暂无方案</p>}
          </div>
        </Modal>
      )}
    </div>
  );
}

function categoryLabel(c: string) {
  return { life: "人寿", health: "健康", wealth: "财富", pension: "养老", education: "教育", comprehensive: "综合" }[c] || c;
}

function Modal({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
  return (
    <div className="fixed inset-0 bg-black/30 flex items-center justify-center z-50" onClick={onClose}>
      <div className="bg-white rounded shadow-lg p-5 w-[640px] max-w-[92vw] max-h-[88vh] overflow-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex justify-between items-center mb-3">
          <h2 className="font-bold">{title}</h2>
          <button className="text-gray-400 hover:text-black" onClick={onClose}>✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

function Field({ label, children, full }: { label: string; children: React.ReactNode; full?: boolean }) {
  return (
    <label className={`block ${full ? "col-span-2" : ""}`}>
      <span className="text-xs text-gray-500">{label}</span>
      {children}
    </label>
  );
}
