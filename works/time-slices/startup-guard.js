/* Chrome 61 built-ins used by bundled geometry helpers and offline GLB loading.
   This classic script runs BEFORE Three.js creates its default loading manager. */
(function () {
  function define(target, name, value) {
    if (!target[name]) Object.defineProperty(target, name, { configurable: true, writable: true, value: value });
  }
  define(Object, 'fromEntries', function (entries) {
    var result = {};
    for (var entry of entries) {
      Object.defineProperty(result, entry[0], { value: entry[1], enumerable: true, configurable: true, writable: true });
    }
    return result;
  });
  define(Array.prototype, 'flat', function (depth) {
    var result = [];
    var remaining = depth === undefined ? 1 : Math.max(0, Math.floor(Number(depth)) || 0);
    function append(array, level) {
      for (var i = 0; i < array.length; i++) {
        if (!(i in array)) continue;
        var value = array[i];
        if (Array.isArray(value) && level > 0) append(value, level - 1);
        else result.push(value);
      }
    }
    append(this, remaining);
    return result;
  });
  // The packaged model is parsed from bytes; cancellation is local and performs no I/O.
  if (typeof window.AbortController === 'undefined') {
    window.AbortController = function () {
      var listeners = [];
      this.signal = {
        aborted: false,
        reason: undefined,
        onabort: null,
        addEventListener: function (type, listener) {
          if (type === 'abort' && listeners.indexOf(listener) === -1) listeners.push(listener);
        },
        removeEventListener: function (type, listener) {
          var index = listeners.indexOf(listener);
          if (type === 'abort' && index !== -1) listeners.splice(index, 1);
        }
      };
      this.abort = function (reason) {
        var signal = this.signal;
        if (signal.aborted) return;
        signal.aborted = true;
        signal.reason = reason;
        var event = { type: 'abort', target: signal };
        listeners.slice().forEach(function (listener) { listener.call(signal, event); });
        if (typeof signal.onabort === 'function') signal.onabort(event);
      };
    };
  }
}());

/* Independent classic script: remains usable if the application cannot start. */
(function () {
  'use strict';
  var ready = false;
  var failed = false;
  var panel;
  var pending;
  var timer;
  function show(code, message, fatal) {
    if (failed && !fatal) return;
    if (fatal) failed = true;
    pending = [code, message];
    if (!document.body) return;
    if (!panel) {
      panel = document.createElement('section');
      panel.id = 'startup-feedback';
      panel.setAttribute('role', 'alert');
      panel.style.cssText = 'position:fixed;top:0;right:0;bottom:0;left:0;z-index:10000;background:#08090d;color:#f5f5f7;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:32px;text-align:center;font:16px/1.7 sans-serif;';
      var title = document.createElement('strong');
      title.textContent = '暂时无法显示时间切片';
      panel.appendChild(title);
      panel.appendChild(document.createElement('p'));
      var detail = document.createElement('small');
      detail.style.cssText = 'opacity:.55;margin-bottom:24px';
      panel.appendChild(detail);
      var retry = document.createElement('button');
      retry.textContent = '重新加载';
      retry.style.cssText = 'font:inherit;padding:10px 24px;border:1px solid #777;border-radius:8px;background:#fff;color:#111;';
      retry.addEventListener('click', function () { window.location.reload(); });
      panel.appendChild(retry);
      document.body.appendChild(panel);
    }
    panel.children[1].textContent = message;
    panel.children[2].textContent = code;
    panel.style.display = 'flex';
  }
  function fail(code, message) { show(code, message || '画面加载失败，请重新打开小工具后再试。', true); }
  window.timeSliceStartup = {
    fail: fail,
    ready: function () {
      if (failed) return;
      ready = true;
      pending = null;
      clearTimeout(timer);
      if (panel) panel.style.display = 'none';
      document.documentElement.setAttribute('data-time-slice-startup', 'ready');
    },
    watch: function (canvas) {
      canvas.addEventListener('webglcontextlost', function () {
        fail('GRAPHICS_CONTEXT_LOST', '图形显示已中断，请关闭其他页面后重新加载。');
      });
    }
  };
  window.addEventListener('error', function (event) {
    if (ready || failed) return;
    var target = event.target;
    if (target && target !== window && target.tagName !== 'SCRIPT') return;
    fail(target && target.tagName === 'SCRIPT' ? 'SCRIPT_LOAD_FAILED' : 'STARTUP_FAILED');
  }, true);
  window.addEventListener('unhandledrejection', function () {
    if (!ready && !failed) fail('STARTUP_FAILED');
  });
  document.addEventListener('DOMContentLoaded', function () {
    if (pending) show(pending[0], pending[1], failed);
  });
  timer = setTimeout(function () {
    if (!ready && !failed) show('STARTUP_TIMEOUT', '画面加载时间较长，可以重新打开小工具再试。', false);
  }, 30000);
}());
