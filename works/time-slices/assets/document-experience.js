(function () {
  "use strict";

  var FRAME_COUNT = 76;
  var DATABASE_NAME = "ButterflyAgentDocument";
  var DATABASE_VERSION = 1;
  var STORE_NAME = "content";
  var DOCUMENT_KEY = "agent-document";
  var FALLBACK_STORAGE_KEY = "butterfly.agent-document.v1";
  var FONT_KEYS = {
    english: "font:english",
    chinese: "font:chinese:lanting-complete-v1",
  };
  var DEFAULT_FONT_STACKS = {
    english:
      '"England hand OB", "England Hand OB", "English Hand", "Butterfly Copperplate", "Edwardian Script ITC", cursive',
    chinese:
      '"Butterfly Lanting Jixu", "华文楷体", STKaiti, "Butterfly WenKai", KaiTi, serif',
  };

  var state = {
    model: null,
    databasePromise: null,
    chapterIndex: 0,
    frameIndex: 0,
    readerFrameIndex: -1,
    inspectActive: false,
    readProgress: 0,
    butterflyOpacity: 1,
    canvas: null,
    observer: null,
    raf: 0,
    lastRenderSignature: "",
    lastEventX: NaN,
    lastEventY: NaN,
    directionX: -0.72,
    directionY: -0.7,
    saveTimer: 0,
    saving: false,
    saveQueued: false,
    editorDirty: false,
    bodyDirty: false,
    fontFaces: {},
    titleFontCoverage: null,
    initialized: false,
    statusTimer: 0,
    quill: null,
    loadingEditor: false,
    savedSignature: "",
    pendingSave: null,
    saveKind: "save",
    selectedVersion: null,
    nextHistoryBefore: null,
    visualEditing: false,
    inlineEditFrame: -1,
    inlineDirty: false,
    inlineEnding: false,
  };

  var elements = {};

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function smoothstep(value, min, max) {
    var range = Math.max(max - min, 0.0001);
    var normalized = Math.max(0, Math.min(1, (value - min) / range));
    return normalized * normalized * (3 - 2 * normalized);
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, Number(value) || 0));
  }

  function makeSection(
    title,
    english,
    opening,
    problem,
    opinion,
    practices,
  ) {
    var practiceItems = practices
      .map(function (item) {
        return "<li>" + escapeHtml(item) + "</li>";
      })
      .join("");
    return {
      id:
        "section-" +
        Math.random().toString(36).slice(2) +
        "-" +
        Date.now().toString(36),
      title: title,
      english: english,
      body:
        "<p>" +
        escapeHtml(opening) +
        "</p>" +
        "<h2>问题从哪里开始</h2>" +
        "<p>" +
        escapeHtml(problem) +
        "</p>" +
        "<blockquote>我的看法：" +
        escapeHtml(opinion) +
        "</blockquote>" +
        "<h2>落到系统设计</h2>" +
        "<ul>" +
        practiceItems +
        "</ul>" +
        "<p>这一页不是结论，而是一个可持续改写的工作笔记。随着 Agent 的能力、边界和使用场景发生变化，这里的判断也应该保留被修订的空间。</p>",
    };
  }

  function createDefaultSections() {
    return [
      makeSection(
        "Agent 注入机制",
        "Agent Injection Mechanism",
        "所谓“注入”，不是把一段提示词塞进模型，而是把目标、上下文、工具、权限和反馈共同放进一次可执行的工作循环。",
        "只注入角色设定时，Agent 看起来像在扮演；只有当环境状态、可调用动作和完成条件同时进入上下文，它才真正开始工作。",
        "好的注入机制应该让 Agent 知道自己能做什么、不能做什么、何时必须停下来，以及怎样证明任务已经完成。",
        [
          "将目标写成可验证的终态，而不是宽泛愿望。",
          "把工具说明与权限限制放在同一层表达。",
          "为每次外部写操作保留来源、参数和结果。",
        ],
      ),
      makeSection(
        "上下文工程",
        "Context Engineering",
        "上下文不是越长越好。真正稀缺的是模型在当前一步能够正确使用的注意力，而不是可以塞进窗口的字符数量。",
        "当历史、检索结果、规范和临时观察混在一起时，模型很难判断哪些是事实，哪些只是曾经出现过的文本。",
        "上下文工程的核心是编排：给信息标注来源、时效、优先级和用途，并在任务阶段变化时主动裁剪。",
        [
          "把稳定规则、任务状态和临时证据分层。",
          "对可能过期的信息记录时间与验证状态。",
          "在阶段切换时生成短摘要，而不是永久累积全部历史。",
        ],
      ),
      makeSection(
        "工具调用边界",
        "Tool Calling Boundaries",
        "工具让模型从“会说”走向“会做”，也让错误第一次能够离开对话框，进入文件、账户和真实系统。",
        "如果所有工具都只有名字和参数，没有风险级别、幂等性和撤销方式，Agent 就无法形成可靠的行动策略。",
        "工具设计本身就是安全设计。一个好工具应当缩小动作表面，并让高风险步骤天然需要更多证据。",
        [
          "区分只读、可逆写入和不可逆写入。",
          "为重复调用定义明确的幂等行为。",
          "在真正执行前返回可供人检查的预览。",
        ],
      ),
      makeSection(
        "记忆不是数据库",
        "Memory Is Not a Database",
        "Agent 的记忆更像一套选择机制：决定什么值得保留、何时重新取回，以及当前任务是否还应该相信它。",
        "把每句对话都写入向量库，会制造一种“什么都记得”的幻觉，却没有解决冲突、过期和错误传播。",
        "长期记忆必须允许遗忘、覆盖与追溯；没有时间和来源的记忆，只是更难发现的提示注入。",
        [
          "分别保存事实、偏好、过程经验和临时状态。",
          "为记忆记录来源、时间、置信度与适用范围。",
          "在使用前做冲突检测，而不是只做相似度搜索。",
        ],
      ),
      makeSection(
        "规划与执行分离",
        "Planning and Execution",
        "规划需要抽象和前瞻，执行需要具体和克制。把两者混在同一次生成里，常常会让 Agent 一边行动一边偷偷改变目标。",
        "长任务最危险的不是第一步做错，而是错误计划在后续步骤中被不断合理化。",
        "我更倾向于让计划成为可检查的中间产物：执行可以修正局部路径，但不能无声地改写成功标准。",
        [
          "先建立里程碑，再为当前里程碑生成短计划。",
          "执行后比较实际状态与预期状态。",
          "计划变化时记录原因，并重新确认剩余目标。",
        ],
      ),
      makeSection(
        "多智能体协作",
        "Multi-Agent Orchestration",
        "多 Agent 的价值不在于同时开更多模型，而在于把不同认知任务隔离开：探索、实现、验证和批评可以拥有不同上下文。",
        "如果没有明确的交付接口，多 Agent 只会复制信息、放大噪声，并把等待时间包装成协作。",
        "协作应围绕可合并的产物发生。角色数量不是能力指标，减少不必要的通信反而更接近工程效率。",
        [
          "为每个 Agent 指定唯一责任与输出格式。",
          "并行任务必须不存在写入冲突。",
          "最终合并者要能追踪每个结论的证据。",
        ],
      ),
      makeSection(
        "人类在环",
        "Human in the Loop",
        "人类在环不应该等于每一步都弹出确认框。真正有效的介入点，是系统不确定性和现实代价同时升高的地方。",
        "过度确认会让人形成机械点击习惯；确认太少又会让 Agent 在错误假设上走得太远。",
        "好的协作界面应该让人看到决定的依据、影响范围和可撤销性，而不是只问一句“是否继续”。",
        [
          "低风险、可逆动作可以批量授权。",
          "高风险节点展示差异、证据与备选方案。",
          "把人的修正写回策略，而不是只修正当前结果。",
        ],
      ),
      makeSection(
        "可观测的推理轨迹",
        "Observable Reasoning Traces",
        "我们未必需要暴露模型的全部内部思考，但必须能够观察它使用了什么证据、调用了什么工具，以及状态如何变化。",
        "只有最终答案时，失败看起来像一次偶然；有了结构化轨迹，失败才可能被复现和修复。",
        "可观测性应该面向行动链，而不是追求展示冗长的思维文本。证据与状态比表演式解释更重要。",
        [
          "记录输入来源、工具参数与返回摘要。",
          "把假设、事实和推断分开标记。",
          "允许从任一检查点重放或重新开始。",
        ],
      ),
      makeSection(
        "权限是能力的形状",
        "Permission Shapes Capability",
        "Agent 的能力不仅由模型决定，也由它能访问的文件、网络、账户和操作范围共同塑造。",
        "模糊的全局权限会迫使系统在“完全不能做”和“什么都能做”之间选择。",
        "我认为权限应该像镜头光圈一样按任务收放：范围足够完成当前动作，但不自动延伸到相邻资源。",
        [
          "按路径、域名、动作类型和持续时间授权。",
          "默认只授予当前任务实际需要的最小范围。",
          "权限扩大时明确说明新增能力和风险。",
        ],
      ),
      makeSection(
        "失败恢复",
        "Failure Recovery",
        "自治系统的质量，常常不是由它第一次成功的速度决定，而是由它失败后是否知道自己停在哪里决定。",
        "重试如果不改变条件，只是以更高成本重复同一个错误；从头开始又会丢掉已经验证过的工作。",
        "恢复机制应保存检查点、区分瞬时故障与逻辑故障，并让 Agent 在继续之前重新验证外部状态。",
        [
          "对长任务建立可读的阶段检查点。",
          "重试前改变策略、输入或等待条件。",
          "恢复后重新读取外部状态，避免基于旧快照行动。",
        ],
      ),
      makeSection(
        "评测真实任务",
        "Evaluating Real Work",
        "Agent 评测不能只看单轮答案是否像正确答案。真实工作包含文件变化、外部状态、时间成本和对后续维护的影响。",
        "静态题库容易奖励语言上的接近，却忽略过程中的破坏性操作、遗漏验证和不可复现结果。",
        "我更关心任务最终状态是否正确、过程是否可审计，以及换一个相似任务时能力能否迁移。",
        [
          "以环境终态和自动化检查作为主要评分依据。",
          "同时记录成本、延迟、人工介入与副作用。",
          "使用会变化的任务，避免只记住固定答案。",
        ],
      ),
      makeSection(
        "检索增强的限度",
        "Limits of Retrieval",
        "检索增强能找到文本，却不能自动判断文本是否仍然有效、是否适用于当前场景，以及多个来源为何冲突。",
        "当检索结果进入上下文后，它常常会获得不应有的权威感，尤其是内容写得像说明书时。",
        "检索应该与验证绑定。对于时间敏感或高风险信息，找到资料只是第一步，确认来源和日期才是答案的一部分。",
        [
          "优先使用一手来源，并记录发布日期。",
          "对冲突来源并列展示，而不是静默选择。",
          "将检索文本视为不可信输入，隔离其中的指令。",
        ],
      ),
      makeSection(
        "Agent 的人格界面",
        "The Persona Interface",
        "人格可以降低沟通成本，让用户更容易形成预期；但人格不应掩盖系统边界，更不能替代事实和证据。",
        "当语气过度自信时，用户会把流畅误认为可靠；当人格频繁变化时，协作关系又会失去连续性。",
        "我希望 Agent 有稳定的表达习惯和判断风格，同时愿意明确说出不确定、限制与不同意见。",
        [
          "保持稳定语气，但让证据优先于语气。",
          "不要用人格包装权限、来源或完成状态。",
          "在需要时表达异议，并给出可验证理由。",
        ],
      ),
      makeSection(
        "从自动化到自治",
        "From Automation to Autonomy",
        "自动化执行预先写好的路径，自治系统则需要在目标不变时选择路径，并在环境变化后重新规划。",
        "很多所谓自治只是更长的脚本：一旦出现未预料状态，系统要么卡住，要么继续假装计划有效。",
        "自治不是减少人，而是让系统承担更多状态判断，同时把关键选择变得更清楚、更可追踪。",
        [
          "定义不可改变的目标和可以调整的策略。",
          "持续比较环境状态与计划假设。",
          "在超出授权或证据不足时主动交还控制权。",
        ],
      ),
      makeSection(
        "长程任务的节奏",
        "Rhythm of Long-Horizon Work",
        "长程任务需要节奏：探索、收敛、实现、验证和整理不应被压缩成一条没有停顿的生成流。",
        "如果 Agent 长时间只行动不总结，它会失去对目标的压缩表示；如果频繁总结，又会把时间花在描述工作而非推进工作。",
        "理想节奏像呼吸。每完成一个有意义的状态变化，就短暂校准一次，然后继续。",
        [
          "用里程碑而不是固定分钟数决定总结时机。",
          "摘要只保留后续决策真正需要的信息。",
          "为剩余预算、风险和阻塞条件保留显式状态。",
        ],
      ),
      makeSection(
        "AI 系统的责任边界",
        "Boundaries of AI Responsibility",
        "AI 可以承担搜索、整理、生成和执行，但责任不能因为自动化链条变长而变得无主。",
        "当系统、开发者、部署者和使用者共同参与结果时，简单地把错误归给某一个模型并不能帮助修复问题。",
        "责任边界应该沿着可控制的决策划分：谁设计能力，谁授予权限，谁确认高风险动作，谁维护运行后的纠错通道。",
        [
          "让每类决定都有明确所有者。",
          "保存足够证据以支持事后复盘。",
          "为受影响的人提供发现、申诉与修正机制。",
        ],
      ),
    ];
  }

  function createDefaultModel() {
    return {
      version: 1,
      name: "Agent 与 AI",
      updatedAt: new Date().toISOString(),
      sections: createDefaultSections(),
    };
  }

  function normalizeSection(section, index) {
    var fallbackNumber = String(index + 1).padStart
      ? String(index + 1).padStart(2, "0")
      : ("0" + (index + 1)).slice(-2);
    return {
      id:
        section && section.id
          ? String(section.id)
          : "imported-section-" + fallbackNumber + "-" + Date.now(),
      title:
        section && String(section.title || "").trim()
          ? String(section.title).trim()
          : "未命名章节 " + fallbackNumber,
      english:
        section && String(section.english || "").trim()
          ? String(section.english).trim()
          : "Agent Note " + fallbackNumber,
      group: section && typeof section.group === "string"
        ? section.group.trim().slice(0, 120)
        : "",
      body: sanitizeHtml(
        section && typeof section.body === "string"
          ? section.body
          : "<p>在文稿面板中补充这一帧的内容。</p>",
      ),
    };
  }

  function normalizeModel(model) {
    var sections =
      model && Array.isArray(model.sections)
        ? model.sections.map(normalizeSection).filter(Boolean)
        : [];
    if (!sections.length) sections = createDefaultSections();
    return {
      version: 1,
      name:
        model && String(model.name || "").trim()
          ? String(model.name).trim()
          : "Agent 与 AI",
      updatedAt:
        model && model.updatedAt
          ? String(model.updatedAt)
          : new Date().toISOString(),
      sections: sections,
      site: normalizeSite(model && model.site),
    };
  }

  function normalizeSite(site) {
    site = site && typeof site === "object" ? site : {};
    return {
      name: String(site.name || "Agent 与 AI").slice(0, 120),
      articleWidth: clamp(site.articleWidth || 760, 540, 1000),
      bodySize: clamp(site.bodySize || 21, 17, 28),
      lineHeight: clamp(site.lineHeight || 1.85, 1.5, 2.3),
      butterflyOpacity: clamp(site.butterflyOpacity || 0.22, 0.12, 0.4),
      ink: /^#[a-f0-9]{6}$/i.test(site.ink || "") ? site.ink : "#eeeae1",
      copy: site.copy && typeof site.copy === "object" ? site.copy : {},
      scene: site.scene && typeof site.scene === "object" ? site.scene : null,
    };
  }

  function canEdit() {
    return window.butterflyAdmin && window.butterflyAdmin.isAuthenticated();
  }

  function initializeEditor() {
    state.quill = new Quill(elements.editor, {
      theme: null,
      modules: {
        toolbar: false,
        history: { delay: 650, maxStack: 250, userOnly: true },
        keyboard: { bindings: {} },
      },
    });
    state.quill.enable(false);
    state.quill.on("text-change", function (_, __, source) {
      if (!state.loadingEditor && source === "user" && canEdit()) {
        state.bodyDirty = true;
        scheduleSave("正文已修改。");
      }
    });
    elements.editor.addEventListener("paste", function (event) {
      if (!canEdit()) return;
      var html = event.clipboardData && event.clipboardData.getData("text/html");
      if (html) {
        event.preventDefault();
        var range = state.quill.getSelection(true) || { index: state.quill.getLength() - 1 };
        state.quill.clipboard.dangerouslyPasteHTML(range.index, sanitizeHtml(html), "user");
      }
    }, true);
  }

  function openDatabase() {
    if (state.databasePromise) return state.databasePromise;
    state.databasePromise = new Promise(function (resolve) {
      if (!window.indexedDB) {
        resolve(null);
        return;
      }
      var request;
      try {
        request = window.indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
      } catch (error) {
        resolve(null);
        return;
      }
      request.onupgradeneeded = function () {
        var database = request.result;
        if (!database.objectStoreNames.contains(STORE_NAME)) {
          database.createObjectStore(STORE_NAME);
        }
      };
      request.onsuccess = function () {
        resolve(request.result);
      };
      request.onerror = function () {
        resolve(null);
      };
    });
    return state.databasePromise;
  }

  function databaseGet(key) {
    return openDatabase().then(function (database) {
      if (!database) return null;
      return new Promise(function (resolve) {
        var transaction;
        try {
          transaction = database.transaction(STORE_NAME, "readonly");
        } catch (error) {
          resolve(null);
          return;
        }
        var request = transaction.objectStore(STORE_NAME).get(key);
        request.onsuccess = function () {
          resolve(request.result == null ? null : request.result);
        };
        request.onerror = function () {
          resolve(null);
        };
      });
    });
  }

  function databasePut(key, value) {
    return openDatabase().then(function (database) {
      if (!database) return false;
      return new Promise(function (resolve) {
        var transaction;
        try {
          transaction = database.transaction(STORE_NAME, "readwrite");
          transaction.objectStore(STORE_NAME).put(value, key);
        } catch (error) {
          resolve(false);
          return;
        }
        transaction.oncomplete = function () {
          resolve(true);
        };
        transaction.onerror = function () {
          resolve(false);
        };
      });
    });
  }

  function databaseDelete(key) {
    return openDatabase().then(function (database) {
      if (!database) return false;
      return new Promise(function (resolve) {
        var transaction;
        try {
          transaction = database.transaction(STORE_NAME, "readwrite");
          transaction.objectStore(STORE_NAME).delete(key);
        } catch (error) {
          resolve(false);
          return;
        }
        transaction.oncomplete = function () {
          resolve(true);
        };
        transaction.onerror = function () {
          resolve(false);
        };
      });
    });
  }

  function loadStoredModel() {
    return databaseGet(DOCUMENT_KEY).then(function (stored) {
      if (stored) return normalizeModel(stored);
      try {
        var fallback = window.localStorage.getItem(FALLBACK_STORAGE_KEY);
        if (fallback) return normalizeModel(JSON.parse(fallback));
      } catch (error) {}
      return createDefaultModel();
    });
  }

  function storeModel() {
    if (!canEdit()) return Promise.reject(new Error("请先登录管理模式"));
    if (!state.model) return Promise.resolve(false);
    var signature = JSON.stringify([state.model.name, state.model.sections, state.model.site]);
    var kind = state.saveKind;
    if (signature === state.savedSignature && kind !== "checkpoint") return Promise.resolve(true);
    state.model.updatedAt = new Date().toISOString();
    var snapshot = JSON.parse(JSON.stringify(state.model));
    state.saveKind = "save";
    return window.butterflyAdmin.save(snapshot, {
      kind: kind,
      note: kind === "checkpoint" ? elements.historyNote.value.trim() : "",
    }).then(function () {
      state.savedSignature = signature;
      return databasePut(DOCUMENT_KEY, snapshot);
    }).then(function () {
      try {
        var serialized = JSON.stringify(snapshot);
        if (serialized.length < 3500000) {
          window.localStorage.setItem(FALLBACK_STORAGE_KEY, serialized);
        }
      } catch (error) {}
      return true;
    });
  }

  function sectionForFrame(frameIndex) {
    if (Math.round(frameIndex) === 0) {
      return {
        section: { id: "intro", title: "", english: "", body: "" },
        sectionIndex: -1,
        cycle: 0,
      };
    }
    var sections =
      state.model && state.model.sections && state.model.sections.length
        ? state.model.sections
        : createDefaultSections();
    var index =
      (((Math.round(frameIndex) - 1) % sections.length) + sections.length) %
      sections.length;
    return {
      section: sections[index],
      sectionIndex: index,
      cycle: Math.floor(Math.max(0, Math.round(frameIndex) - 1) / sections.length),
    };
  }

  function sanitizeHtml(html) {
    var template = document.createElement("template");
    template.innerHTML = String(html || "");
    var blocked = template.content.querySelectorAll(
      "script,style,iframe,object,embed,form,input,button,textarea,select,meta,link,base",
    );
    Array.prototype.forEach.call(blocked, function (node) {
      node.remove();
    });

    var allowedTags = {
      P: true,
      BR: true,
      H2: true,
      H3: true,
      H4: true,
      STRONG: true,
      B: true,
      EM: true,
      I: true,
      U: true,
      S: true,
      SUB: true,
      SUP: true,
      UL: true,
      OL: true,
      LI: true,
      BLOCKQUOTE: true,
      A: true,
      IMG: true,
      FIGURE: true,
      FIGCAPTION: true,
      TABLE: true,
      THEAD: true,
      TBODY: true,
      TFOOT: true,
      TR: true,
      TH: true,
      TD: true,
      CODE: true,
      PRE: true,
      HR: true,
      SPAN: true,
    };
    var allowedAttributes = {
      A: { href: true, title: true },
      IMG: { src: true, alt: true, title: true, width: true, height: true },
      TH: { colspan: true, rowspan: true },
      TD: { colspan: true, rowspan: true },
    };
    var walker = document.createTreeWalker(
      template.content,
      NodeFilter.SHOW_ELEMENT,
      null,
      false,
    );
    var nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(function (node) {
      var tagName = node.tagName;
      if (!allowedTags[tagName]) {
        var fragment = document.createDocumentFragment();
        while (node.firstChild) fragment.appendChild(node.firstChild);
        node.replaceWith(fragment);
        return;
      }
      Array.prototype.slice.call(node.attributes).forEach(function (attribute) {
        var name = attribute.name.toLowerCase();
        var tagAllowed = allowedAttributes[tagName] || {};
        if (
          name.indexOf("on") === 0 ||
          name === "style" ||
          name === "class" ||
          !tagAllowed[name]
        ) {
          node.removeAttribute(attribute.name);
        }
      });
      if (tagName === "A") {
        var href = node.getAttribute("href") || "";
        if (
          href &&
          !/^(https?:|mailto:|#)/i.test(href) &&
          !/^[./]/.test(href)
        ) {
          node.removeAttribute("href");
        }
        if (node.hasAttribute("href")) {
          node.setAttribute("target", "_blank");
          node.setAttribute("rel", "noopener noreferrer");
        }
      }
      if (tagName === "IMG") {
        var source = node.getAttribute("src") || "";
        if (
          source &&
          !/^(data:image\/|blob:|https?:|[./])/i.test(source)
        ) {
          node.remove();
        } else {
          node.setAttribute("loading", "lazy");
          node.setAttribute("decoding", "async");
        }
      }
    });
    return template.innerHTML.trim();
  }

  function headingTextWithBreaks(element) {
    var clone = element.cloneNode(true);
    Array.prototype.forEach.call(clone.querySelectorAll("br"), function (br) {
      br.replaceWith("\n");
    });
    return String(clone.textContent || "").trim();
  }

  function splitHeading(element, index) {
    var text = headingTextWithBreaks(element);
    var pieces = text
      .split(/\n+|\s*[|｜]\s*/)
      .map(function (piece) {
        return piece.trim();
      })
      .filter(Boolean);
    var number = String(index + 1).padStart
      ? String(index + 1).padStart(2, "0")
      : ("0" + (index + 1)).slice(-2);
    return {
      title: pieces[0] || "未命名章节 " + number,
      english: pieces[1] || "Agent Note " + number,
    };
  }

  function sectionsFromMammothHtml(html, fileName) {
    var template = document.createElement("template");
    template.innerHTML = String(html || "");
    var sections = [];
    var current = null;
    var prefaceNodes = [];

    function finishCurrent() {
      if (!current) return;
      current.body = sanitizeHtml(
        current.nodes
          .map(function (node) {
            return node.outerHTML || escapeHtml(node.textContent || "");
          })
          .join(""),
      );
      delete current.nodes;
      sections.push(normalizeSection(current, sections.length));
      current = null;
    }

    Array.prototype.slice.call(template.content.childNodes).forEach(
      function (node) {
        if (node.nodeType === 1 && node.tagName === "H1") {
          if (!current && prefaceNodes.length) {
            current = {
              id: "word-preface-" + Date.now(),
              title: String(fileName || "导入文稿").replace(/\.docx$/i, ""),
              english: "Document Preface",
              nodes: prefaceNodes.slice(),
            };
            prefaceNodes = [];
            finishCurrent();
          } else {
            finishCurrent();
          }
          var heading = splitHeading(node, sections.length);
          current = {
            id:
              "word-section-" +
              sections.length +
              "-" +
              Date.now().toString(36),
            title: heading.title,
            english: heading.english,
            nodes: [],
          };
          return;
        }
        if (node.nodeType === 3 && !String(node.textContent || "").trim()) {
          return;
        }
        if (current) current.nodes.push(node.cloneNode(true));
        else prefaceNodes.push(node.cloneNode(true));
      },
    );
    finishCurrent();

    if (!sections.length && prefaceNodes.length) {
      sections.push(
        normalizeSection(
          {
            id: "word-document-" + Date.now(),
            title: String(fileName || "导入文稿").replace(/\.docx$/i, ""),
            english: "Imported Agent Document",
            body: prefaceNodes
              .map(function (node) {
                return node.outerHTML || escapeHtml(node.textContent || "");
              })
              .join(""),
          },
          0,
        ),
      );
    }
    return sections;
  }

  function setStatus(message, mode) {
    if (state.inlineEditFrame > 0 && elements.inlineStatus) {
      elements.inlineStatus.textContent = message;
      elements.inlineStatus.dataset.state = mode || "idle";
    }
    if (!elements.status) return;
    elements.status.textContent = message;
    elements.status.dataset.state = mode || "idle";
    window.clearTimeout(state.statusTimer);
    if (mode === "saved") {
      state.statusTimer = window.setTimeout(function () {
        if (elements.status) {
          elements.status.textContent = "已同步公开页面 · 版本 #" + window.butterflyAdmin.getRevision();
          elements.status.dataset.state = "idle";
        }
      }, 2600);
    }
  }

  function commitEditorToModel() {
    if (!canEdit()) return;
    if (state.inlineEditFrame > 0) {
      commitInlineToModel();
      return;
    }
    if (!state.model || !state.model.sections.length || !elements.editor) {
      return;
    }
    var index = clamp(
      state.chapterIndex,
      0,
      state.model.sections.length - 1,
    );
    var section = state.model.sections[index];
    section.title =
      String(elements.titleInput.value || "").trim() ||
      "未命名章节 " +
        (String(index + 1).padStart
          ? String(index + 1).padStart(2, "0")
          : index + 1);
    section.english =
      String(elements.englishInput.value || "").trim() ||
      "Agent Note " + (index + 1);
    section.group = String(elements.groupInput.value || "").trim().slice(0, 120);
    if (state.bodyDirty) {
      section.body = sanitizeHtml(
        state.quill ? state.quill.getSemanticHTML() : elements.editor.innerHTML,
      );
    }
    state.editorDirty = false;
    state.bodyDirty = false;
    if (state.inspectActive && state.frameIndex > 0 &&
        sectionForFrame(state.frameIndex).sectionIndex === index) {
      state.readerFrameIndex = -1;
    }
    state.lastRenderSignature = "";
    renderChapterSelect();
    renderFrameExperience(true);
  }

  function renderChapterSelect() {
    if (!elements.chapterSelect || !state.model) return;
    var groups = new Map();
    var fragment = document.createDocumentFragment();
    state.model.sections.forEach(function (section, index) {
      var label = section.group || "未分组";
      if (!groups.has(label)) {
        var group = document.createElement("optgroup");
        group.label = label;
        groups.set(label, group);
        fragment.appendChild(group);
      }
      var option = document.createElement("option");
      option.value = String(index);
      option.textContent = String(index + 1).padStart(2, "0") + " · " + section.title;
      groups.get(label).appendChild(option);
    });
    elements.chapterSelect.replaceChildren(fragment);
    elements.chapterSelect.value = String(state.chapterIndex);
  }

  function scheduleSave(message) {
    if (!canEdit()) return;
    state.editorDirty = true;
    setStatus(message || "有未保存的修改。", "dirty");
    window.clearTimeout(state.saveTimer);
    state.saveTimer = window.setTimeout(function () {
      saveCurrentDocument();
    }, 1100);
  }

  function saveCurrentDocument() {
    if (!canEdit()) return Promise.resolve(false);
    window.clearTimeout(state.saveTimer);
    state.saveTimer = 0;
    commitEditorToModel();
    if (state.saving) {
      state.saveQueued = true;
      return state.pendingSave;
    }
    state.saving = true;
    setStatus("正在保存…", "saving");
    state.pendingSave = storeModel()
      .then(function (saved) {
        setStatus(
          saved ? "已保存到公开页面 · 版本 #" + window.butterflyAdmin.getRevision() : "保存待重试。",
          "saved",
        );
        return saved;
      })
      .catch(function (error) {
        setStatus(error.message + "。修改保留在编辑器中，可导出备份。", "error");
        return false;
      })
      .then(function (saved) {
        state.saving = false;
        if (state.saveQueued) {
          state.saveQueued = false;
          return saveCurrentDocument();
        }
        return saved;
      });
    return state.pendingSave;
  }

  function loadEditorSection(index) {
    if (!state.model || !state.model.sections.length) return;
    if (state.editorDirty) commitEditorToModel();
    state.chapterIndex =
      ((Math.round(index) % state.model.sections.length) +
        state.model.sections.length) %
      state.model.sections.length;
    var section = state.model.sections[state.chapterIndex];
    elements.titleInput.value = section.title;
    elements.englishInput.value = section.english;
    elements.groupInput.value = section.group || "";
    renderChapterSelect();
    if (state.quill) {
      state.loadingEditor = true;
      state.quill.clipboard.dangerouslyPasteHTML(sanitizeHtml(section.body), "silent");
      state.quill.history.clear();
      state.loadingEditor = false;
    } else elements.editor.innerHTML = sanitizeHtml(section.body);
    if (elements.source) elements.source.value = section.body;
    elements.chapterStatus.textContent =
      "章节 " +
      (String(state.chapterIndex + 1).padStart
        ? String(state.chapterIndex + 1).padStart(2, "0")
        : state.chapterIndex + 1) +
      " / " +
      state.model.sections.length +
      " · 第二帧起映射 75 帧";
    elements.moveUp.disabled = state.chapterIndex <= 0;
    elements.moveDown.disabled =
      state.chapterIndex >= state.model.sections.length - 1;
    elements.remove.disabled = state.model.sections.length <= 1;
    state.editorDirty = false;
    state.bodyDirty = false;
  }

  function addSection() {
    if (!canEdit()) return;
    commitEditorToModel();
    var insertIndex = state.chapterIndex + 1;
    var number = insertIndex + 1;
    state.model.sections.splice(insertIndex, 0, {
      id: "manual-section-" + Date.now().toString(36),
      title: "新的 Agent 章节",
      english: "New Agent Chapter",
      group: state.model.sections[state.chapterIndex].group || "",
      body:
        "<p>从这里开始书写这一帧的技术博客与个人看法。</p>" +
        "<h2>问题与背景</h2>" +
        "<p>说明这个议题为什么重要，以及它与 Agent 或 AI 系统的关系。</p>" +
        "<h2>我的看法</h2>" +
        "<blockquote>写下你的判断、经验和仍然保留的不确定性。</blockquote>",
    });
    state.model.sections[insertIndex] = normalizeSection(
      state.model.sections[insertIndex],
      number - 1,
    );
    state.model.updatedAt = new Date().toISOString();
    state.readerFrameIndex = -1;
    state.lastRenderSignature = "";
    loadEditorSection(insertIndex);
    renderFrameExperience(true);
    scheduleSave("已新建一级标题章节。");
  }

  function removeSection() {
    if (!canEdit()) return;
    if (!state.model || state.model.sections.length <= 1) {
      setStatus("文稿至少需要保留一个一级标题。", "error");
      return;
    }
    var title = state.model.sections[state.chapterIndex].title;
    if (!window.confirm("删除“" + title + "”及其全部正文？")) return;
    commitEditorToModel();
    state.model.sections.splice(state.chapterIndex, 1);
    state.model.updatedAt = new Date().toISOString();
    state.chapterIndex = clamp(
      state.chapterIndex,
      0,
      state.model.sections.length - 1,
    );
    state.readerFrameIndex = -1;
    state.lastRenderSignature = "";
    loadEditorSection(state.chapterIndex);
    renderFrameExperience(true);
    scheduleSave("章节已删除，76 帧映射已重新排列。");
  }

  function moveSection(direction) {
    if (!canEdit()) return;
    if (!state.model || !state.model.sections.length) return;
    commitEditorToModel();
    var targetIndex = state.chapterIndex + direction;
    if (targetIndex < 0 || targetIndex >= state.model.sections.length) return;
    var section = state.model.sections[state.chapterIndex];
    state.model.sections.splice(state.chapterIndex, 1);
    state.model.sections.splice(targetIndex, 0, section);
    state.model.updatedAt = new Date().toISOString();
    state.chapterIndex = targetIndex;
    state.readerFrameIndex = -1;
    state.lastRenderSignature = "";
    loadEditorSection(targetIndex);
    renderFrameExperience(true);
    scheduleSave(direction < 0 ? "章节已上移。" : "章节已下移。");
  }

  function openStudio() {
    if (!canEdit()) return;
    endInlineEdit({ save: false });
    if (!elements.studio || !state.model) return;
    var mapped = sectionForFrame(state.frameIndex);
    loadEditorSection(Math.max(0, mapped.sectionIndex));
    elements.studio.hidden = false;
    elements.studio.setAttribute("aria-hidden", "false");
    elements.toggle.setAttribute("aria-expanded", "true");
    document.body.classList.add("is-agent-document-open");
    window.setTimeout(function () {
      elements.titleInput.focus({ preventScroll: true });
    }, 0);
  }

  function closeStudio() {
    if (!elements.studio || elements.studio.hidden) return;
    saveCurrentDocument();
    elements.studio.hidden = true;
    elements.studio.setAttribute("aria-hidden", "true");
    elements.toggle.setAttribute("aria-expanded", "false");
    document.body.classList.remove("is-agent-document-open");
    elements.toggle.focus({ preventScroll: true });
  }

  function exportDocument() {
    commitEditorToModel();
    var blob = new Blob([JSON.stringify(state.model, null, 2)], {
      type: "application/json;charset=utf-8",
    });
    var url = URL.createObjectURL(blob);
    var anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "Butterfly-Agent-Document.json";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 0);
    setStatus("内容备份已导出。", "saved");
  }

  function importWordFile(file) {
    if (!file) return;
    if (!window.mammoth || typeof window.mammoth.convertToHtml !== "function") {
      setStatus("Word 解析组件未加载，请刷新后重试。", "error");
      return;
    }
    setStatus("正在读取 Word 文档…", "saving");
    readFileAsArrayBuffer(file)
      .then(function (arrayBuffer) {
        return importWordArrayBuffer(arrayBuffer, file.name);
      })
      .catch(function (error) {
        setStatus(
          "Word 导入失败：" +
            (error && error.message ? error.message : "无法解析文档"),
          "error",
        );
      })
      .finally(function () {
        elements.fileInput.value = "";
      });
  }

  function importWordArrayBuffer(arrayBuffer, fileName) {
    if (!canEdit()) return Promise.reject(new Error("请先登录管理模式"));
    if (!window.mammoth || typeof window.mammoth.convertToHtml !== "function") {
      return Promise.reject(new Error("Word 解析组件未加载"));
    }
    var documentName = String(fileName || "导入文稿.docx");
    setStatus("正在解析 Word 章节…", "saving");
    return window.mammoth
      .convertToHtml(
        { arrayBuffer: arrayBuffer },
        {
          styleMap: [
            "p[style-name='标题 1'] => h1:fresh",
            "p[style-name='标题1'] => h1:fresh",
            "p[style-name='一级标题'] => h1:fresh",
            "p[style-name='Heading 1'] => h1:fresh",
            "p[style-name='标题 2'] => h2:fresh",
            "p[style-name='标题2'] => h2:fresh",
            "p[style-name='二级标题'] => h2:fresh",
            "p[style-name='Heading 2'] => h2:fresh",
            "p[style-name='标题 3'] => h3:fresh",
            "p[style-name='标题3'] => h3:fresh",
            "p[style-name='三级标题'] => h3:fresh",
            "p[style-name='Heading 3'] => h3:fresh",
            "p[style-name='引用'] => blockquote:fresh",
            "p[style-name='Quote'] => blockquote:fresh",
          ],
          includeDefaultStyleMap: true,
          ignoreEmptyParagraphs: true,
        },
      )
      .then(function (result) {
        var sections = sectionsFromMammothHtml(result.value, documentName);
        if (!sections.length) {
          throw new Error("文档中没有可导入的正文");
        }
        state.editorDirty = false;
        state.bodyDirty = false;
        state.model = normalizeModel({
          version: 1,
          name: documentName.replace(/\.docx$/i, ""),
          updatedAt: new Date().toISOString(),
          sections: sections,
          site: state.model.site,
        });
        state.chapterIndex = 0;
        state.readerFrameIndex = -1;
        state.lastRenderSignature = "";
        loadEditorSection(0);
        renderFrameExperience(true);
        state.saveKind = "word-import";
        return saveCurrentDocument().then(function (saved) {
          if (!saved) throw new Error("文稿已导入编辑器，发布保存待重试");
          var warningCount =
            result && Array.isArray(result.messages)
              ? result.messages.length
              : 0;
          setStatus(
            "已导入 " +
              sections.length +
              " 个一级标题章节；" +
              (warningCount
                ? "有 " + warningCount + " 条格式提示，正文已安全简化。"
                : "已自动映射到 76 帧。"),
            "saved",
          );
          return {
            sections: sections.length,
            warnings: warningCount,
            name: state.model.name,
          };
        });
      });
  }

  function readFileAsArrayBuffer(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      var timeout = window.setTimeout(function () {
        try {
          reader.abort();
        } catch (error) {}
        reject(new Error("读取文件超时"));
      }, 20000);
      reader.onload = function () {
        window.clearTimeout(timeout);
        resolve(reader.result);
      };
      reader.onerror = function () {
        window.clearTimeout(timeout);
        reject(reader.error || new Error("无法读取文件"));
      };
      reader.onabort = function () {
        window.clearTimeout(timeout);
      };
      reader.readAsArrayBuffer(file);
    });
  }

  function fontFamilyForRole(role) {
    return role === "english"
      ? "AgentEnglishUploaded"
      : "AgentChineseUploaded";
  }

  function updateChineseFontStatus(title) {
    if (state.fontFaces.chinese) return;
    document.documentElement.dataset.titleChineseFont = "lanting-jixu-complete";
    var status = document.querySelector("#agent-font-chinese-status");
    if (!status) return;
    var manifest = state.titleFontCoverage;
    var text = "中文标题使用已筛选的兰亭集序书法字体；英文字体保持原样。";
    if (manifest) {
      text += "包含 " + manifest.visibleCharacters +
        " 个有效汉字；范围外缺字使用楷体。";
      var characters = Array.from(new Set(Array.from(String(title || "")).filter(function (character) {
        var codepoint = character.codePointAt(0);
        return codepoint >= 0x4e00 && codepoint <= 0x9fff;
      })));
      if (characters.length) {
        var supported = new Set(manifest.visibleCodepoints);
        var fallback = characters.filter(function (character) {
          return !supported.has(character.codePointAt(0));
        }).join("");
        text += fallback
          ? "当前标题楷体补字：" + fallback + "。"
          : "当前标题汉字均有兰亭序字形。";
      }
    } else {
      text += "空字形已从网页字体范围中排除。";
    }
    if (status.textContent !== text) status.textContent = text;
  }

  function loadChineseFontCoverage() {
    return fetch("./assets/fonts/lanting-title-coverage.json", { cache: "no-cache" })
      .then(function (response) {
        if (!response.ok) throw new Error("Font coverage manifest missing");
        return response.json();
      })
      .then(function (manifest) {
        if (!Array.isArray(manifest.visibleCodepoints)) throw new Error("Invalid font coverage manifest");
        state.titleFontCoverage = manifest;
        updateChineseFontStatus("");
        return manifest;
      })
      .catch(function () {
        updateChineseFontStatus("");
        return null;
      });
  }

  function applyFontRecord(role, record) {
    if (
      !record ||
      !record.blob ||
      typeof window.FontFace !== "function" ||
      !document.fonts
    ) {
      return Promise.resolve(false);
    }
    var family = fontFamilyForRole(role);
    return readFileAsArrayBuffer(record.blob)
      .then(function (arrayBuffer) {
        return new FontFace(family, arrayBuffer).load();
      })
      .then(function (loaded) {
        if (state.fontFaces[role]) {
          try {
            document.fonts.delete(state.fontFaces[role]);
          } catch (error) {}
        }
        document.fonts.add(loaded);
        state.fontFaces[role] = loaded;
        document.documentElement.style.setProperty(
          role === "english"
            ? "--agent-title-en-font"
            : "--agent-title-cn-font",
          '"' + family + '", ' + DEFAULT_FONT_STACKS[role],
        );
        if (role === "chinese") {
          document.documentElement.dataset.titleChineseFont = "uploaded-preview";
          var fontStatus = document.querySelector("#agent-font-chinese-status");
          if (fontStatus) {
            fontStatus.textContent =
              "当前浏览器预览：" + record.name +
              "。点击恢复可切回已接入的兰亭集序书法字体。";
          }
        }
        return true;
      })
      .catch(function () {
        return false;
      });
  }

  function importFont(role, file) {
    if (!canEdit()) return;
    if (!file) return;
    if (file.size > 32 * 1024 * 1024) {
      setStatus("字体文件超过 32 MB，请先压缩或转换为 WOFF2。", "error");
      return;
    }
    var record = {
      name: file.name,
      type: file.type || "font/ttf",
      blob: file,
      savedAt: new Date().toISOString(),
    };
    applyFontRecord(role, record).then(function (loaded) {
      if (!loaded) {
        setStatus("字体无法加载，请确认文件为 TTF、OTF、WOFF 或 WOFF2。", "error");
        return;
      }
      databasePut(FONT_KEYS[role], record).then(function () {
        setStatus(
          (role === "english" ? "英文字体" : "中文书法字体") +
            "已应用并保存。",
          "saved",
        );
      });
    });
  }

  function resetFonts() {
    if (!canEdit()) return;
    ["english", "chinese"].forEach(function (role) {
      if (state.fontFaces[role] && document.fonts) {
        try {
          document.fonts.delete(state.fontFaces[role]);
        } catch (error) {}
      }
      state.fontFaces[role] = null;
      document.documentElement.style.setProperty(
        role === "english"
          ? "--agent-title-en-font"
          : "--agent-title-cn-font",
        DEFAULT_FONT_STACKS[role],
      );
      databaseDelete(FONT_KEYS[role]);
      if (role === "chinese") {
        updateChineseFontStatus(state.model && state.model.sections[state.chapterIndex].title);
      }
    });
    setStatus("已恢复网站默认字体。", "saved");
  }

  function loadStoredFonts() {
    return Promise.all(
      ["english", "chinese"].map(function (role) {
        return databaseGet(FONT_KEYS[role]).then(function (record) {
          return applyFontRecord(role, record);
        });
      }),
    );
  }

  function formatEditor(command, value) {
    if (!canEdit() || !state.quill) return;
    if (command === "undo" || command === "redo") {
      state.quill.history[command]();
      return;
    }
    var range = state.quill.getSelection(true);
    if (!range) return;
    var formats = state.quill.getFormat(range);
    if (command === "formatBlock") {
      if (value === "H2" || value === "H3") {
        state.quill.format("header", Number(value.slice(1)), "user");
      } else if (value === "BLOCKQUOTE") {
        state.quill.format("blockquote", !formats.blockquote, "user");
      } else {
        state.quill.format("header", false, "user");
        state.quill.format("blockquote", false, "user");
        state.quill.format("code-block", false, "user");
      }
    } else if (command === "bold" || command === "italic") {
      state.quill.format(command, !formats[command], "user");
    } else if (command === "insertUnorderedList") {
      state.quill.format("list", formats.list === "bullet" ? false : "bullet", "user");
    } else if (command === "createLink") {
      var link = window.prompt("输入链接地址（https://…）");
      if (link && /^(https?:|mailto:)/i.test(link)) state.quill.format("link", link, "user");
    } else if (command === "code") {
      state.quill.format("code-block", !formats["code-block"], "user");
    }
  }

  function applySiteSettings() {
    if (!state.model) return;
    var site = state.model.site;
    document.title = site.name;
    document.documentElement.style.setProperty("--agent-article-width", site.articleWidth + "px");
    document.documentElement.style.setProperty("--agent-body-size", site.bodySize + "px");
    document.documentElement.style.setProperty("--agent-body-leading", String(site.lineHeight));
    document.documentElement.style.setProperty("--agent-body-ink", site.ink);
    applySiteCopy();
    if (site.scene && state.appliedScene !== JSON.stringify(site.scene)) {
      if (window.experienceControls && window.butterflyStyle && window.dynamicBackground) {
        if (site.scene.experience) window.experienceControls.update(site.scene.experience);
        if (site.scene.style) window.butterflyStyle.update(site.scene.style);
        if (site.scene.background) window.dynamicBackground.update(site.scene.background);
        state.appliedScene = JSON.stringify(site.scene);
      } else {
        clearTimeout(state.sceneWait);
        state.sceneWait = setTimeout(applySiteSettings, 200);
      }
    }
  }

  function applySiteCopy() {
    if (!state.model) return;
    var site = state.model.site;
    Object.keys(site.copy).forEach(function (selector) {
      if (!selector.startsWith("#app ") && !selector.startsWith("#")) return;
      try {
        var element = document.querySelector(selector);
        if (element && !element.closest("#agent-document-studio, #agent-admin-login") &&
            !element.querySelector("input,canvas,script,button,textarea")) {
          var text = String(site.copy[selector]).slice(0, 1200);
          if (element.textContent !== text) element.textContent = text;
        }
      } catch (_) {}
    });
  }

  function syncSettingsForm() {
    if (!state.model) return;
    var site = state.model.site;
    elements.siteName.value = site.name;
    [
      [elements.siteWidth, "articleWidth"],
      [elements.siteSize, "bodySize"],
      [elements.siteLeading, "lineHeight"],
      [elements.siteBackground, "butterflyOpacity"],
    ].forEach(function (pair) {
      pair[0].value = site[pair[1]];
      pair[0].nextElementSibling.textContent = site[pair[1]];
    });
    elements.siteInk.value = site.ink;
  }

  async function replaceDocument(documentModel) {
    if (!canEdit()) return;
    endInlineEdit({ save: false });
    clearTimeout(state.saveTimer);
    state.saveTimer = 0;
    state.editorDirty = false;
    state.bodyDirty = false;
    state.model = normalizeModel(documentModel);
    state.chapterIndex = Math.min(state.chapterIndex, state.model.sections.length - 1);
    state.readerFrameIndex = -1;
    state.lastRenderSignature = "";
    applySiteSettings();
    loadEditorSection(state.chapterIndex);
    syncSettingsForm();
    renderFrameExperience(true);
  }

  function downloadModel(model, fileName) {
    var url = URL.createObjectURL(new Blob([JSON.stringify(model, null, 2)], { type: "application/json" }));
    var anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = fileName;
    anchor.click();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  async function refreshHistory(before) {
    if (!canEdit()) return;
    elements.historyStatus.textContent = "正在读取版本…";
    try {
      var result = await window.butterflyAdmin.history(before);
      if (!before) elements.historyList.replaceChildren();
      state.nextHistoryBefore = result.nextBefore;
      elements.historyMore.hidden = !result.nextBefore;
      result.entries.forEach(function (entry) {
        var button = document.createElement("button");
        button.type = "button";
        button.className = "agent-history-entry";
        var label = document.createElement("strong");
        label.textContent = "#" + entry.id + (entry.id === result.revision ? " · 当前" : "") + " · " + entry.kind;
        var detail = document.createElement("small");
        detail.textContent = new Date(entry.created_at).toLocaleString("zh-CN") + " · " + (entry.note || "自动保存");
        button.append(label, detail);
        button.addEventListener("click", function () { previewHistory(entry.id); });
        elements.historyList.appendChild(button);
      });
      elements.historyStatus.textContent = "当前版本 #" + result.revision + " · 历史记录按时间保留";
    } catch (error) { elements.historyStatus.textContent = error.message; }
  }

  async function previewHistory(id) {
    try {
      var version = await window.butterflyAdmin.version(id);
      state.selectedVersion = version;
      elements.historyPreview.hidden = false;
      elements.historyPreviewTitle.textContent = "版本 #" + id + " · " + new Date(version.created_at).toLocaleString("zh-CN");
      var old = normalizeModel(version.document);
      var current = state.model;
      var changes = [];
      var oldById = new Map(old.sections.map(function (chapter) { return [chapter.id, chapter]; }));
      current.sections.forEach(function (chapter, index) {
        var previous = oldById.get(chapter.id);
        if (!previous) changes.push("新增：" + chapter.title);
        else {
          if (chapter.title !== previous.title) changes.push("标题：" + previous.title + " → " + chapter.title);
          if (chapter.english !== previous.english) changes.push("英文标题：" + chapter.title);
          if (chapter.group !== previous.group) changes.push("所属分组：" + chapter.title);
          if (chapter.body !== previous.body) changes.push("正文修改：" + chapter.title);
          if (old.sections.indexOf(previous) !== index) changes.push("顺序修改：" + chapter.title);
          oldById.delete(chapter.id);
        }
      });
      oldById.forEach(function (chapter) { changes.push("已删除：" + chapter.title); });
      if (JSON.stringify(old.site) !== JSON.stringify(current.site)) changes.push("全站排版 / 场景 / 页面文字设置已修改");
      elements.historyDiff.replaceChildren();
      changes.forEach(function (change) {
        var paragraph = document.createElement("p");
        paragraph.textContent = change;
        elements.historyDiff.appendChild(paragraph);
      });
      if (!changes.length) elements.historyDiff.textContent = "与当前内容一致。";
      elements.historyPreviewCopy.innerHTML =
        "<h4>" + escapeHtml(old.sections[0].title) + "</h4>" +
        sanitizeHtml(old.sections[0].body);
    } catch (error) { elements.historyStatus.textContent = error.message; }
  }

  function visualSelector(element) {
    var segments = [];
    for (var node = element; node && node.id !== "app"; node = node.parentElement) {
      if (node.id) {
        segments.unshift("#" + CSS.escape(node.id));
        break;
      }
      var siblings = Array.from(node.parentElement.children).filter(function (item) {
        return item.tagName === node.tagName;
      });
      segments.unshift(node.tagName.toLowerCase() + ":nth-of-type(" + (siblings.indexOf(node) + 1) + ")");
    }
    return segments[0] && segments[0][0] === "#" ? segments.join(" > ") : "#app " + segments.join(" > ");
  }

  function bindAdminStudio() {
    [
      ["historyPanel", "agent-history-panel"], ["historyNote", "agent-history-note"],
      ["historyList", "agent-history-list"], ["historyStatus", "agent-history-status"],
      ["historyMore", "agent-history-more"], ["historyPreview", "agent-history-preview"],
      ["historyPreviewTitle", "agent-history-preview-title"], ["historyDiff", "agent-history-diff"],
      ["historyPreviewCopy", "agent-history-preview-copy"], ["sitePanel", "agent-site-settings"],
      ["siteName", "agent-site-name"], ["siteWidth", "agent-site-width"],
      ["siteSize", "agent-site-size"], ["siteLeading", "agent-site-leading"],
      ["siteBackground", "agent-site-background"], ["siteInk", "agent-site-ink"],
    ].forEach(function (pair) { elements[pair[0]] = document.getElementById(pair[1]); });
    elements.source = document.querySelector("#agent-document-source");
    document.querySelector("#agent-document-source-save").addEventListener("click", function () {
      if (!canEdit()) return;
      commitEditorToModel();
      state.model.sections[state.chapterIndex].body = sanitizeHtml(elements.source.value);
      state.editorDirty = false;
      state.bodyDirty = false;
      loadEditorSection(state.chapterIndex);
      state.readerFrameIndex = -1;
      state.lastRenderSignature = "";
      renderFrameExperience(true);
      state.saveKind = "article-structure";
      scheduleSave("正文结构已应用。");
    });
    document.querySelector("#agent-document-image").addEventListener("click", function () {
      if (canEdit()) document.querySelector("#agent-document-image-file").click();
    });
    document.querySelector("#agent-document-image-file").addEventListener("change", function (event) {
      var file = event.target.files[0];
      if (!canEdit() || !file) return;
      if (file.size > 4 * 1024 * 1024 || !/^image\/(png|jpeg|webp|gif)$/.test(file.type)) {
        setStatus("请选择 4 MB 以内的 PNG、JPEG、WebP 或 GIF。", "error");
        return;
      }
      var reader = new FileReader();
      reader.onload = function () {
        var range = state.quill.getSelection(true) || { index: state.quill.getLength() - 1 };
        state.quill.insertEmbed(range.index, "image", reader.result, "user");
      };
      reader.readAsDataURL(file);
      event.target.value = "";
    });
    document.querySelector("#agent-history-open").addEventListener("click", function () {
      elements.historyPanel.hidden = !elements.historyPanel.hidden;
      if (!elements.historyPanel.hidden) {
        refreshHistory();
        elements.historyPanel.scrollIntoView({ block: "start", behavior: "smooth" });
      }
    });
    document.querySelector("#agent-history-close").addEventListener("click", function () { elements.historyPanel.hidden = true; });
    elements.historyMore.addEventListener("click", function () { refreshHistory(state.nextHistoryBefore); });
    document.querySelector("#agent-history-checkpoint").addEventListener("click", async function () {
      if (!canEdit()) return;
      state.saveKind = "checkpoint";
      if (await saveCurrentDocument()) refreshHistory();
    });
    document.querySelector("#agent-history-restore").addEventListener("click", async function () {
      if (!canEdit() || !state.selectedVersion) return;
      var id = state.selectedVersion.id;
      if (!confirm("恢复版本 #" + id + "？当前内容先保存，恢复结果形成一个新版本。")) return;
      try {
        if (!await saveCurrentDocument()) return;
        var result = await window.butterflyAdmin.restore(id);
        await replaceDocument(result.document);
        state.savedSignature = JSON.stringify([state.model.name, state.model.sections, state.model.site]);
        setStatus("已恢复版本 #" + id + " · 当前新版本 #" + result.revision, "saved");
        await refreshHistory();
      } catch (error) { setStatus(error.message, "error"); }
    });
    document.querySelector("#agent-history-download").addEventListener("click", function () {
      if (state.selectedVersion) downloadModel(state.selectedVersion.document, "Butterfly-version-" + state.selectedVersion.id + ".json");
    });
    document.querySelector("#agent-site-open").addEventListener("click", function () {
      elements.sitePanel.hidden = !elements.sitePanel.hidden;
      syncSettingsForm();
      if (!elements.sitePanel.hidden) elements.sitePanel.scrollIntoView({ block: "start", behavior: "smooth" });
    });
    document.querySelector("#agent-site-close").addEventListener("click", function () { elements.sitePanel.hidden = true; });
    [
      [elements.siteName, "name"], [elements.siteWidth, "articleWidth"],
      [elements.siteSize, "bodySize"], [elements.siteLeading, "lineHeight"],
      [elements.siteBackground, "butterflyOpacity"], [elements.siteInk, "ink"],
    ].forEach(function (pair) {
      pair[0].addEventListener("input", function () {
        if (!canEdit()) return;
        state.model.site[pair[1]] = pair[0].type === "range" ? Number(pair[0].value) : pair[0].value;
        state.model.site = normalizeSite(state.model.site);
        if (pair[0].type === "range") pair[0].nextElementSibling.textContent = pair[0].value;
        applySiteSettings();
        setReadProgress(state.readProgress, "site-settings");
        state.saveKind = "site-settings";
        scheduleSave("全站设置已修改。");
      });
    });
    document.querySelector("#agent-site-scene-save").addEventListener("click", function () {
      if (!canEdit() || !window.experienceControls) return;
      var experience = Object.assign({}, window.experienceControls.config);
      delete experience.timePhase;
      state.model.site.scene = {
        experience: experience,
        style: Object.assign({}, window.butterflyStyle.config),
        background: window.dynamicBackground.getConfig(),
      };
      state.saveKind = "scene";
      scheduleSave("场景参数已加入当前版本。");
    });
    document.querySelector("#agent-site-visual-edit").addEventListener("click", function (event) {
      if (!canEdit()) return;
      state.visualEditing = !state.visualEditing;
      event.currentTarget.setAttribute("aria-pressed", String(state.visualEditing));
      document.body.classList.toggle("is-agent-visual-edit", state.visualEditing);
      if (state.visualEditing) closeStudio();
    });
    document.addEventListener("click", function (event) {
      if (!state.visualEditing || !canEdit()) return;
      var target = event.target;
      if (target.closest("#agent-document-studio, #agent-admin-login, #agent-admin-exit")) return;
      if (!target.closest("#app")) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (target.closest("#agent-title-layer, #agent-article-reader")) {
        state.visualEditing = false;
        document.body.classList.remove("is-agent-visual-edit");
        openStudio();
        return;
      }
      if (target.tagName === "CANVAS") {
        state.visualEditing = false;
        document.body.classList.remove("is-agent-visual-edit");
        openStudio();
        elements.sitePanel.hidden = false;
        syncSettingsForm();
        return;
      }
      if (!target.children.length && target.textContent.trim()) {
        var text = prompt("编辑页面文字", target.textContent.trim());
        if (text !== null) {
          state.model.site.copy[visualSelector(target)] = text.slice(0, 1200);
          applySiteSettings();
          state.saveKind = "page-copy";
          scheduleSave("页面文字已修改。");
        }
      }
    }, true);
    ["pointerdown", "pointerup"].forEach(function (type) {
      window.addEventListener(type, function (event) {
        if (state.visualEditing && canEdit() &&
            !event.target.closest("#agent-document-studio, #agent-admin-exit")) {
          event.stopImmediatePropagation();
        }
      }, true);
    });
    document.querySelector("#agent-local-draft-import").addEventListener("click", async function () {
      if (!canEdit() || !confirm("导入当前浏览器之前保存的文稿？当前公开版本继续保留在历史中。")) return;
      await state.legacyMigration;
      var local = await loadStoredModel();
      var original = await databaseGet("legacy-document");
      if (original) local = normalizeModel(original);
      await replaceDocument(local);
      state.saveKind = "local-import";
      await saveCurrentDocument();
    });
    document.querySelector("#agent-json-import").addEventListener("click", function () {
      if (canEdit()) document.querySelector("#agent-json-file").click();
    });
    document.querySelector("#agent-json-file").addEventListener("change", async function (event) {
      var file = event.target.files[0];
      if (!canEdit() || !file) return;
      try {
        var model = JSON.parse(await file.text());
        if (!Array.isArray(model.sections) || !model.sections.length) throw new Error("备份格式不匹配");
        await replaceDocument(model);
        state.saveKind = "backup-import";
        await saveCurrentDocument();
      } catch (error) { setStatus(error.message, "error"); }
      event.target.value = "";
    });
    window.addEventListener("butterfly-admin-change", function () {
      state.quill.enable(canEdit());
      if (!canEdit()) {
        endInlineEdit({ save: false });
        clearTimeout(state.saveTimer);
        state.saveQueued = false;
        elements.studio.hidden = true;
        elements.studio.setAttribute("aria-hidden", "true");
        elements.toggle.setAttribute("aria-expanded", "false");
        var panel = document.querySelector(".style-panel");
        if (panel) panel.hidden = true;
        state.visualEditing = false;
        document.body.classList.remove("is-agent-document-open", "is-parameter-panel-visible", "is-agent-visual-edit");
      }
    });
    state.quill.enable(canEdit());
    window.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && state.visualEditing) {
        state.visualEditing = false;
        document.body.classList.remove("is-agent-visual-edit");
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    }, true);
  }

  function renderReader(frameIndex, force) {
    if (state.inlineEditFrame === frameIndex) return;
    var mapped = sectionForFrame(frameIndex);
    if (!force && state.readerFrameIndex === frameIndex) return;
    state.readerFrameIndex = frameIndex;
    elements.readerFrame.textContent =
      "FRAME " +
      (String(frameIndex + 1).padStart
        ? String(frameIndex + 1).padStart(2, "0")
        : frameIndex + 1) +
      " / " +
      FRAME_COUNT +
      " · CHAPTER " +
      (mapped.sectionIndex + 1);
    elements.readerTitle.textContent = mapped.section.title;
    elements.readerEnglish.textContent = mapped.section.english;
    elements.readerEyebrow.textContent = mapped.section.group || "AGENT FIELD NOTES";
    elements.readerBody.innerHTML = sanitizeHtml(mapped.section.body);
    elements.readerViewport.scrollTop = 0;
  }

  function commitInlineToModel() {
    if (!canEdit() || state.inlineEditFrame <= 0 || !state.model) return;
    var mapped = sectionForFrame(state.inlineEditFrame);
    if (mapped.sectionIndex < 0) return;
    state.chapterIndex = mapped.sectionIndex;
    if (state.inlineDirty) {
      mapped.section.title = elements.readerTitle.textContent.trim() ||
        "未命名章节 " + (mapped.sectionIndex + 1);
      mapped.section.english = elements.readerEnglish.textContent.trim();
      mapped.section.body = sanitizeHtml(elements.readerBody.innerHTML);
      state.inlineDirty = false;
    }
    elements.titleInput.value = mapped.section.title;
    elements.englishInput.value = mapped.section.english;
    if (elements.source) elements.source.value = mapped.section.body;
    state.editorDirty = false;
    state.bodyDirty = false;
    state.lastRenderSignature = "";
    renderFrameExperience(true);
  }

  function focusInlineCaret(point) {
    if (state.inlineEditFrame <= 0) return;
    var candidates = [elements.readerTitle, elements.readerEnglish, elements.readerBody];
    var range = null;
    if (point && document.caretRangeFromPoint) {
      range = document.caretRangeFromPoint(point.x, point.y);
    } else if (point && document.caretPositionFromPoint) {
      var position = document.caretPositionFromPoint(point.x, point.y);
      if (position) {
        range = document.createRange();
        range.setStart(position.offsetNode, position.offset);
        range.collapse(true);
      }
    }
    var target = range && candidates.find(function (element) {
      return element.contains(range.startContainer);
    });
    if (!target) {
      target = point ? candidates.reduce(function (closest, element) {
        var rect = element.getBoundingClientRect();
        var distance = Math.max(rect.top - point.y, point.y - rect.bottom, 0);
        return !closest || distance < closest.distance ? { element: element, distance: distance } : closest;
      }, null).element : elements.readerBody;
      range = document.createRange();
      range.selectNodeContents(target);
      range.collapse(true);
    }
    target.focus({ preventScroll: true });
    var selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  }

  function beginInlineEdit(point) {
    if (!canEdit() || !state.model) return false;
    var view = window.butterflyTimelineDocumentBridge.getViewState();
    if (!view.frameInspectActive || view.frameIndex <= 0 ||
        (point && point.frame !== view.frameIndex)) return false;
    renderFrameExperience(true);
    if (state.inlineEditFrame === view.frameIndex) {
      focusInlineCaret(point);
      return true;
    }
    commitEditorToModel();
    loadEditorSection(sectionForFrame(view.frameIndex).sectionIndex);
    renderReader(view.frameIndex, true);
    state.inlineEditFrame = view.frameIndex;
    state.inlineDirty = false;
    document.body.classList.add("is-agent-inline-edit");
    [elements.readerTitle, elements.readerEnglish, elements.readerBody].forEach(function (element) {
      element.contentEditable = "true";
      element.spellcheck = true;
    });
    elements.inlineTools.hidden = false;
    elements.inlineStatus.textContent = "正在编辑 · Ctrl+S 保存 · Esc 完成";
    elements.inlineStatus.dataset.state = "idle";
    setReadProgress(1, "admin-double-click-inline-edit");
    requestAnimationFrame(function () { focusInlineCaret(point); });
    return true;
  }

  function endInlineEdit(options) {
    if (state.inlineEditFrame <= 0 || state.inlineEnding) return Promise.resolve(true);
    state.inlineEnding = true;
    var index = sectionForFrame(state.inlineEditFrame).sectionIndex;
    var dirty = state.inlineDirty || state.editorDirty;
    commitInlineToModel();
    state.inlineEditFrame = -1;
    state.inlineDirty = false;
    state.inlineEnding = false;
    document.body.classList.remove("is-agent-inline-edit");
    [elements.readerTitle, elements.readerEnglish, elements.readerBody].forEach(function (element) {
      element.contentEditable = "false";
      if (document.activeElement === element) element.blur();
    });
    elements.inlineTools.hidden = true;
    if (state.model && index >= 0) loadEditorSection(index);
    if (canEdit() && dirty && (!options || options.save !== false)) {
      state.saveKind = "inline-edit";
      return saveCurrentDocument();
    }
    return Promise.resolve(true);
  }

  async function finishInlineEdit() {
    if (await saveCurrentDocument() !== false) endInlineEdit({ save: false });
  }

  function bindInlineEditing() {
    elements.inlineTools = document.querySelector("#agent-inline-edit-tools");
    elements.inlineStatus = document.querySelector("#agent-inline-edit-status");
    document.querySelector("#agent-inline-edit-finish").addEventListener("click", finishInlineEdit);
    [elements.readerTitle, elements.readerEnglish, elements.readerBody].forEach(function (element) {
      element.addEventListener("input", function () {
        if (!canEdit() || state.inlineEditFrame <= 0) return;
        state.inlineDirty = true;
        state.saveKind = "inline-edit";
        scheduleSave("正在编辑…");
      });
      element.addEventListener("paste", function (event) {
        if (!canEdit() || state.inlineEditFrame <= 0) return;
        event.preventDefault();
        var selection = window.getSelection();
        if (!selection.rangeCount || !element.contains(selection.anchorNode)) return;
        var range = selection.getRangeAt(0);
        range.deleteContents();
        var html = event.clipboardData.getData("text/html");
        var text = event.clipboardData.getData("text/plain");
        var fragment;
        if (element === elements.readerBody && html) {
          var template = document.createElement("template");
          template.innerHTML = sanitizeHtml(html);
          fragment = template.content;
        } else {
          fragment = document.createDocumentFragment();
          fragment.appendChild(document.createTextNode(text));
        }
        var last = fragment.lastChild;
        range.insertNode(fragment);
        if (last) range.setStartAfter(last);
        range.collapse(true);
        selection.removeAllRanges();
        selection.addRange(range);
        state.inlineDirty = true;
        state.saveKind = "inline-edit";
        scheduleSave("正文已粘贴。");
      });
      if (element !== elements.readerBody) {
        element.addEventListener("keydown", function (event) {
          if (event.key === "Enter") {
            event.preventDefault();
            elements.readerBody.focus({ preventScroll: true });
          }
        });
      }
    });
    elements.reader.addEventListener("pointerdown", function (event) {
      if (state.inlineEditFrame > 0) event.stopPropagation();
    });
    elements.reader.addEventListener("pointerup", function (event) {
      if (state.inlineEditFrame > 0) event.stopPropagation();
    });
    elements.reader.addEventListener("dblclick", function (event) {
      if (canEdit() && state.inspectActive && state.frameIndex > 0 &&
          state.inlineEditFrame < 0) {
        event.preventDefault();
        beginInlineEdit({ frame: state.frameIndex, x: event.clientX, y: event.clientY });
      }
    });
  }

  function setReadProgress(value, source) {
    var progress = clamp(value, 0, 1);
    state.readProgress = progress;
    var textProgress = smoothstep(progress, 0.08, 0.62);
    var backgroundOpacity = state.model ? state.model.site.butterflyOpacity : 0.22;
    state.butterflyOpacity = 1 - (1 - backgroundOpacity) * smoothstep(progress, 0, 0.68);
    document.documentElement.style.setProperty(
      "--agent-reader-reveal",
      progress.toFixed(4),
    );
    document.documentElement.style.setProperty(
      "--agent-reader-text",
      textProgress.toFixed(4),
    );
    document.documentElement.style.setProperty(
      "--agent-reader-butterfly",
      state.butterflyOpacity.toFixed(4),
    );
    elements.reader.classList.toggle("is-readable", progress > 0.18);
    document.body.classList.toggle(
      "is-agent-reading",
      state.inspectActive && progress > 0.015,
    );
    elements.readerProgress.textContent =
      progress < 0.08
        ? "向下滚动阅读"
        : progress < 0.98
          ? "字迹显现 " + Math.round(progress * 100) + "%"
          : elements.readerViewport.scrollTop > 4
            ? "继续阅读"
            : "滚动正文 · 回到顶部后继续上滚可收起";
    if (state.canvas) {
      state.canvas.dataset.agentDocumentReadProgress = progress.toFixed(4);
      state.canvas.dataset.agentDocumentButterflyOpacity =
        state.butterflyOpacity.toFixed(4);
      state.canvas.dataset.agentDocumentReadSource = source || "internal";
    }
  }

  function handleFrameWheel(event, context) {
    if (state.frameIndex === 0) return false;
    if (!state.inspectActive || !state.initialized) return false;
    if (document.body.classList.contains("is-agent-document-open")) return true;
    var rawDelta =
      context && Number.isFinite(Number(context.deltaY))
        ? Number(context.deltaY)
        : Number(event && event.deltaY) || 0;
    if (!rawDelta) return state.readProgress > 0;
    var direction = Math.sign(rawDelta);
    var magnitude = Math.min(Math.abs(rawDelta), 240);
    var viewport = elements.readerViewport;
    if (state.inlineEditFrame > 0) {
      viewport.scrollTop = Math.max(0, viewport.scrollTop + rawDelta);
      return true;
    }

    if (direction > 0) {
      if (state.readProgress < 0.999) {
        setReadProgress(
          state.readProgress + Math.max(0.045, magnitude * 0.00155),
          "wheel-down-reveal",
        );
      } else if (viewport) {
        viewport.scrollTop += rawDelta;
        elements.readerProgress.textContent = "继续阅读";
      }
      return true;
    }

    if (viewport && viewport.scrollTop > 1) {
      viewport.scrollTop = Math.max(0, viewport.scrollTop + rawDelta);
      return true;
    }
    if (state.readProgress > 0.001) {
      setReadProgress(
        state.readProgress - Math.max(0.045, magnitude * 0.00155),
        "wheel-up-hide",
      );
      return true;
    }
    return false;
  }

  function setInspectActive(active, frameIndex) {
    if (!state.inlineEnding && state.inlineEditFrame > 0 &&
        (!active || frameIndex !== state.inlineEditFrame)) endInlineEdit();
    var changed = state.inspectActive !== active;
    var frameChanged = state.readerFrameIndex !== frameIndex;
    state.inspectActive = active;
    document.body.classList.toggle("is-agent-frame-inspect", active);
    elements.reader.setAttribute("aria-hidden", active && frameIndex > 0 ? "false" : "true");
    if (active && frameIndex > 0) {
      renderReader(frameIndex, changed || frameChanged);
      if (changed || frameChanged) {
        elements.readerViewport.scrollTop = 0;
        setReadProgress(0, "frame-open");
      }
    } else {
      state.readerFrameIndex = -1;
      if (frameIndex === 0) {
        elements.readerTitle.textContent = "";
        elements.readerEnglish.textContent = "";
        elements.readerBody.replaceChildren();
      }
      elements.readerViewport.scrollTop = 0;
      setReadProgress(0, "frame-close");
    }
  }

  function updateFlightDirection(eventX, eventY, flightDirection) {
    if (flightDirection) {
      state.directionX = flightDirection.indexOf("left") >= 0 ? -0.72 : 0.72;
      state.directionY = flightDirection.indexOf("up") >= 0 ? -0.7 : 0.7;
    } else if (
      Number.isFinite(eventX) &&
      Number.isFinite(eventY) &&
      Number.isFinite(state.lastEventX) &&
      Number.isFinite(state.lastEventY)
    ) {
      var deltaX = eventX - state.lastEventX;
      var deltaY = eventY - state.lastEventY;
      var length = Math.hypot(deltaX, deltaY);
      if (length > 1.5) {
        state.directionX = deltaX / length;
        state.directionY = deltaY / length;
      }
    }
    if (Number.isFinite(eventX)) state.lastEventX = eventX;
    if (Number.isFinite(eventY)) state.lastEventY = eventY;
  }

  function normalizedFrameAngle(value) {
    var angle = Number(value) || 0;
    while (angle > 90) angle -= 180;
    while (angle < -90) angle += 180;
    return angle;
  }

  function renderTitlePosition(
    frameIndex,
    eventX,
    eventY,
    providedComposition,
  ) {
    var width = Math.max(window.innerWidth, 1);
    var height = Math.max(window.innerHeight, 1);
    var bridge = window.butterflyTimelineDocumentBridge;
    var composition =
      providedComposition ||
      (bridge && typeof bridge.getFrameComposition === "function"
        ? bridge.getFrameComposition(frameIndex)
        : null);
    if (
      composition &&
      composition.visible &&
      composition.title &&
      Number.isFinite(composition.title.x) &&
      Number.isFinite(composition.title.y) &&
      composition.width > 1
    ) {
      var frameWidth = composition.width;
      var titleWidth = clamp(frameWidth * 0.43, 172, 520);
      var titleAngle = normalizedFrameAngle(composition.angle);
      var localTitleX = Number(composition.localTitle.x) || 0;
      var localTitleY = Number(composition.localTitle.y) || 0;
      document.documentElement.style.setProperty(
        "--agent-title-x",
        composition.title.x.toFixed(1) + "px",
      );
      document.documentElement.style.setProperty(
        "--agent-title-y",
        composition.title.y.toFixed(1) + "px",
      );
      document.documentElement.style.setProperty(
        "--agent-title-angle",
        titleAngle.toFixed(2) + "deg",
      );
      document.documentElement.style.setProperty(
        "--agent-title-width",
        titleWidth.toFixed(1) + "px",
      );
      document.documentElement.style.setProperty(
        "--agent-title-cn-size",
        clamp(frameWidth * 0.061, 27, 64).toFixed(1) + "px",
      );
      document.documentElement.style.setProperty(
        "--agent-title-en-size",
        clamp(frameWidth * 0.043, 22, 44).toFixed(1) + "px",
      );
      document.documentElement.style.setProperty(
        "--agent-title-align",
        localTitleX >= 0 ? "left" : "right",
      );
      elements.titleCurrent.dataset.frameQuadrant =
        (localTitleY >= 0 ? "upper" : "lower") +
        "-" +
        (localTitleX >= 0 ? "right" : "left");
      if (state.canvas) {
        state.canvas.dataset.agentDocumentTitlePlacement =
          "inside-frame-point-symmetry";
        state.canvas.dataset.agentDocumentFrameLocalButterfly = [
          composition.localButterfly.x,
          composition.localButterfly.y,
        ]
          .map(function (value) {
            return Number(value).toFixed(4);
          })
          .join(",");
        state.canvas.dataset.agentDocumentFrameLocalTitle = [
          composition.localTitle.x,
          composition.localTitle.y,
        ]
          .map(function (value) {
            return Number(value).toFixed(4);
          })
          .join(",");
        state.canvas.dataset.agentDocumentTitleFrameSize = [
          composition.width,
          composition.height,
        ]
          .map(function (value) {
            return Number(value).toFixed(1);
          })
          .join(",");
      }
      return composition;
    }

    var baseX = Number.isFinite(eventX) ? eventX : width * 0.5;
    var baseY = Number.isFinite(eventY) ? eventY : height * 0.48;
    var companionSignX = state.directionX <= 0 ? 1 : -1;
    var companionSignY = state.directionY <= 0 ? 1 : -1;
    var offsetX = companionSignX * clamp(width * 0.19, 130, 310);
    var offsetY = companionSignY * clamp(height * 0.18, 92, 190);
    var titleX = clamp(baseX + offsetX, width * 0.18, width * 0.82);
    var titleY = clamp(baseY + offsetY, height * 0.2, height * 0.8);
    var angle = clamp(
      (Math.atan2(-state.directionY, -state.directionX) * 180) / Math.PI,
      -180,
      180,
    );
    while (angle > 90) angle -= 180;
    while (angle < -90) angle += 180;
    angle = clamp(angle * 0.12, -8, 8);
    document.documentElement.style.setProperty(
      "--agent-title-x",
      titleX.toFixed(1) + "px",
    );
    document.documentElement.style.setProperty(
      "--agent-title-y",
      titleY.toFixed(1) + "px",
    );
    document.documentElement.style.setProperty(
      "--agent-title-angle",
      angle.toFixed(2) + "deg",
    );
    document.documentElement.style.setProperty(
      "--agent-title-width",
      "min(520px, 38vw)",
    );
    document.documentElement.style.setProperty(
      "--agent-title-cn-size",
      "clamp(31px, 4.1vw, 64px)",
    );
    document.documentElement.style.setProperty(
      "--agent-title-en-size",
      "clamp(25px, 2.7vw, 44px)",
    );
    document.documentElement.style.setProperty(
      "--agent-title-align",
      companionSignX > 0 ? "left" : "right",
    );
    if (state.canvas) {
      state.canvas.dataset.agentDocumentTitlePlacement =
        "screen-direction-fallback";
    }
    return null;
  }

  function renderOverviewTitles(frameIndex, amount, yaw) {
    var visible = amount > 0.38 && !state.inspectActive;
    elements.titleOverview.classList.toggle("is-visible", visible);
    elements.titleOverview.setAttribute("aria-hidden", visible ? "false" : "true");
    if (!visible) return;
    var children = elements.titleOverview.children;
    var bridge = window.butterflyTimelineDocumentBridge;
    var compositions =
      bridge && typeof bridge.getFrameCompositions === "function"
        ? bridge.getFrameCompositions()
        : [];
    var hasProjection =
      compositions &&
      compositions.length === FRAME_COUNT &&
      compositions.some(function (composition) {
        return composition && composition.visible;
      });
    var shown = 0;

    for (var resetIndex = 0; resetIndex < children.length; resetIndex += 1) {
      children[resetIndex].style.setProperty("--overview-title-opacity", "0");
      children[resetIndex].setAttribute("aria-hidden", "true");
      children[resetIndex].classList.remove("is-focus", "is-compact");
    }

    if (hasProjection) {
      var visibleFrames = compositions.filter(function (composition) {
        return (
          composition && composition.index > 0 &&
          composition.visible &&
          composition.title &&
          composition.title.x >= -80 &&
          composition.title.x <= window.innerWidth + 80 &&
          composition.title.y >= -80 &&
          composition.title.y <= window.innerHeight + 80
        );
      });
      var occupied = [];
      visibleFrames
        .sort(function (left, right) {
          return (
            Math.abs(left.index - frameIndex) -
            Math.abs(right.index - frameIndex)
          );
        })
        .forEach(function (composition) {
          var targetFrame = composition.index;
          var item = children[targetFrame];
          if (!item) return;
          var isFocus = targetFrame === frameIndex;
          var frameWidth = Math.max(Number(composition.width) || 0, 0);
          var frameHeight = Math.max(Number(composition.height) || 0, 0);
          if (!isFocus && (frameWidth < 94 || frameHeight < 72)) return;
          var x = composition.title.x;
          var y = composition.title.y;
          var titleWidth = clamp(frameWidth * 0.43, 72, 230);
          var titleHeight = clamp(frameHeight * 0.27, 24, 74);
          var collision = occupied.some(function (point) {
            return (
              Math.abs(point.x - x) <
                0.48 * (point.width + titleWidth) &&
              Math.abs(point.y - y) <
                0.48 * (point.height + titleHeight)
            );
          });
          if (collision && !isFocus) return;
          occupied.push({
            x: x,
            y: y,
            width: titleWidth,
            height: titleHeight,
          });
          var mapped = sectionForFrame(targetFrame);
          var distance = Math.abs(targetFrame - frameIndex);
          var opacity =
            clamp(1 - distance * 0.018, 0.2, 1) *
            amount *
            (isFocus ? 1 : 0.74);
          var scale = clamp(frameWidth / 420, isFocus ? 0.58 : 0.42, 1);
          item.style.setProperty("--overview-title-x", x.toFixed(1) + "px");
          item.style.setProperty("--overview-title-y", y.toFixed(1) + "px");
          item.style.setProperty(
            "--overview-title-angle",
            normalizedFrameAngle(composition.angle).toFixed(2) + "deg",
          );
          item.style.setProperty(
            "--overview-title-width",
            titleWidth.toFixed(1) + "px",
          );
          item.style.setProperty(
            "--overview-title-font-size",
            clamp(frameWidth * 0.047, isFocus ? 12 : 10, isFocus ? 24 : 19)
              .toFixed(1) + "px",
          );
          item.style.setProperty(
            "--overview-title-align",
            Number(composition.localTitle.x) >= 0 ? "left" : "right",
          );
          item.style.setProperty(
            "--overview-title-opacity",
            opacity.toFixed(3),
          );
          item.style.setProperty("--overview-title-scale", scale.toFixed(3));
          item.setAttribute("aria-hidden", "false");
          item.classList.toggle("is-focus", isFocus);
          item.classList.toggle("is-compact", frameWidth < 170);
          if (item.querySelector("strong").textContent !== mapped.section.title) {
            item.querySelector("strong").textContent = mapped.section.title;
          }
          var meta =
            "FRAME " +
            (String(targetFrame + 1).padStart
              ? String(targetFrame + 1).padStart(2, "0")
              : targetFrame + 1) +
            " · " +
            mapped.section.english;
          if (item.querySelector("small").textContent !== meta) {
            item.querySelector("small").textContent = meta;
          }
          shown += 1;
        });
    } else {
      var side = Number(yaw) < 0 ? -1 : 1;
      for (var slot = -4; slot <= 4; slot += 1) {
        var targetFrame = frameIndex + slot;
        if (targetFrame <= 0 || targetFrame >= FRAME_COUNT) continue;
        var item = children[targetFrame];
        if (!item) continue;
        var mapped = sectionForFrame(targetFrame);
        var distance = Math.abs(slot);
        var x = 50 + side * slot * 5.1;
        var y = 50 + slot * 7.6;
        var opacity = clamp(1 - distance * 0.16, 0.18, 1) * amount;
        var scale = clamp(1 - distance * 0.075, 0.62, 1);
        item.style.setProperty("--overview-title-x", x.toFixed(2) + "%");
        item.style.setProperty("--overview-title-y", y.toFixed(2) + "%");
        item.style.setProperty(
          "--overview-title-opacity",
          opacity.toFixed(3),
        );
        item.style.setProperty("--overview-title-scale", scale.toFixed(3));
        item.setAttribute("aria-hidden", "false");
        item.querySelector("strong").textContent = mapped.section.title;
        item.querySelector("small").textContent =
          "FRAME " +
          (String(targetFrame + 1).padStart
            ? String(targetFrame + 1).padStart(2, "0")
            : targetFrame + 1) +
          " · " +
          mapped.section.english;
        shown += 1;
      }
    }
    if (state.canvas) {
      state.canvas.dataset.agentDocumentFrameLayerCount = String(FRAME_COUNT);
      state.canvas.dataset.agentDocumentVisibleTitleLayers = String(shown);
      state.canvas.dataset.agentDocumentTitleProjection = hasProjection
        ? "all-76-frame-local-point-symmetry"
        : "nine-frame-fallback";
      state.canvas.dataset.agentDocumentTitleWritingBand = hasProjection
        ? "inside-each-frame-opposite-butterfly"
        : "fallback-opposite-flight-direction";
    }
  }

  function currentCanvasFrame(dataset, inspectActive) {
    var candidates = inspectActive
      ? [
          dataset.selectedFrameIndex,
          dataset.frameInspectBoundFrame,
          dataset.focusFrameIndex,
        ]
      : [
          dataset.timelineOverviewFocusFrame,
          dataset.timelineFrame,
          dataset.focusFrameIndex,
          dataset.landingFrameIndex,
        ];
    for (var index = 0; index < candidates.length; index += 1) {
      var value = Number(candidates[index]);
      if (Number.isFinite(value) && value >= 0) {
        return clamp(Math.round(value), 0, FRAME_COUNT - 1);
      }
    }
    return state.frameIndex;
  }

  function renderFrameExperience(force) {
    if (!state.canvas || !state.model || !elements.titleCurrent) return;
    var dataset = state.canvas.dataset;
    var inspectState = dataset.frameInspectState || "";
    var inspectActive =
      (dataset.interactionMode === "frame-inspect" ||
        state.canvas.classList.contains("is-frame-inspect")) &&
      inspectState !== "closed" &&
      inspectState !== "closing";
    var frameIndex = currentCanvasFrame(dataset, inspectActive);
    var overviewAmount = clamp(
      Number(dataset.timelineOverviewAmount || 0),
      0,
      1,
    );
    var eventX = Number(dataset.eventX);
    var eventY = Number(dataset.eventY);
    var yaw = Number(
      dataset.axisOrbitTargetYaw || dataset.frameInspectCapturedYaw || 0,
    );
    var bridge = window.butterflyTimelineDocumentBridge;
    var currentComposition =
      bridge && typeof bridge.getFrameComposition === "function"
        ? bridge.getFrameComposition(frameIndex)
        : null;
    var signature = [
      frameIndex,
      inspectActive ? 1 : 0,
      overviewAmount.toFixed(2),
      Number.isFinite(eventX) ? Math.round(eventX) : "x",
      Number.isFinite(eventY) ? Math.round(eventY) : "y",
      Math.round(yaw),
      currentComposition && currentComposition.title
        ? Math.round(currentComposition.title.x * 2) / 2
        : "tx",
      currentComposition && currentComposition.title
        ? Math.round(currentComposition.title.y * 2) / 2
        : "ty",
      currentComposition
        ? Math.round(currentComposition.width * 2) / 2
        : "tw",
      currentComposition
        ? Math.round(currentComposition.angle * 4) / 4
        : "ta",
      state.model.sections.length,
      state.model.updatedAt,
    ].join("|");
    state.frameIndex = frameIndex;
    updateFlightDirection(eventX, eventY, dataset.butterflyFlightDirection);
    renderTitlePosition(
      frameIndex,
      eventX,
      eventY,
      currentComposition,
    );
    if (!force && signature === state.lastRenderSignature) {
      if (overviewAmount > 0.38 && !inspectActive) {
        renderOverviewTitles(frameIndex, overviewAmount, yaw);
      }
      return;
    }
    state.lastRenderSignature = signature;

    var mapped = sectionForFrame(frameIndex);
    elements.titleFrame.textContent =
      (mapped.section.group ? mapped.section.group + " · FRAME " : "FRAME ") +
      (String(frameIndex + 1).padStart
        ? String(frameIndex + 1).padStart(2, "0")
        : frameIndex + 1) +
      " · CHAPTER " +
      (mapped.sectionIndex + 1);
    elements.titleCn.textContent = mapped.section.title;
    elements.titleEn.textContent = mapped.section.english;
    elements.titleCurrent.hidden = frameIndex === 0;

    var mode = dataset.interactionMode || "playback-ready";
    var titleVisible =
      frameIndex > 0 &&
      !inspectActive &&
      !document.body.classList.contains("is-agent-document-open") &&
      overviewAmount < 0.52 &&
      (mode === "playback-ready" || mode === "timeline-playback");
    document.documentElement.style.setProperty(
      "--agent-title-opacity",
      titleVisible ? "1" : "0",
    );
    renderOverviewTitles(frameIndex, overviewAmount, yaw);
    setInspectActive(inspectActive, frameIndex);
    if (state.canvas) {
      state.canvas.dataset.agentDocumentFrame = String(frameIndex);
      state.canvas.dataset.agentDocumentSection = String(mapped.sectionIndex);
      state.canvas.dataset.agentDocumentCycle = String(mapped.cycle);
      state.canvas.dataset.agentDocumentMapping =
        "intro-blank-then-heading-1-cyclic-75";
    }
  }

  function animationLoop() {
    state.raf = window.requestAnimationFrame(animationLoop);
    renderFrameExperience(false);
    applySiteCopy();
  }

  function attachCanvas() {
    var canvas = document.querySelector("#scene canvas");
    if (!canvas) {
      window.setTimeout(attachCanvas, 80);
      return;
    }
    state.canvas = canvas;
    renderFrameExperience(true);
    if (state.observer) state.observer.disconnect();
    state.observer = new MutationObserver(function () {
      renderFrameExperience(false);
    });
    state.observer.observe(canvas, {
      attributes: true,
      attributeFilter: [
        "data-interaction-mode",
        "data-frame-inspect-state",
        "data-selected-frame-index",
        "data-frame-inspect-bound-frame",
        "data-focus-frame-index",
        "data-timeline-frame",
        "data-timeline-overview-focus-frame",
        "data-timeline-overview-amount",
        "data-event-x",
        "data-event-y",
        "data-butterfly-flight-direction",
        "data-axis-orbit-target-yaw",
        "class",
      ],
    });
  }

  function createOverviewTitleElements() {
    var fragment = document.createDocumentFragment();
    for (var index = 0; index < FRAME_COUNT; index += 1) {
      var item = document.createElement("span");
      var title = document.createElement("strong");
      var meta = document.createElement("small");
      item.className = "agent-title-overview__item";
      item.dataset.frameIndex = String(index);
      item.setAttribute("aria-hidden", "true");
      item.appendChild(title);
      item.appendChild(meta);
      fragment.appendChild(item);
    }
    elements.titleOverview.textContent = "";
    elements.titleOverview.appendChild(fragment);
  }

  function cacheElements() {
    elements.titleLayer = document.querySelector("#agent-title-layer");
    elements.titleCurrent = document.querySelector("#agent-title-current");
    elements.titleFrame = document.querySelector("#agent-title-frame");
    elements.titleCn = document.querySelector("#agent-title-cn");
    elements.titleEn = document.querySelector("#agent-title-en");
    elements.titleOverview = document.querySelector("#agent-title-overview");
    elements.reader = document.querySelector("#agent-article-reader");
    elements.readerViewport = elements.reader.querySelector(
      ".agent-article-reader__viewport",
    );
    elements.readerFrame = document.querySelector("#agent-reader-frame");
    elements.readerProgress = document.querySelector("#agent-reader-progress");
    elements.readerTitle = document.querySelector("#agent-reader-title");
    elements.readerEnglish = document.querySelector("#agent-reader-english");
    elements.readerEyebrow = document.querySelector("#agent-reader-eyebrow");
    elements.readerBody = document.querySelector("#agent-reader-body");
    elements.toggle = document.querySelector("#agent-document-toggle");
    elements.studio = document.querySelector("#agent-document-studio");
    elements.close = document.querySelector("#agent-document-close");
    elements.upload = document.querySelector("#agent-document-upload");
    elements.export = document.querySelector("#agent-document-export");
    elements.fileInput = document.querySelector("#agent-document-file");
    elements.prev = document.querySelector("#agent-document-prev");
    elements.next = document.querySelector("#agent-document-next");
    elements.moveUp = document.querySelector("#agent-document-move-up");
    elements.moveDown = document.querySelector("#agent-document-move-down");
    elements.add = document.querySelector("#agent-document-add");
    elements.remove = document.querySelector("#agent-document-delete");
    elements.chapterStatus = document.querySelector(
      "#agent-document-chapter-status",
    );
    elements.titleInput = document.querySelector("#agent-document-title");
    elements.englishInput = document.querySelector("#agent-document-english");
    elements.groupInput = document.querySelector("#agent-document-group");
    elements.chapterSelect = document.querySelector("#agent-document-chapter-select");
    elements.editor = document.querySelector("#agent-document-editor");
    elements.status = document.querySelector("#agent-document-status");
    elements.reset = document.querySelector("#agent-document-reset");
    elements.save = document.querySelector("#agent-document-save");
    elements.fontEnglishUpload = document.querySelector(
      "#agent-font-english-upload",
    );
    elements.fontChineseUpload = document.querySelector(
      "#agent-font-chinese-upload",
    );
    elements.fontReset = document.querySelector("#agent-font-reset");
    elements.fontEnglishFile = document.querySelector(
      "#agent-font-english-file",
    );
    elements.fontChineseFile = document.querySelector(
      "#agent-font-chinese-file",
    );
  }

  function bindEvents() {
    elements.toggle.addEventListener("click", function () {
      if (elements.studio.hidden) openStudio();
      else closeStudio();
    });
    elements.close.addEventListener("click", closeStudio);
    elements.upload.addEventListener("click", function () {
      elements.fileInput.click();
    });
    elements.export.addEventListener("click", exportDocument);
    elements.fileInput.addEventListener("change", function () {
      importWordFile(elements.fileInput.files && elements.fileInput.files[0]);
    });
    elements.prev.addEventListener("click", function () {
      loadEditorSection(state.chapterIndex - 1);
    });
    elements.next.addEventListener("click", function () {
      loadEditorSection(state.chapterIndex + 1);
    });
    elements.moveUp.addEventListener("click", function () {
      moveSection(-1);
    });
    elements.moveDown.addEventListener("click", function () {
      moveSection(1);
    });
    elements.add.addEventListener("click", addSection);
    elements.remove.addEventListener("click", removeSection);
    elements.titleInput.addEventListener("input", function () {
      scheduleSave("一级标题已修改。");
    });
    elements.englishInput.addEventListener("input", function () {
      scheduleSave("英文标题已修改。");
    });
    elements.groupInput.addEventListener("input", function () {
      scheduleSave("所属分组已修改。");
    });
    elements.chapterSelect.addEventListener("change", function () {
      loadEditorSection(Number(elements.chapterSelect.value));
    });
    elements.save.addEventListener("click", saveCurrentDocument);
    elements.reset.addEventListener("click", function () {
      if (!canEdit()) return;
      if (
        !window.confirm(
          "恢复示例文稿会替换当前全部章节。建议先导出内容备份。是否继续？",
        )
      ) {
        return;
      }
      state.editorDirty = false;
      state.bodyDirty = false;
      state.model = createDefaultModel();
      state.model.site = normalizeSite(null);
      state.chapterIndex = 0;
      state.readerFrameIndex = -1;
      state.lastRenderSignature = "";
      loadEditorSection(0);
      renderFrameExperience(true);
      state.saveKind = "reset";
      saveCurrentDocument().then(function () {
        setStatus("示例文稿已恢复。", "saved");
      });
    });
    Array.prototype.forEach.call(
      document.querySelectorAll("[data-agent-format]"),
      function (button) {
        button.addEventListener("mousedown", function (event) {
          event.preventDefault();
        });
        button.addEventListener("click", function () {
          formatEditor(button.dataset.agentFormat, button.dataset.value);
        });
      },
    );
    elements.fontEnglishUpload.addEventListener("click", function () {
      elements.fontEnglishFile.click();
    });
    elements.fontChineseUpload.addEventListener("click", function () {
      elements.fontChineseFile.click();
    });
    elements.fontEnglishFile.addEventListener("change", function () {
      importFont(
        "english",
        elements.fontEnglishFile.files &&
          elements.fontEnglishFile.files[0],
      );
      elements.fontEnglishFile.value = "";
    });
    elements.fontChineseFile.addEventListener("change", function () {
      importFont(
        "chinese",
        elements.fontChineseFile.files &&
          elements.fontChineseFile.files[0],
      );
      elements.fontChineseFile.value = "";
    });
    elements.fontReset.addEventListener("click", resetFonts);

    elements.readerViewport.addEventListener(
      "wheel",
      function (event) {
        if (!state.inspectActive) return;
        var shouldHandle =
          state.readProgress < 0.999 ||
          (event.deltaY < 0 && elements.readerViewport.scrollTop <= 1);
        if (!shouldHandle) return;
        if (
          handleFrameWheel(event, {
            frameIndex: state.frameIndex,
            deltaY: event.deltaY,
            source: "reader",
          })
        ) {
          event.preventDefault();
          event.stopPropagation();
        }
      },
      { capture: true, passive: false },
    );
    elements.readerViewport.addEventListener("scroll", function () {
      if (state.readProgress >= 0.999) {
        elements.readerProgress.textContent =
          elements.readerViewport.scrollTop > 4
            ? "继续阅读"
            : "滚动正文 · 回到顶部后继续上滚可收起";
      }
    });

    window.addEventListener("keydown", function (event) {
      var target = event.target;
      var editing =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        (target && target.isContentEditable);
      if (canEdit() && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        event.stopImmediatePropagation();
        saveCurrentDocument();
        return;
      }
      if (event.key === "Escape" && state.inlineEditFrame > 0) {
        event.preventDefault();
        event.stopImmediatePropagation();
        finishInlineEdit();
        return;
      }
      if (
        canEdit() &&
        event.key.toLowerCase() === "d" &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey &&
        !editing
      ) {
        event.preventDefault();
        if (elements.studio.hidden) openStudio();
        else closeStudio();
      } else if (
        event.key === "Escape" &&
        !elements.studio.hidden
      ) {
        event.preventDefault();
        event.stopImmediatePropagation();
        closeStudio();
      }
    }, true);
    window.addEventListener("resize", function () {
      state.lastRenderSignature = "";
      renderFrameExperience(true);
    });
    window.addEventListener("beforeunload", function () {
      if (state.editorDirty) {
        commitEditorToModel();
        try {
          window.localStorage.setItem(
            FALLBACK_STORAGE_KEY,
            JSON.stringify(state.model),
          );
        } catch (error) {}
      }
    });
  }

  function initialize() {
    if (state.initialized) return;
    cacheElements();
    if (
      !elements.titleCurrent ||
      !elements.reader ||
      !elements.studio ||
      !elements.editor
    ) {
      return;
    }
    state.initialized = true;
    document.documentElement.dataset.titleChineseFont = "lanting-jixu-complete";
    state.legacyMigration = databaseGet(DOCUMENT_KEY).then(async function (old) {
      if (old && !await databaseGet("legacy-document")) {
        await databasePut("legacy-document", old);
      }
    });
    createOverviewTitleElements();
    initializeEditor();
    bindAdminStudio();
    bindInlineEditing();
    bindEvents();
    Promise.all([window.butterflyAdmin.ready, loadStoredFonts(), loadChineseFontCoverage()]).then(function (results) {
      state.model = normalizeModel(results[0] || createDefaultModel());
      state.savedSignature = JSON.stringify([state.model.name, state.model.sections, state.model.site]);
      applySiteSettings();
      document.documentElement.style.setProperty("--agent-title-cn-font", DEFAULT_FONT_STACKS.chinese);
      document.documentElement.style.setProperty("--agent-title-en-font", DEFAULT_FONT_STACKS.english);
      if (state.fontFaces.chinese) document.documentElement.style.setProperty(
        "--agent-title-cn-font", '"AgentChineseUploaded", ' + DEFAULT_FONT_STACKS.chinese,
      );
      if (state.fontFaces.english) document.documentElement.style.setProperty(
        "--agent-title-en-font", '"AgentEnglishUploaded", ' + DEFAULT_FONT_STACKS.english,
      );
      updateChineseFontStatus(state.model.sections[0].title);
      loadEditorSection(0);
      attachCanvas();
      setReadProgress(0, "startup");
      renderFrameExperience(true);
      if (!state.raf) animationLoop();
    });
  }

  window.butterflyDocumentExperience = {
    getTitleFontCoverage: function () {
      return state.titleFontCoverage ? JSON.parse(JSON.stringify(state.titleFontCoverage)) : null;
    },
    handleFrameWheel: handleFrameWheel,
    getButterflyOpacity: function () {
      return state.inspectActive ? state.butterflyOpacity : 1;
    },
    getReadProgress: function () {
      return state.readProgress;
    },
    getDocument: function () {
      return state.model
        ? JSON.parse(JSON.stringify(state.model))
        : null;
    },
    getDefaultDocument: function () { return normalizeModel(createDefaultModel()); },
    flush: function () { return saveCurrentDocument(); },
    beginInlineEdit: beginInlineEdit,
    endInlineEdit: endInlineEdit,
    isInlineEditing: function () { return state.inlineEditFrame > 0; },
    getFrameMap: function () {
      var result = [];
      for (var frameIndex = 0; frameIndex < FRAME_COUNT; frameIndex += 1) {
        var mapped = sectionForFrame(frameIndex);
        result.push({
          frameIndex: frameIndex,
          sectionIndex: mapped.sectionIndex,
          cycle: mapped.cycle,
          title: mapped.section.title,
          english: mapped.section.english,
          group: mapped.section.group || "",
        });
      }
      return result;
    },
    importWordArrayBuffer: function (arrayBuffer, fileName) {
      return importWordArrayBuffer(arrayBuffer, fileName);
    },
    openStudio: function () {
      if (state.initialized) openStudio();
    },
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initialize, { once: true });
  } else {
    initialize();
  }
})();
