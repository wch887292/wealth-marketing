import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { authApi } from "../api";

export default function Register() {
  const nav = useNavigate();
  const [form, setForm] = useState({ username: "", password: "", realName: "" });
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setLoading(true);
    try {
      await authApi.register(form);
      nav("/login");
    } catch (e: any) {
      setErr(e?.response?.data?.error?.message || "注册失败");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex h-full items-center justify-center bg-brand-700">
      <form onSubmit={submit} className="w-80 bg-white p-6 rounded shadow space-y-4">
        <h1 className="text-xl font-bold text-brand-700">注册账号</h1>
        {err && <div className="text-sm text-red-600 bg-red-50 p-2 rounded">{err}</div>}
        <input className="w-full border rounded px-3 py-2 text-sm" placeholder="用户名（3-32位字母数字下划线）" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} />
        <input className="w-full border rounded px-3 py-2 text-sm" type="password" placeholder="密码（至少8位）" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
        <input className="w-full border rounded px-3 py-2 text-sm" placeholder="真实姓名" value={form.realName} onChange={(e) => setForm({ ...form, realName: e.target.value })} />
        <button className="w-full bg-brand-700 text-white rounded py-2 text-sm disabled:opacity-60" disabled={loading}>
          {loading ? "提交中…" : "注册"}
        </button>
        <div className="text-xs text-right">
          <Link to="/login" className="text-brand-700 hover:underline">返回登录</Link>
        </div>
      </form>
    </div>
  );
}
