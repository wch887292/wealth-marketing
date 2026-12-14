import jsPDF from "jspdf";
import html2canvas from "html2canvas";
import type { Plan } from "../types";

const CAT_LABEL: Record<string, string> = {
  life: "人寿", health: "健康", wealth: "财富", pension: "养老", education: "教育", comprehensive: "综合",
};

// 防注入转义（数据自查，仍做防御）
function esc(s: unknown): string {
  return String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c] as string));
}

// 将方案列表渲染为临时 DOM → html2canvas 截图 → jsPDF 多页导出（中文可靠）
export async function exportPlansPdf(list: Plan[]): Promise<void> {
  const now = new Date().toLocaleString("zh-CN");
  const rows = list
    .map(
      (p) => `<tr>
        <td style="border:1px solid #ccc;padding:6px">${esc(p.title)}</td>
        <td style="border:1px solid #ccc;padding:6px">${CAT_LABEL[p.category] || esc(p.category)}</td>
        <td style="border:1px solid #ccc;padding:6px">${esc(p.client_name || p.client_id)}</td>
        <td style="border:1px solid #ccc;padding:6px;text-align:right">${p.coverage_amount != null ? p.coverage_amount.toLocaleString() : "—"}</td>
        <td style="border:1px solid #ccc;padding:6px;text-align:right">${p.premium != null ? p.premium.toLocaleString() : "—"}</td>
        <td style="border:1px solid #ccc;padding:6px">${esc(p.insurer || "—")}</td>
        <td style="border:1px solid #ccc;padding:6px;text-align:center">${p.coverage_years != null ? p.coverage_years : "—"}</td>
        <td style="border:1px solid #ccc;padding:6px">${esc(p.start_date || "—")}</td>
        <td style="border:1px solid #ccc;padding:6px">${esc(p.end_date || "—")}</td>
      </tr>`
    )
    .join("");

  const el = document.createElement("div");
  el.style.cssText =
    "position:fixed;left:-9999px;top:0;width:1100px;padding:32px;background:#fff;color:#111;font-family:'PingFang SC','Microsoft YaHei',sans-serif;";
  el.innerHTML = `
    <h2 style="font-size:20px;margin:0 0 6px">规划方案汇总报告</h2>
    <div style="font-size:12px;color:#666;margin-bottom:16px">
      导出时间：${now}<br/>虹启智 · 虹启智研发中心
    </div>
    <table style="width:100%;border-collapse:collapse;font-size:12px">
      <thead><tr style="background:#2563eb;color:#fff">
        <th style="border:1px solid #ccc;padding:6px">标题</th><th style="border:1px solid #ccc;padding:6px">类别</th>
        <th style="border:1px solid #ccc;padding:6px">客户</th><th style="border:1px solid #ccc;padding:6px">保额(元)</th>
        <th style="border:1px solid #ccc;padding:6px">保费(元)</th><th style="border:1px solid #ccc;padding:6px">保险公司</th>
        <th style="border:1px solid #ccc;padding:6px">保障年限</th><th style="border:1px solid #ccc;padding:6px">生效日</th>
        <th style="border:1px solid #ccc;padding:6px">到期日</th>
      </tr></thead>
      <tbody>${rows || '<tr><td colspan="9" style="border:1px solid #ccc;padding:8px;text-align:center;color:#999">暂无方案数据</td></tr>'}</tbody>
    </table>`;
  document.body.appendChild(el);

  try {
    const canvas = await html2canvas(el, { scale: 2, backgroundColor: "#ffffff" });
    const img = canvas.toDataURL("image/png");
    const pdf = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
    const pw = pdf.internal.pageSize.getWidth();
    const ph = pdf.internal.pageSize.getHeight();
    const imgW = pw;
    const imgH = (canvas.height * imgW) / canvas.width;

    if (imgH <= ph) {
      pdf.addImage(img, "PNG", 0, 0, imgW, imgH);
    } else {
      let y = 0;
      let remaining = imgH;
      while (remaining > 0) {
        pdf.addImage(img, "PNG", 0, y, imgW, imgH);
        remaining -= ph;
        y -= ph;
        if (remaining > 0) pdf.addPage();
      }
    }
    pdf.save(`规划方案汇总_${new Date().toISOString().slice(0, 10)}.pdf`);
  } finally {
    document.body.removeChild(el);
  }
}
