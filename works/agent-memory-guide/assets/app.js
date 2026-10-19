/* =====================================================================
   AI Agent 记忆系统 · 全景指南 — 公共脚本
   注入导航(顶栏 + 侧栏)、主题切换、移动抽屉、滚动入场、复制按钮、
   滚动进度条、页内 TOC 高亮、对比表/项目卡筛选。纯前端,可 file:// 打开。
   ===================================================================== */
(function () {
  "use strict";

  /* ---------- 图标(lucide 线性风格) ---------- */
  var I = {
    home:    '<path d="M3 9.5 12 3l9 6.5"/><path d="M5 9.5V21h14V9.5"/>',
    brain:   '<path d="M9.5 4A2.5 2.5 0 0 0 7 6.5 2.5 2.5 0 0 0 5.5 9a2.5 2.5 0 0 0 .5 4.5A2.5 2.5 0 0 0 9.5 20a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2Z"/><path d="M14.5 4A2.5 2.5 0 0 1 17 6.5 2.5 2.5 0 0 1 18.5 9a2.5 2.5 0 0 1-.5 4.5A2.5 2.5 0 0 1 14.5 20a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z"/>',
    package: '<path d="M21 8 12 3 3 8v8l9 5 9-5Z"/><path d="m3 8 9 5 9-5"/><path d="M12 13v8"/>',
    scale:   '<path d="M12 3v18"/><path d="M7 7h10"/><path d="M7 7 4 14a3 3 0 0 0 6 0Z"/><path d="M17 7l-3 7a3 3 0 0 0 6 0Z"/><path d="M8 21h8"/>',
    trending:'<path d="M3 17l6-6 4 4 7-7"/><path d="M17 8h4v4"/>',
    layers:  '<path d="M12 3 3 8l9 5 9-5-9-5Z"/><path d="m3 13 9 5 9-5"/>',
    database:'<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v6a8 3 0 0 0 16 0V5"/><path d="M4 11v6a8 3 0 0 0 16 0v-6"/>',
    network: '<circle cx="12" cy="5" r="2.5"/><circle cx="5" cy="19" r="2.5"/><circle cx="19" cy="19" r="2.5"/><path d="M12 7.5 6.6 16.8M12 7.5l5.4 9.3M7.5 19h9"/>',
    git:     '<circle cx="6" cy="6" r="2.5"/><circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="8" r="2.5"/><path d="M6 8.5v7"/><path d="M18 10.5c0 4-6 1.5-6 6"/>',
    compass: '<circle cx="12" cy="12" r="9"/><path d="m15.6 8.4-2.1 5.1-5.1 2.1 2.1-5.1z" fill="currentColor" stroke="none"/>',
    sparkles:'<path d="M12 3l1.7 4.8L18.5 9l-4.8 1.2L12 15l-1.7-4.8L5.5 9l4.8-1.2z"/><path d="M19 13.5l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z"/>',
    clock:   '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    shield:  '<path d="M12 3l7 3v6c0 4-3 7-7 9-4-2-7-5-7-9V6z"/>',
    refresh: '<path d="M3 12a9 9 0 0 1 15-6.7L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-15 6.7L3 16"/><path d="M3 21v-5h5"/>',
    search:  '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    eye:     '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
    lock:    '<rect x="4" y="11" width="16" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    flask:   '<path d="M9 3h6"/><path d="M10 3v6l-5.2 9A2 2 0 0 0 6.6 21h10.8a2 2 0 0 0 1.8-3l-5.2-9V3"/><path d="M7.5 15h9"/>',
    zap:     '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
    coins:   '<circle cx="8" cy="8" r="5"/><path d="M16 8.4a5 5 0 1 1 0 9.6"/><path d="M7 18.5a5 5 0 0 0 5-5"/>',
    book:    '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z"/>',
    bulb:    '<path d="M9 18h6"/><path d="M10 21h4"/><path d="M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.3 1 2.5h6c0-1.2.3-1.8 1-2.5A6 6 0 0 0 12 3Z"/>',
    users:   '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    cpu:     '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3"/>',
    tag:     '<path d="M3 12V5a2 2 0 0 1 2-2h7l9 9-9 9z"/><circle cx="7.5" cy="7.5" r="1.5" fill="currentColor" stroke="none"/>',
    star:    '<path d="M12 3l2.7 5.5 6 .9-4.3 4.2 1 6L12 17.8 6.6 19.6l1-6L3.3 9.4l6-.9z" fill="currentColor" stroke="none"/>',
    target:  '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none"/>',
    sun:     '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon:    '<path d="M21 12.8A9 9 0 1 1 11.2 3 7 7 0 0 0 21 12.8Z"/>',
    menu:    '<path d="M3 6h18M3 12h18M3 18h18"/>',
    copy:    '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2"/>',
    check:   '<path d="m20 6-11 11-5-5"/>',
    arrow:   '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>',
    chevron: '<path d="m9 6 6 6-6 6"/>',
    github:  '<path d="M9 19c-4 1.5-4-2-6-2m12 4v-3.4c0-1 .1-1.4-.5-2 2.8-.3 5.5-1.4 5.5-6a4.6 4.6 0 0 0-1.3-3.2 4.3 4.3 0 0 0-.1-3.2s-1-.3-3.4 1.3a11.6 11.6 0 0 0-6 0C6.3 2.7 5.3 3 5.3 3a4.3 4.3 0 0 0-.1 3.2A4.6 4.6 0 0 0 3.8 9.4c0 4.6 2.7 5.7 5.5 6-.6.6-.6 1.2-.5 2V21"/>'
  };
  function svg(name, cls) {
    return '<svg class="' + (cls || '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
      'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (I[name] || '') + '</svg>';
  }
  window.memIcon = svg;

  var GH_URL = "https://github.com/topoteretes/awesome-ai-memory";

  /* ---------- 导航结构 ---------- */
  var NAV = [
    { group: "指南", items: [
      { href: "index.html",    icon: "home",  label: "总览" },
      { href: "concepts.html", icon: "brain", label: "核心概念与分层" }
    ]},
    { group: "项目", items: [
      { href: "projects.html", icon: "package", label: "开源项目全景" },
      { href: "compare.html",  icon: "scale",   label: "横向对比与选型" }
    ]},
    { group: "前沿", items: [
      { href: "trends.html", icon: "trending", label: "趋势 · 论文 · 术语" }
    ]}
  ];

  var FLAT = [];
  NAV.forEach(function (g) { g.items.forEach(function (it) { FLAT.push(it); }); });

  function currentFile() {
    var p = location.pathname.split("/").pop();
    return (!p || p === "") ? "index.html" : p;
  }

  function buildNavbar() {
    var el = document.getElementById("navbar");
    if (!el) return;
    el.className = "navbar";
    el.innerHTML =
      '<button class="icon-btn menu-btn" id="menuBtn" aria-controls="sidebar" aria-expanded="false" aria-label="菜单">' + svg("menu") + '</button>' +
      '<a class="brand" href="index.html"><span class="logo">M</span>Agent 记忆<span class="accent">图鉴</span></a>' +
      '<div class="spacer"></div>' +
      '<nav class="nav-links">' +
        '<a href="index.html">总览</a>' +
        '<a href="concepts.html">核心概念</a>' +
        '<a href="projects.html">开源项目</a>' +
        '<a href="compare.html">对比选型</a>' +
        '<a href="trends.html">趋势</a>' +
      '</nav>' +
      '<a class="icon-btn" href="' + GH_URL + '" target="_blank" rel="noopener" aria-label="GitHub Topic">' + svg("github") + '</a>' +
      '<button class="icon-btn" id="themeBtn" aria-label="切换主题">' + svg("moon") + '</button>';
    var cur = currentFile();
    el.querySelectorAll(".nav-links a").forEach(function (a) {
      if (a.getAttribute("href") === cur) a.classList.add("active");
    });
  }

  function buildSidebar() {
    var el = document.getElementById("sidebar");
    if (!el) return;
    var cur = currentFile();
    var html = "";
    NAV.forEach(function (g) {
      html += '<div class="nav-group"><div class="nav-group-title">' + g.group + '</div>';
      g.items.forEach(function (it) {
        var active = it.href === cur ? " active" : "";
        html += '<a class="nav-item' + active + '" href="' + it.href + '">' +
                  svg(it.icon, "ni-icon") + '<span>' + it.label + '</span></a>';
      });
      html += '</div>';
    });
    el.innerHTML = html;
  }

  function buildPager() {
    var el = document.getElementById("pager");
    if (!el) return;
    var cur = currentFile();
    var idx = FLAT.findIndex(function (it) { return it.href === cur; });
    if (idx < 0) return;
    var prev = FLAT[idx - 1], next = FLAT[idx + 1];
    var html = "";
    if (prev) html += '<a class="prev" href="' + prev.href + '"><span class="pg-label">← 上一节</span><span class="pg-title">' + prev.label + '</span></a>';
    else html += '<span></span>';
    if (next) html += '<a class="next" href="' + next.href + '"><span class="pg-label">下一节 →</span><span class="pg-title">' + next.label + '</span></a>';
    el.className = "pager";
    el.innerHTML = html;
  }

  function setThemeIcon() {
    var btn = document.getElementById("themeBtn");
    if (!btn) return;
    var explicit = document.documentElement.getAttribute("data-theme");
    var dark = explicit ? explicit === "dark"
      : window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    btn.innerHTML = svg(dark ? "sun" : "moon");
  }
  function toggleTheme() {
    var html = document.documentElement;
    var explicit = html.getAttribute("data-theme");
    var dark = explicit ? explicit === "dark"
      : window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    var next = dark ? "light" : "dark";
    html.setAttribute("data-theme", next);
    try { localStorage.setItem("mem-theme", next); } catch (e) {}
    setThemeIcon();
  }

  function wireDrawer() {
    var menuBtn = document.getElementById("menuBtn");
    var scrim = document.getElementById("scrim");
    function close() { document.body.classList.remove("sidebar-open"); if(menuBtn) menuBtn.setAttribute("aria-expanded","false"); }
    if (menuBtn) menuBtn.addEventListener("click", function () { var open=document.body.classList.toggle("sidebar-open"); menuBtn.setAttribute("aria-expanded",String(open)); });
    if (scrim) scrim.addEventListener("click", close);
    document.addEventListener("keydown", function(e){ if(e.key==="Escape") { close(); if(menuBtn)menuBtn.focus(); } });
    var sb = document.getElementById("sidebar");
    if (sb) sb.addEventListener("click", function (e) { if (e.target.closest(".nav-item")) close(); });
  }

  function wireReveal() {
    var els = document.querySelectorAll(".reveal");
    if (!("IntersectionObserver" in window) || !els.length) {
      els.forEach(function (e) { e.classList.add("in"); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); }
      });
    }, { threshold: 0.08, rootMargin: "0px 0px -40px 0px" });
    els.forEach(function (e) { io.observe(e); });
  }

  function wireCopy() {
    document.addEventListener("click", function (e) {
      var btn = e.target.closest(".copy-btn");
      if (!btn) return;
      var block = btn.closest(".code-block");
      var pre = block && block.querySelector("pre");
      if (!pre) return;
      var text = pre.innerText;
      var done = function () {
        var orig = btn.getAttribute("data-label") || "复制";
        btn.classList.add("copied");
        btn.innerHTML = svg("check") + "已复制";
        setTimeout(function () { btn.classList.remove("copied"); btn.innerHTML = svg("copy") + orig; }, 1600);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, function () { done(); });
      } else { done(); }
    });
    document.querySelectorAll(".copy-btn").forEach(function (b) {
      if (!b.getAttribute("data-label")) b.setAttribute("data-label", b.textContent.trim() || "复制");
      b.innerHTML = svg("copy") + (b.getAttribute("data-label"));
    });
  }

  function wireProgress() {
    var bar = document.getElementById("progress");
    if (!bar) return;
    function upd() {
      var h = document.documentElement.scrollHeight - window.innerHeight;
      var pct = h > 0 ? (window.scrollY / h) * 100 : 0;
      bar.style.width = pct + "%";
    }
    window.addEventListener("scroll", upd, { passive: true });
    window.addEventListener("resize", upd);
    upd();
  }

  function wireToc() {
    var toc = document.querySelector(".toc");
    if (!toc) return;
    var links = Array.prototype.slice.call(toc.querySelectorAll("a[href^='#']"));
    if (!links.length) return;
    var targets = links.map(function (a) {
      var id = a.getAttribute("href").slice(1);
      return { a: a, el: document.getElementById(id) };
    }).filter(function (t) { return t.el; });
    function onScroll() {
      var pos = window.scrollY + 120;
      var cur = targets[0];
      targets.forEach(function (t) { if (t.el.offsetTop <= pos) cur = t; });
      links.forEach(function (a) { a.classList.remove("active"); });
      if (cur) cur.a.classList.add("active");
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }

  /* ---------- 项目卡 / 对比 筛选(存在 [data-filterbar] 时启用) ---------- */
  function wireFilter() {
    var bar = document.querySelector("[data-filterbar]");
    if (!bar) return;
    var btns = bar.querySelectorAll("button[data-cat]");
    var items = document.querySelectorAll("[data-cats]");
    bar.addEventListener("click", function (e) {
      var b = e.target.closest("button[data-cat]");
      if (!b) return;
      btns.forEach(function (x) { x.classList.remove("active"); });
      b.classList.add("active");
      var cat = b.getAttribute("data-cat");
      items.forEach(function (it) {
        var cats = it.getAttribute("data-cats") || "";
        var show = cat === "all" || cats.split(",").indexOf(cat) >= 0;
        it.style.display = show ? "" : "none";
      });
    });
  }

  function fillMeta() {
    document.querySelectorAll("[data-year]").forEach(function (e) { e.textContent = "2026"; });
  }

  function init() {
    buildNavbar(); buildSidebar(); buildPager();
    setThemeIcon();
    var tb = document.getElementById("themeBtn");
    if (tb) tb.addEventListener("click", toggleTheme);
    wireDrawer();
    var nav=document.querySelector(".nav-links"); if(nav){var a=document.createElement("a");a.href="sources.html";a.textContent="来源";nav.appendChild(a);} wireReveal(); wireCopy(); wireProgress(); wireToc(); wireFilter(); fillMeta();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
