(() => {
  "use strict";
  const $ = (selector, root = document) => root.querySelector(selector);
  const all = (selector, root = document) => [...root.querySelectorAll(selector)];
  const trigger = $("[data-index-toggle]");
  const panel = $("#portfolio-index");
  const backdrop = $("[data-index-backdrop]");
  const query = $("#chapter-search");
  const viewer = $(".diagram-view");
  const listQuery = $(".source-search input");
  const chapterLinks = all("[data-chapter-link]");
  const listItems = all("details.entry");

  function filter(input, rows, status) {
    const terms = input.value.toLowerCase().trim().split(/\s+/);
    let count = 0;
    for (const item of rows) {
      const text = ($("summary", item) || item).textContent.toLowerCase();
      item.hidden = terms.some(word => !text.includes(word));
      if (!item.hidden) count++;
    }
    status.textContent = count ? count + " / " + rows.length + " 项" : "没有匹配项，请换一个关键词";
  }
  function filterChapters() {
    filter(query, chapterLinks, $("#chapter-status"));
    for (const section of all(".portfolio-index-grid section")) {
      section.hidden = !$("a:not([hidden])", section);
    }
  }
  function setPanel(open, returnFocus = false) {
    document.body.classList.toggle("index-open", open);
    trigger.setAttribute("aria-expanded", String(open));
    if (open) {
      query.value = "";
      filterChapters();
      panel.scrollTop = 0;
      query.focus({preventScroll:true});
    } else if (returnFocus) {
      trigger.focus({preventScroll:true});
    }
  }
  const isOpen = () => document.body.classList.contains("index-open");
  trigger.addEventListener("click", () => setPanel(!isOpen(), true));
  $("[data-index-close]").addEventListener("click", () => setPanel(false, true));
  backdrop.addEventListener("click", e => {
    if (e.target === backdrop) setPanel(false, true);
    if (e.target.closest("a")) setPanel(false);
  });
  query.addEventListener("input", filterChapters);
  query.addEventListener("keydown", e => {
    if (e.key === "Enter" && !e.isComposing) $("#portfolio-index a:not([hidden])")?.click();
  });
  if (listQuery) {
    const update = () => filter(listQuery, listItems, $(".source-search .filter-status"));
    listQuery.addEventListener("input", update);
    update();
  }
  window.addEventListener("keydown", e => {
    if (e.key === "Escape" && (isOpen() || viewer?.open)) {
      // The embedding gallery also handles Escape. Dismiss the inner view first.
      e.stopImmediatePropagation();
      e.preventDefault();
      if (viewer?.open) viewer.close();
      else setPanel(false, true);
    } else if (e.key === "Tab" && isOpen()) {
      const controls = all("button, input, a:not([hidden])", panel);
      const first = controls[0], last = controls[controls.length - 1];
      if ((e.shiftKey && document.activeElement === first) || (!e.shiftKey && document.activeElement === last)) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      }
    }
  }, true);

  const layers = {
    thread: ["Thread · 线程", "线程标识关联多轮交互，历史记录让会话可以恢复。", "#02-runtime"],
    context: ["Context · 上下文", "每次请求会组合规则、历史消息与当前可用的工具。", "#03-context-model"],
    tool: ["Tool · 工具", "路由器匹配调用，执行器检查权限并把结果交回运行时。", "#04-tool-system"]
  };
  const figure = $(".exhibit-codex");
  if (figure) {
    function selectLayer(id) {
      const [label, text, link] = layers[id];
      for (const button of all("[data-show]", figure)) {
        button.setAttribute("aria-pressed", String(button.dataset.show === id));
      }
      for (const layer of all("[data-layer]", figure)) {
        layer.classList.toggle("selected", layer.dataset.layer === id);
      }
      const caption = $(".exhibit-caption-detail", figure);
      $("strong", caption).textContent = label;
      $("span", caption).textContent = text;
      $("a", caption).href = link;
    }
    figure.addEventListener("click", e => {
      const target = e.target.closest("[data-show],[data-layer]");
      if (target) selectLayer(target.dataset.show || target.dataset.layer);
    });
    selectLayer("thread");
  }

  if (viewer) {
    const img = $("img",viewer);
    const size = $("[data-size]", viewer);
    const scroll = $(".diagram-scroll",viewer);
    const toggleSize = full => {
      viewer.classList.toggle("full-size", full);
      size.textContent = full ? "适应窗口" : "原始尺寸";
      scroll.scrollTo(0,0);
    };
    document.addEventListener("click", e => {
      const a = e.target.closest("[data-zoom]");
      if (!a || e.ctrlKey || e.metaKey || e.shiftKey || !viewer.showModal) return;
      e.preventDefault();
      img.src = a.href;
      img.alt = $("img", a)?.alt || a.textContent;
      viewer.showModal();
      toggleSize(false);
    });
    size.onclick = img.onclick = () => toggleSize(!viewer.classList.contains("full-size"));
    $("[data-dismiss]", viewer).onclick = () => viewer.close();
    viewer.addEventListener("click", e => { if (e.target === viewer) viewer.close(); });
  }

  const reader = $(".manual-reader");
  const homeTitle = document.title;
  function navigate(initial) {
    let key;
    try { key = decodeURIComponent(location.hash.slice(1)); } catch { return; }
    const target = document.getElementById(key);
    const chapter = target?.classList.contains("chapter") ? target : null;
    if (isOpen()) setPanel(false);
    if (viewer?.open) viewer.close();
    if (reader) {
      $(".portfolio-skip").href = chapter ? "#" + key : "#main-content";
      document.body.classList.toggle("reading-mode", !!chapter);
      document.title = chapter ? $("h1", chapter).textContent + " · Codex" : homeTitle;
      for (const a of all(".portfolio-sidebar a, [data-chapter-link]")) {
        if (chapter && a.hash.slice(1) === key) a.setAttribute("aria-current", "page");
        else a.removeAttribute("aria-current");
      }
      const active = $(".portfolio-sidebar [aria-current]", reader);
      if (active) {
        const side = active.closest("aside");
        side.scrollTop += active.getBoundingClientRect().top - side.getBoundingClientRect().top - side.clientHeight / 2;
      }
    }
    if (target?.matches("details.entry")) {
      if (target.hidden && listQuery) {
        listQuery.value = "";
        listQuery.dispatchEvent(new Event("input"));
      }
      target.open = true;
    }
    if (chapter || target?.matches("details.entry,#scope,#reading-paths,#evidence-study")) {
      target.scrollIntoView({block:"start",behavior:"instant"});
      if (!initial) (target.matches("details") ? $("summary", target) : target).focus({preventScroll:true});
    }
  }
  window.addEventListener("hashchange", () => navigate(false));
  window.addEventListener("pageshow", e => { if (e.persisted) navigate(true); });
  document.addEventListener("click", event => {
    const anchor = event.target.closest("a");
    if (anchor && anchor.hash && anchor.href === location.href && !event.defaultPrevented) {
      event.preventDefault();
      navigate(false);
    }
  });
  if ("ResizeObserver" in window) {
    const observeTables = new ResizeObserver(entries => {
      for (const {target} of entries) {
        const wide = target.offsetWidth > 0 && target.scrollWidth > target.clientWidth + 2;
        target.classList.toggle("is-wide", wide);
        target.tabIndex = wide ? 0 : -1;
      }
    });
    for (const table of all(".table-scroll")) observeTables.observe(table);
  }
  navigate(true);
})();