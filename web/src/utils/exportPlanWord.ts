import type { Plan } from "../types";

const CAT_LABEL: Record<string, string> = {
  life: "人寿", health: "健康", wealth: "财富", pension: "养老", education: "教育", comprehensive: "综合",
};

// 防注入转义（防御性）
function esc(s: unknown): string {
  return String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c] as string));
}

// Word 兼容 HTML 导出（.doc）：中文可靠、无需新增依赖，Word/WPS 均可直接打开
export function exportPlansWord(list: Plan[]): void {
  const now = new Date().toLocaleString("zh-CN");
  const rows = list
    .map(
      (p, i) => `<tr>
        <td style="border:1px solid #999;padding:5px;text-align:center">${i + 1}</td>
        <td style="border:1px solid #999;padding:5px">${esc(p.title)}</td>
        <td style="border:1px solid #999;padding:5px">${CAT_LABEL[p.category] || esc(p.category)}</td>
        <td style="border:1px solid #999;padding:5px">${esc(p.client_name || p.client_id)}</td>
        <td style="border:1px solid #999;padding:5px;text-align:right">${p.coverage_amount != null ? p.coverage_amount.toLocaleString() : "—"}</td>
        <td style="border:1px solid #999;padding:5px;text-align:right">${p.premium != null ? p.premium.toLocaleString() : "—"}</td>
        <td style="border:1px solid #999;padding:5px">${esc(p.insurer || "—")}</td>
        <td style="border:1px solid #999;padding:5px">${esc(p.product_name || "—")}</td>
        <td style="border:1px solid #999;padding:5px;text-align:center">${p.coverage_years != null ? p.coverage_years : "—"}</td>
        <td style="border:1px solid #999;padding:5px">${esc(p.start_date || "—")}</td>
        <td style="border:1px solid #999;padding:5px">${esc(p.end_date || "—")}</td>
      </tr>`
    )
    .join("");

  const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="utf-8" />
<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom></w:WordDocument></xml><![endif]-->
<style>
  body { font-family: "微软雅黑", "Microsoft YaHei", sans-serif; font-size: 11pt; }
  h2 { font-size: 16pt; margin: 0 0 4pt; }
</style>
</head>
<body>
  <h2>规划方案汇总报告</h2>
  <p style="font-size:9pt;color:#666;margin:0 0 4pt">
    导出时间：${esc(now)}<br/>
    虹启智 · 虹启智研发中心<br/>
    负责人：吴赐虹
  </p>
  <table style="width:100%;border-collapse:collapse;font-size:9.5pt">
    <thead><tr style="background:#2563eb;color:#fff">
      <th style="border:1px solid #999;padding:5px">序号</th>
      <th style="border:1px solid #999;padding:5px">标题</th>
      <th style="border:1px solid #999;padding:5px">类别</th>
      <th style="border:1px solid #999;padding:5px">客户</th>
      <th style="border:1px solid #999;padding:5px">保额(元)</th>
      <th style="border:1px solid #999;padding:5px">保费(元)</th>
      <th style="border:1px solid #999;padding:5px">保险公司</th>
      <th style="border:1px solid #999;padding:5px">产品名</th>
      <th style="border:1px solid #999;padding:5px">保障年限</th>
      <th style="border:1px solid #999;padding:5px">生效日</th>
      <th style="border:1px solid #999;padding:5px">到期日</th>
    </tr></thead>
    <tbody>${rows || '<tr><td colspan="11" style="border:1px solid #999;padding:8px;text-align:center;color:#999">暂无方案数据</td></tr>'}</tbody>
  </table>
  <p style="font-size:8.5pt;color:#999;margin-top:8pt">本报告仅为内部营销辅助展示，不构成销售承诺；客户敏感信息请按最小必要原则使用。</p>
</body></html>`;

  // \ufeff BOM 保证 Word 正确识别 UTF-8
  const blob = new Blob(["\ufeff", html], { type: "application/msword;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `规划方案汇总_${new Date().toISOString().slice(0, 10)}.doc`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
