import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useAuth } from "../store/auth";

export default function Login() {
  const { login } = useAuth();
  const nav = useNavigate();
  const [form, setForm] = useState({ username: "", password: "" });
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setLoading(true);
    try {
      await login(form.username, form.password);
      nav("/");
    } catch (e: any) {
      setErr(e?.response?.data?.error?.message || "登录失败");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex h-full items-center justify-center bg-brand-700">
      <form onSubmit={submit} className="w-80 bg-white p-6 rounded shadow space-y-4">
        <h1 className="text-xl font-bold text-brand-700">财富规划营销系统</h1>
        <p className="text-xs text-gray-400">人寿 · 健康 · 财富规划专家工作台</p>
        {err && <div className="text-sm text-red-600 bg-red-50 p-2 rounded">{err}</div>}
        <input
          className="w-full border rounded px-3 py-2 text-sm"
          placeholder="用户名"
          value={form.username}
          onChange={(e) => setForm({ ...form, username: e.target.value })}
        />
        <input
          className="w-full border rounded px-3 py-2 text-sm"
          type="password"
          placeholder="密码"
          value={form.password}
          onChange={(e) => setForm({ ...form, password: e.target.value })}
        />
        <button className="w-full bg-brand-700 text-white rounded py-2 text-sm disabled:opacity-60" disabled={loading}>
          {loading ? "登录中…" : "登录"}
        </button>
        <div className="text-xs text-right">
          <Link to="/register" className="text-brand-700 hover:underline">注册新账号</Link>
        </div>
        <p className="text-xs text-gray-400">默认管理员：admin / Admin@123（上线请改密）</p>
      </form>
    </div>
  );
}
