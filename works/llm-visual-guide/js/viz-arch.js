/* =============================================================================
   viz-arch.js — 完整架构走查 (从输入一步步走到输出)
   1. gpt-arch       GPT 仅解码器架构逐阶段走查 (可切 GPT-2 small / XL / GPT-3 档位)
   2. deepseek-arch  DeepSeek-V3 架构逐阶段走查 (MLA + MoE 整合进真实 61 层, 可高亮"与标准 Transformer 的不同")
   依赖: window.U, window.VIZ ; 复用 .pipeline / .pipe-stage 样式
   ========================================================================== */
(function () {
  'use strict';
  const U = window.U, VIZ = window.VIZ;

  function buildStages(cont, stages, opts) {
    opts = opts || {};
    cont.innerHTML = '';
    stages.forEach(function (s, idx) {
      const el = U.el('div', 'pipe-stage');
      if (opts.highlightDiff && s.diff) { el.style.borderColor = 'var(--c-accent)'; el.style.boxShadow = 'var(--sh-glow)'; }
      if (opts.highlightDiff && s.diff === false) el.style.opacity = '0.45';
      const pnumStyle = s.role ? ' style="background:' + s.role + '22;border:1.5px solid ' + s.role + '"' : '';
      el.innerHTML = '<div class="pnum"' + pnumStyle + '>' + s.i + '</div>' +
        '<div style="min-width:0"><div class="ptitle">' + (idx + 1) + '. ' + s.t +
        (s.tag ? ' <span class="chip" style="background:' + s.role + '22;color:' + s.role + ';font-size:.66rem">' + s.tag + '</span>' : '') + '</div>' +
        '<div class="pdesc mono" style="color:var(--c-accent-text);white-space:normal">' + s.sh + '</div>' +
        '<div class="pdetail">' + s.dd + '</div></div>';
      el.addEventListener('click', function () {
        const was = el.classList.contains('active');
        cont.querySelectorAll('.pipe-stage').forEach(function (x) { x.classList.remove('active'); });
        if (!was) el.classList.add('active');
      });
      cont.appendChild(el);
      if (idx < stages.length - 1) cont.appendChild(U.el('div', 'pipe-connector'));
    });
  }

  /* ============================ GPT 架构走查 ============================ */
  VIZ.register('gpt-arch', function (root) {
    const M = {
      small: { name: 'GPT-2 small', d: 768, L: 12, H: 12, ffn: 3072, vocab: 50257, ctx: 1024, params: '124M' },
      xl: { name: 'GPT-2 XL', d: 1600, L: 48, H: 25, ffn: 6400, vocab: 50257, ctx: 1024, params: '1.5B' },
      gpt3: { name: 'GPT-3', d: 12288, L: 96, H: 96, ffn: 49152, vocab: 50257, ctx: 2048, params: '175B' }
    };
    let cur = 'small';
    function stages(m) {
      return [
        { i: '📝', t: '输入 prompt', sh: '「今天 天气 真」', dd: 'GPT 是<b>仅解码器、自回归</b>模型：永远只根据左边已经有的词，去预测下一个词。' },
        { i: '✂️', t: 'BPE 分词 → token id', sh: '[今天, 天气, 真] → [101, 234, 567]', dd: '用 BPE 把文字切成 token，查出整数 id。GPT 词表约 <b>' + m.vocab.toLocaleString() + '</b> 个 token。' },
        { i: '🔢', t: '词嵌入 wte（查表）', sh: '→ [3, ' + m.d + ']', dd: '每个 id 在词嵌入表 wte 里查出一个 <b>' + m.d + '</b> 维向量。' },
        { i: '➕', t: '位置嵌入 wpe（学习式）', sh: '[3, ' + m.d + ']（形状不变）', role: 'var(--role-pos)', tag: 'GPT 特色', dd: 'GPT 用<b>可学习的位置嵌入</b>（不是正弦！）：位置 0/1/2 各查一个 ' + m.d + ' 维向量，<b>加到</b>词嵌入上。这就是进入解码器的输入。' },
        { i: '🧱', t: '× ' + m.L + ' 个解码器块', sh: '每块: LN → 因果自注意力(' + m.H + '头) → +残差 → LN → FFN(' + m.d + '→' + m.ffn + '→' + m.d + ', GELU) → +残差', role: 'var(--role-query)', tag: '主体', dd: '堆 <b>' + m.L + '</b> 个相同的块。注意力带<b>因果掩码</b>（位置 i 只能看 ≤ i，看不到右边），这正是"自回归"的硬件保证。FFN 用 <b>GELU</b> 激活。形状始终 [3, ' + m.d + ']。' },
        { i: '⚖️', t: '最终 LayerNorm', sh: '[3, ' + m.d + ']', dd: '对最后一层输出做一次归一化。' },
        { i: '🔄', t: '反嵌入 → logits', sh: '[3, ' + m.d + '] → [3, ' + m.vocab.toLocaleString() + ']', role: 'var(--role-logit)', tag: 'GPT 特色', dd: 'GPT 让<b>反嵌入矩阵与词嵌入 wte 共享同一套权重（weight tying）</b>，省下一大块参数。每个位置得到 ' + m.vocab.toLocaleString() + ' 个候选词的分数。' },
        { i: '🎲', t: '取最后位置 → softmax → 采样', sh: '[' + m.vocab.toLocaleString() + '] → 概率 → 下一个词', dd: '只取<b>最后一个位置</b>的 logits（它综合了全部上文），softmax 成概率，按温度/Top-k/Top-p 采样，选出下一个词，如「好」。' },
        { i: '↩️', t: '接回输入，自回归循环', sh: '「今天 天气 真 好」→ 回到第 3 步', dd: '把「好」拼到序列末尾，回到第 3 步再跑一遍，一个词一个词地生成，直到产生"结束"信号。（配合 KV 缓存，每步只为新词算。）' }
      ];
    }
    root.innerHTML =
      '<p class="muted" style="font-size:.86rem;margin-bottom:12px">GPT 的架构 = 仅解码器的 Transformer 堆栈 + 自回归循环。下面把一个 prompt 从输入<b>一步步走到下一个词</b>，并标出 GPT 区别于原版 Transformer 的几处<b>具体选择</b>。点任意阶段看细节，切换档位看真实尺寸。</p>' +
      '<div class="demo-controls"><div class="segmented" data-model>' +
        '<button data-m="small" class="active">GPT-2 small (124M)</button>' +
        '<button data-m="xl">GPT-2 XL (1.5B)</button>' +
        '<button data-m="gpt3">GPT-3 (175B)</button>' +
      '</div></div>' +
      '<div class="pipeline" data-stages></div>' +
      '<div class="callout reveal" data-foot style="margin-top:14px"></div>';
    const cont = root.querySelector('[data-stages]');
    const foot = root.querySelector('[data-foot]');
    function render() {
      const m = M[cur];
      buildStages(cont, stages(m));
      foot.innerHTML = '<span class="lbl">' + m.name + ' 真实档位</span>' +
        'd_model=<b>' + m.d + '</b> · 层数=<b>' + m.L + '</b> · 注意力头=<b>' + m.H + '</b>（每头 ' + (m.d / m.H) + ' 维）· FFN 中间维=<b>' + m.ffn + '</b> · 词表=<b>' + m.vocab.toLocaleString() + '</b> · 上下文=<b>' + m.ctx + '</b> · 参数≈<b>' + m.params + '</b>。' +
        '<br><span class="muted" style="font-size:.82rem">从 small 到 GPT-3：架构一模一样，只是把这些数字放大——这就是"规模化"。</span>';
    }
    root.querySelectorAll('[data-model] button').forEach(function (b) {
      b.addEventListener('click', function () { root.querySelectorAll('[data-model] button').forEach(function (x) { x.classList.remove('active'); }); b.classList.add('active'); cur = b.dataset.m; render(); });
    });
    render();
  });

  /* ============================ DeepSeek-V3 架构走查 ============================ */
  VIZ.register('deepseek-arch', function (root) {
    let highlight = false;
    const stages = [
      { i: '📝', t: '输入 → 分词 → token id', sh: '与 GPT 相同的起点', diff: false, dd: '同样先把文字切成 token、查出 id。起点和所有 decoder-only 模型一样。' },
      { i: '🔢', t: '词嵌入', sh: '→ [seq, 7168]', diff: false, dd: '每个 id 查出一个 d_model=<b>7168</b> 维向量，进入 61 层堆栈。' },
      { i: '🧊', t: '第 1~3 层：稠密层', sh: 'RMSNorm → MLA → +残差 → RMSNorm → 稠密FFN → +残差', diff: true, role: 'var(--c-text-3)', tag: '×3', dd: '最底 <b>3 层用标准稠密 FFN</b>（不是 MoE）。原因：MoE 在最底层训练不稳定，先用稠密层"热身"。注意归一化已换成更简的 <b>RMSNorm</b>（只除均方根，不减均值）。' },
      { i: '🗜️', t: 'MLA 多头潜在注意力', sh: 'KV 压成 d_c=512 的潜向量再缓存', diff: true, role: 'var(--role-query)', tag: '省显存', dd: '每层注意力都用 <b>MLA</b>：把 Key/Value 低秩压成一个 512 维潜向量来缓存，用时再上投影还原。相比标准多头注意力，KV 缓存省约 <b>93%</b>——长上下文的关键。（解耦 RoPE 单独保留 64 维携带位置。）' },
      { i: '🧠', t: '第 4~61 层：MoE 层', sh: 'RMSNorm → MLA → +残差 → RMSNorm → MoE前馈 → +残差', diff: true, role: 'var(--role-expert)', tag: '×58', dd: '其余 <b>58 层</b>把前馈换成 <b>MoE</b>：路由器给 <b>256 个路由专家</b>打分，每个 token 只激活分数最高的 <b>top-8</b> 个 + <b>1 个共享专家</b>，加权合并。' },
      { i: '⚖️', t: '激活账本', sh: '总参数 671B，每 token 只激活 ~37B (≈5.5%)', diff: true, role: 'var(--role-expert)', dd: '这一层每个 token 只用 9/257 个专家。所以 DeepSeek-V3 <b>总参数 671B</b>（知识容量）、但<b>每 token 激活仅 37B</b>（实际算力）——规模与算力解耦。' },
      { i: '🎯', t: '（训练时）MTP 多 token 预测', sh: '主干预测第 t+1 个，附加模块再预测 t+2', diff: true, role: 'var(--role-value)', tag: '训练', dd: '训练时除预测下一个 token，再额外预测 1 个更远的 token，训练信号更密、逼模型提前规划。推理时可丢弃，或用于"投机解码"加速。' },
      { i: '🔄', t: '最终 RMSNorm → 反嵌入 → logits', sh: '[seq, 7168] → [seq, 词表]', diff: false, dd: '和标准流程一样：归一化后投影回词表维，得到 logits。' },
      { i: '🎲', t: 'softmax → 采样 → 自回归循环', sh: '下一个 token → 接回 → 重复', diff: false, dd: '采样出下一个 token，接回输入循环生成。这部分与 GPT 完全相同。' }
    ];
    root.innerHTML =
      '<p class="muted" style="font-size:.86rem;margin-bottom:12px">DeepSeek-V3 还是 decoder-only Transformer 的骨架，但在<b>每一层</b>把两个零件换掉了：注意力→<b>MLA</b>、前馈→<b>MoE</b>，归一化→<b>RMSNorm</b>。下面把一个 token 在 <b>61 层</b>里从输入走到输出，看这些改动装在哪。</p>' +
      '<div class="demo-controls"><label class="chip" style="cursor:pointer;gap:8px"><input type="checkbox" data-hl> 只高亮"与标准 Transformer 不同"的地方</label></div>' +
      '<div class="pipeline" data-stages></div>' +
      '<div class="callout key reveal" style="margin-top:14px"><span class="lbl">和标准 Transformer 比，DeepSeek 换了 4 个零件</span>' +
      '① 多头注意力 → <b>MLA</b>（压 KV、省显存）；② 稠密前馈 → <b>MoE</b>（大参数、小激活）；③ LayerNorm → <b>RMSNorm</b>（更简更快）；④ 训练加 <b>MTP</b> + <b>FP8</b> 混合精度。' +
      '<br><span class="muted" style="font-size:.82rem">真实档位：671B 总 / 37B 激活 · 61 层（3 稠密 + 58 MoE）· MLA 压缩维 d_c=512 · MoE 1 共享+256 路由 top-8 · 预训练 14.8 万亿 token、约 278.8 万 H800 GPU 时。</span></div>';
    const cont = root.querySelector('[data-stages]');
    function render() { buildStages(cont, stages, { highlightDiff: highlight }); }
    root.querySelector('[data-hl]').addEventListener('change', function (e) { highlight = e.target.checked; render(); });
    render();
  });

  /* ============================ 经典 RAG 流程 ============================ */
  VIZ.register('rag-pipeline', function (root) {
    const idx = 'var(--role-pos)', on = 'var(--role-value)';
    const stages = [
      { i: '📄', t: '准备知识库', sh: 'PDF / 网页 / 内部文档…', role: idx, tag: '离线·建库一次', dd: '把你想让模型“查得到”的资料收集起来——产品手册、论文、公司 wiki、个人笔记都行。' },
      { i: '✂️', t: '切块 Chunking', sh: '长文档 → 许多小段（每段约 200–500 字，可重叠）', role: idx, tag: '离线', dd: '文档太长塞不进上下文，也不利于精准检索，所以切成小块。块之间重叠几十字，是为了避免把一句话从中间切断。' },
      { i: '🔢', t: '嵌入 Embedding', sh: '每个块 → 一个向量（如 1024 维）', role: idx, tag: '离线', dd: '用<b>嵌入模型</b>（第一程学的词向量的“整句版”）把每个块编码成一个向量，让“语义相近”变成“向量相近”。' },
      { i: '🗄️', t: '存入向量数据库', sh: '(块, 向量) → FAISS / Milvus，建索引', role: idx, tag: '离线', dd: '把所有 (块, 向量) 存进向量库并建好索引，之后能毫秒级做“最近邻搜索”。建库到此结束，平时只查不改。' },
      { i: '❓', t: '用户提问', sh: 'query：「我们的退货政策是几天？」', role: on, tag: '在线·每次提问', dd: '真正回答问题时，在线阶段开始。' },
      { i: '🔢', t: '查询嵌入', sh: 'query → 向量（用同一个嵌入模型！）', role: on, tag: '在线', dd: '关键：必须用<b>和建库时同一个</b>嵌入模型，否则两边向量不在同一个空间里，没法比。' },
      { i: '🔍', t: '向量检索 Top-k', sh: '在库里找余弦最相似的 k 个块', role: on, tag: '在线', dd: '用余弦相似度/内积，从几十万个块里挑出最相关的 k 个（如 k=3~5）。这正是下面“动手检索”演示在做的事。' },
      { i: '🎚️', t: '（可选）重排 Rerank', sh: '用更强的交叉编码器对候选精排', role: on, tag: '在线·可选', dd: '向量检索快但粗。可再用一个更准（但更慢）的重排模型，对这 k 个候选逐一细看与 query 的相关性，留下最相关的几条。' },
      { i: '🧩', t: '拼装 Prompt', sh: '指令 + 检索到的块（上下文）+ 原问题', role: on, tag: '在线', dd: '把检索到的块作为“参考资料”塞进提示模板，例如：<i>“根据以下资料回答问题。资料：{块1}{块2}… 问题：{query}”</i>。' },
      { i: '🤖', t: 'LLM 生成答案', sh: '基于检索内容作答（可附引用）', role: on, tag: '在线', dd: '把这段增强后的 prompt 喂给大模型，它<b>基于检索到的资料</b>生成答案——这一步具体怎么走，见下面“Transformer 怎么输入输出”。' }
    ];
    root.innerHTML = '<p class="muted" style="font-size:.86rem;margin-bottom:6px">经典 RAG 分两段：<b style="color:var(--role-pos)">离线建库</b>（做一次）和 <b style="color:var(--role-value)">在线提问</b>（每次问都走一遍）。点任意阶段看细节。</p>' +
      '<div class="legend" style="margin:8px 0 14px"><span class="item"><span class="sw" style="background:var(--role-pos)"></span>离线建库</span><span class="item"><span class="sw" style="background:var(--role-value)"></span>在线提问</span></div>' +
      '<div class="pipeline" data-stages></div>';
    buildStages(root.querySelector('[data-stages]'), stages, {});
  });

  /* ============================ RAG 时 Transformer 的输入输出 ============================ */
  VIZ.register('rag-io', function (root) {
    const stages = [
      { i: '🧩', t: '增强后的输入', sh: '[指令] + [检索块1][检索块2]… + [用户问题]', role: 'var(--role-value)', tag: 'RAG 只改这里', dd: 'RAG 唯一动手的地方：把检索到的资料<b>拼进输入</b>。对模型来说，这只是一段更长的普通文本。' },
      { i: '✂️', t: '分词', sh: '整段（含检索内容）一起 → token 序列', dd: '检索块和问题被<b>一视同仁</b>地切成 token——模型并不知道哪些来自检索、哪些是问题，它们都只是上下文里的 token。' },
      { i: '🔢', t: '嵌入 + 位置编码', sh: '→ [seq, d]', dd: '和平时完全一样：查词嵌入、加位置编码。检索块也走这一步。' },
      { i: '🧱', t: 'N 层 Transformer（关键一步）', sh: '自注意力让“答案 token”直接读取“检索块 token”', role: 'var(--role-query)', tag: '模型在这里“读”资料', dd: '这就是模型“阅读”资料的方式：生成答案的每个位置，通过<b>自注意力</b>去看前面检索块里的内容，把相关信息融进来。因果掩码保证答案能看到前面的检索块。<b>架构一个零件都没变。</b>' },
      { i: '📊', t: 'logits → 采样', sh: '逐 token 生成答案', dd: '和标准自回归生成一样：每步算 logits、采样下一个词，再回看（包括检索块）。' },
      { i: '💬', t: '输出：有据可依的答案', sh: 'grounded answer（可附引用）', role: 'var(--role-value)', dd: '答案“长”在检索到的资料上，而不是凭参数记忆瞎编——这就是 RAG 能降低幻觉、用上私有/最新数据的原因。' }
    ];
    root.innerHTML = '<p class="muted" style="font-size:.86rem;margin-bottom:14px">一句话：<b>RAG 不改架构、不改一个权重，只改“输入”</b>。它把检索到的资料塞进上下文，剩下的就是你在第二、四程已经学过的标准前向 + 自回归生成。下面看这段“增强输入”怎么走完 Transformer。</p><div class="pipeline" data-stages></div>';
    buildStages(root.querySelector('[data-stages]'), stages, {});
  });

})();
