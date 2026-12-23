"use strict";

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const prompts = {
  mountain: ["alpine", "An alpine lake below snow peaks at sunset"],
  cup: ["cup", "A cobalt blue ceramic cup in soft window light"],
  sail: ["sail", "A white sailboat on a deep blue sea at sunset"],
};
const imageDefaults = { subject: "mountain", size: "1536x1024", count: 2 };
const cafeDefaults = { ticket: 36, cost: 650 };
const image = { ...imageDefaults };
const cafe = { ...cafeDefaults };
const names = {
  value: ["价格渗透", "Value"],
  balanced: ["均衡经营", "Balanced"],
  premium: ["品质溢价", "Premium"],
};
const labels = $$("[data-en]").map((el) => [el, el.textContent]);
let english = new URLSearchParams(location.search).get("lang") === "en";
let dataset;
let loadFailed = false;

const t = (cn, en) => (english ? en : cn);
const money = (value) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "CNY",
    currencyDisplay: "narrowSymbol",
    maximumFractionDigits: 2,
    minimumFractionDigits: 0,
  }).format(value);
const strategy = (id) => t(...names[id]);

function readSettings() {
  const params = new URLSearchParams(location.search);
  const choice = (field, fallback) => {
    const selected = params.get(field);
    return $$('[data-field="' + field + '"] button').some(button => button.dataset.v === selected)
      ? selected : fallback;
  };
  const count = Number(params.get("n"));
  const cost = Number(params.get("cost"));
  image.subject = choice("subject", imageDefaults.subject);
  image.size = choice("size", imageDefaults.size);
  image.count = Number.isInteger(count) && count >= 1 && count <= 10 ? count : imageDefaults.count;
  cafe.ticket = Number(choice("ticket", cafeDefaults.ticket));
  cafe.cost = cost >= 300 && cost <= 1000 && cost % 50 === 0 ? cost : cafeDefaults.cost;
}

function settingsUrl(project) {
  // A shared link always targets the public demo, even from the portable file.
  // Include only the visible project's preset values and the selected language.
  const url = new URL(project ? $('link[rel="canonical"]').href : location.href);
  url.search = "";
  if (project) url.hash = project;
  const set = (key, value, fallback) => {
    if (value !== fallback) url.searchParams.set(key, String(value));
  };
  if (english) url.searchParams.set("lang", "en");
  if (project !== "restaurant") {
    set("subject", image.subject, imageDefaults.subject);
    set("size", image.size, imageDefaults.size);
    set("n", image.count, imageDefaults.count);
  }
  if (project !== "imagegen") {
    set("ticket", cafe.ticket, cafeDefaults.ticket);
    set("cost", cafe.cost, cafeDefaults.cost);
  }
  return url;
}

function saveSettings() {
  if (location.protocol !== "file:") history.replaceState(null, "", settingsUrl());
  for (const output of $$(".permalink")) output.hidden = true;
}

