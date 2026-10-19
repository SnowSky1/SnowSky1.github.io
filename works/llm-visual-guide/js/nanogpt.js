/* =============================================================================
   nanogpt.js — 一个真正训练过的微型 GPT 的纯 JS 前向推理 (无依赖、离线)
   权重在 js/nanogpt-data.js (~340KB float32, 真实训练所得), 按需懒加载。
   任务: A/B/C 排序 (vocab=3, n=6, 3 层 3 头 ne=48, ~85k 参数)。
   当前前向结果通过随包固定数值样例验证；未随包提供原始训练脚本。
   API:
     NanoGPT.load(cb)
     NanoGPT.forward(ids) -> { logits:[pos][V], probs:[pos][V], attn:[layer][head][i][j] }
     NanoGPT.sort(ids6)   -> { steps:[{logits,probs,pick}], output:[...] }
   ========================================================================== */
(function () {
  'use strict';
  let cfg = null, W = null, ready = false, loading = false; const cbs = [];

  function build() {
    if (ready) return true;
    const D = window.NANOGPT; if (!D) return false;
    cfg = D.config; W = {};
    for (const k in D.weights) {
      const w = D.weights[k];
      const bin = atob(w.b64); const n = bin.length / 4;
      const buf = new ArrayBuffer(n * 4); const bytes = new Uint8Array(buf);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      W[k] = { data: new Float32Array(buf), shape: w.shape };
    }
    ready = true; return true;
  }

  // —— 基本算子 (batch=1, 直接对 [seq][dim] 的二维 JS 数组操作) ——
  function linear(x, w, b) { // x:[T][In], w.shape=[In,Out] row-major, b:[Out]
    const In = w.shape[0], Out = w.shape[1], wd = w.data, bd = b ? b.data : null;
    const out = [];
    for (let t = 0; t < x.length; t++) {
      const xi = x[t], row = new Float32Array(Out);
      for (let i = 0; i < In; i++) { const xv = xi[i]; if (xv === 0) continue; const off = i * Out; for (let j = 0; j < Out; j++) row[j] += xv * wd[off + j]; }
      if (bd) for (let j = 0; j < Out; j++) row[j] += bd[j];
      out.push(row);
    }
    return out;
  }
  function layernorm(x, w, b, eps) {
    eps = eps || 1e-5; const D = x[0].length, wd = w.data, bd = b.data, out = [];
    for (let t = 0; t < x.length; t++) {
      const xi = x[t]; let mu = 0; for (let i = 0; i < D; i++) mu += xi[i]; mu /= D;
      let v = 0; for (let i = 0; i < D; i++) { const d = xi[i] - mu; v += d * d; } v /= D;
      const inv = 1 / Math.sqrt(v + eps), row = new Float32Array(D);
      for (let i = 0; i < D; i++) row[i] = (xi[i] - mu) * inv * wd[i] + bd[i];
      out.push(row);
    }
    return out;
  }
  function gelu(x) {
    const c = Math.sqrt(2 / Math.PI), out = [];
    for (let t = 0; t < x.length; t++) { const xi = x[t], row = new Float32Array(xi.length); for (let i = 0; i < xi.length; i++) { const v = xi[i]; row[i] = 0.5 * v * (1 + Math.tanh(c * (v + 0.044715 * v * v * v))); } out.push(row); }
    return out;
  }
  function softmaxRow(a) { let m = -Infinity; for (let i = 0; i < a.length; i++) if (a[i] > m) m = a[i]; let s = 0; const e = new Float32Array(a.length); for (let i = 0; i < a.length; i++) { e[i] = Math.exp(a[i] - m); s += e[i]; } for (let i = 0; i < a.length; i++) e[i] /= s; return e; }

  function validateIds(ids) {
    if (!Array.isArray(ids) || !ids.length) throw new TypeError('ids 必须是非空数组');
    if (!cfg && !build()) throw new Error('模型权重尚未加载');
    if (ids.length > cfg.bs) throw new RangeError('序列长度超过模型上下文窗口 ' + cfg.bs);
    for (let i = 0; i < ids.length; i++) {
      if (!Number.isInteger(ids[i]) || ids[i] < 0 || ids[i] >= cfg.V) throw new RangeError('非法 token id: ' + ids[i]);
    }
  }

  function cloneRows(x) { return x.map(function (row) { return new Float32Array(row); }); }

  function forward(ids, options) {
    if (!build()) return null;
    validateIds(ids);
    const wantTrace = !!(options && options.trace);
    const ne = cfg.ne, nh = cfg.nh, hd = ne / nh, Tt = ids.length, V = cfg.V;
    const wte = W['wte'].data, wpe = W['wpe'].data;
    let h = [], tokenEmbedding = [], positionEmbedding = [];
    for (let t = 0; t < Tt; t++) {
      const row = new Float32Array(ne), te = new Float32Array(ne), pe = new Float32Array(ne);
      for (let i = 0; i < ne; i++) { te[i] = wte[ids[t] * ne + i]; pe[i] = wpe[t * ne + i]; row[i] = te[i] + pe[i]; }
      h.push(row); if (wantTrace) { tokenEmbedding.push(te); positionEmbedding.push(pe); }
    }
    const trace = wantTrace ? { tokenIds: ids.slice(), tokenEmbedding: tokenEmbedding, positionEmbedding: positionEmbedding, resid0: cloneRows(h), layers: [] } : null;
    const attnAll = [];
    for (let l = 0; l < cfg.nl; l++) {
      const p = 'b' + l + '.';
      const residBefore = wantTrace ? cloneRows(h) : null;
      const a = layernorm(h, W[p + 'ln1.w'], W[p + 'ln1.b']);
      const qkv = linear(a, W[p + 'qkv.w'], W[p + 'qkv.b']); // [T][3ne]
      const layerAttn = [];
      const yheads = []; for (let t = 0; t < Tt; t++) yheads.push(new Float32Array(ne));
      for (let hh = 0; hh < nh; hh++) {
        const headAttn = [];
        for (let i = 0; i < Tt; i++) {
          const scores = new Float32Array(i + 1);
          for (let j = 0; j <= i; j++) { let s = 0; for (let d = 0; d < hd; d++) s += qkv[i][hh * hd + d] * qkv[j][ne + hh * hd + d]; scores[j] = s / Math.sqrt(hd); }
          const att = softmaxRow(scores);
          const full = new Float32Array(Tt); for (let j = 0; j <= i; j++) full[j] = att[j]; headAttn.push(full);
          for (let d = 0; d < hd; d++) { let acc = 0; for (let j = 0; j <= i; j++) acc += att[j] * qkv[j][2 * ne + hh * hd + d]; yheads[i][hh * hd + d] = acc; }
        }
        layerAttn.push(headAttn);
      }
      attnAll.push(layerAttn);
      const proj = linear(yheads, W[p + 'proj.w'], W[p + 'proj.b']);
      for (let t = 0; t < Tt; t++) for (let i = 0; i < ne; i++) h[t][i] += proj[t][i];
      const residPostAttn = wantTrace ? cloneRows(h) : null;
      const a2 = layernorm(h, W[p + 'ln2.w'], W[p + 'ln2.b']);
      const f1 = gelu(linear(a2, W[p + 'fc.w'], W[p + 'fc.b']));
      const f2 = linear(f1, W[p + 'fcp.w'], W[p + 'fcp.b']);
      for (let t = 0; t < Tt; t++) for (let i = 0; i < ne; i++) h[t][i] += f2[t][i];
      if (wantTrace) trace.layers.push({
        residBefore: residBefore, ln1: cloneRows(a), qkv: cloneRows(qkv),
        attnOut: cloneRows(proj), residPostAttn: residPostAttn,
        ln2: cloneRows(a2), mlpHidden: cloneRows(f1), mlpOut: cloneRows(f2), residPostMlp: cloneRows(h)
      });
    }
    h = layernorm(h, W['lnf.w'], W['lnf.b']);
    if (wantTrace) trace.finalNorm = cloneRows(h);
    const logits = linear(h, W['head.w'], W['head.b']);
    const probs = logits.map(softmaxRow);
    const result = { logits: logits, probs: probs, attn: attnAll };
    if (wantTrace) result.trace = trace;
    return result;
  }

  function sort(ids) {
    if (!build()) return null;
    if (!Array.isArray(ids) || !ids.length) throw new TypeError('ids 必须是非空数组');
    for (let i = 0; i < ids.length; i++) if (!Number.isInteger(ids[i]) || ids[i] < 0 || ids[i] >= cfg.V) throw new RangeError('非法 token id: ' + ids[i]);
    const n = ids.length, bs = cfg.bs; const seq = ids.slice(); const steps = [];
    for (let s = 0; s < n; s++) {
      const ctx = seq.length > bs ? seq.slice(seq.length - bs) : seq;
      const r = forward(ctx);
      const last = r.probs[ctx.length - 1];
      let pick = 0; for (let i = 1; i < last.length; i++) if (last[i] > last[pick]) pick = i;
      steps.push({ probs: last, pick: pick, logits: r.logits[ctx.length - 1] });
      seq.push(pick);
    }
    return { steps: steps, output: seq.slice(n) };
  }

  function load(cb) {
    if (ready || (window.NANOGPT && build())) { cb && cb(true); return; }
    if (cb) cbs.push(cb);
    if (loading) return; loading = true;
    const s = document.createElement('script'); s.src = 'js/nanogpt-data.js';
    s.onload = function () { loading = false; const ok = build(); cbs.splice(0).forEach(function (f) { f(ok); }); };
    s.onerror = function () { loading = false; s.remove && s.remove(); cbs.splice(0).forEach(function (f) { f(false); }); };
    document.head.appendChild(s);
  }
  window.NanoGPT = { load: load, forward: forward, sort: sort, isReady: function () { return ready; }, config: function () { return cfg; } };
})();
