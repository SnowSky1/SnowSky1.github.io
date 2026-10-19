/* =============================================================================
   viz-nanogpt.js — 旗舰互动: 喂一个真训练过的微型 GPT, 看它用真实 logits 排序
   依赖 window.NanoGPT (nanogpt.js) + 懒加载的真实权重。
   ========================================================================== */
(function () {
  'use strict';
  const U = window.U, VIZ = window.VIZ;
  const LET = ['A', 'B', 'C'];

  VIZ.register('nanogpt-sort', function (root) {
    let ids = [2, 1, 0, 1, 2, 0]; // CBABCA
    let timer = null, running = false, prediction = null;
    root.innerHTML =
      '<p class="muted" style="font-size:.86rem;margin-bottom:12px">前面的 demo 都是讲解或预置数据。<b>现在来真的</b>：下面是一个我们<b>真训练出来的微型 GPT</b>（3 层 3 头、<b>85,731 个真实参数</b>），任务是把一串 A/B/C 排序。你随便点几个字母，它会用<b>真实的前向传播、真实的 logits</b> 一个 token 一个 token 地把排序结果生成出来——每个 token 都是那几万个真实权重算出来的。</p>' +
      '<div class="demo-controls" style="align-items:center">' +
        '<span style="font-size:.85rem;color:var(--c-text-3)">输入（点字母切换）：</span>' +
        '<div data-input class="tok-stream"></div>' +
        '<button class="btn btn-ghost btn-sm" data-rand>🎲 随机</button>' +
        '<button class="btn btn-primary btn-sm" data-go>先预测，再运行</button>' +
        '<span class="chip" data-badge style="display:none"></span>' +
      '</div>' +
      '<div class="predict-panel" data-predict style="margin-top:14px" aria-live="polite"></div>' +
      '<div data-stage style="margin-top:16px;min-height:60px" aria-live="polite"></div>' +
      '<div data-attn style="margin-top:10px"></div>' +
      '<div class="callout" data-note style="margin-top:14px;display:none"></div>';
    const inputEl = root.querySelector('[data-input]');
    const predictEl = root.querySelector('[data-predict]');
    const stageEl = root.querySelector('[data-stage]');
    const attnEl = root.querySelector('[data-attn]');
    const noteEl = root.querySelector('[data-note]');
    const badgeEl = root.querySelector('[data-badge]');
    const goBtn = root.querySelector('[data-go]');

    function renderPrediction() {
      predictEl.innerHTML = '<span class="muted" style="font-size:.84rem">先猜：模型生成的第一个 token 会是？</span> ';
      LET.forEach(function (letter, i) {
        const b = U.el('button', 'btn btn-ghost btn-sm'); b.textContent = letter;
        b.setAttribute('aria-pressed', prediction === i ? 'true' : 'false');
        if (prediction === i) b.classList.add('active');
        b.addEventListener('click', function () { if (running) return; prediction = i; renderPrediction(); });
        predictEl.appendChild(b);
      });
    }
    function renderInput() {
      inputEl.innerHTML = '';
      ids.forEach(function (v, i) {
        const c = U.el('div', 'tok colored'); c.style.cursor = 'pointer'; c.style.setProperty('--h', v * 110 + 200);
        c.innerHTML = '<span class="txt" style="font-size:1.1rem;font-weight:700">' + LET[v] + '</span>';
        c.title = '点击切换';
        c.addEventListener('click', function () { if (running) return; ids[i] = (ids[i] + 1) % 3; prediction = null; renderInput(); renderPrediction(); });
        inputEl.appendChild(c);
      });
    }
    function bars(probs, pick) {
      const wrap = U.el('div', 'bars'); wrap.style.maxWidth = '320px';
      probs.forEach(function (p, i) {
        const row = U.el('div', 'bar-row' + (i === pick ? ' picked' : ''));
        row.innerHTML = '<div class="blabel">' + LET[i] + (i === pick ? ' ✓' : '') + '</div>' +
          '<div class="bar-track"><div class="bar-fill prob" style="width:' + (p * 100).toFixed(1) + '%"></div></div>' +
          '<div class="bval">' + (p * 100).toFixed(1) + '%</div>';
        wrap.appendChild(row);
      });
      return wrap;
    }
    function showAttn(r) {
      // 真实注意力: 默认 layer 0 head 0, 提供选择
      const cfg = window.NanoGPT.config();
      attnEl.innerHTML = '<details><summary style="cursor:pointer;font-size:.85rem;color:var(--c-accent-text)">看<b>真实注意力</b>（整条序列；因果掩码下每行只能看自己及之前；仅展示末尾 ' + cfg.bs + ' 个位置）</summary><div data-ah style="margin-top:10px"></div></details>';
      const ah = attnEl.querySelector('[data-ah]');
      let L = 0, Hh = 0;
      function draw() {
        const A = r.attn[L][Hh]; const n = A.length;
        let html = '<div class="demo-controls" style="gap:10px"><div class="segmented" data-l>';
        for (let i = 0; i < cfg.nl; i++) html += '<button data-i="' + i + '"' + (i === L ? ' class="active"' : '') + '>层' + (i + 1) + '</button>';
        html += '</div><div class="segmented" data-h>';
        for (let i = 0; i < cfg.nh; i++) html += '<button data-i="' + i + '"' + (i === Hh ? ' class="active"' : '') + '>头' + (i + 1) + '</button>';
        html += '</div></div>';
        // grid
        const seq = r.__ctx;
        html += '<div style="overflow-x:auto"><div style="display:inline-grid;grid-template-columns:auto repeat(' + n + ',26px);gap:3px;align-items:center;margin-top:8px">';
        html += '<div></div>';
        for (let j = 0; j < n; j++) html += '<div style="font-size:.7rem;text-align:center;color:var(--c-text-4)">' + LET[seq[j]] + '</div>';
        for (let i = 0; i < n; i++) {
          html += '<div style="font-size:.7rem;text-align:right;padding-right:4px;color:var(--c-text-3)">' + LET[seq[i]] + (i + 1) + '</div>';
          for (let j = 0; j < n; j++) { const w = A[i][j] || 0; html += '<div class="heat-cell" style="min-width:26px;background:' + U.attnColor(w) + ';color:transparent" title="' + (w).toFixed(2) + '">' + w.toFixed(1) + '</div>'; }
        }
        html += '</div></div><p class="muted" style="font-size:.78rem;margin-top:6px">每行=一个位置在“看”谁（行=query，列=key）。这是<b>真实权重</b>算出的注意力，不是示意。</p>';
        ah.innerHTML = html;
        ah.querySelectorAll('.segmented').forEach(function (group) { group.setAttribute('role', 'group'); });
        ah.querySelectorAll('.segmented button').forEach(function (b) { b.setAttribute('aria-pressed', b.classList.contains('active') ? 'true' : 'false'); });
        ah.querySelectorAll('[data-l] button').forEach(function (b) { b.addEventListener('click', function () { L = +b.dataset.i; draw(); }); });
        ah.querySelectorAll('[data-h] button').forEach(function (b) { b.addEventListener('click', function () { Hh = +b.dataset.i; draw(); }); });
      }
      draw();
    }
    function run() {
      const G = window.NanoGPT;
      if (!G) { stageEl.textContent = '模型引擎未加载。'; return; }
      if (running) return;
      if (prediction === null) { predictEl.classList.add('needs-choice'); predictEl.setAttribute('aria-label', '请先预测第一个 token'); return; }
      predictEl.classList.remove('needs-choice');
      if (timer) { clearTimeout(timer); timer = null; }
      running = true; goBtn.disabled = true;
      const runIds = ids.slice();          // 快照: 动画期间即便改输入也不影响本次
      function finish() { running = false; goBtn.disabled = false; }
      stageEl.textContent = '加载真实模型权重…';
      G.load(function (ok) {
        if (!ok) { stageEl.textContent = '模型权重加载失败（可重试）。'; finish(); return; }
        badgeEl.style.display = ''; badgeEl.textContent = '✓ 真实模型 85,731 参数';
        const res = G.sort(runIds);
        const firstPick = res.steps[0].pick;
        predictEl.innerHTML = '<span class="predict-result ' + (prediction === firstPick ? 'correct' : 'incorrect') + '">' +
          (prediction === firstPick ? '✓ 你猜中了：' : '这次没猜中：') + '你选 <b>' + LET[prediction] + '</b>，模型选 <b>' + LET[firstPick] + '</b>（' + (res.steps[0].probs[firstPick] * 100).toFixed(1) + '%）</span>';
        const target = runIds.slice().sort();
        const correct = JSON.stringify(res.output) === JSON.stringify(target);
        // 动画逐步揭示
        stageEl.innerHTML = '<div style="display:flex;gap:24px;flex-wrap:wrap;align-items:flex-start">' +
          '<div><div style="font-size:.78rem;color:var(--c-text-3);margin-bottom:6px">模型逐步输出：</div><div class="tok-stream" data-out></div></div>' +
          '<div data-step></div></div>';
        const outEl = stageEl.querySelector('[data-out]');
        const stepEl = stageEl.querySelector('[data-step]');
        let i = 0;
        function tick() {
          if (i >= res.steps.length) {
            noteEl.style.display = '';
            noteEl.className = 'callout ' + (correct ? 'tip' : 'warn');
            noteEl.innerHTML = correct
              ? '<span class="lbl">✓ 排对了！</span>它把 <b>' + runIds.map(function (v) { return LET[v]; }).join('') + '</b> 排成了 <b>' + res.output.map(function (v) { return LET[v]; }).join('') + '</b>。这意味着“给 A/B/C 排序”这条规则，已经被<b>压进了那 85,731 个权重里</b>——每个输出 token 都是这些真实权重经一次真实前向算出来的，不是 if-else 写死的。'
              : '<span class="lbl">这次没排全对</span>目标是 <b>' + target.map(function (v) { return LET[v]; }).join('') + '</b>，它输出了 <b>' + res.output.map(function (v) { return LET[v]; }).join('') + '</b>。微型模型本就不完美——但每个 token 同样是真实权重的真实前向算出来的，不是查表。';
            // 真实注意力(取整条序列末尾 bs 个位置的最后一次前向)
            const full = runIds.concat(res.output);
            const bs = window.NanoGPT.config().bs;
            const ctx = full.slice(Math.max(0, full.length - bs));
            const r2 = G.forward(ctx); r2.__ctx = ctx;
            showAttn(r2);
            finish();
            return;
          }
          const st = res.steps[i];
          const chip = U.el('div', 'tok colored'); chip.style.setProperty('--h', st.pick * 110 + 200);
          chip.style.background = 'var(--role-prob)'; chip.style.color = '#fff';
          chip.innerHTML = '<span class="txt" style="font-size:1.1rem;font-weight:700">' + LET[st.pick] + '</span>';
          outEl.appendChild(chip);
          stepEl.innerHTML = '<div style="font-size:.78rem;color:var(--c-text-3);margin-bottom:6px">第 ' + (i + 1) + ' 步 · 下一个 token 的真实概率：</div>';
          stepEl.appendChild(bars(Array.from(st.probs), st.pick));
          i++;
          timer = setTimeout(tick, 650);
        }
        tick();
      });
    }
    root.querySelector('[data-rand]').addEventListener('click', function () { if (running) return; ids = ids.map(function () { return Math.floor(Math.random() * 3); }); prediction = null; renderInput(); renderPrediction(); });
    goBtn.addEventListener('click', run);
    renderInput();
    renderPrediction();
  });
})();
