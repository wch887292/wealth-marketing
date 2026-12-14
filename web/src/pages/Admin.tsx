import { useEffect, useState } from "react";
import { adminApi } from "../api";
import type { User } from "../types";

const ROLES = ["admin", "advisor", "client_manager"];

export default function Admin() {
  const [users, setUsers] = useState<User[]>([]);
  const [audit, setAudit] = useState<unknown[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({ username: "", password: "", realName: "", role: "advisor" });

  async function loadUsers() { const r = await adminApi.users(); setUsers(r.list); }
  async function loadAudit() { const r = await adminApi.audit({ pageSize: 30 }); setAudit(r.list); }
  useEffect(() => { loadUsers(); loadAudit(); /* eslint-disable-next-line */ }, []);

  async function save() {
    await adminApi.createUser(form);
    setShowModal(false);
    setForm({ username: "", password: "", realName: "", role: "advisor" });
    loadUsers();
  }
  async function toggle(u: User) {
    await adminApi.updateUser(u.id, { status: u.status === "active" ? "disabled" : "active" });
    loadUsers();
  }
  async function changeRole(u: User, role: string) {
    await adminApi.updateUser(u.id, { role });
    loadUsers();
  }

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center justify-between mb-2">
          <h1 className="text-2xl font-bold">用户管理</h1>
          <button className="bg-brand-700 text-white rounded px-3 py-1.5 text-sm" onClick={() => setShowModal(true)}>新建用户</button>
        </div>
        <div className="bg-white rounded shadow overflow-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-gray-500"><tr>
              <th className="text-left p-2">用户名</th><th className="text-left p-2">姓名</th><th className="text-left p-2">角色</th>
              <th className="text-left p-2">状态</th><th className="text-left p-2">操作</th>
            </tr></thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className="border-t">
                  <td className="p-2">{u.username}</td><td className="p-2">{u.realName}</td>
                  <td className="p-2">
                    <select className="border rounded px-2 py-1 text-xs" value={u.role} onChange={(e) => changeRole(u, e.target.value)}>
                      {ROLES.map((r) => <option key={r} value={r}>{roleLabel(r)}</option>)}
                    </select>
                  </td>
                  <td className="p-2">{u.status === "active" ? "启用" : "禁用"}</td>
                  <td className="p-2">
                    <button className="text-brand-700 hover:underline" onClick={() => toggle(u)}>{u.status === "active" ? "禁用" : "启用"}</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div>
        <h2 className="text-xl font-bold mb-2">审计日志</h2>
        <div className="bg-white rounded shadow overflow-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-gray-500"><tr>
              <th className="text-left p-2">时间</th><th className="text-left p-2">用户</th><th className="text-left p-2">操作</th><th className="text-left p-2">资源</th><th className="text-left p-2">明细</th>
            </tr></thead>
            <tbody>
              {(audit as any[]).map((a, i) => (
                <tr key={i} className="border-t">
                  <td className="p-2">{a.created_at}</td><td className="p-2">{a.username || "—"}</td>
                  <td className="p-2">{a.action}</td><td className="p-2">{a.resource || "—"}</td><td className="p-2">{a.detail || "—"}</td>
                </tr>
              ))}
              {audit.length === 0 && <tr><td colSpan={5} className="p-4 text-center text-gray-400">暂无日志</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      {showModal && (
        <div className="fixed inset-0 bg-black/30 flex items-center justify-center z-50" onClick={() => setShowModal(false)}>
          <div className="bg-white rounded shadow-lg p-5 w-[440px] max-w-[92vw]" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-3"><h2 className="font-bold">新建用户</h2><button className="text-gray-400 hover:text-black" onClick={() => setShowModal(false)}>✕</button></div>
            <div className="space-y-3">
              <input className="inp" placeholder="用户名" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} />
              <input className="inp" type="password" placeholder="密码（至少8位）" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
              <input className="inp" placeholder="真实姓名" value={form.realName} onChange={(e) => setForm({ ...form, realName: e.target.value })} />
              <select className="inp" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                {ROLES.map((r) => <option key={r} value={r}>{roleLabel(r)}</option>)}
              </select>
            </div>
            <div className="mt-4 text-right"><button className="bg-brand-700 text-white rounded px-4 py-1.5 text-sm" onClick={save}>创建</button></div>
          </div>
        </div>
      )}
    </div>
  );
}

function roleLabel(r: string) {
  return r === "admin" ? "系统管理员" : r === "advisor" ? "规划顾问" : "客户经理";
}