function showProject() {
  const current = location.hash === "#restaurant" ? "restaurant" : "imagegen";
  for (const panel of $$("[data-panel]")) panel.hidden = panel.dataset.panel !== current;
  for (const link of $$("[data-project]")) {
    if (link.dataset.project === current) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  document.title =
    (current === "restaurant" ? "Restaurant Report Agent" : "Universal ImageGen Agent") + " · SnowSky1";
  renderCafe();
}

function highlight() {
  for (const group of $$(".choices")) {
    const field = group.dataset.field;
    const active = field === "ticket" ? cafe.ticket : image[field];
    for (const button of group.querySelectorAll("button")) {
      button.setAttribute("aria-pressed", String(button.dataset.v === String(active)));
    }
  }
}

function renderImage() {
  const { subject, size, count } = image;
  const [base, prompt] = prompts[subject];
  for (const key of Object.keys(prompts)) {
    $("#" + key).style.display = key === subject ? "" : "none";
  }
  const frame = $("#frame");
  frame.dataset.ratio = size;
  frame.classList.toggle("stack", count >= 2);
  frame.classList.toggle("multiple", count >= 3);
  $("#dimension").textContent = size.replace("x", " × ");
  $("#image-index").textContent = "× " + count;
  $("#count").textContent = String(count);
  $("#minus").disabled = count <= 1;
  $("#plus").disabled = count >= 10;
  $("#outputs").textContent = Array.from(
    { length: count },
    (_, i) => "output/" + base + (count === 1 ? "" : "-" + (i + 1)) + ".png",
  ).join("\n");
  $("#img-command").textContent =
    `npx universal-imagegen-agent generate "${prompt}" --size ${size} --n ${count} --output-format png --out output/${base}.png --dry-run --json`;
  highlight();
}

function el(tag, value, className) {
  const item = document.createElement(tag);
  if (value !== undefined) item.textContent = value;
  if (className) item.className = className;
  return item;
}

function renderCafe() {
  const { ticket, cost } = cafe;
  $("#cost").value = String(cost);
  $("#cost-value").textContent = money(cost);
  $("#cost").setAttribute("aria-valuetext", money(cost));
  $("#cafe-command").textContent =
    `python main.py --demo --avg-ticket ${ticket} --daily-fixed-cost ${cost} --seat-count 42 --variable-cost-rate 0.36 --radius 800 --output reports/cafe-${ticket}-${cost}.md`;
  highlight();
  if (!dataset) {
    $("#decision").textContent = loadFailed
      ? t("数据加载失败，请刷新页面", "Could not load the demo data. Refresh to retry.")
      : t("正在载入模拟数据…", "Loading simulated scenarios…");
    return;
  }
  const sample = dataset.cases[`${ticket}/${cost}`];
  const bars = $("#bars");
  const table = $("#scenarios");
  bars.replaceChildren();
  table.replaceChildren();
  const max = Math.max(
    ...Object.values(dataset.cases).flatMap((entry) =>
      entry.scenarios.map((row) => Math.abs(row.monthly_profit)),
    ),
  );
  const limit = Math.ceil(max / 1000) * 1000;
  $("#scale-min").textContent = money(-limit);
  $("#scale-max").textContent = "+" + money(limit);
  for (const row of sample.scenarios) {
    const profit = row.monthly_profit;
    const color = profit < 0 ? "loss" : "profit";
    const bar = el("div");
    const head = el("div", undefined, "bar-label");
    head.append(el("span", strategy(row.id)), el("strong", money(profit), color));
    const track = el("div", undefined, "track");
    const fill = el("i", undefined, color);
    fill.style.width = (Math.abs(profit) / limit) * 50 + "%";
    fill.style[profit < 0 ? "right" : "left"] = "50%";
    track.append(fill);
    bar.append(head, track);
    bars.append(bar);

    const tr = el("tr");
    tr.append(
      el("th", strategy(row.id)),
      el("td", "¥" + row.average_ticket.toFixed(2)),
      el("td", row.daily_orders.toFixed(1)),
      el("td", row.break_even_orders_per_day.toFixed(1)),
      el("td", money(row.monthly_revenue)),
    );
    tr.firstChild.scope = "row";
    table.append(tr);
  }
  const viable = sample.status === "viable" && sample.strategy;
  const reference =
    sample.scenarios.find((item) => item.id === sample.strategy) ||
    sample.scenarios.reduce((a, b) => (a.monthly_profit > b.monthly_profit ? a : b));
  const title = $("#decision");
  title.className = viable ? "profit" : "loss";
  title.textContent = viable
    ? t(
        `${strategy(sample.strategy)}情景达到模型要求`,
        `${strategy(sample.strategy)} meets the model criteria`,
      )
    : t("三种情景均未达标", "No scenario meets the criteria");
  const gap = reference.daily_orders - reference.break_even_orders_per_day;
  const delta = Math.abs(gap).toFixed(1);
  const label = strategy(reference.id);
  const difference = gap === 0
    ? t("接近保本线（单量已四舍五入）", "near break-even after rounding")
    : t(`比保本线${gap > 0 ? "多" : "少"} ${delta} 单`, `${delta} ${gap > 0 ? "above" : "below"} break-even`);
  $("#reason").textContent = t(
    `${label}情景下，模拟日订单 ${reference.daily_orders.toFixed(1)} 单，${difference}。`,
    `${label} models ${reference.daily_orders.toFixed(1)} orders per day, ${difference}.`,
  );
}

function renderLanguage() {
  document.documentElement.lang = english ? "en" : "zh-CN";
  for (const [node, chinese] of labels) node.textContent = t(chinese, node.dataset.en);
  $(".global-nav").setAttribute("aria-label", t("主导航", "Navigation"));
  $(".project-nav").setAttribute("aria-label", t("开源项目", "Projects"));
  $("#lang").textContent = t("EN", "中文");
  $("#lang").setAttribute("aria-label", t("Switch to English", "切换至中文"));
  $("#sketch").setAttribute("aria-label", t("构图示意插画", "Illustration of the composition"));
  $("#minus").setAttribute("aria-label", t("减少一张", "Remove one image"));
  $("#plus").setAttribute("aria-label", t("增加一张", "Add one image"));
  showProject();
}

for (const button of $$(".choices button")) {
  button.addEventListener("click", () => {
    const field = button.parentElement.dataset.field;
    if (field === "ticket") {
      cafe.ticket = Number(button.dataset.v);
      renderCafe();
    } else {
      image[field] = button.dataset.v;
      renderImage();
    }
    saveSettings();
  });
}
$("#minus").addEventListener("click", () => {
  image.count = Math.max(1, image.count - 1);
  renderImage();
  saveSettings();
});
$("#plus").addEventListener("click", () => {
  image.count = Math.min(10, image.count + 1);
  renderImage();
  saveSettings();
});
$("#cost").addEventListener("input", (event) => {
  cafe.cost = Number(event.target.value);
  renderCafe();
  saveSettings();
});
$("#reset").addEventListener("click", () => {
  Object.assign(cafe, cafeDefaults);
  renderCafe();
  saveSettings();
});
$("#lang").addEventListener("click", () => {
  english = !english;
  saveSettings();
  renderLanguage();
});
$(".skip").addEventListener("click", (event) => {
  event.preventDefault();
  $("#main").focus();
  $("#main").scrollIntoView();
});
// History navigation can restore both the language query and a different
// fragment. In that case browsers may send only popstate, not hashchange.
function restoreRoute() {
  const inEnglish = location.protocol === "file:"
    ? english
    : new URLSearchParams(location.search).get("lang") === "en";
  const project = location.hash === "#restaurant" ? "restaurant" : "imagegen";
  const changed = project !== $("[data-project][aria-current]").dataset.project;
  if (location.protocol !== "file:") readSettings();
  for (const output of $$(".permalink")) output.hidden = true;
  english = inEnglish;
  renderLanguage();
  renderImage();
  if (!changed) return;
  const heading = $("[data-panel]:not([hidden]) h1");
  heading.focus({ preventScroll: true });
  window.scrollTo({ top: 0 });
}
window.addEventListener("popstate", restoreRoute);
window.addEventListener("hashchange", restoreRoute);
for (const button of $$("[data-copy]")) {
  let timeout;
  const label = button.textContent;
  button.addEventListener("click", async () => {
    const node = document.getElementById(button.dataset.copy);
    if (button.dataset.share) node.textContent = settingsUrl(button.dataset.share).href;
    try {
      await navigator.clipboard.writeText(node.textContent);
      if (button.dataset.share) node.hidden = true;
      button.textContent = t("已复制 ✓", "Copied ✓");
    } catch {
      node.hidden = false;
      const range = document.createRange();
      range.selectNodeContents(node);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      button.textContent = t("已选中，请手动复制", "Selected · copy manually");
    }
    clearTimeout(timeout);
    timeout = setTimeout(() => {
      button.textContent = t(label, button.dataset.en);
    }, 2300);
  });
}

async function loadDemo() {
  try {
    const embedded = $("#embedded-scenarios");
    if (embedded) dataset = JSON.parse(embedded.textContent);
    else {
      const response = await fetch("./scenarios.json");
      if (!response.ok) throw new Error("Dataset unavailable");
      dataset = await response.json();
    }
    if (dataset.mode !== "mock" || Object.keys(dataset.cases).length !== 45) {
      throw new Error("Unexpected dataset");
    }
  } catch {
    dataset = undefined;
    loadFailed = true;
  }
  renderCafe();
}
readSettings();
renderLanguage();
renderImage();
loadDemo();
