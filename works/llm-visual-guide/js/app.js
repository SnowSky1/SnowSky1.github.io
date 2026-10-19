/* =============================================================================
   app.js — 页面交互框架 (与具体内容解耦)
   - 阅读进度条
   - 毛玻璃导航 scroll-spy (高亮当前章节)
   - 滚动淡入 (IntersectionObserver)
   - 主题切换 (auto / light / dark, 持久化)
   - 移动端菜单 / 回到顶部 FAB
   - 可视化懒加载注册表 (window.VIZ.register / 自动在进入视口时初始化)
   ========================================================================== */
(function () {
  'use strict';

  /* ---------- 可视化懒加载注册表 ----------
     viz.js 通过 VIZ.register('name', fn) 注册初始化函数;
     HTML 中 <div data-viz="name"> 进入视口时自动调用 fn(el)。一次性。 */
  const registry = {};
  const VIZ = {
    register(name, fn) {
      registry[name] = fn;
      // 兜底初始化: 仅对"确实在/接近视口"的元素, 其余交给 IntersectionObserver 懒加载
      // (否则脚本在 body 末尾、所有 demo 都在其前 => 全部立即初始化, 懒加载形同虚设、还会把大数据立刻拉下来)
      document.querySelectorAll('[data-viz="' + name + '"]').forEach(function (el) {
        var r = el.getBoundingClientRect();
        if (r.top < (window.innerHeight || 0) + 200 && r.bottom > -200) tryInit(el);
      });
    },
    init(el) { tryInit(el); }
  };
  window.VIZ = VIZ;

  function tryInit(el) {
    if (el.__vizDone) return;
    const name = el.getAttribute('data-viz');
    const fn = registry[name];
    if (typeof fn !== 'function') return;
    el.__vizDone = true;
    try { fn(el); }
    catch (e) {
      el.__vizDone = false;
      console.error('[VIZ] 初始化失败:', name, e);
    }
  }

  function onReady(fn) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn);
    else fn();
  }

  onReady(function () {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    /* ---------- 阅读进度条 ---------- */
    const progress = document.querySelector('.progress-bar');
    function updateProgress() {
      const h = document.documentElement;
      const max = h.scrollHeight - h.clientHeight;
      const pct = max > 0 ? (h.scrollTop / max) * 100 : 0;
      if (progress) progress.style.width = pct.toFixed(2) + '%';
    }

    /* ---------- 滚动淡入 ---------- */
    const revealEls = Array.from(document.querySelectorAll('.reveal'));
    if (prefersReduced || !('IntersectionObserver' in window)) {
      revealEls.forEach(function (el) { el.classList.add('in'); });
    } else {
      const ro = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (en.isIntersecting) { en.target.classList.add('in'); ro.unobserve(en.target); }
        });
      }, { threshold: 0.12, rootMargin: '0px 0px -8% 0px' });
      revealEls.forEach(function (el) { ro.observe(el); });
    }

    /* ---------- 可视化懒加载观察 ---------- */
    const vizEls = Array.from(document.querySelectorAll('[data-viz]'));
    if (!('IntersectionObserver' in window)) {
      vizEls.forEach(tryInit);
    } else {
      const vo = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (en.isIntersecting) { tryInit(en.target); vo.unobserve(en.target); }
        });
      }, { threshold: 0.05, rootMargin: '120px 0px 120px 0px' });
      vizEls.forEach(function (el) { vo.observe(el); });
    }

    /* ---------- scroll-spy 导航高亮 ---------- */
    const sections = Array.from(document.querySelectorAll('section[id]'));
    const navLinks = Array.from(document.querySelectorAll('.nav-links a[href^="#"]'));
    const linkById = {};
    navLinks.forEach(function (a) { linkById[a.getAttribute('href').slice(1)] = a; });
    function spy() {
      const y = window.scrollY + (parseInt(getComputedStyle(document.documentElement).getPropertyValue('--nav-h')) || 52) + 40;
      let current = sections.length ? sections[0].id : null;
      for (let i = 0; i < sections.length; i++) {
        if (sections[i].offsetTop <= y) current = sections[i].id;
      }
      navLinks.forEach(function (a) { a.classList.remove('active'); });
      if (current && linkById[current]) linkById[current].classList.add('active');
    }

    /* ---------- 回到顶部 FAB ---------- */
    const fab = document.querySelector('.toc-fab');
    function fabToggle() {
      if (!fab) return;
      if (window.scrollY > window.innerHeight * 1.2) fab.classList.add('show');
      else fab.classList.remove('show');
    }
    if (fab) fab.addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: prefersReduced ? 'auto' : 'smooth' });
    });

    /* ---------- 统一滚动监听 (节流) ---------- */
    let ticking = false;
    function onScroll() {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(function () {
        updateProgress(); spy(); fabToggle();
        ticking = false;
      });
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    onScroll();

    /* ---------- 主题切换 (auto → light → dark 循环) ---------- */
    const THEME_KEY = 'llm-guide-theme';
    const themeBtn = document.querySelector('[data-theme-toggle]');
    function applyTheme(mode) {
      if (mode === 'light' || mode === 'dark') document.documentElement.setAttribute('data-theme', mode);
      else document.documentElement.removeAttribute('data-theme'); // auto = 跟随系统
      if (themeBtn) {
        const icon = themeBtn.querySelector('.ti');
        const label = mode === 'light' ? '浅色' : mode === 'dark' ? '深色' : '自动';
        if (icon) icon.textContent = mode === 'light' ? '☀︎' : mode === 'dark' ? '☾' : '◐';
        themeBtn.setAttribute('title', '主题：' + label + '（点击切换）');
        themeBtn.setAttribute('aria-label', '主题：' + label);
      }
    }
    let theme = 'auto';
    try { theme = localStorage.getItem(THEME_KEY) || 'auto'; } catch (e) {}
    applyTheme(theme);
    if (themeBtn) themeBtn.addEventListener('click', function () {
      theme = theme === 'auto' ? 'light' : theme === 'light' ? 'dark' : 'auto';
      try { localStorage.setItem(THEME_KEY, theme); } catch (e) {}
      var de = document.documentElement; de.classList.add('theming'); applyTheme(theme);
      requestAnimationFrame(function () { requestAnimationFrame(function () { de.classList.remove('theming'); }); });
    });

    /* ---------- 移动端菜单 ---------- */
    const navToggle = document.querySelector('.nav-toggle');
    const navMenu = document.querySelector('.nav-links');
    if (navToggle && navMenu) {
      navToggle.addEventListener('click', function () {
        navMenu.classList.toggle('open');
      });
      navMenu.addEventListener('click', function (e) {
        if (e.target.tagName === 'A') navMenu.classList.remove('open');
      });
    }
  });

  /* ---------- 通用小工具 (供 viz.js 复用) ---------- */
  window.U = {
    el(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; },
    clamp(x, a, b) { return Math.max(a, Math.min(b, x)); },
    fmt(x, d) { d = d == null ? 2 : d; return Number(x).toFixed(d); },
    softmax(arr, T) {
      T = T || 1;
      const m = Math.max.apply(null, arr);
      const ex = arr.map(function (v) { return Math.exp((v - m) / T); });
      const s = ex.reduce(function (a, b) { return a + b; }, 0);
      return ex.map(function (v) { return v / s; });
    },
    dot(a, b) { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; },
    norm(a) { return Math.sqrt(this.dot(a, a)); },
    cosine(a, b) { const n = this.norm(a) * this.norm(b); return n === 0 ? 0 : this.dot(a, b) / n; },
    // 通用色阶插值: stops = [[pos,[r,g,b]], ...], t∈[0,1]
    ramp(t, stops) {
      t = this.clamp(t, 0, 1);
      for (var i = 1; i < stops.length; i++) {
        if (t <= stops[i][0]) {
          var a = stops[i - 1], b = stops[i], f = (t - a[0]) / ((b[0] - a[0]) || 1);
          return 'rgb(' + Math.round(a[1][0] + (b[1][0] - a[1][0]) * f) + ',' +
                          Math.round(a[1][1] + (b[1][1] - a[1][1]) * f) + ',' +
                          Math.round(a[1][2] + (b[1][2] - a[1][2]) * f) + ')';
        }
      }
      var L = stops[stops.length - 1][1];
      return 'rgb(' + L[0] + ',' + L[1] + ',' + L[2] + ')';
    },
    // 感知均匀色阶 (近似 magma): 暗紫→洋红→橙→浅黄 (序列数据, 如重要度)
    _magma: [[0,[20,14,40]],[0.25,[88,24,116]],[0.5,[183,55,121]],[0.75,[251,136,97]],[1,[252,253,191]]],
    // 暖色相 (注意力): 淡琥珀→琥珀→深橙红
    _warm: [[0,[255,238,210]],[0.5,[255,168,64]],[1,[214,55,40]]],
    // 发散色阶 (-1..1): 冷蓝—近白—暖红 (有符号数据, 如位置编码)
    _div: [[0,[26,79,139]],[0.5,[244,244,247]],[1,[176,42,55]]],
    heat(t) { return this.ramp(t, this._magma); },
    heatDiverge(t) { return this.ramp((this.clamp(t, -1, 1) + 1) / 2, this._div); },
    // 0..1 -> 注意力色 (暖色相渐变 + 透明度双编码: 低值淡、高值深, 文字对比逻辑不变)
    attnColor(t) {
      t = this.clamp(t, 0, 1);
      var c = this.ramp(t, this._warm);
      return c.replace('rgb(', 'rgba(').replace(')', ',' + (0.16 + 0.84 * t).toFixed(3) + ')');
    }
  };
})();
