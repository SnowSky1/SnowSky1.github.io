/* =============================================================================
   real-embed.js — 离线真实词向量引擎 (GloVe wiki-gigaword 50d, int8 量化)
   数据在 js/glove-data.js (~224KB)，按需懒加载。
   API:
     RealEmbed.load(cb)                  // 注入数据并初始化
     RealEmbed.has(word) / vec(word)
     RealEmbed.cosine(a,b)               // 向量余弦
     RealEmbed.nearest(qVec,k,exclude)   // 真实最近邻 [{word,sim}]
     RealEmbed.analogy(a,b,c,k,exclude)  // a-b+c 的最近邻
     RealEmbed.pca2d(idxList)            // 现场 PCA→2D [{word,x,y}]
   ========================================================================== */
(function () {
  'use strict';
  let words = null, w2i = null, M = null, dims = 0, ready = false, loading = false;
  const cbs = [];

  function build() {
    if (ready) return true;
    const D = window.GLOVE_DATA;
    if (!D) return false;
    dims = D.dims; words = D.words; w2i = {};
    for (let i = 0; i < words.length; i++) w2i[words[i]] = i;
    const bin = atob(D.vecs), n = bin.length;
    M = new Float32Array(n);
    const s = D.scale;
    for (let i = 0; i < n; i++) { const b = bin.charCodeAt(i); M[i] = ((b << 24) >> 24) * s; }
    ready = true; return true;
  }
  function row(i) { return M.subarray(i * dims, (i + 1) * dims); }
  function vec(w) { const i = w2i[w]; return i === undefined ? null : row(i); }
  function dot(a, b) { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; }
  function norm(a) { return Math.sqrt(dot(a, a)); }
  function cosine(a, b) { const n = norm(a) * norm(b); return n ? dot(a, b) / n : 0; }

  function nearest(q, k, exclude) {
    exclude = exclude || {};
    const qn = norm(q) || 1, out = [];
    for (let i = 0; i < words.length; i++) {
      if (exclude[words[i]]) continue;
      const v = row(i); const c = dot(q, v) / (qn * (norm(v) || 1));
      out.push([i, c]);
    }
    out.sort(function (a, b) { return b[1] - a[1]; });
    return out.slice(0, k || 6).map(function (x) { return { word: words[x[0]], sim: x[1] }; });
  }
  function analogy(a, b, c, k, exclude) {
    const A = vec(a), B = vec(b), C = vec(c);
    if (!A || !B || !C) return null;
    const r = new Float32Array(dims);
    for (let i = 0; i < dims; i++) r[i] = A[i] - B[i] + C[i];
    const ex = Object.assign({}, exclude); ex[a] = ex[b] = ex[c] = 1;
    return { result: r, neighbors: nearest(r, k || 5, ex) };
  }

  // 现场 PCA: 协方差 + 幂迭代取前 2 主成分 (dims=50, trivial)
  function pca2d(idxList) {
    const n = idxList.length;
    const mean = new Float32Array(dims);
    const C = [];
    for (let t = 0; t < n; t++) { const v = row(idxList[t]); for (let d = 0; d < dims; d++) mean[d] += v[d]; }
    for (let d = 0; d < dims; d++) mean[d] /= n;
    for (let t = 0; t < n; t++) { const v = row(idxList[t]); const c = new Float32Array(dims); for (let d = 0; d < dims; d++) c[d] = v[d] - mean[d]; C.push(c); }
    const cov = new Float32Array(dims * dims);
    for (let t = 0; t < n; t++) { const c = C[t]; for (let a = 0; a < dims; a++) { const ca = c[a]; if (!ca) continue; const off = a * dims; for (let b = 0; b < dims; b++) cov[off + b] += ca * c[b]; } }
    function mv(x) { const y = new Float32Array(dims); for (let a = 0; a < dims; a++) { let s = 0; const off = a * dims; for (let b = 0; b < dims; b++) s += cov[off + b] * x[b]; y[a] = s; } return y; }
    function power(deflate) {
      let v = new Float32Array(dims);
      for (let i = 0; i < dims; i++) v[i] = Math.sin(i * 1.7 + 0.5) * 0.3 + 0.1;
      for (let it = 0; it < 60; it++) {
        let y = mv(v);
        if (deflate) { const d = dot(deflate, y); for (let i = 0; i < dims; i++) y[i] -= d * deflate[i]; }
        const nr = norm(y) || 1; for (let i = 0; i < dims; i++) v[i] = y[i] / nr;
      }
      return v;
    }
    const pc1 = power(null), pc2 = power(pc1);
    return idxList.map(function (idx, t) {
      const c = C[t];
      return { word: words[idx], x: dot(c, pc1), y: dot(c, pc2) };
    });
  }

  // PCA over an explicit array of vectors (e.g. include the a-b+c result). Returns [{x,y}]
  function pca2dVecs(vecs) {
    const n = vecs.length;
    const mean = new Float32Array(dims);
    for (let t = 0; t < n; t++) for (let d = 0; d < dims; d++) mean[d] += vecs[t][d];
    for (let d = 0; d < dims; d++) mean[d] /= n;
    const C = [];
    for (let t = 0; t < n; t++) { const c = new Float32Array(dims); for (let d = 0; d < dims; d++) c[d] = vecs[t][d] - mean[d]; C.push(c); }
    const cov = new Float32Array(dims * dims);
    for (let t = 0; t < n; t++) { const c = C[t]; for (let a = 0; a < dims; a++) { const ca = c[a]; if (!ca) continue; const off = a * dims; for (let b = 0; b < dims; b++) cov[off + b] += ca * c[b]; } }
    function mv(x) { const y = new Float32Array(dims); for (let a = 0; a < dims; a++) { let s = 0; const off = a * dims; for (let b = 0; b < dims; b++) s += cov[off + b] * x[b]; y[a] = s; } return y; }
    function power(deflate) {
      let v = new Float32Array(dims);
      for (let i = 0; i < dims; i++) v[i] = Math.sin(i * 1.7 + 0.5) * 0.3 + 0.1;
      for (let it = 0; it < 60; it++) { let y = mv(v); if (deflate) { const d = dot(deflate, y); for (let i = 0; i < dims; i++) y[i] -= d * deflate[i]; } const nr = norm(y) || 1; for (let i = 0; i < dims; i++) v[i] = y[i] / nr; }
      return v;
    }
    const pc1 = power(null), pc2 = power(pc1);
    return C.map(function (c) { return { x: dot(c, pc1), y: dot(c, pc2) }; });
  }

  function load(cb) {
    if (ready || (window.GLOVE_DATA && build())) { cb && cb(true); return; }
    if (cb) cbs.push(cb);
    if (loading) return; loading = true;
    const s = document.createElement('script');
    s.src = 'js/glove-data.js';
    s.onload = function () { const ok = build(); cbs.splice(0).forEach(function (f) { f(ok); }); };
    s.onerror = function () { loading = false; cbs.splice(0).forEach(function (f) { f(false); }); };
    document.head.appendChild(s);
  }

  window.RealEmbed = {
    load: load, isReady: function () { return ready; },
    has: function (w) { return !!w2i && w2i[w] !== undefined; },
    vec: vec, cosine: cosine, nearest: nearest, analogy: analogy, pca2d: pca2d, pca2dVecs: pca2dVecs,
    combine: function (a, b, c) { const A = vec(a), B = vec(b), C = vec(c); if (!A || !B || !C) return null; const r = new Float32Array(dims); for (let i = 0; i < dims; i++) r[i] = A[i] - B[i] + C[i]; return r; },
    dim: function () { return dims; },
    idx: function (w) { return w2i ? w2i[w] : undefined; },
    words: function () { return words; }
  };
})();
