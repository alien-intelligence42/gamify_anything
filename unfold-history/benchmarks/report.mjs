import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const escape = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const safePath = (p) => typeof p === 'string' && !/^(?:[a-z]+:|\/|\\)/i.test(p) && !p.split(/[\\/]/).includes('..');
const round = (v) => typeof v === 'number' ? Math.round(v * 100) / 100 : v;

export async function writeReport(report, outDir) {
  await writeFile(join(outDir, 'report.json'), JSON.stringify(report, null, 2));
  const counts = {};
  for (const c of report.cases) counts[c.status] = (counts[c.status] || 0) + 1;
  const cases = report.cases.map((c) => {
    const metrics = Object.entries(c.metrics || {}).filter(([, v]) => typeof v !== 'object').map(([k, v]) => `<span><b>${escape(k)}</b> ${escape(round(v))}</span>`).join('');
    const links = (c.evidence || []).filter(safePath).map((path) => `<a href="${escape(path)}">${escape(path)}</a>`).join(' ');
    const description = typeof c.details === 'object' ? JSON.stringify(c.details) : (c.details || c.error || '');
    return `<tr><td><strong>${escape(c.id)}</strong></td><td><span class="badge ${escape(c.status)}">${escape(c.status)}</span></td><td>${escape(description)}<div class="metrics">${metrics}</div><div class="evidence">${links}</div></td></tr>`;
  }).join('');
  const captures = (report.visual?.captures || []).map((c) => {
    const entries = ['actual', 'baseline', 'diff', 'path', 'screenshot'].flatMap((k) => typeof c[k] === 'string' && safePath(c[k]) ? [[k, c[k]]] : []);
    return `<article><h3>${escape(c.id || c.name)}</h3><p>${escape(c.status)} ${escape(c.details || c.reason || '')}</p><div class="pictures">${entries.map(([label, path]) => `<figure><a href="${escape(path)}"><img src="${escape(path)}" loading="lazy" alt="${escape(label)}"></a><figcaption>${escape(label)}</figcaption></figure>`).join('')}</div></article>`;
  }).join('');
  const perf = report.cases.filter((c) => c.id.startsWith('performance.') && c.metrics?.worstP95FrameMs).map((c) => `<div class="plot-row"><span>${escape(c.id.replace('performance.', ''))}</span><div class="plot-track"><i style="width:${Math.min(100, c.metrics.worstP95FrameMs / 100 * 100)}%"></i></div><b>${round(c.metrics.worstP95FrameMs)} ms</b></div>`).join('');
  const review = report.visual?.manualReview;
  const html = `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>鸿门 · 项目评测</title><style>
    :root{color-scheme:dark;font-family:system-ui,-apple-system,sans-serif;background:#10151b;color:#e2e9ef}body{max-width:1200px;margin:0 auto;padding:36px 24px 80px}h1{font-size:32px;margin-bottom:12px}h2{margin-top:40px;font-size:22px}p{line-height:1.7;color:#aebdca}a{color:#91c9ff;overflow-wrap:anywhere}code{color:#cad7e2}table{width:100%;border-collapse:collapse;font-size:14px}th,td{text-align:left;padding:15px 12px;border-bottom:1px solid #2a3540;vertical-align:top}th{color:#b3c3d2}.badge{display:inline-block;border-radius:4px;padding:4px 8px;background:#283744;white-space:nowrap}.pass{background:#183e30;color:#a0e5bc}.fail{background:#522d30;color:#ffbfc4}.warn,.review,.needs-baseline,.incomparable,.updated{background:#483d24;color:#f5d99a}.metrics{display:flex;gap:8px 16px;flex-wrap:wrap;font-size:12px;margin-top:10px;color:#a8bdce}.metrics b{font-weight:400;color:#7e96aa}.evidence{margin-top:10px;font-size:12px}.evidence a{margin-right:12px}.counts{display:flex;gap:10px;flex-wrap:wrap;margin:24px 0}.pictures{display:flex;gap:12px;flex-wrap:wrap}figure{flex:1 1 300px;margin:0}img{width:100%;border:1px solid #303b47}figcaption{color:#91a6b8;padding:8px 0}article{margin:28px 0}.notice{border-left:3px solid #bba274;padding:10px 18px;background:#1e2329}pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#171f28;padding:18px;font-size:13px;line-height:1.6}.plot-row{display:grid;grid-template-columns:210px 1fr 90px;gap:16px;align-items:center;margin:12px 0;font-size:14px}.plot-track{height:14px;background:#26323e}.plot-track i{display:block;height:100%;background:#83b5cf}@media(max-width:650px){body{padding:20px 12px}th,td{padding:10px 6px}td:first-child{overflow-wrap:anywhere}.plot-row{grid-template-columns:1fr 1fr 75px;gap:8px}}
    </style><h1>鸿门 · 项目评测</h1><p>运行 ${escape(report.runId)} · 版本 <code>${escape(report.source.commit)}</code>${report.source.dirty ? ' · 含未提交修改' : ''}<br>构建 SHA-256 <code>${escape(report.source.bundleSha256)}</code></p>
    <div class="notice">玩法通过代表这些操作路径成立。性能取决于记录的设备与浏览器。像素差异只用于发现画面变化；人物真实度、动作可信度和戏剧效果仍需人工验收。未建立或不兼容的视觉基线不会被标成通过。</div>
    <div class="counts">${Object.entries(counts).map(([status, count]) => `<span class="badge ${escape(status)}">${escape(status)} ${count}</span>`).join('')}</div>
    ${review ? `<p>画面人工验收：<span class="badge ${escape(review.status)}">${escape(review.status)}</span> · 自动检查结果与艺术验收分别记录。</p>` : ''}
    <p><a href="report.json">完整 JSON</a> · 浏览器 ${escape(report.environment.browser || 'not used')} · ${escape(report.environment.platform)} ${escape(report.environment.arch)}</p>
    <h2>评测结果</h2><table><thead><tr><th>场景</th><th>结果</th><th>测量与证据</th></tr></thead><tbody>${cases}</tbody></table>
    ${perf ? `<h2>重复运行中最差的 p95 帧间隔</h2><p>条形刻度为 0–100ms；数值包含浏览器帧调度，不是 GPU 执行耗时。各轮原始帧样本见 JSON。</p>${perf}` : ''}
    ${captures ? `<h2>固定镜头与差异</h2><p>这些是确定性摆场截图；实际通关证据在 gameplay 场景中单独保存。</p>${captures}` : ''}
    ${review ? `<h2>人工画面验收</h2><p>${escape(review.instructions)}</p><p><a href="${escape(review.path)}">验收表 JSON</a> · ${escape(review.status)}${review.reviewer ? ` · ${escape(review.reviewer)} · ${escape(review.reviewedAt)}` : ''}</p><table><thead><tr><th>检查项</th><th>状态</th><th>要求与观察</th></tr></thead><tbody>${(review.criteria || []).map((item) => `<tr><td>${escape(item.id)}</td><td><span class="badge ${escape(item.status)}">${escape(item.status)}</span></td><td>${escape(item.requirement)}${item.notes ? `<p>${escape(item.notes)}</p>` : ''}<div class="evidence">${(item.evidencePaths || []).filter(safePath).map((p) => `<a href="${escape(p)}">${escape(p)}</a>`).join(' ')}</div></td></tr>`).join('')}</tbody></table>` : ''}
    <h2>运行条件</h2><pre>${escape(JSON.stringify({ environment: report.environment, options: report.options, budgets: report.budgets }, null, 2))}</pre></html>`;
  await writeFile(join(outDir, 'report.html'), html);
}
