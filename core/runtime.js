/**
 * antigravity-parchment-theme · Browser Runtime Engine (core/runtime.js)
 * 纯正浏览器端注入脚本（零模板字符串双重转义 · macOS 专用）。
 * 由 core/daemon.mjs 读取并将文件末尾的启动载荷占位符替换为实时配置与资源对象。
 */
(function runBoot(boot, fromDcl) {
  // 0. 顶层窗口隔离：仅允许主窗口与官方内置 Swarm 协作侧栏插件帧（绝不注入 Artifact / HTML 预览等子 iframe）
  const IS_SWARM_PLUGIN_FRAME = !!(
    window.location &&
    ((window.location.protocol === 'plugin:' && /^swarm--/i.test(window.location.hostname || '')) ||
      /^plugin:\/\/swarm--/i.test(String(window.location.href || '')))
  );
  if (window.top !== window && !IS_SWARM_PLUGIN_FRAME) return;
  if (!boot || typeof boot !== 'object') return;

  if (window.__ag_boot_dcl_handler) {
    try {
      window.removeEventListener('DOMContentLoaded', window.__ag_boot_dcl_handler);
    } catch (e) {}
    window.__ag_boot_dcl_handler = null;
  }
  if (window.__ag_boot_doc_observer) {
    try {
      window.__ag_boot_doc_observer.disconnect();
    } catch (e) {}
    window.__ag_boot_doc_observer = null;
  }

  const isPreloadHost = () => {
    if (IS_SWARM_PLUGIN_FRAME || (window.location && window.location.protocol === 'vscode-file:')) {
      return true;
    }
    if (window.__APP_CONFIG__ && window.__APP_CONFIG__.productName === 'antigravity') {
      return true;
    }
    return !!(
      window.electronNative &&
      ((typeof window.electronNative.setTitleBarOverlay === 'function' &&
        window.nativeStorage &&
        typeof window.nativeStorage.getItems === 'function') ||
        (typeof window.electronNative.getZoomLevel === 'function' &&
          window.electronNative.wcvBrowser &&
          typeof window.electronNative.wcvBrowser.setThemeColor === 'function'))
    );
  };

  const isAntigravityHost = () => {
    if (isPreloadHost()) return true;
    return !!(
      typeof document !== 'undefined' &&
      typeof document.querySelector === 'function' &&
      document.querySelector(
        'link[href*="/jetbox.css"], body[data-agy-theme], [id="antigravity.agentSidePanelInputBox"]'
      )
    );
  };

  const scheduleBootOnDcl = () => {
    if (typeof window.addEventListener !== 'function') return;
    window.__ag_boot_dcl_handler = () => {
      window.__ag_boot_dcl_handler = null;
      runBoot(boot, true);
    };
    window.addEventListener('DOMContentLoaded', window.__ag_boot_dcl_handler, { once: true });
  };

  if (typeof document === 'undefined' || !document.documentElement) {
    if (typeof document !== 'undefined') {
      // 主窗口 Preload 桥接已就绪但 <html> 尚未创建（NewDocument 0ms）：监听节点诞生微秒级瞬时挂载防闪白
      if (isPreloadHost() && typeof MutationObserver === 'function') {
        try {
          const obs = new MutationObserver(() => {
            if (document.documentElement) {
              try {
                obs.disconnect();
              } catch (e) {}
              window.__ag_boot_doc_observer = null;
              runBoot(boot, false);
            }
          });
          window.__ag_boot_doc_observer = obs;
          obs.observe(document, { childList: true });
        } catch (e) {}
      }
      if (!fromDcl && document.readyState === 'loading') {
        scheduleBootOnDcl();
      }
    }
    return;
  }

  if (!isAntigravityHost()) {
    if (!fromDcl && document.readyState === 'loading') {
      scheduleBootOnDcl();
      return;
    }
    window.__ag_skip_non_host = true;
    return;
  }

  if (window.__ag_skip_non_host) {
    try {
      delete window.__ag_skip_non_host;
    } catch (e) {
      window.__ag_skip_non_host = false;
    }
  }

  const PATCH_VERSION = boot.version || '20261202-v7.0.0-eric.1';
  const DETECTED_OS = 'darwin';
  const ENABLED = boot.enabled !== false;
  const CSS_TEXT = boot.cssText || '';
  const CUSTOM_CSS_TEXT = boot.customCss || '';
  const THEME_VARS = boot.themeVars && typeof boot.themeVars === 'object' ? boot.themeVars : {};
  const MODULES = Object.assign(
    {
      theme: true,
      themeColors: true,
      editorialCss: true,
      i18n: true,
      metrics: true,
      quota: true,
      contextMenu: true,
      composerWaxSeal: true,
      perfShield: true,
      perfShieldContain: false,
      cdpAutoRelaunch: true,
      deadlockHealer: true,
      zoomShortcuts: true,
      customCss: true,
      customJs: true
    },
    boot.modules || {}
  );

  const DEFAULT_PRESET = boot.preset || 'high-contrast';
  const RAW_INSTALLED_LOCALE = String(boot.installedLocale || 'zh-CN').trim() || 'zh-CN';
  const INSTALLED_LOCALE = RAW_INSTALLED_LOCALE === 'none' || RAW_INSTALLED_LOCALE === 'zh-CN' ? RAW_INSTALLED_LOCALE : 'zh-CN';
  const HAS_LOCALE_PACK =
    INSTALLED_LOCALE !== 'none' &&
    !!(boot.i18nDict && typeof boot.i18nDict === 'object');

  const LOCALE_META = {
    'zh-CN': {
      btnLabel: '中文',
      tooltip: '简体中文',
      rowLabel: '界面语言',
      enTooltip: '英文原版',
      claudePoolTitle: 'Claude 与 GPT-OSS 共享配额池'
    }
  };
  const EN_UI_STRINGS = {
    rowLabel: 'Language',
    enTooltip: 'Original English',
    claudePoolTitle: 'Shared quota pool for Claude & GPT-OSS'
  };

  if (!window.__ag_persist_lang_timer && window.__ag_pending_persist_ui_lang === undefined) {
    if (!HAS_LOCALE_PACK) {
      window.__ag_runtime_ui_lang = 'en';
    } else if (window.__ag_host_ui_lang === 'en' || window.__ag_host_ui_lang === 'target') {
      window.__ag_runtime_ui_lang = window.__ag_host_ui_lang;
    } else {
      window.__ag_runtime_ui_lang = MODULES.i18n === false ? 'en' : 'target';
    }
  } else if (!HAS_LOCALE_PACK) {
    window.__ag_runtime_ui_lang = 'en';
  }

  function isUiEnglish() {
    return !HAS_LOCALE_PACK || window.__ag_runtime_ui_lang === 'en';
  }

  function getSelfUiStrings() {
    return isUiEnglish() ? EN_UI_STRINGS : LOCALE_META[INSTALLED_LOCALE] || LOCALE_META['zh-CN'];
  }

  if (ENABLED && document.documentElement) {
    document.documentElement.setAttribute('data-ag-lang', isUiEnglish() ? 'en' : INSTALLED_LOCALE);
  }

  const DEFAULT_EXCLUDE_I18N =
    'code, pre, kbd, samp, textarea, input, style, script, noscript, [contenteditable="true"], [data-markdown-root], [data-testid="user-message-content"], .agy-user-bubble, .monaco-editor, .monaco-diff-editor, .view-lines, .xterm, .pdf-sdk-root, .code-line .line-content, .code-line .token, [class*="onyx-key"], .prose, .markdown, .group\\/file-title, [data-uri^="file:"], [data-uri^="vscode-"], a.inline-pill[href^="file:"], a.inline-pill[href^="vscode-"], [data-testid="conversation-row-sidebar"] a[href^="/c/"], [data-testid="conversation-row-sidebar"] span.truncate, [data-testid="conversation-row-history"] a[href^="/c/"], [data-testid="conversation-row-history"] span.truncate, [data-testid^="conversation-group-"], [data-testid^="conversation-project-"], [data-testid^="sidebar-agent-row-"] span.truncate, [data-testid="sidebar-agent-hover-card-title"], [data-testid="coordinator-hover-card-title"], [data-testid="coordinator-card-title"], [data-testid="coordinator-card-latest-line"], [data-testid="context-provider-hover-card-title"], [data-testid="ask-question-header-text"], [data-testid="ask-question-option-text"], [data-testid="doc-row-title"], [data-testid="conversation-navigator-turn"], [data-testid="side-question-followup-user"], [data-testid="comment-card-text"], [data-testid="automation-name"], [data-testid="automation-instructions-text"], [data-testid="step-plan-item"], [data-testid="live-transcript"], [data-testid="voice-transcript-summary-lead"], [data-testid="voice-transcript-summary-point"], [data-testid="project-header"] span.truncate, [data-testid^="credential-row-"] [data-testid="credential-scope-display"], [data-testid="credential-host-chips"], [data-testid="chat-credential-card-hosts"], [data-testid="chat-mention-chip"], [data-testid^="chat-mention-option-"], [data-testid="session-speaker-label"], [data-testid="session-ref-title"], .msg-body, #raw, [data-testid="swarm-raw"], #swarm-title, #ag-live-metrics-pill, .ag-live-metrics-pill, [data-ag-metrics-pill], #ag-live-metrics-tooltip, [data-ag-context-menu], [data-ag-lang-row="1"], [data-ag-no-i18n], [data-ag-plugin-ui], [data-ag-sb-ui], [data-ag-quota-ui], [data-agy-ext-root], [data-agy-powertools-root], #ag-sb-recent-list-wrap, #ag-sb-kebab-menu, #ag-sb-kebab-submenu, #ag-sb-delete-backdrop';

  function cleanupContextMenuDom() {
    try {
      for (const id of ['ag-custom-context-menu', 'ag-custom-context-submenu']) {
        document.getElementById(id)?.remove();
      }
      window.__ag_core_context_menu_active = false;
    } catch (e) {}
  }

  const SELECTORS = Object.assign(
    {
      inputBoxId: 'antigravity.agentSidePanelInputBox',
      branchPillInBox:
        '[data-testid="branch-pill-trigger"], [data-testid="project-branch-picker"], [data-testid="project-selector-trigger"], [data-testid="location-selector-trigger"], [aria-label^="Select project"], [aria-label^="选择项目"]',
      homeGreeting: '[data-testid="home-greeting"], [data-testid="home-splash-content"]',
      excludeI18n: DEFAULT_EXCLUDE_I18N
    },
    boot.selectors || {}
  );

  // 执行上一轮 user/custom.js 或内部注册的生命周期清理函数（防止热重载或卸载逃逸）
  if (Array.isArray(window.__ag_cleanup_fns) && window.__ag_cleanup_fns.length > 0) {
    const prevCleanups = window.__ag_cleanup_fns.splice(0, window.__ag_cleanup_fns.length);
    for (let i = 0; i < prevCleanups.length; i++) {
      try {
        if (typeof prevCleanups[i] === 'function') prevCleanups[i]();
      } catch (e) {}
    }
  }
  window.__ag_cleanup_fns = [];
  if (window.__ag_metrics_ro) {
    try {
      window.__ag_metrics_ro.disconnect();
    } catch (e) {}
    window.__ag_metrics_ro = null;
    window.__ag_metrics_ro_target = null;
    window.__ag_metrics_ro_observed = null;
    window.__ag_last_metrics_layout_sig = '';
  }
  if (window.__ag_metrics_raf) {
    try {
      cancelAnimationFrame(window.__ag_metrics_raf);
    } catch (e) {}
    window.__ag_metrics_raf = 0;
  }
  window.__ag_watched_cascade_sig = undefined;
  try {
    document.querySelectorAll('#ag-live-metrics-pill, .ag-live-metrics-pill, [data-ag-metrics-pill]').forEach((el) => {
      el.remove();
    });
    const staleTt = document.getElementById('ag-live-metrics-tooltip');
    if (staleTt) {
      staleTt.remove();
    }
    cleanupContextMenuDom();
  } catch (e) {}

  if (window.__ag_dcl_handler) {
    try {
      window.removeEventListener('DOMContentLoaded', window.__ag_dcl_handler);
    } catch (e) {}
    window.__ag_dcl_handler = null;
  }
  if (window.__ag_user_231_observer) {
    try {
      window.__ag_user_231_observer.disconnect();
    } catch (e) {}
    window.__ag_user_231_observer = null;
  }

  if (window.__ag_metrics_tt_hide_timer) clearTimeout(window.__ag_metrics_tt_hide_timer);
  window.__ag_metrics_tt_hide_timer = null;
  if (window.__ag_metrics_tt_show_timer) {
    try {
      clearTimeout(window.__ag_metrics_tt_show_timer);
    } catch (e) {}
    window.__ag_metrics_tt_show_timer = null;
  }
  window.__ag_metrics_tt_intent_pill = null;
  if (window.__ag_theme_btn_tt_timer) {
    try {
      clearTimeout(window.__ag_theme_btn_tt_timer);
    } catch (e) {}
    window.__ag_theme_btn_tt_timer = null;
  }
  if (window.__ag_mode_obs_raf) {
    try {
      cancelAnimationFrame(window.__ag_mode_obs_raf);
    } catch (e) {}
    window.__ag_mode_obs_raf = null;
  }
  if (window.__ag_mode_obs_timer) {
    try {
      clearTimeout(window.__ag_mode_obs_timer);
    } catch (e) {}
    window.__ag_mode_obs_timer = null;
  }
  if (window.__ag_appearance_scan_raf) {
    try {
      cancelAnimationFrame(window.__ag_appearance_scan_raf);
    } catch (e) {}
    window.__ag_appearance_scan_raf = null;
  }
  if (window.__ag_appearance_scan_timer) {
    try {
      clearTimeout(window.__ag_appearance_scan_timer);
    } catch (e) {}
    window.__ag_appearance_scan_timer = null;
  }

  // 全局持久化的原始英文文本映射表（支持 i18n.override.json 热重载增删改与一键还原）
  if (!window.__ag_orig_text_map) {
    window.__ag_orig_text_map = new WeakMap();
  }
  const origTextMap = window.__ag_orig_text_map;

  function restoreAllTranslations(root = document.body) {
    if (!root) return;
    try {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const node = walker.currentNode;
        const rec = origTextMap.get(node);
        if (rec) {
          if (node.nodeValue === rec.lastVal) {
            node.nodeValue = rec.origRaw;
          }
          origTextMap.delete(node);
        }
      }
      const attrNames = ['title', 'placeholder', 'aria-label'];
      const attrEls = root.querySelectorAll
        ? root.querySelectorAll(
            '[data-ag-orig-title], [data-ag-orig-title-last], [data-ag-orig-placeholder], [data-ag-orig-placeholder-last], [data-ag-orig-aria-label], [data-ag-orig-aria-label-last]'
          )
        : [];
      for (let i = 0; i < attrEls.length; i++) {
        const el = attrEls[i];
        for (let j = 0; j < attrNames.length; j++) {
          const attr = attrNames[j];
          const origAttr = 'data-ag-orig-' + attr;
          const lastAttr = origAttr + '-last';
          if (el.hasAttribute(origAttr) || el.hasAttribute(lastAttr)) {
            const savedOrig = el.getAttribute(origAttr);
            const savedLast = el.getAttribute(lastAttr);
            const cur = el.getAttribute(attr);
            if (savedOrig !== null && (savedLast === null || cur === savedLast)) {
              el.setAttribute(attr, savedOrig);
            }
            el.removeAttribute(origAttr);
            el.removeAttribute(lastAttr);
            delete el['__ag_attr_ver_' + attr];
          }
        }
        delete el.__ag_attr_ver;
      }
    } catch (e) {}
  }

  function applyThemeVars(varsObj) {
    // 清理早期版本遗留的内联 style 属性，避免压制 body.dark 或被原生 iY() 冲掉
    const prevKeys = Array.isArray(window.__ag_applied_theme_vars) ? window.__ag_applied_theme_vars : [];
    for (let i = 0; i < prevKeys.length; i++) {
      const k = prevKeys[i];
      document.documentElement.style.removeProperty(k);
      if (document.body) document.body.style.removeProperty(k);
    }
    window.__ag_applied_theme_vars = [];

    const keys = Object.keys(varsObj || {});
    const globalDecls = [];
    const lightDecls = [];
    const darkDecls = [];

    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      const v = varsObj[k];
      if (!k.startsWith('--') || v === null || v === undefined || String(v).trim() === '') continue;
      const cleanVal = String(v).trim().replace(/[;{}]/g, '');
      if (k.startsWith('--ag-dark-')) {
        darkDecls.push(`${k}: ${cleanVal} !important;`);
      } else if (k.startsWith('--ag-')) {
        globalDecls.push(`${k}: ${cleanVal} !important;`);
      } else {
        lightDecls.push(`${k}: ${cleanVal} !important;`);
      }
    }

    let varStyle = document.getElementById('ag-user-theme-vars');
    if (globalDecls.length === 0 && lightDecls.length === 0 && darkDecls.length === 0) {
      if (varStyle) {
        varStyle.remove();
        window.__ag_style_rev = (window.__ag_style_rev || 0) + 1;
      }
    } else {
      const head = document.head || document.getElementsByTagName('head')[0] || document.documentElement;
      if (!varStyle) {
        varStyle = document.createElement('style');
        varStyle.id = 'ag-user-theme-vars';
      }
      if (head) {
        const customStyleEl = document.getElementById('antigravity-user-custom-style');
        if (customStyleEl && customStyleEl.parentNode === head) {
          head.insertBefore(varStyle, customStyleEl);
        } else if (varStyle.parentNode !== head) {
          head.appendChild(varStyle);
        }
      }
      const blocks = [];
      if (globalDecls.length > 0) {
        blocks.push(
          `:root, html[data-ag-os][data-ag-wax-seal]:not([data-ag-disabled]), html[data-ag-os][data-ag-wax-seal]:not([data-ag-disabled]) body { ${globalDecls.join(' ')} }`
        );
      }
      if (lightDecls.length > 0) {
        blocks.push(
          `html[data-ag-os][data-ag-wax-seal]:not([data-ag-theme-mode="dark"]), html[data-ag-os][data-ag-wax-seal]:not([data-ag-theme-mode="dark"]) body:not(.dark) { ${lightDecls.join(' ')} }`
        );
      }
      if (darkDecls.length > 0) {
        blocks.push(
          `html[data-ag-os][data-ag-wax-seal]:not([data-ag-disabled])[data-ag-theme-mode="dark"], html[data-ag-os][data-ag-wax-seal]:not([data-ag-disabled])[data-ag-theme-mode="dark"] body, html[data-ag-os][data-ag-wax-seal]:not([data-ag-disabled]) body.dark { ${darkDecls.join(' ')} }`
        );
      }
      const nextCss = blocks.join('\n');
      if (varStyle.textContent !== nextCss) {
        varStyle.textContent = nextCss;
        window.__ag_style_rev = (window.__ag_style_rev || 0) + 1;
      }
    }

    if (varsObj && varsObj['--ag-chat-font-size']) {
      document.documentElement.setAttribute('data-ag-custom-font-size', 'true');
    } else {
      document.documentElement.removeAttribute('data-ag-custom-font-size');
    }
    if (typeof document.querySelectorAll === 'function') {
      document.querySelectorAll('.ag-live-metrics-pill').forEach((p) => {
        p.__ag_cached_needed_w = 0;
      });
    }
  }

  // Antigravity 2.31.2+ BaseWindow + curtainView 底色同步与宿主内联色彩亮度解析
  function parseColorToRgb(rawColor, requireOpaque = false) {
    const s = String(rawColor || '').trim();
    if (!s) return null;
    if (/^#[0-9a-fA-F]{6}$/.test(s)) {
      return [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];
    }
    if (/^#[0-9a-fA-F]{3}$/.test(s)) {
      return [parseInt(s[1] + s[1], 16), parseInt(s[2] + s[2], 16), parseInt(s[3] + s[3], 16)];
    }
    const mRgb = s.match(/^rgba?\(\s*([\d.]+%?)\s*[,\s]\s*([\d.]+%?)\s*[,\s]\s*([\d.]+%?)(?:\s*[,/]\s*([\d.%]+))?\s*\)$/i);
    if (mRgb) {
      if (mRgb[4] !== undefined) {
        const a = mRgb[4].endsWith('%') ? parseFloat(mRgb[4]) / 100 : parseFloat(mRgb[4]);
        if (!Number.isFinite(a) || (requireOpaque && a < 1)) return null;
      }
      const c255 = (v) =>
        Math.max(0, Math.min(255, Math.round(v.endsWith('%') ? parseFloat(v) * 2.55 : Number(v))));
      return [c255(mRgb[1]), c255(mRgb[2]), c255(mRgb[3])];
    }
    const mSrgb = s.match(/^color\(\s*srgb\s+([\d.]+%?)\s+([\d.]+%?)\s+([\d.]+%?)(?:\s*\/\s*([\d.%]+))?\s*\)$/i);
    if (mSrgb) {
      if (mSrgb[4] !== undefined) {
        const a = mSrgb[4].endsWith('%') ? parseFloat(mSrgb[4]) / 100 : parseFloat(mSrgb[4]);
        if (!Number.isFinite(a) || (requireOpaque && a < 1)) return null;
      }
      const f255 = (v) =>
        Math.max(0, Math.min(255, Math.round(v.endsWith('%') ? parseFloat(v) * 2.55 : parseFloat(v) * 255)));
      return [f255(mSrgb[1]), f255(mSrgb[2]), f255(mSrgb[3])];
    }
    return null;
  }

  function parseColorToHex6(rawColor) {
    const rgb = parseColorToRgb(rawColor, true);
    if (!rgb) return null;
    const h2 = (v) => v.toString(16).padStart(2, '0');
    return ('#' + h2(rgb[0]) + h2(rgb[1]) + h2(rgb[2])).toUpperCase();
  }

  function computeColorLuminance(rawColor) {
    const rgb = parseColorToRgb(rawColor, false);
    if (!rgb) return null;
    return (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255;
  }

  function resolveCssColorToHex6(propName, targetEl, fallbackHex) {
    try {
      const el = targetEl || document.body || document.documentElement;
      if (!el || typeof getComputedStyle !== 'function') return fallbackHex;
      const cs = getComputedStyle(el);
      let cur = (cs.getPropertyValue(propName) || '').trim();
      let hex = parseColorToHex6(cur);
      for (let depth = 0; depth < 4 && !hex && cur && cur.includes('var('); depth++) {
        cur = cur
          .replace(/var\(\s*(--[A-Za-z0-9_-]+)(?:\s*,\s*([^)]+))?\s*\)/g, (_, vName, fb) => {
            return (cs.getPropertyValue(vName) || fb || '').trim();
          })
          .trim();
        hex = parseColorToHex6(cur);
      }
      return hex || fallbackHex;
    } catch (e) {
      return fallbackHex;
    }
  }

  function syncCurtainSurfaceColor(force = false) {
    if (IS_SWARM_PLUGIN_FRAME) return;
    try {
      const setThemeColor = window.electronNative?.wcvBrowser?.setThemeColor;
      if (typeof setThemeColor !== 'function') return;
      const targetEl = document.body || document.documentElement;
      if (!targetEl || typeof getComputedStyle !== 'function') return;
      const cs = getComputedStyle(targetEl);
      let hex = resolveCssColorToHex6('--background', targetEl, null);
      if (!hex) {
        hex = parseColorToHex6(cs.backgroundColor);
      }
      if (!hex) return;
      // Keep a single queue across reinjections. A disable/restore request must run
      // after an older in-flight theme write, never race it to the native surface.
      const state = window.__ag_curtain_write_state ||
        (window.__ag_curtain_write_state = { inFlight: false, pending: null });
      state.pending = { hex, force, write: () => setThemeColor.call(window.electronNative.wcvBrowser, hex) };
      const drain = () => {
        if (state.inFlight || !state.pending) return;
        const request = state.pending;
        state.pending = null;
        if (!request.force && window.__ag_last_curtain_hex === request.hex) return;
        state.inFlight = true;
        Promise.resolve().then(request.write).then(
          () => { window.__ag_last_curtain_hex = request.hex; },
          () => { window.__ag_last_curtain_hex = null; }
        ).finally(() => {
          state.inFlight = false;
          drain();
        });
      };
      drain();
    } catch (e) {}
  }

  // 若用户在 user/config.json 中将 enabled 设为 false，执行无损卸载还原
  if (!ENABLED) {
    // A queued ResizeObserver frame must not resurrect the pill after teardown.
    if (window.__ag_metrics_raf) cancelAnimationFrame(window.__ag_metrics_raf);
    window.__ag_metrics_raf = 0;
    window.__ag_ensure_metrics_pill_fn = null;
    window.__ag_render_metrics = null;
    for (const styleId of [
      'ag-font-faces',
      'ag-custom-fonts',
      'ag-custom-fonts-dark',
      'ag-ui-widgets',
      'ag-ui-widgets-settings',
      'ag-ui-widgets-ctxmenu',
      'ag-user-theme-vars',
      'antigravity-user-custom-style'
    ]) {
      const sEl = document.getElementById(styleId);
      if (sEl) sEl.remove();
    }
    document.querySelectorAll('#ag-live-metrics-pill, .ag-live-metrics-pill, [data-ag-metrics-pill]').forEach(el => el.remove());
    document.querySelectorAll('[data-ag-row-mode]').forEach(el => el.removeAttribute('data-ag-row-mode'));
    document.querySelectorAll('[data-ag-lang-row="1"]').forEach(el => el.remove());
    document.getElementById('ag-theme-btn-tooltip')?.remove();
    window.__ag_active_tooltip_pill = null;
    window.__ag_metrics_tt_intent_pill = null;
    window.__ag_pill_tooltip_map = null;
    window.__ag_metrics_by_id = null;
    window.__ag_watched_cascade_ids = [];
    window.__ag_watched_cascade_id = '';
    window.__ag_watched_cascade_sig = '';
    window.__ag_last_metrics = null;
    window.__ag_quota_snapshot = null;
    cleanupContextMenuDom();
    if (window.__ag_cm_translate_listener) {
      try {
        document.removeEventListener('__ag_cm_req', window.__ag_cm_translate_listener);
      } catch (e) {}
      window.__ag_cm_translate_listener = null;
    }
    window.__ag_translate_context_menu_items = null;
    window.__ag_lookup_user_override = null;
    window.__ag_check_route_fn = null;
    window.__ag_trigger_route_check_fn = null;
    window.__agRequestMetrics?.('[]');
    const tt = document.getElementById('ag-live-metrics-tooltip');
    if (tt) tt.remove();
    if (window.__ag_i18n_observer) {
      try {
        window.__ag_i18n_observer.disconnect();
      } catch (e) {}
      window.__ag_i18n_observer = null;
    }
    if (window.__ag_appearance_toggle_observer) {
      try {
        window.__ag_appearance_toggle_observer.disconnect();
      } catch (e) {}
      window.__ag_appearance_toggle_observer = null;
    }
    if (window.__ag_persist_lang_timer) {
      try {
        clearTimeout(window.__ag_persist_lang_timer);
      } catch (e) {}
      window.__ag_persist_lang_timer = null;
    }
    window.__ag_pending_persist_ui_lang = undefined;
    if (window.__ag_user_231_observer) {
      try {
        window.__ag_user_231_observer.disconnect();
      } catch (e) {}
      window.__ag_user_231_observer = null;
    }
    if (window.__ag_metrics_ro) {
      try {
        window.__ag_metrics_ro.disconnect();
      } catch (e) {}
      window.__ag_metrics_ro = null;
      window.__ag_metrics_ro_target = null;
      window.__ag_metrics_ro_observed = null;
      window.__ag_last_metrics_layout_sig = '';
    }
    if (window.__ag_metrics_route_watcher) {
      try {
        clearInterval(window.__ag_metrics_route_watcher);
      } catch (e) {}
      window.__ag_metrics_route_watcher = null;
    }
    if (window.__ag_theme_mode_observer) {
      try {
        window.__ag_theme_mode_observer.disconnect();
      } catch (e) {}
      window.__ag_theme_mode_observer = null;
    }
    if (window.__ag_mql_cleanup) {
      try {
        window.__ag_mql_cleanup();
      } catch (e) {}
      window.__ag_mql_cleanup = null;
    }
    window.__ag_zoom_keydown_fn = null;
    window.__ag_theme_was_active = false;
    window.__ag_settings_click_fn = null;
    window.__ag_sync_preset_fn = null;
    window.__ag_host_theme_mode = null;
    window.__ag_set_host_theme_mode = null;
    window.__ag_host_ui_lang = null;
    window.__ag_set_host_ui_lang = null;
    window.__ag_set_ui_lang_fn = null;
    window.__ag_refresh_self_ui_lang = null;
    window.__ag_apply_i18n_dom_state = null;
    window.__ag_sync_lang_toggle_fn = null;
    window.__ag_ensure_lang_toggle_fn = null;
    window.__ag_resolved_theme_mode = null;
    window.__ag_last_surface_sync_key = '';
    window.__ag_body_ready = false;
    window.__ag_render_ext_cli = null;
    window.__ag_ext_cli_snapshot = null;
    try {
      delete window.__ag_navigate_to_conversation;
      delete window.__ag_amark_create_conversation;
      delete window.__ag_ensure_amark_aux_pane;
    } catch (e) {
      window.__ag_navigate_to_conversation = undefined;
      window.__ag_amark_create_conversation = undefined;
      window.__ag_ensure_amark_aux_pane = undefined;
    }
    applyThemeVars({});
    document.documentElement.removeAttribute('data-ag-preset');
    document.documentElement.removeAttribute('data-ag-theme-mode');
    document.documentElement.removeAttribute('data-ag-page-type');
    document.documentElement.removeAttribute('data-ag-wax-seal');
    document.documentElement.removeAttribute('data-ag-perf-shield');
    document.documentElement.removeAttribute('data-ag-window-hidden');
    document.documentElement.removeAttribute('data-ag-pane-animating');
    window.__ag_is_pane_animating = false;
    document.documentElement.removeAttribute('data-ag-lang');
    document.documentElement.removeAttribute('data-ag-os');
    const restoreNativeSurfaces = () => {
      syncCurtainSurfaceColor(true);
      if (IS_SWARM_PLUGIN_FRAME) {
        if (typeof window.__ag_cleanup_swarm_dom_shields === 'function') {
          try {
            window.__ag_cleanup_swarm_dom_shields(true);
          } catch (e) {}
        }
        if (document.documentElement) {
          document.documentElement.style.removeProperty('--ag-swarm-theme-rev');
        }
        delete window.__ag_last_swarm_theme_sig;
        const saved = window.__ag_swarm_surface;
        const html = document.documentElement;
        if (saved && html) {
          // Restore only values still owned by us; never overwrite a newer native update.
          if (html.getAttribute('data-theme') === saved.appliedTheme) {
            if (saved.theme === null) html.removeAttribute('data-theme');
            else html.setAttribute('data-theme', saved.theme);
          }
          if (html.style.getPropertyValue('color-scheme') === saved.appliedScheme) {
            if (saved.scheme) html.style.setProperty('color-scheme', saved.scheme, saved.schemePriority);
            else html.style.removeProperty('color-scheme');
          }
        }
        delete window.__ag_swarm_surface;
      }
    };
    restoreAllTranslations(document.body);
    restoreNativeSurfaces();
    if (!document.body && typeof document.addEventListener === 'function') {
      if (window.__ag_disabled_dcl_fn) {
        document.removeEventListener('DOMContentLoaded', window.__ag_disabled_dcl_fn);
      }
      window.__ag_disabled_dcl_fn = () => {
        window.__ag_disabled_dcl_fn = null;
        restoreAllTranslations(document.body);
        restoreNativeSurfaces();
      };
      document.addEventListener('DOMContentLoaded', window.__ag_disabled_dcl_fn, { once: true });
    }
    window.__ag_patch_version = PATCH_VERSION + '-disabled';
    return;
  }

  if (window.__ag_disabled_dcl_fn && typeof document.removeEventListener === 'function') {
    document.removeEventListener('DOMContentLoaded', window.__ag_disabled_dcl_fn);
    window.__ag_disabled_dcl_fn = null;
  }

  // ============================================================================
  // 1. 六段式生命周期冷热分片样式注入：
  //    1) #ag-font-faces（常驻 @font-face 注册表，永不移动，保护 Skia 字形缓存）
  //    2) #ag-custom-fonts（编辑排印 / 浅色核心主题 + 性能护盾）
  //    3) #ag-custom-fonts-dark（PART III 黑夜模式色阶规则，浅色态或 themeColors=false 零开销）
  //    4) #ag-ui-widgets（常驻轻量挂件：指标胶囊、悬浮详情卡与配额）
  //    5) #ag-ui-widgets-settings（语言行，仅设置弹窗打开期激活）
  //    6) #ag-ui-widgets-ctxmenu（自绘右键菜单卡片，仅右键菜单打开期激活）
  // ============================================================================
  const headTarget = document.head || document.getElementsByTagName('head')[0] || document.documentElement;

  const THEME_COLORS_ENABLED = MODULES.theme !== false && MODULES.themeColors !== false;
  const EDITORIAL_CSS_ENABLED = MODULES.theme !== false && MODULES.editorialCss !== false;
  const ANY_THEME_CSS_ENABLED = THEME_COLORS_ENABLED || EDITORIAL_CSS_ENABLED;
  const THEME_RULES_SPLIT_MARKER = '/* __AG_THEME_RULES_START__ */';
  const THEME_COLORS_LIGHT_START_MARKER = '/* __AG_THEME_COLORS_LIGHT_START__ */';
  const DARK_RULES_SPLIT_MARKER = '/* __AG_DARK_RULES_START__ */';
  const WIDGETS_CSS_SPLIT_MARKER = '/* __AG_WIDGETS_CSS_START__ */';
  const CORE_WIDGETS_SPLIT_MARKER = '/* __AG_CORE_WIDGETS_CSS_START__ */';
  const CM_CSS_START_MARKER = '/* __AG_CONTEXT_MENU_CSS_START__ */';
  const CM_CSS_END_MARKER = '/* __AG_CONTEXT_MENU_CSS_END__ */';
  const RE_THEME_COLORS_LIGHT = /\/\* __AG_THEME_COLORS_LIGHT_START__ \*\/[\s\S]*?\/\* __AG_THEME_COLORS_LIGHT_END__ \*\//g;
  const RE_THEME_COLORS_DARK = /\/\* __AG_THEME_COLORS_DARK_START__ \*\/[\s\S]*?\/\* __AG_THEME_COLORS_DARK_END__ \*\//g;

  const rulesSplitIdx = CSS_TEXT.indexOf(THEME_RULES_SPLIT_MARKER);
  const widgetsSplitIdx = CSS_TEXT.indexOf(WIDGETS_CSS_SPLIT_MARKER);
  const FONT_FACES_ONLY_CSS = EDITORIAL_CSS_ENABLED && rulesSplitIdx >= 0 ? CSS_TEXT.slice(0, rulesSplitIdx) : '';
  let FULL_THEME_CSS = !ANY_THEME_CSS_ENABLED
    ? ''
    : rulesSplitIdx >= 0
      ? widgetsSplitIdx >= 0
        ? CSS_TEXT.slice(rulesSplitIdx, widgetsSplitIdx)
        : CSS_TEXT.slice(rulesSplitIdx)
      : widgetsSplitIdx >= 0
        ? CSS_TEXT.slice(0, widgetsSplitIdx)
        : CSS_TEXT;
  if (FULL_THEME_CSS && !EDITORIAL_CSS_ENABLED) {
    const lightColorsIdx = FULL_THEME_CSS.indexOf(THEME_COLORS_LIGHT_START_MARKER);
    if (lightColorsIdx >= 0) {
      FULL_THEME_CSS = FULL_THEME_CSS.slice(lightColorsIdx);
    }
  }
  if (FULL_THEME_CSS && !THEME_COLORS_ENABLED) {
    FULL_THEME_CSS = FULL_THEME_CSS.replace(RE_THEME_COLORS_LIGHT, '').replace(RE_THEME_COLORS_DARK, '');
  }
  const darkSplitIdx = FULL_THEME_CSS.indexOf(DARK_RULES_SPLIT_MARKER);
  const THEME_ONLY_CSS = (darkSplitIdx >= 0 ? FULL_THEME_CSS.slice(0, darkSplitIdx) : FULL_THEME_CSS).trim();
  const THEME_DARK_ONLY_CSS =
    THEME_COLORS_ENABLED && darkSplitIdx >= 0 ? FULL_THEME_CSS.slice(darkSplitIdx).trim() : '';

  const FULL_WIDGETS_CSS = widgetsSplitIdx >= 0 ? CSS_TEXT.slice(widgetsSplitIdx) : '';
  let WIDGETS_CORE_CSS = FULL_WIDGETS_CSS;
  let WIDGETS_SETTINGS_CSS = '';
  let WIDGETS_CTXMENU_CSS = '';
  if (FULL_WIDGETS_CSS && !IS_SWARM_PLUGIN_FRAME) {
    const coreIdx = FULL_WIDGETS_CSS.indexOf(CORE_WIDGETS_SPLIT_MARKER);
    const appearancePart = coreIdx >= 0 ? FULL_WIDGETS_CSS.slice(0, coreIdx) : '';
    let restWidgets = coreIdx >= 0 ? FULL_WIDGETS_CSS.slice(coreIdx) : FULL_WIDGETS_CSS;

    const cmStart = restWidgets.indexOf(CM_CSS_START_MARKER);
    const cmEnd = restWidgets.indexOf(CM_CSS_END_MARKER);
    if (cmStart >= 0 && cmEnd > cmStart) {
      WIDGETS_CTXMENU_CSS = restWidgets.slice(cmStart, cmEnd + CM_CSS_END_MARKER.length);
      restWidgets = restWidgets.slice(0, cmStart) + restWidgets.slice(cmEnd + CM_CSS_END_MARKER.length);
    }

    WIDGETS_CORE_CSS = restWidgets.trim();
    WIDGETS_SETTINGS_CSS = appearancePart.trim();
  }

  function setStyleSheetDisabledState(el, off) {
    if (!el) return;
    const flag = !!off;
    if (el.disabled !== flag) el.disabled = flag;
    if (el.sheet && el.sheet.disabled !== flag) {
      try {
        el.sheet.disabled = flag;
      } catch (e) {}
    }
  }

  function mountOrUpdateStyleTag(id, cssContent, initialDisabled = false) {
    let el = document.getElementById(id);
    if (!cssContent) {
      if (el) {
        el.remove();
        window.__ag_style_rev = (window.__ag_style_rev || 0) + 1;
      }
      return null;
    }
    if (!el) {
      el = document.createElement('style');
      el.id = id;
      if (headTarget) headTarget.appendChild(el);
    }
    if (el.textContent !== cssContent) {
      el.textContent = cssContent;
      window.__ag_style_rev = (window.__ag_style_rev || 0) + 1;
    }
    setStyleSheetDisabledState(el, initialDisabled);
    return el;
  }

  if (EDITORIAL_CSS_ENABLED && FONT_FACES_ONLY_CSS) {
    mountOrUpdateStyleTag('ag-font-faces', FONT_FACES_ONLY_CSS, false);
  } else {
    document.getElementById('ag-font-faces')?.remove();
  }

  const SETTINGS_OPEN_MODAL_SEL =
    '.settings-modal-container:not([data-closed]):not([data-ending-style]):not([inert]):not([aria-hidden="true"]):not([hidden])';
  const SETTINGS_SURFACE_SEL =
    '[role="dialog"]:not([data-closed]):not([data-ending-style]):not([inert]):not([aria-hidden="true"]):not([hidden]), ' +
    SETTINGS_OPEN_MODAL_SEL;
  const initialIsDark =
    THEME_COLORS_ENABLED &&
    (boot.themeMode === 'dark' ||
      document.documentElement.getAttribute('data-ag-theme-mode') === 'dark' ||
      document.documentElement.classList.contains('dark') ||
      Boolean(document.body && (document.body.classList.contains('dark') || document.body.classList.contains('theme-dark'))));

  mountOrUpdateStyleTag('ag-custom-fonts', ANY_THEME_CSS_ENABLED ? THEME_ONLY_CSS : '', false);
  mountOrUpdateStyleTag('ag-custom-fonts-dark', THEME_COLORS_ENABLED ? THEME_DARK_ONLY_CSS : '', !initialIsDark);
  mountOrUpdateStyleTag('ag-ui-widgets', WIDGETS_CORE_CSS, false);

  const initialHasSettingsModal = Boolean(
    !IS_SWARM_PLUGIN_FRAME && document.body && document.querySelector(SETTINGS_SURFACE_SEL)
  );
  mountOrUpdateStyleTag('ag-ui-widgets-settings', WIDGETS_SETTINGS_CSS, !initialHasSettingsModal);

  const initialHasCtxMenu = Boolean(
    !IS_SWARM_PLUGIN_FRAME && document.getElementById('ag-custom-context-menu')
  );
  mountOrUpdateStyleTag('ag-ui-widgets-ctxmenu', WIDGETS_CTXMENU_CSS, !initialHasCtxMenu);

  let settingsStyleOffTimer = 0;
  const observedSettingsSurfaceEls = typeof WeakSet !== 'undefined' ? new WeakSet() : null;
  const settingsSurfaceAttrObs =
    !IS_SWARM_PLUGIN_FRAME && typeof MutationObserver !== 'undefined'
      ? new MutationObserver(() => {
          if (
            typeof window.__ag_set_settings_style_active === 'function' &&
            !document.querySelector(SETTINGS_SURFACE_SEL)
          ) {
            window.__ag_set_settings_style_active(false);
          }
        })
      : null;
  function observeSettingsSurfaceCloseAttrs() {
    if (!settingsSurfaceAttrObs || !observedSettingsSurfaceEls) return;
    const els = document.querySelectorAll('[role="dialog"], .settings-modal-container, .settings-modal-backdrop');
    for (let i = 0; i < els.length; i++) {
      const targetEl = els[i];
      if (!observedSettingsSurfaceEls.has(targetEl)) {
        observedSettingsSurfaceEls.add(targetEl);
        settingsSurfaceAttrObs.observe(targetEl, {
          attributes: true,
          attributeFilter: ['data-open', 'data-closed', 'data-ending-style', 'inert', 'aria-hidden', 'hidden']
        });
      }
    }
  }
  if (initialHasSettingsModal) {
    observeSettingsSurfaceCloseAttrs();
  }
  window.__ag_set_settings_style_active = (active) => {
    if (IS_SWARM_PLUGIN_FRAME) return;
    if (settingsStyleOffTimer) {
      clearTimeout(settingsStyleOffTimer);
      settingsStyleOffTimer = 0;
    }
    const el = document.getElementById('ag-ui-widgets-settings');
    if (!el) return;
    if (active) {
      setStyleSheetDisabledState(el, false);
      observeSettingsSurfaceCloseAttrs();
    } else {
      settingsStyleOffTimer = setTimeout(() => {
        settingsStyleOffTimer = 0;
        if (!document.querySelector(SETTINGS_SURFACE_SEL)) {
          setStyleSheetDisabledState(document.getElementById('ag-ui-widgets-settings'), true);
        }
      }, 220);
    }
  };

  let ctxMenuStyleOffTimer = 0;
  window.__ag_set_ctxmenu_style_active = (active) => {
    if (IS_SWARM_PLUGIN_FRAME) return;
    if (ctxMenuStyleOffTimer) {
      clearTimeout(ctxMenuStyleOffTimer);
      ctxMenuStyleOffTimer = 0;
    }
    const el = document.getElementById('ag-ui-widgets-ctxmenu');
    if (!el) return;
    if (active) {
      setStyleSheetDisabledState(el, false);
    } else {
      ctxMenuStyleOffTimer = setTimeout(() => {
        ctxMenuStyleOffTimer = 0;
        if (!document.getElementById('ag-custom-context-menu')) {
          setStyleSheetDisabledState(document.getElementById('ag-ui-widgets-ctxmenu'), true);
        }
      }, 150);
    }
  };

  window.__ag_cleanup_fns.push(() => {
    if (settingsStyleOffTimer) {
      clearTimeout(settingsStyleOffTimer);
      settingsStyleOffTimer = 0;
    }
    if (ctxMenuStyleOffTimer) {
      clearTimeout(ctxMenuStyleOffTimer);
      ctxMenuStyleOffTimer = 0;
    }
    if (settingsSurfaceAttrObs) {
      try {
        settingsSurfaceAttrObs.disconnect();
      } catch (e) {}
    }
    window.__ag_set_settings_style_active = null;
    window.__ag_set_ctxmenu_style_active = null;
  });

  if (EDITORIAL_CSS_ENABLED) {
    document.documentElement.setAttribute('data-ag-wax-seal', MODULES.composerWaxSeal === false ? 'off' : 'on');
  } else {
    document.documentElement.removeAttribute('data-ag-wax-seal');
  }
  if (ANY_THEME_CSS_ENABLED) {
    document.documentElement.setAttribute('data-ag-perf-shield', MODULES.perfShield === false ? 'off' : 'on');
  } else {
    document.documentElement.removeAttribute('data-ag-preset');
    document.documentElement.removeAttribute('data-ag-perf-shield');
  }
  if (THEME_COLORS_ENABLED) {
    applyThemeVars(THEME_VARS);
    window.__ag_theme_colors_was_active = true;
  } else {
    applyThemeVars({});
    if (window.__ag_theme_colors_was_active) {
      window.__ag_theme_colors_was_active = false;
      window.__ag_last_surface_sync_key = '';
      syncCurtainSurfaceColor(true);
    }
  }
  if (MODULES.perfShield !== false && document.hidden) {
    document.documentElement.setAttribute('data-ag-window-hidden', '1');
  } else {
    document.documentElement.removeAttribute('data-ag-window-hidden');
  }
  const detectedOs = DETECTED_OS;
  document.documentElement.setAttribute('data-ag-os', detectedOs);

  // 分支对话抽屉（aux-pane-split）滑出过渡帧标记守护：用纯 JS 布尔标志冻结底栏胶囊搬移
  window.__ag_is_pane_animating = false;
  document.documentElement.removeAttribute('data-ag-pane-animating');
  if (!IS_SWARM_PLUGIN_FRAME && MODULES.perfShield !== false && typeof document.addEventListener === 'function') {
    let paneAnimClearTimer = 0;
    const clearPaneAnimating = () => {
      if (paneAnimClearTimer) {
        clearTimeout(paneAnimClearTimer);
        paneAnimClearTimer = 0;
      }
      if (window.__ag_is_pane_animating) {
        window.__ag_is_pane_animating = false;
        if (typeof window.__ag_flush_deferred_pill_after_pane_anim === 'function') {
          window.__ag_flush_deferred_pill_after_pane_anim();
        }
      }
    };
    const isAuxSplitEl = (t) => {
      if (!t || t.nodeType !== 1) return false;
      if (
        t.hasAttribute('data-main-content-body') ||
        t.hasAttribute('data-split-sized') ||
        t.hasAttribute('data-peek-surface')
      ) {
        return true;
      }
      const p = t.parentElement;
      return Boolean(
        p &&
          p.getAttribute &&
          (p.getAttribute('data-testid') === 'aux-pane-split' || p.hasAttribute('data-peek-surface'))
      );
    };
    const isSplitAnimProp = (prop) =>
      prop === 'width' ||
      prop === 'height' ||
      prop === 'margin-right' ||
      prop === 'left' ||
      prop === 'right' ||
      prop === 'clip-path';
    const onSplitTransitionRun = (ev) => {
      if (!ev || !isSplitAnimProp(ev.propertyName)) return;
      if (!isAuxSplitEl(ev.target)) return;
      window.__ag_is_pane_animating = true;
      if (paneAnimClearTimer) clearTimeout(paneAnimClearTimer);
      paneAnimClearTimer = setTimeout(clearPaneAnimating, 280);
    };
    const onSplitTransitionEnd = (ev) => {
      if (!ev || !isSplitAnimProp(ev.propertyName)) return;
      if (!isAuxSplitEl(ev.target)) return;
      if (paneAnimClearTimer) clearTimeout(paneAnimClearTimer);
      paneAnimClearTimer = setTimeout(clearPaneAnimating, 24);
    };
    document.addEventListener('transitionrun', onSplitTransitionRun, true);
    document.addEventListener('transitionend', onSplitTransitionEnd, true);
    document.addEventListener('transitioncancel', onSplitTransitionEnd, true);
    window.__ag_cleanup_fns.push(() => {
      document.removeEventListener('transitionrun', onSplitTransitionRun, true);
      document.removeEventListener('transitionend', onSplitTransitionEnd, true);
      document.removeEventListener('transitioncancel', onSplitTransitionEnd, true);
      if (paneAnimClearTimer) {
        clearTimeout(paneAnimClearTimer);
        paneAnimClearTimer = 0;
      }
      window.__ag_is_pane_animating = false;
    });
  }

  let userStyle = document.getElementById('antigravity-user-custom-style');
  if (MODULES.customCss && CUSTOM_CSS_TEXT.trim()) {
    if (!userStyle) {
      userStyle = document.createElement('style');
      userStyle.id = 'antigravity-user-custom-style';
      if (headTarget) headTarget.appendChild(userStyle);
    }
    if (userStyle.textContent !== CUSTOM_CSS_TEXT) {
      userStyle.textContent = CUSTOM_CSS_TEXT;
      window.__ag_style_rev = (window.__ag_style_rev || 0) + 1;
    }
  } else if (userStyle) {
    userStyle.remove();
    window.__ag_style_rev = (window.__ag_style_rev || 0) + 1;
  }

  function syncDarkStyleSheetEnabled(isDarkModeOverride = undefined) {
    const isDarkNow =
      typeof isDarkModeOverride === 'boolean'
        ? isDarkModeOverride
        : document.documentElement.getAttribute('data-ag-theme-mode') === 'dark' ||
          document.documentElement.classList.contains('dark') ||
          Boolean(document.body && (document.body.classList.contains('dark') || document.body.classList.contains('theme-dark')));
    setStyleSheetDisabledState(document.getElementById('ag-custom-fonts-dark'), !THEME_COLORS_ENABLED || !isDarkNow);
  }

  const MANAGED_TAIL_STYLE_IDS = [
    'ag-custom-fonts',
    'ag-custom-fonts-dark',
    'ag-ui-widgets',
    'ag-ui-widgets-settings',
    'ag-ui-widgets-ctxmenu',
    'ag-user-theme-vars',
    'antigravity-user-custom-style'
  ];
  const MANAGED_STYLE_ID_SET = new Set(['ag-font-faces', ...MANAGED_TAIL_STYLE_IDS]);

  function ensureStylesAtEndOfHead() {
    const h = document.head || document.getElementsByTagName('head')[0];
    if (!h) return;
    const base = document.getElementById('ag-custom-fonts') || document.getElementById('ag-ui-widgets');
    if (!base) return;
    let needsMove = base.parentNode !== h;
    if (!needsMove) {
      for (let sib = base.nextElementSibling; sib; sib = sib.nextElementSibling) {
        if (!MANAGED_STYLE_ID_SET.has(sib.id) && (sib.tagName === 'LINK' || sib.tagName === 'STYLE')) {
          needsMove = true;
          break;
        }
      }
    }
    if (needsMove) {
      const settingsWasDisabled = document.getElementById('ag-ui-widgets-settings')?.disabled ?? true;
      const ctxWasDisabled = document.getElementById('ag-ui-widgets-ctxmenu')?.disabled ?? true;
      // 切勿移动常驻的 #ag-font-faces，防止重建 CSSFontFace 实例
      for (const id of MANAGED_TAIL_STYLE_IDS) {
        const el = document.getElementById(id);
        if (el) h.appendChild(el);
      }
      // 节点移动会触发 Chromium 重建 CSSStyleSheet 实例并重置 disabled=false，立即回锁各分表状态
      syncDarkStyleSheetEnabled();
      setStyleSheetDisabledState(document.getElementById('ag-ui-widgets-settings'), settingsWasDisabled);
      setStyleSheetDisabledState(document.getElementById('ag-ui-widgets-ctxmenu'), ctxWasDisabled);
    }
  }
  ensureStylesAtEndOfHead();

  // ============================================================================
  // 2. 防死锁守护：Antigravity 原生 TanStack Router 缺陷修复（支持热重载更新回调）
  // ============================================================================
  window.__ag_settings_click_fn = (e) => {
    if (IS_SWARM_PLUGIN_FRAME || MODULES.deadlockHealer === false) return;
    const btn = e.target && e.target.closest && e.target.closest('[data-testid="settings-button"]');
    if (!btn) return;

    const hasDialog = !!document.querySelector('[role="dialog"]');
    const urlHasSettings = window.location.search.includes('settingsOpen=true');

    if (!hasDialog && urlHasSettings) {
      const url = new URL(window.location.href);
      url.searchParams.delete('settingsOpen');
      url.searchParams.delete('settingsScreen');
      window.history.replaceState(window.history.state, '', url.toString());
    }
  };

  if (!IS_SWARM_PLUGIN_FRAME && !window.__ag_settings_guard_installed) {
    window.__ag_settings_guard_installed = true;
    document.addEventListener(
      'click',
      (e) => {
        if (typeof window.__ag_settings_click_fn === 'function') {
          window.__ag_settings_click_fn(e);
        }
      },
      true
    );
  }

  // ============================================================================
  // 2.1 缩放快捷键精简兜底（2.36+ 已原生覆盖 ASCII 与小键盘，此处仅补齐中文输入法与 Swarm 子帧转发）
  // ============================================================================
  window.__ag_zoom_keydown_fn = (e) => {
    if (MODULES.zoomShortcuts === false || MODULES.deadlockHealer === false) return;
    if (e.isComposing) return;
    const modKey = e.metaKey && !e.ctrlKey;
    if (!modKey || e.altKey) return;

    const k = String(e.key || '');
    const isCjkImeKey =
      k === 'Process' || k === 'Unidentified' || /[\uFF00-\uFFEF\u3000-\u303F]/.test(k);

    let action = null;
    if (
      k === '-' ||
      k === '_' ||
      e.code === 'NumpadSubtract' ||
      (!e.shiftKey && e.code === 'Minus' && isCjkImeKey)
    ) {
      action = 'out';
    } else if (
      k === '=' ||
      k === '+' ||
      e.code === 'NumpadAdd' ||
      (e.code === 'Equal' && isCjkImeKey)
    ) {
      action = 'in';
    } else if (!e.shiftKey && (k === '0' || e.code === 'Numpad0' || (e.code === 'Digit0' && isCjkImeKey))) {
      action = 'reset';
    }
    if (!action) return;

    // Swarm 子帧内：当 e.key 非宿主 sidecar-key-event 直接识别的 '+'/'='/'-'/'0' 时归一化转发给主窗口
    if (IS_SWARM_PLUGIN_FRAME) {
      if (k !== '+' && k !== '=' && k !== '-' && k !== '0' && window.parent && window.parent !== window) {
        e.preventDefault();
        e.stopPropagation();
        try {
          window.parent.postMessage(
            {
              type: 'sidecar-key-event',
              payload: {
                eventType: 'keydown',
                key: action === 'in' ? '=' : action === 'out' ? '-' : '0',
                code: e.code,
                ctrlKey: !!e.ctrlKey,
                metaKey: !!e.metaKey,
                shiftKey: action === 'reset' ? false : !!e.shiftKey,
                altKey: false,
                repeat: !!e.repeat
              }
            },
            '*'
          );
        } catch (err) {}
      }
      return;
    }

    // 主窗口：普通按键与小键盘交由 2.36+ 原生菜单/hubZoom 处理，仅在中文输入法触发 Process/全角符号时补发
    if (!isCjkImeKey) return;

    const native = window.electronNative;
    if (!native) return;
    const actionFn =
      action === 'out'
        ? native.zoomOut
        : action === 'in'
        ? native.zoomIn
        : typeof native.resetZoom === 'function'
        ? native.resetZoom
        : native.zoomReset;
    if (typeof actionFn !== 'function') return;

    e.preventDefault();
    e.stopPropagation();
    const curFactor = typeof native.getZoomLevel === 'function' ? native.getZoomLevel() : null;
    if (action === 'reset' && typeof curFactor === 'number' && Math.abs(curFactor - 1) < 0.005) {
      return;
    }
    try {
      actionFn.call(native);
    } catch (err) {}
  };

  if (!window.__ag_zoom_guard_installed) {
    window.__ag_zoom_guard_installed = true;
    window.addEventListener(
      'keydown',
      (e) => {
        if (typeof window.__ag_zoom_keydown_fn === 'function') {
          window.__ag_zoom_keydown_fn(e);
        }
      },
      true
    );
  }

  // ============================================================================
  // 3. 昼夜主题模式同步与旧版 localStorage 残留安全清理
  // ============================================================================
  const LEGACY_PRESET_NAMES = new Set([
    'high-contrast',
    'claude-desktop-purewhite',
    'vintage-deep',
    'chuanban-warm-white',
    'claude-desktop-official',
    'absoulutely-chuanban'
  ]);

  let lastSyncedHostMode = null;
  const darkColorSchemeMql =
    typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-color-scheme: dark)') : null;

  function syncChuanbanPreset() {
    try {
      const storedLight = Storage.prototype.getItem.call(localStorage, 'theme-preset-light');
      if (LEGACY_PRESET_NAMES.has(storedLight)) {
        try {
          Storage.prototype.setItem.call(localStorage, 'theme-preset-light', 'Default Light');
        } catch (e) {}
      }
      const storedDark = Storage.prototype.getItem.call(localStorage, 'theme-preset-dark');
      if (LEGACY_PRESET_NAMES.has(storedDark)) {
        try {
          Storage.prototype.setItem.call(localStorage, 'theme-preset-dark', 'Default Dark');
        } catch (e) {}
      }

      const themeActive = ANY_THEME_CSS_ENABLED;
      const targetPreset = themeActive ? 'high-contrast' : '';
      const prevPreset = document.documentElement.getAttribute('data-ag-preset') || '';
      if (themeActive) {
        if (prevPreset !== targetPreset) {
          document.documentElement.setAttribute('data-ag-preset', targetPreset);
        }
      } else if (prevPreset) {
        document.documentElement.removeAttribute('data-ag-preset');
      }

      const htmlEl = document.documentElement;
      const bodyEl = document.body;
      const htmlDataTheme = htmlEl ? htmlEl.getAttribute('data-theme') : null;
      const hostThemeMode = boot.hostThemeMode || null;
      const systemPrefersDark = !!(darkColorSchemeMql && darkColorSchemeMql.matches);
      let isDark = false;
      if (IS_SWARM_PLUGIN_FRAME) {
        // Prefer the owning host's live mode. Saved native values below prevent
        // our own data-theme/color-scheme writes from latching a stale dark fallback.
        const liveParentMode = window.__ag_host_theme_mode;
        const surface = window.__ag_swarm_surface || (window.__ag_swarm_surface = {
          theme: htmlEl.getAttribute('data-theme'),
          scheme: htmlEl.style.getPropertyValue('color-scheme'),
          schemePriority: htmlEl.style.getPropertyPriority('color-scheme'),
          appliedTheme: undefined, appliedScheme: undefined
        });
        if (htmlDataTheme !== surface.appliedTheme) surface.theme = htmlDataTheme;
        const nativeScheme = htmlEl.style.getPropertyValue('color-scheme');
        if (nativeScheme !== surface.appliedScheme) {
          surface.scheme = nativeScheme;
          surface.schemePriority = htmlEl.style.getPropertyPriority('color-scheme');
        }
        const inlineHostBg = (htmlEl.style.getPropertyValue('--background') || '').trim();
        const hostLum = computeColorLuminance(inlineHostBg);
        if (liveParentMode === 'dark' || liveParentMode === 'light') {
          isDark = liveParentMode === 'dark';
        } else if (hostThemeMode === 'dark' || hostThemeMode === 'light') {
          isDark = hostThemeMode === 'dark';
        } else if (hostThemeMode === 'inherit') {
          isDark = systemPrefersDark;
        } else if (hostLum !== null) {
          isDark = hostLum < 0.5;
        } else if (surface.theme === 'dark') {
          isDark = true;
        } else {
          isDark = systemPrefersDark;
        }
        const swarmMode = isDark ? 'dark' : 'light';
        surface.appliedTheme = swarmMode;
        surface.appliedScheme = swarmMode;
        if (htmlEl.getAttribute('data-theme') !== swarmMode) htmlEl.setAttribute('data-theme', swarmMode);
        if (htmlEl.style.getPropertyValue('color-scheme') !== swarmMode) htmlEl.style.setProperty('color-scheme', swarmMode);
      } else {
        const bodyExplicitDark = !!(
          htmlDataTheme === 'dark' ||
          (bodyEl &&
            (bodyEl.classList.contains('dark') ||
              bodyEl.classList.contains('theme-dark') ||
              bodyEl.classList.contains('dark-theme')))
        );
        const bodyExplicitLight = !!(
          htmlDataTheme === 'light' ||
          (bodyEl &&
            (bodyEl.classList.contains('theme-light') ||
              bodyEl.classList.contains('light-theme') ||
              bodyEl.classList.contains('light')))
        );
        let storedThemeMode = null;
        try {
          storedThemeMode = Storage.prototype.getItem.call(localStorage, 'theme-mode');
        } catch (e) {}
        const hasColorSchemeDark = !!(htmlEl && htmlEl.style.colorScheme === 'dark');
        const hasColorSchemeLight = !!(htmlEl && htmlEl.style.colorScheme === 'light');
        const bodyHydrated = !!(bodyEl && bodyEl.hasAttribute('data-agy-theme'));
        if (bodyExplicitDark) {
          isDark = true;
        } else if (bodyExplicitLight) {
          isDark = false;
        } else if (hasColorSchemeDark) {
          isDark = true;
        } else if (hasColorSchemeLight) {
          isDark = false;
        } else if (bodyHydrated) {
          isDark = false;
        } else if (hostThemeMode === 'dark') {
          isDark = true;
        } else if (hostThemeMode === 'light') {
          isDark = false;
        } else if (hostThemeMode === 'inherit') {
          isDark = systemPrefersDark;
        } else if (storedThemeMode === 'dark') {
          isDark = true;
        } else if (storedThemeMode === 'light') {
          isDark = false;
        } else {
          isDark = systemPrefersDark;
        }
      }
      const targetMode = isDark ? 'dark' : 'light';
      const prevMode = document.documentElement.getAttribute('data-ag-theme-mode');
      if (prevMode !== targetMode || prevPreset !== targetPreset) {
        document.documentElement.setAttribute('data-ag-theme-mode', targetMode);
      }
      if (typeof syncDarkStyleSheetEnabled === 'function') {
        syncDarkStyleSheetEnabled(isDark);
      }
      window.__ag_resolved_theme_mode = targetMode;
      if (IS_SWARM_PLUGIN_FRAME && document.documentElement) {
        // 唤醒 swarm_app.js 监听 html[style] 的原生 MutationObserver，使沙盒纪要员 srcdoc iframe 同步最新变量
        const swarmThemeSig = `${targetMode}|${targetPreset}`;
        if (window.__ag_last_swarm_theme_sig !== swarmThemeSig) {
          window.__ag_last_swarm_theme_sig = swarmThemeSig;
          const nextRev = (window.__ag_swarm_theme_rev || 0) + 1;
          window.__ag_swarm_theme_rev = nextRev;
          document.documentElement.style.setProperty('--ag-swarm-theme-rev', String(nextRev));
        }
      }
      if (!IS_SWARM_PLUGIN_FRAME && lastSyncedHostMode !== targetMode &&
          typeof window.__agSyncHostThemeMode === 'function') {
        try {
          window.__agSyncHostThemeMode(targetMode);
          lastSyncedHostMode = targetMode;
        } catch (e) {}
      }
      if (THEME_COLORS_ENABLED) {
        const bodyStateFlag = bodyEl ? (bodyEl.hasAttribute('data-agy-theme') ? 2 : 1) : 0;
        const surfaceSyncKey = `${targetMode}|${targetPreset}|${bodyStateFlag}|${window.__ag_style_rev || 0}`;
        if (window.__ag_last_surface_sync_key !== surfaceSyncKey) {
          if (bodyEl) {
            window.__ag_last_surface_sync_key = surfaceSyncKey;
          }
          syncCurtainSurfaceColor();
        }
      }
    } catch (e) {}
  }

  window.__ag_sync_preset_fn = syncChuanbanPreset;
  window.__ag_set_host_theme_mode = (mode) => {
    if (!IS_SWARM_PLUGIN_FRAME || (mode !== null && mode !== 'dark' && mode !== 'light')) return;
    window.__ag_host_theme_mode = mode;
    window.__ag_sync_preset_fn?.();
  };
  window.__ag_set_host_ui_lang = (nextUiLang) => {
    if (!IS_SWARM_PLUGIN_FRAME && window.__ag_pending_persist_ui_lang !== undefined) {
      return;
    }
    const norm = !HAS_LOCALE_PACK || String(nextUiLang || '').trim().toLowerCase() === 'en' ? 'en' : 'target';
    window.__ag_host_ui_lang = norm;
    if (typeof window.__ag_set_ui_lang_fn === 'function') {
      window.__ag_set_ui_lang_fn(norm, false);
    } else {
      window.__ag_runtime_ui_lang = norm;
      if (document.documentElement) {
        document.documentElement.setAttribute('data-ag-lang', isUiEnglish() ? 'en' : INSTALLED_LOCALE);
      }
      if (typeof window.__ag_apply_i18n_dom_state === 'function') {
        window.__ag_apply_i18n_dom_state();
      }
      if (typeof window.__ag_refresh_self_ui_lang === 'function') {
        window.__ag_refresh_self_ui_lang();
      }
    }
  };

  if (window.__ag_theme_mode_observer) {
    try {
      window.__ag_theme_mode_observer.disconnect();
    } catch (e) {}
    window.__ag_theme_mode_observer = null;
  }
  if (typeof MutationObserver !== 'undefined') {
    try {
      const scheduleModeSync = () => {
        if (
          THEME_COLORS_ENABLED &&
          document.documentElement &&
          (document.documentElement.getAttribute('data-ag-theme-mode') === 'dark' ||
            document.documentElement.classList.contains('dark') ||
            Boolean(document.body && (document.body.classList.contains('dark') || document.body.classList.contains('theme-dark'))))
        ) {
          setStyleSheetDisabledState(document.getElementById('ag-custom-fonts-dark'), false);
        }
        if (document.hidden || typeof requestAnimationFrame !== 'function') {
          if (!window.__ag_mode_obs_timer) {
            window.__ag_mode_obs_timer = setTimeout(() => {
              window.__ag_mode_obs_timer = null;
              if (typeof window.__ag_sync_preset_fn === 'function') window.__ag_sync_preset_fn();
            }, 0);
          }
        } else if (!window.__ag_mode_obs_raf) {
          window.__ag_mode_obs_raf = requestAnimationFrame(() => {
            window.__ag_mode_obs_raf = null;
            if (typeof window.__ag_sync_preset_fn === 'function') window.__ag_sync_preset_fn();
          });
        }
      };
      const modeObs = new MutationObserver(scheduleModeSync);
      if (document.body) {
        modeObs.observe(document.body, { attributes: true, attributeFilter: ['class'] });
      }
      if (document.documentElement) {
        modeObs.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style', 'data-theme'] });
      }
      window.__ag_theme_mode_observer = modeObs;
    } catch (e) {}
  }
  if (window.__ag_mql_cleanup) {
    try {
      window.__ag_mql_cleanup();
    } catch (e) {}
    window.__ag_mql_cleanup = null;
  }
  if (typeof window.matchMedia === 'function') {
    try {
      const mql = window.matchMedia('(prefers-color-scheme: dark)');
      const onSchemeChange = () => {
        if (typeof window.__ag_sync_preset_fn === 'function') window.__ag_sync_preset_fn();
      };
      mql.addEventListener?.('change', onSchemeChange);
      window.__ag_mql_cleanup = () => mql.removeEventListener?.('change', onSchemeChange);
    } catch (e) {}
  }

  syncChuanbanPreset();
  window.__ag_patch_version = PATCH_VERSION;

  // ============================================================================
  // 3.2 设置 -> 外观（Appearance）免刷新界面语言切换行（[EN | 中文]）
  // 严格不修改原生 3 枚主题按钮，仅在 .agy-card 末尾追加语言行并支持双语实时联动
  // ============================================================================
  if (!IS_SWARM_PLUGIN_FRAME) {
    let langTtDismissBound = false;
    const onLangTtDismiss = () => hideLangBtnTooltip();
    function bindLangTtDismiss() {
      if (langTtDismissBound || typeof window.addEventListener !== 'function') return;
      langTtDismissBound = true;
      window.addEventListener('pointerdown', onLangTtDismiss, true);
      window.addEventListener('keydown', onLangTtDismiss, true);
      window.addEventListener('blur', onLangTtDismiss);
    }
    function unbindLangTtDismiss() {
      if (!langTtDismissBound || typeof window.removeEventListener !== 'function') return;
      langTtDismissBound = false;
      window.removeEventListener('pointerdown', onLangTtDismiss, true);
      window.removeEventListener('keydown', onLangTtDismiss, true);
      window.removeEventListener('blur', onLangTtDismiss);
    }

    function hideLangBtnTooltip() {
      if (window.__ag_theme_btn_tt_timer) {
        try {
          clearTimeout(window.__ag_theme_btn_tt_timer);
        } catch (e) {}
        window.__ag_theme_btn_tt_timer = null;
      }
      unbindLangTtDismiss();
      const tt = document.getElementById('ag-theme-btn-tooltip');
      if (tt) {
        tt.removeAttribute('data-visible');
      }
    }

    window.__ag_cleanup_fns.push(() => {
      hideLangBtnTooltip();
    });

    function scheduleLangBtnTooltip(anchorBtn, text) {
      hideLangBtnTooltip();
      window.__ag_theme_btn_tt_timer = setTimeout(() => {
        window.__ag_theme_btn_tt_timer = null;
        if (!anchorBtn || !anchorBtn.isConnected || !document.body) {
          hideLangBtnTooltip();
          return;
        }
        let tt = document.getElementById('ag-theme-btn-tooltip');
        if (!tt) {
          tt = document.createElement('div');
          tt.id = 'ag-theme-btn-tooltip';
          document.body.appendChild(tt);
        }
        tt.textContent = text;
        const r = anchorBtn.getBoundingClientRect();
        tt.style.left = Math.round(r.left + r.width / 2) + 'px';
        tt.style.top = Math.round(r.top - 8) + 'px';
        tt.setAttribute('data-visible', '1');
        bindLangTtDismiss();
      }, 260);
    }

    function scheduleUiLangPersist(val) {
      window.__ag_pending_persist_ui_lang = val;
      if (window.__ag_persist_lang_timer) {
        clearTimeout(window.__ag_persist_lang_timer);
      }
      window.__ag_persist_lang_timer = setTimeout(() => {
        window.__ag_persist_lang_timer = null;
        const pendingVal = window.__ag_pending_persist_ui_lang;
        window.__ag_pending_persist_ui_lang = undefined;
        if (pendingVal !== undefined && typeof window.__agSetUiLang === 'function') {
          try {
            window.__agSetUiLang(pendingVal);
          } catch (e) {}
        }
      }, 120);
    }

    function syncAppearanceLangToggle() {
      const uiStr = getSelfUiStrings();
      const activeLangSlot = isUiEnglish() ? 'en' : 'target';
      const langRows = document.querySelectorAll('[data-ag-lang-row="1"]');
      for (let i = 0; i < langRows.length; i++) {
        const row = langRows[i];
        const lbl = row.querySelector('[data-ag-lang-row-label="1"]');
        if (lbl && lbl.textContent !== uiStr.rowLabel) {
          lbl.textContent = uiStr.rowLabel;
        }
        const lGroup = row.querySelector('[data-ag-lang-toggle-group="1"]');
        if (lGroup) {
          if (lGroup.getAttribute('data-ag-active-lang') !== activeLangSlot) {
            lGroup.setAttribute('data-ag-active-lang', activeLangSlot);
          }
          const enBtn = lGroup.querySelector('button[data-ag-lang-btn="en"]');
          const tgtBtn = lGroup.querySelector('button[data-ag-lang-btn="target"]');
          if (enBtn) {
            const enOn = activeLangSlot === 'en';
            if (enBtn.getAttribute('aria-label') !== uiStr.enTooltip) enBtn.setAttribute('aria-label', uiStr.enTooltip);
            if (enBtn.getAttribute('aria-pressed') !== String(enOn)) enBtn.setAttribute('aria-pressed', String(enOn));
          }
          if (tgtBtn) {
            const tgtOn = activeLangSlot === 'target';
            if (tgtBtn.getAttribute('aria-pressed') !== String(tgtOn)) tgtBtn.setAttribute('aria-pressed', String(tgtOn));
          }
        }
      }
    }

    function refreshSelfOwnedUiLang() {
      if (typeof document.querySelectorAll === 'function') {
        document.querySelectorAll('.ag-live-metrics-pill').forEach((p) => {
          p.__ag_cached_needed_w = 0;
        });
      }
      syncAppearanceLangToggle();
      if (typeof window.__ag_rerender_quota_fn === 'function') {
        try {
          window.__ag_rerender_quota_fn();
        } catch (e) {}
      }
      if (typeof window.__ag_check_route_fn === 'function') {
        try {
          window.__ag_check_route_fn();
        } catch (e) {}
      }
    }
    window.__ag_refresh_self_ui_lang = refreshSelfOwnedUiLang;

    function setRuntimeUiLang(nextUiLang, persist = true) {
      const normalized = !HAS_LOCALE_PACK || String(nextUiLang || '').trim().toLowerCase() === 'en' ? 'en' : 'target';
      const prev = isUiEnglish() ? 'en' : 'target';
      window.__ag_runtime_ui_lang = normalized;
      window.__ag_host_ui_lang = normalized;
      if (document.documentElement) {
        document.documentElement.setAttribute('data-ag-lang', isUiEnglish() ? 'en' : INSTALLED_LOCALE);
      }
      hideLangBtnTooltip();
      if (prev !== normalized && typeof window.__ag_apply_i18n_dom_state === 'function') {
        window.__ag_apply_i18n_dom_state();
      }
      refreshSelfOwnedUiLang();
      if (persist) {
        scheduleUiLangPersist(normalized);
      }
    }
    window.__ag_set_ui_lang_fn = setRuntimeUiLang;
    window.__ag_sync_lang_toggle_fn = syncAppearanceLangToggle;

    function isNativeThemeToggleGroup(group) {
      if (!group || group.nodeType !== 1) return null;
      if (group.getAttribute('data-ag-lang-toggle-group') === '1') return null;
      const btns = [];
      for (let i = 0; i < group.children.length; i++) {
        const ch = group.children[i];
        if (ch && ch.tagName === 'BUTTON') btns.push(ch);
      }
      if (btns.length !== 3) return null;
      const classifyBtn = (btn) => {
        const pathEl = btn.querySelector('svg path');
        const d = pathEl ? String(pathEl.getAttribute('d') || '') : '';
        const aria = String(btn.getAttribute('aria-label') || '').trim().toLowerCase();
        if (d.startsWith('M263.85-140') || aria === 'system' || aria === '跟随系统') return 'system';
        if (d.startsWith('M565-395') || aria === 'light' || aria === '浅色' || aria === '浅色主题') return 'light';
        if (d.startsWith('M481.15-140') || aria === 'dark' || aria === '深色' || aria === '深色主题') return 'dark';
        return null;
      };
      const kinds = btns.map(classifyBtn);
      if (kinds[0] === 'system' && kinds[1] === 'light' && kinds[2] === 'dark') {
        return { lightBtn: btns[1] };
      }
      return null;
    }

    function mountLangRowForThemeGroup(group) {
      const matched = isNativeThemeToggleGroup(group);
      if (!matched) return false;
      const themeRow = group.closest ? group.closest('.agy-card > div') : null;
      const card = themeRow ? themeRow.parentElement : null;
      if (!card) return false;

      let mounted = false;
      if (HAS_LOCALE_PACK && !card.querySelector('[data-ag-lang-row="1"]')) {
        const localeInfo = LOCALE_META[INSTALLED_LOCALE] || LOCALE_META['zh-CN'];
        const langRow = document.createElement('div');
        langRow.setAttribute('data-ag-lang-row', '1');
        langRow.className =
          themeRow.className || 'py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center';

        const leftCol = document.createElement('div');
        leftCol.className = 'flex-1 flex flex-col gap-0.5';
        const labelInner = document.createElement('div');
        labelInner.className = 'flex items-center gap-1.5';
        const labelSpan = document.createElement('span');
        labelSpan.setAttribute('data-ag-lang-row-label', '1');
        labelSpan.textContent = getSelfUiStrings().rowLabel;
        labelInner.appendChild(labelSpan);
        leftCol.appendChild(labelInner);

        const rightCol = document.createElement('div');
        rightCol.className = 'shrink-0';
        const langGroup = document.createElement('div');
        langGroup.setAttribute('data-orientation', 'horizontal');
        langGroup.setAttribute('aria-orientation', 'horizontal');
        langGroup.setAttribute('role', 'group');
        langGroup.setAttribute('data-slot', 'toggle-group');
        langGroup.setAttribute('data-ag-lang-toggle-group', '1');
        langGroup.setAttribute('data-ag-active-lang', isUiEnglish() ? 'en' : 'target');
        langGroup.className = group.className;

        const mkLangBtn = (slotVal, labelText, getTipFn) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.setAttribute('data-ag-lang-btn', slotVal);
          b.setAttribute('aria-label', getTipFn());
          b.setAttribute('aria-pressed', String((isUiEnglish() ? 'en' : 'target') === slotVal));
          b.className = matched.lightBtn.className;
          b.textContent = labelText;
          b.addEventListener('mouseenter', () => {
            scheduleLangBtnTooltip(b, getTipFn());
          });
          b.addEventListener('mouseleave', hideLangBtnTooltip);
          b.addEventListener('focus', () => {
            scheduleLangBtnTooltip(b, getTipFn());
          });
          b.addEventListener('blur', hideLangBtnTooltip);
          b.addEventListener('click', (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            window.__ag_set_ui_lang_fn?.(slotVal, true);
          });
          return b;
        };

        langGroup.appendChild(mkLangBtn('en', 'EN', () => getSelfUiStrings().enTooltip));
        langGroup.appendChild(mkLangBtn('target', localeInfo.btnLabel, () => localeInfo.tooltip));
        rightCol.appendChild(langGroup);
        langRow.appendChild(leftCol);
        langRow.appendChild(rightCol);
        card.appendChild(langRow);
        mounted = true;
      }

      return mounted;
    }

    function ensureAppearanceLangToggle(root) {
      if (!document.body) return;
      const scope = root && root.nodeType === 1 ? root : document;
      const selector = '[data-slot="toggle-group"]:not([data-ag-lang-toggle-group="1"])';
      let mountedAny = false;
      if (scope.matches && scope.matches(selector)) {
        if (mountLangRowForThemeGroup(scope)) mountedAny = true;
      }
      if (scope.querySelectorAll) {
        const groups = scope.querySelectorAll(selector);
        for (let i = 0; i < groups.length; i++) {
          if (mountLangRowForThemeGroup(groups[i])) mountedAny = true;
        }
      }
      if (mountedAny) {
        syncAppearanceLangToggle();
      }
    }
    window.__ag_ensure_lang_toggle_fn = ensureAppearanceLangToggle;

    if (window.__ag_appearance_toggle_observer) {
      try {
        window.__ag_appearance_toggle_observer.disconnect();
      } catch (e) {}
      window.__ag_appearance_toggle_observer = null;
    }
    if (typeof MutationObserver !== 'undefined') {
      const APPEARANCE_SKIP_SELECTOR =
        '[data-markdown-root], [data-testid="user-message-content"], .agy-user-bubble, .prose, .markdown, pre, code, .monaco-editor, .monaco-diff-editor, .view-lines, .code-line, .xterm, .pdf-sdk-root, #ag-live-metrics-pill, .ag-live-metrics-pill, [data-ag-metrics-pill], [data-ag-lang-row="1"], [data-testid="conversation-list-sidebar"], [data-testid="conversation-row-sidebar"], [data-testid="conversation-row-history"], [data-testid^="sidebar-agent-row-"]';
      const scheduleAppearanceGroupScan = () => {
        if (document.hidden || typeof requestAnimationFrame !== 'function') {
          if (!window.__ag_appearance_scan_timer) {
            window.__ag_appearance_scan_timer = setTimeout(() => {
              window.__ag_appearance_scan_timer = null;
              ensureAppearanceLangToggle(document);
            }, 0);
          }
        } else if (!window.__ag_appearance_scan_raf) {
          window.__ag_appearance_scan_raf = requestAnimationFrame(() => {
            window.__ag_appearance_scan_raf = null;
            ensureAppearanceLangToggle(document);
          });
        }
      };
      window.__ag_appearance_toggle_observer = new MutationObserver((mutations) => {
        let shouldScan = false;
        let sawRemoved = false;
        for (let i = 0; i < mutations.length; i++) {
          const m = mutations[i];
          if (m.type !== 'childList') continue;
          const t = m.target && m.target.nodeType === 1 ? m.target : null;
          if (t && t.closest && t.closest(APPEARANCE_SKIP_SELECTOR)) continue;
          if (!shouldScan && m.addedNodes.length > 0) {
            for (let j = 0; j < m.addedNodes.length; j++) {
              const n = m.addedNodes[j];
              if (!n || n.nodeType !== 1) continue;
              if (n.matches && n.matches(APPEARANCE_SKIP_SELECTOR)) continue;
              shouldScan = true;
              break;
            }
          }
          if (!sawRemoved && m.removedNodes.length > 0) {
            for (let k = 0; k < m.removedNodes.length; k++) {
              const rn = m.removedNodes[k];
              if (rn && rn.nodeType === 1) {
                sawRemoved = true;
                break;
              }
            }
          }
        }
        if (typeof window.__ag_set_settings_style_active === 'function') {
          if (shouldScan && document.querySelector(SETTINGS_SURFACE_SEL)) {
            window.__ag_set_settings_style_active(true);
          } else if (sawRemoved && !document.querySelector(SETTINGS_SURFACE_SEL)) {
            window.__ag_set_settings_style_active(false);
          }
        }
        if (shouldScan) {
          scheduleAppearanceGroupScan();
        }
      });
      if (document.body) {
        window.__ag_appearance_toggle_observer.observe(document.body, { childList: true, subtree: true });
      }
    }

    ensureAppearanceLangToggle(document);
    syncAppearanceLangToggle();
  }

  // ============================================================================
  // 3.5 模型名称同行实时指标胶囊 (Scheme C: TPS · TTFT · Ctx/256k · Out + Hover 详情卡)
  // 支持多窗格/多分屏与 /btw 独立挂载、动态宽度折行；不包含标题外挂。
  // ============================================================================
  const metricsGeneration = Symbol('metrics-payload');
  window.__ag_metrics_generation = metricsGeneration;
  const metricsIsCurrent = () => window.__ag_metrics_generation === metricsGeneration;
  const MIDDLE_ENTER_BOTTOM_PX = 165;
  const MIDDLE_EXIT_BOTTOM_PX = 180;
  const CASCADE_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const AUX_CONVO_TAB_RE =
    /^(?:side_question|subagent_convo)__([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;
  function extractAuxConvoTabUuid(raw) {
    const m = String(raw || '').trim().match(AUX_CONVO_TAB_RE);
    return m ? m[1].toLowerCase() : '';
  }
  function isWeakMapInstance(v) {
    return (
      v instanceof WeakMap ||
      !!(
        v &&
        typeof v.get === 'function' &&
        typeof v.set === 'function' &&
        typeof v.delete === 'function' &&
        typeof v.has === 'function'
      )
    );
  }
  if (!isWeakMapInstance(window.__ag_pill_tooltip_map)) {
    window.__ag_pill_tooltip_map = new WeakMap();
  }
  const pillTooltipMap = window.__ag_pill_tooltip_map;
  const rowStateMap = new WeakMap();
  const activeMetricsObservers = new Set();
  const activeMetricsRows = new Map();
  const activeMetricsRafs = new Set();
  const metricsRouteTimers = new Set();
  const pendingPillLayoutBoxes = new Set();
  const deferredAnimBoxes = new Set();
  let pillLayoutRafId = 0;
  let routeCheckRafId = 0;

  function scheduleTrackedHandle(trackSet, schedulerFn, callback) {
    let settled = false;
    let handle = 0;
    handle = schedulerFn(() => {
      settled = true;
      if (handle) trackSet.delete(handle);
      if (metricsIsCurrent()) callback();
    });
    if (!settled && handle) trackSet.add(handle);
    return settled ? 0 : handle;
  }

  function scheduleDeferredPillLayout(box) {
    if (!box || IS_SWARM_PLUGIN_FRAME || !MODULES.metrics || !metricsIsCurrent()) return;
    if (MODULES.perfShield !== false && window.__ag_is_pane_animating === true) {
      deferredAnimBoxes.add(box);
      return;
    }
    pendingPillLayoutBoxes.add(box);
    if (pillLayoutRafId) return;
    pillLayoutRafId = scheduleTrackedHandle(activeMetricsRafs, requestAnimationFrame, () => {
      pillLayoutRafId = 0;
      if (pendingPillLayoutBoxes.size === 0) return;
      const queued = Array.from(pendingPillLayoutBoxes);
      pendingPillLayoutBoxes.clear();
      for (let i = 0; i < queued.length; i++) {
        const b = queued[i];
        if (b && b.isConnected) {
          ensureMetricsPillForBox(b, true, false);
        }
      }
    });
  }

  let deferredRouteMountAfterAnim = false;
  window.__ag_flush_deferred_pill_after_pane_anim = () => {
    const needRouteMount = deferredRouteMountAfterAnim;
    deferredRouteMountAfterAnim = false;
    if (deferredAnimBoxes.size > 0) {
      const queued = Array.from(deferredAnimBoxes);
      deferredAnimBoxes.clear();
      for (let i = 0; i < queued.length; i++) {
        const b = queued[i];
        if (b && b.isConnected) {
          scheduleDeferredPillLayout(b);
        }
      }
    }
    if (needRouteMount && typeof window.__ag_check_route_fn === 'function') {
      window.__ag_check_route_fn();
    }
  };

  if (!window.__ag_metrics_by_id || window.__ag_metrics_cache_ver !== PATCH_VERSION) {
    window.__ag_metrics_by_id = Object.create(null);
    window.__ag_metrics_cache_ver = PATCH_VERSION;
  }
  const metricsById = window.__ag_metrics_by_id;
  const pendingRunUntilByCid = Object.create(null);
  let lastMetricsReqAt = 0;
  let metricsDomCheckRafId = 0;
  let metricsDomObserverStarted = false;
  const PENDING_RING_SVG =
    '<svg class="ag-ctx-ring ag-ctx-ok" width="13" height="13" viewBox="0 0 16 16" aria-hidden="true"><circle class="ag-ctx-ring-track" cx="8" cy="8" r="5.8" fill="none" stroke-width="2.1"/><circle class="ag-ctx-ring-fill" cx="8" cy="8" r="5.8" fill="none" stroke-width="2.1" stroke-linecap="round" stroke-dasharray="36.44" stroke-dashoffset="32.80" transform="rotate(-90 8 8)"/></svg>';

  // 3.5.1 模型配额实时模块（读取页面 React 既有 retrieveUserQuotaSummary 服务；底栏常驻 Gemini 极简斜杠，悬浮详情卡双列同心卡）
  const QUOTA_ENABLED = !IS_SWARM_PLUGIN_FRAME && MODULES.metrics && MODULES.quota !== false;
  const QUOTA_MIN_FETCH_INTERVAL_MS = 20000;
  const QUOTA_STALE_HOVER_MS = 45000;
  const QUOTA_POLL_INTERVAL_MS = 120000;
  const QUOTA_STEP_DEBOUNCE_MS = 3500;
  const QUOTA_INIT_RETRY_DELAYS_MS = [800, 2500, 6000];
  let quotaState =
    QUOTA_ENABLED && window.__ag_quota_snapshot && typeof window.__ag_quota_snapshot === 'object'
      ? window.__ag_quota_snapshot
      : null;
  let cachedQuotaService = null;
  let quotaFetchInFlight = null;
  let quotaLastAttemptAt = 0;
  let quotaInitStarted = false;
  let quotaStepTimer = null;
  const quotaRetryTimers = new Set();

  function parseQuotaResetTimeMs(rt) {
    if (rt === null || rt === undefined) return 0;
    if (typeof rt === 'number') {
      if (!Number.isFinite(rt) || rt <= 0) return 0;
      return rt > 1e12 ? rt : Math.round(rt * 1000);
    }
    if (typeof rt === 'bigint') {
      const n = Number(rt);
      return Number.isFinite(n) && n > 0 ? (n > 1e12 ? n : Math.round(n * 1000)) : 0;
    }
    if (typeof rt === 'string') {
      const trimmed = rt.trim();
      if (!trimmed) return 0;
      if (/^\d+$/.test(trimmed)) {
        const n = Number(trimmed);
        return Number.isFinite(n) && n > 0 ? (n > 1e12 ? n : Math.round(n * 1000)) : 0;
      }
      const parsed = Date.parse(trimmed);
      return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    }
    if (typeof rt === 'object' && rt.seconds !== undefined && rt.seconds !== null) {
      const sec = Number(rt.seconds);
      const nanos = Number(rt.nanos || 0);
      if (!Number.isFinite(sec) || sec <= 0) return 0;
      return Math.round(sec * 1000 + (Number.isFinite(nanos) ? nanos / 1e6 : 0));
    }
    return 0;
  }

  function parseQuotaBucketFraction(bucket) {
    if (!bucket || typeof bucket !== 'object') return null;
    if (bucket.remaining && typeof bucket.remaining === 'object') {
      const val = Number(bucket.remaining.value);
      if (Number.isFinite(val)) return Math.max(0, Math.min(1, val));
    }
    if (typeof bucket.remainingFraction === 'number' && Number.isFinite(bucket.remainingFraction)) {
      return Math.max(0, Math.min(1, bucket.remainingFraction));
    }
    return null;
  }

  function parseQuotaSummaryResponse(raw, nowMs = Date.now()) {
    if (!raw || typeof raw !== 'object') return null;
    const body = raw.response && typeof raw.response === 'object' ? raw.response : raw;
    const groups = Array.isArray(body.groups) ? body.groups : [];
    const gemini = { h5: null, weekly: null };
    const claude = { h5: null, weekly: null };

    const assignBucket = (target, bucket) => {
      if (!bucket || typeof bucket !== 'object') return;
      const frac = parseQuotaBucketFraction(bucket);
      if (frac === null) return;
      const pct = Math.max(0, Math.min(100, Math.round(frac * 100)));
      const resetMs = parseQuotaResetTimeMs(bucket.resetTime);
      const win = String(bucket.window || '').trim().toLowerCase();
      const bid = String(bucket.bucketId || '').trim().toLowerCase();
      const dname = String(bucket.displayName || '').trim().toLowerCase();
      const item = { pct, fraction: frac, resetMs };
      if (win === '5h' || /5h|five[\s-]*hour/.test(bid) || /5[\s-]*h|five[\s-]*hour/.test(dname)) {
        target.h5 = item;
      } else if (win === 'weekly' || /week|7d/.test(bid) || /weekly/.test(dname)) {
        target.weekly = item;
      }
    };

    for (let i = 0; i < groups.length; i++) {
      const g = groups[i];
      if (!g || typeof g !== 'object') continue;
      const buckets = Array.isArray(g.buckets) ? g.buckets : [];
      const gName = String(g.displayName || '').toLowerCase();
      const hasGeminiId = buckets.some((b) => /^gemini[-_]/i.test(String(b?.bucketId || '')));
      const has3pId = buckets.some((b) => /^(?:3p|claude|gpt)[-_]/i.test(String(b?.bucketId || '')));
      const target =
        /gemini/.test(gName) || hasGeminiId
          ? gemini
          : /claude|gpt|3p/.test(gName) || has3pId
            ? claude
            : null;
      if (!target) continue;
      for (let j = 0; j < buckets.length; j++) {
        assignBucket(target, buckets[j]);
      }
    }

    if (!gemini.h5 && !gemini.weekly && !claude.h5 && !claude.weekly) {
      return null;
    }
    return {
      gemini,
      claude,
      fetchedAt: nowMs
    };
  }

  function getQuotaTone(pct) {
    if (pct <= 10) return 'crit';
    if (pct <= 20) return 'warn';
    return 'ok';
  }

  function formatQuotaReset(bucket, isEn, nowMs = Date.now()) {
    if (!bucket) return '--';
    if (bucket.pct >= 100 || bucket.fraction >= 0.999) {
      return isEn ? 'Full' : '满额';
    }
    if (!bucket.resetMs || bucket.resetMs <= nowMs) {
      return isEn ? 'Resetting' : '即将重置';
    }
    const diffMin = Math.max(0, Math.round((bucket.resetMs - nowMs) / 60000));
    if (diffMin < 1) {
      return isEn ? '<1m' : '<1m 后重置';
    }
    let dur = '';
    if (diffMin < 60) {
      dur = `${diffMin}m`;
    } else if (diffMin < 1440) {
      const h = Math.floor(diffMin / 60);
      const m = diffMin % 60;
      dur = m > 0 ? `${h}h ${m}m` : `${h}h`;
    } else {
      const d = Math.floor(diffMin / 1440);
      const h = Math.floor((diffMin % 1440) / 60);
      dur = h > 0 ? `${d}d ${h}h` : `${d}d`;
    }
    return isEn ? dur : `${dur} 后重置`;
  }

  function formatQuotaSyncAge(fetchedAt, isEn, nowMs = Date.now()) {
    const ageMs = Math.max(0, nowMs - (Number(fetchedAt) || nowMs));
    const mins = Math.floor(ageMs / 60000);
    if (mins < 1) {
      return isEn ? 'Remaining · just now' : '剩余额度 · 刚刚同步';
    }
    if (mins < 60) {
      return isEn ? `Remaining · ${mins}m ago` : `剩余额度 · ${mins}分钟前`;
    }
    const hrs = Math.floor(mins / 60);
    return isEn ? `Remaining · ${hrs}h ago` : `剩余额度 · ${hrs}小时前`;
  }

  function getQuotaRenderSig(snap, isEn) {
    if (!snap) return '';
    const g = snap.gemini || {};
    const c = snap.claude || {};
    return [
      isEn ? 'en' : 'zh',
      g.h5 ? `${g.h5.pct}@${g.h5.resetMs}` : '-',
      g.weekly ? `${g.weekly.pct}@${g.weekly.resetMs}` : '-',
      c.h5 ? `${c.h5.pct}@${c.h5.resetMs}` : '-',
      c.weekly ? `${c.weekly.pct}@${c.weekly.resetMs}` : '-',
      snap.fetchedAt || 0
    ].join(':');
  }

  function buildQuotaInlineHtml(snap, isEn) {
    if (!snap || !snap.gemini) return '';
    const { h5, weekly } = snap.gemini;
    if (!h5 && !weekly) return '';
    const parts = [];
    if (h5) {
      parts.push(
        `<span class="ag-q-lbl">5h</span><span class="ag-q-num ag-q-${getQuotaTone(h5.pct)}">${h5.pct}%</span>`
      );
    }
    if (weekly) {
      parts.push(
        `<span class="ag-q-lbl">${isEn ? '7d' : '周'}</span><span class="ag-q-num ag-q-${getQuotaTone(weekly.pct)}">${weekly.pct}%</span>`
      );
    }
    return `<span class="ag-quota-inline">${parts.join('<span class="ag-q-slash">/</span>')}</span>`;
  }

  function buildQuotaTooltipCardHtml(title, pool, isEn, nowMs) {
    if (!pool || (!pool.h5 && !pool.weekly)) return '';
    const renderItem = (label, bucket) => {
      if (!bucket) return '';
      const tone = getQuotaTone(bucket.pct);
      const resetTxt = formatQuotaReset(bucket, isEn, nowMs);
      return `<div class="ag-tt-qitem"><div class="ag-tt-qrow"><span class="ag-tt-qmeta">${label} <span class="ag-tt-qreset">· ${resetTxt}</span></span><span class="ag-tt-qpct ag-q-${tone}">${bucket.pct}%</span></div><span class="ag-tt-qtrack"><span class="ag-tt-qfill ag-q-${tone}" style="width:${bucket.pct}%"></span></span></div>`;
    };
    const rows = [
      renderItem('5h', pool.h5),
      renderItem(isEn ? 'Weekly' : '周', pool.weekly)
    ].filter(Boolean).join('');
    if (!rows) return '';
    return `<div class="ag-tt-qcard"><div class="ag-tt-qcard-title">${title}</div>${rows}</div>`;
  }

  function buildQuotaTooltipHtml(snap, isEn, hasMetricsAbove, nowMs = Date.now()) {
    if (!snap) return '';
    const cards = [
      buildQuotaTooltipCardHtml('Gemini', snap.gemini, isEn, nowMs),
      buildQuotaTooltipCardHtml(isEn ? 'Claude &amp; GPT' : 'Claude 与 GPT', snap.claude, isEn, nowMs)
    ].filter(Boolean);
    if (cards.length === 0) return '';
    const title = isEn ? 'Model Quota' : '模型用量';
    const meta = formatQuotaSyncAge(snap.fetchedAt, isEn, nowMs);
    const gridCls = cards.length === 1 ? 'ag-tt-quota-grid ag-tt-quota-grid--single' : 'ag-tt-quota-grid';
    return `<div class="ag-tt-hdr${hasMetricsAbove ? ' ag-tt-sec' : ''}"><span>${title}</span><span class="ag-tt-hdr-meta">${meta}</span></div><div class="${gridCls}">${cards.join('')}</div>`;
  }

  function composePillTooltipHtml(pill, nowMs = Date.now()) {
    const baseMetricsHtml = pill && pill.__ag_metrics_tooltip_html ? String(pill.__ag_metrics_tooltip_html) : '';
    const hasMetricsAbove = Boolean(baseMetricsHtml);
    const quotaHtml = QUOTA_ENABLED && quotaState ? buildQuotaTooltipHtml(quotaState, isUiEnglish(), hasMetricsAbove, nowMs) : '';
    const hasAboveExt = hasMetricsAbove || Boolean(quotaHtml);
    const extCliHtml =
      typeof EXT_CLI_ENABLED !== 'undefined' && EXT_CLI_ENABLED && typeof buildExtCliTooltipHtml === 'function'
        ? buildExtCliTooltipHtml(extCliState, isUiEnglish(), hasAboveExt)
        : '';
    if (!hasMetricsAbove && !quotaHtml && !extCliHtml) return '';
    return baseMetricsHtml + quotaHtml + extCliHtml;
  }

  // 3.5.2 model-dispatch 外部 CLI（Codex / Claude Code）状态只读展示（空闲零占位）
  const EXT_CLI_ENABLED = !IS_SWARM_PLUGIN_FRAME && MODULES.metrics && MODULES.externalCliStatus !== false;
  let extCliState =
    EXT_CLI_ENABLED && boot.externalCliState && typeof boot.externalCliState === 'object'
      ? boot.externalCliState
      : { activeCount: 0, workers: [], sig: 'empty' };
  if (EXT_CLI_ENABLED) {
    window.__ag_ext_cli_snapshot = extCliState;
  }

  function escExtCliHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatExtCliDur(ms) {
    const sec = Math.max(0, Math.round((Number(ms) || 0) / 1000));
    if (sec < 60) return `${sec}s`;
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return s > 0 ? `${m}m${s}s` : `${m}m`;
  }

  function formatExtCliTok(n) {
    const v = Number(n) || 0;
    if (v >= 1e6) return `${(v / 1e6).toFixed(1)}M`;
    if (v >= 1e3) return `${(v / 1e3).toFixed(1)}K`;
    return String(v);
  }

  function getExtCliRenderSig(snap, isEn) {
    if (!EXT_CLI_ENABLED || !snap || !Array.isArray(snap.workers) || snap.workers.length === 0) return '';
    return `${isEn ? 'en' : 'zh'}:${snap.sig || ''}`;
  }

  function buildExtCliInlineHtml(snap) {
    if (!EXT_CLI_ENABLED || !snap || !Array.isArray(snap.workers) || snap.workers.length === 0) return '';
    const running = snap.workers.filter((w) => w && w.status === 'running');
    if (running.length > 0) {
      const engines = [...new Set(running.map((w) => w.engine))];
      const label =
        engines.length === 1 ? (engines[0] === 'codex' ? 'Codex' : 'Claude') : 'CLI';
      const suffix = running.length > 1 ? ` ${running.length}` : '';
      return `<span class="ag-ext-cli-badge ag-ext-cli-running"><span class="ag-ext-cli-dot" aria-hidden="true"></span>${label}${suffix}</span>`;
    }
    const latest = snap.workers[0];
    if (!latest) return '';
    const label = latest.engine === 'codex' ? 'Codex' : 'Claude';
    const cls = latest.status === 'completed' ? 'ag-ext-cli-done' : 'ag-ext-cli-err';
    return `<span class="ag-ext-cli-badge ${cls}"><span class="ag-ext-cli-dot" aria-hidden="true"></span>${label}</span>`;
  }

  function buildExtCliTooltipHtml(snap, isEn, hasAbove) {
    if (!EXT_CLI_ENABLED || !snap || !Array.isArray(snap.workers) || snap.workers.length === 0) return '';
    const phaseLabel = (w) => {
      if (w.status === 'completed') return isEn ? 'Done' : '已完成';
      if (w.status === 'canceled') return isEn ? 'Canceled' : '已中止';
      if (w.status === 'failed') return isEn ? 'Failed' : '失败';
      const mapEn = { starting: 'Starting', thinking: 'Thinking', tool: 'Tool', responding: 'Writing' };
      const mapZh = { starting: '启动中', thinking: '思考中', tool: '执行工具', responding: '输出中' };
      return (isEn ? mapEn : mapZh)[w.phase] || (isEn ? 'Running' : '运行中');
    };
    const rows = snap.workers
      .slice(0, 4)
      .map((w) => {
        const eng = w.engine === 'codex' ? 'Codex' : 'Claude';
        const tone = w.status === 'running' ? 'running' : w.status === 'completed' ? 'done' : 'err';
        const title = w.role && w.role.toLowerCase() !== `${w.engine} ${w.mode}` ? `${eng} · ${w.role}` : `${eng} (${w.mode})`;
        const metaParts = [phaseLabel(w), formatExtCliDur(w.durationMs)];
        if (w.toolCalls > 0) metaParts.push(isEn ? `${w.toolCalls} tools` : `${w.toolCalls}工具`);
        if (w.filesChangedCount > 0) metaParts.push(isEn ? `${w.filesChangedCount} files` : `${w.filesChangedCount}文件`);
        const totTok = (w.inputTokens || 0) + (w.cacheReadTokens || 0) + (w.outputTokens || 0);
        if (totTok > 0) metaParts.push(formatExtCliTok(totTok));
        const subText = w.error || w.lastActivity || '';
        return (
          `<div class="ag-tt-ext-item">` +
          `<div class="ag-tt-row"><span class="ag-tt-ext-title"><span class="ag-ext-cli-dot ag-ext-dot-${tone}" aria-hidden="true"></span>${escExtCliHtml(title)}</span><span class="ag-tt-val">${escExtCliHtml(metaParts.join(' · '))}</span></div>` +
          (subText ? `<div class="ag-tt-ext-sub">${escExtCliHtml(subText)}</div>` : '') +
          `</div>`
        );
      })
      .join('');
    if (!rows) return '';
    const hdrTitle = isEn ? 'External CLI' : '外部 CLI 任务';
    const runningN = snap.activeCount || 0;
    const hdrMeta =
      runningN > 0
        ? isEn
          ? `${runningN} running`
          : `${runningN} 运行中`
        : isEn
          ? 'Recent'
          : '近期记录';
    return `<div class="ag-tt-hdr${hasAbove ? ' ag-tt-sec' : ''}"><span>${hdrTitle}</span><span class="ag-tt-hdr-meta">${hdrMeta}</span></div><div class="ag-tt-ext-list">${rows}</div>`;
  }

  window.__ag_render_ext_cli = function (nextSnap) {
    if (!EXT_CLI_ENABLED || !metricsIsCurrent()) return false;
    extCliState =
      nextSnap && typeof nextSnap === 'object' && Array.isArray(nextSnap.workers)
        ? nextSnap
        : { activeCount: 0, workers: [], sig: 'empty' };
    window.__ag_ext_cli_snapshot = extCliState;
    try {
      ensureMetricsPill(false, false);
    } catch (e) {}
    return true;
  };

  function extractQuotaSvcFromHooks(fiber) {
    if (!fiber) return null;
    let h = fiber.memoizedState;
    for (let i = 0; i < 16 && h; i++) {
      const mv = h.memoizedState;
      const cand = Array.isArray(mv) ? mv[0] : mv;
      if (cand && typeof cand === 'object' && typeof cand.retrieveUserQuotaSummary === 'function') {
        return cand;
      }
      h = h.next;
    }
    return null;
  }

  function checkFiberForQuotaService(fiber) {
    if (!fiber) return null;
    const p = fiber.memoizedProps;
    if (p && p.value && typeof p.value === 'object') {
      if (typeof p.value.retrieveUserQuotaSummary === 'function') return p.value;
      const keys = Object.keys(p.value);
      for (let i = 0; i < keys.length; i++) {
        const sub = p.value[keys[i]];
        if (sub && typeof sub === 'object' && typeof sub.retrieveUserQuotaSummary === 'function') {
          return sub;
        }
      }
    }
    const direct = extractQuotaSvcFromHooks(fiber);
    if (direct) return direct;
    const ch1 = fiber.child;
    if (ch1) {
      const fromCh1 = extractQuotaSvcFromHooks(ch1);
      if (fromCh1) return fromCh1;
      const ch2 = ch1.child;
      if (ch2) {
        const fromCh2 = extractQuotaSvcFromHooks(ch2);
        if (fromCh2) return fromCh2;
        if (ch2.sibling) {
          const fromSib = extractQuotaSvcFromHooks(ch2.sibling);
          if (fromSib) return fromSib;
        }
      }
    }
    return null;
  }

  function findQuotaService() {
    if (cachedQuotaService && typeof cachedQuotaService.retrieveUserQuotaSummary === 'function') {
      return cachedQuotaService;
    }
    try {
      const anchors = [];
      const trigger = document.querySelector('[data-testid="model-selector-trigger"]');
      if (trigger) anchors.push(trigger);
      const boxes = getAllInputBoxes();
      for (let i = 0; i < boxes.length && anchors.length < 4; i++) {
        anchors.push(boxes[i]);
        const btn = boxes[i].querySelector && boxes[i].querySelector('button');
        if (btn) anchors.push(btn);
      }
      for (let a = 0; a < anchors.length; a++) {
        const el = anchors[a];
        if (!el) continue;
        const fk = Object.keys(el).find((k) => k.startsWith('__reactFiber$'));
        if (!fk) continue;
        let cur = el[fk];
        for (let depth = 0; depth < 35 && cur; depth++) {
          const svc = checkFiberForQuotaService(cur);
          if (svc) {
            cachedQuotaService = svc;
            return svc;
          }
          cur = cur.return;
        }
      }
    } catch (e) {}
    return null;
  }

  function hasExpiredQuotaReset(snap, nowMs = Date.now()) {
    if (!snap) return false;
    const buckets = [snap.gemini?.h5, snap.gemini?.weekly, snap.claude?.h5, snap.claude?.weekly];
    for (let i = 0; i < buckets.length; i++) {
      const b = buckets[i];
      if (b && b.pct < 100 && b.resetMs > 0 && b.resetMs <= nowMs) return true;
    }
    return false;
  }

  function rerenderAllPillsForQuota() {
    if (!metricsIsCurrent() || !MODULES.metrics || IS_SWARM_PLUGIN_FRAME) return;
    try {
      const boxes = getAllInputBoxes();
      const totalBoxes = boxes.length;
      const resolvedIds = boxes.map((box) => resolveBoxCascadeId(box, totalBoxes));
      const allowed = new Set([...new Set(resolvedIds.filter(Boolean))].slice(0, 12));
      for (let i = 0; i < boxes.length; i++) {
        const box = boxes[i];
        const pill = findPillInBox(box) || ensureMetricsPillForBox(box, false, false);
        if (pill) {
          const cid = resolvedIds[i];
          syncPillForResolvedCascade(box, pill, allowed.has(cid) ? cid : '');
        }
      }
      const activePill = window.__ag_active_tooltip_pill;
      if (activePill && activePill.isConnected) {
        const tt = document.getElementById('ag-live-metrics-tooltip');
        if (tt && tt.getAttribute('data-visible') === '1') {
          const freshTt = composePillTooltipHtml(activePill);
          if (freshTt && tt.innerHTML !== freshTt) {
            tt.innerHTML = freshTt;
          }
        }
      }
    } catch (e) {}
  }

  function refreshQuotaSummary(reason = 'poll') {
    if (!QUOTA_ENABLED || !metricsIsCurrent()) return Promise.resolve(false);
    if (quotaFetchInFlight) return quotaFetchInFlight;
    const now = Date.now();
    if (reason !== 'init' && now - quotaLastAttemptAt < QUOTA_MIN_FETCH_INTERVAL_MS) {
      return Promise.resolve(false);
    }
    const svc = findQuotaService();
    if (!svc) return Promise.resolve(false);
    quotaLastAttemptAt = now;
    quotaFetchInFlight = Promise.resolve()
      .then(() => svc.retrieveUserQuotaSummary())
      .then((res) => {
        if (!metricsIsCurrent()) return false;
        const parsed = parseQuotaSummaryResponse(res, Date.now());
        if (!parsed) return false;
        quotaState = parsed;
        window.__ag_quota_snapshot = parsed;
        rerenderAllPillsForQuota();
        return true;
      })
      .catch(() => false)
      .finally(() => {
        quotaFetchInFlight = null;
      });
    return quotaFetchInFlight;
  }

  function scheduleQuotaRefreshAfterStep() {
    if (!QUOTA_ENABLED || !metricsIsCurrent()) return;
    if (quotaStepTimer) {
      try {
        clearTimeout(quotaStepTimer);
      } catch (e) {}
      quotaStepTimer = null;
    }
    quotaStepTimer = setTimeout(() => {
      quotaStepTimer = null;
      if (metricsIsCurrent() && !document.hidden) {
        refreshQuotaSummary('step');
      }
    }, QUOTA_STEP_DEBOUNCE_MS);
  }

  function maybeScheduleQuotaRefresh(reason = 'route') {
    if (!QUOTA_ENABLED || !metricsIsCurrent() || document.hidden) return;
    const now = Date.now();
    if (!quotaState) {
      if (!quotaInitStarted) {
        quotaInitStarted = true;
        refreshQuotaSummary('init').then((ok) => {
          if (ok || !metricsIsCurrent() || quotaState) return;
          for (const delay of QUOTA_INIT_RETRY_DELAYS_MS) {
            scheduleTrackedHandle(quotaRetryTimers, (cb) => setTimeout(cb, delay), () => {
              if (!quotaState && !document.hidden) refreshQuotaSummary('init');
            });
          }
        });
      } else if (now - quotaLastAttemptAt >= QUOTA_MIN_FETCH_INTERVAL_MS) {
        refreshQuotaSummary('retry');
      }
      return;
    }
    if (
      now - quotaState.fetchedAt >= QUOTA_POLL_INTERVAL_MS ||
      (hasExpiredQuotaReset(quotaState, now) && now - quotaLastAttemptAt >= QUOTA_MIN_FETCH_INTERVAL_MS)
    ) {
      refreshQuotaSummary(reason);
    }
  }

  window.__ag_cleanup_fns.push(() => {
    if (metricsIsCurrent()) window.__ag_metrics_generation = null;
    for (const ro of activeMetricsObservers) {
      try {
        ro.disconnect();
      } catch (e) {}
    }
    activeMetricsObservers.clear();
    activeMetricsRows.clear();
    for (const rafId of activeMetricsRafs) {
      try {
        cancelAnimationFrame(rafId);
      } catch (e) {}
    }
    activeMetricsRafs.clear();
    pillLayoutRafId = 0;
    routeCheckRafId = 0;
    metricsDomCheckRafId = 0;
    metricsDomObserverStarted = false;
    pendingPillLayoutBoxes.clear();
    deferredAnimBoxes.clear();
    for (const tid of metricsRouteTimers) {
      try {
        clearTimeout(tid);
      } catch (e) {}
    }
    metricsRouteTimers.clear();
    if (quotaStepTimer) {
      try {
        clearTimeout(quotaStepTimer);
      } catch (e) {}
      quotaStepTimer = null;
    }
    for (const tid of quotaRetryTimers) {
      try {
        clearTimeout(tid);
      } catch (e) {}
    }
    quotaRetryTimers.clear();
    cachedQuotaService = null;
    quotaFetchInFlight = null;
    window.__ag_metrics_focusin_fn = null;
    window.__ag_metrics_click_fn = null;
    window.__ag_trigger_route_check_fn = null;
    window.__ag_flush_deferred_pill_after_pane_anim = null;
    window.__ag_sync_page_type_immediate_fn = null;
    window.__ag_sync_visibility_fn = null;
    window.__ag_check_route_fn = null;
    window.__ag_render_metrics = null;
    window.__ag_ensure_metrics_pill_fn = null;
    window.__ag_rerender_quota_fn = null;
    if (window.__ag_metrics_tt_hide_timer) clearTimeout(window.__ag_metrics_tt_hide_timer);
    window.__ag_metrics_tt_hide_timer = null;
    clearMetricsTooltipShowTimer();
    hideMetricsTooltipIfOwner(null);
  });
  window.__ag_rerender_quota_fn = rerenderAllPillsForQuota;

  function isPillNode(el) {
    return !!(
      el &&
      el.nodeType === 1 &&
      (el.id === 'ag-live-metrics-pill' ||
        el.hasAttribute('data-ag-metrics-pill') ||
        (el.classList && el.classList.contains('ag-live-metrics-pill')))
    );
  }

  function getPillTextEl(pill) {
    if (!pill || !pill.querySelector) return null;
    return pill.querySelector('[data-ag-metrics-text="1"], .ag-live-metrics-text, #ag-live-metrics-text');
  }

  const ESCAPED_INPUT_BOX_ID = String(SELECTORS.inputBoxId || '').trim().replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  const INPUT_BOX_SELECTOR = ESCAPED_INPUT_BOX_ID ? '[id="' + ESCAPED_INPUT_BOX_ID + '"]' : '';
  const METRICS_FOCUSIN_BASE_SELECTOR =
    '[data-pane-id], [data-testid="conversation-view"], [data-testid="side-question-tab-content"], [data-media-drop-scope="subpane"], [data-side-panel-strip]';
  const METRICS_FOCUSIN_MATCH_SELECTOR = INPUT_BOX_SELECTOR
    ? `${METRICS_FOCUSIN_BASE_SELECTOR}, ${INPUT_BOX_SELECTOR}`
    : METRICS_FOCUSIN_BASE_SELECTOR;

  function getAllInputBoxes() {
    try {
      if (!INPUT_BOX_SELECTOR || typeof document.querySelectorAll !== 'function') return [];
      return Array.from(document.querySelectorAll(INPUT_BOX_SELECTOR)).filter(box =>
        box.isConnected && !box.closest('[hidden], [aria-hidden="true"], [inert]') && box.getClientRects().length > 0
      );
    } catch (e) {
      return [];
    }
  }

  function extractAllPathnameCascadeIds() {
    const out = [];
    const seen = new Set();
    try {
      let decoded = String(window.location.pathname || '');
      try {
        decoded = decodeURIComponent(decoded);
      } catch (e) {}
      const m = decoded.match(/\/c\/([^/?#]+)/i);
      if (m) {
        const parts = m[1].split(/\+|%2b/i);
        for (let i = 0; i < parts.length; i++) {
          const cid = String(parts[i] || '').trim().toLowerCase();
          if (CASCADE_UUID_RE.test(cid) && !seen.has(cid)) {
            seen.add(cid);
            out.push(cid);
          }
        }
      }
      const sp = new URLSearchParams(window.location.search || '');
      const tabs = sp.getAll('tab');
      for (let i = 0; i < tabs.length; i++) {
        const sideCid = extractAuxConvoTabUuid(tabs[i]);
        if (sideCid && !seen.has(sideCid)) {
          seen.add(sideCid);
          out.push(sideCid);
        }
      }
    } catch (e) {}
    return out;
  }

  function extractFocusedOrPrimaryCascadeId() {
    try {
      const sp = new URLSearchParams(window.location.search || '');
      const focused = String(sp.get('focused') || '').trim().toLowerCase();
      if (CASCADE_UUID_RE.test(focused)) return focused;
      const pathIds = extractAllPathnameCascadeIds();
      if (pathIds.length > 0) return pathIds[0];
      const q = String(sp.get('cascadeId') || '').trim().toLowerCase();
      if (CASCADE_UUID_RE.test(q)) return q;
      const selected = document.querySelector('[data-testid=conversation-row-sidebar][data-selected=true]');
      if (selected) {
        const cid = String(selected.getAttribute('data-cascade-id') || '').trim().toLowerCase();
        if (CASCADE_UUID_RE.test(cid)) return cid;
      }
    } catch (e) {}
    return '';
  }

  function resolveBoxCascadeId(box, totalBoxes) {
    if (!box) return '';
    try {
      const sideContainer =
        box.closest &&
        box.closest(
          '[data-testid="side-question-tab-content"], [data-testid="side-question-tab-composer"], [data-side-panel-composer], [data-media-drop-scope="subpane"]'
        );
      if (sideContainer) {
        const tabContent =
          (sideContainer.matches &&
          sideContainer.matches('[data-testid="side-question-tab-content"], [data-media-drop-scope="subpane"]')
            ? sideContainer
            : sideContainer.closest &&
              sideContainer.closest('[data-testid="side-question-tab-content"], [data-media-drop-scope="subpane"]')) ||
          sideContainer;
        const sideConv =
          tabContent && tabContent.querySelector
            ? tabContent.querySelector(
                '[data-testid="side-question-tab-conversation"][data-cascade-id], [data-testid="subagent-tab-conversation"][data-cascade-id]'
              )
            : null;
        const auxRoot =
          (box.closest && box.closest('[data-testid="aux-pane-split"], [data-pane-id]')) || tabContent;
        const strip =
          auxRoot && auxRoot.querySelector
            ? auxRoot.querySelector('[data-active-tab-id^="side_question__"], [data-active-tab-id^="subagent_convo__"]')
            : null;
        const stripCid = strip ? extractAuxConvoTabUuid(strip.getAttribute('data-active-tab-id')) : '';
        const sideCid = sideConv ? String(sideConv.getAttribute('data-cascade-id') || '').trim().toLowerCase() : '';
        if (stripCid && CASCADE_UUID_RE.test(sideCid) && stripCid !== sideCid) return '';
        const resolved = CASCADE_UUID_RE.test(sideCid) ? sideCid : stripCid;
        const routeIds = new URLSearchParams(window.location.search || '').getAll('tab').map(extractAuxConvoTabUuid).filter(Boolean);
        if (resolved && routeIds.length && !routeIds.includes(resolved)) return '';
        if (resolved) return resolved;
        return '';
      }
      const floatingComposer =
        box.closest && box.closest('[data-testid="aux-pane-floating-composer"]');
      if (floatingComposer) {
        return window.location.pathname !== '/' ? extractFocusedOrPrimaryCascadeId() : '';
      }
      const convView =
        box.closest && box.closest('[data-testid="conversation-view"][data-cascade-id]');
      if (convView) {
        const cid = String(convView.getAttribute('data-cascade-id') || '').trim().toLowerCase();
        if (CASCADE_UUID_RE.test(cid)) {
          const routeIds = extractAllPathnameCascadeIds();
          return routeIds.length && !routeIds.includes(cid) ? '' : cid;
        }
      }
      const view = box.closest && box.closest('[data-cascade-id]');
      if (view && view !== convView) {
        const cid = String(view.getAttribute('data-cascade-id') || '').trim().toLowerCase();
        if (CASCADE_UUID_RE.test(cid)) {
          const routeIds = extractAllPathnameCascadeIds();
          return routeIds.length && !routeIds.includes(cid) ? '' : cid;
        }
      }
      if (totalBoxes === 1) {
        const paneScope =
          (box.closest && box.closest('[data-pane-id], [data-testid="overview-panel-host"], main')) || document;
        const hasHomeGreeting = !!(
          (box.closest && box.closest(SELECTORS.homeGreeting)) ||
          (paneScope && paneScope.querySelector && paneScope.querySelector(SELECTORS.homeGreeting))
        );
        const hasBranchTrigger = !!(box.querySelector && box.querySelector(SELECTORS.branchPillInBox));
        if (window.location.pathname !== '/' && !hasHomeGreeting && !hasBranchTrigger) {
          return extractFocusedOrPrimaryCascadeId();
        }
      }
    } catch (e) {}
    return '';
  }

  const METRICS_HOVER_INTENT_MS = 260;

  function clearMetricsTooltipShowTimer() {
    if (window.__ag_metrics_tt_show_timer) {
      try {
        clearTimeout(window.__ag_metrics_tt_show_timer);
      } catch (e) {}
      window.__ag_metrics_tt_show_timer = null;
    }
    window.__ag_metrics_tt_intent_pill = null;
  }

  function clearMetricsTooltipHideTimer() {
    if (window.__ag_metrics_tt_hide_timer) {
      try {
        clearTimeout(window.__ag_metrics_tt_hide_timer);
      } catch (e) {}
      window.__ag_metrics_tt_hide_timer = null;
    }
  }

  function scheduleMetricsTooltipHide(delayMs = 160) {
    clearMetricsTooltipHideTimer();
    window.__ag_metrics_tt_hide_timer = setTimeout(() => {
      window.__ag_metrics_tt_hide_timer = null;
      const tt = document.getElementById('ag-live-metrics-tooltip');
      if (tt) tt.removeAttribute('data-visible');
      window.__ag_active_tooltip_pill = null;
    }, delayMs);
  }

  function ensureMetricsTooltip() {
    let tt = document.getElementById('ag-live-metrics-tooltip');
    if (tt && tt.getAttribute('data-ag-tt-ver') !== PATCH_VERSION) {
      try {
        tt.remove();
      } catch (e) {}
      tt = null;
    }
    if (!tt && document.body) {
      tt = document.createElement('div');
      tt.id = 'ag-live-metrics-tooltip';
      tt.setAttribute('data-ag-tt-ver', PATCH_VERSION);
      document.body.appendChild(tt);
    } else if (tt && tt.parentElement !== document.body && document.body) {
      document.body.appendChild(tt);
    }
    if (tt && !tt.__ag_tt_interactive_bound) {
      tt.__ag_tt_interactive_bound = true;
      tt.addEventListener('mouseenter', () => {
        clearMetricsTooltipHideTimer();
      });
      tt.addEventListener('mouseleave', () => {
        scheduleMetricsTooltipHide(120);
      });

    }
    return tt;
  }

  function hideMetricsTooltipIfOwner(pill) {
    if (!pill || window.__ag_metrics_tt_intent_pill === pill) {
      clearMetricsTooltipShowTimer();
    }
    if (!pill || window.__ag_active_tooltip_pill === pill) {
      clearMetricsTooltipHideTimer();
      const tt = document.getElementById('ag-live-metrics-tooltip');
      if (tt) tt.removeAttribute('data-visible');
      if (!pill || window.__ag_active_tooltip_pill === pill) {
        window.__ag_active_tooltip_pill = null;
      }
    }
  }

  function findFooterRow(box) {
    if (!box) return null;
    const directFooter = box.querySelector('.agy-composer-footer');
    if (directFooter && directFooter.children.length >= 2) {
      return directFooter;
    }
    const rows = box.querySelectorAll('div.flex.w-full.items-center.justify-between');
    for (let i = rows.length - 1; i >= 0; i--) {
      const r = rows[i];
      if (r.getAttribute('data-testid') === 'input-box-bottom-toolbar') continue;
      if (r.querySelector('[data-testid="model-selector-trigger"], [data-testid="send-button"]')) {
        return r;
      }
    }
    for (let i = rows.length - 1; i >= 0; i--) {
      const r = rows[i];
      if (r.getAttribute('data-testid') !== 'input-box-bottom-toolbar') return r;
    }
    return directFooter || null;
  }

  function findPillInBox(box) {
    if (!box || !box.querySelector) return null;
    return box.querySelector('[data-ag-metrics-pill="1"], .ag-live-metrics-pill, #ag-live-metrics-pill');
  }

  function measureNaturalLeftWidth(leftGroup, cachedBorderW) {
    let w = 0;
    for (let i = 0; i < leftGroup.children.length; i++) {
      const ch = leftGroup.children[i];
      if (isPillNode(ch)) continue;
      let cw = cachedBorderW ? cachedBorderW.get(ch) : undefined;
      if (typeof cw !== 'number' || cw <= 0) {
        cw = Math.max(ch.offsetWidth || 0, ch.scrollWidth || 0);
        if (cachedBorderW && cw > 0) cachedBorderW.set(ch, cw);
      }
      if (cw > 0) w += cw;
    }
    return w;
  }

  function computeNeededPillWidth(pill) {
    if (!pill || pill.style.display === 'none') return 0;
    if (typeof pill.__ag_cached_needed_w === 'number' && pill.__ag_cached_needed_w > 0) {
      return pill.__ag_cached_needed_w;
    }
    const textEl = getPillTextEl(pill);
    const textScrollW = textEl ? textEl.scrollWidth || 0 : 0;
    const needed = textScrollW > 0 ? Math.ceil(textScrollW + 12) : 0;
    if (needed > 0) {
      pill.__ag_cached_needed_w = needed;
    }
    return needed;
  }

  function syncMetricsResizeObserver(box, bottomRow, leftGroup, rightGroup) {
    if (typeof ResizeObserver === 'undefined' || !bottomRow) return null;
    let state = rowStateMap.get(bottomRow);
    if (!state || state.ver !== PATCH_VERSION) {
      if (state && state.ro) {
        try {
          state.ro.disconnect();
        } catch (e) {}
        activeMetricsObservers.delete(state.ro);
      }
      if (state && state.rafId) {
        try {
          cancelAnimationFrame(state.rafId);
        } catch (e) {}
        activeMetricsRafs.delete(state.rafId);
      }
      state = {
        ver: PATCH_VERSION,
        observed: new WeakSet(),
        cachedBorderW: new WeakMap(),
        cachedContentW: new WeakMap(),
        rafId: 0,
        lastSig: '',
        lastRowW: 0,
        ro: null
      };
      const ro = new ResizeObserver((entries) => {
        if (entries && entries.length) {
          for (let i = 0; i < entries.length; i++) {
            const ent = entries[i];
            if (!ent || !ent.target) continue;
            const cw = ent.contentRect ? Math.round(ent.contentRect.width) : 0;
            if (cw > 0) state.cachedContentW.set(ent.target, cw);
            let bw = 0;
            if (ent.borderBoxSize && ent.borderBoxSize[0] && typeof ent.borderBoxSize[0].inlineSize === 'number') {
              bw = Math.round(ent.borderBoxSize[0].inlineSize);
            } else if (cw > 0) {
              bw = cw;
            }
            if (bw > 0) state.cachedBorderW.set(ent.target, bw);
          }
        }
        if (MODULES.perfShield !== false && window.__ag_is_pane_animating === true) {
          deferredAnimBoxes.add(box);
          return;
        }
        if (state.rafId) return;
        state.rafId = scheduleTrackedHandle(activeMetricsRafs, requestAnimationFrame, () => {
          state.rafId = 0;
          if (!bottomRow.isConnected || !box.isConnected) {
            try {
              ro.disconnect();
            } catch (e) {}
            activeMetricsObservers.delete(ro);
            return;
          }
          if (MODULES.perfShield !== false && window.__ag_is_pane_animating === true) {
            deferredAnimBoxes.add(box);
            return;
          }
          const curLeft = bottomRow.children[0];
          if (!curLeft) return;
          const curRight = bottomRow.children[1] || null;
          const rw = state.cachedBorderW.get(bottomRow) || bottomRow.offsetWidth || bottomRow.clientWidth || 0;
          if (rw <= 0) return;
          const lw = measureNaturalLeftWidth(curLeft, state.cachedBorderW);
          const rgw = curRight ? state.cachedBorderW.get(curRight) || curRight.offsetWidth || 0 : 0;
          const curPill = findPillInBox(box);
          const nw = computeNeededPillWidth(curPill);
          const sig = rw + ':' + lw + ':' + rgw + ':' + nw;
          if (sig !== state.lastSig) {
            ensureMetricsPillForBox(box, true, false);
          }
        });
      });
      state.ro = ro;
      activeMetricsObservers.add(ro);
      rowStateMap.set(bottomRow, state);
      activeMetricsRows.set(bottomRow, {box, state});
    }
    const ro = state.ro;
    const seen = state.observed;
    const observeOnce = (el) => {
      if (el && el.nodeType === 1 && !seen.has(el)) {
        seen.add(el);
        try {
          ro.observe(el);
        } catch (e) {}
      }
    };
    observeOnce(bottomRow);
    if (rightGroup) observeOnce(rightGroup);
    if (leftGroup) {
      for (let i = 0; i < leftGroup.children.length; i++) {
        const ch = leftGroup.children[i];
        if (!isPillNode(ch)) observeOnce(ch);
      }
    }
    return state;
  }

  function showMetricsTooltipForPill(pill) {
    if (!pill || !pill.isConnected) return;
    const map = isWeakMapInstance(window.__ag_pill_tooltip_map) ? window.__ag_pill_tooltip_map : pillTooltipMap;
    const composedTt = composePillTooltipHtml(pill);
    const ttHtml = composedTt || map.get(pill);
    if (!ttHtml) return;
    if (composedTt) map.set(pill, composedTt);
    const tt = ensureMetricsTooltip();
    if (!tt) return;
    if (tt.innerHTML !== ttHtml) {
      tt.innerHTML = ttHtml;
    }
    window.__ag_active_tooltip_pill = pill;
    const r = pill.getBoundingClientRect();
    const ttWidth = Math.min(450, Math.max(370, tt.offsetWidth || 400));
    const left = Math.max(12, Math.min(r.left, window.innerWidth - ttWidth - 16));
    const bottomPx = Math.min(window.innerHeight - r.top + 8, window.innerHeight - (tt.offsetHeight || 220) - 12);
    tt.style.left = left + 'px';
    tt.style.bottom = Math.max(8, bottomPx) + 'px';
    tt.setAttribute('data-visible', '1');
    if (QUOTA_ENABLED && (!quotaState || Date.now() - quotaState.fetchedAt >= QUOTA_STALE_HOVER_MS)) {
      refreshQuotaSummary('hover');
    }
  }

  function createPillElement() {
    const pill = document.createElement('div');
    pill.className = 'ag-live-metrics-pill';
    pill.setAttribute('data-ag-metrics-pill', '1');
    pill.setAttribute('data-ag-pill-ver', PATCH_VERSION);
    const span = document.createElement('span');
    span.className = 'ag-live-metrics-text';
    span.setAttribute('data-ag-metrics-text', '1');
    pill.appendChild(span);
    pill.addEventListener('mouseenter', () => {
      pill.__ag_pointer_inside = true;
      const tt = document.getElementById('ag-live-metrics-tooltip');
      const ttVisible = !!(tt && tt.getAttribute('data-visible') === '1');
      if (ttVisible && window.__ag_active_tooltip_pill === pill) {
        clearMetricsTooltipHideTimer();
        showMetricsTooltipForPill(pill);
        return;
      }
      if (!ttVisible) {
        clearMetricsTooltipHideTimer();
      }
      if (window.__ag_metrics_tt_show_timer && window.__ag_metrics_tt_intent_pill === pill) {
        return;
      }
      clearMetricsTooltipShowTimer();
      window.__ag_metrics_tt_intent_pill = pill;
      window.__ag_metrics_tt_show_timer = setTimeout(() => {
        window.__ag_metrics_tt_show_timer = null;
        window.__ag_metrics_tt_intent_pill = null;
        if (!pill.isConnected || !pill.__ag_pointer_inside || pill.style.display === 'none') return;
        clearMetricsTooltipHideTimer();
        showMetricsTooltipForPill(pill);
      }, METRICS_HOVER_INTENT_MS);
    });
    pill.addEventListener('mouseleave', () => {
      pill.__ag_pointer_inside = false;
      if (window.__ag_metrics_tt_intent_pill === pill) {
        clearMetricsTooltipShowTimer();
      }
      if (window.__ag_active_tooltip_pill !== pill) {
        const tt = document.getElementById('ag-live-metrics-tooltip');
        if (
          tt &&
          tt.getAttribute('data-visible') === '1' &&
          !window.__ag_metrics_tt_hide_timer &&
          !(typeof tt.matches === 'function' && tt.matches(':hover'))
        ) {
          scheduleMetricsTooltipHide(120);
        }
        return;
      }
      scheduleMetricsTooltipHide(120);
    });
    return pill;
  }

  function ensureMetricsPillForBox(box, forceLayout = false, resetHysteresis = false) {
    if (!metricsIsCurrent() || !MODULES.metrics || !box) return null;
    const bottomRow = findFooterRow(box);
    if (!bottomRow || !bottomRow.children[0]) return null;
    const leftGroup = bottomRow.children[0];
    const rightGroup = bottomRow.children[1] || null;

    let pill = findPillInBox(box);
    let isNewPill = false;
    if (!pill) {
      isNewPill = true;
      pill = createPillElement();
    } else if (!pill.hasAttribute('data-ag-metrics-pill')) {
      pill.setAttribute('data-ag-metrics-pill', '1');
      pill.setAttribute('data-ag-pill-ver', PATCH_VERSION);
      if (pill.classList && !pill.classList.contains('ag-live-metrics-pill')) {
        pill.classList.add('ag-live-metrics-pill');
      }
      const textEl = getPillTextEl(pill);
      if (textEl) {
        if (textEl.classList && !textEl.classList.contains('ag-live-metrics-text')) {
          textEl.classList.add('ag-live-metrics-text');
        }
        textEl.setAttribute('data-ag-metrics-text', '1');
      }
    }

    const rowState = syncMetricsResizeObserver(box, bottomRow, leftGroup, rightGroup);

    const isMountedHere =
      pill.parentElement === leftGroup || (bottomRow.parentElement && pill.parentElement === bottomRow.parentElement);
    if (!forceLayout && !resetHysteresis && !isNewPill && isMountedHere && rowState && rowState.lastSig) {
      return pill;
    }
    if (
      MODULES.perfShield !== false &&
      !isNewPill &&
      isMountedHere &&
      window.__ag_is_pane_animating === true
    ) {
      deferredAnimBoxes.add(box);
      return pill;
    }

    const rowW = (rowState && rowState.cachedBorderW.get(bottomRow)) || bottomRow.offsetWidth || bottomRow.clientWidth || 0;
    if (rowW <= 0) {
      if (!isMountedHere) {
        leftGroup.appendChild(pill);
      }
      return pill;
    }
    const leftW = measureNaturalLeftWidth(leftGroup, rowState ? rowState.cachedBorderW : null);
    const rightW = rightGroup
      ? (rowState && rowState.cachedBorderW.get(rightGroup)) || rightGroup.offsetWidth || 0
      : 0;
    const neededPillW = computeNeededPillWidth(pill);
    const curLayoutSig = rowW + ':' + leftW + ':' + rightW + ':' + neededPillW;

    if (!forceLayout && !isNewPill && isMountedHere && rowState && rowState.lastSig === curLayoutSig) {
      return pill;
    }

    if (rowState) {
      rowState.lastSig = curLayoutSig;
      rowState.lastRowW = rowW;
    }
    const availMiddleW = rowW - leftW - rightW - 8;
    const enterBottomPx = Math.max(MIDDLE_ENTER_BOTTOM_PX, neededPillW);
    const exitBottomPx = Math.max(MIDDLE_EXIT_BOTTOM_PX, enterBottomPx + 16);

    const prevMode = resetHysteresis ? 'middle' : pill.getAttribute('data-ag-row-mode') || 'middle';
    const useBottomRow = prevMode === 'bottom' ? availMiddleW < exitBottomPx : availMiddleW < enterBottomPx;
    const rowMode = useBottomRow ? 'bottom' : 'middle';

    if (bottomRow.getAttribute('data-ag-row-mode') !== rowMode) {
      bottomRow.setAttribute('data-ag-row-mode', rowMode);
    }
    if (pill.getAttribute('data-ag-row-mode') !== rowMode) {
      pill.setAttribute('data-ag-row-mode', rowMode);
    }

    if (useBottomRow) {
      const cardParent = bottomRow.parentElement;
      if (cardParent && (pill.parentElement !== cardParent || pill.previousElementSibling !== bottomRow)) {
        bottomRow.after(pill);
      }
    } else {
      if (pill.parentElement !== leftGroup) {
        leftGroup.appendChild(pill);
      }
    }

    return pill;
  }

  function pruneOrphanedPills(activeBoxes) {
    const activeSet = new Set(activeBoxes || []);
    for (const [row, {box, state}] of activeMetricsRows) {
      if (row.isConnected && activeSet.has(box)) continue;
      state.ro?.disconnect();
      activeMetricsObservers.delete(state.ro);
      if (state.rafId) { cancelAnimationFrame(state.rafId); activeMetricsRafs.delete(state.rafId); }
      rowStateMap.delete(row);
      activeMetricsRows.delete(row);
    }
    const allPills = document.querySelectorAll('[data-ag-metrics-pill="1"], .ag-live-metrics-pill, #ag-live-metrics-pill');
    const kept = [];
    for (let i = 0; i < allPills.length; i++) {
      const p = allPills[i];
      let ownerBox = null;
      for (let j = 0; j < activeBoxes.length; j++) {
        if (activeBoxes[j] && activeBoxes[j].contains && activeBoxes[j].contains(p)) {
          ownerBox = activeBoxes[j];
          break;
        }
      }
      if (!ownerBox || !activeSet.has(ownerBox)) {
        hideMetricsTooltipIfOwner(p);
        p.remove();
      } else {
        kept.push({ pill: p, box: ownerBox });
      }
    }
    if (window.__ag_active_tooltip_pill && !window.__ag_active_tooltip_pill.isConnected) {
      hideMetricsTooltipIfOwner(null);
    }
    return kept;
  }

  function assignPrimaryPillIds(mountedEntries, primaryCid) {
    if (!Array.isArray(mountedEntries) || mountedEntries.length === 0) return null;
    let primary = null;
    for (let i = 0; i < mountedEntries.length; i++) {
      const { pill, box } = mountedEntries[i];
      const focused = !(box.closest && box.closest('[data-pane-unfocused]'));
      if (focused && (!primaryCid || pill.getAttribute('data-ag-cascade-id') === primaryCid)) {
        primary = pill;
        break;
      }
    }
    if (!primary) {
      for (let i = 0; i < mountedEntries.length; i++) {
        const { pill, box } = mountedEntries[i];
        if (!(box.closest && box.closest('[data-pane-unfocused]'))) {
          primary = pill;
          break;
        }
      }
    }
    if (!primary && primaryCid) {
      for (let i = 0; i < mountedEntries.length; i++) {
        if (mountedEntries[i].pill.getAttribute('data-ag-cascade-id') === primaryCid) {
          primary = mountedEntries[i].pill;
          break;
        }
      }
    }
    if (!primary) primary = mountedEntries[0].pill;

    for (let i = 0; i < mountedEntries.length; i++) {
      const p = mountedEntries[i].pill;
      const t = getPillTextEl(p);
      if (p === primary) {
        if (p.id !== 'ag-live-metrics-pill') p.id = 'ag-live-metrics-pill';
        if (t && t.id !== 'ag-live-metrics-text') t.id = 'ag-live-metrics-text';
      } else {
        if (p.id) p.removeAttribute('id');
        if (t && t.id) t.removeAttribute('id');
      }
    }
    return primary;
  }

  function hasLocalMetricsDb(cached) {
    if (!cached || typeof cached !== 'object') return false;
    if (typeof cached.dbFound === 'boolean') return cached.dbFound;
    return Boolean(cached.hasData || cached.sig);
  }

  function isBoxActivelyRunning(box) {
    return !!(box && box.querySelector && box.querySelector('[data-testid="input-cancel-button"]'));
  }

  function shouldShowPendingForBox(box, cid) {
    if (!cid || !CASCADE_UUID_RE.test(cid)) return false;
    const cached = metricsById[cid];
    if (!hasLocalMetricsDb(cached)) {
      delete pendingRunUntilByCid[cid];
      return false;
    }
    if (isBoxActivelyRunning(box)) {
      pendingRunUntilByCid[cid] = Date.now() + 2500;
      return true;
    }
    return (pendingRunUntilByCid[cid] || 0) > Date.now();
  }

  function applyPendingStateToPill(box, pill) {
    if (!pill) return;
    const textEl = getPillTextEl(pill);
    const ttMap = isWeakMapInstance(window.__ag_pill_tooltip_map) ? window.__ag_pill_tooltip_map : pillTooltipMap;
    const isEn = isUiEnglish();
    const quotaInline = QUOTA_ENABLED ? buildQuotaInlineHtml(quotaState, isEn) : '';
    const quotaSig = QUOTA_ENABLED ? getQuotaRenderSig(quotaState, isEn) : '';
    const extCliInline = EXT_CLI_ENABLED ? buildExtCliInlineHtml(extCliState) : '';
    const extCliSig = EXT_CLI_ENABLED ? getExtCliRenderSig(extCliState, isEn) : '';
    pill.removeAttribute('data-ag-rendered-cid');
    pill.setAttribute('data-ag-pending', '1');
    pill.setAttribute('data-ag-quota-sig', quotaSig);
    pill.setAttribute('data-ag-extcli-sig', extCliSig);
    pill.__ag_metrics_tooltip_html = '';
    const nextTooltip = composePillTooltipHtml(pill);
    if (nextTooltip) {
      ttMap.set(pill, nextTooltip);
      if (window.__ag_active_tooltip_pill === pill) {
        const tt = document.getElementById('ag-live-metrics-tooltip');
        if (tt && tt.getAttribute('data-visible') === '1' && tt.innerHTML !== nextTooltip) {
          tt.innerHTML = nextTooltip;
        }
      }
    } else {
      ttMap.delete(pill);
      hideMetricsTooltipIfOwner(pill);
    }
    const pendingLabel = isEn ? 'Measuring\u2026' : '采样中\u2026';
    const pendingBase = `${PENDING_RING_SVG}<span class="ag-ring-after">${pendingLabel}</span>`;
    const nextHtml = [pendingBase, extCliInline, quotaInline]
      .filter(Boolean)
      .join('<span class="ag-quota-div" aria-hidden="true"></span>');
    const textChanged = !!(textEl && textEl.innerHTML !== nextHtml);
    if (textEl && textChanged) {
      textEl.innerHTML = nextHtml;
      pill.__ag_cached_needed_w = 0;
    }
    const wasHidden = pill.style.display !== 'inline-flex';
    if (wasHidden) {
      pill.style.display = 'inline-flex';
      pill.__ag_cached_needed_w = 0;
    }
    if (wasHidden || textChanged) {
      scheduleDeferredPillLayout(box);
    }
  }

  function applyPayloadToPill(box, pill, payload) {
    if (!pill) return;
    const textEl = getPillTextEl(pill);
    const ttMap = isWeakMapInstance(window.__ag_pill_tooltip_map) ? window.__ag_pill_tooltip_map : pillTooltipMap;
    const isEn = isUiEnglish();
    const quotaInline = QUOTA_ENABLED ? buildQuotaInlineHtml(quotaState, isEn) : '';
    const quotaSig = QUOTA_ENABLED ? getQuotaRenderSig(quotaState, isEn) : '';
    const extCliInline = EXT_CLI_ENABLED ? buildExtCliInlineHtml(extCliState) : '';
    const extCliSig = EXT_CLI_ENABLED ? getExtCliRenderSig(extCliState, isEn) : '';
    const hasMetrics = !!(payload && payload.hasData);

    if (!hasMetrics && !quotaInline && !extCliInline) {
      pill.removeAttribute('data-ag-rendered-cid');
      pill.removeAttribute('data-ag-pending');
      pill.removeAttribute('data-ag-quota-sig');
      pill.removeAttribute('data-ag-extcli-sig');
      pill.__ag_metrics_tooltip_html = '';
      pill.__ag_cached_needed_w = 0;
      if (textEl && textEl.innerHTML !== '') {
        textEl.innerHTML = '';
      }
      if (pill.style.display !== 'none') pill.style.display = 'none';
      ttMap.delete(pill);
      hideMetricsTooltipIfOwner(pill);
      return;
    }

    pill.removeAttribute('data-ag-pending');
    pill.setAttribute('data-ag-quota-sig', quotaSig);
    pill.setAttribute('data-ag-extcli-sig', extCliSig);

    if (hasMetrics) {
      const renderedCid = String(payload.cascadeId || pill.getAttribute('data-ag-cascade-id') || '').trim().toLowerCase();
      if (renderedCid) {
        delete pendingRunUntilByCid[renderedCid];
        if (pill.getAttribute('data-ag-rendered-cid') !== renderedCid) {
          pill.setAttribute('data-ag-rendered-cid', renderedCid);
        }
      } else {
        pill.removeAttribute('data-ag-rendered-cid');
      }
      pill.__ag_metrics_tooltip_html = payload.tooltipHtml || '';
    } else {
      pill.removeAttribute('data-ag-rendered-cid');
      pill.__ag_metrics_tooltip_html = '';
    }

    const nextTooltip = composePillTooltipHtml(pill);
    if (nextTooltip) {
      ttMap.set(pill, nextTooltip);
      if (window.__ag_active_tooltip_pill === pill) {
        const tt = document.getElementById('ag-live-metrics-tooltip');
        if (tt && tt.getAttribute('data-visible') === '1' && tt.innerHTML !== nextTooltip) {
          tt.innerHTML = nextTooltip;
        }
      }
    } else {
      ttMap.delete(pill);
      hideMetricsTooltipIfOwner(pill);
    }

    const baseInline = hasMetrics ? payload.inlineHtml || '' : '';
    const nextHtml = [baseInline, extCliInline, quotaInline]
      .filter(Boolean)
      .join('<span class="ag-quota-div" aria-hidden="true"></span>');
    const textChanged = !!(textEl && textEl.innerHTML !== nextHtml);
    if (textEl && textChanged) {
      textEl.innerHTML = nextHtml;
      pill.__ag_cached_needed_w = 0;
    }
    const wasHidden = pill.style.display !== 'inline-flex';
    if (wasHidden) {
      pill.style.display = 'inline-flex';
      pill.__ag_cached_needed_w = 0;
    }
    if (wasHidden || textChanged) {
      scheduleDeferredPillLayout(box);
    }
  }

  function syncPillForResolvedCascade(box, pill, cid) {
    if (!pill) return;
    const isEn = isUiEnglish();
    const curQuotaSig = QUOTA_ENABLED ? getQuotaRenderSig(quotaState, isEn) : '';
    const renderedQuotaSig = String(pill.getAttribute('data-ag-quota-sig') || '');
    const curExtCliSig = EXT_CLI_ENABLED ? getExtCliRenderSig(extCliState, isEn) : '';
    const renderedExtCliSig = String(pill.getAttribute('data-ag-extcli-sig') || '');
    const auxChanged = curQuotaSig !== renderedQuotaSig || curExtCliSig !== renderedExtCliSig;
    const hasAuxInline = Boolean(curQuotaSig || curExtCliSig);
    if (!cid) {
      if (pill.hasAttribute('data-ag-cascade-id')) {
        pill.removeAttribute('data-ag-cascade-id');
      }
      const renderedCid = String(pill.getAttribute('data-ag-rendered-cid') || '');
      if (
        renderedCid !== '' ||
        pill.hasAttribute('data-ag-pending') ||
        auxChanged ||
        (hasAuxInline && pill.style.display !== 'inline-flex') ||
        (!hasAuxInline && pill.style.display !== 'none')
      ) {
        applyPayloadToPill(box, pill, null);
      }
      return;
    }
    if (pill.getAttribute('data-ag-cascade-id') !== cid) {
      pill.setAttribute('data-ag-cascade-id', cid);
    }
    const renderedCid = String(pill.getAttribute('data-ag-rendered-cid') || '').trim().toLowerCase();
    const cached = metricsById[cid];
    if (cached && cached.hasData) {
      if (renderedCid !== cid || pill.hasAttribute('data-ag-pending') || pill.style.display !== 'inline-flex' || auxChanged) {
        applyPayloadToPill(box, pill, cached);
      }
    } else if (shouldShowPendingForBox(box, cid)) {
      applyPendingStateToPill(box, pill);
    } else if (
      renderedCid !== '' ||
      pill.hasAttribute('data-ag-pending') ||
      auxChanged ||
      (hasAuxInline && pill.style.display !== 'inline-flex') ||
      (!hasAuxInline && pill.style.display !== 'none')
    ) {
      applyPayloadToPill(box, pill, null);
    }
  }

  function ensureMetricsPill(forceLayout = false, resetHysteresis = false) {
    if (IS_SWARM_PLUGIN_FRAME || !metricsIsCurrent()) return null;
    if (!MODULES.metrics) {
      document.querySelectorAll('#ag-live-metrics-pill, .ag-live-metrics-pill, [data-ag-metrics-pill]').forEach((el) => {
        el.style.display = 'none';
      });
      for (const ro of activeMetricsObservers) {
        try {
          ro.disconnect();
        } catch (e) {}
      }
      activeMetricsObservers.clear();
      metricsDomObserverStarted = false;
      hideMetricsTooltipIfOwner(null);
      return null;
    }
    const boxes = getAllInputBoxes();
    const totalBoxes = boxes.length;
    const resolvedIds = boxes.map(box => resolveBoxCascadeId(box, totalBoxes));
    const allowed = new Set([...new Set(resolvedIds.filter(Boolean))].slice(0, 12));
    for (let i = 0; i < boxes.length; i++) {
      const box = boxes[i];
      const pill = ensureMetricsPillForBox(box, forceLayout, resetHysteresis);
      if (pill) {
        const cid = resolvedIds[i];
        syncPillForResolvedCascade(box, pill, allowed.has(cid) ? cid : '');
      }
    }
    const kept = pruneOrphanedPills(boxes);
    return assignPrimaryPillIds(kept, extractFocusedOrPrimaryCascadeId());
  }

  window.__ag_ensure_metrics_pill_fn = ensureMetricsPill;

  window.__ag_render_metrics = function (payload) {
    try {
      if (IS_SWARM_PLUGIN_FRAME || !metricsIsCurrent() || !MODULES.metrics || !payload || typeof payload !== 'object') return false;
      const cid = String(payload.cascadeId || '').trim().toLowerCase();
      if (!CASCADE_UUID_RE.test(cid)) return false;
      const boxes = getAllInputBoxes();
      const totalBoxes = boxes.length;
      if (totalBoxes === 0) return false;
      const resolvedIds = boxes.map(box => resolveBoxCascadeId(box, totalBoxes));
      const allowedIds = [...new Set(resolvedIds.filter(Boolean))].slice(0, 12);
      const targets = boxes.filter((box, i) => resolvedIds[i] === cid);
      if (!allowedIds.includes(cid) || !targets.length) { ensureMetricsPill(false); return false; }
      const prevSig = metricsById[cid]?.sig || '';
      metricsById[cid] = payload;
      if (QUOTA_ENABLED && payload.hasData && payload.sig && payload.sig !== prevSig) {
        scheduleQuotaRefreshAfterStep();
      }
      const primaryCid = window.__ag_watched_cascade_id || extractFocusedOrPrimaryCascadeId();
      if (!primaryCid || cid === primaryCid) window.__ag_last_metrics = payload;
      let applied = false;
      let mountedNewPill = false;
      for (const box of targets) {
        let pill = findPillInBox(box);
        if (!pill) {
          pill = ensureMetricsPillForBox(box, false, false);
          if (!pill) continue;
          mountedNewPill = true;
        }
        if (pill.getAttribute('data-ag-cascade-id') !== cid) {
          pill.setAttribute('data-ag-cascade-id', cid);
        }
        if (payload.hasData) {
          applyPayloadToPill(box, pill, payload);
        } else if (shouldShowPendingForBox(box, cid)) {
          applyPendingStateToPill(box, pill);
        } else {
          applyPayloadToPill(box, pill, null);
        }
        applied = true;
      }
      if (mountedNewPill) {
        const kept = pruneOrphanedPills(boxes);
        assignPrimaryPillIds(kept, primaryCid);
      }
      return applied;
    } catch (e) { return false; }
  };

  function sendMetricsSubscription(watchedIds, watchedSig, forceRetry = false) {
    if (typeof window.__agRequestMetrics !== 'function') return false;
    if (!forceRetry && watchedSig === window.__ag_watched_cascade_sig) return true;
    try {
      window.__agRequestMetrics(JSON.stringify(watchedIds));
      window.__ag_watched_cascade_sig = watchedSig;
      lastMetricsReqAt = Date.now();
      return true;
    } catch (e) {
      return false;
    }
  }

  if (!IS_SWARM_PLUGIN_FRAME && document.documentElement) {
    document.documentElement.removeAttribute('data-ag-page-type');
  }

  function checkRouteAndMountMetrics() {
    if (!metricsIsCurrent()) return;
    try {
      if (IS_SWARM_PLUGIN_FRAME) {
        if (document.documentElement.getAttribute('data-ag-page-type') !== 'plugin') {
          document.documentElement.setAttribute('data-ag-page-type', 'plugin');
        }
        return true;
      }
      if (document.hidden) return false;
      if (window.__ag_is_pane_animating) {
        deferredRouteMountAfterAnim = true;
        return false;
      }
      const boxes = getAllInputBoxes();
      const totalBoxes = boxes.length;
      const paneCids = [];
      const activeIds = [];
      const seenIds = new Set();
      for (let i = 0; i < boxes.length; i++) {
        const boxCid = resolveBoxCascadeId(boxes[i], totalBoxes);
        paneCids.push(boxCid);
        if (boxCid && !seenIds.has(boxCid)) {
          seenIds.add(boxCid);
          activeIds.push(boxCid);
        }
      }

      const pathname = window.location.pathname;
      const isChatRoute = pathname.startsWith('/c/');
      const primaryCid = extractFocusedOrPrimaryCascadeId() || activeIds[0] || '';

      if (!MODULES.metrics) {
        document.querySelectorAll('#ag-live-metrics-pill, .ag-live-metrics-pill, [data-ag-metrics-pill]').forEach((el) => {
          if (el.style.display !== 'none') el.style.display = 'none';
        });
        hideMetricsTooltipIfOwner(null);
        window.__ag_watched_cascade_ids = [];
        window.__ag_watched_cascade_id = '';
        if (window.__ag_watched_cascade_sig !== '') {
          window.__ag_watched_cascade_sig = '';
          window.__agRequestMetrics?.('[]');
        }
        return true;
      }

      const watchedIds = (boxes.length === 0 && isChatRoute ? extractAllPathnameCascadeIds() : activeIds).slice(0, 12);
      const watchedSig = watchedIds.join(',');
      const watchedSet = new Set(watchedIds);
      for (const id of Object.keys(metricsById)) if (!watchedSet.has(id)) delete metricsById[id];

      for (let i = 0; i < boxes.length; i++) {
        const box = boxes[i];
        const pill = ensureMetricsPillForBox(box, false, false);
        if (pill) {
          syncPillForResolvedCascade(box, pill, watchedSet.has(paneCids[i]) ? paneCids[i] : '');
        }
      }

      const kept = pruneOrphanedPills(boxes);
      assignPrimaryPillIds(kept, primaryCid);

      const primaryWatched = (primaryCid && seenIds.has(primaryCid) ? primaryCid : watchedIds[0]) || '';
      window.__ag_watched_cascade_ids = watchedIds;
      window.__ag_watched_cascade_id = primaryWatched;
      window.__ag_last_metrics = primaryWatched ? metricsById[primaryWatched] || null : null;

      let hasUnackedCid = false;
      for (let i = 0; i < watchedIds.length; i++) {
        if (!(watchedIds[i] in metricsById)) {
          hasUnackedCid = true;
          break;
        }
      }
      if (watchedSig !== window.__ag_watched_cascade_sig) {
        sendMetricsSubscription(watchedIds, watchedSig, false);
      } else if (hasUnackedCid && Date.now() - lastMetricsReqAt >= 1200) {
        sendMetricsSubscription(watchedIds, watchedSig, true);
      }
      if (QUOTA_ENABLED && boxes.length > 0) {
        maybeScheduleQuotaRefresh('route');
      }
      return true;
    } catch (e) {}
  }

  function syncPageTypeAttrImmediate() {
    if (IS_SWARM_PLUGIN_FRAME && document.documentElement) {
      if (document.documentElement.getAttribute('data-ag-page-type') !== 'plugin') {
        document.documentElement.setAttribute('data-ag-page-type', 'plugin');
      }
    }
  }

  function syncWindowHiddenAttr() {
    if (IS_SWARM_PLUGIN_FRAME || !document.documentElement) return;
    if (MODULES.perfShield !== false && document.hidden) {
      if (!document.documentElement.hasAttribute('data-ag-window-hidden')) {
        document.documentElement.setAttribute('data-ag-window-hidden', '1');
      }
    } else if (document.documentElement.hasAttribute('data-ag-window-hidden')) {
      document.documentElement.removeAttribute('data-ag-window-hidden');
    }
  }

  window.__ag_sync_page_type_immediate_fn = syncPageTypeAttrImmediate;
  window.__ag_sync_visibility_fn = syncWindowHiddenAttr;
  syncWindowHiddenAttr();

  if (!IS_SWARM_PLUGIN_FRAME && typeof document.addEventListener === 'function') {
    const onPerfVisChange = () => {
      syncWindowHiddenAttr();
    };
    document.addEventListener('visibilitychange', onPerfVisChange);
    window.__ag_cleanup_fns.push(() => {
      document.removeEventListener('visibilitychange', onPerfVisChange);
      if (document.documentElement) {
        document.documentElement.removeAttribute('data-ag-window-hidden');
      }
    });
  }

  function scheduleRouteCheck() {
    if (IS_SWARM_PLUGIN_FRAME) return;
    if (metricsDomCheckRafId) {
      try {
        cancelAnimationFrame(metricsDomCheckRafId);
      } catch (e) {}
      activeMetricsRafs.delete(metricsDomCheckRafId);
      metricsDomCheckRafId = 0;
    }
    if (routeCheckRafId) {
      try {
        cancelAnimationFrame(routeCheckRafId);
      } catch (e) {}
      activeMetricsRafs.delete(routeCheckRafId);
      routeCheckRafId = 0;
    }
    if (metricsRouteTimers.size > 0) {
      for (const tid of metricsRouteTimers) {
        try {
          clearTimeout(tid);
        } catch (e) {}
      }
      metricsRouteTimers.clear();
    }
    const runCheck = (isLateFallback = false) => {
      if (
        isLateFallback &&
        Array.isArray(window.__ag_watched_cascade_ids) &&
        window.__ag_watched_cascade_ids.length > 0 &&
        document.getElementById('ag-live-metrics-pill')
      ) {
        return;
      }
      if (typeof window.__ag_check_route_fn === 'function') window.__ag_check_route_fn();
    };
    routeCheckRafId = scheduleTrackedHandle(activeMetricsRafs, requestAnimationFrame, () => {
      routeCheckRafId = 0;
      scheduleTrackedHandle(metricsRouteTimers, (cb) => setTimeout(cb, 0), () => runCheck(false));
    });
    scheduleTrackedHandle(metricsRouteTimers, (cb) => setTimeout(cb, 140), () => runCheck(false));
    scheduleTrackedHandle(metricsRouteTimers, (cb) => setTimeout(cb, 400), () => runCheck(true));
  }

  let lastFocusedPaneRef = null;
  let lastFocusedKey = '';
  window.__ag_trigger_route_check_fn = scheduleRouteCheck;
  window.__ag_metrics_focusin_fn = (e) => {
    const t = e && e.target;
    if (!t || !t.closest) return;
    const matched = t.closest(METRICS_FOCUSIN_MATCH_SELECTOR);
    if (matched) {
      const paneScope =
        t.closest('[data-pane-id], [data-testid="side-question-tab-content"], [data-media-drop-scope="subpane"], [data-testid="conversation-view"]') ||
        matched;
      const fallbackCid =
        (paneScope.getAttribute && paneScope.getAttribute('data-quotable-fallback-cascade-id')) ||
        (paneScope.closest &&
          paneScope
            .closest('[data-quotable-fallback-cascade-id]')
            ?.getAttribute('data-quotable-fallback-cascade-id')) ||
        '';
      const activeTabEl = document.querySelector('[data-side-panel-strip] [data-tab-id][data-active="true"], [data-side-panel-strip] [data-tab-id][aria-selected="true"]');
      const activeTabId = activeTabEl ? activeTabEl.getAttribute('data-tab-id') || '' : '';
      const curKey = `${window.location.pathname || ''}|${fallbackCid}|${activeTabId}`;
      const prevPane = lastFocusedPaneRef && typeof lastFocusedPaneRef.deref === 'function' ? lastFocusedPaneRef.deref() : null;
      if (
        prevPane === paneScope &&
        curKey === lastFocusedKey &&
        document.getElementById('ag-live-metrics-pill')
      ) {
        return;
      }
      lastFocusedPaneRef = typeof WeakRef === 'function' ? new WeakRef(paneScope) : null;
      lastFocusedKey = curKey;
      scheduleRouteCheck();
    }
  };
  window.__ag_metrics_click_fn = (e) => {
    const t = e && e.target;
    if (!t || !t.closest) return;
    if (t.closest('[data-tab-id], [data-side-panel-strip]')) {
      scheduleRouteCheck();
    }
  };

  if (!IS_SWARM_PLUGIN_FRAME && !window.__ag_metrics_focusin_installed) {
    window.__ag_metrics_focusin_installed = true;
    document.addEventListener(
      'focusin',
      (e) => {
        if (typeof window.__ag_metrics_focusin_fn === 'function') {
          window.__ag_metrics_focusin_fn(e);
        }
      },
      true
    );
  }
  if (!IS_SWARM_PLUGIN_FRAME && !window.__ag_metrics_click_installed) {
    window.__ag_metrics_click_installed = true;
    document.addEventListener(
      'click',
      (e) => {
        if (typeof window.__ag_metrics_click_fn === 'function') {
          window.__ag_metrics_click_fn(e);
        }
      },
      true
    );
  }

  if (!IS_SWARM_PLUGIN_FRAME && !window.__ag_history_hook_installed) {
    window.__ag_history_hook_installed = true;
    const triggerRouteCheck = () => window.__ag_trigger_route_check_fn?.();
    const wrapHistory = (type) => {
      const orig = history[type];
      if (typeof orig !== 'function') return;
      history[type] = function (...args) {
        const ret = orig.apply(this, args);
        triggerRouteCheck();
        return ret;
      };
    };
    wrapHistory('pushState');
    wrapHistory('replaceState');
    window.addEventListener('popstate', triggerRouteCheck);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && typeof window.__ag_check_route_fn === 'function') {
        window.__ag_check_route_fn();
      }
    });
  }

  const METRICS_DOM_SKIP_SEL =
    '[data-markdown-root], [data-testid="user-message-content"], .agy-user-bubble, .prose, .markdown, pre, code, .monaco-editor, .monaco-diff-editor, .view-lines, .code-line, .xterm, .pdf-sdk-root, #ag-live-metrics-pill, .ag-live-metrics-pill, [data-ag-metrics-pill], #ag-live-metrics-tooltip, [data-testid="conversation-list-sidebar"]';

  function isMetricsRelevantNode(node, rawInputId, watchDescendantSel) {
    if (!node || node.nodeType !== 1) return 0;
    if (rawInputId && node.id === rawInputId) return 1;
    const tid = node.getAttribute && node.getAttribute('data-testid');
    if (tid === 'input-cancel-button') return 2;
    if (
      tid === 'send-button' ||
      tid === 'conversation-view' ||
      tid === 'side-question-tab-conversation' ||
      tid === 'subagent-tab-conversation'
    ) {
      return 1;
    }
    if (node.classList && node.classList.contains('agy-composer-footer')) return 1;
    if (node.firstElementChild && node.querySelector) {
      if (node.querySelector('[data-testid="input-cancel-button"]')) return 2;
      if (watchDescendantSel && node.querySelector(watchDescendantSel)) return 1;
    }
    return 0;
  }

  function scheduleMetricsDomSync(forceBackendRefresh = false) {
    if (IS_SWARM_PLUGIN_FRAME || !MODULES.metrics || !metricsIsCurrent()) return;
    if (!metricsDomCheckRafId) {
      metricsDomCheckRafId = scheduleTrackedHandle(activeMetricsRafs, requestAnimationFrame, () => {
        metricsDomCheckRafId = 0;
        checkRouteAndMountMetrics();
      });
    }
    if (forceBackendRefresh) {
      for (const delay of [100, 450]) {
        scheduleTrackedHandle(
          metricsRouteTimers,
          (cb) => setTimeout(cb, delay),
          () => {
            checkRouteAndMountMetrics();
            const curIds = Array.isArray(window.__ag_watched_cascade_ids) ? window.__ag_watched_cascade_ids : [];
            if (curIds.length > 0) {
              sendMetricsSubscription(curIds, curIds.join(','), true);
            }
          }
        );
      }
    }
  }

  function ensureMetricsDomObserver() {
    if (IS_SWARM_PLUGIN_FRAME || !MODULES.metrics || metricsDomObserverStarted) return;
    if (!document.body || typeof MutationObserver !== 'function') return;
    const rawId = String(SELECTORS.inputBoxId || '').trim();
    const escId = rawId.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
    const watchDescendantSel = escId
      ? `[id="${escId}"], .agy-composer-footer, [data-testid="conversation-view"], [data-testid="side-question-tab-conversation"], [data-testid="subagent-tab-conversation"]`
      : '.agy-composer-footer, [data-testid="conversation-view"], [data-testid="side-question-tab-conversation"], [data-testid="subagent-tab-conversation"]';
    try {
      const domObs = new MutationObserver((mutations) => {
        let shouldSync = false;
        let cancelRemoved = false;
        for (let i = 0; i < mutations.length; i++) {
          const m = mutations[i];
          const t = m.target;
          if (t && t.nodeType === 1 && t.closest && t.closest(METRICS_DOM_SKIP_SEL)) continue;
          const added = m.addedNodes;
          for (let j = 0; j < added.length; j++) {
            const hit = isMetricsRelevantNode(added[j], rawId, watchDescendantSel);
            if (hit > 0) {
              shouldSync = true;
              break;
            }
          }
          const removed = m.removedNodes;
          for (let k = 0; k < removed.length; k++) {
            const hit = isMetricsRelevantNode(removed[k], rawId, watchDescendantSel);
            if (hit === 2) {
              shouldSync = true;
              cancelRemoved = true;
              break;
            }
            if (hit === 1) {
              shouldSync = true;
            }
          }
          if (cancelRemoved) break;
        }
        if (shouldSync) {
          scheduleMetricsDomSync(cancelRemoved);
        }
      });
      domObs.observe(document.body, { childList: true, subtree: true });
      activeMetricsObservers.add(domObs);
      metricsDomObserverStarted = true;
    } catch (e) {}
  }

  window.__ag_check_route_fn = checkRouteAndMountMetrics;

  if (window.__ag_metrics_route_watcher) {
    try {
      clearInterval(window.__ag_metrics_route_watcher);
    } catch (e) {}
    window.__ag_metrics_route_watcher = null;
  }
  if (!IS_SWARM_PLUGIN_FRAME) {
    window.__ag_metrics_route_watcher = setInterval(checkRouteAndMountMetrics, 3000);
  }
  if (document.body || IS_SWARM_PLUGIN_FRAME) {
    ensureMetricsDomObserver();
    checkRouteAndMountMetrics();
  }

  // ============================================================================
  // 4. 高性能界面汉化引擎（无原型词典 + WeakMap O(1) 隔离缓存 + 单遍扫描 + 首字符分流）
  // ============================================================================
  if (window.__ag_i18n_observer) {
    try {
      window.__ag_i18n_observer.disconnect();
    } catch (e) {}
    window.__ag_i18n_observer = null;
  }

  const DICT = Object.assign(Object.create(null), boot.i18nDict || {});
  window.__ag_i18n_dict = DICT;

  // 大小写不敏感兜底索引与弯撇号 (\u2018/\u2019 -> ') 归一化（2.31.1+ 并存多种大小写与排版弯引号文案）
  // 仅对首字母大写的界面文案启用大小写兜底，避免误伤小写标识符；精确匹配始终优先。
  const RE_CURLY_APOS = /[\u2018\u2019]/g;
  const DICT_APOS = new Map();
  const DICT_CI = new Map();
  for (const k in DICT) {
    const v = DICT[k];
    if (typeof v !== 'string') continue;
    const kNorm = k.indexOf('\u2019') !== -1 || k.indexOf('\u2018') !== -1 ? k.replace(RE_CURLY_APOS, "'") : k;
    if (kNorm !== k && !(kNorm in DICT) && !DICT_APOS.has(kNorm)) {
      DICT_APOS.set(kNorm, v);
    }
    const lk = kNorm.toLowerCase();
    if (!DICT_CI.has(lk)) DICT_CI.set(lk, v);
  }
  const SWARM_FRAME_ONLY_DICT = IS_SWARM_PLUGIN_FRAME
    ? {
        Coordinator: '协调器',
        Goal: '目标',
        Threads: '任务组',
        Now: '当前',
        Progress: '进度',
        Stuck: '受阻',
        Moving: '推进中',
        Waiting: '等待中',
        Resting: '休眠待命',
        Other: '其他',
        Tasks: '任务',
        Task: '任务',
        Active: '活跃中',
        Team: '团队',
        Retired: '已终止',
        Error: '错误',
        Killed: '已终止',
        Frames: '关键帧',
        Previous: '上一帧',
        Next: '下一帧',
        Hive: '蜂巢图谱',
        'Graph view': '图谱视图',
        'Close preview': '关闭预览',
        updating: '更新中',
        watching: '监听中',
        stopped: '已停止',
        stale: '待刷新',
        running: '运行中',
        '(archived)': '（已归档）',
        '(empty)': '（空）',
        'tasks done': '项任务已完成',
        'Tasks done': '已完成任务',
        'Message just sent': '刚发送消息',
        'Waiting on': '等待响应',
        'Latest action': '最新动作',
        All: '全部'
      }
    : null;

  function dictLookupCore(s) {
    const exact = DICT[s];
    if (typeof exact === 'string') return exact;
    if (SWARM_FRAME_ONLY_DICT) {
      const swarmHit = SWARM_FRAME_ONLY_DICT[s];
      if (typeof swarmHit === 'string') return swarmHit;
    }
    const sNorm = s.indexOf('\u2019') !== -1 || s.indexOf('\u2018') !== -1 ? s.replace(RE_CURLY_APOS, "'") : s;
    if (sNorm !== s) {
      const exactNorm = DICT[sNorm];
      if (typeof exactNorm === 'string') return exactNorm;
      if (SWARM_FRAME_ONLY_DICT) {
        const swarmNorm = SWARM_FRAME_ONLY_DICT[sNorm];
        if (typeof swarmNorm === 'string') return swarmNorm;
      }
    }
    if (DICT_APOS.size > 0) {
      const aposAlias = DICT_APOS.get(sNorm);
      if (typeof aposAlias === 'string') return aposAlias;
    }
    const c0 = sNorm.charCodeAt(0);
    if (c0 < 65 || c0 > 90) return undefined;
    return DICT_CI.get(sNorm.toLowerCase());
  }

  function dictLookup(s) {
    if (!s) return undefined;
    const hit = dictLookupCore(s);
    if (typeof hit === 'string') return hit;
    if (s.endsWith('\u2026')) {
      const swapHit = dictLookupCore(s.slice(0, -1) + '...');
      if (typeof swapHit === 'string') return swapHit;
      const bareHit = dictLookupCore(s.slice(0, -1));
      if (typeof bareHit === 'string') {
        return bareHit.endsWith('\u2026') || bareHit.endsWith('...') ? bareHit : bareHit + '\u2026';
      }
      return undefined;
    }
    if (s.endsWith('...')) {
      const swapHit = dictLookupCore(s.slice(0, -3) + '\u2026');
      if (typeof swapHit === 'string') return swapHit;
      const bareHit = dictLookupCore(s.slice(0, -3));
      if (typeof bareHit === 'string') {
        return bareHit.endsWith('...') || bareHit.endsWith('\u2026') ? bareHit : bareHit + '...';
      }
      return undefined;
    }
    if (s.length > 2 && s.endsWith(':')) {
      const bareColonHit = dictLookupCore(s.slice(0, -1));
      if (typeof bareColonHit === 'string') {
        return bareColonHit.endsWith('：') || bareColonHit.endsWith(':') ? bareColonHit : bareColonHit + '：';
      }
    }
    return undefined;
  }

  let scanBodyFn = null;
  const I18N_OBS_OPTS = {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: ['title', 'aria-label', 'placeholder']
  };

  if (HAS_LOCALE_PACK) {
    function splitTopLevelSelectors(selStr) {
      const parts = [];
      let cur = '';
      let bracketDepth = 0;
      let parenDepth = 0;
      let quote = '';
      const s = String(selStr || '');
      for (let i = 0; i < s.length; i++) {
        const ch = s[i];
        if (quote) {
          cur += ch;
          if (ch === quote && s[i - 1] !== '\\') quote = '';
          continue;
        }
        if (ch === '"' || ch === "'") {
          quote = ch;
          cur += ch;
        } else if (ch === '[') {
          bracketDepth++;
          cur += ch;
        } else if (ch === ']') {
          if (bracketDepth > 0) bracketDepth--;
          cur += ch;
        } else if (ch === '(') {
          parenDepth++;
          cur += ch;
        } else if (ch === ')') {
          if (parenDepth > 0) parenDepth--;
          cur += ch;
        } else if (ch === ',' && bracketDepth === 0 && parenDepth === 0) {
          if (cur.trim()) parts.push(cur.trim());
          cur = '';
        } else {
          cur += ch;
        }
      }
      if (cur.trim()) parts.push(cur.trim());
      return parts;
    }

    const CONTAINER_IMMUTABLE_EXCLUDE_SELECTOR =
      'code, pre, kbd, samp, style, script, noscript, [data-markdown-root], [data-testid="user-message-content"], .agy-user-bubble, .monaco-editor, .monaco-diff-editor, .view-lines, .xterm, .pdf-sdk-root, .code-line .line-content, .code-line .token, [data-uri^="file:"], [data-uri^="vscode-"], a.inline-pill[href^="file:"], a.inline-pill[href^="vscode-"], [data-testid="side-question-followup-user"], [data-testid="comment-card-text"], [data-testid="automation-name"], [data-testid="automation-instructions-text"], [data-testid="step-plan-item"], [data-testid="live-transcript"], [data-testid="voice-transcript-summary-lead"], [data-testid="voice-transcript-summary-point"], [data-testid="project-header"] span.truncate, [data-testid^="credential-row-"] [data-testid="credential-scope-display"], [data-testid="credential-host-chips"], [data-testid="chat-credential-card-hosts"], [data-testid="chat-mention-chip"], [data-testid^="chat-mention-option-"], [data-testid="session-speaker-label"], [data-testid="session-ref-title"], #ag-live-metrics-pill, .ag-live-metrics-pill, [data-ag-metrics-pill], #ag-live-metrics-tooltip, [data-ag-context-menu], [data-ag-lang-row="1"], [data-ag-no-i18n], [data-ag-plugin-ui], [data-ag-sb-ui], [data-ag-quota-ui], #ag-sb-recent-list-wrap, #ag-sb-kebab-menu, #ag-sb-kebab-submenu, #ag-sb-delete-backdrop, .msg-body, #raw, [data-testid="swarm-raw"], #swarm-title';
    const TEXT_IMMUTABLE_EXCLUDE_SELECTOR =
      'textarea, input, [contenteditable="true"], [data-testid="conversation-navigator-turn"], ' +
      CONTAINER_IMMUTABLE_EXCLUDE_SELECTOR;

    const mergedExcludeParts = splitTopLevelSelectors(DEFAULT_EXCLUDE_I18N);
    // Read the raw payload, not SELECTORS' defaulted value: a default container
    // exclusion is not an explicit user veto of Markdown UI metadata.
    const userExcludeParts = splitTopLevelSelectors(boot.selectors?.excludeI18n);
    for (let i = 0; i < userExcludeParts.length; i++) {
      if (!mergedExcludeParts.includes(userExcludeParts[i])) {
        mergedExcludeParts.push(userExcludeParts[i]);
      }
    }
    const EXCLUDE_SELECTOR = mergedExcludeParts.join(', ');
    // Only lift Markdown's container exclusion for its UI metadata. All other
    // immutable/user exclusions still apply, including editable content and paths.
    const MARKDOWN_ATTR_EXCLUDE_SELECTOR = splitTopLevelSelectors(DEFAULT_EXCLUDE_I18N)
      .filter(tok => !['[data-markdown-root]', '.prose', '.markdown', '.select-text'].includes(tok))
      .concat(userExcludeParts)
      .concat('[contenteditable]', '[data-lexical-editor]', '[data-composer]', '.ProseMirror', '[class*="language-"]', '[data-path]', '[data-file-path]')
      .join(', ');
    const FORM_ATTR_EXCLUDE_SELECTOR = mergedExcludeParts
      .filter((tok) => {
        const low = tok.toLowerCase().replace(/\s+/g, '');
        return (
          low !== 'input' &&
          low !== 'textarea' &&
          low !== '[contenteditable="true"]' &&
          low !== "[contenteditable='true']" &&
          low !== '[contenteditable]' &&
          low !== '[data-testid="conversation-navigator-turn"]' &&
          low !== "[data-testid='conversation-navigator-turn']"
        );
      })
      .join(', ');

    function isFormAttrTarget(el) {
      return !!(
        el &&
        (el.tagName === 'INPUT' ||
          el.tagName === 'TEXTAREA' ||
          (el.getAttribute &&
            (el.getAttribute('contenteditable') === 'true' ||
              el.getAttribute('data-testid') === 'conversation-navigator-turn')))
      );
    }

    const immutableTextExclCache = new WeakMap();
    const immutableContainerExclCache = new WeakMap();

    // 预编译模块级正则常量，消除热路径重复编译与二次匹配
    const RE_HAS_CJK = /[\u4e00-\u9fa5]/;
    const RE_HAS_ALPHA = /[a-zA-Z]/;
    const RE_REL_TIME = /^(\d+)\s*(s|sec|secs|m|min|mins|h|hr|hrs|d|w|mo|y|yr|yrs)\s+ago$/i;
    const REL_UNIT_MAP = {
      s: '秒',
      sec: '秒',
      secs: '秒',
      m: '分钟',
      min: '分钟',
      mins: '分钟',
      h: '小时',
      hr: '小时',
      hrs: '小时',
      d: '天',
      w: '周',
      mo: '个月',
      y: '年',
      yr: '年',
      yrs: '年'
    };
    const UNIT_MAP_SHORT = { s: '秒', m: '分钟', h: '小时', d: '天', w: '周', mo: '个月', y: '年', yr: '年' };
    const NAMED_PERIOD_MAP = { weekly: '每周', daily: '每日', monthly: '每月' };
    const MONTH_SHORT_MAP = {
      jan: 1,
      feb: 2,
      mar: 3,
      apr: 4,
      may: 5,
      jun: 6,
      jul: 7,
      aug: 8,
      sep: 9,
      oct: 10,
      nov: 11,
      dec: 12
    };
    // 客户端 main.js ($Q 权限编辑器) 在 onBlur 中硬编码判断 relatedTarget.getAttribute("aria-label") === "Cancel"
    const SKIP_ARIA_LABEL_VALUES = new Set([
      'Cancel',
      ...(typeof SELECTORS !== 'undefined' && Array.isArray(SELECTORS?.skipAriaLabels)
        ? SELECTORS.skipAriaLabels.filter((x) => typeof x === 'string' && x)
        : [])
    ]);

    const RE_PCT_LEFT = /^(<?\d+(?:\.\d+)?)%\s*left$/i;
    const RE_WINDOW_LIMIT_COMBINED = /^(\d+)\s*([smhd])\s+limit,\s*resets in\s+(.+)$/i;
    const RE_WINDOW_LIMIT = /^(\d+)\s*([smhd])\s+limit$/i;
    const RE_NAMED_LIMIT_RESETS = /^(Weekly|Daily|Monthly)\s+limit,\s*resets in\s+(.+)$/i;
    const RE_RESETS_IN = /^Resets in\s+(.+)$/i;
    const RE_SEARCH_GOOGLE = /^Search Google for "(.+)"$/;
    const RE_UPDATED_AT =
      /^Updated\s+(?:((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d{1,2}|\d{1,2}月\d{1,2}日),\s*)?((?:上午|下午)?\s*\d{1,2}:\d{2}(?:\s*[AP]M)?)$/;

    const RE_FILES_CHANGED = /^(\d+)\s+files?\s+changed$/i;
    const RE_TOOLS = /^(\d+)\s+tools?$/i;
    const RE_DEMOTED = /^(\d+)\s+demoted$/i;
    const RE_EXCLUDED = /^(\d+)\s+excluded$/i;
    const RE_TOOLS_EXCLUDED = /^(\d+)\s+tools?\s+excluded$/i;
    const RE_ACTIVE_CONVS = /^(\d+)\s+active\s+conversations?$/i;
    const RE_ARCHIVED_CONVS = /^(\d+)\s+archived\s+conversations?$/i;
    const RE_PINNED_COUNT = /^(\d+)\s+pinned(?:\s+tabs?)?$/i;
    const RE_MODELS_SELECTED = /^(\d+)\s+models?\s+selected$/i;
    const RE_BROWSER_STEPS = /^(\d+)\s+browser\s+steps?$/i;
    const RE_MEDIA_ATTACHMENTS = /^(\d+)\s+(image|audio|video)\s+attachments?$/i;
    const RE_ATTACHMENTS_COUNT = /^(\d+)\s+attachments?$/i;
    const RE_IMAGES_COUNT = /^(\d+)\s+images?$/i;
    const RE_COMMENTS_COUNT = /^(\d+)\s+comments?$/i;
    const RE_SIDE_QUESTIONS_COUNT = /^(\d+)\s+side\s+questions?$/i;
    const RE_RESUME_COMMENT_DRAFTS = /^Resume\s+(\d+)\s+comment\s+drafts?$/i;
    const RE_VIEW_SIDE_QUESTIONS = /^View\s+(\d+)\s+side\s+questions?$/i;
    const RE_SIDE_QUESTION_TITLE = /^Side\s+Question:\s*(.+)$/i;
    const RE_OPENS_EXT_LINK = /^Opens\s+external\s+link:\s*(.+)$/i;
    const RE_OPEN_CONV_ID = /^Open\s+conversation\s+([0-9a-f-]{8,36})$/i;
    const RE_OPEN_PLUGIN_NAME = /^Open\s+the\s+([^\r\n]{1,80}?)\s+plugin$/i;
    const RE_EDIT_SIDE_Q_TITLE = /^Edit\s+side\s+question\s+title:\s*(.+)$/i;
    const RE_CONNECTED_TO_HOST = /^Connected\s+to\s+([^\r\n]{1,120})$/;

    // Swarm 侧车专属动态规则（仅在 IS_SWARM_PLUGIN_FRAME 下生效，主窗口零开销零误伤）
    const RE_SWARM_NUM_OF_NUM = /^(\d+)\s+of\s+(\d+)$/i;
    const RE_SWARM_N_OF_M_DONE = /^(\d+)\s+of\s+(\d+)\s+done$/i;
    const RE_SWARM_OVER_DUR = /^over\s+([<0-9smhd]+(?:\s+\d+[smhd])*)$/i;
    const RE_SWARM_HIVE_COORD_DONE = /^Coordinator\s*·\s*(\d+)\s+of\s+(\d+)\s+done$/i;
    const RE_SWARM_HIVE_GROUP_TIP = /^(Working|Waiting|Resting|Blocked|Stuck|Done)\s*·\s*(\d+)\s*·\s*(.+)$/i;
    const RE_SWARM_HIVE_AGENT_TIP =
      /^(@[A-Za-z0-9._-]+)\s*·\s*(?:(Task)\s*·\s*)?(Resting|Working|Waiting|Blocked|Stuck|Done|Killed)$/i;
    const RE_SWARM_MSG_ARIA =
      /^([A-Za-z0-9._-]+)\s+to\s+([A-Za-z0-9._-]+(?:\s*,\s*[A-Za-z0-9._-]+)*),\s*(\d{1,2}:\d{2}(?:\s*[AP]M)?)$/i;
    const RE_SWARM_CHIP_TIP =
      /^([^\r\n]+?)\n(Click to hide from the board|Hidden from the board; click to show)$/;
    const RE_SWARM_WAITING_ON = /^Waiting\s+on\s+(@?\S+)$/i;
    const RE_SWARM_N_WAITING_ON = /^(\d+)\s+waiting\s+on\s+(@\S+)$/i;
    const RE_SWARM_N_STUCK = /^(\d+)\s+stuck$/i;
    const RE_SWARM_N_NEEDS_YOU = /^(\d+)\s+needs?\s+you$/i;
    const RE_SWARM_N_THREADS_OPEN = /^(\d+)\s+threads?\s+open$/i;
    const RE_SWARM_N_ACTIVE = /^(\d+)\s+active$/i;
    const RE_SWARM_LAST_SEEN = /^last\s+seen\s+(\d+)\s*(m|h|d)\s+ago$/i;
    const RE_SWARM_NOW_FRAC = /^Now\s*·\s*(\d+)\s*\/\s*(\d+)$/i;
    const RE_SWARM_READ_SEQ = /^read\s+#(\d+)(?:\s*·\s*updated\s+(.+))?$/i;
    const RE_SWARM_PAUSED_REASON = /^paused:\s*(quota|error)$/i;
    const RE_SWARM_OV_NOTES = /^overview\s*·\s*from\s+the\s+narrator['\u2019]s\s+notes(?:\s*·\s*(.+))?$/i;
    const RE_SWARM_YOU_SUFFIX = /^([A-Za-z0-9._-]+)\s+\(you\)$/;
    const RE_SWARM_FROM_OPT = /^From\s+([A-Za-z0-9._-]+)$/;
    const RE_SWARM_TO_OPT = /^To\s+(@?[A-Za-z0-9._-]+)$/;
    const RE_SWARM_LIVE_TIP = /^(Thinking|Latest action):\s*([\s\S]+)$/;
    const RE_SWARM_RUNS_ON = /^Runs\s+on\s+(.+)$/i;
    const RE_SWARM_NARRATOR_READ = /^Narrator\s+read\s+up\s+to\s+#(\d+)\s+of\s+(\d+)$/i;
    const RE_SWARM_POSTS_SINCE_UPD = /^(\d+)\s+posts?\s+since\s+the\s+view\s+was\s+updated$/i;
    const RE_SWARM_NARRATOR_FAILED_TIP = /^The\s+narrator['\u2019]s\s+last\s+step\s+failed:\s*(.+)$/i;
    const RE_SWARM_POSTED_IN_CH = /^Posted\s+in\s+#([^\s;]+);\s*click\s+to\s+show\s+only\s+#\1$/i;
    const RE_SWARM_GOTO_SEQ = /^Go\s+to\s+#(\d+)(?:\s*\((.+)\))?$/i;
    const RE_SWARM_TPROG_DONE = /^(.+?)\s+done$/i;
    const RE_INSTALLED_COUNT = /^(\d+)\s+installed$/i;
    const RE_ACCOUNTS_COUNT = /^(\d+)\s+accounts?$/i;
    const RE_UPDATES_COUNT = /^(\d+)\s+updates?$/i;
    const RE_PROJECTS_COUNT = /^(\d+)\s+projects?$/i;
    const RE_CALLS_MB = /^(\d+)\s+calls?\s*·\s*([\d.]+\s*MB)$/i;
    const RE_TASKS_DONE = /^(\d+)\s+of\s+(\d+)\s+tasks?\s+done$/i;
    const RE_POSTS_COUNT = /^(\d+)\s+posts?$/i;
    const RE_MEMBERS_COUNT = /^(\d+)\s+members?$/i;
    const RE_MCP_FAILED_START = /^(\d+)\s+MCP servers?\s+failed to start$/i;
    const RE_UP_NEXT_COUNT = /^Up next\s*·\s*(\d+)$/i;
    const RE_USES_LOCAL_CLONE = /^Uses your local clone,\s+([^\r\n]{1,100})$/;
    const RE_PLUS_ATTACHMENTS = /^\+(\d+)\s+attachments?$/i;
    const RE_PLUS_MORE = /^\+(\d+)\s+more(\s*\(Show all\))?$/i;
    const RE_SEE_ALL = /^See all\s*\((\d+)\)$/i;
    const RE_SEE_N_MORE = /^See\s+(\d+)\s+more$/i;
    const RE_SEE_MORE_IN = /^See\s+(more|less)\s+in\s+([^\r\n]{1,60})$/i;
    const RE_ATTACHED_COUNT = /^(\d+)\s+Attached$/i;
    const RE_RESTORE_SPLIT_VIEW = /^(.+?)\s+\u2014\s+restore split view$/i;
    const RE_SHOW_BREAKDOWNS = /^Show\s+(\d+)\s+breakdowns?$/i;
    const RE_SHOW_MORE_SUBAGENTS = /^Show\s+(\d+)\s+more\s+subagents?$/i;
    const RE_SHOW_N_MORE = /^Show\s+([\d,]+)\s+more(?:\s*\(([\d,]+)\s+remaining\))?$/i;
    const RE_SHOW_MORE_PAREN = /^Show\s+more\s*\((\d+)\)$/i;
    const RE_ARIA_CONTEXT_FULL = /^Context window (?:(about)\s+)?(\d+)% full(?:,\s*(compacted since the last response))?$/i;
    const RE_ARIA_CONTEXT_PCT_USED = /^(\d+)% of the context window used$/i;
    const RE_SWARM_WORKER_ROLE = /^Swarm\s+Worker\s*\(([^()\r\n]{1,100})\)(?:\s*\(([^()\r\n]{1,40})\))?$/i;
    const RE_OPEN_SUBAGENT = /^Open\s+Subagent:\s*(.+)$/i;
    const RE_INVOKED_SUBAGENT = /^Invoked\s+subagent:\s*(.+)$/i;
    const RE_BROWSER_TASK = /^Browser\s+task:\s*(.+)$/i;
    const RE_SUBAGENTS_COUNT = /^(\d+)\s+subagents?$/i;
    const RE_ITEMS_RUNNING_BLOCKED = /^(\d+)\s+(?:(subagents\/tasks|subagents?|tasks?)\s+)?(running|blocked)$/i;
    const RE_STEP_PLAN_CHIP =
      /^(\d+\/\d+)\s+steps?(?:\s*·\s*(\d+)\s+failed)?(?:\s*·\s*(\d+)\s+skipped)?(?:\.\s*(Show|Hide)\s+plan)?$/i;
    const RE_ARIA_BREADCRUMB_ENTITY = /^(Project|Conversation):\s*(.+)$/i;
    const RE_TODAY_YESTERDAY_TIME = /^(Today|Yesterday)\s+(\d{1,2}:\d{2}(?:\s*[AP]M)?)$/i;
    const RE_PAREN_SUBAGENTS = /^\((\d+)\s+subagents?\)$/i;
    const RE_ARIA_PANE_HEADER = /^(.+?)\s+header$/i;
    const RE_SHOW_EARLIER_STEPS = /^Show\s+(\d+)\s+earlier\s+steps?$/i;
    const RE_SORT_FILTER_ACTIVE = /^Sort and filter conversations\s*\((\d+)\s+active\)$/i;
    const RE_STILL_THINKING_SEC = /^Still thinking,\s*(\d+)\s*seconds?$/i;
    const RE_MARKED_READ = /^Marked\s+(\d+)\s+conversations?\s+as\s+read$/i;
    const RE_ZIPPING_FOLDER = /^Zipping\s+(.+?)(?:…|\.\.\.)$/i;
    const RE_PERM_DELETE = /^Permanently delete\s+(.*)\s+including\s+(\d+)\s+active\s+conversations\.?$/i;
    const RE_WORKED_FOR_UPDATES = /^Worked for\s+([<0-9smhd\s]+?)\s*·\s*(\d+)\s+updates?$/i;
    const RE_WORKED_FOR = /^Worked for\s+([<0-9smhd]+(?:\s+\d+[smhd])*)$/i;
    const RE_WAITING_CMD_SEC = /^Waiting for command completion\s*\(up to\s+(\d+)\s+seconds?\)$/i;
    const RE_HOME_HEY_NAME = /^Hey\s+([^\r\n]{1,40}?),\s+what should we build today\?$/i;
    const RE_HOME_WELCOME_NAME = /^Welcome back,\s*([^\r\n]{1,40}?)\.\s+Where should we pick up\?$/i;
    const RE_HOME_GOOD_SEE_NAME = /^Good to see you,\s*([^\r\n]{1,40}?)\.\s+What['\u2019]s next\?$/i;
    const RE_WORK_LOCALLY_ON = /^Work locally on\s+([^\r\n]{1,80})$/;
    const RE_WORK_IN_TARGET = /^Work in\s+(?!a New Worktree$)([^\r\n]{1,80})$/;
    const RE_WORKTREE_FROM = /^Worktree from\s+([^\r\n,]{1,80}?)(?:,\s*and reuse\s+([^\r\n]{1,80}))?$/;
    const RE_AUTO_FIG_WORKSPACE =
      /^Automatically create a new\s+(Fig|Piper|JJ)\s+workspace when the conversation starts(?:,\s*Worktree from\s+([^\r\n,]{1,80}?))?(?:,\s*and reuse\s+([^\r\n]{1,80}))?$/;
    const RE_THOUGHT_FOR = /^Thought for\s+([<0-9smhd]+(?:\s+\d+[smhd])*)$/i;
    const RE_THINKING_FOR = /^Thinking for\s+([<0-9smhd]+(?:\s+\d+[smhd])*)$/i;
    const RE_USING_BROWSER_SEC = /^Using browser\s*\((\d+)s\)$/i;
    const RE_RUNNING_FOR = /^Running\s+for\s+([<0-9smhd]+(?:\s+\d+[smhd])*)$/i;
    const RE_KEY_QUEUES_AFTER = /^(\S+)\s+Queues after the turn$/i;
    const RE_KEY_SENDS_IMMEDIATELY = /^(\S+)\s+Sends immediately$/i;
    const RE_KEY_EMPTY_NEXT_QUEUE = /^(\S+)\s+On empty prompt,\s*sends next in queue$/i;
    const RE_EPHEMERAL_SUMMARY =
      /^(Explored(?:\s+(?:\d+\s+)?(?:files?|artifacts?)(?:\s+and\s+(?:\d+\s+)?(?:files?|artifacts?))?)?|Ran\s+(?:\d+\s+)?commands?|Edited(?:\s+(?:\d+\s+)?(?:files?|artifacts?)(?:\s+and\s+(?:\d+\s+)?(?:files?|artifacts?))?)?)(?:,\s*(explored(?:\s+(?:\d+\s+)?(?:files?|artifacts?)(?:\s+and\s+(?:\d+\s+)?(?:files?|artifacts?))?)?|ran\s+(?:\d+\s+)?commands?|edited(?:\s+(?:\d+\s+)?(?:files?|artifacts?)(?:\s+and\s+(?:\d+\s+)?(?:files?|artifacts?))?)?))*$/i;
    const EPHEMERAL_CLAUSE_MAP = {
      explored: '已探索',
      'explored file': '已探索文件',
      'explored files': '已探索文件',
      'explored artifact': '已探索 Artifact',
      'explored artifacts': '已探索 Artifact',
      'explored file and artifact': '已探索文件与 Artifact',
      'explored files and artifact': '已探索文件与 Artifact',
      'explored file and artifacts': '已探索文件与 Artifact',
      'explored files and artifacts': '已探索文件与 Artifact',
      'ran command': '已运行命令',
      'ran commands': '已运行命令',
      edited: '已编辑',
      'edited file': '已编辑文件',
      'edited files': '已编辑文件',
      'edited artifact': '已编辑 Artifact',
      'edited artifacts': '已编辑 Artifact',
      'edited file and artifact': '已编辑文件与 Artifact',
      'edited files and artifact': '已编辑文件与 Artifact',
      'edited file and artifacts': '已编辑文件与 Artifact',
      'edited files and artifacts': '已编辑文件与 Artifact'
    };
    const RE_EPHEMERAL_COUNT_CLAUSE = /^(explored|edited|ran)\s+(\d+)\s+(files?|artifacts?|commands?)$/i;
    function translateEphemeralClause(clause) {
      const low = clause.trim().toLowerCase();
      if (EPHEMERAL_CLAUSE_MAP[low]) return EPHEMERAL_CLAUSE_MAP[low];
      const mCount = low.match(RE_EPHEMERAL_COUNT_CLAUSE);
      if (mCount) {
        const vMap = { explored: '已探索', edited: '已编辑', ran: '已运行' };
        const nMap = {
          file: '个文件',
          files: '个文件',
          artifact: '个 Artifact',
          artifacts: '个 Artifact',
          command: '条命令',
          commands: '条命令'
        };
        return vMap[mCount[1]] + ' ' + mCount[2] + ' ' + nMap[mCount[3]];
      }
      return clause.trim();
    }
    const RE_EPHEMERAL_ACTIVE = /^(Editing|Reading|Listing|Searching)\s+(.+)$/;
    const EPHEMERAL_VERB_MAP = {
      Editing: '正在编辑',
      Reading: '正在读取',
      Listing: '正在列出',
      Searching: '正在搜索'
    };
    const EPHEMERAL_NOUN_MAP = {
      file: '文件',
      files: '文件',
      artifact: 'Artifact',
      artifacts: 'Artifact',
      'file and artifact': '文件与 Artifact',
      'files and artifact': '文件与 Artifact',
      'file and artifacts': '文件与 Artifact',
      'files and artifacts': '文件与 Artifact'
    };
    function joinZhVerbNoun(verbZh, nounZh) {
      return /^[A-Za-z0-9]/.test(nounZh) ? verbZh + ' ' + nounZh : verbZh + nounZh;
    }
    const RE_RUNNING_CMD = /^Running\s+(?!commands?\b|processes\b|for\b|\(Dev\b)(.+)$/;
    const RE_DELETED_RECORDINGS = /^Deleted\s+(\d+)\s+recordings?\s*\(([\d.]+\s*MB)\)$/i;
    const RE_DELETE_RECORDINGS_CONFIRM =
      /^This deletes\s+(\d+)\s+call recordings?\s*\(([\d.]+\s*MB)\)\s+from your machine\.\s*You can't undo this\.$/i;
    const RE_USED_LIMIT = /^You have used (some|all|most) of your (weekly|5-hour|five-hour|daily) limit,?\s*it will fully refresh in (.*)\.?$/i;
    const RE_NOT_USED_LIMIT = /^You have not used any of your (weekly|5-hour|five-hour|daily) limit\.?$/i;
    const RE_ORCHESTRATOR_MODEL = /^Orchestrator\s*\(([^)]+)\)$/i;
    const RE_MODEL_OFFLOAD_DESC =
      /^([A-Za-z0-9 .+-]+?)\s+that may offload routine steps to\s+([A-Za-z0-9 .+-]+?)\.\s*Same\s+([A-Za-z0-9 .+-]+?)-level quality,\s*fewer tokens used\.?$/i;
    const RE_MODEL_REMOVED_ON = /^(.+?)\s+will be removed from Antigravity on\s+(.+?)\.?$/i;
    const RE_MODEL_PERIOD_LIMIT =
      /^(Gemini\b[\w .+-]*?|Claude\b[\w .+-]*?|GPT\b[\w .+-]*?|Orchestrator\b[\w .+()-]*?)\s+(Weekly|Daily|Monthly)\s+Limit$/i;
    const RE_MODEL_EFFORT_LABEL =
      /^(Gemini\b[\w .+-]*?|Claude\b[\w .+-]*?|GPT\b[\w .+-]*?)\s+(?:\((Extra\s+High|Minimal|Low|Medium|High|Extra|XHigh|Max)\)|(Extra\s+High|Minimal|Low|Medium|High|Extra|XHigh|Max))$/i;
    const RE_YOUR_PLAN = /^Your plan:\s*([^\r\n]{1,80})$/i;
    const RE_BG_TASKS_COUNT = /^(\d+)\s+background\s+tasks?$/i;
    const RE_WAITING_ON_YOU_COUNT = /^(\d+)\s+waiting\s+on\s+you$/i;
    const RE_ALLOW_PLUGIN_TO = /^Allow (this plugin|the [^\r\n?]{1,80} plugin) to ([^\r\n?]{1,140})\?$/;
    const RE_DISMISS_COLON = /^Dismiss(ed)?:\s*(.+)$/;
    const RE_REVOKE_COLON = /^Revoke(\s+all)?:\s*(.+)$/;
    const RE_RESOLVED_QUOTED = /^Resolved\s+["\u201c](.+)["\u201d]$/;
    const RE_ARIA_PLUGIN_THEME_APPLY = /^(Applied|Apply)\s+([^\r\n]{1,80})$/;
    const RE_ARIA_RETRY_SIGNIN = /^Retry loading sign-in for\s+(.+)$/i;
    const RE_SEARCH_MARKETPLACE = /^Search for "(.+)" in the Marketplace$/;
    const RE_NO_PLUGINS_FOUND = /^No plugins found for "(.+)"\.$/;
    const RE_NO_APPS_FOUND = /^No apps found for "(.+)"\.$/;
    const RE_TOOLS_SIGNIN_MORE = /^(\d+)\s+tools?\s*·\s*sign in for more$/i;
    const RE_NEEDS_SIGNIN_BEFORE_USE = /^(.+?)\s+needs you to sign in before it can be used\.$/;
    const RE_SIGNIN_TO = /^Sign in to\s+([^\r\n.?]{1,80}?)(?:\s+(remotely))?$/;
    const RE_TOOLS_ENABLED_STATE = /^(\d+)\s+tools?\s+(enabled|disabled)$/i;
    const RE_TOGGLE_TOOL_FOR = /^(Enable|Disable)\s+(.+?)\s+tool for\s+(.+)$/;
    const RE_MCP_REQUIRES_AUTH = /^MCP server\s+(.+?)\s+requires authentication\.?$/i;
    const RE_AUTH_CODE_FOR = /^Auth code for\s+(.+)$/;
    const RE_PX_SCROLL_DELTA = /^(-?\d+)px (horizontally|vertically)(?:,\s*(-?\d+)px (horizontally|vertically))?$/;
    const RE_ARIA_REMOVE_ITEM = /^Remove\s+(.+)$/;
    const RE_DURATION_LEFT = /^((?:\d+d(?:\s+\d+h)?(?:\s+\d+m)?(?:\s+\d+s)?|\d+h(?:\s+\d+m)?(?:\s+\d+s)?|\d+m(?:\s+\d+s)?|\d+s))\s+left$/i;
    const RE_MIC_BLOCKED_IN = /^Microphone blocked\.\s*Allow in\s+(.+?)\.?$/;
    const RE_MIC_ACCESS_DENIED = /^Microphone access for\s+(.+?)\s+was denied\.\s*Quit and reopen the app to be asked again\.$/;
    const RE_MIC_NOT_ALLOWED = /^Microphone access for\s+(.+?)\s+wasn['\u2019]t allowed\.$/;
    const RE_UPLOADING_FILE = /^Uploading\s+(.+?)(?:\u2026|\.\.\.)$/;
    const RE_UPLOAD_FAILED_FOR = /^Upload failed for\s+(.+)$/;
    const RE_RETRY_UPLOADING = /^Retry uploading\s+(.+)$/;
    const RE_AVAILABLE_AI_CREDITS = /^Available AI Credits:\s*([^\r\n]{1,40})$/i;
    const RE_EXITED_CODE_ONLY = /^Exited with code\s+(-?\d+)(\.)?$/i;
    const RE_SUMMARY_EXITED_CODE = /^([^\r\n]{1,220}?)\s*·\s*Exited with code\s+(-?\d+)$/;
    const RE_QUOTA_RESET_SWITCH =
      /^Your quota for\s+(.+?)\s+will reset on\s+(.+?)\.\s*Switch to another available model to continue\.?$/i;
    const RE_QUOTA_REACHED_SWITCH =
      /^Your quota for\s+(.+?)\s+has been reached\.\s*Switch to another available model to continue\.?$/i;
    const RE_NEED_CREDITS_MODEL =
      /^You need\s+(?:at least\s+(\d+)|more)\s+AI Credits to send messages\.\s*To continue using\s+(.+?)\s+now,\s*purchase more AI Credits\.(?:\s*Your plan's baseline quota will refresh on\s+(.+?)\.)?(?:\s*To continue using this model now,\s*enable AI Credit overages\.)?$/i;
    const RE_BASELINE_QUOTA_REFRESH = /^Your plan's baseline quota will refresh on\s+(.+?)\.?$/i;
    const RE_ARIA_BRANCH = /^Branch, current:\s*(.*)$/i;
    const RE_ARIA_PROJECT = /^Select project(?:, current)?:\s*(.*)$/i;
    const RE_ARIA_LOCATION = /^(?:Where the agent runs, current|Select location(?:, current)?):\s*(.*)$/i;
    const RE_ARIA_VERSION = /^Version\s+(\d+(?:\.\d+)+(?:-[0-9A-Za-z.-]+)?(?:\s*·\s*[^\r\n]{1,32})?)$/i;
    const RE_ARIA_MODEL = /^(?:Select model|Model(?:\s+selector)?)(?:,\s*current)?:\s*(.*)$/i;
    const RE_ARIA_PERM_SEL =
      /^(?:(?:Permission mode|Agent permissions preset)\s+selector(?:,\s*current)?|(?:Permission mode|Agent permissions preset),\s*current):\s*(.*)$/i;
    const RE_ARIA_PERM_FIXED =
      /^(?:Permission mode|Agent permissions preset):\s*(.+?)(?:\s*,\s*(.+?)|\s+\((cannot be changed[^)]*)\))?$/i;
    const RE_ARIA_TURN = /^(?:Conversation turn\s+(\d+)\s+by\s+(User|Agent|Assistant)|Turn\s+(\d+)\s+of\s+(\d+))$/i;
    const RE_ARIA_GOTO_TURN = /^Go to turn\s+(\d+)\s+of\s+(\d+)$/i;
    const RE_ARIA_LOAD_OLDER = /^(?:Load\s+(\d+)\s+older\s+turns?.*|(Load|No more) older messages,\s*showing\s+(\d+)\s+of\s+(\d+))$/i;
    const RE_EFFORT_SUFFIX =
      /^(.*?)\s*(?:\((Extra\s+High|Minimal|Low|Medium|High|Extra|XHigh|Max)(?:\s+thinking)?\)|\b(Extra\s+High|Minimal|Low|Medium|High|Extra|XHigh|Max))(?:\s*·\s*(.+))?\s*$/i;
    const EFFORT_MAP = { minimal: '最低', low: '低', medium: '中', high: '高', extra: '超高', 'extra high': '超高', xhigh: '超高', max: '最高' };
    const RE_EFFORT_CTX_SUFFIX = /^(Extra\s+High|Minimal|Low|Medium|High|Extra|XHigh|Max)\s*·\s*(\d+[kKmM])$/i;
    const MONTH_FULL_MAP = {
      january: 1,
      february: 2,
      march: 3,
      april: 4,
      may: 5,
      june: 6,
      july: 7,
      august: 8,
      september: 9,
      october: 10,
      november: 11,
      december: 12
    };

    function formatEnglishDateZh(dateStr) {
      const s = String(dateStr || '').trim().replace(/\.$/, '');
      const m = s.match(/^([A-Za-z]+)\s+(\d{1,2})(?:,\s*(\d{4}))?$/);
      if (m) {
        const mon = MONTH_FULL_MAP[m[1].toLowerCase()] || MONTH_SHORT_MAP[m[1].slice(0, 3).toLowerCase()];
        if (mon) return (m[3] ? m[3] + ' 年 ' : '') + mon + ' 月 ' + m[2] + ' 日';
      }
      return s + ' ';
    }

    function formatCompactDurationZh(str) {
      const s = String(str || '').trim();
      if (/^<\s*\d+\s*[smhd]$/i.test(s)) return '不到 ' + formatCompactDurationZh(s.slice(1));
      return s
        .replace(/(\d+)\s*d\b/gi, '$1 天')
        .replace(/(\d+)\s*h\b/gi, '$1 小时')
        .replace(/(\d+)\s*m\b/gi, '$1 分钟')
        .replace(/(\d+)\s*s\b/gi, '$1 秒')
        .replace(/\s+/g, ' ')
        .trim();
    }

    function formatUpdatedAtZh(datePart, timePart) {
      if (!datePart) return '更新于 ' + timePart.trim();
      const mEnDate = datePart.trim().match(/^([A-Za-z]{3})\s+(\d{1,2})$/);
      if (mEnDate) {
        const mNum = MONTH_SHORT_MAP[mEnDate[1].toLowerCase()];
        if (mNum) {
          return '更新于 ' + mNum + '月' + mEnDate[2] + '日 ' + timePart.trim();
        }
      }
      return '更新于 ' + datePart.trim() + ' ' + timePart.trim();
    }

    const FAST_EXCL_TAGS = new Set([
      'CODE',
      'PRE',
      'KBD',
      'SAMP',
      'TEXTAREA',
      'INPUT',
      'STYLE',
      'SCRIPT',
      'NOSCRIPT',
      'SVG'
    ]);

    function isExcludedElement(el, batchSafeSet) {
      if (!el || el.nodeType !== 1) return true;
      if (FAST_EXCL_TAGS.has(el.tagName)) return true;
      if (immutableTextExclCache.get(el) === true) return true;
      if (batchSafeSet && batchSafeSet.has(el)) return false;
      const excludedAncestor = el.closest(EXCLUDE_SELECTOR);
      if (excludedAncestor) {
        if (
          el.isConnected &&
          ((excludedAncestor.matches && excludedAncestor.matches(TEXT_IMMUTABLE_EXCLUDE_SELECTOR)) ||
            el.closest(TEXT_IMMUTABLE_EXCLUDE_SELECTOR))
        ) {
          immutableTextExclCache.set(el, true);
        }
        return true;
      }
      if (batchSafeSet) batchSafeSet.add(el);
      return false;
    }

    const MARKDOWN_UI_ATTR_SELECTOR =
      'button[aria-label], button[title], [role="region"][aria-label], span[aria-label^="Opens external link:"], span[data-ag-orig-aria-label^="Opens external link:"]';

    function isMarkdownChromeAttrTarget(el) {
      return !!(
        el &&
        el.nodeType === 1 &&
        el.matches &&
        el.matches(MARKDOWN_UI_ATTR_SELECTOR) &&
        el.closest('[data-markdown-root]') &&
        !el.closest(MARKDOWN_ATTR_EXCLUDE_SELECTOR)
      );
    }

    function canTranslateElementAttrs(el, batchSafeSet) {
      if (!el || el.nodeType !== 1) return false;
      if (isMarkdownChromeAttrTarget(el)) return true;
      if (isFormAttrTarget(el)) {
        if (immutableContainerExclCache.get(el) === true) return false;
        if (el.closest(CONTAINER_IMMUTABLE_EXCLUDE_SELECTOR)) {
          if (el.isConnected) immutableContainerExclCache.set(el, true);
          return false;
        }
        return FORM_ATTR_EXCLUDE_SELECTOR ? !el.closest(FORM_ATTR_EXCLUDE_SELECTOR) : true;
      }
      return !isExcludedElement(el, batchSafeSet);
    }

    function isInHeaderOrBreadcrumb(el) {
      return !!(el && el.closest && el.closest('header, [data-testid="breadcrumb-segment"]'));
    }

    const SUBAGENT_BUILTIN_LABEL_MAP = {
      subagent: '子 Agent',
      'browser subagent': '浏览器子 Agent',
      'browser task': '浏览器任务',
      'research subagent': '调研子 Agent',
      'swarm worker': '蜂群协作者'
    };

    function translateSubagentLabel(rawLabel) {
      const s = String(rawLabel || '').trim();
      if (!s) return s;
      const mapped = SUBAGENT_BUILTIN_LABEL_MAP[s.toLowerCase()];
      if (mapped) return mapped;
      if (RE_SWARM_WORKER_ROLE.test(s)) {
        return s.replace(RE_SWARM_WORKER_ROLE, (_, name, suffix) =>
          suffix ? '蜂群协作者 (' + name + ') (' + suffix + ')' : '蜂群协作者 (' + name + ')'
        );
      }
      return s;
    }

    function formatStepPlanChipZh(m) {
      let out = m[1] + ' 步';
      if (m[2]) out += ' · ' + m[2] + ' 失败';
      if (m[3]) out += ' · ' + m[3] + ' 跳过';
      if (m[4]) out += '。' + (/^hide$/i.test(m[4]) ? '隐藏计划' : '显示计划');
      return out;
    }

    function isUserEntityBreadcrumbText(el) {
      if (!el || !el.closest) return false;
      const seg = el.closest('[data-testid="breadcrumb-segment"]');
      if (!seg) return false;
      const rawAria = seg.getAttribute('data-ag-orig-aria-label') || seg.getAttribute('aria-label') || '';
      if (/^(?:Project|Conversation|项目|对话)[:：]/i.test(rawAria)) return true;
      const href = seg.getAttribute('href') || '';
      return href.startsWith('/c/') || href.startsWith('/p/');
    }

    const MENU_SCOPED_SHORT_WORDS = new Set(['file', 'zoom']);
    function isMenuScopedShortWordAllowed(word, el) {
      const core = String(word || '')
        .replace(/(?:\.{1,3}|\u2026|[:\uFF1A])+$/, '')
        .trim()
        .toLowerCase();
      if (!MENU_SCOPED_SHORT_WORDS.has(core)) return true;
      if (typeof boot !== 'undefined' && boot && Array.isArray(boot.i18nOverrideKeys)) {
        for (let i = 0; i < boot.i18nOverrideKeys.length; i++) {
          if (String(boot.i18nOverrideKeys[i] || '').trim().toLowerCase() === core) return true;
        }
      }
      if (IS_SWARM_PLUGIN_FRAME) return true;
      if (!el || !el.closest) return false;
      return Boolean(
        el.closest(
          'button, [role="button"], [role="menu"], [role="menuitem"], [role="menubar"], [role="toolbar"], [data-testid^="app-logo-menu"], [data-testid^="title-menu-bar"], .segmented, header, nav'
        )
      );
    }

    function computeTextTranslation(raw, contextEl, textNode = null) {
      if (!raw) return null;
      const trimmed = raw.trim();
      if (!trimmed) return null;
      if (isUserEntityBreadcrumbText(contextEl)) return null;

      // 0. 2.36.0 浮动输入框评论/附件徽章量词前缀 & 2.37.0 语音错误提示拆分子节点（严格容器作用域）
      if (
        raw.startsWith(' ') &&
        trimmed.length <= 12 &&
        contextEl &&
        contextEl.closest &&
        contextEl.closest('[data-testid="aux-pane-floating-composer-comment-badge"], [data-testid="aux-pane-floating-composer-attachment-badge"]')
      ) {
        if (trimmed === 'Comment' || trimmed === 'Comments') {
          return raw.replace(trimmed, '条评论');
        }
        if (trimmed === 'Attached') {
          return raw.replace(trimmed, '个附件');
        }
      }
      if (contextEl && contextEl.closest && contextEl.closest('[data-testid="voice-error-tip"]')) {
        if (trimmed === 'to use Voice.') {
          return raw.replace(trimmed, '以使用语音功能。');
        }
        if (trimmed === 'Microphone blocked. Allow in') {
          return raw.replace(trimmed, '麦克风已被拦截，请前往');
        }
      }
      if (contextEl && contextEl.closest && contextEl.closest('[data-testid="context-usage-panel"]')) {
        if (trimmed === 'Free') {
          return raw.replace(trimmed, '空闲');
        }
        if (trimmed === '% used') {
          return raw.replace(trimmed, '% 已用');
        }
        if (trimmed === 'of') {
          return raw.replace(trimmed, '/');
        }
        if (trimmed === 'tokens') {
          return raw.replace(trimmed, 'Token');
        }
      }

      // 1. 无原型静态词典 O(1) 精确匹配（附句尾句号自动回退；保留 JSX 显式前导/尾随空格，函数式 replace 防止 $&/$1 二次展开）
      const scopedShortOk = isMenuScopedShortWordAllowed(trimmed, contextEl);
      let replacement = scopedShortOk ? dictLookup(trimmed) : undefined;
      if (scopedShortOk && typeof replacement !== 'string' && trimmed.endsWith('.')) {
        const withoutDot = dictLookup(trimmed.slice(0, -1));
        if (typeof withoutDot === 'string') {
          replacement = withoutDot.endsWith('。') ? withoutDot : withoutDot + '。';
        }
      }
      if (typeof replacement === 'string') {
        if (raw === trimmed) return replacement;
        return raw.replace(trimmed, () => replacement);
      }

      // 2. 快速短路：不含任何英文字母直接跳过动态正则
      if (!RE_HAS_ALPHA.test(trimmed)) return null;

      // 3. 首字符 O(1) 分流动态正则匹配
      const c0 = trimmed.charCodeAt(0);
      if (c0 === 60) {
        // 以 '<' 开头（如 '<1% left'）
        if (RE_PCT_LEFT.test(trimmed)) return raw.replace(RE_PCT_LEFT, '$1% 剩余');
      } else if (c0 === 45) {
        // 以 '-' 开头（如 '-120px vertically'）
        const mNegPx = trimmed.match(RE_PX_SCROLL_DELTA);
        if (mNegPx) {
          const fmtAxis = (v, ax) => (ax === 'horizontally' ? '水平 ' : '垂直 ') + v + 'px';
          const res = mNegPx[3]
            ? fmtAxis(mNegPx[1], mNegPx[2]) + '，' + fmtAxis(mNegPx[3], mNegPx[4])
            : fmtAxis(mNegPx[1], mNegPx[2]);
          return raw.replace(trimmed, () => res);
        }
        return null;
      } else if (c0 >= 48 && c0 <= 57) {
        // 以数字 '0'-'9' 开头
        if (RE_PCT_LEFT.test(trimmed)) return raw.replace(RE_PCT_LEFT, '$1% 剩余');
        if (RE_ARIA_CONTEXT_PCT_USED.test(trimmed)) return raw.replace(RE_ARIA_CONTEXT_PCT_USED, '已使用 $1% 的上下文窗口');
        const mDurLeft = trimmed.match(RE_DURATION_LEFT);
        if (mDurLeft) {
          return raw.replace(trimmed, () => '剩余 ' + formatCompactDurationZh(mDurLeft[1]));
        }
        const mPx = trimmed.match(RE_PX_SCROLL_DELTA);
        if (mPx) {
          const fmtAxis = (v, ax) => (ax === 'horizontally' ? '水平 ' : '垂直 ') + v + 'px';
          const res = mPx[3] ? fmtAxis(mPx[1], mPx[2]) + '，' + fmtAxis(mPx[3], mPx[4]) : fmtAxis(mPx[1], mPx[2]);
          return raw.replace(trimmed, () => res);
        }
        if (RE_TOOLS_SIGNIN_MORE.test(trimmed)) return raw.replace(RE_TOOLS_SIGNIN_MORE, '$1 个工具 · 登录以解锁更多');
        const mToolsState = trimmed.match(RE_TOOLS_ENABLED_STATE);
        if (mToolsState) {
          return raw.replace(
            trimmed,
            () => (mToolsState[2].toLowerCase() === 'enabled' ? '已启用 ' : '已禁用 ') + mToolsState[1] + ' 个工具'
          );
        }
        const mWinComb = trimmed.match(RE_WINDOW_LIMIT_COMBINED);
        if (mWinComb) {
          const u = UNIT_MAP_SHORT[mWinComb[2].toLowerCase()] || mWinComb[2];
          return raw.replace(trimmed, () => mWinComb[1] + ' ' + u + '限额，' + formatCompactDurationZh(mWinComb[3]) + '后重置');
        }
        const mWin = trimmed.match(RE_WINDOW_LIMIT);
        if (mWin) {
          const u = UNIT_MAP_SHORT[mWin[2].toLowerCase()] || mWin[2];
          return raw.replace(trimmed, () => mWin[1] + ' ' + u + '限额');
        }
        const mRel = trimmed.match(RE_REL_TIME);
        if (mRel) {
          const unit = REL_UNIT_MAP[mRel[2].toLowerCase()] || mRel[2];
          return raw.replace(trimmed, () => mRel[1] + ' ' + unit + '前');
        }
        if (RE_UPDATES_COUNT.test(trimmed)) return raw.replace(RE_UPDATES_COUNT, '$1 条进展');
        if (RE_FILES_CHANGED.test(trimmed)) return raw.replace(RE_FILES_CHANGED, '$1 个文件变更');
        if (RE_TOOLS.test(trimmed)) return raw.replace(RE_TOOLS, '$1 个工具');
        if (RE_DEMOTED.test(trimmed)) return raw.replace(RE_DEMOTED, '$1 项已降级');
        if (RE_EXCLUDED.test(trimmed)) return raw.replace(RE_EXCLUDED, '$1 项已排除');
        if (RE_TOOLS_EXCLUDED.test(trimmed)) return raw.replace(RE_TOOLS_EXCLUDED, '$1 个工具已排除');
        if (RE_ACTIVE_CONVS.test(trimmed)) return raw.replace(RE_ACTIVE_CONVS, '$1 个进行中的对话');
        if (RE_ARCHIVED_CONVS.test(trimmed)) return raw.replace(RE_ARCHIVED_CONVS, '$1 个已归档对话');
        if (RE_PINNED_COUNT.test(trimmed)) return raw.replace(RE_PINNED_COUNT, '$1 个已固定标签页');
        if (RE_MODELS_SELECTED.test(trimmed)) return raw.replace(RE_MODELS_SELECTED, '已选择 $1 个模型');
        if (RE_BROWSER_STEPS.test(trimmed)) return raw.replace(RE_BROWSER_STEPS, '$1 个浏览器步骤');
        const mStepPlan = trimmed.match(RE_STEP_PLAN_CHIP);
        if (mStepPlan) {
          return raw.replace(trimmed, () => formatStepPlanChipZh(mStepPlan));
        }
        const mRunBlk = trimmed.match(RE_ITEMS_RUNNING_BLOCKED);
        if (mRunBlk) {
          const kindRaw = (mRunBlk[2] || '').toLowerCase();
          const stateZh = mRunBlk[3].toLowerCase() === 'blocked' ? '受阻' : '运行中';
          const unitZh =
            kindRaw === 'subagents/tasks'
              ? ' 个子 Agent/任务'
              : kindRaw.startsWith('subagent')
                ? ' 个子 Agent '
                : kindRaw.startsWith('task')
                  ? ' 个任务'
                  : ' 项';
          return raw.replace(trimmed, () => mRunBlk[1] + unitZh + stateZh);
        }
        if (RE_SUBAGENTS_COUNT.test(trimmed)) return raw.replace(RE_SUBAGENTS_COUNT, '$1 个子 Agent');
        if (RE_BG_TASKS_COUNT.test(trimmed)) return raw.replace(RE_BG_TASKS_COUNT, '$1 个后台任务');
        if (RE_WAITING_ON_YOU_COUNT.test(trimmed)) return raw.replace(RE_WAITING_ON_YOU_COUNT, '$1 项等待您处理');
        const mMediaAtt = trimmed.match(RE_MEDIA_ATTACHMENTS);
        if (mMediaAtt) {
          const mediaMap = { image: '图片', audio: '音频', video: '视频' };
          const mediaZh = mediaMap[mMediaAtt[2].toLowerCase()] || mMediaAtt[2];
          return raw.replace(trimmed, () => mMediaAtt[1] + ' 个' + mediaZh + '附件');
        }
        if (RE_ATTACHMENTS_COUNT.test(trimmed)) return raw.replace(RE_ATTACHMENTS_COUNT, '$1 个附件');
        if (RE_ATTACHED_COUNT.test(trimmed)) return raw.replace(RE_ATTACHED_COUNT, '$1 个附件');
        if (RE_IMAGES_COUNT.test(trimmed)) return raw.replace(RE_IMAGES_COUNT, '$1 张图片');
        if (RE_COMMENTS_COUNT.test(trimmed)) return raw.replace(RE_COMMENTS_COUNT, '$1 条评论');
        if (RE_SIDE_QUESTIONS_COUNT.test(trimmed)) return raw.replace(RE_SIDE_QUESTIONS_COUNT, '$1 个支线提问');
        if (RE_INSTALLED_COUNT.test(trimmed)) return raw.replace(RE_INSTALLED_COUNT, '已安装 $1 项');
        if (RE_ACCOUNTS_COUNT.test(trimmed)) return raw.replace(RE_ACCOUNTS_COUNT, '$1 个账号');
        if (RE_PROJECTS_COUNT.test(trimmed)) return raw.replace(RE_PROJECTS_COUNT, '$1 个项目');
        if (RE_CALLS_MB.test(trimmed)) return raw.replace(RE_CALLS_MB, '$1 次通话 · $2');
        if (RE_TASKS_DONE.test(trimmed)) return raw.replace(RE_TASKS_DONE, '已完成 $1 / $2 项任务');
        if (RE_POSTS_COUNT.test(trimmed)) return raw.replace(RE_POSTS_COUNT, '$1 条发言');
        if (RE_MEMBERS_COUNT.test(trimmed)) return raw.replace(RE_MEMBERS_COUNT, '$1 名成员');
        if (RE_MCP_FAILED_START.test(trimmed)) return raw.replace(RE_MCP_FAILED_START, '$1 个 MCP 服务器启动失败');
        if (IS_SWARM_PLUGIN_FRAME) {
          if (RE_SWARM_N_OF_M_DONE.test(trimmed)) return raw.replace(RE_SWARM_N_OF_M_DONE, '已完成 $1 / $2');
          if (RE_SWARM_N_WAITING_ON.test(trimmed)) return raw.replace(RE_SWARM_N_WAITING_ON, '$1 项等待 $2');
          if (RE_SWARM_N_STUCK.test(trimmed)) return raw.replace(RE_SWARM_N_STUCK, '$1 项受阻');
          if (RE_SWARM_N_NEEDS_YOU.test(trimmed)) return raw.replace(RE_SWARM_N_NEEDS_YOU, '$1 项需要您处理');
          if (RE_SWARM_N_THREADS_OPEN.test(trimmed)) return raw.replace(RE_SWARM_N_THREADS_OPEN, '$1 个任务组未完成');
          if (RE_SWARM_N_ACTIVE.test(trimmed)) return raw.replace(RE_SWARM_N_ACTIVE, '$1 项活跃');
          if (contextEl && contextEl.closest && contextEl.closest('.o2-progt') && RE_SWARM_NUM_OF_NUM.test(trimmed)) {
            return raw.replace(RE_SWARM_NUM_OF_NUM, '$1 / $2');
          }
        }
        return null;
      }
      if (c0 === 43) {
        // 以 '+' 开头
        if (RE_PLUS_ATTACHMENTS.test(trimmed)) return raw.replace(RE_PLUS_ATTACHMENTS, '+$1 个附件');
        const mPlusMore = trimmed.match(RE_PLUS_MORE);
        if (mPlusMore) {
          return raw.replace(trimmed, () => (mPlusMore[2] ? '+' + mPlusMore[1] + ' 更多（显示全部）' : '+' + mPlusMore[1] + ' 更多'));
        }
        return null;
      }

      const firstUpper = trimmed[0].toUpperCase();
      if (IS_SWARM_PLUGIN_FRAME) {
        if (firstUpper === 'W' && RE_SWARM_WAITING_ON.test(trimmed)) {
          return raw.replace(RE_SWARM_WAITING_ON, (_, target) => /^\d+$/.test(target) ? '等待 ' + target + ' 方响应' : '等待 ' + target);
        }
        if (firstUpper === 'L') {
          const mSeen = trimmed.match(RE_SWARM_LAST_SEEN);
          if (mSeen) {
            const u = UNIT_MAP_SHORT[mSeen[2].toLowerCase()] || mSeen[2];
            return raw.replace(trimmed, () => '上次活跃 ' + mSeen[1] + ' ' + u + '前');
          }
        }
        if (firstUpper === 'N' && RE_SWARM_NOW_FRAC.test(trimmed)) {
          return raw.replace(RE_SWARM_NOW_FRAC, '当前 · $1 / $2');
        }
        if (firstUpper === 'R') {
          const mRead = trimmed.match(RE_SWARM_READ_SEQ);
          if (mRead) {
            const updPart = mRead[2] ? ' · 更新于 ' + (computeTextTranslation(mRead[2].trim(), contextEl) || mRead[2].trim()) : '';
            return raw.replace(trimmed, () => '已读 #' + mRead[1] + updPart);
          }
        }
        if (firstUpper === 'P') {
          const mPaused = trimmed.match(RE_SWARM_PAUSED_REASON);
          if (mPaused) {
            return raw.replace(trimmed, () => '已暂停：' + (mPaused[1].toLowerCase() === 'quota' ? '配额耗尽' : '错误'));
          }
        }
        if (firstUpper === 'O') {
          const mOverDur = trimmed.match(RE_SWARM_OVER_DUR);
          if (mOverDur) {
            return raw.replace(trimmed, () => '历时 ' + formatCompactDurationZh(mOverDur[1]));
          }
          const mOvNotes = trimmed.match(RE_SWARM_OV_NOTES);
          if (mOvNotes) {
            const rRaw = mOvNotes[1] ? mOvNotes[1].trim() : '';
            const rZh = rRaw ? dictLookup(rRaw) || rRaw : '';
            return raw.replace(trimmed, () => '概览 · 来自纪要员记录' + (rZh ? ' · ' + rZh : ''));
          }
        }
        if (firstUpper === 'C' && RE_SWARM_HIVE_COORD_DONE.test(trimmed)) {
          return raw.replace(RE_SWARM_HIVE_COORD_DONE, '协调器 · 已完成 $1 / $2');
        }
        const mHiveGrp = trimmed.match(RE_SWARM_HIVE_GROUP_TIP);
        if (mHiveGrp) {
          const stZh = dictLookup(mHiveGrp[1]) || mHiveGrp[1];
          return raw.replace(trimmed, () => stZh + ' · ' + mHiveGrp[2] + ' · ' + mHiveGrp[3]);
        }
        if (firstUpper === 'F' && contextEl && contextEl.tagName === 'OPTION' && RE_SWARM_FROM_OPT.test(trimmed)) {
          return raw.replace(RE_SWARM_FROM_OPT, '来自 $1');
        }
        if (firstUpper === 'T' && contextEl && contextEl.tagName === 'OPTION' && RE_SWARM_TO_OPT.test(trimmed)) {
          return raw.replace(RE_SWARM_TO_OPT, '发给 $1');
        }
        if (trimmed.endsWith('(you)') && RE_SWARM_YOU_SUFFIX.test(trimmed)) {
          return raw.replace(RE_SWARM_YOU_SUFFIX, '$1（您）');
        }
      }
      if (c0 === 40) {
        if (RE_PAREN_SUBAGENTS.test(trimmed)) {
          return raw.replace(RE_PAREN_SUBAGENTS, '（$1 个子 Agent）');
        }
      }
      if (
        (raw === ' subagent' || raw === 's') &&
        contextEl &&
        contextEl.closest &&
        contextEl.closest('[data-testid="subagent-node"]')
      ) {
        if (raw === ' subagent') return ' 个子 Agent';
        if (raw === 's') {
          if (textNode && textNode.previousSibling && textNode.previousSibling.nodeType === 3) {
            const prevNode = textNode.previousSibling;
            const prevOrig = (origTextMap.get(prevNode)?.origRaw || prevNode.nodeValue || '').trim();
            const prevCur = (prevNode.nodeValue || '').trim();
            if (/^subagent$/i.test(prevOrig) || /个子 Agent$/.test(prevCur)) return '';
          } else if (/\(\d+\s*(?:subagent|个子 Agent)s?\)/i.test(contextEl.textContent || '')) {
            return '';
          }
        }
      }
      if (firstUpper === 'S') {
        if (RE_SWARM_WORKER_ROLE.test(trimmed)) {
          return raw.replace(RE_SWARM_WORKER_ROLE, (_, name, suffix) =>
            suffix ? '蜂群协作者 (' + name + ') (' + suffix + ')' : '蜂群协作者 (' + name + ')'
          );
        }
        if (RE_SEE_ALL.test(trimmed)) return raw.replace(RE_SEE_ALL, '查看全部 ($1)');
        if (RE_SEE_N_MORE.test(trimmed)) return raw.replace(RE_SEE_N_MORE, '查看其余 $1 项');
        const mSeeIn = trimmed.match(RE_SEE_MORE_IN);
        if (mSeeIn) {
          const verbZh = mSeeIn[1].toLowerCase() === 'more' ? '查看更多' : '收起更多';
          const catRaw = mSeeIn[2].trim();
          const catZh = dictLookup(catRaw) || catRaw;
          return raw.replace(trimmed, () => verbZh + '（' + catZh + '）');
        }
        if (RE_SHOW_BREAKDOWNS.test(trimmed)) return raw.replace(RE_SHOW_BREAKDOWNS, '展开明细 ($1 项)');
        if (RE_SHOW_MORE_SUBAGENTS.test(trimmed)) return raw.replace(RE_SHOW_MORE_SUBAGENTS, '显示另外 $1 个子 Agent');
        const mShowMore = trimmed.match(RE_SHOW_N_MORE);
        if (mShowMore) {
          return raw.replace(trimmed, () =>
            mShowMore[2] ? '再显示 ' + mShowMore[1] + ' 项（剩余 ' + mShowMore[2] + ' 项）' : '再显示 ' + mShowMore[1] + ' 项'
          );
        }
        if (RE_SHOW_MORE_PAREN.test(trimmed)) return raw.replace(RE_SHOW_MORE_PAREN, '展开更多 ($1)');
        if (RE_SHOW_EARLIER_STEPS.test(trimmed)) return raw.replace(RE_SHOW_EARLIER_STEPS, '展开前 $1 个步骤');
        if (RE_SORT_FILTER_ACTIVE.test(trimmed)) return raw.replace(RE_SORT_FILTER_ACTIVE, '排序与筛选对话（已启用 $1 项）');
        if (RE_STILL_THINKING_SEC.test(trimmed)) return raw.replace(RE_STILL_THINKING_SEC, '仍在思考（$1 秒）');
        if (RE_SIDE_QUESTION_TITLE.test(trimmed)) return raw.replace(RE_SIDE_QUESTION_TITLE, (_, q) => '支线提问：' + q);
        if (RE_SEARCH_GOOGLE.test(trimmed)) return raw.replace(RE_SEARCH_GOOGLE, (_, q) => '使用 Google 搜索“' + q + '”');
        const mSearchMp = trimmed.match(RE_SEARCH_MARKETPLACE);
        if (mSearchMp) return raw.replace(trimmed, () => '在插件市场中搜索“' + mSearchMp[1] + '”');
        const mSignInTo = trimmed.match(RE_SIGNIN_TO);
        if (mSignInTo) {
          return raw.replace(
            trimmed,
            () => (mSignInTo[2] ? '远程登录 ' : '登录 ') + mSignInTo[1].trim()
          );
        }
        if (!isInHeaderOrBreadcrumb(contextEl)) {
          const mSearch = trimmed.match(RE_EPHEMERAL_ACTIVE);
          if (mSearch) {
            const noun = EPHEMERAL_NOUN_MAP[mSearch[2].toLowerCase()];
            const out = noun ? joinZhVerbNoun(EPHEMERAL_VERB_MAP[mSearch[1]], noun) : EPHEMERAL_VERB_MAP[mSearch[1]] + ' ' + mSearch[2];
            return raw.replace(trimmed, () => out);
          }
        }
      } else if (firstUpper === 'P') {
        if (RE_PERM_DELETE.test(trimmed)) {
          return raw.replace(RE_PERM_DELETE, (_, target, cnt) => '永久删除 ' + target + ' 及 ' + cnt + ' 个进行中的对话。');
        }
      } else if (firstUpper === 'W' || firstUpper === 'M') {
        const mNamed = trimmed.match(RE_NAMED_LIMIT_RESETS);
        if (mNamed) {
          const pZh = NAMED_PERIOD_MAP[mNamed[1].toLowerCase()] || mNamed[1];
          return raw.replace(trimmed, () => pZh + '限额，' + formatCompactDurationZh(mNamed[2]) + '后重置');
        }
        if (firstUpper === 'W') {
          if (RE_WORKED_FOR_UPDATES.test(trimmed)) {
            return raw.replace(RE_WORKED_FOR_UPDATES, (_, dur, cnt) => '已工作 ' + formatCompactDurationZh(dur) + ' · ' + cnt + ' 条进展');
          }
          if (RE_WORKED_FOR.test(trimmed)) return raw.replace(RE_WORKED_FOR, (_, dur) => '已工作 ' + formatCompactDurationZh(dur));
          if (RE_WAITING_CMD_SEC.test(trimmed)) {
            return raw.replace(RE_WAITING_CMD_SEC, '正在等待命令完成（最多 $1 秒）');
          }
          const mWel = trimmed.match(RE_HOME_WELCOME_NAME);
          if (mWel) {
            return raw.replace(trimmed, () => '欢迎回来，' + mWel[1].trim() + '。我们从哪里继续？');
          }
          const mWorkLocal = trimmed.match(RE_WORK_LOCALLY_ON);
          if (mWorkLocal) {
            return raw.replace(trimmed, () => '在本地 ' + mWorkLocal[1].trim() + ' 中工作');
          }
          const mWorkFrom = trimmed.match(RE_WORKTREE_FROM);
          if (mWorkFrom) {
            return raw.replace(
              trimmed,
              () =>
                mWorkFrom[2]
                  ? '从 ' + mWorkFrom[1].trim() + ' 创建 Worktree，并复用 ' + mWorkFrom[2].trim()
                  : '从 ' + mWorkFrom[1].trim() + ' 创建 Worktree'
            );
          }
          const mWorkIn = trimmed.match(RE_WORK_IN_TARGET);
          if (mWorkIn) {
            return raw.replace(trimmed, () => '在 ' + mWorkIn[1].trim() + ' 中工作');
          }
        } else {
          if (RE_MARKED_READ.test(trimmed)) {
            return raw.replace(RE_MARKED_READ, '已将 $1 个对话标为已读');
          }
          const mMcpAuth = trimmed.match(RE_MCP_REQUIRES_AUTH);
          if (mMcpAuth) {
            return raw.replace(trimmed, () => 'MCP 服务器 ' + mMcpAuth[1].trim() + ' 需要身份验证');
          }
          const mMicBlocked = trimmed.match(RE_MIC_BLOCKED_IN);
          if (mMicBlocked) {
            const target = mMicBlocked[1].trim();
            return raw.replace(trimmed, () => '麦克风已被拦截，请在 ' + (dictLookup(target) || target) + ' 中允许。');
          }
          const mMicDenied = trimmed.match(RE_MIC_ACCESS_DENIED);
          if (mMicDenied) {
            return raw.replace(
              trimmed,
              () => mMicDenied[1].trim() + ' 的麦克风权限被拒绝，退出并重新打开应用后会再次询问。'
            );
          }
          const mMicNotAllowed = trimmed.match(RE_MIC_NOT_ALLOWED);
          if (mMicNotAllowed) {
            return raw.replace(trimmed, () => mMicNotAllowed[1].trim() + ' 未获得麦克风权限。');
          }
        }
      } else if (firstUpper === 'T') {
        const mTodayTime = trimmed.match(RE_TODAY_YESTERDAY_TIME);
        if (mTodayTime) {
          return raw.replace(trimmed, () => '今天 ' + mTodayTime[2]);
        }
        if (RE_THOUGHT_FOR.test(trimmed)) return raw.replace(RE_THOUGHT_FOR, (_, dur) => '已思考 ' + formatCompactDurationZh(dur));
        if (RE_THINKING_FOR.test(trimmed)) return raw.replace(RE_THINKING_FOR, (_, dur) => '思考中，已用时 ' + formatCompactDurationZh(dur));
        if (RE_DELETE_RECORDINGS_CONFIRM.test(trimmed)) {
          return raw.replace(
            RE_DELETE_RECORDINGS_CONFIRM,
            '这将从您的设备中删除 $1 条通话录音（$2），此操作无法撤销。'
          );
        }
      } else if (firstUpper === 'E' || firstUpper === 'R' || firstUpper === 'L') {
        if (firstUpper === 'E') {
          const mExitOnly = trimmed.match(RE_EXITED_CODE_ONLY);
          if (mExitOnly) {
            return raw.replace(trimmed, () => '已退出，退出码 ' + mExitOnly[1] + (mExitOnly[2] ? '。' : ''));
          }
          const mToggleToolE = trimmed.match(RE_TOGGLE_TOOL_FOR);
          if (mToggleToolE) {
            return raw.replace(
              trimmed,
              () => '为 ' + mToggleToolE[3].trim() + ' 启用 ' + mToggleToolE[2].trim() + ' 工具'
            );
          }
        }
        if (firstUpper === 'R') {
          if (RE_RESUME_COMMENT_DRAFTS.test(trimmed)) {
            return raw.replace(RE_RESUME_COMMENT_DRAFTS, '恢复 $1 条评论草稿');
          }
          const mRetryUp = trimmed.match(RE_RETRY_UPLOADING);
          if (mRetryUp) {
            return raw.replace(trimmed, () => '重新上传 ' + mRetryUp[1].trim());
          }
          const mResets = trimmed.match(RE_RESETS_IN);
          if (mResets) {
            return raw.replace(trimmed, () => formatCompactDurationZh(mResets[1]) + '后重置');
          }
          const mRevoke = trimmed.match(RE_REVOKE_COLON);
          if (mRevoke) {
            return raw.replace(trimmed, () => (mRevoke[1] ? '全部撤销：' : '撤销：') + mRevoke[2].trim());
          }
          const mResQuoted = trimmed.match(RE_RESOLVED_QUOTED);
          if (mResQuoted) {
            return raw.replace(trimmed, () => '已标为已处理“' + mResQuoted[1].trim() + '”');
          }
        }
        if (RE_EPHEMERAL_SUMMARY.test(trimmed)) {
          const translatedSummary = trimmed
            .split(/,\s*/)
            .map((part) => translateEphemeralClause(part))
            .join('、');
          return raw.replace(trimmed, () => translatedSummary);
        }
        const inHdr = isInHeaderOrBreadcrumb(contextEl);
        if (!inHdr) {
          const mActive = trimmed.match(RE_EPHEMERAL_ACTIVE);
          if (mActive) {
            const noun = EPHEMERAL_NOUN_MAP[mActive[2].toLowerCase()];
            const out = noun ? joinZhVerbNoun(EPHEMERAL_VERB_MAP[mActive[1]], noun) : EPHEMERAL_VERB_MAP[mActive[1]] + ' ' + mActive[2];
            return raw.replace(trimmed, () => out);
          }
        }
        if (firstUpper === 'R') {
          if (RE_RUNNING_FOR.test(trimmed)) {
            return raw.replace(RE_RUNNING_FOR, (_, dur) => '运行中，已用时 ' + formatCompactDurationZh(dur));
          }
          if (!inHdr && RE_RUNNING_CMD.test(trimmed)) {
            return raw.replace(RE_RUNNING_CMD, (_, cmd) => '正在运行 ' + cmd);
          }
        }
      } else if (firstUpper === 'D') {
        const mNamedD = trimmed.match(RE_NAMED_LIMIT_RESETS);
        if (mNamedD) {
          const pZh = NAMED_PERIOD_MAP[mNamedD[1].toLowerCase()] || mNamedD[1];
          return raw.replace(trimmed, () => pZh + '限额，' + formatCompactDurationZh(mNamedD[2]) + '后重置');
        }
        if (RE_DELETED_RECORDINGS.test(trimmed)) {
          return raw.replace(RE_DELETED_RECORDINGS, '已删除 $1 条录音 ($2)');
        }
        const mDismiss = trimmed.match(RE_DISMISS_COLON);
        if (mDismiss) {
          return raw.replace(trimmed, () => (mDismiss[1] ? '已忽略：' : '忽略：') + mDismiss[2].trim());
        }
        const mToggleToolD = trimmed.match(RE_TOGGLE_TOOL_FOR);
        if (mToggleToolD) {
          return raw.replace(
            trimmed,
            () => '为 ' + mToggleToolD[3].trim() + ' 禁用 ' + mToggleToolD[2].trim() + ' 工具'
          );
        }
      } else if (firstUpper === 'U') {
        if (RE_USING_BROWSER_SEC.test(trimmed)) {
          return raw.replace(RE_USING_BROWSER_SEC, '正在操作浏览器（$1 秒）');
        }
        const mUpFile = trimmed.match(RE_UPLOADING_FILE);
        if (mUpFile) {
          return raw.replace(trimmed, () => '正在上传 ' + mUpFile[1].trim() + '…');
        }
        const mUpFail = trimmed.match(RE_UPLOAD_FAILED_FOR);
        if (mUpFail) {
          return raw.replace(trimmed, () => mUpFail[1].trim() + ' 上传失败');
        }
        if (RE_UP_NEXT_COUNT.test(trimmed)) {
          return raw.replace(RE_UP_NEXT_COUNT, '接下来 · $1');
        }
        const mLocalClone = trimmed.match(RE_USES_LOCAL_CLONE);
        if (mLocalClone) {
          return raw.replace(trimmed, () => '使用本地克隆：' + mLocalClone[1].trim());
        }
        const mUpd = trimmed.match(RE_UPDATED_AT);
        if (mUpd) {
          return raw.replace(trimmed, () => formatUpdatedAtZh(mUpd[1], mUpd[2]));
        }
      } else if (firstUpper === 'V') {
        if (RE_VIEW_SIDE_QUESTIONS.test(trimmed)) {
          return raw.replace(RE_VIEW_SIDE_QUESTIONS, '查看 $1 个支线提问');
        }
        const mVer = trimmed.match(RE_ARIA_VERSION);
        if (mVer) {
          return raw.replace(trimmed, () => '版本 ' + mVer[1].trim());
        }
      } else if (firstUpper === 'Z') {
        if (RE_ZIPPING_FOLDER.test(trimmed)) {
          return raw.replace(RE_ZIPPING_FOLDER, (_, folder) => '正在打包 ' + folder + '…');
        }
      } else if (firstUpper === 'N') {
        if (trimmed === 'New' || trimmed === 'NEW') {
          const btn = contextEl && contextEl.closest && contextEl.closest('button');
          const isActionBtn = !!(
            btn &&
            !btn.hasAttribute('data-model-label') &&
            !(contextEl && contextEl.closest && contextEl.closest('[data-testid*="model-selector"]')) &&
            (btn.textContent || '').replace(/\badd\b|\+/gi, '').trim() === trimmed
          );
          return raw.replace(trimmed, () => (isActionBtn ? '新建' : '新'));
        }
        const mNoPlug = trimmed.match(RE_NO_PLUGINS_FOUND);
        if (mNoPlug) return raw.replace(trimmed, () => '未找到与“' + mNoPlug[1] + '”相关的插件。');
        const mNoApp = trimmed.match(RE_NO_APPS_FOUND);
        if (mNoApp) return raw.replace(trimmed, () => '未找到与“' + mNoApp[1] + '”相关的应用。');
      } else if (firstUpper === 'O') {
        if (RE_ORCHESTRATOR_MODEL.test(trimmed)) {
          return raw.replace(RE_ORCHESTRATOR_MODEL, '编排器 ($1)');
        }
        const mOpenSub = trimmed.match(RE_OPEN_SUBAGENT);
        if (mOpenSub) {
          const innerZh = translateSubagentLabel(mOpenSub[1]);
          return raw.replace(trimmed, () => '打开子 Agent：' + innerZh);
        }
        if (
          contextEl &&
          contextEl.closest &&
          contextEl.closest('[data-testid="subagent-permission-source"]') &&
          /^Open\s+(.+)$/i.test(trimmed)
        ) {
          const inner = trimmed.replace(/^Open\s+/i, '').trim();
          const innerZh = translateSubagentLabel(inner);
          return raw.replace(trimmed, () => '打开 ' + innerZh);
        }
      } else if (firstUpper === 'I') {
        const mInvSub = trimmed.match(RE_INVOKED_SUBAGENT);
        if (mInvSub) {
          const innerZh = translateSubagentLabel(mInvSub[1]);
          return raw.replace(trimmed, () => '已调用子 Agent：' + innerZh);
        }
      } else if (firstUpper === 'B') {
        const mBrTask = trimmed.match(RE_BROWSER_TASK);
        if (mBrTask) {
          return raw.replace(trimmed, () => '浏览器任务：' + mBrTask[1].trim());
        }
      } else if (firstUpper === 'C') {
        if (
          trimmed === 'Comment' &&
          contextEl?.closest?.(
            'button, [role="button"], [role="menuitem"], [data-testid="aux-pane-floating-composer-comment-badge"], .agy-selection-pill, .selection-popup, .inline-pill:not([data-uri^="file:"]):not([data-uri^="vscode-"])'
          )
        ) {
          return raw.replace(trimmed, () => '评论');
        }
        if (
          contextEl &&
          contextEl.closest &&
          contextEl.closest('[data-testid="ssh-machine-switcher-status"]') &&
          RE_CONNECTED_TO_HOST.test(trimmed)
        ) {
          return raw.replace(RE_CONNECTED_TO_HOST, '已连接到 $1');
        }
        const mCtxFullText = trimmed.match(RE_ARIA_CONTEXT_FULL);
        if (mCtxFullText) {
          return raw.replace(
            trimmed,
            () =>
              '上下文窗口已占用' +
              (mCtxFullText[1] ? '约 ' : ' ') +
              mCtxFullText[2] +
              '%' +
              (mCtxFullText[3] ? '（自上次回复后已压缩）' : '')
          );
        }
      } else if (firstUpper === 'Q') {
        if (
          trimmed === 'Quote' &&
          contextEl?.closest?.(
            'button, [role="button"], [role="menuitem"], .agy-selection-pill, .selection-popup, .inline-pill:not([data-uri^="file:"]):not([data-uri^="vscode-"])'
          )
        ) {
          return raw.replace(trimmed, () => '引用');
        }
      } else if (firstUpper === 'Y') {
        const mYestTime = trimmed.match(RE_TODAY_YESTERDAY_TIME);
        if (mYestTime) {
          return raw.replace(trimmed, () => '昨天 ' + mYestTime[2]);
        }
        const mYourPlan = trimmed.match(RE_YOUR_PLAN);
        if (mYourPlan) {
          return raw.replace(trimmed, () => '当前套餐：' + mYourPlan[1].trim());
        }
        const mUsed = trimmed.match(RE_USED_LIMIT);
        if (mUsed) {
          const degreeMap = { some: '部分', all: '全部', most: '大部分' };
          const typeMap = { weekly: '每周', '5-hour': '5 小时', 'five-hour': '5 小时', daily: '每日' };
          const degree = degreeMap[mUsed[1].toLowerCase()] || mUsed[1];
          const type = typeMap[mUsed[2].toLowerCase()] || mUsed[2];
          const timeStr = mUsed[3]
            .replace(/\.$/, '')
            .replace(/less than a minute/gi, '不到 1 分钟')
            .replace(/(\d+)\s*(?:days?|d)\b/gi, '$1 天')
            .replace(/(\d+)\s*(?:hours?|hrs?|h)\b/gi, '$1 小时')
            .replace(/(\d+)\s*(?:minutes?|mins?|m)\b/gi, '$1 分钟')
            .replace(/(\d+)\s*(?:seconds?|secs?|s)\b/gi, '$1 秒')
            .replace(/,\s*/g, ' ')
            .trim();
          return '您已消耗' + degree + type + '额度，将在 ' + timeStr + ' 后完全重置。';
        }
        const mNotUsed = trimmed.match(RE_NOT_USED_LIMIT);
        if (mNotUsed) {
          const typeMap = { weekly: '每周', '5-hour': '5 小时', 'five-hour': '5 小时', daily: '每日' };
          const type = typeMap[mNotUsed[1].toLowerCase()] || mNotUsed[1];
          return '您尚未消耗任何' + type + '额度。';
        }
        if (RE_QUOTA_RESET_SWITCH.test(trimmed)) {
          return raw.replace(
            RE_QUOTA_RESET_SWITCH,
            (_, m, dt) =>
              '您的 ' +
              (dictLookup(m.trim()) || computeTextTranslation(m.trim(), contextEl) || m.trim()) +
              ' 配额将于 ' +
              dt +
              ' 重置，请切换到其他可用模型继续。'
          );
        }
        if (RE_QUOTA_REACHED_SWITCH.test(trimmed)) {
          return raw.replace(
            RE_QUOTA_REACHED_SWITCH,
            (_, m) =>
              '您的 ' +
              (dictLookup(m.trim()) || computeTextTranslation(m.trim(), contextEl) || m.trim()) +
              ' 配额已用尽，请切换到其他可用模型继续。'
          );
        }
        const mNeedCred = trimmed.match(RE_NEED_CREDITS_MODEL);
        if (mNeedCred) {
          const amtPart = mNeedCred[1] ? '至少 ' + mNeedCred[1] + ' 点' : '更多';
          const modName =
            mNeedCred[2].trim() === 'this model'
              ? '该模型'
              : dictLookup(mNeedCred[2].trim()) || computeTextTranslation(mNeedCred[2].trim(), contextEl) || mNeedCred[2].trim();
          let out = '发送消息需要' + amtPart + ' AI 点数。若需立即继续使用 ' + modName + '，请购买更多 AI 点数。';
          if (mNeedCred[3]) out += ' 您套餐的基础配额将于 ' + mNeedCred[3] + ' 刷新。';
          if (/enable AI Credit overages/i.test(trimmed)) out += ' 若需立即继续使用该模型，请开启 AI 点数超额使用。';
          return out;
        }
        if (RE_BASELINE_QUOTA_REFRESH.test(trimmed)) {
          return raw.replace(RE_BASELINE_QUOTA_REFRESH, '您套餐的基础配额将于 $1 刷新。');
        }
      } else if (firstUpper === 'H') {
        const mHey = trimmed.match(RE_HOME_HEY_NAME);
        if (mHey) {
          return raw.replace(trimmed, () => '嗨，' + mHey[1].trim() + '，今天想做点什么？');
        }
      } else if (firstUpper === 'G') {
        const mGood = trimmed.match(RE_HOME_GOOD_SEE_NAME);
        if (mGood) {
          return raw.replace(trimmed, () => '很高兴见到你，' + mGood[1].trim() + '。接下来做什么？');
        }
      } else if (firstUpper === 'A') {
        if (
          trimmed === 'Attached' &&
          contextEl?.closest?.('[data-testid="aux-pane-floating-composer-attachment-badge"]')
        ) {
          return raw.replace(trimmed, () => '个附件');
        }
        const mAvailCred = trimmed.match(RE_AVAILABLE_AI_CREDITS);
        if (mAvailCred) {
          return raw.replace(trimmed, () => '可用 AI 点数：' + mAvailCred[1].trim());
        }
        const mAuthCode = trimmed.match(RE_AUTH_CODE_FOR);
        if (mAuthCode) {
          return raw.replace(trimmed, () => mAuthCode[1].trim() + ' 的授权码');
        }
        if (trimmed.length <= 230) {
          const mAllowPlug = trimmed.match(RE_ALLOW_PLUGIN_TO);
          if (mAllowPlug) {
            const subjRaw = mAllowPlug[1].trim();
            const permRaw = mAllowPlug[2].trim();
            const permCap = permRaw ? permRaw.charAt(0).toUpperCase() + permRaw.slice(1) : '';
            const permZh =
              dictLookup(permRaw) ||
              dictLookup(permRaw + '.') ||
              (permCap && (dictLookup(permCap) || dictLookup(permCap + '.')));
            if (permZh) {
              const subjZh =
                subjRaw === 'this plugin'
                  ? '此插件'
                  : subjRaw.replace(/^the\s+/i, '').replace(/\s+plugin$/i, '').trim() + ' 插件';
              const cleanPermZh = permZh.replace(/[。.]+$/, '');
              return raw.replace(trimmed, () => '允许' + (subjZh === '此插件' ? '' : ' ') + subjZh + ' 获取“' + cleanPermZh + '”权限吗？');
            }
          }
        }
        const mAutoFig = trimmed.match(RE_AUTO_FIG_WORKSPACE);
        if (mAutoFig) {
          return raw.replace(
            trimmed,
            () =>
              '对话开始时自动新建 ' +
              mAutoFig[1] +
              ' 工作区' +
              (mAutoFig[2] ? '，从 ' + mAutoFig[2].trim() + ' 创建 Worktree' : '') +
              (mAutoFig[3] ? '，并复用 ' + mAutoFig[3].trim() : '')
          );
        }
      }

      // 跨首字母动态模型提示与限额规则（长度与特征子串前置门控，防止长文本回溯与普通英语短语误伤）
      if (trimmed.length < 180 && trimmed.includes('needs you to sign in before it can be used.')) {
        const mNeedsSignIn = trimmed.match(RE_NEEDS_SIGNIN_BEFORE_USE);
        if (mNeedsSignIn) {
          return raw.replace(trimmed, () => '需要先登录 ' + mNeedsSignIn[1].trim() + ' 才能使用。');
        }
      }
      if (trimmed.length < 220 && trimmed.includes('offload routine steps')) {
        const mOffload = trimmed.match(RE_MODEL_OFFLOAD_DESC);
        if (mOffload) {
          return raw.replace(
            trimmed,
            () =>
              mOffload[1] +
              ' 模型，可将常规步骤分流到 ' +
              mOffload[2] +
              ' 执行。保持 ' +
              mOffload[3] +
              ' 同等质量，消耗更少 Token。'
          );
        }
      }
      if (trimmed.length < 160 && trimmed.includes('removed from Antigravity')) {
        const mRemoved = trimmed.match(RE_MODEL_REMOVED_ON);
        if (mRemoved) {
          return raw.replace(
            trimmed,
            () => mRemoved[1].trim() + ' 将于 ' + formatEnglishDateZh(mRemoved[2]) + '从 Antigravity 下线。'
          );
        }
      }
      if (trimmed.length < 200 && trimmed.includes('Leaving on ')) {
        const mLeaving = trimmed.match(/^(.+?)\.\s+Leaving on\s+([A-Za-z]+\s+\d{1,2}(?:,\s*\d{4})?)\.?$/);
        if (mLeaving) {
          const headRaw = mLeaving[1].trim();
          const headZh = dictLookup(headRaw) || dictLookup(headRaw + '.');
          if (headZh) {
            return raw.replace(
              trimmed,
              () => headZh.replace(/[。.]$/, '') + '，将于 ' + formatEnglishDateZh(mLeaving[2]).trim() + '下线。'
            );
          }
        }
      }
      if (trimmed.length < 80 && (firstUpper === 'G' || firstUpper === 'C' || firstUpper === 'O')) {
        const mPeriodLim = trimmed.match(RE_MODEL_PERIOD_LIMIT);
        if (mPeriodLim) {
          const pZh = NAMED_PERIOD_MAP[mPeriodLim[2].toLowerCase()] || mPeriodLim[2];
          return raw.replace(trimmed, () => mPeriodLim[1].trim() + ' ' + pZh + '限额');
        }
        const mModEff = trimmed.match(RE_MODEL_EFFORT_LABEL);
        if (mModEff) {
          if (mModEff[2]) {
            const effZh = EFFORT_MAP[mModEff[2].replace(/\s+/g, ' ').toLowerCase()] || mModEff[2];
            return raw.replace(trimmed, () => mModEff[1].trim() + ' (' + effZh + ')');
          }
          if (
            mModEff[3] &&
            (!contextEl ||
              contextEl.closest?.(
                '[data-testid*="model-selector"], [data-testid*="orchestrator"], [role="menu"], [role="listbox"], [role="option"], [role="menuitem"], [role="menuitemradio"], [role="dialog"], button'
              ))
          ) {
            const effZh = EFFORT_MAP[mModEff[3].replace(/\s+/g, ' ').toLowerCase()] || mModEff[3];
            return raw.replace(trimmed, () => mModEff[1].trim() + ' · ' + effZh);
          }
        }
      }
      if (
        trimmed.length < 28 &&
        trimmed.includes('·') &&
        (!contextEl || contextEl.closest?.('[data-testid="model-selector-trigger"], [data-testid*="model-selector"], button'))
      ) {
        const mEffCtx = trimmed.match(RE_EFFORT_CTX_SUFFIX);
        if (mEffCtx) {
          const effZh = EFFORT_MAP[mEffCtx[1].replace(/\s+/g, ' ').toLowerCase()] || mEffCtx[1];
          return raw.replace(trimmed, () => effZh + ' · ' + mEffCtx[2]);
        }
      }
      if (trimmed.length < 240 && trimmed.includes('Exited with code')) {
        const mSumExit = trimmed.match(RE_SUMMARY_EXITED_CODE);
        if (mSumExit) {
          return raw.replace(trimmed, () => mSumExit[1].trim() + ' · 退出码 ' + mSumExit[2]);
        }
      }
      if (trimmed.length <= 140 && trimmed.startsWith('No settings match ')) {
        const mNoSet = trimmed.match(/^No settings match\s+[\u201c"]([^\r\n\u201d"]{1,100})[\u201d"]$/i);
        if (mNoSet) {
          return raw.replace(trimmed, () => '未找到匹配“' + mNoSet[1] + '”的设置项');
        }
      }
      if (trimmed.length < 48 && (c0 === 72 || c0 === 104)) {
        const mHideNonAdmin = trimmed.match(/^Hide non-admin\s*\((\d+)\)$/i);
        if (mHideNonAdmin) {
          return raw.replace(trimmed, () => '隐藏非管理员项 (' + mHideNonAdmin[1] + ')');
        }
      }

      if (trimmed.length < 64) {
        if (RE_KEY_QUEUES_AFTER.test(trimmed)) {
          return raw.replace(RE_KEY_QUEUES_AFTER, '$1 加入队列，本轮结束后发送');
        }
        if (RE_KEY_SENDS_IMMEDIATELY.test(trimmed)) {
          return raw.replace(RE_KEY_SENDS_IMMEDIATELY, '$1 立即发送');
        }
        if (RE_KEY_EMPTY_NEXT_QUEUE.test(trimmed)) {
          return raw.replace(RE_KEY_EMPTY_NEXT_QUEUE, '$1 输入为空时发送队列下一条');
        }
      }

      return null;
    }

    function translateTextNode(node) {
      const currentVal = node.nodeValue;
      if (!currentVal) return;

      const rec = origTextMap.get(node);
      if (rec && rec.lastVal === currentVal && rec.ver === PATCH_VERSION) {
        return;
      }
      const origRaw = rec && rec.lastVal === currentVal ? rec.origRaw : currentVal;

      const nextVal = computeTextTranslation(origRaw, node.parentElement, node);
      if (nextVal !== null) {
        origTextMap.set(node, { origRaw, lastVal: nextVal, ver: PATCH_VERSION });
        if (node.nodeValue !== nextVal) {
          node.nodeValue = nextVal;
        }
      } else if (rec && rec.lastVal === currentVal) {
        node.nodeValue = origRaw;
        origTextMap.delete(node);
      }
    }

    function translateSingleAttr(el, attrName, origDataAttr, customResolver) {
      const cur = el.getAttribute(attrName);
      if (!cur) {
        if (!el.hasAttribute(origDataAttr)) return;
        const verProp = '__ag_attr_ver_' + attrName;
        const lastDataAttr = origDataAttr + '-last';
        el.removeAttribute(origDataAttr);
        if (el.hasAttribute(lastDataAttr)) el.removeAttribute(lastDataAttr);
        delete el[verProp];
        return;
      }
      const verProp = '__ag_attr_ver_' + attrName;
      const lastDataAttr = origDataAttr + '-last';
      const savedOrig = el.getAttribute(origDataAttr);
      const savedLast = el.getAttribute(lastDataAttr);
      if (savedOrig !== null && savedLast === cur && el[verProp] === PATCH_VERSION) {
        return;
      }
      const origVal = savedOrig !== null && savedLast === cur ? savedOrig : cur;
      const trimmed = origVal.trim();
      const shouldSkipAttr = attrName === 'aria-label' && SKIP_ARIA_LABEL_VALUES.has(trimmed);
      const nextVal = shouldSkipAttr
        ? null
        : customResolver
        ? customResolver(trimmed, el)
        : isMenuScopedShortWordAllowed(trimmed, el) && typeof dictLookup(trimmed) === 'string'
        ? dictLookup(trimmed)
        : null;
      if (typeof nextVal === 'string') {
        if (savedOrig !== origVal) el.setAttribute(origDataAttr, origVal);
        if (savedLast !== nextVal) el.setAttribute(lastDataAttr, nextVal);
        el[verProp] = PATCH_VERSION;
        if (cur !== nextVal) {
          el.setAttribute(attrName, nextVal);
        }
      } else {
        if (savedOrig !== null && savedLast === cur) {
          el.setAttribute(attrName, savedOrig);
        }
        if (savedOrig !== null) el.removeAttribute(origDataAttr);
        if (savedLast !== null) el.removeAttribute(lastDataAttr);
        el[verProp] = PATCH_VERSION;
      }
    }

    function resolveAttrTranslation(atrim, el) {
      const directHit = isMenuScopedShortWordAllowed(atrim, el) ? dictLookup(atrim) : undefined;
      if (typeof directHit === 'string') return directHit;
      if (atrim.length < 160 && /\u2014\s*restore split view$/i.test(atrim)) {
        const mRestoreSplit = atrim.match(/^(.+?)\s*\u2014\s*restore split view$/i);
        if (mRestoreSplit) {
          const lblRaw = mRestoreSplit[1].trim();
          const lblZh = dictLookup(lblRaw) || computeTextTranslation(lblRaw, el) || lblRaw;
          return lblZh + ' — 恢复分栏视图';
        }
      }
      const mModel = atrim.match(RE_ARIA_MODEL);
      if (mModel) {
        let mName = mModel[1].trim();
        if (mName === 'Select model' || mName === 'Select Model') return '模型，当前：选择模型';
        let noteZh = '';
        const mNoteSplit = mName.match(
          /^(.+?)(?:\.\s+(Applies to\b.*)$|,\s+(Model cannot be changed\b.*)$)/i
        );
        if (mNoteSplit) {
          mName = mNoteSplit[1].trim();
          const rawTailNote = (mNoteSplit[2] || mNoteSplit[3] || '').trim().replace(/\.$/, '');
          if (rawTailNote) {
            noteZh = dictLookup(rawTailNote) || computeTextTranslation(rawTailNote, el) || rawTailNote;
          }
        }
        const directModelZh = dictLookup(mName) || computeTextTranslation(mName, el);
        if (directModelZh) {
          mName = directModelZh;
        } else {
          const mEff = mName.match(RE_EFFORT_SUFFIX);
          if (mEff) {
            const effRaw = mEff[2] || mEff[3];
            const effZh = EFFORT_MAP[effRaw.replace(/\s+/g, ' ').toLowerCase()] || effRaw;
            const baseRaw = mEff[1].trim();
            const baseZh = dictLookup(baseRaw) || computeTextTranslation(baseRaw, el) || baseRaw;
            const ctxTail = mEff[4] ? ' · ' + mEff[4].trim() : '';
            mName = baseZh + (mEff[2] ? ' (' + effZh + ')' : ' · ' + effZh) + ctxTail;
          }
        }
        return '模型，当前：' + mName + (noteZh ? '（' + noteZh + '）' : '');
      }
      const lookupPerm = (s) =>
        dictLookup(s) || dictLookup(s.charAt(0).toUpperCase() + s.slice(1)) || s;
      const mPermSel = atrim.match(RE_ARIA_PERM_SEL);
      if (mPermSel) {
        const pMode = mPermSel[1].trim();
        return '权限模式，当前：' + lookupPerm(pMode);
      }
      const mPermFixed = atrim.match(RE_ARIA_PERM_FIXED);
      if (mPermFixed) {
        const pMode = mPermFixed[1].trim();
        const rawNote = (mPermFixed[2] || mPermFixed[3] || '').trim();
        if (!rawNote) {
          return '权限模式：' + lookupPerm(pMode);
        }
        const mappedNote =
          rawNote.toLowerCase() === 'cannot be changed mid-conversation'
            ? '对话中途无法更改'
            : dictLookup(rawNote) || computeTextTranslation(rawNote, el) || rawNote;
        return '权限模式：' + lookupPerm(pMode) + '（' + mappedNote + '）';
      }
      const mGoTurn = atrim.match(RE_ARIA_GOTO_TURN);
      if (mGoTurn) {
        return '跳转至第 ' + mGoTurn[1] + ' / ' + mGoTurn[2] + ' 轮对话';
      }
      const mTurn = atrim.match(RE_ARIA_TURN);
      if (mTurn) {
        if (mTurn[3] && mTurn[4]) {
          return '第 ' + mTurn[3] + ' / ' + mTurn[4] + ' 轮对话';
        }
        const roleZh = mTurn[2].toLowerCase() === 'user' ? '用户' : 'Agent';
        return '第 ' + mTurn[1] + ' 轮对话（' + roleZh + '）';
      }
      const mOlder = atrim.match(RE_ARIA_LOAD_OLDER);
      if (mOlder) {
        if (mOlder[3] && mOlder[4]) {
          return (/^no/i.test(mOlder[2]) ? '没有更早的消息' : '加载更早的消息') + '（当前显示 ' + mOlder[3] + ' / ' + mOlder[4] + '）';
        }
        return '加载更早的 ' + mOlder[1] + ' 轮对话';
      }
      const mBranch = atrim.match(RE_ARIA_BRANCH);
      if (mBranch) {
        const bName = mBranch[1].trim();
        return '分支，当前：' + (bName === 'Select branch' ? '选择分支' : bName);
      }
      const mProj = atrim.match(RE_ARIA_PROJECT);
      if (mProj) {
        const pName = mProj[1].trim();
        return '选择项目，当前：' + (pName === 'No project' || pName === 'No Project' ? '未关联项目' : pName);
      }
      const mBcEnt = atrim.match(RE_ARIA_BREADCRUMB_ENTITY);
      if (mBcEnt) {
        const prefixZh = /^project$/i.test(mBcEnt[1]) ? '项目：' : '对话：';
        return prefixZh + mBcEnt[2].trim();
      }
      const mStepPlanAttr = atrim.match(RE_STEP_PLAN_CHIP);
      if (mStepPlanAttr) {
        return formatStepPlanChipZh(mStepPlanAttr);
      }
      if (atrim === 'Send' && el && el.tagName === 'BUTTON') {
        return '发送';
      }
      const mLoc = atrim.match(RE_ARIA_LOCATION);
      if (mLoc) {
        const locName = mLoc[1].trim();
        const mappedLoc =
          locName === 'This Computer' ? '本机' : locName === 'Remote' ? '远程' : dictLookup(locName) || locName;
        return 'Agent 运行位置，当前：' + mappedLoc;
      }
      const mVer = atrim.match(RE_ARIA_VERSION);
      if (mVer) {
        return '版本 ' + mVer[1].trim();
      }
      const mExtLink = atrim.match(RE_OPENS_EXT_LINK);
      if (mExtLink) {
        return '打开外部链接：' + mExtLink[1].trim();
      }
      const mOpenConv = atrim.match(RE_OPEN_CONV_ID);
      if (mOpenConv) {
        return '打开对话 ' + mOpenConv[1];
      }
      const mOpenPlugin = atrim.match(RE_OPEN_PLUGIN_NAME);
      if (mOpenPlugin) {
        return '打开 ' + mOpenPlugin[1].trim() + ' 插件';
      }
      const mRetrySignIn = atrim.match(RE_ARIA_RETRY_SIGNIN);
      if (mRetrySignIn) {
        return '重试加载 ' + mRetrySignIn[1].trim() + ' 登录';
      }
      if (
        el &&
        ((el.getAttribute &&
          (el.getAttribute('data-testid') === 'chat-composer-attachment-remove' ||
            el.getAttribute('data-testid') === 'input-attachment-remove')) ||
          (el.tagName === 'BUTTON' && el.closest && el.closest('[data-testid="aux-pane-floating-composer"]')))
      ) {
        const mRem = atrim.match(RE_ARIA_REMOVE_ITEM);
        if (mRem) {
          const item = mRem[1].trim();
          return item === 'file' ? '移除文件' : '移除 ' + item;
        }
      }
      if (el && el.getAttribute && el.getAttribute('data-testid') === 'plugin-theme-apply') {
        const mPlugTheme = atrim.match(RE_ARIA_PLUGIN_THEME_APPLY);
        if (mPlugTheme) {
          return (/^Applied/i.test(mPlugTheme[1]) ? '已应用主题：' : '应用主题：') + mPlugTheme[2].trim();
        }
      }
      const mCtxFull = atrim.match(RE_ARIA_CONTEXT_FULL);
      if (mCtxFull) {
        return (
          '上下文窗口已占用' +
          (mCtxFull[1] ? '约 ' : ' ') +
          mCtxFull[2] +
          '%' +
          (mCtxFull[3] ? '（自上次回复后已压缩）' : '')
        );
      }
      const mCtxUsed = atrim.match(RE_ARIA_CONTEXT_PCT_USED);
      if (mCtxUsed) {
        return '已使用 ' + mCtxUsed[1] + '% 的上下文窗口';
      }
      const mOpenSubAttr = atrim.match(RE_OPEN_SUBAGENT);
      if (mOpenSubAttr) {
        const innerZh = translateSubagentLabel(mOpenSubAttr[1]);
        return '打开子 Agent：' + innerZh;
      }
      const mPaneHdr = atrim.match(RE_ARIA_PANE_HEADER);
      if (
        mPaneHdr &&
        el &&
        el.closest &&
        el.closest('[data-testid*="pane"], [role="region"], header')
      ) {
        const baseZh = dictLookup(mPaneHdr[1].trim());
        if (typeof baseZh === 'string') {
          return baseZh + (/[A-Za-z0-9]$/.test(baseZh) ? ' 标题栏' : '标题栏');
        }
      }
      const mEditSq = atrim.match(RE_EDIT_SIDE_Q_TITLE);
      if (mEditSq) {
        return '编辑支线提问标题：' + mEditSq[1].trim();
      }
      const mRestoreSplit = atrim.match(RE_RESTORE_SPLIT_VIEW);
      if (mRestoreSplit) {
        const stRaw = mRestoreSplit[1].trim();
        const stZh = dictLookup(stRaw) || computeTextTranslation(stRaw, el) || stRaw;
        return stZh + ' — 恢复分栏视图';
      }
      if (IS_SWARM_PLUGIN_FRAME) {
        const mLiveTip = atrim.match(RE_SWARM_LIVE_TIP);
        if (mLiveTip) {
          return (mLiveTip[1] === 'Thinking' ? '思考中：' : '最新动作：') + mLiveTip[2];
        }
        const mRunsOn = atrim.match(RE_SWARM_RUNS_ON);
        if (mRunsOn) {
          return '运行于 ' + mRunsOn[1].trim();
        }
        const mNarRead = atrim.match(RE_SWARM_NARRATOR_READ);
        if (mNarRead) {
          return '纪要员已读至 #' + mNarRead[1] + ' / 共 ' + mNarRead[2] + ' 条';
        }
        const mPostsSince = atrim.match(RE_SWARM_POSTS_SINCE_UPD);
        if (mPostsSince) {
          return '视图更新后新增 ' + mPostsSince[1] + ' 条发言';
        }
        const mNarFail = atrim.match(RE_SWARM_NARRATOR_FAILED_TIP);
        if (mNarFail) {
          return '纪要员上一步失败：' + mNarFail[1].trim();
        }
        const mPostedCh = atrim.match(RE_SWARM_POSTED_IN_CH);
        if (mPostedCh) {
          return '发布于 #' + mPostedCh[1] + '；点击仅看 #' + mPostedCh[1];
        }
        const mGotoSeq = atrim.match(RE_SWARM_GOTO_SEQ);
        if (mGotoSeq) {
          return '跳至 #' + mGotoSeq[1] + (mGotoSeq[2] ? '（' + mGotoSeq[2].trim() + '）' : '');
        }
        const mHiveAgent = atrim.match(RE_SWARM_HIVE_AGENT_TIP);
        if (mHiveAgent) {
          const stZh = dictLookup(mHiveAgent[3]) || mHiveAgent[3];
          return mHiveAgent[1] + (mHiveAgent[2] ? ' · 任务 · ' : ' · ') + stZh;
        }
        const mMsgAria = atrim.match(RE_SWARM_MSG_ARIA);
        if (mMsgAria) {
          return mMsgAria[1] + ' 发给 ' + mMsgAria[2] + '，' + mMsgAria[3];
        }
        const mChipTip = atrim.match(RE_SWARM_CHIP_TIP);
        if (mChipTip) {
          const line1 = mChipTip[1]
            .split(' · ')
            .map((seg) => {
              const t = seg.trim();
              if (RE_SWARM_YOU_SUFFIX.test(t)) return t.replace(RE_SWARM_YOU_SUFFIX, '$1（您）');
              if (RE_POSTS_COUNT.test(t)) return t.replace(RE_POSTS_COUNT, '$1 条发言');
              return dictLookup(t) || t;
            })
            .join(' · ');
          const line2 = dictLookup(mChipTip[2]) || mChipTip[2];
          return line1 + '\n' + line2;
        }
        if (el && el.classList && el.classList.contains('o2-tprog')) {
          const mTpDone = atrim.match(RE_SWARM_TPROG_DONE);
          if (mTpDone) {
            return '已完成 ' + mTpDone[1].trim();
          }
        }
      }
      if (
        atrim === 'File' &&
        (IS_SWARM_PLUGIN_FRAME || (el && el.classList && el.classList.contains('segmented')))
      ) {
        return '文件';
      }
      if (
        el &&
        el.getAttribute &&
        el.getAttribute('data-testid') === 'running-row-stop' &&
        /^Stop\s+(.+)$/i.test(atrim)
      ) {
        return '停止 ' + atrim.replace(/^Stop\s+/i, '');
      }
      return computeTextTranslation(atrim, el);
    }

    const ATTR_TO_ORIG = {
      title: 'data-ag-orig-title',
      placeholder: 'data-ag-orig-placeholder',
      'aria-label': 'data-ag-orig-aria-label'
    };

    function translateElementAttrs(el, onlyAttrName) {
      if (!el || el.nodeType !== 1) return;
      if (onlyAttrName) {
        const origDataAttr = ATTR_TO_ORIG[onlyAttrName];
        if (origDataAttr) translateSingleAttr(el, onlyAttrName, origDataAttr, resolveAttrTranslation);
        return;
      }
      translateSingleAttr(el, 'title', 'data-ag-orig-title', resolveAttrTranslation);
      translateSingleAttr(el, 'placeholder', 'data-ag-orig-placeholder', resolveAttrTranslation);
      translateSingleAttr(el, 'aria-label', 'data-ag-orig-aria-label', resolveAttrTranslation);
    }

    function translateMarkdownChromeSubtree(container) {
      if (!container || container.nodeType !== 1) return;
      if (isMarkdownChromeAttrTarget(container)) {
        translateElementAttrs(container);
      }
      if (!container.querySelectorAll) return;
      const els = container.querySelectorAll(MARKDOWN_UI_ATTR_SELECTOR);
      for (let i = 0; i < els.length; i++) {
        const el = els[i];
        if (isMarkdownChromeAttrTarget(el)) {
          translateElementAttrs(el);
        }
      }
    }

    const walkerFilter = {
      acceptNode(node) {
        if (node.nodeType === 1) {
          if (node.matches && node.matches(EXCLUDE_SELECTOR)) {
            if (node.isConnected && node.matches(TEXT_IMMUTABLE_EXCLUDE_SELECTOR)) {
              immutableTextExclCache.set(node, true);
            }
            if (node.matches('[data-markdown-root]')) {
              translateMarkdownChromeSubtree(node);
              return NodeFilter.FILTER_REJECT;
            }
            if (
              isFormAttrTarget(node) &&
              canTranslateElementAttrs(node) &&
              (node.hasAttribute('title') || node.hasAttribute('aria-label') || node.hasAttribute('placeholder'))
            ) {
              translateElementAttrs(node);
            }
            return NodeFilter.FILTER_REJECT;
          }
          if (
            node.hasAttribute &&
            (node.hasAttribute('title') || node.hasAttribute('aria-label') || node.hasAttribute('placeholder'))
          ) {
            translateElementAttrs(node);
          }
          return NodeFilter.FILTER_SKIP;
        }
        return NodeFilter.FILTER_ACCEPT;
      }
    };

    function scanAndTranslate(root = document.body) {
      if (!root) return;
      if (root.nodeType === 3) {
        if (root.parentElement && !isExcludedElement(root.parentElement)) {
          translateTextNode(root);
        }
        return;
      }
      if (root.nodeType !== 1) return;
      if (isExcludedElement(root)) {
        if (root.closest && root.closest('[data-markdown-root]')) {
          translateMarkdownChromeSubtree(root);
          return;
        }
        if (
          isFormAttrTarget(root) &&
          canTranslateElementAttrs(root) &&
          (root.hasAttribute('title') || root.hasAttribute('aria-label') || root.hasAttribute('placeholder'))
        ) {
          translateElementAttrs(root);
        }
        return;
      }

      if (
        root.hasAttribute &&
        (root.hasAttribute('title') || root.hasAttribute('aria-label') || root.hasAttribute('placeholder'))
      ) {
        translateElementAttrs(root);
      }

      const walker = document.createTreeWalker(
        root,
        NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
        walkerFilter
      );
      while (walker.nextNode()) {
        translateTextNode(walker.currentNode);
      }
    }

    scanBodyFn = scanAndTranslate;

    const dirtyRoots = new Set();
    let pending = false;
    let fallbackTimer = null;
    let flushRafId = null;

    function flushTranslations() {
      pending = false;
      flushRafId = null;
      if (fallbackTimer) {
        clearTimeout(fallbackTimer);
        fallbackTimer = null;
      }
      if (isUiEnglish()) {
        dirtyRoots.clear();
        return;
      }
      if (dirtyRoots.size === 0) return;

      if (dirtyRoots.size > 1500) {
        dirtyRoots.clear();
        try {
          scanAndTranslate(document.body);
        } catch (e) {}
        return;
      }

      const roots = Array.from(dirtyRoots);
      const rootSet = new Set(roots);
      dirtyRoots.clear();

      const topRoots = [];
      for (let i = 0; i < roots.length; i++) {
        const r = roots[i];
        if (!r || !r.isConnected) continue;
        let covered = false;
        for (let p = r.parentNode; p; p = p.parentNode) {
          if (rootSet.has(p)) {
            covered = true;
            break;
          }
        }
        if (!covered) topRoots.push(r);
      }

      if (topRoots.length > 120) {
        try {
          scanAndTranslate(document.body);
        } catch (e) {}
        return;
      }

      for (let i = 0; i < topRoots.length; i++) {
        try {
          scanAndTranslate(topRoots[i]);
        } catch (e) {}
      }
    }

    let swarmMicrotaskBurst = 0;
    let swarmMicrotaskResetQueued = false;
    function scheduleFlush() {
      if (pending || isUiEnglish()) return;
      pending = true;
      if (IS_SWARM_PLUGIN_FRAME && typeof queueMicrotask === 'function' && swarmMicrotaskBurst < 4) {
        swarmMicrotaskBurst += 1;
        if (!swarmMicrotaskResetQueued) {
          swarmMicrotaskResetQueued = true;
          setTimeout(() => {
            swarmMicrotaskBurst = 0;
            swarmMicrotaskResetQueued = false;
          }, 50);
        }
        queueMicrotask(flushTranslations);
        return;
      }
      flushRafId = requestAnimationFrame(flushTranslations);
      fallbackTimer = setTimeout(flushTranslations, 80);
    }

    // Swarm 侧车 1.5s 轮询防乒乓闪烁护盾：对宿主反复 !== 比对或无条件重写的固定节点挂载可卸载实例级代理
    const swarmShieldCleanups = [];
    const swarmShieldRefreshers = [];
    function cleanupSwarmDomShields(restoreRaw = false) {
      while (swarmShieldCleanups.length > 0) {
        const fn = swarmShieldCleanups.pop();
        try {
          fn(restoreRaw);
        } catch (e) {}
      }
      swarmShieldRefreshers.length = 0;
    }
    function installSwarmDomShields() {
      if (!IS_SWARM_PLUGIN_FRAME || !document.body) return;
      if (typeof window.__ag_cleanup_swarm_dom_shields === 'function') {
        try {
          window.__ag_cleanup_swarm_dom_shields(false);
        } catch (e) {}
      }
      window.__ag_cleanup_swarm_dom_shields = cleanupSwarmDomShields;

      const htmlDesc = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML');
      const textDesc = Object.getOwnPropertyDescriptor(Node.prototype, 'textContent');
      const titleDesc = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'title');

      if (htmlDesc && typeof htmlDesc.get === 'function' && typeof htmlDesc.set === 'function') {
        const htmlIds = ['ov-notice', 'ov-status', 'ov-system', 'ov-ack', 'channel-tabs', 'f-channel'];
        for (let i = 0; i < htmlIds.length; i++) {
          const el = document.getElementById(htmlIds[i]);
          if (!el) continue;
          const isSelectEl = el.tagName === 'SELECT';
          const st = { hasRaw: false, lastRaw: '', lastTranslated: '' };
          const initialOrig = el.getAttribute('data-ag-swarm-raw-html');
          const curHtml = htmlDesc.get.call(el);
          if (initialOrig !== null) {
            st.hasRaw = true;
            st.lastRaw = initialOrig;
          } else if (curHtml) {
            st.hasRaw = true;
            st.lastRaw = curHtml;
            el.setAttribute('data-ag-swarm-raw-html', curHtml);
          }
          Object.defineProperty(el, 'innerHTML', {
            configurable: true,
            get() {
              const nowHtml = htmlDesc.get.call(el);
              if (!isUiEnglish() && st.hasRaw && nowHtml === st.lastTranslated) {
                return st.lastRaw;
              }
              return nowHtml;
            },
            set(v) {
              const raw = String(v ?? '');
              if (!isUiEnglish() && st.hasRaw && raw === st.lastRaw && htmlDesc.get.call(el) === st.lastTranslated) {
                return;
              }
              const prevSelectVal = isSelectEl ? el.value : null;
              htmlDesc.set.call(el, raw);
              el.setAttribute('data-ag-swarm-raw-html', raw);
              if (!isUiEnglish() && raw) {
                try {
                  scanAndTranslate(el);
                } catch (e) {}
              }
              if (prevSelectVal !== null && el.value !== prevSelectVal) {
                try {
                  el.value = prevSelectVal;
                } catch (e) {}
              }
              st.lastRaw = raw;
              st.lastTranslated = htmlDesc.get.call(el);
              st.hasRaw = true;
            }
          });
          swarmShieldRefreshers.push(() => {
            if (!st.hasRaw) return;
            const prevSelectVal = isSelectEl ? el.value : null;
            htmlDesc.set.call(el, st.lastRaw);
            if (!isUiEnglish() && st.lastRaw) {
              try {
                scanAndTranslate(el);
              } catch (e) {}
            }
            if (prevSelectVal !== null && el.value !== prevSelectVal) {
              try {
                el.value = prevSelectVal;
              } catch (e) {}
            }
            st.lastTranslated = htmlDesc.get.call(el);
          });
          swarmShieldCleanups.push((restoreRaw) => {
            const prevSelectVal = isSelectEl ? el.value : null;
            try {
              delete el.innerHTML;
            } catch (e) {}
            if (restoreRaw && st.hasRaw) {
              htmlDesc.set.call(el, st.lastRaw);
              el.removeAttribute('data-ag-swarm-raw-html');
              if (prevSelectVal !== null && el.value !== prevSelectVal) {
                try {
                  el.value = prevSelectVal;
                } catch (e) {}
              }
            }
          });
        }
      }

      if (textDesc && typeof textDesc.get === 'function' && typeof textDesc.set === 'function') {
        const textTargets = [
          document.getElementById('live-label'),
          document.getElementById('ov-mode'),
          document.querySelector('#tab-overview .ov-label-text')
        ];
        for (let i = 0; i < textTargets.length; i++) {
          const el = textTargets[i];
          if (!el) continue;
          const st = { hasRaw: false, lastRaw: '', lastTranslated: '' };
          const savedRaw = el.getAttribute('data-ag-swarm-raw-text');
          const curTxt = textDesc.get.call(el) || '';
          if (savedRaw !== null) {
            st.hasRaw = true;
            st.lastRaw = savedRaw;
          } else if (curTxt) {
            const firstChild = el.firstChild;
            const origRec = firstChild && firstChild.nodeType === 3 ? origTextMap.get(firstChild) : null;
            st.hasRaw = true;
            st.lastRaw = origRec ? origRec.origRaw : curTxt;
            el.setAttribute('data-ag-swarm-raw-text', st.lastRaw);
          }
          Object.defineProperty(el, 'textContent', {
            configurable: true,
            get() {
              const nowTxt = textDesc.get.call(el);
              if (!isUiEnglish() && st.hasRaw && nowTxt === st.lastTranslated) {
                return st.lastRaw;
              }
              return nowTxt;
            },
            set(v) {
              const raw = String(v ?? '');
              if (!isUiEnglish() && st.hasRaw && raw === st.lastRaw && textDesc.get.call(el) === st.lastTranslated) {
                return;
              }
              const zh = !isUiEnglish() && raw ? computeTextTranslation(raw, el) || raw : raw;
              st.lastRaw = raw;
              st.lastTranslated = zh;
              st.hasRaw = true;
              el.setAttribute('data-ag-swarm-raw-text', raw);
              if (textDesc.get.call(el) !== zh) {
                textDesc.set.call(el, zh);
              }
            }
          });
          swarmShieldRefreshers.push(() => {
            if (!st.hasRaw) return;
            const zh = !isUiEnglish() && st.lastRaw ? computeTextTranslation(st.lastRaw, el) || st.lastRaw : st.lastRaw;
            st.lastTranslated = zh;
            if (textDesc.get.call(el) !== zh) textDesc.set.call(el, zh);
          });
          swarmShieldCleanups.push((restoreRaw) => {
            try {
              delete el.textContent;
            } catch (e) {}
            if (restoreRaw && st.hasRaw) {
              textDesc.set.call(el, st.lastRaw);
              el.removeAttribute('data-ag-swarm-raw-text');
            }
          });
        }

        const titleEl = document.getElementById('swarm-title');
        if (titleEl) {
          const st = { hasRaw: false, lastRaw: '', lastTranslated: '' };
          const savedRaw = titleEl.getAttribute('data-ag-swarm-raw-text');
          const curTxt = textDesc.get.call(titleEl) || '';
          st.hasRaw = true;
          st.lastRaw = savedRaw !== null ? savedRaw : curTxt === '未命名蜂群' ? 'Untitled swarm' : curTxt;
          titleEl.setAttribute('data-ag-swarm-raw-text', st.lastRaw);
          Object.defineProperty(titleEl, 'textContent', {
            configurable: true,
            get() {
              const nowTxt = textDesc.get.call(titleEl);
              if (!isUiEnglish() && st.hasRaw && nowTxt === st.lastTranslated) {
                return st.lastRaw;
              }
              return nowTxt;
            },
            set(v) {
              const raw = String(v ?? '');
              const zh = !isUiEnglish() && raw === 'Untitled swarm' ? '未命名蜂群' : raw;
              st.lastRaw = raw;
              st.lastTranslated = zh;
              st.hasRaw = true;
              titleEl.setAttribute('data-ag-swarm-raw-text', raw);
              if (textDesc.get.call(titleEl) !== zh) {
                textDesc.set.call(titleEl, zh);
              }
            }
          });
          swarmShieldRefreshers.push(() => {
            if (!st.hasRaw) return;
            const zh = !isUiEnglish() && st.lastRaw === 'Untitled swarm' ? '未命名蜂群' : st.lastRaw;
            st.lastTranslated = zh;
            if (textDesc.get.call(titleEl) !== zh) textDesc.set.call(titleEl, zh);
          });
          swarmShieldCleanups.push((restoreRaw) => {
            try {
              delete titleEl.textContent;
            } catch (e) {}
            if (restoreRaw && st.hasRaw) {
              textDesc.set.call(titleEl, st.lastRaw);
              titleEl.removeAttribute('data-ag-swarm-raw-text');
            }
          });
        }

        const countIds = ['tab-count-feed', 'tab-count-members', 'tab-badge-overview'];
        for (let i = 0; i < countIds.length; i++) {
          const cEl = document.getElementById(countIds[i]);
          if (!cEl) continue;
          Object.defineProperty(cEl, 'textContent', {
            configurable: true,
            get() {
              return textDesc.get.call(cEl);
            },
            set(v) {
              const next = String(v ?? '');
              if (textDesc.get.call(cEl) !== next) {
                textDesc.set.call(cEl, next);
              }
            }
          });
          swarmShieldCleanups.push(() => {
            try {
              delete cEl.textContent;
            } catch (e) {}
          });
        }
      }

      if (titleDesc && typeof titleDesc.get === 'function' && typeof titleDesc.set === 'function') {
        const liveEl = document.getElementById('live');
        if (liveEl) {
          const st = { hasRaw: false, lastRaw: '', lastTranslated: '' };
          const savedOrig = liveEl.getAttribute('data-ag-orig-title');
          const curTitle = titleDesc.get.call(liveEl) || '';
          if (savedOrig !== null || curTitle) {
            st.hasRaw = true;
            st.lastRaw = savedOrig !== null ? savedOrig : curTitle;
          }
          Object.defineProperty(liveEl, 'title', {
            configurable: true,
            get() {
              const nowT = titleDesc.get.call(liveEl);
              if (!isUiEnglish() && st.hasRaw && nowT === st.lastTranslated) return st.lastRaw;
              return nowT;
            },
            set(v) {
              const raw = String(v ?? '');
              if (!isUiEnglish() && st.hasRaw && raw === st.lastRaw && titleDesc.get.call(liveEl) === st.lastTranslated) {
                return;
              }
              const zh = !isUiEnglish() && raw ? resolveAttrTranslation(raw.trim(), liveEl) || raw : raw;
              st.lastRaw = raw;
              st.lastTranslated = zh;
              st.hasRaw = true;
              if (titleDesc.get.call(liveEl) !== zh) titleDesc.set.call(liveEl, zh);
            }
          });
          swarmShieldRefreshers.push(() => {
            if (!st.hasRaw) return;
            const zh = !isUiEnglish() && st.lastRaw ? resolveAttrTranslation(st.lastRaw.trim(), liveEl) || st.lastRaw : st.lastRaw;
            st.lastTranslated = zh;
            if (titleDesc.get.call(liveEl) !== zh) titleDesc.set.call(liveEl, zh);
          });
          swarmShieldCleanups.push((restoreRaw) => {
            try {
              delete liveEl.title;
            } catch (e) {}
            if (restoreRaw && st.hasRaw) titleDesc.set.call(liveEl, st.lastRaw);
          });
        }

        const swarmTitleEl = document.getElementById('swarm-title');
        if (swarmTitleEl) {
          const st = { hasRaw: false, lastRaw: '', lastTranslated: '' };
          const curTitle = titleDesc.get.call(swarmTitleEl) || '';
          if (curTitle) {
            st.hasRaw = true;
            st.lastRaw = curTitle.replace(/^未命名蜂群(?=\n|$)/, 'Untitled swarm');
          }
          Object.defineProperty(swarmTitleEl, 'title', {
            configurable: true,
            get() {
              const nowT = titleDesc.get.call(swarmTitleEl);
              if (!isUiEnglish() && st.hasRaw && nowT === st.lastTranslated) return st.lastRaw;
              return nowT;
            },
            set(v) {
              const raw = String(v ?? '');
              if (!isUiEnglish() && st.hasRaw && raw === st.lastRaw && titleDesc.get.call(swarmTitleEl) === st.lastTranslated) {
                return;
              }
              const zh = !isUiEnglish() ? raw.replace(/^Untitled swarm(?=\n|$)/, '未命名蜂群') : raw;
              st.lastRaw = raw;
              st.lastTranslated = zh;
              st.hasRaw = true;
              if (titleDesc.get.call(swarmTitleEl) !== zh) titleDesc.set.call(swarmTitleEl, zh);
            }
          });
          swarmShieldRefreshers.push(() => {
            if (!st.hasRaw) return;
            const zh = !isUiEnglish() ? st.lastRaw.replace(/^Untitled swarm(?=\n|$)/, '未命名蜂群') : st.lastRaw;
            st.lastTranslated = zh;
            if (titleDesc.get.call(swarmTitleEl) !== zh) titleDesc.set.call(swarmTitleEl, zh);
          });
          swarmShieldCleanups.push((restoreRaw) => {
            try {
              delete swarmTitleEl.title;
            } catch (e) {}
            if (restoreRaw && st.hasRaw) titleDesc.set.call(swarmTitleEl, st.lastRaw);
          });
        }
      }

      for (let i = 0; i < swarmShieldRefreshers.length; i++) {
        try {
          swarmShieldRefreshers[i]();
        } catch (e) {}
      }
    }

    window.__ag_i18n_observer = new MutationObserver((mutations) => {
      if (isUiEnglish()) return;
      const batchSafeSet = new Set();
      for (let i = 0; i < mutations.length; i++) {
        const m = mutations[i];
        if (m.type === 'characterData') {
          const t = m.target;
          if (!t) continue;
          const rec = origTextMap.get(t);
          if (rec && rec.lastVal === t.nodeValue && rec.ver === PATCH_VERSION) continue;
          if (t.parentElement && !isExcludedElement(t.parentElement, batchSafeSet)) {
            dirtyRoots.add(t);
          }
        } else if (m.type === 'attributes') {
          const el = m.target;
          const attr = m.attributeName;
          const origDataAttr = attr ? ATTR_TO_ORIG[attr] : null;
          if (!el || el.nodeType !== 1 || !origDataAttr) continue;
          if (
            el['__ag_attr_ver_' + attr] === PATCH_VERSION &&
            el.getAttribute(origDataAttr + '-last') === el.getAttribute(attr)
          ) {
            continue;
          }
          if (canTranslateElementAttrs(el, batchSafeSet)) {
            try {
              translateSingleAttr(el, attr, origDataAttr, resolveAttrTranslation);
            } catch (e) {}
          }
        } else if (m.type === 'childList' && m.addedNodes.length > 0) {
          if (m.target && m.target.nodeType === 1 && isExcludedElement(m.target, batchSafeSet)) {
            if (
              m.target.closest &&
              !m.target.closest('pre, code, .monaco-editor, .monaco-diff-editor, .view-lines, .xterm, .code-line .line-content, .code-line .token') &&
              m.target.closest('[data-markdown-root]')
            ) {
              for (let j = 0; j < m.addedNodes.length; j++) {
                const n = m.addedNodes[j];
                if (
                  n.nodeType === 1 &&
                  ((n.matches && n.matches(MARKDOWN_UI_ATTR_SELECTOR)) ||
                    (n.firstElementChild && n.querySelector && n.querySelector(MARKDOWN_UI_ATTR_SELECTOR)))
                ) {
                  dirtyRoots.add(n);
                }
              }
            }
            continue;
          }
          for (let j = 0; j < m.addedNodes.length; j++) {
            const n = m.addedNodes[j];
            if (n.nodeType === 1 || n.nodeType === 3) {
              dirtyRoots.add(n);
            }
          }
        }
      }
      if (dirtyRoots.size > 0) {
        scheduleFlush();
      }
    });

    function applyI18nDomState() {
      if (!document.body) return;
      if (isUiEnglish()) {
        dirtyRoots.clear();
        pending = false;
        if (flushRafId) {
          try {
            cancelAnimationFrame(flushRafId);
          } catch (e) {}
          flushRafId = null;
        }
        if (fallbackTimer) {
          clearTimeout(fallbackTimer);
          fallbackTimer = null;
        }
        if (window.__ag_i18n_observer) {
          try {
            window.__ag_i18n_observer.disconnect();
          } catch (e) {}
        }
        if (IS_SWARM_PLUGIN_FRAME) {
          if (swarmShieldCleanups.length === 0 && typeof window.__ag_cleanup_swarm_dom_shields === 'function') {
            try {
              window.__ag_cleanup_swarm_dom_shields(true);
            } catch (e) {}
          }
          for (let i = 0; i < swarmShieldRefreshers.length; i++) {
            try {
              swarmShieldRefreshers[i]();
            } catch (e) {}
          }
        }
        restoreAllTranslations(document.body);
      } else {
        if (IS_SWARM_PLUGIN_FRAME && swarmShieldCleanups.length === 0) {
          installSwarmDomShields();
        } else if (IS_SWARM_PLUGIN_FRAME) {
          for (let i = 0; i < swarmShieldRefreshers.length; i++) {
            try {
              swarmShieldRefreshers[i]();
            } catch (e) {}
          }
        }
        try {
          scanAndTranslate(document.body);
        } catch (e) {}
        if (window.__ag_i18n_observer) {
          try {
            window.__ag_i18n_observer.disconnect();
            window.__ag_i18n_observer.observe(document.body, I18N_OBS_OPTS);
          } catch (e) {}
        }
      }
      if (typeof window.__ag_sync_lang_toggle_fn === 'function') {
        window.__ag_sync_lang_toggle_fn();
      }
    }
    window.__ag_apply_i18n_dom_state = applyI18nDomState;

    function installNativeContextMenuTranslator() {
      if (IS_SWARM_PLUGIN_FRAME || typeof document === 'undefined') return;
      if (window.__ag_cm_translate_listener) {
        try {
          document.removeEventListener('__ag_cm_req', window.__ag_cm_translate_listener);
        } catch (e) {}
        window.__ag_cm_translate_listener = null;
      }

      const cmDummyBtn = document.createElement('button');
      cmDummyBtn.type = 'button';
      cmDummyBtn.setAttribute('role', 'menuitem');

      const userOverrideExact = new Set();
      const userOverrideCi = new Set();
      if (Array.isArray(boot.i18nOverrideKeys)) {
        for (let i = 0; i < boot.i18nOverrideKeys.length; i++) {
          const ok = String(boot.i18nOverrideKeys[i] || '');
          if (!ok) continue;
          userOverrideExact.add(ok);
          userOverrideCi.add(ok.replace(RE_CURLY_APOS, "'").toLowerCase());
        }
      }
      function hasUserOverrideKey(s) {
        if (userOverrideExact.size === 0 || !s) return false;
        if (userOverrideExact.has(s)) return true;
        const norm = s.replace(RE_CURLY_APOS, "'");
        if (userOverrideExact.has(norm)) return true;
        const c0 = norm.charCodeAt(0);
        return c0 >= 65 && c0 <= 90 && userOverrideCi.has(norm.toLowerCase());
      }
      function lookupUserOverride(s) {
        if (!hasUserOverrideKey(s)) return null;
        const hit = dictLookup(s);
        return typeof hit === 'string' ? hit : null;
      }
      window.__ag_lookup_user_override = lookupUserOverride;

      const CM_SCOPED_DICT = Object.assign(Object.create(null), {
        Back: '后退',
        Forward: '前进',
        Quote: '引用',
        Comment: '评论',
        Hide: '隐藏',
        Standalone: '独立对话',
        'Open In': '打开方式',
        'Open in': '打开方式'
      });

      const FIXED_SUBMENU_ACTION_IDS = new Set([
        'group-new',
        'group-remove',
        'group-outside',
        'group-outside-of-group',
        'project-new',
        'project-remove',
        'project-outside',
        'project-outside-of-project'
      ]);

      const RE_CM_DEFAULT_SUFFIX = /^(.+?)\s*\(Default\)$/i;
      const RE_CM_PIN_ENTIRE = /^(Pin Entire|Unpin)\s+(Project|Workspace|Repository|Repo)$/i;
      const RE_CM_ENTITY_OP = /^(New|Move to|Remove from)\s+(Project|Workspace|Group|Repository|Repo)(\.\.\.|\u2026)?$/i;
      const CM_ENTITY_NOUN_ZH = {
        project: '项目',
        workspace: '工作区',
        group: '分组',
        repository: '仓库',
        repo: '仓库'
      };

      function isUserNamedContextMenuItem(item, parentId) {
        const id = typeof item.id === 'string' ? item.id : '';
        if (
          (parentId === 'move-to-group' || parentId === 'move-to-project') &&
          !FIXED_SUBMENU_ACTION_IDS.has(id)
        ) {
          return true;
        }
        if (
          item.type === 'checkbox' &&
          id &&
          /^(?:group|project)-(?!new$|remove$|outside)/i.test(id)
        ) {
          return true;
        }
        return false;
      }

      function translateSingleContextMenuLabel(rawLabel) {
        if (typeof rawLabel !== 'string' || !rawLabel) return rawLabel;
        const trimmed = rawLabel.trim();
        if (!trimmed) return rawLabel;

        if (hasUserOverrideKey(trimmed)) {
          const userHit = dictLookup(trimmed);
          if (typeof userHit === 'string') {
            return rawLabel.replace(trimmed, () => userHit);
          }
        }

        const scopedHit = CM_SCOPED_DICT[trimmed];
        if (typeof scopedHit === 'string') {
          return rawLabel.replace(trimmed, () => scopedHit);
        }

        const direct = computeTextTranslation(rawLabel, cmDummyBtn);
        if (typeof direct === 'string' && direct !== rawLabel) return direct;

        const mDef = trimmed.match(RE_CM_DEFAULT_SUFFIX);
        if (mDef) {
          const baseRaw = mDef[1].trim();
          const baseZh =
            (hasUserOverrideKey(baseRaw) && dictLookup(baseRaw)) ||
            CM_SCOPED_DICT[baseRaw] ||
            dictLookup(baseRaw) ||
            computeTextTranslation(baseRaw, cmDummyBtn) ||
            baseRaw;
          return rawLabel.replace(trimmed, () => baseZh + '（默认）');
        }

        const mPin = trimmed.match(RE_CM_PIN_ENTIRE);
        if (mPin) {
          const nounZh = CM_ENTITY_NOUN_ZH[mPin[2].toLowerCase()] || mPin[2];
          const verbZh = /^pin/i.test(mPin[1]) ? '置顶整个' : '取消置顶';
          return rawLabel.replace(trimmed, () => verbZh + nounZh);
        }

        const mOp = trimmed.match(RE_CM_ENTITY_OP);
        if (mOp) {
          const nounZh = CM_ENTITY_NOUN_ZH[mOp[2].toLowerCase()] || mOp[2];
          const actLower = mOp[1].toLowerCase();
          const dots = mOp[3] || '';
          const outZh =
            actLower === 'new'
              ? '新建' + nounZh + dots
              : actLower === 'move to'
                ? '移至' + nounZh + dots
                : '从' + nounZh + '移除' + dots;
          return rawLabel.replace(trimmed, () => outZh);
        }

        return rawLabel;
      }

      function translateContextMenuItems(items, parentId = '') {
        if (!Array.isArray(items) || items.length === 0) return items;
        let anyChanged = false;
        const out = new Array(items.length);
        for (let i = 0; i < items.length; i++) {
          const it = items[i];
          if (!it || typeof it !== 'object' || it.type === 'separator') {
            out[i] = it;
            continue;
          }
          const curId = typeof it.id === 'string' ? it.id : '';
          let nextLabel = it.label;
          if (typeof it.label === 'string' && it.label && !isUserNamedContextMenuItem(it, parentId)) {
            nextLabel = translateSingleContextMenuLabel(it.label);
          }
          let nextSub = it.submenu;
          if (Array.isArray(it.submenu) && it.submenu.length > 0) {
            nextSub = translateContextMenuItems(it.submenu, curId);
          }
          if (nextLabel !== it.label || nextSub !== it.submenu) {
            anyChanged = true;
            const copy = Object.assign({}, it, { label: nextLabel });
            if (Array.isArray(it.submenu)) copy.submenu = nextSub;
            out[i] = copy;
          } else {
            out[i] = it;
          }
        }
        return anyChanged ? out : items;
      }

      const onTranslateContextMenuReq = (ev) => {
        if (!ENABLED || isUiEnglish()) return;
        const rawReq = ev && typeof ev.detail === 'string' ? ev.detail : '';
        if (!rawReq) return;
        try {
          const parsed = JSON.parse(rawReq);
          if (Array.isArray(parsed) && parsed.length > 0) {
            const translated = translateContextMenuItems(parsed, '');
            if (translated !== parsed) {
              document.dispatchEvent(new CustomEvent('__ag_cm_res', { detail: JSON.stringify(translated) }));
            }
            return;
          }
          if (
            parsed &&
            typeof parsed === 'object' &&
            typeof parsed.reqId === 'string' &&
            parsed.reqId &&
            Array.isArray(parsed.items) &&
            parsed.items.length > 0
          ) {
            const translated = translateContextMenuItems(parsed.items, '');
            if (translated !== parsed.items) {
              document.dispatchEvent(
                new CustomEvent('__ag_cm_res', {
                  detail: JSON.stringify({ reqId: parsed.reqId, items: translated })
                })
              );
            }
          }
        } catch (e) {}
      };

      document.addEventListener('__ag_cm_req', onTranslateContextMenuReq);
      window.__ag_cm_translate_listener = onTranslateContextMenuReq;
      window.__ag_translate_context_menu_items = translateContextMenuItems;
      window.__ag_cleanup_fns.push(() => {
        if (window.__ag_cm_translate_listener === onTranslateContextMenuReq) {
          try {
            document.removeEventListener('__ag_cm_req', onTranslateContextMenuReq);
          } catch (e) {}
          window.__ag_cm_translate_listener = null;
        }
        if (window.__ag_translate_context_menu_items === translateContextMenuItems) {
          window.__ag_translate_context_menu_items = null;
        }
        if (window.__ag_lookup_user_override === lookupUserOverride) {
          window.__ag_lookup_user_override = null;
        }
      });
    }

    installNativeContextMenuTranslator();

    if (document.body) {
      if (!isUiEnglish()) {
        try {
          const restoredRootSelector = '.code-line .line-content, .code-line .token, .view-lines';
          const excludedCodeNodes = document.body.querySelectorAll(restoredRootSelector);
          for (let i = 0; i < excludedCodeNodes.length; i++) {
            const codeNode = excludedCodeNodes[i];
            if (codeNode.parentElement && codeNode.parentElement.closest(restoredRootSelector)) {
              continue;
            }
            restoreAllTranslations(codeNode);
          }
        } catch (e) {}
      }
      applyI18nDomState();
    }
  } else {
    if (window.__ag_cm_translate_listener) {
      try {
        document.removeEventListener('__ag_cm_req', window.__ag_cm_translate_listener);
      } catch (e) {}
      window.__ag_cm_translate_listener = null;
    }
    window.__ag_translate_context_menu_items = null;
    window.__ag_lookup_user_override = null;
    if (IS_SWARM_PLUGIN_FRAME && typeof window.__ag_cleanup_swarm_dom_shields === 'function') {
      try {
        window.__ag_cleanup_swarm_dom_shields(true);
      } catch (e) {}
    }
    window.__ag_apply_i18n_dom_state = () => {
      if (document.body) restoreAllTranslations(document.body);
    };
    if (document.body) {
      restoreAllTranslations(document.body);
    }
  }

  // 若由 Page.addScriptToEvaluateOnNewDocument 在 <head> 早期触发（此时 document.body === null），
  // 挂载单次 DOMContentLoaded 钩子，确保样式排在原生 <link> 之后，并在 body 就绪后完成监听挂载
  if (document.body) {
    window.__ag_body_ready = true;
  } else {
    window.__ag_body_ready = false;
    window.__ag_dcl_handler = () => {
      window.__ag_dcl_handler = null;
      ensureStylesAtEndOfHead();
      if (document.body) {
        if (window.__ag_theme_mode_observer) {
          try {
            window.__ag_theme_mode_observer.observe(document.body, {
              attributes: true,
              attributeFilter: ['class']
            });
          } catch (e) {}
        } else if (typeof MutationObserver !== 'undefined') {
          try {
            const modeObs = new MutationObserver(() => {
              if (typeof window.__ag_sync_preset_fn === 'function') {
                window.__ag_sync_preset_fn();
              }
            });
            modeObs.observe(document.body, { attributes: true, attributeFilter: ['class'] });
            if (document.documentElement) {
              modeObs.observe(document.documentElement, {
                attributes: true,
                attributeFilter: ['class', 'style', 'data-theme']
              });
            }
            window.__ag_theme_mode_observer = modeObs;
          } catch (e) {}
        }
        if (window.__ag_appearance_toggle_observer) {
          try {
            window.__ag_appearance_toggle_observer.observe(document.body, { childList: true, subtree: true });
          } catch (e) {}
        }
        if (typeof window.__ag_ensure_lang_toggle_fn === 'function') {
          try {
            window.__ag_ensure_lang_toggle_fn(document);
          } catch (e) {}
        }
      }
      syncChuanbanPreset();
      ensureMetricsDomObserver();
      checkRouteAndMountMetrics();
      if (typeof window.__ag_apply_i18n_dom_state === 'function' && document.body) {
        window.__ag_apply_i18n_dom_state();
      } else if (document.body) {
        restoreAllTranslations(document.body);
      }
      window.__ag_body_ready = true;
    };
    window.addEventListener('DOMContentLoaded', window.__ag_dcl_handler, { once: true });
  }

  /* __AG_CONTEXT_MENU_JS_START__ */
  if (!IS_SWARM_PLUGIN_FRAME && window.top === window && ENABLED && MODULES.contextMenu !== false) {
    (() => {
      cleanupContextMenuDom();
      window.__ag_core_context_menu_active = true;

      const MENU_ID = 'ag-custom-context-menu';
      const SUBMENU_ID = 'ag-custom-context-submenu';
      const MOD = '⌘';

      let ideInstalled = false;
      try {
        window.ide?.isInstalled?.().then((v) => {
          ideInstalled = Boolean(v);
        }).catch(() => {});
      } catch (e) {}

      const PASS_THROUGH_SEL =
        '.monaco-editor, .monaco-diff-editor, .xterm, [data-testid="conversation-list-sidebar"], [data-testid="conversation-row-sidebar"], [data-testid="conversation-row-history"], [data-testid^="sidebar-agent-row-"], .agy-titlebar, header, nav, [role="menubar"], [role="tablist"], [role="tab"]';
      const EDITABLE_SEL =
        '[data-lexical-editor="true"], [contenteditable="true"], textarea, input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="color"]):not([type="button"]):not([type="submit"]):not([type="reset"]):not([type="file"])';
      const COMPOSER_SEL =
        '[id="antigravity.agentSidePanelInputBox"], [data-testid="side-question-tab-composer"], [data-side-panel-composer], .surface-composer';
      const CHAT_ZONE_SEL =
        '[data-markdown-root], [data-testid="conversation-view"], [data-testid="user-message-content"], [data-testid="side-question-tab-content"], [data-testid="side-question-tab-conversation"], [data-testid="subagent-tab-conversation"], [data-main-content-body], .agy-user-bubble, .prose, .markdown, article';
      const FILE_HINT_SEL =
        '.inline-pill, [class*="file-title"], [class*="file-path"], [data-testid="doc-row-title"], [data-testid="overview-panel-host"], [data-side-panel-body]';
      const FILE_CLICKABLE_SEL =
        'a, button, [role="button"], [role="listitem"], [role="treeitem"], .inline-pill, [class*="file-title"], [class*="cursor-pointer"]';

      const POSIX_ABS_RE =
        /^\/(?:(?:Users|Volumes|Applications|Library|System|Network|Developer|private|home|root|var|tmp|opt|etc|mnt|media|srv|usr|run|nix|workspaces?|app|apps|data|code|projects?|repos?|work|src|scratch|storage)\/[^\0\r\n]+|(?!(?:\/|c\/[0-9a-fA-F-]{8,}(?:\/|$)|api\/))[A-Za-z0-9._-]+\/(?:[^\0\r\n/]+\/)*[^\0\r\n/]+\.[A-Za-z0-9]{1,16}(?::\d+(?::\d+)?|#[Ll]\d+(?:-[Ll]?\d+)?)?)/;

      const isAbsolutePath = (str) => typeof str === 'string' && POSIX_ABS_RE.test(str.trim());
      const isFileOrUri = (str) => typeof str === 'string' && (/^(?:file|vscode-file):\/\//i.test(str.trim()) || isAbsolutePath(str));

      function parseLineAnchor(hashStr) {
        const m = hashStr ? String(hashStr).match(/^#?L(\d+)(?:-L?(\d+))?/i) : null;
        if (!m) return { lineStart: null, lineEnd: null };
        const lineStart = Number(m[1]);
        const lineEnd = m[2] ? Number(m[2]) : null;
        return {
          lineStart: Number.isFinite(lineStart) ? lineStart : null,
          lineEnd: Number.isFinite(lineEnd) ? lineEnd : null
        };
      }

      function normalizeFileInput(rawInput) {
        if (typeof rawInput !== 'string') return null;
        let raw = rawInput.trim();
        if (!raw) return null;

        let lineStart = null;
        let lineEnd = null;
        let cleanFileUrl = '';
        let fsPath = '';

        if (/^(?:file|vscode-file):\/\//i.test(raw)) {
          let u;
          try {
            u = new URL(raw);
          } catch (e) {
            return null;
          }
          if (u.hash) ({ lineStart, lineEnd } = parseLineAnchor(u.hash));
          if (u.protocol.toLowerCase() === 'file:' && u.hostname && u.hostname.toLowerCase() !== 'localhost') {
            return null;
          }
          let pathname = u.pathname || '';
          if (u.protocol.toLowerCase() === 'vscode-file:') {
            pathname = pathname.replace(/^\/vscode-app(?=\/)/i, '');
          }
          if (!pathname || pathname === '/') return null;
          try {
            fsPath = decodeURIComponent(pathname);
          } catch (e) {
            fsPath = pathname;
          }
          cleanFileUrl = `file://${pathname}`;
        } else if (isAbsolutePath(raw)) {
          const hashMatch = raw.match(/^(.*?\S)(#L\d+(?:-L?\d+)?)$/i);
          if (hashMatch && isAbsolutePath(hashMatch[1])) {
            const parsedHash = parseLineAnchor(hashMatch[2]);
            if (parsedHash.lineStart) {
              raw = hashMatch[1];
              lineStart = parsedHash.lineStart;
              lineEnd = parsedHash.lineEnd;
            }
          } else {
            const lineMatch = raw.match(/^(.*?\S):(\d+)(?::\d+)?$/);
            if (lineMatch && isAbsolutePath(lineMatch[1])) {
              raw = lineMatch[1];
              const parsedLine = Number(lineMatch[2]);
              if (Number.isFinite(parsedLine)) lineStart = parsedLine;
            }
          }
          const cleanPosix = raw.replace(/\/+/g, '/');
          fsPath = cleanPosix;
          cleanFileUrl = `file://${cleanPosix.split('/').map((seg) => encodeURIComponent(seg)).join('/')}`;
        } else {
          return null;
        }

        const baseParts = fsPath.split('/').filter(Boolean);
        const fileName = baseParts.length > 0 ? baseParts[baseParts.length - 1] : fsPath;
        if (!fileName) return null;
        const lineLabel = !lineStart ? '' : lineEnd && lineEnd !== lineStart ? `L${lineStart}-${lineEnd}` : `L${lineStart}`;
        return { fsPath, cleanFileUrl, fileName, lineStart, lineEnd, lineLabel };
      }

      function buildEditorUri(scheme, fsPath, line) {
        const encoded = String(fsPath || '').split('/').map((seg) => encodeURIComponent(seg)).join('/');
        const normalized = encoded.startsWith('/') ? encoded : `/${encoded}`;
        return `${scheme}://file${normalized}${line ? `:${line}:1` : ''}`;
      }

      function extractCandidateFromValue(val, depth = 0) {
        if (!val || depth > 2) return null;
        if (typeof val === 'string') return isFileOrUri(val) ? val : null;
        if (typeof val === 'object') {
          if (val.scheme === 'file' || val.scheme === 'vscode-file') {
            if (typeof val.fsPath === 'string' && isAbsolutePath(val.fsPath)) return val.fsPath;
            if (typeof val.path === 'string' && isAbsolutePath(val.path)) return val.path;
          }
          for (const k of ['uri', 'fileUri', 'href', 'filePath', 'fullPath', 'absPath', 'absolutePath', 'fsPath', 'path']) {
            if (k === 'href' && typeof val[k] === 'string' && !/^(?:file|vscode-file):\/\//i.test(val[k].trim())) continue;
            const hit = extractCandidateFromValue(val[k], depth + 1);
            if (hit) return hit;
          }
          for (const nestedKey of ['file', 'item', 'node', 'entry']) {
            if (val[nestedKey] && typeof val[nestedKey] === 'object') {
              const hit = extractCandidateFromValue(val[nestedKey], depth + 1);
              if (hit) return hit;
            }
          }
        }
        return null;
      }

      function resolveFileTarget(target) {
        let el = target;
        for (let i = 0; i < 6 && el && el instanceof Element; i++) {
          if (el === document.body || el.matches('[data-testid="conversation-view"], [data-main-content-body], [data-side-panel-body]')) break;
          const rawHref = el.tagName === 'A' ? el.getAttribute('href') : null;
          const safeHref = rawHref && /^(?:file|vscode-file):\/\//i.test(rawHref.trim()) ? rawHref : null;
          const candidates = [el.getAttribute('data-uri'), safeHref, el.getAttribute('data-file-path'), el.getAttribute('data-path')];
          if (el.matches('.inline-pill, [class*="file-title"], [class*="file-path"], [data-testid="doc-row-title"]')) {
            const title = el.getAttribute('title');
            if (isAbsolutePath(title)) candidates.push(title);
          }
          for (const c of candidates) {
            const parsed = normalizeFileInput(c);
            if (parsed) return { ...parsed, clickableEl: el.closest(FILE_CLICKABLE_SEL) || el };
          }
          el = el.parentElement;
        }
        if (!target.closest(FILE_HINT_SEL)) return null;
        if (!target.closest('.inline-pill, [class*="file-title"], [class*="file-path"], [data-testid="doc-row-title"], button, a, [role="button"], [role="listitem"], [role="treeitem"], li, [class*="cursor-pointer"]')) {
          return null;
        }
        el = target;
        for (let d = 0; d < 5 && el && el instanceof Element; d++) {
          if (el === document.body || el.matches('[data-testid="overview-panel-host"], [data-side-panel-body], [data-testid="conversation-view"], [data-main-content-body]')) break;
          const keys = Object.keys(el);
          let fKey = null;
          for (let i = 0; i < keys.length; i++) {
            if (keys[i].startsWith('__reactFiber$') || keys[i].startsWith('__reactInternalInstance$')) {
              fKey = keys[i];
              break;
            }
          }
          if (fKey) {
            let fiber = el[fKey];
            for (let f = 0; f < 6 && fiber; f++) {
              const props = fiber.memoizedProps;
              if (props && typeof props === 'object') {
                const parsed = normalizeFileInput(extractCandidateFromValue(props, 0));
                if (parsed) return { ...parsed, clickableEl: el.closest(FILE_CLICKABLE_SEL) || el };
              }
              fiber = fiber.return;
            }
          }
          el = el.parentElement;
        }
        return null;
      }

      const ICONS = {
        fileOpen: '<path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><polyline points="14 2 14 8 20 8"/>',
        openIn: '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>',
        folder: '<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>',
        path: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M9.5 16.5 14.5 11.5"/>',
        copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
        globe: '<circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>',
        link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
        code: '<polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/>',
        cut: '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><line x1="20" y1="4" x2="8.12" y2="15.88"/><line x1="14.47" y1="14.48" x2="20" y2="20"/><line x1="8.12" y1="8.12" x2="12" y2="12"/>',
        paste: '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/>',
        selectAll: '<path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/><line x1="8" y1="12" x2="16" y2="12"/>',
        image: '<rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/>',
        download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
        amark: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>'
      };

      function createSvg(className, strokeWidth, body) {
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('class', className);
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('fill', 'none');
        svg.setAttribute('stroke', 'currentColor');
        svg.setAttribute('stroke-width', strokeWidth);
        svg.setAttribute('stroke-linecap', 'round');
        svg.setAttribute('stroke-linejoin', 'round');
        svg.setAttribute('aria-hidden', 'true');
        svg.innerHTML = body;
        return svg;
      }

      function getDetectedExternalEditors(isSsh) {
        const list = [];
        const seen = new Set();
        const addEditor = (item, viaUri) => {
          if (!item || typeof item !== 'object') return;
          const label = typeof item.label === 'string' ? item.label.trim() : '';
          const rawId = typeof item.id === 'string' ? item.id.trim().toLowerCase() : '';
          const rawScheme = typeof item.scheme === 'string' ? item.scheme.trim() : '';
          const validScheme = /^[a-z][a-z0-9+.-]*$/i.test(rawScheme) ? rawScheme : '';
          const key = rawId || validScheme.toLowerCase();
          if (!label || !key || seen.has(key) || (viaUri && !validScheme)) return;
          seen.add(key);
          list.push({ id: key, label, scheme: validScheme, viaUri: Boolean(viaUri) });
        };
        if (ideInstalled) addEditor({ id: 'antigravity', label: 'Antigravity IDE', scheme: 'antigravity' }, true);
        if (!isSsh) {
          for (const ed of Array.isArray(boot.installedEditors) ? boot.installedEditors : []) addEditor(ed, false);
          for (const ed of Array.isArray(boot.config?.installedEditors) ? boot.config.installedEditors : []) addEditor(ed, true);
        }
        return list;
      }

      function openInExternalEditor(ed, file, isSsh) {
        if (!ed || !file) return;
        if (!ed.viaUri && !isSsh && typeof window.__agOpenInEditor === 'function') {
          return window.__agOpenInEditor(JSON.stringify({ id: ed.id, fileUrl: file.cleanFileUrl, line: file.lineStart || 0 }));
        }
        if (ed.scheme) return openExternalUri(buildEditorUri(ed.scheme, file.fsPath, file.lineStart));
      }

      function contextStrings() {
        const en = isUiEnglish();
        const tr = (enStr, zhStr) => {
          if (en) return enStr;
          const ov = typeof window.__ag_lookup_user_override === 'function' ? window.__ag_lookup_user_override(enStr) : null;
          return typeof ov === 'string' && ov ? ov : zhStr;
        };
        return {
          openInAmark: tr('Open in Amark', '用 Amark 打开'),
          openInEditor: tr('Open in Editor', '在编辑器中打开'),
          openPreview: tr('Open Preview', '在预览面板中打开'),
          openIn: tr('Open In', '打开方式'),
          openInSingle: (label) => (en ? `Open in ${label}` : `在 ${label} 中打开`),
          revealInOs: tr('Reveal in Finder', '在访达中显示'),
          copyPath: tr('Copy Path', '复制路径'),
          copyFileName: tr('Copy File Name', '复制文件名'),
          copyBrowserUrl: tr('Copy Browser URL', '复制浏览器地址'),
          openInBrowser: tr('Open in Browser', '在浏览器中打开'),
          copyLink: tr('Copy Link', '复制链接'),
          copySelection: tr('Copy Selection', '复制选中文本'),
          copyLinkText: tr('Copy Link Text', '复制链接文字'),
          copy: tr('Copy', '复制'),
          copyCodeBlock: tr('Copy Code Block', '复制代码块'),
          copyImage: tr('Copy Image', '复制图片'),
          saveImage: tr('Save Image', '另存图片'),
          openImageInBrowser: tr('Open Image in Browser', '在浏览器中打开图片'),
          copyImageUrl: tr('Copy Image Address', '复制图片地址'),
          cut: tr('Cut', '剪切'),
          paste: tr('Paste', '粘贴'),
          selectAll: tr('Select All', '全选')
        };
      }

      function openExternalUri(uri) {
        if (!uri) return;
        if (window.electronNative && typeof window.electronNative.openExternal === 'function') {
          return window.electronNative.openExternal(uri);
        }
        window.open(uri, '_blank', 'noopener,noreferrer');
      }

      async function copyText(text) {
        if (!text) return false;
        try {
          if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            await navigator.clipboard.writeText(text);
            return true;
          }
        } catch (e) {}
        try {
          const ta = document.createElement('textarea');
          ta.value = text;
          ta.style.cssText = 'position:fixed;left:-9999px;top:-9999px;opacity:0';
          document.body.appendChild(ta);
          ta.focus({ preventScroll: true });
          ta.select();
          const ok = document.execCommand('copy');
          ta.remove();
          return ok;
        } catch (e) {
          return false;
        }
      }

      function resolveChatImageTarget(target) {
        const img = target?.closest?.('img');
        if (!img || img.closest('[aria-hidden="true"], .inline-pill, [data-ag-metrics-pill], #ag-live-metrics-pill')) return null;
        const rawSrc = String(img.currentSrc || img.getAttribute('src') || '').trim();
        if (!rawSrc) return null;
        if (img.closest('button, [role="button"], summary, select')) {
          const rect = typeof img.getBoundingClientRect === 'function' ? img.getBoundingClientRect() : { width: 0, height: 0 };
          if (Math.max(rect.width || 0, img.naturalWidth || 0) < 32 || Math.max(rect.height || 0, img.naturalHeight || 0) < 32) return null;
        }
        return { img, src: rawSrc, localFile: normalizeFileInput(rawSrc) };
      }

      function deriveImageDownloadName(rawSrc, mimeType = '') {
        const m = String(mimeType || '').toLowerCase();
        const extFromMime = m.includes('jpeg') || m.includes('jpg') ? 'jpg' : m.includes('webp') ? 'webp' : m.includes('gif') ? 'gif' : m.includes('svg') ? 'svg' : 'png';
        const local = normalizeFileInput(rawSrc);
        if (local?.fileName) return local.fileName.replace(/[\\/:*?"<>|\0]+/g, '_');
        const dm = String(rawSrc || '').match(/^data:image\/([a-z0-9+.-]+)/i);
        if (dm) {
          const sub = dm[1].toLowerCase().split('+')[0];
          return `image.${sub === 'jpeg' ? 'jpg' : sub || extFromMime}`;
        }
        try {
          const u = new URL(rawSrc, window.location?.href || 'https://localhost');
          const segs = String(u.pathname || '').split('/').filter(Boolean);
          const clean = (segs.length > 0 ? decodeURIComponent(segs[segs.length - 1]) : '').replace(/[\\/:*?"<>|\0]+/g, '_');
          if (clean) return /\.[a-z0-9]{2,5}$/i.test(clean) ? clean : `${clean}.${extFromMime}`;
        } catch (e) {}
        return `image.${extFromMime}`;
      }

      function renderImgElementToPngBlob(imgEl) {
        if (!imgEl || !imgEl.complete || !(imgEl.naturalWidth > 0) || !(imgEl.naturalHeight > 0)) return Promise.resolve(null);
        try {
          const canvas = document.createElement('canvas');
          canvas.width = imgEl.naturalWidth;
          canvas.height = imgEl.naturalHeight;
          const ctx = canvas.getContext('2d');
          if (!ctx) return Promise.resolve(null);
          ctx.drawImage(imgEl, 0, 0);
          return new Promise((resolve) => {
            try {
              canvas.toBlob((blob) => resolve(blob || null), 'image/png');
            } catch (e) {
              resolve(null);
            }
          });
        } catch (e) {
          return Promise.resolve(null);
        }
      }

      async function copyImageToClipboard(imgEl, rawSrc) {
        if (navigator.clipboard && typeof navigator.clipboard.write === 'function' && typeof ClipboardItem === 'function') {
          try {
            let pngBlob = await renderImgElementToPngBlob(imgEl);
            if (!pngBlob && rawSrc && typeof fetch === 'function') {
              try {
                const resp = await fetch(rawSrc);
                if (resp.ok) {
                  const blob = await resp.blob();
                  if (blob.type === 'image/png') {
                    pngBlob = blob;
                  } else if (typeof createImageBitmap === 'function') {
                    const bmp = await createImageBitmap(blob);
                    const c = document.createElement('canvas');
                    c.width = bmp.width;
                    c.height = bmp.height;
                    const ctx = c.getContext('2d');
                    if (ctx) {
                      ctx.drawImage(bmp, 0, 0);
                      pngBlob = await new Promise((res) => c.toBlob((b) => res(b || null), 'image/png'));
                    }
                    bmp.close?.();
                  }
                }
              } catch (e) {}
            }
            if (pngBlob) {
              await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
              return true;
            }
          } catch (e) {}
        }
        if (imgEl && window.getSelection && document.createRange) {
          const sel = window.getSelection();
          if (sel) {
            const saved = Array.from({ length: sel.rangeCount }, (_, i) => sel.getRangeAt(i).cloneRange());
            try {
              const range = document.createRange();
              range.selectNode(imgEl);
              sel.removeAllRanges();
              sel.addRange(range);
              if (document.execCommand('copy')) return true;
            } catch (e) {
            } finally {
              try {
                sel.removeAllRanges();
                for (const r of saved) sel.addRange(r);
              } catch (e) {}
            }
          }
        }
        return false;
      }

      async function saveImageTarget(imgEl, rawSrc) {
        let blob = null;
        if (rawSrc && typeof fetch === 'function') {
          try {
            const resp = await fetch(rawSrc);
            if (resp.ok) blob = await resp.blob();
          } catch (e) {}
        }
        if (!blob) blob = await renderImgElementToPngBlob(imgEl);
        if (blob && typeof URL?.createObjectURL === 'function' && document.body) {
          const objUrl = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = objUrl;
          a.download = deriveImageDownloadName(rawSrc, blob.type);
          a.style.display = 'none';
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => {
            try {
              URL.revokeObjectURL(objUrl);
            } catch (e) {}
          }, 15000);
          return true;
        }
        if (/^https?:/i.test(rawSrc)) {
          openExternalUri(rawSrc);
          return true;
        }
        return false;
      }

      function buildImageActionItems(imgTarget, t, opts = {}) {
        const { img, src, localFile } = imgTarget;
        const isSsh = Boolean(window.sshRemote && window.sshRemote.kind === 'ssh');
        const items = [
          { label: t.copyImage, icon: 'image', onSelect: () => copyImageToClipboard(img, src) },
          { label: t.saveImage, icon: 'download', onSelect: () => saveImageTarget(img, src) }
        ];
        if (localFile) {
          if (!isSsh && /\.svg$/i.test(localFile.fileName) && typeof window.__agOpenInBrowser === 'function') {
            items.push({ label: t.openInBrowser, icon: 'globe', onSelect: () => window.__agOpenInBrowser(localFile.cleanFileUrl) });
          }
          if (!isSsh && typeof window.electronNative?.revealInFilePicker === 'function') {
            items.push({ label: t.revealInOs, icon: 'folder', onSelect: () => window.electronNative.revealInFilePicker(localFile.cleanFileUrl) });
          }
          items.push({ type: 'separator' }, { label: t.copyPath, icon: 'path', onSelect: () => copyText(localFile.fsPath) });
        } else {
          if (/^https?:/i.test(src)) {
            items.push({ label: t.openImageInBrowser, icon: 'globe', onSelect: () => openExternalUri(src) });
          }
          if (/^(?:https?:|data:)/i.test(src) && src !== opts.skipDuplicateHref) {
            items.push({ type: 'separator' }, { label: t.copyImageUrl, icon: 'link', onSelect: () => copyText(src) });
          }
        }
        return items;
      }

      function extractPreCodeText(pre) {
        if (!pre) return '';
        const codeEl = pre.querySelector('code');
        if (codeEl) return (codeEl.innerText || codeEl.textContent || '').replace(/\n$/, '');
        const clone = pre.cloneNode(true);
        clone.querySelectorAll('button, [role="button"]').forEach((b) => b.remove());
        return (clone.innerText || clone.textContent || '').replace(/\n$/, '');
      }

      function getSelectionInside(root) {
        const sel = window.getSelection ? window.getSelection() : null;
        if (!sel || sel.rangeCount === 0) return { text: '', range: null };
        const range = sel.getRangeAt(0);
        if (root && !root.contains(range.commonAncestorContainer)) return { text: '', range: null };
        return { text: sel.toString(), range: range.cloneRange() };
      }

      function captureEditableSnapshot(editable) {
        const isInput = editable.tagName === 'TEXTAREA' || editable.tagName === 'INPUT';
        if (isInput) {
          const start = typeof editable.selectionStart === 'number' ? editable.selectionStart : editable.value.length;
          const end = typeof editable.selectionEnd === 'number' ? editable.selectionEnd : start;
          return {
            editable,
            isInput: true,
            start,
            end,
            selectedText: editable.value.slice(start, end),
            readOnly: Boolean(editable.readOnly || editable.disabled),
            hasContent: editable.value.length > 0,
            range: null
          };
        }
        if (document.activeElement !== editable) {
          try {
            editable.focus({ preventScroll: true });
          } catch (e) {}
        }
        const { text, range } = getSelectionInside(editable);
        const hasContent =
          Boolean((editable.innerText || editable.textContent || '').trim()) ||
          Boolean(editable.querySelector('[data-lexical-decorator="true"], img, span[data-lexical-text="true"]'));
        return { editable, isInput: false, start: 0, end: 0, selectedText: text, readOnly: editable.getAttribute('contenteditable') === 'false', hasContent, range };
      }

      function restoreEditableSelection(snap) {
        try {
          snap.editable.focus({ preventScroll: true });
        } catch (e) {}
        if (snap.isInput) {
          try {
            snap.editable.setSelectionRange(snap.start, snap.end);
          } catch (e) {}
          return;
        }
        if (snap.range && window.getSelection) {
          const sel = window.getSelection();
          if (sel) {
            try {
              sel.removeAllRanges();
              sel.addRange(snap.range);
            } catch (e) {}
          }
        }
      }

      function setNativeInputText(el, start, end, text) {
        const proto = el.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement?.prototype : window.HTMLInputElement?.prototype;
        const setter = proto ? Object.getOwnPropertyDescriptor(proto, 'value')?.set : null;
        const nextVal = el.value.slice(0, start) + text + el.value.slice(end);
        if (setter) setter.call(el, nextVal);
        else el.value = nextVal;
        const caret = start + text.length;
        try {
          el.setSelectionRange(caret, caret);
        } catch (e) {}
        el.dispatchEvent(new Event('input', { bubbles: true }));
      }

      async function performCut(snap) {
        if (snap.readOnly || !snap.selectedText) return;
        restoreEditableSelection(snap);
        let ok = false;
        try {
          ok = document.execCommand('cut');
        } catch (e) {}
        if (!ok) {
          await copyText(snap.selectedText);
          if (snap.isInput) {
            let deleted = false;
            try {
              deleted = document.execCommand('insertText', false, '');
            } catch (e) {}
            if (!deleted) setNativeInputText(snap.editable, snap.start, snap.end, '');
          } else {
            try {
              document.execCommand('delete');
            } catch (e) {}
          }
        }
      }

      async function performCopy(snap) {
        if (!snap.selectedText) return;
        restoreEditableSelection(snap);
        let ok = false;
        try {
          ok = document.execCommand('copy');
        } catch (e) {}
        if (!ok) await copyText(snap.selectedText);
      }

      async function performPaste(snap) {
        if (snap.readOnly) return;
        restoreEditableSelection(snap);
        if (navigator.clipboard && typeof navigator.clipboard.read === 'function') {
          try {
            for (const item of await navigator.clipboard.read()) {
              const imgType = item.types.find((t) => t.startsWith('image/'));
              if (imgType) {
                const blob = await item.getType(imgType);
                const ext = imgType.split('/')[1]?.split('+')[0] || 'png';
                const dt = new DataTransfer();
                dt.items.add(new File([blob], `clipboard.${ext}`, { type: imgType }));
                snap.editable.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
                return;
              }
            }
          } catch (e) {}
        }
        let text = '';
        try {
          if (navigator.clipboard && typeof navigator.clipboard.readText === 'function') {
            text = await navigator.clipboard.readText();
          }
        } catch (e) {}
        if (!text) return;
        restoreEditableSelection(snap);
        if (snap.isInput) {
          let inserted = false;
          try {
            inserted = document.execCommand('insertText', false, text);
          } catch (e) {}
          if (!inserted) setNativeInputText(snap.editable, snap.start, snap.end, text);
          return;
        }
        let handled = false;
        try {
          const dt = new DataTransfer();
          dt.setData('text/plain', text);
          const ev = new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true });
          handled = !snap.editable.dispatchEvent(ev) || ev.defaultPrevented;
        } catch (e) {}
        if (!handled) {
          try {
            document.execCommand('insertText', false, text);
          } catch (e) {}
        }
      }

      function performSelectAll(snap) {
        try {
          snap.editable.focus({ preventScroll: true });
        } catch (e) {}
        if (snap.isInput) {
          try {
            snap.editable.select();
          } catch (e) {}
          return;
        }
        let ok = false;
        try {
          ok = document.execCommand('selectAll');
        } catch (e) {}
        if (!ok && window.getSelection) {
          try {
            const range = document.createRange();
            range.selectNodeContents(snap.editable);
            const sel = window.getSelection();
            if (sel) {
              sel.removeAllRanges();
              sel.addRange(range);
            }
          } catch (e) {}
        }
      }

      let menuEl = null;
      let subMenuEl = null;
      let subOwnerBtn = null;
      let activeIndex = -1;
      let subActiveIndex = -1;
      let inSubmenu = false;
      let itemButtons = [];
      let subItemButtons = [];
      let dismissListenersBound = false;
      const SCROLL_DISMISS_OPTS = { capture: true, passive: true };

      function bindMenuDismissListeners() {
        if (dismissListenersBound) return;
        dismissListenersBound = true;
        window.addEventListener('pointerdown', onPointerDown, true);
        window.addEventListener('keydown', onKeyDown, true);
        window.addEventListener('blur', onDismiss);
        window.addEventListener('resize', onDismiss);
        window.addEventListener('scroll', onDismiss, SCROLL_DISMISS_OPTS);
      }

      function unbindMenuDismissListeners() {
        if (!dismissListenersBound) return;
        dismissListenersBound = false;
        window.removeEventListener('pointerdown', onPointerDown, true);
        window.removeEventListener('keydown', onKeyDown, true);
        window.removeEventListener('blur', onDismiss);
        window.removeEventListener('resize', onDismiss);
        window.removeEventListener('scroll', onDismiss, SCROLL_DISMISS_OPTS);
      }

      function closeSubmenu() {
        subMenuEl?.remove();
        subMenuEl = null;
        subOwnerBtn?.removeAttribute('data-sub-open');
        subOwnerBtn = null;
        subItemButtons = [];
        subActiveIndex = -1;
        inSubmenu = false;
      }

      function closeMenu() {
        closeSubmenu();
        menuEl?.remove();
        menuEl = null;
        activeIndex = -1;
        itemButtons = [];
        unbindMenuDismissListeners();
        if (typeof window.__ag_set_ctxmenu_style_active === 'function') {
          window.__ag_set_ctxmenu_style_active(false);
        }
      }

      function setActiveInList(buttons, nextIdx, assignIdx) {
        if (!buttons.length) return;
        for (let i = 0; i < buttons.length; i++) {
          if (i === nextIdx) buttons[i].setAttribute('data-active', '1');
          else buttons[i].removeAttribute('data-active');
        }
        assignIdx(nextIdx);
      }

      function moveInList(buttons, curIdx, delta, assignIdx) {
        if (!buttons.length) return -1;
        let idx = curIdx;
        for (let step = 0; step < buttons.length; step++) {
          idx = idx === -1 ? (delta > 0 ? 0 : buttons.length - 1) : (idx + delta + buttons.length) % buttons.length;
          if (buttons[idx].getAttribute('aria-disabled') !== 'true') {
            setActiveInList(buttons, idx, assignIdx);
            return idx;
          }
        }
        return -1;
      }

      function runMenuAction(fn) {
        try {
          const res = fn?.();
          if (res && typeof res.catch === 'function') res.catch(() => {});
        } catch (err) {}
      }

      function buildCardDom(id, items, isSubmenu) {
        const card = document.createElement('div');
        card.id = id;
        card.className = 'ag-ctx-card';
        card.setAttribute('role', 'menu');
        card.setAttribute('data-ag-token-ui', '1');
        card.setAttribute('data-ag-context-menu', '1');
        card.style.cssText = 'visibility:hidden;left:0px;top:0px';
        card.addEventListener('mousedown', (ev) => ev.preventDefault());

        const buttons = [];
        for (const item of items) {
          if (item.type === 'header') {
            const hdr = document.createElement('div');
            hdr.className = 'ag-ctx-header';
            hdr.textContent = item.label;
            hdr.title = item.title || item.label;
            card.appendChild(hdr);
            continue;
          }
          if (item.type === 'separator') {
            const sep = document.createElement('div');
            sep.className = 'ag-ctx-sep';
            sep.setAttribute('role', 'separator');
            card.appendChild(sep);
            continue;
          }

          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'ag-ctx-item';
          btn.setAttribute('role', 'menuitem');
          if (item.disabled) btn.setAttribute('aria-disabled', 'true');
          const hasSub = Array.isArray(item.submenu) && item.submenu.length > 0;
          if (hasSub) btn.setAttribute('aria-haspopup', 'menu');

          const lead = document.createElement('span');
          lead.className = 'ag-ctx-lead';
          if (item.icon) lead.appendChild(createSvg('ag-ctx-icon', '1.65', ICONS[item.icon] || ICONS.copy));
          const label = document.createElement('span');
          label.className = 'ag-ctx-label';
          label.textContent = item.label;
          lead.appendChild(label);
          btn.appendChild(lead);

          if (hasSub) {
            btn.appendChild(createSvg('ag-ctx-chevron', '2', '<polyline points="9 18 15 12 9 6"/>'));
          } else if (item.kbd) {
            const kbd = document.createElement('span');
            kbd.className = 'ag-ctx-kbd';
            kbd.textContent = item.kbd;
            btn.appendChild(kbd);
          }

          btn.__agOnSelect = item.onSelect;
          btn.__agSubmenu = hasSub ? item.submenu : null;
          btn.addEventListener('mousedown', (ev) => ev.preventDefault());
          btn.addEventListener('mouseenter', () => {
            const idx = buttons.indexOf(btn);
            if (isSubmenu) {
              inSubmenu = true;
              if (!item.disabled && idx !== -1) setActiveInList(subItemButtons, idx, (v) => (subActiveIndex = v));
              return;
            }
            inSubmenu = false;
            if (!item.disabled && idx !== -1) setActiveInList(itemButtons, idx, (v) => (activeIndex = v));
            if (btn.__agSubmenu && !item.disabled) openSubmenu(btn, btn.__agSubmenu, false);
            else closeSubmenu();
          });
          btn.addEventListener('click', (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            if (item.disabled) return;
            if (btn.__agSubmenu) {
              openSubmenu(btn, btn.__agSubmenu, true);
              return;
            }
            closeMenu();
            runMenuAction(item.onSelect);
          });

          buttons.push(btn);
          card.appendChild(btn);
        }
        return { card, buttons };
      }

      function openSubmenu(ownerBtn, subItems, focusFirst) {
        if (subOwnerBtn === ownerBtn && subMenuEl) {
          if (focusFirst) {
            inSubmenu = true;
            moveInList(subItemButtons, -1, 1, (v) => (subActiveIndex = v));
          }
          return;
        }
        closeSubmenu();
        if (!subItems?.length || !document.body) return;
        const { card, buttons } = buildCardDom(SUBMENU_ID, subItems, true);
        document.body.appendChild(card);
        subMenuEl = card;
        subOwnerBtn = ownerBtn;
        subItemButtons = buttons;
        ownerBtn.setAttribute('data-sub-open', '1');

        const parentRect = ownerBtn.getBoundingClientRect();
        const subRect = card.getBoundingClientRect();
        const vw = window.innerWidth || document.documentElement.clientWidth || 1200;
        const vh = window.innerHeight || document.documentElement.clientHeight || 800;
        let left = parentRect.right + 4;
        if (left + subRect.width > vw - 8) left = Math.max(8, parentRect.left - subRect.width - 4);
        let top = parentRect.top - 4;
        if (top + subRect.height > vh - 8) top = Math.max(8, vh - subRect.height - 8);
        card.style.left = `${Math.round(left)}px`;
        card.style.top = `${Math.round(Math.max(8, top))}px`;
        card.style.visibility = '';
        if (focusFirst) {
          inSubmenu = true;
          moveInList(subItemButtons, -1, 1, (v) => (subActiveIndex = v));
        }
        requestAnimationFrame(() => {
          if (subMenuEl === card) card.setAttribute('data-open', '1');
        });
      }

      function openMenu(items, clientX, clientY) {
        closeMenu();
        if (!items?.length || !document.body) return;
        if (typeof window.__ag_set_ctxmenu_style_active === 'function') {
          window.__ag_set_ctxmenu_style_active(true);
        }
        const { card, buttons } = buildCardDom(MENU_ID, items, false);
        document.body.appendChild(card);
        menuEl = card;
        itemButtons = buttons;
        bindMenuDismissListeners();

        const rect = card.getBoundingClientRect();
        const vw = window.innerWidth || document.documentElement.clientWidth || 1200;
        const vh = window.innerHeight || document.documentElement.clientHeight || 800;
        const left = clientX + rect.width > vw - 8 ? Math.max(8, clientX - rect.width) : Math.max(8, clientX);
        const top = clientY + rect.height > vh - 8 ? Math.max(8, clientY - rect.height) : Math.max(8, clientY);
        card.style.left = `${Math.round(left)}px`;
        card.style.top = `${Math.round(top)}px`;
        card.style.visibility = '';
        requestAnimationFrame(() => {
          if (menuEl === card) card.setAttribute('data-open', '1');
        });
      }

      function buildFileMenuItems(file, t) {
        const isHtml = /\.html?$/i.test(file.fileName);
        const isBrowserPreviewable = /\.(html?|pdf|svg)$/i.test(file.fileName);
        const isSsh = Boolean(window.sshRemote && window.sshRemote.kind === 'ssh');
        const items = [
          { type: 'header', label: file.lineLabel ? `${file.fileName} · ${file.lineLabel}` : file.fileName, title: file.fsPath },
          { type: 'separator' }
        ];
        const isAmarkDoc = Boolean(
          boot.amarkInstalled &&
            !isSsh &&
            /\.(?:md|markdown|mdown|mkd|mdx|txt)$/i.test(file.fileName)
        );
        const isNativeMdClaimed = /\.(?:md|markdown|mdown|mkd|mdx)$/i.test(file.fileName);
        if (isAmarkDoc) {
          items.push({
            label: t.openInAmark,
            icon: 'amark',
            onSelect: () => {
              const urlCidMatch = String((window.location && window.location.pathname) || '').match(
                /^\/c\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i
              );
              const curCid =
                (urlCidMatch ? urlCidMatch[1] : '') ||
                window.__ag_watched_cascade_id ||
                (typeof extractFocusedOrPrimaryCascadeId === 'function' ? extractFocusedOrPrimaryCascadeId() : '') ||
                '';
              if (typeof window.__agOpenInAmark === 'function') {
                window.__agOpenInAmark(JSON.stringify({ fileUrl: file.cleanFileUrl, conversationId: curCid }));
              }
              if (typeof window.__ag_ensure_amark_aux_pane === 'function') {
                setTimeout(() => {
                  window.__ag_ensure_amark_aux_pane?.({ waitForConversationRoute: false });
                }, 25);
              } else if (isNativeMdClaimed && typeof file.clickableEl?.click === 'function') {
                file.clickableEl.click();
              }
            }
          });
        }
        if (typeof file.clickableEl?.click === 'function') {
          items.push({ label: isHtml ? t.openPreview : t.openInEditor, icon: 'fileOpen', onSelect: () => file.clickableEl.click() });
        }
        if (!isSsh && isBrowserPreviewable && typeof window.__agOpenInBrowser === 'function') {
          items.push({ label: t.openInBrowser, icon: 'globe', onSelect: () => window.__agOpenInBrowser(file.cleanFileUrl) });
        }
        const extEditors = getDetectedExternalEditors(isSsh);
        if (extEditors.length === 1) {
          const ed = extEditors[0];
          items.push({ label: t.openInSingle(ed.label), icon: 'openIn', onSelect: () => openInExternalEditor(ed, file, isSsh) });
        } else if (extEditors.length > 1) {
          items.push({
            label: t.openIn,
            icon: 'openIn',
            submenu: extEditors.map((ed) => ({ label: ed.label, icon: 'openIn', onSelect: () => openInExternalEditor(ed, file, isSsh) }))
          });
        }
        if (!isSsh && typeof window.electronNative?.revealInFilePicker === 'function') {
          items.push({ label: t.revealInOs, icon: 'folder', onSelect: () => window.electronNative.revealInFilePicker(file.cleanFileUrl) });
        }
        items.push(
          { type: 'separator' },
          { label: t.copyPath, icon: 'path', onSelect: () => copyText(file.fsPath) },
          { label: t.copyFileName, icon: 'copy', onSelect: () => copyText(file.fileName) }
        );
        if (isHtml && (isSsh || typeof window.__agOpenInBrowser !== 'function')) {
          items.push({ label: t.copyBrowserUrl, icon: 'link', onSelect: () => copyText(file.cleanFileUrl) });
        }
        return items;
      }

      function onContextMenu(e) {
        if (e.shiftKey) return;
        const target = e.target instanceof Element ? e.target : e.target?.parentElement instanceof Element ? e.target.parentElement : null;
        if (!target) return;
        if (target.closest(`#${MENU_ID}, #${SUBMENU_ID}`)) {
          e.preventDefault();
          return;
        }
        if (target.closest(PASS_THROUGH_SEL)) return;

        const t = contextStrings();
        const insidePureEditor = Boolean(target.closest('[data-lexical-editor="true"], textarea, input'));
        const isFilePillInsideEditor = Boolean(target.closest('.inline-pill, [data-uri], a[href^="file:"], a[href^="vscode-"]'));
        if (!insidePureEditor || isFilePillInsideEditor) {
          const fileTarget = resolveFileTarget(target);
          if (fileTarget) {
            e.preventDefault();
            e.stopImmediatePropagation();
            openMenu(buildFileMenuItems(fileTarget, t), e.clientX, e.clientY);
            return;
          }
        }

        let editable = target.closest(EDITABLE_SEL);
        if (!editable) {
          const composer = target.closest(COMPOSER_SEL);
          if (composer && !target.closest('button, [role="button"], a, [data-ag-metrics-pill], #ag-live-metrics-pill')) {
            editable = composer.querySelector('[data-lexical-editor="true"], [contenteditable="true"], textarea');
          }
        }
        if (editable) {
          if (window.sshRemote && window.sshRemote.kind === 'ssh') return;
          e.preventDefault();
          e.stopImmediatePropagation();
          const snap = captureEditableSnapshot(editable);
          const hasSel = Boolean(snap.selectedText);
          openMenu(
            [
              { label: t.cut, icon: 'cut', kbd: `${MOD}X`, disabled: snap.readOnly || !hasSel, onSelect: () => performCut(snap) },
              { label: t.copy, icon: 'copy', kbd: `${MOD}C`, disabled: !hasSel, onSelect: () => performCopy(snap) },
              { label: t.paste, icon: 'paste', kbd: `${MOD}V`, disabled: snap.readOnly, onSelect: () => performPaste(snap) },
              { type: 'separator' },
              { label: t.selectAll, icon: 'selectAll', kbd: `${MOD}A`, disabled: !snap.hasContent, onSelect: () => performSelectAll(snap) }
            ],
            e.clientX,
            e.clientY
          );
          return;
        }

        if (!target.closest(CHAT_ZONE_SEL)) return;
        if (target.closest('[role="dialog"]') && !target.closest('[data-markdown-root], .prose, .markdown')) return;

        const linkRaw = target.closest('a[href]');
        const linkEl = linkRaw && /^(https?:|mailto:)/i.test(linkRaw.href || '') ? linkRaw : null;
        const imgTarget = resolveChatImageTarget(target);
        const { text: selectedText } = getSelectionInside(null);
        if (!linkEl && !imgTarget && !selectedText && target.closest('video, audio, canvas, button, [role="button"], summary, select')) return;

        e.preventDefault();
        e.stopImmediatePropagation();
        const items = [];
        if (linkEl) {
          const href = linkEl.href;
          const linkText = (linkEl.innerText || linkEl.textContent || '').trim();
          items.push(
            { label: t.openInBrowser, icon: 'globe', onSelect: () => openExternalUri(href) },
            { label: t.copyLink, icon: 'link', onSelect: () => copyText(href) }
          );
          if (selectedText) {
            items.push({ type: 'separator' }, { label: t.copySelection, icon: 'copy', kbd: `${MOD}C`, onSelect: () => copyText(selectedText) });
          } else if (linkText && linkText !== href) {
            items.push({ label: t.copyLinkText, icon: 'copy', onSelect: () => copyText(linkText) });
          }
          if (imgTarget) items.push({ type: 'separator' }, ...buildImageActionItems(imgTarget, t, { skipDuplicateHref: href }));
        } else if (imgTarget) {
          items.push(...buildImageActionItems(imgTarget, t));
          if (selectedText) {
            items.push({ type: 'separator' }, { label: t.copySelection, icon: 'copy', kbd: `${MOD}C`, onSelect: () => copyText(selectedText) });
          }
        } else {
          items.push({ label: t.copy, icon: 'copy', kbd: `${MOD}C`, disabled: !selectedText, onSelect: () => copyText(selectedText) });
          const preEl = target.closest('pre');
          const codeText = preEl ? extractPreCodeText(preEl) : '';
          if (codeText) items.push({ label: t.copyCodeBlock, icon: 'code', onSelect: () => copyText(codeText) });
        }
        openMenu(items, e.clientX, e.clientY);
      }

      function onPointerDown(e) {
        if (!menuEl) return;
        if (e.target instanceof Node && (menuEl.contains(e.target) || (subMenuEl && subMenuEl.contains(e.target)))) return;
        closeMenu();
      }

      function onKeyDown(e) {
        if (!menuEl) return;
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          closeMenu();
          return;
        }
        if (inSubmenu && subMenuEl && subItemButtons.length > 0) {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            e.stopPropagation();
            moveInList(subItemButtons, subActiveIndex, 1, (v) => (subActiveIndex = v));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            e.stopPropagation();
            moveInList(subItemButtons, subActiveIndex, -1, (v) => (subActiveIndex = v));
          } else if (e.key === 'ArrowLeft') {
            e.preventDefault();
            e.stopPropagation();
            closeSubmenu();
          } else if (e.key === 'Enter' && subActiveIndex >= 0 && subItemButtons[subActiveIndex]) {
            const btn = subItemButtons[subActiveIndex];
            if (btn.getAttribute('aria-disabled') !== 'true') {
              e.preventDefault();
              e.stopPropagation();
              closeMenu();
              runMenuAction(btn.__agOnSelect);
            }
          }
          return;
        }
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          e.stopPropagation();
          closeSubmenu();
          moveInList(itemButtons, activeIndex, 1, (v) => (activeIndex = v));
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          e.stopPropagation();
          closeSubmenu();
          moveInList(itemButtons, activeIndex, -1, (v) => (activeIndex = v));
        } else if (e.key === 'ArrowRight' && activeIndex >= 0 && itemButtons[activeIndex]) {
          const btn = itemButtons[activeIndex];
          if (btn.__agSubmenu && btn.getAttribute('aria-disabled') !== 'true') {
            e.preventDefault();
            e.stopPropagation();
            openSubmenu(btn, btn.__agSubmenu, true);
          }
        } else if (e.key === 'Enter' && activeIndex >= 0 && itemButtons[activeIndex]) {
          const btn = itemButtons[activeIndex];
          if (btn.getAttribute('aria-disabled') !== 'true') {
            e.preventDefault();
            e.stopPropagation();
            if (btn.__agSubmenu) {
              openSubmenu(btn, btn.__agSubmenu, true);
              return;
            }
            closeMenu();
            runMenuAction(btn.__agOnSelect);
          }
        }
      }

      function onDismiss() {
        if (menuEl) closeMenu();
      }

      window.addEventListener('contextmenu', onContextMenu, true);
      window.__ag_cleanup_fns.push(() => {
        closeMenu();
        unbindMenuDismissListeners();
        window.removeEventListener('contextmenu', onContextMenu, true);
        cleanupContextMenuDom();
      });
    })();
  } else {
    cleanupContextMenuDom();
  }
  /* __AG_CONTEXT_MENU_JS_END__ */

  // ============================================================================
  // 4.9 Amark 反向激活对话零点击路由跳转桥（未装 Amark 时零全局属性、零 message 监听）
  // ============================================================================
  if (!IS_SWARM_PLUGIN_FRAME && boot.amarkInstalled) {
    let amarkAuxOpenTimer = 0;
    let amarkCarryoverTimer = 0;
    const clearAmarkAuxTimers = () => {
      if (amarkAuxOpenTimer) {
        clearTimeout(amarkAuxOpenTimer);
        amarkAuxOpenTimer = 0;
      }
      if (amarkCarryoverTimer) {
        clearInterval(amarkCarryoverTimer);
        amarkCarryoverTimer = 0;
      }
    };

    const isVisibleAmarkUiEl = (el) => {
      if (!el || !el.isConnected) return false;
      const rect = el.getBoundingClientRect?.();
      if (!rect || rect.width < 4 || rect.height < 4) return false;
      const style = window.getComputedStyle?.(el);
      return !style || (style.display !== 'none' && style.visibility !== 'hidden');
    };

    const findMainComposerEditorEl = () => {
      const candidates = [
        '.agy-home [data-lexical-editor="true"]',
        '.agy-home [contenteditable="true"]',
        '.agy-home textarea',
        '#antigravity\\.agentSidePanelInputBox [data-lexical-editor="true"]',
        '[id="antigravity.agentSidePanelInputBox"] [data-lexical-editor="true"]',
        '.surface-composer [data-lexical-editor="true"]',
        '.surface-composer [contenteditable="true"]',
        '[data-lexical-editor="true"]'
      ];
      for (const sel of candidates) {
        const list = document.querySelectorAll(sel);
        for (let i = 0; i < list.length; i++) {
          const el = list[i];
          if (!isVisibleAmarkUiEl(el)) continue;
          if (
            el.closest(
              '[data-testid="side-question-tab-composer"], [data-side-panel-composer], [data-testid="subagent-tab-conversation"], [data-testid="aux-pane-floating-composer"]'
            )
          ) {
            continue;
          }
          return el;
        }
      }
      return null;
    };

    const ensureAmarkOpenInAuxPane = (auxOpts) => {
      const waitConvoRoute = Boolean(auxOpts && auxOpts.waitForConversationRoute);
      const excludeOldConvoPath = String((auxOpts && auxOpts.excludeConvoPath) || '');
      const restoreComposerFocus = Boolean(auxOpts && auxOpts.restoreComposerFocus);
      const armHomeToConvoCarryover = Boolean(auxOpts && auxOpts.armHomeToConvoCarryover);
      if (amarkAuxOpenTimer) {
        clearTimeout(amarkAuxOpenTimer);
        amarkAuxOpenTimer = 0;
      }

      const startedAt = Date.now();
      let ticks = 0;
      let toggledSidebarAt = 0;
      let clickedNewTabAt = 0;
      let typedSearchAt = 0;
      let clickedExtMenuAt = 0;

      const finishAuxOpen = () => {
        if (restoreComposerFocus) {
          setTimeout(() => {
            try {
              findMainComposerEditorEl()?.focus();
            } catch (e) {}
          }, 70);
        }
        if (armHomeToConvoCarryover) {
          if (amarkCarryoverTimer) clearInterval(amarkCarryoverTimer);
          const carryStart = Date.now();
          amarkCarryoverTimer = setInterval(() => {
            const p = String((window.location && window.location.pathname) || '');
            if (/^\/c\//.test(p) && p !== excludeOldConvoPath) {
              clearInterval(amarkCarryoverTimer);
              amarkCarryoverTimer = 0;
              ensureAmarkOpenInAuxPane({
                waitForConversationRoute: false,
                restoreComposerFocus: false,
                armHomeToConvoCarryover: false
              });
              return;
            }
            if (Date.now() - carryStart > 90000) {
              clearInterval(amarkCarryoverTimer);
              amarkCarryoverTimer = 0;
            }
          }, 220);
        }
      };

      const stepAuxOpen = () => {
        amarkAuxOpenTimer = 0;
        ticks += 1;
        const now = Date.now();
        const pathname = String((window.location && window.location.pathname) || '');

        if (/^\/views(?:\/|$)/.test(pathname)) {
          if (ticks < 45) {
            amarkAuxOpenTimer = setTimeout(stepAuxOpen, 95);
          }
          return;
        }

        if (waitConvoRoute && now - startedAt < 2100) {
          const onNewConvo = /^\/c\//.test(pathname) && pathname !== excludeOldConvoPath;
          if (!onNewConvo) {
            amarkAuxOpenTimer = setTimeout(stepAuxOpen, 90);
            return;
          }
        }

        const toggleBtn =
          document.querySelector('button[data-testid="toggle-aux-sidebar"]') ||
          document.querySelector('button[data-testid="mobile-toggle-aux-sidebar"]');
        const strip = document.querySelector('[data-side-panel-strip]');
        const searchInput = document.querySelector('input[data-testid="new-tab-search-input"]');
        const panelOpen = Boolean(
          (toggleBtn && toggleBtn.getAttribute('aria-expanded') === 'true') ||
            isVisibleAmarkUiEl(strip) ||
            isVisibleAmarkUiEl(searchInput)
        );

        if (panelOpen && strip && isVisibleAmarkUiEl(strip)) {
          const activeTabId = String(strip.getAttribute('data-active-tab-id') || '').toLowerCase();
          if (activeTabId.includes('amark')) {
            finishAuxOpen();
            return;
          }
          const tabNodes = strip.querySelectorAll('[data-tab-id]');
          for (let i = 0; i < tabNodes.length; i++) {
            const tabEl = tabNodes[i];
            if (!isVisibleAmarkUiEl(tabEl)) continue;
            const tid = String(tabEl.getAttribute('data-tab-id') || '').toLowerCase();
            const label = String(tabEl.textContent || '').trim().toLowerCase();
            if (tid.includes('amark') || label === 'amark') {
              const clickTarget = tabEl.closest('button, [role="tab"]') || tabEl;
              clickTarget.click();
              finishAuxOpen();
              return;
            }
          }
        }

        if (!panelOpen) {
          if (toggleBtn && isVisibleAmarkUiEl(toggleBtn) && now - toggledSidebarAt > 650) {
            toggledSidebarAt = now;
            toggleBtn.click();
          }
          if (ticks < 45) {
            amarkAuxOpenTimer = setTimeout(stepAuxOpen, 95);
          }
          return;
        }

        if (searchInput && isVisibleAmarkUiEl(searchInput)) {
          const resultBtns = document.querySelectorAll(
            'button[data-testid^="new-tab-result-"], [role="listbox"] button[role="option"]'
          );
          for (let i = 0; i < resultBtns.length; i++) {
            const opt = resultBtns[i];
            if (!isVisibleAmarkUiEl(opt)) continue;
            const dtid = String(opt.getAttribute('data-testid') || '').toLowerCase();
            const txt = String(opt.textContent || '').trim().toLowerCase();
            if (dtid.includes('amark') || txt === 'amark' || txt.startsWith('amark')) {
              opt.click();
              finishAuxOpen();
              return;
            }
          }

          if (now - typedSearchAt > 550) {
            typedSearchAt = now;
            try {
              const prevVal = searchInput.value;
              const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set;
              if (setter) setter.call(searchInput, 'amark');
              else searchInput.value = 'amark';
              if (searchInput._valueTracker && typeof searchInput._valueTracker.setValue === 'function') {
                searchInput._valueTracker.setValue(prevVal);
              }
              searchInput.dispatchEvent(new Event('input', { bubbles: true }));
            } catch (e) {}
          }
          if (ticks < 45) {
            amarkAuxOpenTimer = setTimeout(stepAuxOpen, 75);
          }
          return;
        }

        const mcpMenuItems = document.querySelectorAll('[data-testid="plugins-submenu-mcp-app-item"]');
        for (let i = 0; i < mcpMenuItems.length; i++) {
          const item = mcpMenuItems[i];
          if (!isVisibleAmarkUiEl(item)) continue;
          if (String(item.textContent || '').trim().toLowerCase().includes('amark')) {
            item.click();
            finishAuxOpen();
            return;
          }
        }

        const newTabBtn = document.querySelector('button[data-testid="side-panel-new-tab-button"]');
        if (newTabBtn && isVisibleAmarkUiEl(newTabBtn) && now - clickedNewTabAt > 650) {
          clickedNewTabAt = now;
          newTabBtn.click();
          if (ticks < 45) {
            amarkAuxOpenTimer = setTimeout(stepAuxOpen, 85);
          }
          return;
        }

        const extSubTrigger =
          document.querySelector('[data-testid="plugins-submenu-trigger"]') ||
          document.querySelector('button[data-testid="new-tab-card-extensions"]');
        if (extSubTrigger && isVisibleAmarkUiEl(extSubTrigger) && now - clickedExtMenuAt > 550) {
          clickedExtMenuAt = now;
          extSubTrigger.dispatchEvent(new PointerEvent('pointerenter', { bubbles: true }));
          extSubTrigger.click();
          if (ticks < 45) {
            amarkAuxOpenTimer = setTimeout(stepAuxOpen, 85);
          }
          return;
        }

        const plusDropdown = document.querySelector('[data-testid="aux-panel-plus-dropdown-trigger"]');
        if (plusDropdown && isVisibleAmarkUiEl(plusDropdown) && now - clickedNewTabAt > 650) {
          clickedNewTabAt = now;
          plusDropdown.click();
        }

        if (ticks < 45) {
          amarkAuxOpenTimer = setTimeout(stepAuxOpen, 95);
        }
      };

      amarkAuxOpenTimer = setTimeout(stepAuxOpen, 95);
    };

    let lastAmarkNavCid = '';
    let lastAmarkNavAt = 0;
    const navigateToConversation = (rawCid, opts) => {
      const cid = String(rawCid || '').trim();
      if (!/^[A-Za-z0-9._-]{6,128}$/.test(cid)) return false;
      if (opts && opts.multiWindow && !opts.fromFrame) {
        const hasFocus = typeof document.hasFocus === 'function' && document.hasFocus();
        const wsName = opts.workspaceName ? String(opts.workspaceName).toLowerCase() : '';
        const titleMatches =
          wsName.length > 0 &&
          typeof document.title === 'string' &&
          document.title.toLowerCase().includes(wsName);
        if (!hasFocus && !titleMatches) return false;
      }
      const now = Date.now();
      if (cid === lastAmarkNavCid && now - lastAmarkNavAt < 2500) return true;
      lastAmarkNavCid = cid;
      lastAmarkNavAt = now;
      const shouldOpenAux = Boolean(opts && opts.openAuxPane);
      const targetPath = `/c/${cid}`;
      if (window.location && window.location.pathname === targetPath) {
        if (shouldOpenAux) {
          ensureAmarkOpenInAuxPane({ waitForConversationRoute: false });
        }
        return true;
      }

      const clickSidebarRowIfPresent = () => {
        try {
          const escPath =
            typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
              ? CSS.escape(targetPath)
              : targetPath.replace(/"/g, '\\"');
          const link = document.querySelector(
            `a[href="${escPath}"], [data-testid="conversation-row-sidebar"] a[href^="${escPath}"]`
          );
          if (link && typeof link.click === 'function') {
            link.click();
            return true;
          }
        } catch (e) {}
        return false;
      };

      if (clickSidebarRowIfPresent()) {
        if (shouldOpenAux) {
          ensureAmarkOpenInAuxPane({ waitForConversationRoute: true });
        }
        return true;
      }

      try {
        window.history.pushState({}, '', targetPath);
        window.dispatchEvent(new PopStateEvent('popstate'));
      } catch (e) {}

      for (const delay of [140, 380, 750]) {
        setTimeout(() => {
          if (window.location && window.location.pathname !== targetPath) {
            clickSidebarRowIfPresent();
          } else if (!document.querySelector('[data-testid="conversation-view"]')) {
            clickSidebarRowIfPresent();
          }
        }, delay);
      }
      if (shouldOpenAux) {
        ensureAmarkOpenInAuxPane({ waitForConversationRoute: true });
      }
      return true;
    };

    window.__ag_navigate_to_conversation = navigateToConversation;

    let lastAmarkCreateReqKey = '';
    let lastAmarkCreateReqAt = 0;
    const createConversationFromAmark = (payload, opts) => {
      if (!payload || typeof payload !== 'object') return false;
      const wsName = String((opts && opts.workspaceName) || payload.workspaceName || '').trim();
      if (opts && opts.multiWindow && !opts.fromFrame) {
        const hasFocus = typeof document.hasFocus === 'function' && document.hasFocus();
        const wsLower = wsName.toLowerCase();
        const titleMatches =
          wsLower.length > 0 &&
          typeof document.title === 'string' &&
          document.title.toLowerCase().includes(wsLower);
        if (!hasFocus && !titleMatches) return false;
      }
      const prompt = typeof payload.prompt === 'string' ? payload.prompt.trim() : '';
      const autoSubmit = payload.autoSubmit !== false;
      const shouldOpenAux = payload.openAuxPane !== false;
      const reqKey = String(payload.requestId || '').trim() || `${wsName}|${prompt.slice(0, 120)}`;
      const now = Date.now();
      if (reqKey === lastAmarkCreateReqKey && now - lastAmarkCreateReqAt < 3000) return true;
      lastAmarkCreateReqKey = reqKey;
      lastAmarkCreateReqAt = now;

      const initialPathname = String((window.location && window.location.pathname) || '');
      const initialConvoPath = /^\/c\//.test(initialPathname) ? initialPathname : '';
      const isVisibleEl = isVisibleAmarkUiEl;

      const isNewChatLabel = (str) => {
        const s = String(str || '').trim().toLowerCase();
        if (!s) return false;
        return (
          s === 'new conversation' ||
          s === 'new chat' ||
          s === '新建对话' ||
          s === '新对话' ||
          s.includes('new conversation') ||
          s.includes('新建对话') ||
          s.includes('opens the new conversation') ||
          s.includes('打开此项目的新建对话')
        );
      };

      const triggerNewConversationView = () => {
        if (wsName) {
          const wsLower = wsName.toLowerCase();
          const headers = document.querySelectorAll('[data-testid="project-header"]');
          for (let i = 0; i < headers.length; i++) {
            const hdr = headers[i];
            const hdrText = String(hdr.textContent || '').trim().toLowerCase();
            if (!hdrText.includes(wsLower)) continue;
            const row = hdr.parentElement || hdr;
            const btns = row.querySelectorAll('button, a');
            for (let j = 0; j < btns.length; j++) {
              const btn = btns[j];
              if (btn === hdr || !isVisibleEl(btn)) continue;
              const meta = [
                btn.getAttribute('aria-label'),
                btn.getAttribute('title'),
                btn.getAttribute('data-testid'),
                btn.textContent
              ].join(' ');
              if (isNewChatLabel(meta) || btn.querySelector('svg')) {
                btn.click();
                return true;
              }
            }
          }
        }

        const directSelectors = [
          'button[data-testid="app-icon-new-conversation-button"]',
          'a[href="/"]',
          'a[href="/new"]',
          'button[data-testid*="new-conversation"]',
          'button[data-testid*="new-chat"]',
          'a[data-testid*="new-conversation"]'
        ];
        for (const sel of directSelectors) {
          const el = document.querySelector(sel);
          if (el && isVisibleEl(el) && typeof el.click === 'function') {
            el.click();
            return true;
          }
        }

        const allClickable = document.querySelectorAll('button, a');
        for (let i = 0; i < allClickable.length; i++) {
          const el = allClickable[i];
          if (!isVisibleEl(el)) continue;
          const label = el.getAttribute('aria-label') || el.getAttribute('title') || (el.textContent || '').trim();
          if (isNewChatLabel(label)) {
            el.click();
            return true;
          }
        }

        try {
          if (window.location && window.location.pathname !== '/') {
            window.history.pushState({}, '', '/');
            window.dispatchEvent(new PopStateEvent('popstate'));
            return true;
          }
        } catch (e) {}
        return false;
      };

      const findMainNewChatEditor = findMainComposerEditorEl;

      const injectTextIntoEditable = (editable, text) => {
        try {
          editable.focus();
        } catch (e) {}

        if (editable.tagName === 'TEXTAREA' || editable.tagName === 'INPUT') {
          try {
            const prev = editable.value;
            const proto =
              editable.tagName === 'TEXTAREA'
                ? window.HTMLTextAreaElement.prototype
                : window.HTMLInputElement.prototype;
            const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
            if (setter) setter.call(editable, text);
            else editable.value = text;
            if (editable._valueTracker && typeof editable._valueTracker.setValue === 'function') {
              editable._valueTracker.setValue(prev);
            }
            editable.dispatchEvent(new Event('input', { bubbles: true }));
            return true;
          } catch (e) {
            return false;
          }
        }

        try {
          if (!document.execCommand || !document.execCommand('selectAll')) {
            const sel = window.getSelection?.();
            const range = document.createRange();
            range.selectNodeContents(editable);
            sel?.removeAllRanges();
            sel?.addRange(range);
          }
        } catch (e) {}

        let handled = false;
        try {
          const dt = new DataTransfer();
          dt.setData('text/plain', text);
          const pasteEv = new ClipboardEvent('paste', {
            clipboardData: dt,
            bubbles: true,
            cancelable: true
          });
          handled = !editable.dispatchEvent(pasteEv) || pasteEv.defaultPrevented;
        } catch (e) {}

        if (!handled) {
          try {
            const biEv = new InputEvent('beforeinput', {
              inputType: 'insertText',
              data: text,
              bubbles: true,
              cancelable: true
            });
            handled = !editable.dispatchEvent(biEv) || biEv.defaultPrevented;
          } catch (e) {}
        }

        if (!handled) {
          try {
            document.execCommand?.('insertText', false, text);
          } catch (e) {}
        }
        return true;
      };

      const clickSendOrPressEnter = (editable, onSent) => {
        let attempts = 0;
        const trySend = () => {
          attempts += 1;
          const scope =
            editable.closest('.agy-home, .surface-composer, [id="antigravity.agentSidePanelInputBox"]') || document;
          const sendBtn =
            scope.querySelector('button[data-testid="send-button"]') ||
            document.querySelector('button[data-testid="send-button"]');
          if (
            sendBtn &&
            isVisibleEl(sendBtn) &&
            !sendBtn.disabled &&
            sendBtn.getAttribute('aria-disabled') !== 'true'
          ) {
            sendBtn.click();
            if (typeof onSent === 'function') onSent();
            return;
          }
          if (attempts < 12) {
            setTimeout(trySend, 85);
            return;
          }
          try {
            editable.focus();
            editable.dispatchEvent(
              new KeyboardEvent('keydown', {
                key: 'Enter',
                code: 'Enter',
                keyCode: 13,
                which: 13,
                bubbles: true,
                cancelable: true
              })
            );
          } catch (e) {}
          if (typeof onSent === 'function') onSent();
        };
        setTimeout(trySend, 110);
      };

      triggerNewConversationView();

      let pollCount = 0;
      const pollForFreshComposer = () => {
        pollCount += 1;
        const pathname = String((window.location && window.location.pathname) || '');
        const onOldConversation =
          Boolean(initialConvoPath && pathname === initialConvoPath) && !document.querySelector('.agy-home');
        const editable = onOldConversation ? null : findMainNewChatEditor();
        if (editable) {
          try {
            editable.focus();
          } catch (e) {}
          if (prompt) {
            injectTextIntoEditable(editable, prompt);
            if (autoSubmit) {
              clickSendOrPressEnter(editable, () => {
                if (shouldOpenAux) {
                  ensureAmarkOpenInAuxPane({
                    waitForConversationRoute: true,
                    excludeConvoPath: initialConvoPath,
                    restoreComposerFocus: false,
                    armHomeToConvoCarryover: false
                  });
                }
              });
            } else if (shouldOpenAux) {
              ensureAmarkOpenInAuxPane({
                waitForConversationRoute: false,
                excludeConvoPath: initialConvoPath,
                restoreComposerFocus: true,
                armHomeToConvoCarryover: true
              });
            }
          } else if (shouldOpenAux) {
            ensureAmarkOpenInAuxPane({
              waitForConversationRoute: false,
              excludeConvoPath: initialConvoPath,
              restoreComposerFocus: true,
              armHomeToConvoCarryover: true
            });
          }
          return;
        }
        if (pollCount < 32) {
          setTimeout(pollForFreshComposer, 80);
        }
      };

      setTimeout(pollForFreshComposer, 90);
      return true;
    };

    window.__ag_amark_create_conversation = createConversationFromAmark;
    window.__ag_ensure_amark_aux_pane = ensureAmarkOpenInAuxPane;

    const isChildIframeSource = (src) => {
      if (!src) return false;
      if (src === window) return true;
      try {
        const frames = document.querySelectorAll('iframe');
        for (let i = 0; i < frames.length; i++) {
          if (frames[i].contentWindow === src) return true;
          try {
            const inner = frames[i].contentDocument?.querySelectorAll('iframe');
            if (inner) {
              for (let j = 0; j < inner.length; j++) {
                if (inner[j].contentWindow === src) return true;
              }
            }
          } catch (e) {}
        }
      } catch (e) {}
      return false;
    };

    const onAmarkPostMessage = (e) => {
      const d = e && e.data;
      if (!d || typeof d !== 'object') return;
      if (d.type === 'amark:activated-conversation') {
        if (!isChildIframeSource(e.source)) return;
        navigateToConversation(d.conversationId, {
          fromFrame: true,
          openAuxPane: d.openAuxPane !== false
        });
      } else if (d.type === 'amark:create-conversation') {
        if (!isChildIframeSource(e.source)) return;
        createConversationFromAmark(d, { fromFrame: true });
      }
    };
    window.addEventListener('message', onAmarkPostMessage);
    window.__ag_cleanup_fns.push(() => {
      clearAmarkAuxTimers();
      window.removeEventListener('message', onAmarkPostMessage);
      try {
        delete window.__ag_navigate_to_conversation;
        delete window.__ag_amark_create_conversation;
        delete window.__ag_ensure_amark_aux_pane;
      } catch (e) {
        window.__ag_navigate_to_conversation = undefined;
        window.__ag_amark_create_conversation = undefined;
        window.__ag_ensure_amark_aux_pane = undefined;
      }
    });
  }

  // ============================================================================
  // 5. 开放用户自定义前端脚本钩子 (user/custom.js，沙箱异常隔离，同时提供 ctx 与 boot)
  // ============================================================================
  window.__AG_PATCH_CTX__ = {
    version: PATCH_VERSION,
    preset: DEFAULT_PRESET,
    config: boot.config || {},
    modules: MODULES,
    features: MODULES,
    installedEditors: Array.isArray(boot.installedEditors) ? boot.installedEditors : [],
    themeVars: THEME_VARS,
    dict: DICT,
    get metrics() {
      return window.__ag_last_metrics || null;
    },
    syncPreset: syncChuanbanPreset,
    ensureMetricsPill,
    onCleanup(fn) {
      if (typeof fn === 'function') {
        window.__ag_cleanup_fns.push(fn);
      }
    }
  };

  if (MODULES.customJs && boot.customJs && typeof boot.customJs === 'string' && boot.customJs.trim()) {
    try {
      const fn = new Function('ctx', 'boot', boot.customJs);
      fn(window.__AG_PATCH_CTX__, window.__AG_PATCH_CTX__);
    } catch (err) {
      console.error('[Antigravity Patch] Error in user/custom.js:', err);
    }
  }
  if (!IS_SWARM_PLUGIN_FRAME) return window.__ag_resolved_theme_mode || null;
})(__AG_BOOT_PAYLOAD__);
