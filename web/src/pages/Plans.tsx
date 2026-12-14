import { useEffect, useState } from "react";
import { planApi, clientApi } from "../api";
import type { Plan, Client } from "../types";
import { exportPlansPdf } from "../utils/exportPlanPdf";
import { exportPlansWord } from "../utils/exportPlanWord";

const CATS = ["life", "health", "wealth", "pension", "education", "comprehensive"];
const empty = { clientId: "", title: "", category: "comprehensive", insurer: "", productName: "", coverageAmount: "", premium: "", coverageYears: "", startDate: "", endDate: "", description: "" };

export default function Plans() {
  const [list, setList] = useState<Plan[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<Plan | null>(null);
  const [form, setForm] = useState<any>(empty);

  async function load() {
    const r = await planApi.list({});
    setList(r.list);
  }
  useEffect(() => {
    load();
    clientApi.list({ pageSize: 200 }).then((r) => setClients(r.list)).catch(() => {});
    // eslint-disable-next-line
  }, []);

  function openCreate() { setEditing(null); setForm(empty); setShowModal(true); }
  function openEdit(p: Plan) {
    setEditing(p);
    setForm({
      clientId: p.client_id, title: p.title, category: p.category, insurer: p.insurer || "",
      productName: p.product_name || "", coverageAmount: p.coverage_amount || "", premium: p.premium || "",
      coverageYears: p.coverage_years || "", startDate: p.start_date || "", endDate: p.end_date || "", description: p.description || "",
    });
    setShowModal(true);
  }
  async function save() {
    const payload = {
      clientId: Number(form.clientId), title: form.title, category: form.category,
      insurer: form.insurer || undefined, productName: form.productName || undefined,
      coverageAmount: form.coverageAmount ? Number(form.coverageAmount) : undefined,
      premium: form.premium ? Number(form.premium) : undefined,
      coverageYears: form.coverageYears ? Number(form.coverageYears) : undefined,
      startDate: form.startDate || undefined, endDate: form.endDate || undefined, description: form.description || undefined,
    };
    if (editing) await planApi.update(editing.id, payload);
    else await planApi.create(payload);
    setShowModal(false);
    load();
  }
  async function remove(p: Plan) {
    if (!confirm(`确认删除方案 ${p.title}？`)) return;
    await planApi.remove(p.id);
    load();
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">规划方案</h1>
        <div className="space-x-2">
          <button className="border border-brand-700 text-brand-700 rounded px-3 py-1.5 text-sm" onClick={() => exportPlansPdf(list)}>导出 PDF</button>
          <button className="border border-brand-700 text-brand-700 rounded px-3 py-1.5 text-sm" onClick={() => exportPlansWord(list)}>导出 Word</button>
          <button className="bg-brand-700 text-white rounded px-3 py-1.5 text-sm" onClick={openCreate}>新建方案</button>
        </div>
      </div>
      <div className="bg-white rounded shadow overflow-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-gray-500">
            <tr><th className="text-left p-2">标题</th><th className="text-left p-2">类别</th><th className="text-left p-2">客户</th>
              <th className="text-left p-2">保额</th><th className="text-left p-2">保费</th><th className="text-left p-2">保险公司</th><th className="text-left p-2">操作</th></tr>
          </thead>
          <tbody>
            {list.map((p) => (
              <tr key={p.id} className="border-t">
                <td className="p-2">{p.title}</td><td className="p-2">{catLabel(p.category)}</td><td className="p-2">{p.client_name || p.client_id}</td>
                <td className="p-2">{p.coverage_amount ? `¥${p.coverage_amount.toLocaleString()}` : "—"}</td>
                <td className="p-2">{p.premium ? `¥${p.premium.toLocaleString()}` : "—"}</td>
                <td className="p-2">{p.insurer || "—"}</td>
                <td className="p-2 space-x-2">
                  <button className="text-brand-700 hover:underline" onClick={() => openEdit(p)}>编辑</button>
                  <button className="text-red-600 hover:underline" onClick={() => remove(p)}>删除</button>
                </td>
              </tr>
            ))}
            {list.length === 0 && <tr><td colSpan={7} className="p-4 text-center text-gray-400">暂无方案</td></tr>}
          </tbody>
        </table>
      </div>

      {showModal && (
        <div className="fixed inset-0 bg-black/30 flex items-center justify-center z-50" onClick={() => setShowModal(false)}>
          <div className="bg-white rounded shadow-lg p-5 w-[640px] max-w-[92vw] max-h-[88vh] overflow-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-3">
              <h2 className="font-bold">{editing ? "编辑方案" : "新建方案"}</h2>
              <button className="text-gray-400 hover:text-black" onClick={() => setShowModal(false)}>✕</button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Sel label="客户*"><select className="inp" value={form.clientId} onChange={(e) => setForm({ ...form, clientId: e.target.value })}>
                <option value="">请选择</option>{clients.map((c) => <option key={c.id} value={c.id}>{c.name}（{c.code}）</option>)}
              </select></Sel>
              <Field label="标题*"><input className="inp" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
              <Sel label="类别*"><select className="inp" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                {CATS.map((c) => <option key={c} value={c}>{catLabel(c)}</option>)}
              </select></Sel>
              <Field label="保险公司"><input className="inp" value={form.insurer} onChange={(e) => setForm({ ...form, insurer: e.target.value })} /></Field>
              <Field label="产品名"><input className="inp" value={form.productName} onChange={(e) => setForm({ ...form, productName: e.target.value })} /></Field>
              <Field label="保额"><input type="number" className="inp" value={form.coverageAmount} onChange={(e) => setForm({ ...form, coverageAmount: e.target.value })} /></Field>
              <Field label="保费"><input type="number" className="inp" value={form.premium} onChange={(e) => setForm({ ...form, premium: e.target.value })} /></Field>
              <Field label="保障年限"><input type="number" className="inp" value={form.coverageYears} onChange={(e) => setForm({ ...form, coverageYears: e.target.value })} /></Field>
              <Field label="生效日"><input type="date" className="inp" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} /></Field>
              <Field label="到期日"><input type="date" className="inp" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} /></Field>
              <Field label="说明" full><textarea className="inp" rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
            </div>
            <div className="mt-4 text-right">
              <button className="bg-brand-700 text-white rounded px-4 py-1.5 text-sm" onClick={save}>保存</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function catLabel(c: string) {
  return { life: "人寿", health: "健康", wealth: "财富", pension: "养老", education: "教育", comprehensive: "综合" }[c] || c;
}
function Field({ label, children, full }: { label: string; children: React.ReactNode; full?: boolean }) {
  return (<label className={`block ${full ? "col-span-2" : ""}`}><span className="text-xs text-gray-500">{label}</span>{children}</label>);
}
function Sel({ label, children }: { label: string; children: React.ReactNode }) {
  return (<label className="block"><span className="text-xs text-gray-500">{label}</span>{children}</label>);
}
