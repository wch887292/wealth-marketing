import { useEffect, useState } from "react";
import { leadApi } from "../api";
import type { LeadActivity } from "../types";

const TYPE_LABEL: Record<string, string> = {
  note: "备注", call: "电话", meeting: "面谈", email: "邮件",
  wechat: "微信", status_change: "状态变更", task: "任务",
};

export default function FollowUpTimeline({ leadId, onClose }: { leadId: number; onClose: () => void }) {
  const [list, setList] = useState<LeadActivity[]>([]);
  const [form, setForm] = useState({ type: "note", content: "", nextAction: "", remindAt: "" });
  const [loading, setLoading] = useState(false);

  async function load() {
    try {
      const r = await leadApi.activities(leadId);
      setList(r.list);
    } catch {
      setList([]);
    }
  }
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [leadId]);

  async function add() {
    if (!form.content.trim()) { alert("请填写跟进内容"); return; }
    setLoading(true);
    try {
      await leadApi.addActivity(leadId, {
        type: form.type,
        content: form.content,
        nextAction: form.nextAction || undefined,
        remindAt: form.remindAt ? form.remindAt.replace("T", " ") : undefined,
      });
      setForm({ type: "note", content: "", nextAction: "", remindAt: "" });
      await load();
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 bg-black/30 flex items-center justify-center z-50" onClick={onClose}>
      <div className="bg-white rounded shadow-lg p-5 w-[640px] max-w-[94vw] max-h-[88vh] overflow-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex justify-between items-center mb-3">
          <h2 className="font-bold">线索 #{leadId} · 跟进时间线</h2>
          <button className="text-gray-400 hover:text-black" onClick={onClose}>✕</button>
        </div>

        <div className="border rounded p-3 mb-4 bg-gray-50 space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <select className="inp" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
              {Object.entries(TYPE_LABEL).filter(([k]) => k !== "status_change").map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
            <input type="datetime-local" className="inp" value={form.remindAt} onChange={(e) => setForm({ ...form, remindAt: e.target.value })} />
          </div>
          <textarea className="inp" rows={2} placeholder="跟进内容*" value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} />
          <input className="inp" placeholder="下一步动作（可选）" value={form.nextAction} onChange={(e) => setForm({ ...form, nextAction: e.target.value })} />
          <div className="text-right">
            <button className="bg-brand-700 text-white rounded px-4 py-1.5 text-sm disabled:opacity-50" disabled={loading} onClick={add}>添加跟进</button>
          </div>
        </div>

        <div className="space-y-3">
          {list.length === 0 && <div className="text-gray-400 text-sm text-center py-4">暂无跟进记录</div>}
          {list.map((a) => (
            <div key={a.id} className="flex gap-3">
              <div className="flex flex-col items-center">
                <div className="w-2.5 h-2.5 rounded-full bg-brand-700 mt-1.5" />
                <div className="w-px flex-1 bg-gray-200" />
              </div>
              <div className="flex-1 pb-3">
                <div className="flex items-center gap-2 text-sm">
                  <span className="font-medium">{TYPE_LABEL[a.type] || a.type}</span>
                  <span className="text-gray-400">{a.advisor_name}</span>
                  <span className="text-gray-400 ml-auto">{a.created_at}</span>
                </div>
                {a.content && <div className="text-sm text-gray-700 mt-0.5 whitespace-pre-wrap">{a.content}</div>}
                {a.next_action && <div className="text-xs text-brand-700 mt-0.5">下一步：{a.next_action}</div>}
                {a.remind_at && <div className="text-xs text-amber-600 mt-0.5">提醒：{a.remind_at}</div>}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
