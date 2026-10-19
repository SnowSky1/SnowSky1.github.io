(function () {
  "use strict";
  var token = sessionStorage.getItem("butterfly.admin.token") || "";
  var base = "";
  var authenticated = false;
  var serviceAvailable = false;
  var revision = 0;
  var publicDocument = null;
  var click = null;
  var primaryClick = null;
  var lastFocus = null;

  function notice() {
    document.body.classList.toggle("is-agent-admin", authenticated);
    document.querySelector("#agent-admin-exit").hidden = !authenticated;
    document.querySelector("#agent-document-toggle").hidden = !authenticated;
    window.dispatchEvent(new CustomEvent("butterfly-admin-change", {
      detail: { authenticated: authenticated, serviceAvailable: serviceAvailable },
    }));
  }

  async function request(path, method, value) {
    var headers = { Accept: "application/json" };
    if (value !== undefined) headers["Content-Type"] = "application/json";
    if (token) headers.Authorization = "Bearer " + token;
    var response = await fetch(base + path, {
      method: method || "GET",
      headers: headers,
      body: value === undefined ? undefined : JSON.stringify(value),
      cache: "no-store",
      credentials: "omit",
      signal: AbortSignal.timeout(15000),
    });
    var result;
    try { result = await response.json(); }
    catch (_) { throw new Error("管理服务尚未连接"); }
    if (!response.ok) {
      var error = new Error(result.error || "请求失败");
      error.status = response.status;
      if (response.status === 401 && path !== "/login") {
        token = "";
        authenticated = false;
        sessionStorage.removeItem("butterfly.admin.token");
        notice();
      }
      throw error;
    }
    return result;
  }

  var ready = (async function () {
    var staticOnly = false;
    try {
      var configResponse = await fetch("./site-config.json", { cache: "no-store" });
      var config = await configResponse.json();
      staticOnly = Boolean(config.staticOnly);
      base = (config.apiBase || new URL("./api", location.href).href).replace(/\/$/, "");
    } catch (_) {
      base = new URL("./api", location.href).href.replace(/\/$/, "");
    }
    try {
      if (staticOnly) throw new Error("静态作品预览");
      var result = await request("/document");
      publicDocument = result.document;
      revision = result.revision;
      serviceAvailable = true;
      if (token) authenticated = Boolean((await request("/session")).authenticated);
    } catch (_) {
      try {
        publicDocument = await (await fetch("./content/site.json", { cache: "no-store" })).json();
      } catch (_) {}
    }
    if (!authenticated) {
      token = "";
      sessionStorage.removeItem("butterfly.admin.token");
    }
    notice();
    return publicDocument;
  })();

  function hideLogin() {
    var dialog = document.querySelector("#agent-admin-login");
    if (dialog.open) dialog.close();
    document.querySelector("#agent-admin-password").value = "";
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  }

  function showLogin() {
    if (authenticated) {
      window.butterflyDocumentExperience.openStudio();
      return;
    }
    lastFocus = document.activeElement;
    var dialog = document.querySelector("#agent-admin-login");
    document.querySelector("#agent-admin-login-status").textContent = "";
    if (!dialog.open) dialog.showModal();
    document.querySelector("#agent-admin-password").focus();
  }

  async function login(event) {
    event.preventDefault();
    var status = document.querySelector("#agent-admin-login-status");
    var button = document.querySelector("#agent-admin-login-submit");
    button.disabled = true;
    status.textContent = "正在验证…";
    try {
      await ready;
      if (!serviceAvailable) throw new Error("请连接管理服务后登录");
      var result = await request("/login", "POST", {
        password: document.querySelector("#agent-admin-password").value,
      });
      token = result.token;
      sessionStorage.setItem("butterfly.admin.token", token);
      authenticated = true;
      notice();
      hideLogin();
      window.butterflyDocumentExperience.openStudio();
    } catch (error) {
      status.textContent = error.message;
      document.querySelector("#agent-admin-password").select();
    } finally { button.disabled = false; }
  }

  async function logout() {
    var button = document.querySelector("#agent-admin-exit");
    button.disabled = true;
    try {
      if (window.butterflyDocumentExperience) {
        var saved = await window.butterflyDocumentExperience.flush();
        if (saved === false) {
          button.disabled = false;
          return;
        }
      }
      if (token) await request("/logout", "POST", {});
      token = "";
      authenticated = false;
      sessionStorage.removeItem("butterfly.admin.token");
      notice();
    } catch (error) {
      button.title = error.message;
    } finally { button.disabled = false; }
  }

  function handleInspectRightClick(event, context) {
    if (!context.active || context.frame !== 0 || context.opening) return false;
    var now = event.timeStamp || performance.now();
    if (click && now - click.time <= 360 &&
        Math.hypot(event.clientX - click.x, event.clientY - click.y) <= 12) {
      clearTimeout(click.timer);
      click = null;
      showLogin();
    } else {
      if (click) clearTimeout(click.timer);
      click = {
        time: now, x: event.clientX, y: event.clientY,
        timer: setTimeout(function () {
          click = null;
          var state = window.butterflyTimelineDocumentBridge.getViewState();
          if (state.frameInspectActive && state.frameIndex === 0) context.onSingleClick();
        }, 370),
      };
    }
    return true;
  }

  function handleInspectPrimaryClick(event, context) {
    if (!authenticated || !context.active || context.frame <= 0) return false;
    var now = event.timeStamp || performance.now();
    if (primaryClick && primaryClick.frame === context.frame &&
        now - primaryClick.time >= 0 && now - primaryClick.time <= 360 &&
        Math.hypot(event.clientX - primaryClick.x, event.clientY - primaryClick.y) <= 12) {
      clearTimeout(primaryClick.timer);
      primaryClick = null;
      window.butterflyDocumentExperience.beginInlineEdit({
        frame: context.frame, x: event.clientX, y: event.clientY,
      });
    } else {
      if (primaryClick) clearTimeout(primaryClick.timer);
      primaryClick = {
        time: now, frame: context.frame, x: event.clientX, y: event.clientY,
        timer: setTimeout(function () {
          primaryClick = null;
          var view = window.butterflyTimelineDocumentBridge.getViewState();
          if (view.frameInspectActive && view.frameIndex === context.frame) {
            context.onSingleClick();
          }
        }, 370),
      };
    }
    return true;
  }

  document.querySelector("#agent-admin-login-form").addEventListener("submit", login);
  document.querySelector("#agent-admin-login-cancel").addEventListener("click", hideLogin);
  document.querySelector("#agent-admin-login").addEventListener("keydown", function (event) {
    event.stopPropagation();
  });
  document.querySelector("#agent-admin-exit").addEventListener("click", logout);

  window.butterflyAdmin = {
    ready: ready,
    isAuthenticated: function () { return authenticated; },
    isAvailable: function () { return serviceAvailable; },
    getRevision: function () { return revision; },
    handleInspectRightClick: handleInspectRightClick,
    handleInspectPrimaryClick: handleInspectPrimaryClick,
    cancelGesture: function () {
      if (click) clearTimeout(click.timer);
      if (primaryClick) clearTimeout(primaryClick.timer);
      click = null;
      primaryClick = null;
    },
    save: async function (documentModel, options) {
      if (!authenticated) throw new Error("请先登录管理模式");
      var result = await request("/document", "PUT", {
        document: documentModel, baseRevision: revision,
        kind: options && options.kind || "save", note: options && options.note || "",
      });
      revision = result.revision;
      publicDocument = result.document;
      return result;
    },
    history: function (before) {
      return request("/history" + (before ? "?before=" + before : ""));
    },
    version: function (id) { return request("/history/" + Number(id)); },
    restore: async function (id) {
      var result = await request("/restore", "POST", { revision: Number(id), baseRevision: revision });
      revision = result.revision;
      publicDocument = result.document;
      return result;
    },
    reload: async function () {
      var result = await request("/document");
      revision = result.revision;
      publicDocument = result.document;
      return result;
    },
  };
})();
