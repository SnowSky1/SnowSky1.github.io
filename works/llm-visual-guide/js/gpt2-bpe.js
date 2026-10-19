/* =============================================================================
   gpt2-bpe.js — 纯前端、离线的真实 GPT-2 字节级 BPE 分词器
   数据(词表+合并规则)在 js/gpt2-bpe-data.js (~1.5MB)，按需懒加载。
   用法:
     GPT2BPE.load(function(ok){ ... });        // 注入数据脚本并初始化
     GPT2BPE.encode("Hello world")             // -> [{id, piece, lead}]
   piece 已从字节级还原成可读文本；lead=true 表示该 token 以空格开头。
   ========================================================================== */
(function () {
  'use strict';

  // GPT-2 标准 bytes<->unicode 映射，避免控制字符/空格直接出现
  function bytesToUnicode() {
    const bs = [];
    for (let i = 33; i <= 126; i++) bs.push(i);
    for (let i = 161; i <= 172; i++) bs.push(i);
    for (let i = 174; i <= 255; i++) bs.push(i);
    const cs = bs.slice();
    let n = 0;
    for (let b = 0; b < 256; b++) { if (bs.indexOf(b) === -1) { bs.push(b); cs.push(256 + n); n++; } }
    const enc = {}, dec = {};
    for (let i = 0; i < bs.length; i++) { const ch = String.fromCharCode(cs[i]); enc[bs[i]] = ch; dec[ch] = bs[i]; }
    return { enc: enc, dec: dec };
  }

  // GPT-2 预分词正则（需要 u 标志支持 \p{L} \p{N}）
  let PAT;
  try { PAT = new RegExp("'s|'t|'re|'ve|'m|'ll|'d| ?\\p{L}+| ?\\p{N}+| ?[^\\s\\p{L}\\p{N}]+|\\s+(?!\\S)|\\s+", 'gu'); }
  catch (e) { PAT = /'s|'t|'re|'ve|'m|'ll|'d| ?[A-Za-z]+| ?[0-9]+| ?[^\sA-Za-z0-9]+|\s+/g; }

  let byteEnc = null, byteDec = null, ranks = null, vocab = null, ready = false;
  const cache = new Map();
  const te = new TextEncoder();
  const td = new TextDecoder('utf-8', { fatal: false });

  function buildFromData() {
    if (ready) return true;
    const D = window.GPT2_BPE_DATA;
    if (!D) return false;
    const bu = bytesToUnicode(); byteEnc = bu.enc; byteDec = bu.dec;
    vocab = D.vocab;
    ranks = new Map();
    const lines = D.merges.split('\n');
    let r = 0;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (!line || line.charAt(0) === '#') continue;
      const sp = line.split(' ');
      if (sp.length === 2) ranks.set(sp[0] + ' ' + sp[1], r++);
    }
    ready = true;
    return true;
  }

  function getPairs(word) {
    const pairs = [], seen = new Set();
    for (let i = 0; i < word.length - 1; i++) {
      const k = word[i] + ' ' + word[i + 1];
      if (!seen.has(k)) { seen.add(k); pairs.push([word[i], word[i + 1]]); }
    }
    return pairs;
  }

  function bpe(token) {
    if (cache.has(token)) return cache.get(token);
    let word = token.split('');
    let pairs = getPairs(word);
    if (pairs.length === 0) { cache.set(token, token); return token; }
    while (true) {
      let minRank = Infinity, bigram = null;
      for (let i = 0; i < pairs.length; i++) {
        const rk = ranks.get(pairs[i][0] + ' ' + pairs[i][1]);
        if (rk !== undefined && rk < minRank) { minRank = rk; bigram = pairs[i]; }
      }
      if (bigram === null) break;
      const first = bigram[0], second = bigram[1];
      const newWord = [];
      let i = 0;
      while (i < word.length) {
        let j = word.indexOf(first, i);
        if (j === -1) { for (let k = i; k < word.length; k++) newWord.push(word[k]); break; }
        for (let k = i; k < j; k++) newWord.push(word[k]);
        i = j;
        if (i < word.length - 1 && word[i] === first && word[i + 1] === second) { newWord.push(first + second); i += 2; }
        else { newWord.push(word[i]); i += 1; }
      }
      word = newWord;
      if (word.length === 1) break;
      pairs = getPairs(word);
    }
    const res = word.join(' ');
    cache.set(token, res);
    return res;
  }

  function decodePiece(raw) {
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = byteDec[raw[i]];
    return td.decode(bytes);
  }

  function encode(text) {
    if (!buildFromData()) return null;
    const out = [];
    const matches = text.match(PAT) || [];
    for (let m = 0; m < matches.length; m++) {
      const token = matches[m];
      const bytes = te.encode(token);
      let s = '';
      for (let b = 0; b < bytes.length; b++) s += byteEnc[bytes[b]];
      const pieces = bpe(s).split(' ');
      for (let p = 0; p < pieces.length; p++) {
        const raw = pieces[p];
        const text2 = decodePiece(raw);
        out.push({ id: vocab[raw], piece: text2, lead: text2.charAt(0) === ' ' });
      }
    }
    return out;
  }

  let loading = false; const cbs = [];
  function load(cb) {
    if (ready || (window.GPT2_BPE_DATA && buildFromData())) { cb && cb(true); return; }
    if (cb) cbs.push(cb);
    if (loading) return;
    loading = true;
    const s = document.createElement('script');
    s.src = 'js/gpt2-bpe-data.js';
    s.onload = function () { const ok = buildFromData(); cbs.splice(0).forEach(function (f) { f(ok); }); };
    s.onerror = function () { loading = false; cbs.splice(0).forEach(function (f) { f(false); }); };
    document.head.appendChild(s);
  }

  window.GPT2BPE = { load: load, encode: encode, isReady: function () { return ready; } };
})();
