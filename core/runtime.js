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

  const PATCH_VERSION = boot.version || '20261214-v6.3.16-eric.1';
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
      quota: false,
      externalCliStatus: true,
      tokenAnalytics: true,
      contextMenu: true,
      composerWaxSeal: true,
      perfShield: true,
      perfShieldContain: false,
      cdpAutoRelaunch: true,
      updateCheck: true,
      deadlockHealer: true,
      zoomShortcuts: true,
      customCss: true,
      customJs: true
    },
    boot.modules || {}
  );
  let currentUpdateStatus =
    !IS_SWARM_PLUGIN_FRAME && boot.updateStatus && typeof boot.updateStatus === 'object' ? boot.updateStatus : null;
  let updateChangelogOpen = false;
  let updateCopyTimer = null;
  let updateCopyDone = false;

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
      extHeading: '本地扩展',
      tokenTab: 'Token 统计',
      claudePoolTitle: 'Claude 与 GPT-OSS 共享配额池',
      updateRowLabel: '主题补丁版本',
      updateUpToDate: '已是最新',
      updatePrereleaseBadge: 'RC 测试版',
      updateDismissedSuffix: '（已忽略）',
      updateNeedHostSuffix: '（需升级客户端）',
      updateNeedNodeSuffix: '（需升级 Node）',
      updateIncompatHostDesc: '新版 v{lat} 需 Antigravity >= {min}（当前 {cur}），请先升级客户端',
      updateIncompatHostNoCurDesc: '新版 v{lat} 需 Antigravity >= {min}，请先升级客户端',
      updateIncompatNodeDesc: '新版 v{lat} 需 Node.js >= {min}，请先升级 Node 运行时',
      updateNoRestartNote: '支持原地热升级，无需重启客户端',
      updateLocalReadyBadge: '本地仓库有更新',
      updateLocalDesc: '检测到本地仓库有 {count} 个核心文件变更，可直接热同步',
      updateLocalSyncBtn: '同步本地仓库',
      updateLocalSyncingBtn: '正在同步…',
      updateCheckedPrefix: '上次检查：',
      updateNotChecked: '尚未检查（启动 30s 后低频检测一次，每 24 小时最多一次）',
      updateCheckBtn: '检查更新',
      updateCheckingBtn: '检查中…',
      updateUpgradeNowBtn: '立即热升级',
      updateUpgradingBtn: '正在热升级…',
      updateErrorPrefix: '升级未完成：',
      updateShowNewBtn: '查看新版',
      updateCopyCmdBtn: '复制升级命令',
      updateCopiedBtn: '已复制 ✓',
      updateChangelogBtn: '更新内容',
      updateHideChangelogBtn: '收起内容',
      updateReleaseBtn: '发布页',
      updateDismissBtn: '忽略此版本'
    }
  };
  const EN_UI_STRINGS = {
    rowLabel: 'Language',
    enTooltip: 'Original English',
    extHeading: 'Local Extensions',
    tokenTab: 'Token Analytics',
    claudePoolTitle: 'Shared quota pool for Claude & GPT-OSS',
    updateRowLabel: 'Patch Version',
    updateUpToDate: 'Up to date',
    updatePrereleaseBadge: 'RC Build',
    updateDismissedSuffix: ' (Ignored)',
    updateNeedHostSuffix: ' (Host update required)',
    updateNeedNodeSuffix: ' (Node update required)',
    updateIncompatHostDesc: 'v{lat} requires Antigravity >= {min} (current {cur})',
    updateIncompatHostNoCurDesc: 'v{lat} requires Antigravity >= {min}',
    updateIncompatNodeDesc: 'v{lat} requires Node.js >= {min}',
    updateNoRestartNote: 'Hot-upgrades in place without restarting Antigravity',
    updateLocalReadyBadge: 'Local Repo Changed',
    updateLocalDesc: '{count} core file(s) changed in local source repo, ready to hot-sync',
    updateLocalSyncBtn: 'Sync Local Repo',
    updateLocalSyncingBtn: 'Syncing…',
    updateCheckedPrefix: 'Last checked: ',
    updateNotChecked: 'Not checked yet (passive check runs at most once per 24h)',
    updateCheckBtn: 'Check Updates',
    updateCheckingBtn: 'Checking…',
    updateUpgradeNowBtn: 'Upgrade Now',
    updateUpgradingBtn: 'Upgrading…',
    updateErrorPrefix: 'Upgrade failed: ',
    updateShowNewBtn: 'View Update',
    updateCopyCmdBtn: 'Copy Upgrade Cmd',
    updateCopiedBtn: 'Copied ✓',
    updateChangelogBtn: 'Changelog',
    updateHideChangelogBtn: 'Hide Details',
    updateReleaseBtn: 'Release Page',
    updateDismissBtn: 'Ignore Version'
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

  const DEFAULT_EXCLUDE_I18N_IMMUTABLE = [
    'code',
    'pre',
    'kbd',
    'samp',
    'style',
    'script',
    'noscript',
    '[data-markdown-root]',
    '[data-testid="user-message-content"]',
    '.agy-user-bubble',
    '.monaco-editor',
    '.monaco-diff-editor',
    '.view-lines',
    '.xterm',
    '.pdf-sdk-root',
    '.pdf-viewer',
    '.pdfViewer',
    '.pdf-viewport',
    '.page-container',
    '.textLayer',
    '.annotationLayer',
    '.canvasWrapper',
    '[data-page-number]',
    'canvas',
    '.code-line .line-content',
    '.code-line .token',
    '[data-uri^="file:"]',
    '[data-uri^="vscode-"]',
    'a.inline-pill[href^="file:"]',
    'a.inline-pill[href^="vscode-"]',
    '[data-testid="side-question-followup-user"]',
    '[data-testid="comment-card-text"]',
    '[data-testid="automation-name"]',
    '[data-testid="automation-instructions-text"]',
    '[data-testid="automation-command-text"]',
    '[data-testid="dynamic-oauth-callback-uri"]',
    '[data-testid="live-browser-tab-address"]',
    '[data-testid="workspace-trust-folder"]',
    '[data-testid="computer-confirmation-agent"]',
    '[data-testid="computer-confirmation-message"]',
    '[data-testid="computer-app-policy-message"]',
    '[data-testid="sidebar-agent-row-summary"]',
    '[data-testid="sidebar-agent-row-provisioning-status"]',
    '[data-testid="conversation-hover-card-machine-name"]',
    '[data-testid="mobile-deployment-name"]',
    '[data-testid="breadcrumb-collapsible-label"]',
    '[data-testid="user-mcp-server-name"]',
    '[data-testid="user-mcp-server-url"]',
    '[data-testid="url-security-host"]',
    '[data-testid="external-link-confirm-uri"]',
    '[data-testid="webview-download-filename"]',
    '[data-testid="step-plan-item"]',
    '[data-testid="live-transcript"]',
    '[data-testid="voice-transcript-summary-lead"]',
    '[data-testid="voice-transcript-summary-point"]',
    '[data-testid="project-header"] span.truncate',
    '[data-testid^="credential-row-"] [data-testid="credential-scope-display"]',
    '[data-testid="credential-host-chips"]',
    '[data-testid="chat-credential-card-hosts"]',
    '[data-testid="chat-mention-chip"]',
    '[data-testid^="chat-mention-option-"]',
    '[data-testid="session-speaker-label"]',
    '[data-testid="session-ref-title"]',
    '.msg-body',
    '#raw',
    '[data-testid="swarm-raw"]',
    '#swarm-title',
    '#ag-live-metrics-pill',
    '.ag-live-metrics-pill',
    '[data-ag-metrics-pill]',
    '#ag-live-metrics-tooltip',
    '[data-ag-native-ctx-ext]',
    '[data-ag-ext-cli-pill]',
    '#ag-ext-cli-tooltip',
    '#ag-token-nav-section',
    '#ag-token-analytics-panel',
    '#ag-ta-tooltip',
    '#ag-ta-cursor-tip',
    '[data-ag-token-ui]',
    '[data-ag-context-menu]',
    '[data-ag-lang-row="1"]',
    '[data-ag-patch-update-row="1"]',
    '[data-ag-patch-update-drawer="1"]',
    '[data-ag-update-nav-dot="1"]',
    '[data-ag-no-i18n]',
    '[data-ag-plugin-ui]',
    '[data-ag-sb-ui]',
    '[data-ag-quota-ui]',
    '[data-agy-ext-root]',
    '[data-agy-powertools-root]',
    '#ag-sb-recent-list-wrap',
    '#ag-sb-kebab-menu',
    '#ag-sb-kebab-submenu',
    '#ag-sb-delete-backdrop'
  ];
  const DEFAULT_EXCLUDE_I18N_FORM_TEXT_ONLY = [
    'textarea',
    'input',
    '[contenteditable="true"]',
    '[data-testid="conversation-navigator-turn"]'
  ];
  const DEFAULT_EXCLUDE_I18N_EXTRA = [
    '[class*="onyx-key"]',
    '.prose',
    '.markdown',
    '.group\\/file-title',
    '[data-testid="conversation-row-sidebar"] a[href^="/c/"]',
    '[data-testid="conversation-row-sidebar"] span.truncate',
    '[data-testid="conversation-row-history"] a[href^="/c/"]',
    '[data-testid="conversation-row-history"] span.truncate',
    '[data-testid^="conversation-group-"]',
    '[data-testid^="conversation-project-"]',
    '[data-testid^="sidebar-agent-row-"] span.truncate',
    '[data-testid="sidebar-agent-hover-card-title"]',
    '[data-testid="coordinator-hover-card-title"]',
    '[data-testid="coordinator-card-title"]',
    '[data-testid="coordinator-card-latest-line"]',
    '[data-testid="context-provider-hover-card-title"]',
    '[data-testid="ask-question-header-text"]',
    '[data-testid="ask-question-option-text"]',
    '[data-testid="doc-row-title"]'
  ];
  const DEFAULT_EXCLUDE_I18N = DEFAULT_EXCLUDE_I18N_IMMUTABLE.concat(
    DEFAULT_EXCLUDE_I18N_FORM_TEXT_ONLY,
    DEFAULT_EXCLUDE_I18N_EXTRA
  ).join(', ');

  function cleanupContextMenuDom() {
    try {
      for (const id of ['ag-custom-context-menu', 'ag-custom-context-submenu']) {
        document.getElementById(id)?.remove();
      }
      window.__ag_core_context_menu_active = false;
    } catch (e) {}
  }

  function cleanupTokenAnalyticsDom() {
    try {
      document.querySelectorAll('.settings-modal-container[data-ag-token-tab-active]').forEach((el) => {
        el.removeAttribute('data-ag-token-tab-active');
      });
      document.querySelectorAll('[data-ag-native-settings-scroll]').forEach((el) => {
        el.removeAttribute('data-ag-native-settings-scroll');
      });
      const panelEl = document.getElementById('ag-token-analytics-panel') || window.__ag_ta_last_panel_el;
      if (panelEl) {
        if (panelEl._agTaResizeObs) {
          try {
            panelEl._agTaResizeObs.disconnect();
          } catch (e) {}
          panelEl._agTaResizeObs = null;
        }
        if (panelEl.parentNode) panelEl.remove();
      }
      window.__ag_ta_last_panel_el = null;
      for (const id of ['ag-token-nav-section', 'ag-ta-tooltip', 'ag-ta-cursor-tip']) {
        document.getElementById(id)?.remove();
      }
    } catch (e) {}
    for (const k of [
      '__ag_on_token_analytics',
      '__ag_open_token_analytics_tab',
      '__ag_sync_token_analytics_fn',
      '__ag_rerender_token_analytics_lang'
    ]) {
      try {
        delete window[k];
      } catch (e) {
        window[k] = null;
      }
    }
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
    document.querySelectorAll('#ag-live-metrics-pill, .ag-live-metrics-pill, [data-ag-metrics-pill], [data-ag-native-ctx-ext], [data-ag-ext-cli-pill]').forEach((el) => {
      el.remove();
    });
    document.querySelectorAll('[data-ag-ctx-popover-scroll]').forEach((el) => {
      el.removeAttribute('data-ag-ctx-popover-scroll');
    });
    document.querySelectorAll('[data-ag-slash-menu]').forEach((el) => {
      el.removeAttribute('data-ag-slash-menu');
    });
    document.querySelectorAll('[data-ag-slash-item]').forEach((el) => {
      el.removeAttribute('data-ag-slash-item');
    });
    for (const staleId of ['ag-live-metrics-tooltip', 'ag-ext-cli-tooltip']) {
      const staleTt = document.getElementById(staleId);
      if (staleTt) staleTt.remove();
    }
    window.__ag_quota_snapshot = null;
    window.__ag_ctx_popover_ext_ready = false;
    cleanupTokenAnalyticsDom();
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
    document.querySelectorAll('#ag-live-metrics-pill, .ag-live-metrics-pill, [data-ag-metrics-pill], [data-ag-native-ctx-ext], [data-ag-ext-cli-pill]').forEach(el => el.remove());
    document.querySelectorAll('[data-ag-ctx-popover-scroll]').forEach(el => el.removeAttribute('data-ag-ctx-popover-scroll'));
    document.querySelectorAll('[data-ag-row-mode]').forEach(el => el.removeAttribute('data-ag-row-mode'));
    document.querySelectorAll('[data-ag-lang-row="1"], [data-ag-patch-update-row="1"], [data-ag-patch-update-drawer="1"], [data-ag-update-nav-dot="1"]').forEach(el => el.remove());
    window.__ag_on_update_status = null;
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
    cleanupTokenAnalyticsDom();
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
    for (const ttId of ['ag-live-metrics-tooltip', 'ag-ext-cli-tooltip']) {
      const tt = document.getElementById(ttId);
      if (tt) tt.remove();
    }
    window.__ag_ctx_popover_ext_ready = false;
    window.__ag_rerender_native_perf_fn = null;
    window.__ag_rerender_ext_cli_fn = null;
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
    window.__ag_theme_colors_was_active = false;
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
  // 0.9 统一 O(1) 分层缓存 PDF 预览子树识别（Issue #84 + #86 + PR #87）
  // 静态路径零 closest/HTMLCollection 扫描 + 事件驱动 pdfSentinelObs 脏标记，
  // 动态路径零 clientWidth/clientHeight 强制同步布局。
  // ============================================================================
  const PDF_SUBTREE_SELECTOR =
    '.pdf-sdk-root, .pdf-viewer, .pdfViewer, .pdf-viewport, .page-container, .textLayer, .annotationLayer, .canvasWrapper, [data-page-number], canvas';
  const PDF_STATIC_CONTAINER_SEL =
    '.pdf-sdk-root, .pdf-viewer, .pdfViewer, .pdf-viewport, .page-container, .textLayer, .canvasWrapper';
  const PDF_CONTAINER_BOUNDARY_SEL =
    '[data-side-panel-body], [data-main-content-body], [data-pane-id], [data-tiling-pane], [data-split-root], .agy-inset-shell, .agy-sheet, [role="dialog"], .settings-modal-container, header, nav, aside, main';
  const PDF_NON_PREVIEW_GUARD_SEL =
    '[id="antigravity.agentSidePanelInputBox"], [data-testid="agent-input-box"], [data-testid="conversation-view"], [data-testid="conversation-list-sidebar"], [data-testid="settings-button"], [data-side-panel-strip], [role="dialog"], .settings-modal-container, [data-testid="side-question-tab-conversation"], [data-testid="subagent-tab-conversation"], [data-testid="home-greeting"], .agy-home';
  const PDF_IGNORE_CANVAS_ANCESTOR_SEL =
    '[data-testid="conversation-view"], [data-testid="conversation-list-sidebar"], [role="dialog"], .settings-modal-container, .xterm, .monaco-editor, .monaco-diff-editor, #ag-token-analytics-panel';

  let staticPdfCache = typeof WeakMap === 'function' ? new WeakMap() : null;
  let staticCheckedSet = typeof WeakSet === 'function' ? new WeakSet() : null;
  let dynamicPdfCache = typeof WeakMap === 'function' ? new WeakMap() : null;
  let dynamicPdfRootSet = new Set();
  let pdfRootsDirty = true;
  let lastPdfCanvasScanTs = 0;
  let lastPdfCanvasCount = -1;
  let lastPdfCanvasFirst = null;
  let lastPdfCanvasLast = null;
  const PDF_CANVAS_SCAN_THROTTLE_MS = 300;
  const PDF_CANVAS_MAX_INSPECT = 64;

  function buildGuardAncestorSet(guards) {
    const anc = new Set();
    for (let i = 0; i < guards.length; i++) {
      for (let p = guards[i] ? guards[i].parentElement : null; p; p = p.parentElement) {
        if (anc.has(p)) break;
        anc.add(p);
      }
    }
    return anc;
  }

  function containsAnyGuard(el, guards, guardAncestors) {
    if (guardAncestors) return guardAncestors.has(el);
    for (let i = 0; i < guards.length; i++) {
      if (guards[i] !== el && el.contains(guards[i])) return true;
    }
    return false;
  }

  function pdfRootSetsEqual(a, b) {
    if (a.size !== b.size) return false;
    for (const item of a) {
      if (!b.has(item)) return false;
    }
    return true;
  }

  function nodeTouchesDynamicCanvas(n) {
    if (!n || n.nodeType !== 1) return false;
    if (staticPdfCache && staticPdfCache.get(n) === true) return false;
    if (n.tagName === 'CANVAS') return true;
    if (dynamicPdfRootSet.size > 0 && dynamicPdfRootSet.has(n)) return true;
    if (n.firstElementChild && typeof n.getElementsByTagName === 'function') {
      const inner = n.getElementsByTagName('canvas');
      if (inner && inner.length > 0) return true;
    }
    return false;
  }

  const pdfSentinelObs =
    !IS_SWARM_PLUGIN_FRAME && typeof MutationObserver === 'function' && typeof document !== 'undefined' && document.documentElement
      ? new MutationObserver((mutations) => {
          if (pdfRootsDirty) return;
          for (let i = 0; i < mutations.length; i++) {
            const m = mutations[i];
            const t = m.target;
            if (t && staticPdfCache && staticPdfCache.get(t) === true) continue;
            if (m.type === 'attributes') {
              if (t && t.nodeType === 1 && t.tagName === 'CANVAS') {
                pdfRootsDirty = true;
                return;
              }
              continue;
            }
            if (m.type === 'childList') {
              const added = m.addedNodes;
              for (let j = 0; j < added.length; j++) {
                if (nodeTouchesDynamicCanvas(added[j])) {
                  pdfRootsDirty = true;
                  return;
                }
              }
              const removed = m.removedNodes;
              for (let k = 0; k < removed.length; k++) {
                if (nodeTouchesDynamicCanvas(removed[k])) {
                  pdfRootsDirty = true;
                  return;
                }
              }
            }
          }
        })
      : null;

  if (pdfSentinelObs) {
    try {
      pdfSentinelObs.observe(document.documentElement, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['width', 'height']
      });
    } catch (e) {}
  }

  function refreshDynamicPdfRoots(fromObserver) {
    if (fromObserver && !pdfRootsDirty) return;
    if (typeof document === 'undefined' || typeof document.getElementsByTagName !== 'function') return;
    const canvases = document.getElementsByTagName('canvas');
    const count = canvases ? canvases.length : 0;
    if (count === 0) {
      if (dynamicPdfRootSet.size > 0) {
        dynamicPdfRootSet.clear();
        if (typeof WeakMap === 'function') dynamicPdfCache = new WeakMap();
      }
      pdfRootsDirty = false;
      lastPdfCanvasCount = 0;
      lastPdfCanvasFirst = null;
      lastPdfCanvasLast = null;
      return;
    }
    const firstCv = canvases[0] || null;
    const lastCv = canvases[count - 1] || null;
    const sameCollectionEnds =
      count === lastPdfCanvasCount &&
      firstCv === lastPdfCanvasFirst &&
      lastCv === lastPdfCanvasLast &&
      Boolean(!firstCv || firstCv.isConnected) &&
      Boolean(!lastCv || lastCv.isConnected);
    const now =
      typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now();
    const throttleMs = dynamicPdfRootSet.size > 0 ? PDF_CANVAS_SCAN_THROTTLE_MS : 80;
    if (!pdfRootsDirty && sameCollectionEnds && now - lastPdfCanvasScanTs < throttleMs) {
      return;
    }
    pdfRootsDirty = false;
    lastPdfCanvasScanTs = now;
    lastPdfCanvasCount = count;
    lastPdfCanvasFirst = firstCv;
    lastPdfCanvasLast = lastCv;

    const nextRoots = new Set();
    const seenParents = new Set();
    let guardEls = null;
    let guardAncestors = null;
    const limit = Math.min(count, PDF_CANVAS_MAX_INSPECT);
    for (let i = 0; i < limit; i++) {
      const cv = canvases[i];
      if (!cv || !cv.isConnected) continue;
      const w = Number(cv.width) || 0;
      const h = Number(cv.height) || 0;
      if (w < 120 || h < 120) continue;
      if (
        typeof cv.hasAttribute === 'function' &&
        !cv.hasAttribute('width') &&
        !cv.hasAttribute('height') &&
        w === 300 &&
        h === 150
      ) {
        continue;
      }
      const startParent = cv.parentElement;
      if (!startParent || seenParents.has(startParent)) continue;
      seenParents.add(startParent);
      if (staticPdfCache && staticPdfCache.get(startParent) === true) continue;
      if (cv.closest && (cv.closest(PDF_STATIC_CONTAINER_SEL) || cv.closest(PDF_IGNORE_CANVAS_ANCESTOR_SEL))) {
        continue;
      }

      let best = null;
      let cur = startParent;
      for (let depth = 0; depth < 16 && cur && cur !== document.body && cur !== document.documentElement; depth++) {
        if (cur.matches && (cur.matches(PDF_CONTAINER_BOUNDARY_SEL) || cur.matches(PDF_NON_PREVIEW_GUARD_SEL))) {
          break;
        }
        if (guardEls === null) {
          guardEls = document.querySelectorAll(PDF_NON_PREVIEW_GUARD_SEL);
          guardAncestors = buildGuardAncestorSet(guardEls);
        }
        if (containsAnyGuard(cur, guardEls, guardAncestors)) {
          break;
        }
        best = cur;
        cur = cur.parentElement;
      }
      if (best) nextRoots.add(best);
    }

    if (!pdfRootSetsEqual(nextRoots, dynamicPdfRootSet)) {
      dynamicPdfRootSet = nextRoots;
      if (typeof WeakMap === 'function') dynamicPdfCache = new WeakMap();
    }
  }

  function isPdfSubtreeInternal(node, fromObserver) {
    if (!node) return false;
    const el = node.nodeType === 3 ? node.parentElement : node;
    if (!el || el.nodeType !== 1) return false;
    if (el.tagName === 'CANVAS') return true;

    if (staticPdfCache && staticPdfCache.get(el) === true) return true;

    if (!staticCheckedSet || !staticCheckedSet.has(el)) {
      const parentEl = el.parentElement;
      if (parentEl && staticPdfCache && staticPdfCache.get(parentEl) === true) {
        staticPdfCache.set(el, true);
        return true;
      }
      try {
        const staticRoot = typeof el.closest === 'function' ? el.closest(PDF_SUBTREE_SELECTOR) : null;
        if (staticRoot) {
          if (staticPdfCache) {
            staticPdfCache.set(el, true);
            for (let p = parentEl; p && p.nodeType === 1 && p !== staticRoot.parentElement; p = p.parentElement) {
              if (staticPdfCache.get(p) === true) break;
              staticPdfCache.set(p, true);
            }
          }
          return true;
        }
      } catch (e) {}
      if (staticCheckedSet && el.isConnected) {
        staticCheckedSet.add(el);
      }
    }

    refreshDynamicPdfRoots(fromObserver);

    if (dynamicPdfCache) {
      const cached = dynamicPdfCache.get(el);
      if (cached !== undefined) return cached;
    }

    let matched = false;
    const walked = [];
    if (dynamicPdfRootSet.size > 0) {
      for (
        let p = el;
        p && p.nodeType === 1 && p !== document.body && p !== document.documentElement;
        p = p.parentElement
      ) {
        if (dynamicPdfRootSet.has(p)) {
          matched = true;
          break;
        }
        if (dynamicPdfCache) {
          const pc = dynamicPdfCache.get(p);
          if (pc !== undefined) {
            matched = pc;
            break;
          }
        }
        walked.push(p);
      }
    }

    if (dynamicPdfCache && (matched || el.isConnected)) {
      dynamicPdfCache.set(el, matched);
      for (let i = 0; i < walked.length; i++) {
        const wEl = walked[i];
        if (matched || (wEl.isConnected && !(wEl.matches && wEl.matches(PDF_CONTAINER_BOUNDARY_SEL)))) {
          dynamicPdfCache.set(wEl, matched);
        }
      }
    }
    return matched;
  }

  function isPdfSubtree(node) {
    return isPdfSubtreeInternal(node, true);
  }

  window.__ag_is_pdf_subtree = function isPdfSubtreePublic(node) {
    return isPdfSubtreeInternal(node, false);
  };
  window.__ag_cleanup_fns.push(() => {
    if (pdfSentinelObs) {
      try {
        pdfSentinelObs.disconnect();
      } catch (e) {}
    }
    dynamicPdfRootSet.clear();
    if (typeof WeakMap === 'function') {
      staticPdfCache = new WeakMap();
      dynamicPdfCache = new WeakMap();
    }
    if (typeof WeakSet === 'function') {
      staticCheckedSet = new WeakSet();
    }
    pdfRootsDirty = true;
    lastPdfCanvasScanTs = 0;
    lastPdfCanvasCount = -1;
    lastPdfCanvasFirst = null;
    lastPdfCanvasLast = null;
    window.__ag_is_pdf_subtree = null;
  });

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
  const RE_THEME_COLORS_LIGHT =
    /\/\* __AG_THEME_COLORS_LIGHT_START__ \*\/[\s\S]*?\/\* __AG_THEME_COLORS_LIGHT_END__ \*\//g;
  const RE_THEME_COLORS_DARK =
    /\/\* __AG_THEME_COLORS_DARK_START__ \*\/[\s\S]*?\/\* __AG_THEME_COLORS_DARK_END__ \*\//g;
  const DARK_RULES_SPLIT_MARKER = '/* __AG_DARK_RULES_START__ */';
  const WIDGETS_CSS_SPLIT_MARKER = '/* __AG_WIDGETS_CSS_START__ */';
  const CORE_WIDGETS_SPLIT_MARKER = '/* __AG_CORE_WIDGETS_CSS_START__ */';
  const TA_CSS_START_MARKER = '/* __AG_TOKEN_ANALYTICS_CSS_START__ */';
  const TA_CSS_END_MARKER = '/* __AG_TOKEN_ANALYTICS_CSS_END__ */';
  const CM_CSS_START_MARKER = '/* __AG_CONTEXT_MENU_CSS_START__ */';
  const CM_CSS_END_MARKER = '/* __AG_CONTEXT_MENU_CSS_END__ */';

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

    const taStart = restWidgets.indexOf(TA_CSS_START_MARKER);
    const taEnd = restWidgets.indexOf(TA_CSS_END_MARKER);
    let taPart = '';
    if (taStart >= 0 && taEnd > taStart) {
      taPart = restWidgets.slice(taStart, taEnd + TA_CSS_END_MARKER.length);
      restWidgets = restWidgets.slice(0, taStart) + restWidgets.slice(taEnd + TA_CSS_END_MARKER.length);
    }

    WIDGETS_CORE_CSS = restWidgets.trim();
    WIDGETS_SETTINGS_CSS = (appearancePart + '\n' + taPart).trim();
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
    SETTINGS_OPEN_MODAL_SEL +
    ', #ag-token-analytics-panel:not([hidden])';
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
    window.__ag_theme_was_active = true;
  } else {
    applyThemeVars({});
    if (window.__ag_theme_colors_was_active || window.__ag_theme_was_active) {
      window.__ag_theme_colors_was_active = false;
      window.__ag_theme_was_active = false;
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

  // 斜杠 `/` 菜单双行折行 DOM 标记（纯 DOM 检测，无 CSS 伪类回溯、无 React Fiber）
  if (!IS_SWARM_PLUGIN_FRAME && ENABLED) {
    const SLASH_MENU_SEL = '[data-mention-menu][role="listbox"], [data-testid="agent-input-box"] [role="listbox"]';
    const SLASH_CMD_RE = /^\/[A-Za-z0-9._-]+(?:\s|$)/;
    let slashMenuFrame = 0;
    let slashActiveComposer = null;

    const clearSlashMenuAttrs = (root) => {
      if (!root || !root.querySelectorAll) return;
      root.querySelectorAll('[data-ag-slash-menu]').forEach((el) => el.removeAttribute('data-ag-slash-menu'));
      root.querySelectorAll('[data-ag-slash-item]').forEach((el) => el.removeAttribute('data-ag-slash-item'));
    };

    const isSlashOptionLabel = (opt) => {
      if (!opt) return false;
      const lblEl = opt.querySelector('[data-testid="menu-option-label"]') || opt;
      const txt = String(lblEl.textContent || '').trim();
      return SLASH_CMD_RE.test(txt);
    };

    const optionHasDescription = (opt) => {
      if (!opt) return false;
      if (opt.querySelector('[data-testid="menu-option-description"]')) return true;
      const truncs = opt.querySelectorAll('.truncate');
      for (let i = 0; i < truncs.length; i++) {
        const el = truncs[i];
        const tid = el.getAttribute('data-testid') || '';
        if (tid !== 'menu-option-label' && tid !== 'menu-option-trailing-label' && (el.textContent || '').trim()) {
          return true;
        }
      }
      return false;
    };

    const syncSlashMenus = () => {
      slashMenuFrame = 0;
      try {
        const menus = document.querySelectorAll(SLASH_MENU_SEL);
        if (!menus.length) return;
        for (let i = 0; i < menus.length; i++) {
          const menu = menus[i];
          const options = menu.querySelectorAll('[role="option"]');
          let isSlashMenu = false;
          for (let j = 0; j < options.length && j < 3; j++) {
            if (isSlashOptionLabel(options[j])) {
              isSlashMenu = true;
              break;
            }
          }
          if (isSlashMenu) {
            if (menu.getAttribute('data-ag-slash-menu') !== '1') {
              menu.setAttribute('data-ag-slash-menu', '1');
            }
            for (let j = 0; j < options.length; j++) {
              const opt = options[j];
              if (optionHasDescription(opt)) {
                if (opt.getAttribute('data-ag-slash-item') !== '1') {
                  opt.setAttribute('data-ag-slash-item', '1');
                }
              } else if (opt.hasAttribute('data-ag-slash-item')) {
                opt.removeAttribute('data-ag-slash-item');
              }
            }
          } else {
            if (menu.hasAttribute('data-ag-slash-menu')) menu.removeAttribute('data-ag-slash-menu');
            menu.querySelectorAll('[data-ag-slash-item]').forEach((el) => el.removeAttribute('data-ag-slash-item'));
          }
        }
      } catch (e) {}
    };

    const scheduleSlashMenuSync = () => {
      if (slashMenuFrame) return;
      slashMenuFrame = requestAnimationFrame(syncSlashMenus);
    };

    const hasRelevantSlashMutation = (mutations) => {
      if (document.querySelector(SLASH_MENU_SEL)) return true;
      for (let i = 0; i < mutations.length; i++) {
        const added = mutations[i].addedNodes;
        if (added) {
          for (let j = 0; j < added.length; j++) {
            const n = added[j];
            if (n && n.nodeType === 1 && (n.matches?.(SLASH_MENU_SEL) || n.querySelector?.(SLASH_MENU_SEL))) {
              return true;
            }
          }
        }
      }
      return false;
    };

    const slashMenuObs =
      typeof MutationObserver !== 'undefined'
        ? new MutationObserver((mutations) => {
            if (slashMenuFrame || !hasRelevantSlashMutation(mutations)) return;
            scheduleSlashMenuSync();
          })
        : null;

    const onComposerSlashInput = () => {
      scheduleSlashMenuSync();
    };

    const stopWatchingSlashComposer = () => {
      slashMenuObs?.disconnect();
      if (slashActiveComposer) {
        slashActiveComposer.removeEventListener('input', onComposerSlashInput, true);
      }
      if (slashMenuFrame) {
        cancelAnimationFrame(slashMenuFrame);
        slashMenuFrame = 0;
      }
      slashActiveComposer = null;
    };

    const watchFocusedSlashComposer = () => {
      const ae = document.activeElement;
      if (ae && isPdfSubtree(ae)) {
        stopWatchingSlashComposer();
        return;
      }
      if (ae && typeof ae.closest === 'function' && ae.closest(SLASH_MENU_SEL)) return;
      const composer = ae && typeof ae.closest === 'function' ? ae.closest('[data-testid="agent-input-box"]') : null;
      if (composer === slashActiveComposer) return;
      stopWatchingSlashComposer();
      if (!composer) return;
      slashActiveComposer = composer;
      slashActiveComposer.addEventListener('input', onComposerSlashInput, true);
      slashMenuObs?.observe(composer, { childList: true, subtree: true });
      syncSlashMenus();
    };

    const slashPortalObs =
      typeof MutationObserver !== 'undefined'
        ? new MutationObserver((mutations) => {
            if (slashMenuFrame) return;
            for (let i = 0; i < mutations.length; i++) {
              const added = mutations[i].addedNodes;
              if (!added) continue;
              for (let j = 0; j < added.length; j++) {
                const n = added[j];
                if (
                  n &&
                  n.nodeType === 1 &&
                  (n.matches?.('[data-mention-menu][role="listbox"]') ||
                    n.querySelector?.('[data-mention-menu][role="listbox"]'))
                ) {
                  scheduleSlashMenuSync();
                  return;
                }
              }
            }
          })
        : null;
    if (slashPortalObs && document.body) {
      slashPortalObs.observe(document.body, { childList: true });
    }

    document.addEventListener('focusin', watchFocusedSlashComposer, true);
    window.__ag_cleanup_fns.push(() => {
      document.removeEventListener('focusin', watchFocusedSlashComposer, true);
      stopWatchingSlashComposer();
      slashPortalObs?.disconnect();
      clearSlashMenuAttrs(document);
    });
    watchFocusedSlashComposer();
    syncSlashMenus();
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

      const themeActive = MODULES.theme !== false && MODULES.themeColors !== false;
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
      if (themeActive) {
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
      syncAppearanceLangToggle();
      if (typeof syncAllAppearanceUpdateUi === 'function') {
        syncAllAppearanceUpdateUi();
      }
      if (typeof window.__ag_rerender_token_analytics_lang === 'function') {
        try {
          window.__ag_rerender_token_analytics_lang();
        } catch (e) {}
      }
      if (typeof window.__ag_rerender_native_perf_fn === 'function') {
        try {
          window.__ag_rerender_native_perf_fn();
        } catch (e) {}
      }
      if (typeof window.__ag_rerender_ext_cli_fn === 'function') {
        try {
          window.__ag_rerender_ext_cli_fn();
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

    function sendUpdateAction(action, extra = {}) {
      try {
        if (typeof window.__agUpdateAction === 'function') {
          window.__agUpdateAction(JSON.stringify(Object.assign({ action }, extra)));
        }
      } catch (e) {}
    }

    function copyTextToClipboardSafe(text) {
      if (!text) return;
      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          navigator.clipboard.writeText(text).catch(() => {});
          return;
        }
      } catch (e) {}
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', 'true');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        ta.style.pointerEvents = 'none';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      } catch (e) {}
    }

    function formatUpdateCheckedTime(isoStr) {
      if (!isoStr || typeof isoStr !== 'string') return '';
      try {
        const d = new Date(isoStr);
        if (Number.isNaN(d.getTime())) return isoStr;
        const pad = (n) => String(n).padStart(2, '0');
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
      } catch (e) {
        return isoStr;
      }
    }

    function formatUpdateBundleBytes(bytes) {
      const n = Number(bytes);
      if (!Number.isFinite(n) || n <= 0) return '';
      if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
      return `${Math.max(1, Math.round(n / 1024))} KB`;
    }

    function formatUpdateSourceLabel(source) {
      const s = String(source || '').trim();
      if (!s) return '';
      if (s === 'local-repo') return isUiEnglish() ? 'Local Repo' : '本地源码仓库';
      if (s === 'github-release' || s === 'github-releases-redirect' || s === 'github-release-full') {
        return 'GitHub Release';
      }
      return s;
    }

    function syncSettingsAppearanceUpdateDot() {
      if (IS_SWARM_PLUGIN_FRAME) return;
      const modal = document.querySelector(SETTINGS_OPEN_MODAL_SEL);
      if (!modal) return;
      const showDot = Boolean(
        MODULES.updateCheck !== false &&
          currentUpdateStatus &&
          currentUpdateStatus.enabled !== false &&
          ((currentUpdateStatus.updateAvailable && !currentUpdateStatus.dismissed) ||
            currentUpdateStatus.localSyncAvailable)
      );
      const sig = showDot ? '1' : '0';
      if (modal.__ag_last_upd_dot_sig === sig && (!showDot || modal.querySelector('[data-ag-update-nav-dot="1"]'))) {
        return;
      }
      modal.__ag_last_upd_dot_sig = sig;
      let navBtns = modal.querySelectorAll('[data-testid="settings-nav-item-Appearance"]');
      const usingAppearanceNav = navBtns.length > 0;
      if (!usingAppearanceNav) {
        navBtns = modal.querySelectorAll('[data-testid="settings-nav-item-General"]');
      } else {
        modal.querySelectorAll('[data-testid="settings-nav-item-General"] [data-ag-update-nav-dot="1"]').forEach((d) => d.remove());
      }
      for (let i = 0; i < navBtns.length; i++) {
        const btn = navBtns[i];
        let dot = btn.querySelector('[data-ag-update-nav-dot="1"]');
        if (showDot) {
          if (!dot) {
            dot = document.createElement('span');
            dot.setAttribute('data-ag-update-nav-dot', '1');
            dot.setAttribute('aria-hidden', 'true');
            btn.appendChild(dot);
          }
        } else if (dot) {
          dot.remove();
        }
      }
    }

    function syncAppearanceUpdateRowOnCard(card, baseThemeRow) {
      if (!card) return;
      const shouldShow = Boolean(
        !IS_SWARM_PLUGIN_FRAME &&
          MODULES.updateCheck !== false &&
          currentUpdateStatus &&
          currentUpdateStatus.enabled !== false
      );
      let row = card.querySelector('[data-ag-patch-update-row="1"]');
      let drawer = card.querySelector('[data-ag-patch-update-drawer="1"]');
      if (!shouldShow) {
        if (row) row.remove();
        if (drawer) drawer.remove();
        return;
      }

      const st = currentUpdateStatus;
      const uiStr = getSelfUiStrings();
      const baseRowClass =
        baseThemeRow?.className || 'py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center';
      const hasRemoteUpdate = Boolean(st.updateAvailable && !st.dismissed && st.latestVersion);
      const hasLocalSync = Boolean(st.localSyncAvailable);
      const hasActiveAction = hasRemoteUpdate || hasLocalSync;
      const sig = JSON.stringify({
        lang: isUiEnglish() ? 'en' : 'zh',
        cur: st.currentVersion || '',
        lat: st.latestVersion || '',
        avail: Boolean(st.updateAvailable),
        local: Boolean(st.localSyncAvailable),
        localFiles: Array.isArray(st.localChangedFiles) ? st.localChangedFiles.join(',') : '',
        localVer: st.localRepoVersion || '',
        hostMode: st.hostingMode || '',
        incompatHost: Boolean(st.incompatibleHost),
        incompatNode: Boolean(st.incompatibleNode),
        minAg: st.minAntigravityVersion || '',
        minNode: st.minNodeVersion || '',
        hostVer: st.hostAppVersion || '',
        dis: Boolean(st.dismissed),
        chk: Boolean(st.checking),
        upg: Boolean(st.upgrading),
        upgSrc: st.upgradingSource || '',
        err: st.upgradeError || '',
        cat: st.checkedAt || '',
        bytes: st.bundleBytes || 0,
        clLen: Array.isArray(st.changelog) ? st.changelog.length : 0,
        open: Boolean(updateChangelogOpen),
        copied: Boolean(updateCopyDone)
      });

      if (!row) {
        row = document.createElement('div');
        row.setAttribute('data-ag-patch-update-row', '1');
        card.appendChild(row);
      }
      if (!drawer) {
        drawer = document.createElement('div');
        drawer.setAttribute('data-ag-patch-update-drawer', '1');
        card.insertBefore(drawer, row.nextSibling);
      } else if (drawer.parentElement !== card || row.nextSibling !== drawer) {
        card.insertBefore(drawer, row.nextSibling);
      }
      if (row.getAttribute('data-ag-update-sig') === sig) return;
      row.setAttribute('data-ag-update-sig', sig);

      const clItems = Array.isArray(st.changelog) ? st.changelog : [];
      const hasChangelog = clItems.length > 0;
      row.className = hasActiveAction ? `${baseRowClass} ag-patch-update-row--stacked` : baseRowClass;
      row.innerHTML = '';
      drawer.innerHTML = '';
      drawer.hidden = !(hasRemoteUpdate && hasChangelog && updateChangelogOpen);

      const curVer = st.currentVersion || '6.3.10-eric.1';
      const latVer = st.latestVersion || curVer;
      const isCurPrerelease = /-(?:rc|beta|alpha)(?:[0-9A-Za-z.-]*)/i.test(curVer);
      const checkedTime = formatUpdateCheckedTime(st.checkedAt);
      const sizeText = formatUpdateBundleBytes(st.bundleBytes);
      const appendHostPill = (container) => {
        if (!st.hostingMode) return;
        const hp = document.createElement('span');
        hp.className = 'ag-patch-ver-badge is-host';
        hp.textContent = st.hostingMode === 'sidecar-plugin' ? 'Sidecar' : 'LaunchAgent';
        container.appendChild(hp);
      };
      const appendPrereleasePill = (container) => {
        if (!isCurPrerelease) return;
        const pp = document.createElement('span');
        pp.className = 'ag-patch-ver-badge is-prerelease';
        pp.textContent = uiStr.updatePrereleaseBadge;
        container.appendChild(pp);
      };

      if (hasRemoteUpdate || hasLocalSync) {
        row.setAttribute('data-ag-update-state', hasRemoteUpdate ? 'available' : 'local-sync');
        const head = document.createElement('div');
        head.className = 'ag-patch-update-head';

        const titleWrap = document.createElement('div');
        titleWrap.className = 'ag-patch-update-title-wrap';
        const lbl = document.createElement('span');
        lbl.className = 'ag-patch-update-label';
        lbl.textContent = uiStr.updateRowLabel;
        const badge = document.createElement('span');
        badge.className = hasRemoteUpdate ? 'ag-patch-ver-badge is-available' : 'ag-patch-ver-badge is-local';
        if (hasRemoteUpdate) {
          badge.textContent = `v${curVer} → v${latVer}`;
        } else {
          const localVerSuffix = st.localRepoVersion && st.localRepoVersion !== curVer ? ` (v${st.localRepoVersion})` : '';
          badge.textContent = `v${curVer} · ${uiStr.updateLocalReadyBadge}${localVerSuffix}`;
        }
        titleWrap.appendChild(lbl);
        titleWrap.appendChild(badge);
        appendPrereleasePill(titleWrap);
        appendHostPill(titleWrap);
        head.appendChild(titleWrap);

        if (hasRemoteUpdate) {
          const dismissBtn = document.createElement('button');
          dismissBtn.type = 'button';
          dismissBtn.className = 'ag-patch-update-btn ag-patch-update-btn--ghost';
          dismissBtn.disabled = Boolean(st.upgrading || st.checking);
          dismissBtn.textContent = uiStr.updateDismissBtn;
          dismissBtn.addEventListener('click', (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            updateChangelogOpen = false;
            sendUpdateAction('dismiss', { version: latVer });
          });
          head.appendChild(dismissBtn);
        }

        const desc = document.createElement('div');
        desc.className = 'ag-patch-update-desc';
        const parts = [];
        if (hasRemoteUpdate) {
          if (sizeText) parts.push(sizeText);
          const srcLabel = formatUpdateSourceLabel(st.source);
          if (srcLabel) parts.push(srcLabel);
          parts.push(uiStr.updateNoRestartNote);
        } else {
          const cnt = Array.isArray(st.localChangedFiles) ? st.localChangedFiles.length : 1;
          parts.push(uiStr.updateLocalDesc.replace('{count}', String(Math.max(1, cnt))));
          if (Array.isArray(st.localChangedFiles) && st.localChangedFiles.length > 0) {
            parts.push(st.localChangedFiles.slice(0, 4).join(', '));
          }
        }
        desc.textContent = parts.join(' · ');

        const actions = document.createElement('div');
        actions.className = 'ag-patch-update-actions';

        if (hasRemoteUpdate) {
          const upgradeBtn = document.createElement('button');
          upgradeBtn.type = 'button';
          upgradeBtn.className = 'ag-patch-update-btn ag-patch-update-btn--primary';
          upgradeBtn.disabled = Boolean(st.upgrading || st.checking);
          upgradeBtn.textContent = st.upgrading ? uiStr.updateUpgradingBtn : uiStr.updateUpgradeNowBtn;
          upgradeBtn.addEventListener('click', (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            sendUpdateAction('upgrade');
          });
          actions.appendChild(upgradeBtn);
        }

        if (hasLocalSync) {
          const localBtn = document.createElement('button');
          localBtn.type = 'button';
          localBtn.className = hasRemoteUpdate
            ? 'ag-patch-update-btn'
            : 'ag-patch-update-btn ag-patch-update-btn--primary';
          localBtn.disabled = Boolean(st.upgrading || st.checking);
          localBtn.textContent =
            st.upgrading && st.upgradingSource === 'local-repo' ? uiStr.updateLocalSyncingBtn : uiStr.updateLocalSyncBtn;
          localBtn.addEventListener('click', (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            sendUpdateAction('upgradeLocal');
          });
          actions.appendChild(localBtn);
        }

        if (hasRemoteUpdate && hasChangelog) {
          const clBtn = document.createElement('button');
          clBtn.type = 'button';
          clBtn.className = 'ag-patch-update-btn';
          clBtn.textContent = updateChangelogOpen ? uiStr.updateHideChangelogBtn : uiStr.updateChangelogBtn;
          clBtn.addEventListener('click', (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            updateChangelogOpen = !updateChangelogOpen;
            row.removeAttribute('data-ag-update-sig');
            syncAppearanceUpdateRowOnCard(card, baseThemeRow);
          });
          actions.appendChild(clBtn);
        }

        if (hasRemoteUpdate) {
          const copyBtn = document.createElement('button');
          copyBtn.type = 'button';
          copyBtn.className = 'ag-patch-update-btn';
          copyBtn.textContent = updateCopyDone ? uiStr.updateCopiedBtn : uiStr.updateCopyCmdBtn;
          copyBtn.addEventListener('click', (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            copyTextToClipboardSafe(st.upgradeCommand || 'node ~/.gemini/antigravity/theme-patch/install.mjs upgrade');
            updateCopyDone = true;
            row.removeAttribute('data-ag-update-sig');
            syncAppearanceUpdateRowOnCard(card, baseThemeRow);
            if (updateCopyTimer) clearTimeout(updateCopyTimer);
            updateCopyTimer = setTimeout(() => {
              updateCopyDone = false;
              updateCopyTimer = null;
              if (row.isConnected) {
                row.removeAttribute('data-ag-update-sig');
                syncAppearanceUpdateRowOnCard(card, baseThemeRow);
              }
            }, 1800);
          });
          actions.appendChild(copyBtn);

          const relBtn = document.createElement('button');
          relBtn.type = 'button';
          relBtn.className = 'ag-patch-update-btn';
          relBtn.textContent = uiStr.updateReleaseBtn;
          relBtn.addEventListener('click', (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            sendUpdateAction('openRelease', { url: st.releaseUrl });
          });
          actions.appendChild(relBtn);
        }

        const recheckBtn = document.createElement('button');
        recheckBtn.type = 'button';
        recheckBtn.className = 'ag-patch-update-btn ag-patch-update-btn--ghost';
        recheckBtn.disabled = Boolean(st.checking || st.upgrading);
        recheckBtn.textContent = st.checking ? uiStr.updateCheckingBtn : uiStr.updateCheckBtn;
        recheckBtn.addEventListener('click', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          sendUpdateAction('check');
        });
        actions.appendChild(recheckBtn);

        row.appendChild(head);
        row.appendChild(desc);
        row.appendChild(actions);

        if (st.upgradeError) {
          const errLine = document.createElement('div');
          errLine.className = 'ag-patch-update-error';
          errLine.textContent = `${uiStr.updateErrorPrefix}${st.upgradeError}`;
          row.appendChild(errLine);
        }

        if (hasRemoteUpdate && hasChangelog && updateChangelogOpen) {
          drawer.hidden = false;
          const ul = document.createElement('ul');
          ul.className = 'ag-patch-update-cl-list';
          for (const item of clItems) {
            const li = document.createElement('li');
            li.textContent = item;
            ul.appendChild(li);
          }
          drawer.appendChild(ul);
          const cmdBox = document.createElement('div');
          cmdBox.className = 'ag-patch-update-cmd-box';
          cmdBox.textContent = st.upgradeCommand || 'node ~/.gemini/antigravity/theme-patch/install.mjs upgrade';
          drawer.appendChild(cmdBox);
        }
      } else {
        const isIncompatible = Boolean((st.incompatibleHost || st.incompatibleNode) && st.latestVersion);
        row.setAttribute(
          'data-ag-update-state',
          isIncompatible ? 'incompatible' : st.updateAvailable && st.dismissed ? 'dismissed' : 'latest'
        );
        const leftCol = document.createElement('div');
        leftCol.className = 'ag-patch-update-left flex-1 flex flex-col gap-0.5';

        const titleWrap = document.createElement('div');
        titleWrap.className = 'ag-patch-update-title-wrap';
        const lbl = document.createElement('span');
        lbl.className = 'ag-patch-update-label';
        lbl.textContent = uiStr.updateRowLabel;
        const badge = document.createElement('span');
        badge.className =
          isIncompatible || (st.updateAvailable && st.dismissed)
            ? 'ag-patch-ver-badge is-ignored'
            : 'ag-patch-ver-badge is-ok';
        if (isIncompatible) {
          const suffix = st.incompatibleHost ? uiStr.updateNeedHostSuffix : uiStr.updateNeedNodeSuffix;
          badge.textContent = `v${curVer} → v${latVer}${suffix}`;
        } else if (st.updateAvailable && st.dismissed) {
          badge.textContent = `v${curVer} → v${latVer}${uiStr.updateDismissedSuffix}`;
        } else {
          badge.textContent = `v${curVer} · ${uiStr.updateUpToDate}`;
        }
        titleWrap.appendChild(lbl);
        titleWrap.appendChild(badge);
        appendPrereleasePill(titleWrap);
        appendHostPill(titleWrap);
        leftCol.appendChild(titleWrap);

        const desc = document.createElement('div');
        desc.className = 'ag-patch-update-desc';
        if (isIncompatible) {
          if (st.incompatibleHost) {
            const tpl = st.hostAppVersion ? uiStr.updateIncompatHostDesc : uiStr.updateIncompatHostNoCurDesc;
            desc.textContent = tpl
              .replace('{lat}', latVer)
              .replace('{min}', st.minAntigravityVersion || '2.34.0')
              .replace('{cur}', st.hostAppVersion || '');
          } else {
            desc.textContent = uiStr.updateIncompatNodeDesc
              .replace('{lat}', latVer)
              .replace('{min}', st.minNodeVersion || '22.0.0');
          }
        } else {
          desc.textContent = checkedTime ? `${uiStr.updateCheckedPrefix}${checkedTime}` : uiStr.updateNotChecked;
        }
        leftCol.appendChild(desc);

        if (st.upgradeError) {
          const errLine = document.createElement('div');
          errLine.className = 'ag-patch-update-error';
          errLine.textContent = `${uiStr.updateErrorPrefix}${st.upgradeError}`;
          leftCol.appendChild(errLine);
        }

        const rightCol = document.createElement('div');
        rightCol.className = 'ag-patch-update-right shrink-0 flex items-center gap-1.5';

        if (isIncompatible) {
          const relBtn = document.createElement('button');
          relBtn.type = 'button';
          relBtn.className = 'ag-patch-update-btn';
          relBtn.textContent = uiStr.updateReleaseBtn;
          relBtn.addEventListener('click', (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            sendUpdateAction('openRelease', { url: st.releaseUrl });
          });
          rightCol.appendChild(relBtn);
        } else if (st.updateAvailable && st.dismissed) {
          const showBtn = document.createElement('button');
          showBtn.type = 'button';
          showBtn.className = 'ag-patch-update-btn';
          showBtn.textContent = uiStr.updateShowNewBtn;
          showBtn.addEventListener('click', (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            sendUpdateAction('clearDismiss');
          });
          rightCol.appendChild(showBtn);
        }

        const checkBtn = document.createElement('button');
        checkBtn.type = 'button';
        checkBtn.className = 'ag-patch-update-btn';
        checkBtn.disabled = Boolean(st.checking || st.upgrading);
        checkBtn.textContent = st.checking ? uiStr.updateCheckingBtn : uiStr.updateCheckBtn;
        checkBtn.addEventListener('click', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          sendUpdateAction('check');
        });
        rightCol.appendChild(checkBtn);

        row.appendChild(leftCol);
        row.appendChild(rightCol);
      }
    }

    function syncAllAppearanceUpdateUi() {
      syncSettingsAppearanceUpdateDot();
      const selector = '[data-slot="toggle-group"]:not([data-ag-lang-toggle-group="1"])';
      const groups = document.querySelectorAll(selector);
      for (let i = 0; i < groups.length; i++) {
        const g = groups[i];
        if (!isNativeThemeToggleGroup(g)) continue;
        const themeRow = g.closest ? g.closest('.agy-card > div') : null;
        const card = themeRow ? themeRow.parentElement : null;
        if (card) {
          const existingRow = card.querySelector('[data-ag-patch-update-row="1"]');
          if (existingRow) existingRow.removeAttribute('data-ag-update-sig');
          syncAppearanceUpdateRowOnCard(card, themeRow);
        }
      }
    }

    window.__ag_on_update_status = (nextStatus) => {
      if (IS_SWARM_PLUGIN_FRAME || !nextStatus || typeof nextStatus !== 'object') return;
      currentUpdateStatus = nextStatus;
      try {
        syncAllAppearanceUpdateUi();
      } catch (e) {}
    };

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
        const langAnchor = card.querySelector('[data-ag-patch-update-row="1"], [data-ag-patch-update-drawer="1"]');
        if (langAnchor && langAnchor.parentElement === card) {
          card.insertBefore(langRow, langAnchor);
        } else {
          card.appendChild(langRow);
        }
        mounted = true;
      }

      syncAppearanceUpdateRowOnCard(card, themeRow);
      syncSettingsAppearanceUpdateDot();
      return mounted;
    }

    function ensureAppearanceLangToggle(root) {
      if (!document.body) return;
      const scope = root && root.nodeType === 1 ? root : document;
      if (scope !== document && isPdfSubtree(scope)) return;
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
      } else {
        syncSettingsAppearanceUpdateDot();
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
        '[data-markdown-root], [data-testid="user-message-content"], .agy-user-bubble, .prose, .markdown, pre, code, .monaco-editor, .monaco-diff-editor, .view-lines, .code-line, .xterm, .pdf-sdk-root, .pdf-viewer, .pdfViewer, .pdf-viewport, .page-container, .textLayer, .annotationLayer, .canvasWrapper, [data-page-number], canvas, #ag-live-metrics-pill, .ag-live-metrics-pill, [data-ag-metrics-pill], [data-ag-native-ctx-ext], [data-ag-ext-cli-pill], [data-ag-lang-row="1"], [data-ag-patch-update-row="1"], [data-ag-patch-update-drawer="1"], [data-ag-update-nav-dot="1"], [data-testid="conversation-list-sidebar"], [data-testid="conversation-row-sidebar"], [data-testid="conversation-row-history"], [data-testid^="sidebar-agent-row-"]';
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
        const hasOpenSettings = Boolean(document.querySelector(SETTINGS_SURFACE_SEL));
        for (let i = 0; i < mutations.length; i++) {
          const m = mutations[i];
          if (m.type !== 'childList') continue;
          const t = m.target && m.target.nodeType === 1 ? m.target : null;
          if (t && isPdfSubtree(t)) continue;
          if (t && t.closest && t.closest(APPEARANCE_SKIP_SELECTOR)) continue;
          if (!shouldScan && m.addedNodes.length > 0) {
            for (let j = 0; j < m.addedNodes.length; j++) {
              const n = m.addedNodes[j];
              if (!n || n.nodeType !== 1) continue;
              if (isPdfSubtree(n)) continue;
              if (n.matches && n.matches(APPEARANCE_SKIP_SELECTOR)) continue;
              shouldScan = true;
              break;
            }
          }
          if (hasOpenSettings && !sawRemoved && m.removedNodes.length > 0) {
            for (let k = 0; k < m.removedNodes.length; k++) {
              const rn = m.removedNodes[k];
              if (rn && rn.nodeType === 1 && !isPdfSubtree(rn)) {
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
  // 3.5 原生上下文小窗「性能」分区注入（方案 B · 样式 1）与外部 CLI 临时状态徽标
  // 移除旧底栏指标/配额胶囊与后台 Fiber 配额轮询，复用 SQLite gen_metadata 结构化指标
  // ============================================================================
  const metricsGeneration = Symbol('metrics-payload');
  window.__ag_metrics_generation = metricsGeneration;
  const metricsIsCurrent = () => window.__ag_metrics_generation === metricsGeneration;
  const CASCADE_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const AUX_CONVO_TAB_RE =
    /^(?:side_question|subagent_convo)__([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;
  function extractAuxConvoTabUuid(raw) {
    const m = String(raw || '').trim().match(AUX_CONVO_TAB_RE);
    return m ? m[1].toLowerCase() : '';
  }

  const activeMetricsObservers = new Set();
  const activeScrollObservers = new Map();
  const activeMetricsRafs = new Set();
  const metricsRouteTimers = new Set();
  let routeCheckRafId = 0;
  let metricsDomCheckRafId = 0;
  let popoverPortalObserverStarted = false;
  let deferredRouteMountAfterAnim = false;
  let lastIndicatorClickCid = '';
  let lastIndicatorClickAt = 0;
  let lastMetricsReqAt = 0;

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

  window.__ag_flush_deferred_pill_after_pane_anim = () => {
    const needRouteMount = deferredRouteMountAfterAnim;
    deferredRouteMountAfterAnim = false;
    if (needRouteMount && typeof window.__ag_check_route_fn === 'function') {
      window.__ag_check_route_fn();
    }
  };

  if (!window.__ag_metrics_by_id || window.__ag_metrics_cache_ver !== PATCH_VERSION) {
    window.__ag_metrics_by_id = Object.create(null);
    window.__ag_metrics_cache_ver = PATCH_VERSION;
  }
  const metricsById = window.__ag_metrics_by_id;

  // 3.5.1 原生上下文小窗「性能」分区格式化与渲染（样式 1：原生列表风）
  const NP_RING_CIRCUM = 2 * Math.PI * 13;

  function normalizePerfData(payload) {
    if (!payload || typeof payload !== 'object' || !payload.hasData) return null;
    const src = payload.perf && typeof payload.perf === 'object' ? payload.perf : payload;
    const tps = typeof src.tps === 'number' && Number.isFinite(src.tps) && src.tps > 0 ? src.tps : null;
    const ttftSec =
      typeof src.ttftSec === 'number' && Number.isFinite(src.ttftSec) && src.ttftSec >= 0 ? src.ttftSec : null;
    const totalSec =
      typeof src.totalSec === 'number' && Number.isFinite(src.totalSec) && src.totalSec > 0 ? src.totalSec : null;
    const cachePct =
      typeof src.cachePct === 'number' && Number.isFinite(src.cachePct)
        ? Math.max(0, Math.min(100, Math.round(src.cachePct)))
        : null;
    const sessionCachePct =
      typeof src.sessionCachePct === 'number' && Number.isFinite(src.sessionCachePct)
        ? Math.max(0, Math.min(100, Math.round(src.sessionCachePct)))
        : null;
    if (tps === null && ttftSec === null && totalSec === null && cachePct === null && sessionCachePct === null) {
      return null;
    }
    return { tps, ttftSec, totalSec, cachePct, sessionCachePct };
  }

  function getCacheHitTone(pct) {
    if (pct >= 80) return 'good';
    if (pct >= 50) return 'warn';
    return 'crit';
  }

  function buildNativePerfSectionHtml(perf, isEn) {
    const hdr = isEn ? 'Performance' : '性能';
    const speedLabel = isEn ? 'Speed' : '生成速度';
    const cacheLabel = isEn ? 'Cache hit' : '缓存命中';
    const emptySub = isEn ? 'No data yet' : '暂无本轮数据';

    let speedValHtml = '<span class="ag-np-val ag-np-val--empty">—</span>';
    let speedSub = emptySub;
    if (perf) {
      if (perf.tps !== null) {
        speedValHtml = `<span class="ag-np-val">${perf.tps.toFixed(1)} tok/s</span>`;
      }
      const subParts = [];
      if (perf.ttftSec !== null) {
        subParts.push(isEn ? `TTFT ${perf.ttftSec.toFixed(1)}s` : `首字 ${perf.ttftSec.toFixed(1)}s`);
      }
      if (perf.totalSec !== null) {
        subParts.push(isEn ? `Total ${perf.totalSec.toFixed(1)}s` : `耗时 ${perf.totalSec.toFixed(1)}s`);
      }
      if (subParts.length > 0) speedSub = subParts.join(' · ');
    }

    let cacheRightHtml =
      '<span class="ag-np-val ag-np-val--empty">—</span>' +
      '<span class="ag-np-ring ag-np-ring--empty" aria-hidden="true"><svg viewBox="0 0 32 32" width="16" height="16" shape-rendering="geometricPrecision"><circle class="ag-np-ring-track" cx="16" cy="16" r="13" fill="none" stroke-width="3"/></svg></span>';
    if (perf && perf.cachePct !== null) {
      const pct = perf.cachePct;
      const tone = getCacheHitTone(pct);
      const offset = (NP_RING_CIRCUM * (1 - pct / 100)).toFixed(2);
      cacheRightHtml =
        `<span class="ag-np-val ag-np-tone-${tone}">${pct}%</span>` +
        `<span class="ag-np-ring" aria-hidden="true"><svg viewBox="0 0 32 32" width="16" height="16" shape-rendering="geometricPrecision">` +
        `<circle class="ag-np-ring-track" cx="16" cy="16" r="13" fill="none" stroke-width="3"/>` +
        `<circle class="ag-np-ring-fill ag-np-ring-${tone}" data-ag-cache-tone="${tone}" cx="16" cy="16" r="13" fill="none" stroke-width="4" stroke-dasharray="${NP_RING_CIRCUM.toFixed(2)}" stroke-dashoffset="${offset}" stroke-linecap="butt"/>` +
        `</svg></span>`;
    }
    const cacheSubHtml =
      perf && perf.sessionCachePct !== null
        ? `<span class="ag-np-sub">${isEn ? `Session avg ${perf.sessionCachePct}%` : `会话均 ${perf.sessionCachePct}%`}</span>`
        : '';

    return (
      `<div class="ag-np-hdr">${hdr}</div>` +
      `<div class="ag-np-row" data-ag-np-row="speed">` +
      `<span class="ag-np-lbl">${speedLabel}</span>` +
      `<span class="ag-np-right">${speedValHtml}</span>` +
      `<span class="ag-np-sub">${speedSub}</span>` +
      `</div>` +
      `<div class="ag-np-row" data-ag-np-row="cache">` +
      `<span class="ag-np-lbl">${cacheLabel}</span>` +
      `<span class="ag-np-right">${cacheRightHtml}</span>` +
      cacheSubHtml +
      `</div>`
    );
  }

  // 3.5.2 model-dispatch 外部 CLI（Codex / Claude Code）独立临时状态徽标（空闲 0 DOM 占位）
  const EXT_CLI_ENABLED = !IS_SWARM_PLUGIN_FRAME && MODULES.externalCliStatus !== false;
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
      syncExternalCliUi();
    } catch (e) {}
    return true;
  };

  let extCliTtShowTimer = null;
  let extCliTtHideTimer = null;
  let activeExtCliPill = null;

  function clearExtCliTimers() {
    if (extCliTtShowTimer) {
      try {
        clearTimeout(extCliTtShowTimer);
      } catch (e) {}
      extCliTtShowTimer = null;
    }
    if (extCliTtHideTimer) {
      try {
        clearTimeout(extCliTtHideTimer);
      } catch (e) {}
      extCliTtHideTimer = null;
    }
  }

  function hideExtCliTooltip(removeEl = false) {
    clearExtCliTimers();
    activeExtCliPill = null;
    const tt = document.getElementById('ag-ext-cli-tooltip');
    if (tt) {
      tt.removeAttribute('data-visible');
      if (removeEl) tt.remove();
    }
  }

  function scheduleExtCliTooltipHide(delayMs = 120) {
    if (extCliTtHideTimer) clearTimeout(extCliTtHideTimer);
    extCliTtHideTimer = setTimeout(() => {
      extCliTtHideTimer = null;
      const tt = document.getElementById('ag-ext-cli-tooltip');
      if (tt) tt.removeAttribute('data-visible');
      activeExtCliPill = null;
    }, delayMs);
  }

  function ensureExtCliTooltip() {
    let tt = document.getElementById('ag-ext-cli-tooltip');
    if (tt && tt.getAttribute('data-ag-tt-ver') !== PATCH_VERSION) {
      try {
        tt.remove();
      } catch (e) {}
      tt = null;
    }
    if (!tt && document.body) {
      tt = document.createElement('div');
      tt.id = 'ag-ext-cli-tooltip';
      tt.setAttribute('data-ag-no-i18n', '1');
      tt.setAttribute('data-ag-tt-ver', PATCH_VERSION);
      document.body.appendChild(tt);
    }
    if (tt && !tt.__ag_ext_tt_bound) {
      tt.__ag_ext_tt_bound = true;
      tt.addEventListener('mouseenter', () => {
        if (extCliTtHideTimer) {
          clearTimeout(extCliTtHideTimer);
          extCliTtHideTimer = null;
        }
      });
      tt.addEventListener('mouseleave', () => {
        scheduleExtCliTooltipHide(120);
      });
    }
    return tt;
  }

  function showExtCliTooltipForPill(pill) {
    if (!pill || !pill.isConnected) return;
    const html = buildExtCliTooltipHtml(extCliState, isUiEnglish(), false);
    if (!html) {
      hideExtCliTooltip(true);
      return;
    }
    const tt = ensureExtCliTooltip();
    if (!tt) return;
    if (tt.innerHTML !== html) tt.innerHTML = html;
    activeExtCliPill = pill;
    const r = pill.getBoundingClientRect();
    const ttWidth = Math.min(420, Math.max(300, tt.offsetWidth || 340));
    const left = Math.max(12, Math.min(r.left, window.innerWidth - ttWidth - 16));
    const bottomPx = Math.min(window.innerHeight - r.top + 8, window.innerHeight - (tt.offsetHeight || 120) - 12);
    tt.style.left = left + 'px';
    tt.style.bottom = Math.max(8, bottomPx) + 'px';
    tt.setAttribute('data-visible', '1');
  }

  function createExtCliPillElement() {
    const pill = document.createElement('div');
    pill.className = 'ag-ext-cli-pill';
    pill.setAttribute('data-ag-ext-cli-pill', '1');
    pill.setAttribute('data-ag-no-i18n', '1');
    pill.setAttribute('data-ag-pill-ver', PATCH_VERSION);
    pill.addEventListener('mouseenter', () => {
      pill.__ag_pointer_inside = true;
      if (extCliTtHideTimer) {
        clearTimeout(extCliTtHideTimer);
        extCliTtHideTimer = null;
      }
      if (extCliTtShowTimer) clearTimeout(extCliTtShowTimer);
      extCliTtShowTimer = setTimeout(() => {
        extCliTtShowTimer = null;
        if (pill.isConnected && pill.__ag_pointer_inside) {
          showExtCliTooltipForPill(pill);
        }
      }, 180);
    });
    pill.addEventListener('mouseleave', () => {
      pill.__ag_pointer_inside = false;
      if (extCliTtShowTimer) {
        clearTimeout(extCliTtShowTimer);
        extCliTtShowTimer = null;
      }
      scheduleExtCliTooltipHide(120);
    });
    return pill;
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
      return Array.from(document.querySelectorAll(INPUT_BOX_SELECTOR)).filter(
        (box) => box.isConnected && !box.closest('[hidden], [aria-hidden="true"], [inert]') && box.getClientRects().length > 0
      );
    } catch (e) {
      return [];
    }
  }

  function pickPrimaryInputBox(boxes) {
    if (!Array.isArray(boxes) || boxes.length === 0) return null;
    for (let i = 0; i < boxes.length; i++) {
      if (!(boxes[i].closest && boxes[i].closest('[data-pane-unfocused]'))) return boxes[i];
    }
    return boxes[0];
  }

  function syncExternalCliUi() {
    if (IS_SWARM_PLUGIN_FRAME || !metricsIsCurrent()) return;
    const inlineHtml = EXT_CLI_ENABLED ? buildExtCliInlineHtml(extCliState) : '';
    if (!inlineHtml) {
      document.querySelectorAll('[data-ag-ext-cli-pill="1"]').forEach((el) => el.remove());
      hideExtCliTooltip(true);
      return;
    }
    const boxes = getAllInputBoxes();
    const targetBox = pickPrimaryInputBox(boxes);
    const footer = targetBox ? findFooterRow(targetBox) : null;
    const leftGroup = footer && footer.children && footer.children[0] ? footer.children[0] : null;
    if (!leftGroup) {
      document.querySelectorAll('[data-ag-ext-cli-pill="1"]').forEach((el) => el.remove());
      hideExtCliTooltip(true);
      return;
    }
    let pill = leftGroup.querySelector('[data-ag-ext-cli-pill="1"]');
    if (!pill) {
      pill = createExtCliPillElement();
      leftGroup.appendChild(pill);
    }
    document.querySelectorAll('[data-ag-ext-cli-pill="1"]').forEach((el) => {
      if (el !== pill) el.remove();
    });
    if (pill.innerHTML !== inlineHtml) {
      pill.innerHTML = inlineHtml;
    }
    if (activeExtCliPill === pill) {
      const tt = document.getElementById('ag-ext-cli-tooltip');
      if (tt && tt.getAttribute('data-visible') === '1') {
        const nextTt = buildExtCliTooltipHtml(extCliState, isUiEnglish(), false);
        if (nextTt && tt.innerHTML !== nextTt) tt.innerHTML = nextTt;
      }
    }
  }
  window.__ag_rerender_ext_cli_fn = syncExternalCliUi;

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

  function resolveIndicatorCascadeId(indicatorEl) {
    if (!indicatorEl) return '';
    const boxes = getAllInputBoxes();
    const totalBoxes = boxes.length;
    const box =
      (INPUT_BOX_SELECTOR && indicatorEl.closest ? indicatorEl.closest(INPUT_BOX_SELECTOR) : null) ||
      (indicatorEl.closest
        ? indicatorEl.closest('[data-testid="conversation-view"], [data-testid="side-question-tab-content"], [data-media-drop-scope="subpane"], [data-pane-id]')
        : null);
    if (box) {
      const resolved = resolveBoxCascadeId(box, totalBoxes);
      if (resolved) return resolved;
    }
    return extractFocusedOrPrimaryCascadeId();
  }

  function resolveActivePopoverCascadeId(existingSec) {
    const now = Date.now();
    if (lastIndicatorClickCid && CASCADE_UUID_RE.test(lastIndicatorClickCid) && now - lastIndicatorClickAt < 5000) {
      return lastIndicatorClickCid;
    }
    const existingCid = existingSec ? String(existingSec.getAttribute('data-ag-cascade-id') || '').trim().toLowerCase() : '';
    if (CASCADE_UUID_RE.test(existingCid)) return existingCid;
    const expandedBtn =
      typeof document.querySelector === 'function'
        ? document.querySelector('[data-testid="context-usage-indicator"][aria-expanded="true"], [data-testid="context-usage-indicator"][data-popup-open]')
        : null;
    if (expandedBtn) {
      const btnCid = resolveIndicatorCascadeId(expandedBtn);
      if (btnCid) return btnCid;
    }
    return extractFocusedOrPrimaryCascadeId();
  }

  function cleanupDisconnectedScrollObservers() {
    for (const [scrollEl, obs] of activeScrollObservers.entries()) {
      if (!scrollEl || !scrollEl.isConnected) {
        try {
          obs.disconnect();
        } catch (e) {}
        activeScrollObservers.delete(scrollEl);
        activeMetricsObservers.delete(obs);
      }
    }
  }

  function ensureScrollTailObserver(scrollEl, panelEl) {
    if (!scrollEl || activeScrollObservers.has(scrollEl) || typeof MutationObserver !== 'function') return;
    try {
      const obs = new MutationObserver(() => {
        if (!metricsIsCurrent() || !MODULES.metrics) return;
        if (!scrollEl.isConnected || !panelEl.isConnected) {
          try {
            obs.disconnect();
          } catch (e) {}
          activeScrollObservers.delete(scrollEl);
          activeMetricsObservers.delete(obs);
          return;
        }
        const secs = scrollEl.querySelectorAll('[data-ag-native-ctx-ext="1"]');
        if (secs.length === 0) {
          mountOrUpdateNativePerfSection(panelEl);
          return;
        }
        const primary = secs[0];
        for (let i = 1; i < secs.length; i++) secs[i].remove();
        if (primary.parentElement !== scrollEl || primary.nextElementSibling !== null) {
          scrollEl.appendChild(primary);
        }
      });
      obs.observe(scrollEl, { childList: true });
      activeScrollObservers.set(scrollEl, obs);
      activeMetricsObservers.add(obs);
    } catch (e) {}
  }

  function mountOrUpdateNativePerfSection(panelEl, forcedCid = '') {
    if (IS_SWARM_PLUGIN_FRAME || !MODULES.metrics || !metricsIsCurrent() || !panelEl || !panelEl.isConnected) return null;
    const scrollEl = panelEl.parentElement;
    if (!scrollEl) return null;

    if (scrollEl.getAttribute('data-ag-ctx-popover-scroll') !== '1') {
      scrollEl.setAttribute('data-ag-ctx-popover-scroll', '1');
    }

    const existingList = scrollEl.querySelectorAll('[data-ag-native-ctx-ext="1"]');
    let sec = existingList[0] || null;
    for (let i = 1; i < existingList.length; i++) existingList[i].remove();

    const cid =
      (forcedCid && CASCADE_UUID_RE.test(forcedCid) ? forcedCid.toLowerCase() : '') ||
      resolveActivePopoverCascadeId(sec);

    if (!sec) {
      sec = document.createElement('div');
      sec.className = 'ag-native-perf-sec';
      sec.setAttribute('data-ag-native-ctx-ext', '1');
      sec.setAttribute('data-ag-no-i18n', '1');
      sec.setAttribute('data-ag-perf-ver', PATCH_VERSION);
      scrollEl.appendChild(sec);
    } else if (sec.parentElement !== scrollEl || sec.nextElementSibling !== null) {
      scrollEl.appendChild(sec);
    }

    if (cid) {
      if (sec.getAttribute('data-ag-cascade-id') !== cid) {
        sec.setAttribute('data-ag-cascade-id', cid);
      }
    } else {
      sec.removeAttribute('data-ag-cascade-id');
    }

    const payload = cid ? metricsById[cid] || null : null;
    const perf = normalizePerfData(payload);
    const isEn = isUiEnglish();
    const renderSig = `${isEn ? 'en' : 'zh'}|${cid}|${perf ? JSON.stringify(perf) : 'empty'}`;
    if (sec.getAttribute('data-ag-render-sig') !== renderSig) {
      sec.setAttribute('data-ag-render-sig', renderSig);
      sec.innerHTML = buildNativePerfSectionHtml(perf, isEn);
    }

    ensureScrollTailObserver(scrollEl, panelEl);
    return sec;
  }

  function syncOpenNativeContextPopovers(forcedCid = '') {
    if (IS_SWARM_PLUGIN_FRAME || !metricsIsCurrent()) return;
    if (!MODULES.metrics) {
      document.querySelectorAll('[data-ag-native-ctx-ext="1"]').forEach((el) => el.remove());
      document.querySelectorAll('[data-ag-ctx-popover-scroll]').forEach((el) => el.removeAttribute('data-ag-ctx-popover-scroll'));
      return;
    }
    cleanupDisconnectedScrollObservers();
    const panels = document.querySelectorAll('[data-testid="context-usage-panel"]');
    for (let i = 0; i < panels.length; i++) {
      mountOrUpdateNativePerfSection(panels[i], forcedCid);
    }
  }
  window.__ag_rerender_native_perf_fn = () => syncOpenNativeContextPopovers();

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

      syncExternalCliUi();

      if (!MODULES.metrics) {
        window.__ag_ctx_popover_ext_ready = false;
        document.querySelectorAll('[data-ag-native-ctx-ext="1"]').forEach((el) => el.remove());
        document.querySelectorAll('[data-ag-ctx-popover-scroll]').forEach((el) => el.removeAttribute('data-ag-ctx-popover-scroll'));
        window.__ag_watched_cascade_ids = [];
        window.__ag_watched_cascade_id = '';
        if (window.__ag_watched_cascade_sig !== '') {
          window.__ag_watched_cascade_sig = '';
          window.__agRequestMetrics?.('[]');
        }
        return true;
      }

      window.__ag_ctx_popover_ext_ready = true;
      const boxes = getAllInputBoxes();
      const totalBoxes = boxes.length;
      const activeIds = [];
      const seenIds = new Set();
      for (let i = 0; i < boxes.length; i++) {
        const boxCid = resolveBoxCascadeId(boxes[i], totalBoxes);
        if (boxCid && !seenIds.has(boxCid)) {
          seenIds.add(boxCid);
          activeIds.push(boxCid);
        }
      }

      const pathname = window.location.pathname;
      const isChatRoute = pathname.startsWith('/c/');
      const primaryCid = extractFocusedOrPrimaryCascadeId() || activeIds[0] || '';
      const watchedIds = (boxes.length === 0 && isChatRoute ? extractAllPathnameCascadeIds() : activeIds).slice(0, 12);
      const watchedSig = watchedIds.join(',');
      const watchedSet = new Set(watchedIds);
      for (const id of Object.keys(metricsById)) if (!watchedSet.has(id)) delete metricsById[id];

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

      syncOpenNativeContextPopovers();
      return true;
    } catch (e) {}
  }

  function ensureMetricsPill() {
    checkRouteAndMountMetrics();
    return null;
  }
  window.__ag_ensure_metrics_pill_fn = ensureMetricsPill;

  window.__ag_render_metrics = function (payload) {
    try {
      if (IS_SWARM_PLUGIN_FRAME || !metricsIsCurrent() || !MODULES.metrics || !payload || typeof payload !== 'object') return false;
      const cid = String(payload.cascadeId || '').trim().toLowerCase();
      if (!CASCADE_UUID_RE.test(cid)) return false;
      const boxes = getAllInputBoxes();
      const totalBoxes = boxes.length;
      const resolvedIds = boxes.map((box) => resolveBoxCascadeId(box, totalBoxes));
      const allowedSet = new Set([...new Set(resolvedIds.filter(Boolean))].slice(0, 12));
      if (boxes.length === 0) {
        for (const id of extractAllPathnameCascadeIds().slice(0, 12)) allowedSet.add(id);
      }
      if (lastIndicatorClickCid && Date.now() - lastIndicatorClickAt < 5000) {
        allowedSet.add(lastIndicatorClickCid);
      }
      if (!allowedSet.has(cid)) return false;
      metricsById[cid] = payload;
      const primaryCid = window.__ag_watched_cascade_id || extractFocusedOrPrimaryCascadeId();
      if (!primaryCid || cid === primaryCid) window.__ag_last_metrics = payload;
      syncOpenNativeContextPopovers();
      return true;
    } catch (e) {
      return false;
    }
  };

  function ensurePopoverPortalObserver() {
    if (IS_SWARM_PLUGIN_FRAME || popoverPortalObserverStarted) return;
    if (!document.body || typeof MutationObserver !== 'function') return;
    try {
      const portalObs = new MutationObserver((mutations) => {
        if (!metricsIsCurrent()) return;
        let sawAddedPanel = false;
        let sawRemoval = false;
        for (let i = 0; i < mutations.length; i++) {
          const m = mutations[i];
          if (m.removedNodes && m.removedNodes.length > 0) sawRemoval = true;
          const added = m.addedNodes;
          if (!MODULES.metrics || !added || added.length === 0) continue;
          for (let j = 0; j < added.length; j++) {
            const n = added[j];
            if (!n || n.nodeType !== 1) continue;
            if (
              (n.matches && n.matches('[data-testid="context-usage-panel"]')) ||
              (n.querySelector && n.querySelector('[data-testid="context-usage-panel"]'))
            ) {
              sawAddedPanel = true;
              break;
            }
          }
        }
        if (sawRemoval) cleanupDisconnectedScrollObservers();
        if (sawAddedPanel && MODULES.metrics) {
          syncOpenNativeContextPopovers();
        }
      });
      portalObs.observe(document.body, { childList: true });
      activeMetricsObservers.add(portalObs);
      popoverPortalObserverStarted = true;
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
    const runCheck = () => {
      if (typeof window.__ag_check_route_fn === 'function') window.__ag_check_route_fn();
    };
    routeCheckRafId = scheduleTrackedHandle(activeMetricsRafs, requestAnimationFrame, () => {
      routeCheckRafId = 0;
      scheduleTrackedHandle(metricsRouteTimers, (cb) => setTimeout(cb, 0), runCheck);
    });
    scheduleTrackedHandle(metricsRouteTimers, (cb) => setTimeout(cb, 140), runCheck);
  }

  let lastFocusedPaneRef = null;
  let lastFocusedKey = '';
  window.__ag_trigger_route_check_fn = scheduleRouteCheck;
  window.__ag_metrics_focusin_fn = (e) => {
    const t = e && e.target;
    if (!t || !t.closest) return;
    if (isPdfSubtree(t)) return;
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
      if (prevPane === paneScope && curKey === lastFocusedKey) {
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
    if (isPdfSubtree(t)) return;
    const indicator = t.closest('[data-testid="context-usage-indicator"]');
    if (indicator && MODULES.metrics && metricsIsCurrent()) {
      const cid = resolveIndicatorCascadeId(indicator);
      const now = Date.now();
      const isDupClick = cid && cid === lastIndicatorClickCid && now - lastIndicatorClickAt < 250;
      if (cid) {
        lastIndicatorClickCid = cid;
        lastIndicatorClickAt = now;
        if (!isDupClick) {
          const curIds = Array.isArray(window.__ag_watched_cascade_ids) ? window.__ag_watched_cascade_ids.slice() : [];
          if (!curIds.includes(cid)) curIds.unshift(cid);
          const nextIds = curIds.slice(0, 12);
          sendMetricsSubscription(nextIds, nextIds.join(','), true);
        }
      }
      scheduleTrackedHandle(activeMetricsRafs, requestAnimationFrame, () => {
        syncOpenNativeContextPopovers(cid);
      });
      return;
    }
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
    const onIndicatorPointerOrClick = (e) => {
      if (typeof window.__ag_metrics_click_fn === 'function') {
        window.__ag_metrics_click_fn(e);
      }
    };
    document.addEventListener('pointerdown', onIndicatorPointerOrClick, true);
    document.addEventListener('click', onIndicatorPointerOrClick, true);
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

  window.__ag_cleanup_fns.push(() => {
    if (metricsIsCurrent()) window.__ag_metrics_generation = null;
    for (const ro of activeMetricsObservers) {
      try {
        ro.disconnect();
      } catch (e) {}
    }
    activeMetricsObservers.clear();
    activeScrollObservers.clear();
    for (const rafId of activeMetricsRafs) {
      try {
        cancelAnimationFrame(rafId);
      } catch (e) {}
    }
    activeMetricsRafs.clear();
    routeCheckRafId = 0;
    metricsDomCheckRafId = 0;
    popoverPortalObserverStarted = false;
    for (const tid of metricsRouteTimers) {
      try {
        clearTimeout(tid);
      } catch (e) {}
    }
    metricsRouteTimers.clear();
    hideExtCliTooltip(true);
    document.querySelectorAll('[data-ag-native-ctx-ext="1"], [data-ag-ext-cli-pill="1"]').forEach((el) => el.remove());
    document.querySelectorAll('[data-ag-ctx-popover-scroll]').forEach((el) => el.removeAttribute('data-ag-ctx-popover-scroll'));
    window.__ag_ctx_popover_ext_ready = false;
    window.__ag_metrics_focusin_fn = null;
    window.__ag_metrics_click_fn = null;
    window.__ag_trigger_route_check_fn = null;
    window.__ag_flush_deferred_pill_after_pane_anim = null;
    window.__ag_sync_page_type_immediate_fn = null;
    window.__ag_sync_visibility_fn = null;
    window.__ag_check_route_fn = null;
    window.__ag_render_metrics = null;
    window.__ag_ensure_metrics_pill_fn = null;
    window.__ag_rerender_native_perf_fn = null;
    window.__ag_rerender_ext_cli_fn = null;
    window.__ag_render_ext_cli = null;
  });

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
    ensurePopoverPortalObserver();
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
        All: '全部',
        'not on roster': '不在花名册',
        'No loaded posts match': '已加载发言中无匹配项',
        'Retry loading earlier posts': '重试加载更早的发言',
        'Searching earlier posts…': '正在搜索更早的发言…',
        'Exporting…': '正在导出…',
        'Swarm stalled — no agents working': '蜂群已停滞——暂无运行中的 Agent',
        'No one is on this thread yet.': '此任务组暂无成员。'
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

  const USER_OVERRIDE_EXACT = new Set();
  const USER_OVERRIDE_CI = new Set();
  if (typeof boot !== 'undefined' && boot && Array.isArray(boot.i18nOverrideKeys)) {
    for (let i = 0; i < boot.i18nOverrideKeys.length; i++) {
      const ok = String(boot.i18nOverrideKeys[i] || '');
      if (!ok) continue;
      USER_OVERRIDE_EXACT.add(ok);
      USER_OVERRIDE_CI.add(ok.replace(RE_CURLY_APOS, "'").toLowerCase());
    }
  }
  function hasUserOverrideKey(s) {
    if (USER_OVERRIDE_EXACT.size === 0 || !s) return false;
    if (USER_OVERRIDE_EXACT.has(s)) return true;
    const norm = s.replace(RE_CURLY_APOS, "'");
    if (USER_OVERRIDE_EXACT.has(norm)) return true;
    const c0 = norm.charCodeAt(0);
    return c0 >= 65 && c0 <= 90 && USER_OVERRIDE_CI.has(norm.toLowerCase());
  }
  function lookupUserOverride(s) {
    if (!hasUserOverrideKey(s)) return null;
    const hit = dictLookup(s);
    return typeof hit === 'string' ? hit : null;
  }
  if (typeof window !== 'undefined') {
    window.__ag_lookup_user_override = lookupUserOverride;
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

    const CONTAINER_IMMUTABLE_EXCLUDE_SELECTOR = DEFAULT_EXCLUDE_I18N_IMMUTABLE.includes('.pdf-sdk-root')
      ? DEFAULT_EXCLUDE_I18N_IMMUTABLE.join(', ')
      : DEFAULT_EXCLUDE_I18N_IMMUTABLE.concat('.pdf-sdk-root').join(', ');
    const TEXT_IMMUTABLE_EXCLUDE_SELECTOR = DEFAULT_EXCLUDE_I18N_FORM_TEXT_ONLY.concat(
      DEFAULT_EXCLUDE_I18N_IMMUTABLE
    ).join(', ');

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
    const RE_SWARM_GOTO_SEQ = /^Go\s+to\s+#(\d+)(?:\s+(on\s+the\s+Board)|\s*\((.+)\))?$/i;
    const RE_SWARM_TPROG_DONE = /^(.+?)\s+done$/i;
    const RE_SWARM_LOADING_EARLIER = /^Loading earlier posts(?:\u2026|\.\.\.)\s*\((\d+)\s+older\)$/;
    const RE_SWARM_LOADING_N_EARLIER = /^Loading\s+(\d+)\s+earlier\s+posts?\.?$/;
    const RE_SWARM_EARLIER_FAILED = /^(\d+)\s+earlier\s+posts?\s+could not be loaded\.?$/;
    const RE_SWARM_RETRY_EARLIER = /^Retry loading\s+(\d+)\s+earlier\s+posts?$/;
    const RE_SWARM_SHOW_EARLIER = /^Show\s+(\d+)\s+earlier\s+posts?\s*\((\d+)\s+older\)$/;
    const RE_SWARM_CH_ARCHIVED = /^#([a-z0-9-]+)\s+is archived:\s*this addresses nobody$/i;
    const RE_SWARM_CH_EVERYONE = /^Everyone in\s+#([a-z0-9-]+)$/i;
    const RE_SWARM_RUNS_ON_OPEN = /^([^\r\n]{1,80}?)\s+runs on\s+([^\r\n;]{1,80});\s*open it there\.$/i;
    const RE_SWARM_EXPORTING_FILE = /^Exporting\s+([^\r\n]+?)(?:\u2026|\.\.\.)$/;
    const RE_SWARM_RENDERING_FILE = /^Rendering\s+([^\r\n]+?)(?:\u2026|\.\.\.)$/;
    const RE_SWARM_EXPORTING_PCT = /^Exporting\s+(\d+)%$/;
    const RE_SWARM_EXPORTED_FILE = /^Exported\s+([^\r\n(]+?)\s*\((\d+)\s+frames?,\s*([^)]+)\)$/;
    const RE_SWARM_DOWNLOAD_FILE = /^Download\s+([^\r\n]+)$/;
    const RE_SWARM_FRAMES_BYTES = /^(\d+)\s+frames?\s*·\s*(.+)$/;
    const RE_SWARM_SYS_ATTN = /^(@[A-Za-z0-9._-]+)\s+(ran out of quota|looks stuck|hit an error)$/;
    const RE_SWARM_WORKING_FOR = /^Working for\s+(@[A-Za-z0-9._-]+)$/;
    const RE_SWARM_N_BEES = /^(\d+)\s+bees?$/i;
    const RE_SWARM_OPEN_MEMBER = /^Open\s+(@[A-Za-z0-9._-]+)$/;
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
    const RE_ARIA_CTX_FULL = /^Context window (?:(about)\s+)?(\d+)% full(?:,\s*(compacted since the last response))?\.?$/i;
    const RE_ARIA_CTX_USED = /^(\d+)% of the context window used$/i;
    const RE_BANKED_RESETS_AVAIL = /^(\d+)\s+banked\s+resets?\s+available$/i;
    const RE_USE_BANKED_RESET_LEFT = /^Use\s+banked\s+reset\s*\((\d+)\s+left\)$/i;
    const RE_DOT_EXPIRES_DAYS = /^·\s*Expires\s+(.+?)\s*\((\d+)d\s+left\)$/i;
    const RE_COMMA_EXPIRES = /^,\s*expires\s+(.+)$/i;
    const RE_REDEEMED_BANKED = /^Redeemed\s+(.+?)!\s+(.+?)\s+(?:is|are)\s+back\s+to\s+100%\.?$/i;
    const RE_AI_CREDITS_TOGGLE_DESC =
      /^When toggled on,\s*(.+?)\s+will use your AI credits to fulfill model requests once you['\u2019]re out of model quota\.\s*\1\s+will always use your model quota first before using AI credits\.$/i;
    const RE_N_BANKED_RESETS = /^(\d+)\s+banked\s+resets?$/i;
    const RE_CHANGES_RESTART_APP = /^Changes take effect after (?:restarting|relaunching)\s+([^\r\n.]{1,80}?)\.?$/i;
    const RE_SNOOZED_QUOTED = /^Snoozed\s+["\u201c](.+)["\u201d]$/;
    const RE_UNTIL_TOMORROW = /^Until\s+Tomorrow,\s*(.+)\.$/;
    const RE_UNTIL_TIME = /^Until\s+(.+)\.$/;
    const SNOOZE_UNTIL_SCOPE_SEL =
      '[role="status"], [role="alert"], [data-sonner-toast], [data-base-ui-toast], [data-radix-toast], [data-testid*="toast"], [data-testid*="snooze"], [role="menu"], [role="menuitem"], .toast';
    const PREVIEW_REASON_MAP = {
      'file too large': '文件过大',
      'binary file': '二进制文件',
      'unsupported file': '不支持的文件',
      'unsupported format': '不支持的格式',
      'unsupported file type': '不支持的文件类型',
      'empty file': '空文件',
      'file not found': '未找到文件',
      'permission denied': '无访问权限'
    };
    const REQUIRED_FIELD_FALLBACK = {
      trigger: '触发条件',
      instructions: '指令',
      name: '名称',
      schedule: '计划',
      prompt: '提示词',
      command: '命令',
      url: 'URL',
      title: '标题',
      description: '描述'
    };
    const RE_ALLOW_VERB_CLAUSE =
      /^(?:to\s+|sending|running|executing|reading|writing|deleting|removing|modifying|accessing|opening|creating|updating|calling|using|fetching|posting|making|installing|downloading|uploading|connecting|starting|stopping|changing|editing|sharing|visiting|clicking|typing|pressing|scrolling|navigating)\b/i;
    const RE_SAVED_GEMINI_KEY_ENDING = /^Saved Gemini API key ending in\s+([^\r\n]{1,32})$/i;
    const RE_LOW_CONTRAST_RATIO = /^Low contrast ratio\s*\(([\d.]+:1)\)\.\s*Text may be hard to read\.?$/i;
    const RE_COLOR_PICKER_LABEL = /^([^\r\n]{1,40}?)\s+color picker$/i;
    const RE_NO_SITES_MATCH = /^No sites match\s+[\u201c"]([^\r\n\u201d"]+)[\u201d"]\.?$/;
    const RE_COOKIES_ACTION_FOR = /^(Import|Update|Delete)\s+cookies\s+for\s+([^\r\n]{1,160})$/;
    const RE_COULD_NOT_IMPORT_COOKIES = /^Could not import cookies for\s+([^\r\n]{1,160}?)\.?$/;
    const RE_SITE_COOKIE_COUNT = /^(\d+)\s+cookies?$/i;
    const RE_LIVE_TAB_WAITS =
      /^([^\r\n]{1,80}?)\s+waits while you use its tab;\s*other agents keep working\.\s*Select Done to hand the tab back\.$/;
    const RE_LIVE_TAB_STOPPED =
      /^([^\r\n]{1,80}?)\s+has stopped;\s*other agents keep working\.\s*The tab is yours until you select Done\.$/;
    const RE_LIVE_TAB_OF = /^Live tab of\s+([^\r\n]{1,120})$/;
    const RE_KEYBOARD_INPUT_FOR = /^Keyboard input for\s+([^\r\n]{1,120})$/;
    const RE_TRUST_FOLDERS_IN = /^Trust folders in\s+([^\r\n?]{1,120})\?$/;
    const RE_ALWAYS_ALLOW_APP = /^Always allow\s+([^\r\n(]{1,120}?)\s*\(still asks before deleting or sending\)$/;
    const RE_NEVER_ALLOW_APP = /^Never allow\s+([^\r\n]{1,120})$/;
    const RE_ALLOW_ACTION_Q = /^Allow\s+([^\r\n?]{1,160})\?$/;
    const RE_VERIFIED_BY = /^Verified by\s+([^\r\n]{1,80})$/;
    const RE_RELAUNCH_SCREEN_REC = /^Relaunch\s+([^\r\n]{1,80}?)\s+to finish Screen Recording\.?$/;
    const RE_ALLOW_STAYS_DISABLED_UNTIL =
      /^Allow stays disabled until\s+([^\r\n]{1,80}?)\s+verifies this app\.\s*You can wait, retry, or deny\.$/;
    const RE_COULDNT_VERIFY_APP =
      /^Couldn['\u2019]t verify this app with\s+([^\r\n]{1,80}?)\.\s*Allow stays disabled\s*\u2014\s*(retry or deny|deny this request)\.$/;
    const RE_PERM_FOR_APP = /^Permission for\s+([^\r\n]{1,120})$/;
    const RE_REQUIRED_TO_ACTION = /^Required to\s+([^\r\n:]{1,40}):\s*(.+)$/;
    const RE_STEP_I_OF_N = /^Step\s+(\d+)\s+of\s+(\d+)$/;
    const RE_CONNECT_ACCOUNT_OFFLINE =
      /^Connect an account for\s+(.+?)\s+so the agent can run automations while you['\u2019]re offline\.?$/;
    const RE_RUN_NAME_NOW = /^Run\s+([^\r\n]{1,120}?)\s+now$/;
    const RE_EDIT_NAME_IN_CHAT = /^Edit\s+([^\r\n]{1,120}?)\s+in chat$/;
    const RE_NO_CONNECTORS_MATCH = /^No connectors match\s+[\u201c"]([^\r\n\u201d"]+)[\u201d"]$/;
    const RE_NO_MCP_SERVERS_FOUND = /^No MCP servers found for\s+[\u201c"]([^\r\n\u201d"]+)[\u201d"]\.?$/;
    const RE_COMPARE_MODELS_SIDE =
      /^Compare responses from\s+(\d+)\s+models side-by-side to find the best result\.?$/;
    const RE_RETRYING_TRANSCRIPTION = /^Retrying transcription\s*\(attempt\s+(\d+)\)(?:\u2026|\.\.\.)$/;
    const RE_SEND_ALL_COUNT = /^Send all\s*\((\d+)\)$/;
    const RE_FORKED_FROM = /^Forked from\s+([^\r\n]{1,120})$/;
    const RE_TURN_N = /^Turn\s+(\d+)$/;
    const RE_SELECT_MODEL_WITH = /^Select model with\s+([^\r\n]{1,40})$/;
    const RE_AGENTS_WORKING_QUIETLY =
      /^(\d+)\s+agents?\s+(?:is|are)\s+working quietly in the background\.\s*Anything that needs your input will show up here\.?$/;
    const RE_UPLOAD_ALL_LOCAL = /^Upload all local\s*\((\d+)\)$/;
    const RE_MCP_ACCOUNT_USES = /^Account this MCP server uses:\s*(.+)$/;
    const RE_SHOW_IN_SIDEBAR_FRAC = /^Show in Sidebar\s*\((\d+)\/(\d+)\)$/;
    const RE_HIDDEN_HOSTS_COUNT = /^(\d+)\s+hidden\s+hosts?$/i;
    const RE_SSH_SIGNIN_HOST =
      /^You['\u2019]re signing in on\s+([^\r\n]{1,120}?)\.\s*Your sign-in stays on that machine\.?$/;
    const RE_CSV_FILTERED_ROWS = /^(\d+)\s*\/\s*(\d+)\s+rows?$/i;
    const RE_CSV_TOTAL_ROWS = /^(\d+)\s+rows?$/i;
    const RE_PREVIEW_UNAVAIL_REASON = /^Preview unavailable\s*\u2014\s*(.+)$/;
    const RE_REMOVE_CONV_FROM = /^Remove this conversation from its\s+(workspace|project)\?$/;
    const RE_MOVE_CONV_TO = /^Move this conversation to\s+"(.+)"\?$/;
    const RE_UPDATE_CONV_INTERRUPT =
      /^You have\s+(\d+)\s+conversations in progress\.\s*Updating will interrupt them,\s*and they will automatically resume once the update completes\.?$/;
    const RE_UPDATE_CONV_CANCEL =
      /^You have\s+(\d+)\s+conversations in progress\.\s*Updating will cancel them and you['\u2019]ll need to manually restart them\.?$/;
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
    const RE_EFFORT_CTX_SUFFIX =
      /^(Minimal|Low|Medium|High|Extra\s+High|Extra|XHigh|Max)\s*·\s*(\d+[kKmM])$/i;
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
      'SVG',
      'CANVAS'
    ]);

    function isExcludedElement(el, batchSafeSet) {
      if (!el || el.nodeType !== 1) return true;
      if (FAST_EXCL_TAGS.has(el.tagName)) return true;
      if (isPdfSubtree(el)) return true;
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
      if (isPdfSubtree(el)) return false;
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

    const FORK_BANNER_CONTAINER_SEL =
      '[title="Open side-by-side view"], [data-ag-orig-title="Open side-by-side view"]';
    function isForkBannerParentButton(el) {
      if (!el || !el.closest) return false;
      const container = el.closest(FORK_BANNER_CONTAINER_SEL);
      if (!container) return false;
      const btn = el.closest('button');
      if (!btn) return false;
      return typeof container.contains === 'function' ? container.contains(btn) : true;
    }

    function replaceTrimmedRegex(raw, trimmed, re, repl) {
      const replaced = trimmed.replace(re, repl);
      return raw === trimmed ? replaced : raw.replace(trimmed, () => replaced);
    }

    const MENU_SCOPED_SHORT_WORDS = new Set(['file', 'zoom']);
    const CONTROL_SCOPED_SHORT_WORDS = new Set([
      'accurate',
      'always',
      'computer',
      'conflict',
      'enterprise',
      'europe',
      'find',
      'generations',
      'issues',
      'layout',
      'manage',
      'merge',
      'never',
      'notebook',
      'recent',
      'replace',
      'repo',
      'resources',
      'reviews',
      'shortcut',
      'steps',
      'trust',
      'untrust',
      'verify'
    ]);
    const SETTINGS_SCOPED_SHORT_WORDS = new Set(['tab', 'strong', 'fill', 'narrow', 'wide']);
    const SETTINGS_SCOPED_SHORT_WORD_CONTAINERS =
      '.settings-modal-container, [role="listbox"], [role="option"], [data-slot="toggle-group"]';

    function isMenuScopedShortWordAllowed(word, el) {
      const core = String(word || '')
        .replace(/(?:\.{1,3}|\u2026|[:\uFF1A])+$/, '')
        .trim()
        .toLowerCase();
      const isMenuOnly = MENU_SCOPED_SHORT_WORDS.has(core);
      const isControlScoped = !isMenuOnly && CONTROL_SCOPED_SHORT_WORDS.has(core);
      if (!isMenuOnly && !isControlScoped) return true;
      if (typeof hasUserOverrideKey === 'function' && hasUserOverrideKey(word)) return true;
      if (typeof boot !== 'undefined' && boot && Array.isArray(boot.i18nOverrideKeys)) {
        for (let i = 0; i < boot.i18nOverrideKeys.length; i++) {
          if (String(boot.i18nOverrideKeys[i] || '').trim().toLowerCase() === core) return true;
        }
      }
      if (IS_SWARM_PLUGIN_FRAME) return true;
      if (!el || !el.closest) return false;
      if (isMenuOnly) {
        return Boolean(
          el.closest(
            'button, [role="button"], [role="menu"], [role="menuitem"], [role="menubar"], [role="toolbar"], [data-testid^="app-logo-menu"], [data-testid^="title-menu-bar"], .segmented, header, nav'
          )
        );
      }
      return Boolean(
        el.closest(
          'button, a, [role="button"], [role="menu"], [role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"], [role="menubar"], [role="toolbar"], [role="tab"], [role="tablist"], [role="listbox"], [role="option"], [role="dialog"], [role="alertdialog"], [role="tooltip"], [data-slot="toggle-group"], [data-testid*="settings"], [data-testid*="permission"], [data-testid*="trust"], [data-testid*="confirm"], [data-testid*="computer-"], .segmented, header, nav, aside'
        )
      );
    }

    function isSettingsScopedShortWordAllowed(word, el) {
      const core = String(word || '')
        .replace(/(?:\.{1,3}|\u2026|[:\uFF1A])+$/, '')
        .trim()
        .toLowerCase();
      if (!SETTINGS_SCOPED_SHORT_WORDS.has(core)) return true;
      if (typeof hasUserOverrideKey === 'function' && hasUserOverrideKey(word)) return true;
      if (IS_SWARM_PLUGIN_FRAME) return true;
      if (!el || !el.closest) return false;
      return Boolean(el.closest(SETTINGS_SCOPED_SHORT_WORD_CONTAINERS));
    }

    function computeTextTranslation(raw, contextEl, textNode = null) {
      if (!raw) return null;
      const trimmed = raw.trim();
      if (!trimmed) return null;
      if (isUserEntityBreadcrumbText(contextEl)) return null;
      if (isForkBannerParentButton(contextEl)) {
        if (trimmed === 'Original conversation' || trimmed === 'Open Original conversation') {
          const overrideHit = typeof lookupUserOverride === 'function' ? lookupUserOverride(trimmed) : null;
          const hit =
            typeof overrideHit === 'string'
              ? overrideHit
              : dictLookup(trimmed) || (trimmed === 'Original conversation' ? '原对话' : '打开原对话');
          return raw === trimmed ? hit : raw.replace(trimmed, () => hit);
        }
        return null;
      }

      // 最高优先级：user/i18n.override.json 用户覆写键优先于一切作用域硬编码与动态规则
      const userOverrideHit = typeof lookupUserOverride === 'function' ? lookupUserOverride(trimmed) : null;
      if (typeof userOverrideHit === 'string') {
        return raw === trimmed ? userOverrideHit : raw.replace(trimmed, () => userOverrideHit);
      }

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
          return raw.replace(trimmed, '% 已使用');
        }
        if (trimmed === 'of') {
          return raw.replace(trimmed, '/');
        }
        if (trimmed === 'tokens') {
          return raw.replace(trimmed, 'Token');
        }
      }
      // 0b. 2.38.0 高危短词与拆分节点严格容器作用域隔离（零全局误伤）
      if (contextEl && contextEl.closest) {
        if (trimmed === 'available' && contextEl.closest('[data-testid="banked-resets-count"]')) {
          return raw.replace(trimmed, '可用');
        }
        if (trimmed === 'You have' && contextEl.closest('[data-testid="banked-reset-offer-hint"]')) {
          return raw.replace(trimmed, '您有可用的');
        }
        if (contextEl.closest('[data-testid="banked-reset-confirm-description"]')) {
          if (trimmed === 'This will restore your') return raw.replace(trimmed, '此操作会将您的');
          if (trimmed === 'back to 100% using your') return raw.replace(trimmed, '恢复至 100%，并消耗您的');
          if (trimmed === 'soonest-expiring banked reset') return raw.replace(trimmed, '最早到期的备用配额重置');
          if (trimmed === 'banked reset') return raw.replace(trimmed, '备用配额重置');
          if (trimmed === '). You will have') return raw.replace(trimmed, '）。之后您还将剩余');
          if (trimmed === 'no banked resets') return raw.replace(trimmed, '0 次备用配额重置');
          if (trimmed === 'remaining afterwards.') return raw.replace(trimmed, '。');
          const mExp = trimmed.match(RE_COMMA_EXPIRES);
          if (mExp) return raw.replace(trimmed, () => '，' + formatEnglishDateZh(mExp[1]).trim() + ' 到期');
          const mNBanked = trimmed.match(RE_N_BANKED_RESETS);
          if (mNBanked) return raw.replace(trimmed, () => mNBanked[1] + ' 次备用配额重置');
        }
        if (/^\d+\s+left$/i.test(trimmed) && contextEl.closest('[data-testid^="banked-reset-row-"]')) {
          return raw.replace(/^(\s*)(\d+)\s+left(\s*)$/i, '$1剩余 $2 次$3');
        }
        if (trimmed === 'Active' && contextEl.closest('[data-testid="api-keys-status-badge"]')) {
          return raw.replace(trimmed, '已启用');
        }
        if (trimmed === 'Reset' && contextEl.closest('[data-testid="gemini-api-key-clear-button"]')) {
          return raw.replace(trimmed, '重置');
        }
        if (trimmed === 'Add' && contextEl.closest('[data-testid="api-keys-section"]')) {
          return raw.replace(trimmed, '添加');
        }
        if (trimmed === 'from a plugin' && contextEl.closest('[data-testid="theme-preset-plugin-icon"]')) {
          return raw.replace(trimmed, '来自插件');
        }
        if (
          (trimmed === 'Protocol' || trimmed === 'Unknown') &&
          contextEl.closest('[data-testid="url-security-certificate"], [data-testid="url-security-popover"]')
        ) {
          return raw.replace(trimmed, trimmed === 'Protocol' ? '协议' : '未知');
        }
        if (RE_SITE_COOKIE_COUNT.test(trimmed) && contextEl.closest('[data-testid="browser-site-data-site"]')) {
          return replaceTrimmedRegex(raw, trimmed, RE_SITE_COOKIE_COUNT, '$1 个 Cookie');
        }
        if (
          trimmed === 'Trust' &&
          contextEl.closest(
            '[data-testid="workspace-trust-banner-trust-btn"], [data-testid="workspace-trust-confirm-btn"], [data-testid="folder-trust-btn"]'
          )
        ) {
          return raw.replace(trimmed, '信任');
        }
        if (trimmed === 'Untrust' && contextEl.closest('[data-testid="folder-untrust-btn"]')) {
          return raw.replace(trimmed, '取消信任');
        }
        if (trimmed === 'Trusted' && contextEl.closest('[data-testid="folder-trust-badge"]')) {
          return raw.replace(trimmed, '已信任');
        }
        if (
          (trimmed === 'Always' || trimmed === 'Never' || trimmed === 'Ask') &&
          contextEl.closest('[data-testid="computer-app-policies"], [data-testid^="computer-app-policy-"]')
        ) {
          const map = { Always: '始终允许', Never: '从不允许', Ask: '每次询问' };
          return raw.replace(trimmed, map[trimmed]);
        }
        if (trimmed === 'Required' && contextEl.closest('[data-testid$="-required"]')) {
          return raw.replace(trimmed, '必填');
        }
        if (trimmed === 'Paused.' && contextEl.closest('[data-testid="sidecar-detail"]')) {
          return raw.replace(trimmed, '已暂停。');
        }
        if (contextEl.closest('[data-testid="csv-row-count"]')) {
          if (RE_CSV_FILTERED_ROWS.test(trimmed)) return replaceTrimmedRegex(raw, trimmed, RE_CSV_FILTERED_ROWS, '$1 / $2 行');
          if (RE_CSV_TOTAL_ROWS.test(trimmed)) return replaceTrimmedRegex(raw, trimmed, RE_CSV_TOTAL_ROWS, '$1 行');
        }
        // Issue #89: 请求授权卡片与弹窗（兼容 React i3("__PERMISSION_TARGET_SLOT__") 文本 + <strong>目标</strong> + 文本 三段式节点，零 DOM 结构改动）
        const permScopeBtn = contextEl.closest('[data-testid^="inline-permission-scope-"]');
        if (permScopeBtn) {
          if (trimmed === 'Yes, allow downloads from') return '是，允许从 ';
          if (trimmed === 'Yes, always allow downloads from') return '是，始终允许从以下来源下载：';
          if (trimmed === "Yes, save rule for '") return "是，保存 '";
          if (trimmed === "Yes, and always allow '") return "是，并始终允许 '";
          if (trimmed === 'Yes, always allow' && raw.endsWith(' ')) return '是，始终允许 ';
          if (trimmed === 'Yes, allow' && raw.endsWith(' ')) return '是，在当前对话中允许 ';
          if (trimmed === 'for this run') return ' 下载（仅本次运行）';
          if (trimmed === "' globally") return "' 的全局允许规则";
          if (trimmed === 'in this conversation' || trimmed === "' in this conversation") {
            let leadText = '';
            for (let c = permScopeBtn.firstChild; c; c = c.nextSibling) {
              if (c.nodeType === 3 && c !== textNode) {
                const origLead = origTextMap.get(c)?.origRaw || c.nodeValue || '';
                if (origLead.trim()) {
                  leadText = origLead;
                  break;
                }
              }
            }
            if (!leadText) leadText = permScopeBtn.textContent || '';
            if (trimmed === 'in this conversation') {
              return /downloads from|允许从/i.test(leadText) ? ' 下载（当前对话）' : '';
            }
            return /save rule for|保存 '/i.test(leadText) ? "' 的当前对话允许规则" : "'（当前对话）";
          }
        }
        const permSurface =
          permScopeBtn ||
          contextEl.closest(
            '[data-testid="inline-permission-card"], [data-testid="declared-permissions-modal"], [data-testid="workspace-trust-modal"], [data-testid="external-link-confirm-modal"], [data-testid="plugin-grant-card"], [data-testid="computer-permissions-card"], [data-testid="computer-confirmation-card"], [role="dialog"], [role="alertdialog"]'
          );
        if (permSurface && trimmed.length <= 240) {
          const mTrustProj = trimmed.match(/^Trust folders in\s+(.+)\?$/i);
          if (mTrustProj) return raw.replace(trimmed, () => '信任 ' + mTrustProj[1].trim() + ' 中的文件夹吗？');
          const mRevPerm = trimmed.match(/^Review permissions for\s+(.+)$/i);
          if (mRevPerm) return raw.replace(trimmed, () => '审核 ' + mRevPerm[1].trim() + ' 的权限');
          const mSetUp = trimmed.match(/^Set up\s+(.+)$/i);
          if (mSetUp) return raw.replace(trimmed, () => '配置 ' + mSetUp[1].trim());
          const mAgentsBy = trimmed.match(/^Agents created by\s+(.+)$/i);
          if (mAgentsBy) return raw.replace(trimmed, () => '由 ' + mAgentsBy[1].trim() + ' 创建的 Agent');
          const mAlwaysOpen = trimmed.match(/^Always open\s+(\S+)\s+links without asking$/i);
          if (mAlwaysOpen) return raw.replace(trimmed, () => '始终直接打开 ' + mAlwaysOpen[1] + ' 链接（不再询问）');
          const mConflictAsk = trimmed.match(/^Conflicts with your configured Ask permission:\s*(.+)$/i);
          if (mConflictAsk) return raw.replace(trimmed, () => '与您配置的“每次询问”权限规则冲突：' + mConflictAsk[1].trim());
          const mReqManual = trimmed.match(/^Requires manual confirmation:\s*(.+)$/i);
          if (mReqManual) return raw.replace(trimmed, () => '需要手动确认：' + mReqManual[1].trim());
          const mWantsRun = trimmed.match(/^Wants to run:\s*(.+)$/i);
          if (mWantsRun) return raw.replace(trimmed, () => '请求运行：' + mWantsRun[1].trim());
          const mFromWf = trimmed.match(/^From workflow:\s*(.+)$/i);
          if (mFromWf) return raw.replace(trimmed, () => '来自工作流：' + mFromWf[1].trim());
          const mAlreadySaved = trimmed.match(/^Already saved in\s+(.+)$/i);
          if (mAlreadySaved) {
            const scRaw = mAlreadySaved[1].trim();
            const scZh = dictLookup(scRaw) || scRaw;
            return raw.replace(trimmed, () => '已保存在 ' + scZh);
          }
          const mSaveRuleDyn = trimmed.match(/^Save rule to always allow\s+(.+)\?$/i);
          if (mSaveRuleDyn && !dictLookup(trimmed)) {
            const actRaw = mSaveRuleDyn[1].trim();
            const actCap = actRaw ? actRaw.charAt(0).toUpperCase() + actRaw.slice(1) : '';
            const actZh = (
              dictLookup(actRaw) ||
              dictLookup(actRaw + '.') ||
              (actCap && (dictLookup(actCap) || dictLookup(actCap + '.'))) ||
              actRaw
            ).replace(/[。.]+$/, '');
            return raw.replace(trimmed, () => '保存规则以始终允许“' + actZh + '”吗？');
          }
          const mAllowDyn = trimmed.match(/^Allow\s+(?!the\s+.+\s+to\s+|this\s+plugin\s+to\s+)(.+)\?$/i);
          if (mAllowDyn && !dictLookup(trimmed)) {
            const actRaw = mAllowDyn[1].trim();
            const actCap = actRaw ? actRaw.charAt(0).toUpperCase() + actRaw.slice(1) : '';
            const actZh = (
              dictLookup(actRaw) ||
              dictLookup(actRaw + '.') ||
              (actCap && (dictLookup(actCap) || dictLookup(actCap + '.'))) ||
              actRaw
            ).replace(/[。.]+$/, '');
            return raw.replace(trimmed, () => '允许“' + actZh + '”吗？');
          }
        }
      }

      // 1. 无原型静态词典 O(1) 精确匹配（附句尾句号自动回退；函数式 replace 防止 $&/$1 二次展开）
      const scopedShortOk =
        isMenuScopedShortWordAllowed(trimmed, contextEl) && isSettingsScopedShortWordAllowed(trimmed, contextEl);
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
      if (c0 === 183) {
        const mDotExp = trimmed.match(RE_DOT_EXPIRES_DAYS);
        if (mDotExp) {
          return raw.replace(
            trimmed,
            () => '· ' + formatEnglishDateZh(mDotExp[1]).trim() + ' 到期（剩余 ' + mDotExp[2] + ' 天）'
          );
        }
        return null;
      }
      if (c0 === 60) {
        // 以 '<' 开头（如 '<1% left'）
        if (RE_PCT_LEFT.test(trimmed)) return replaceTrimmedRegex(raw, trimmed, RE_PCT_LEFT, '$1% 剩余');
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
        if (RE_PCT_LEFT.test(trimmed)) return replaceTrimmedRegex(raw, trimmed, RE_PCT_LEFT, '$1% 剩余');
        if (RE_ARIA_CTX_USED.test(trimmed)) return replaceTrimmedRegex(raw, trimmed, RE_ARIA_CTX_USED, '已使用 $1% 上下文窗口');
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
        if (RE_TOOLS_SIGNIN_MORE.test(trimmed)) return replaceTrimmedRegex(raw, trimmed, RE_TOOLS_SIGNIN_MORE, '$1 个工具 · 登录以解锁更多');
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
        if (RE_UPDATES_COUNT.test(trimmed)) return replaceTrimmedRegex(raw, trimmed, RE_UPDATES_COUNT, '$1 条进展');
        if (RE_FILES_CHANGED.test(trimmed)) return replaceTrimmedRegex(raw, trimmed, RE_FILES_CHANGED, '$1 个文件变更');
        if (RE_TOOLS.test(trimmed)) return replaceTrimmedRegex(raw, trimmed, RE_TOOLS, '$1 个工具');
        if (RE_DEMOTED.test(trimmed)) return replaceTrimmedRegex(raw, trimmed, RE_DEMOTED, '$1 项已降级');
        if (RE_EXCLUDED.test(trimmed)) return replaceTrimmedRegex(raw, trimmed, RE_EXCLUDED, '$1 项已排除');
        if (RE_TOOLS_EXCLUDED.test(trimmed)) return replaceTrimmedRegex(raw, trimmed, RE_TOOLS_EXCLUDED, '$1 个工具已排除');
        if (RE_ACTIVE_CONVS.test(trimmed)) return replaceTrimmedRegex(raw, trimmed, RE_ACTIVE_CONVS, '$1 个进行中的对话');
        if (RE_ARCHIVED_CONVS.test(trimmed)) return replaceTrimmedRegex(raw, trimmed, RE_ARCHIVED_CONVS, '$1 个已归档对话');
        if (RE_PINNED_COUNT.test(trimmed)) return replaceTrimmedRegex(raw, trimmed, RE_PINNED_COUNT, '$1 个已固定标签页');
        if (RE_MODELS_SELECTED.test(trimmed)) return replaceTrimmedRegex(raw, trimmed, RE_MODELS_SELECTED, '已选择 $1 个模型');
        if (RE_BROWSER_STEPS.test(trimmed)) return replaceTrimmedRegex(raw, trimmed, RE_BROWSER_STEPS, '$1 个浏览器步骤');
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
        if (RE_SUBAGENTS_COUNT.test(trimmed)) return replaceTrimmedRegex(raw, trimmed, RE_SUBAGENTS_COUNT, '$1 个子 Agent');
        if (RE_BG_TASKS_COUNT.test(trimmed)) return replaceTrimmedRegex(raw, trimmed, RE_BG_TASKS_COUNT, '$1 个后台任务');
        if (RE_WAITING_ON_YOU_COUNT.test(trimmed)) return replaceTrimmedRegex(raw, trimmed, RE_WAITING_ON_YOU_COUNT, '$1 项等待您处理');
        const mMediaAtt = trimmed.match(RE_MEDIA_ATTACHMENTS);
        if (mMediaAtt) {
          const mediaMap = { image: '图片', audio: '音频', video: '视频' };
          const mediaZh = mediaMap[mMediaAtt[2].toLowerCase()] || mMediaAtt[2];
          return raw.replace(trimmed, () => mMediaAtt[1] + ' 个' + mediaZh + '附件');
        }
        if (RE_ATTACHMENTS_COUNT.test(trimmed)) return replaceTrimmedRegex(raw, trimmed, RE_ATTACHMENTS_COUNT, '$1 个附件');
        if (RE_ATTACHED_COUNT.test(trimmed)) return replaceTrimmedRegex(raw, trimmed, RE_ATTACHED_COUNT, '$1 个附件');
        if (RE_IMAGES_COUNT.test(trimmed)) return replaceTrimmedRegex(raw, trimmed, RE_IMAGES_COUNT, '$1 张图片');
        if (RE_COMMENTS_COUNT.test(trimmed)) return replaceTrimmedRegex(raw, trimmed, RE_COMMENTS_COUNT, '$1 条评论');
        if (RE_SIDE_QUESTIONS_COUNT.test(trimmed)) return replaceTrimmedRegex(raw, trimmed, RE_SIDE_QUESTIONS_COUNT, '$1 个支线提问');
        if (RE_INSTALLED_COUNT.test(trimmed)) return replaceTrimmedRegex(raw, trimmed, RE_INSTALLED_COUNT, '已安装 $1 项');
        if (RE_ACCOUNTS_COUNT.test(trimmed)) return replaceTrimmedRegex(raw, trimmed, RE_ACCOUNTS_COUNT, '$1 个账号');
        if (RE_PROJECTS_COUNT.test(trimmed)) return replaceTrimmedRegex(raw, trimmed, RE_PROJECTS_COUNT, '$1 个项目');
        if (RE_CALLS_MB.test(trimmed)) return replaceTrimmedRegex(raw, trimmed, RE_CALLS_MB, '$1 次通话 · $2');
        if (RE_TASKS_DONE.test(trimmed)) return replaceTrimmedRegex(raw, trimmed, RE_TASKS_DONE, '已完成 $1 / $2 项任务');
        if (RE_POSTS_COUNT.test(trimmed)) return replaceTrimmedRegex(raw, trimmed, RE_POSTS_COUNT, '$1 条发言');
        if (RE_MEMBERS_COUNT.test(trimmed)) return replaceTrimmedRegex(raw, trimmed, RE_MEMBERS_COUNT, '$1 名成员');
        if (RE_MCP_FAILED_START.test(trimmed)) return replaceTrimmedRegex(raw, trimmed, RE_MCP_FAILED_START, '$1 个 MCP 服务器启动失败');
        if (RE_BANKED_RESETS_AVAIL.test(trimmed)) return replaceTrimmedRegex(raw, trimmed, RE_BANKED_RESETS_AVAIL, '可用 $1 次备用配额重置');
        if (RE_HIDDEN_HOSTS_COUNT.test(trimmed)) return replaceTrimmedRegex(raw, trimmed, RE_HIDDEN_HOSTS_COUNT, '$1 台已隐藏主机');
        if (RE_AGENTS_WORKING_QUIETLY.test(trimmed)) {
          return replaceTrimmedRegex(raw, trimmed, RE_AGENTS_WORKING_QUIETLY, '$1 个 Agent 正在后台静默运行，需要您处理的事项将显示于此。');
        }
        if (IS_SWARM_PLUGIN_FRAME) {
          if (RE_SWARM_N_OF_M_DONE.test(trimmed)) return replaceTrimmedRegex(raw, trimmed, RE_SWARM_N_OF_M_DONE, '已完成 $1 / $2');
          if (RE_SWARM_N_WAITING_ON.test(trimmed)) return replaceTrimmedRegex(raw, trimmed, RE_SWARM_N_WAITING_ON, '$1 项等待 $2');
          if (RE_SWARM_N_STUCK.test(trimmed)) return replaceTrimmedRegex(raw, trimmed, RE_SWARM_N_STUCK, '$1 项受阻');
          if (RE_SWARM_N_NEEDS_YOU.test(trimmed)) return replaceTrimmedRegex(raw, trimmed, RE_SWARM_N_NEEDS_YOU, '$1 项需要您处理');
          if (RE_SWARM_N_THREADS_OPEN.test(trimmed)) return replaceTrimmedRegex(raw, trimmed, RE_SWARM_N_THREADS_OPEN, '$1 个任务组未完成');
          if (RE_SWARM_N_ACTIVE.test(trimmed)) return replaceTrimmedRegex(raw, trimmed, RE_SWARM_N_ACTIVE, '$1 项活跃');
          if (RE_SWARM_EARLIER_FAILED.test(trimmed)) return replaceTrimmedRegex(raw, trimmed, RE_SWARM_EARLIER_FAILED, '无法加载更早的 $1 条发言。');
          if (RE_SWARM_FRAMES_BYTES.test(trimmed)) return replaceTrimmedRegex(raw, trimmed, RE_SWARM_FRAMES_BYTES, '$1 帧 · $2');
          if (RE_SWARM_N_BEES.test(trimmed)) return replaceTrimmedRegex(raw, trimmed, RE_SWARM_N_BEES, '$1 只工蜂');
          if (trimmed.includes('runs on ') && RE_SWARM_RUNS_ON_OPEN.test(trimmed)) {
            return replaceTrimmedRegex(raw, trimmed, RE_SWARM_RUNS_ON_OPEN, '$1 运行在 $2 上，请在对应机器打开。');
          }
          if (contextEl && contextEl.closest && contextEl.closest('.o2-progt') && RE_SWARM_NUM_OF_NUM.test(trimmed)) {
            return replaceTrimmedRegex(raw, trimmed, RE_SWARM_NUM_OF_NUM, '$1 / $2');
          }
        }
        return null;
      }
      if (c0 === 43) {
        // 以 '+' 开头
        if (RE_PLUS_ATTACHMENTS.test(trimmed)) return replaceTrimmedRegex(raw, trimmed, RE_PLUS_ATTACHMENTS, '+$1 个附件');
        const mPlusMore = trimmed.match(RE_PLUS_MORE);
        if (mPlusMore) {
          return raw.replace(trimmed, () => (mPlusMore[2] ? '+' + mPlusMore[1] + ' 更多（显示全部）' : '+' + mPlusMore[1] + ' 更多'));
        }
        return null;
      }

      const firstUpper = trimmed[0].toUpperCase();
      if (IS_SWARM_PLUGIN_FRAME) {
        if (c0 === 35 && RE_SWARM_CH_ARCHIVED.test(trimmed)) {
          return replaceTrimmedRegex(raw, trimmed, RE_SWARM_CH_ARCHIVED, '#$1 已归档：此提及不会唤醒任何成员');
        }
        if (c0 === 64) {
          const mSysAttn = trimmed.match(RE_SWARM_SYS_ATTN);
          if (mSysAttn) {
            const stZh =
              mSysAttn[2] === 'ran out of quota'
                ? ' 配额已耗尽'
                : mSysAttn[2] === 'looks stuck'
                  ? ' 似乎受阻'
                  : ' 遇到错误';
            return raw.replace(trimmed, () => mSysAttn[1] + stZh);
          }
        }
        if (firstUpper === 'W') {
          if (RE_SWARM_WORKING_FOR.test(trimmed)) {
            return replaceTrimmedRegex(raw, trimmed, RE_SWARM_WORKING_FOR, '正在为 $1 工作');
          }
          if (RE_SWARM_WAITING_ON.test(trimmed)) {
            return replaceTrimmedRegex(raw, trimmed, RE_SWARM_WAITING_ON, (_, target) => (/^\d+$/.test(target) ? '等待 ' + target + ' 方响应' : '等待 ' + target));
          }
        }
        if (firstUpper === 'L') {
          if (RE_SWARM_LOADING_EARLIER.test(trimmed)) {
            return replaceTrimmedRegex(raw, trimmed, RE_SWARM_LOADING_EARLIER, '正在加载更早的发言…（还有 $1 条）');
          }
          if (RE_SWARM_LOADING_N_EARLIER.test(trimmed)) {
            return replaceTrimmedRegex(raw, trimmed, RE_SWARM_LOADING_N_EARLIER, '正在加载更早的 $1 条发言。');
          }
          const mSeen = trimmed.match(RE_SWARM_LAST_SEEN);
          if (mSeen) {
            const u = UNIT_MAP_SHORT[mSeen[2].toLowerCase()] || mSeen[2];
            return raw.replace(trimmed, () => '上次活跃 ' + mSeen[1] + ' ' + u + '前');
          }
        }
        if (firstUpper === 'N' && RE_SWARM_NOW_FRAC.test(trimmed)) {
          return replaceTrimmedRegex(raw, trimmed, RE_SWARM_NOW_FRAC, '当前 · $1 / $2');
        }
        if (firstUpper === 'R') {
          if (RE_SWARM_RETRY_EARLIER.test(trimmed)) {
            return replaceTrimmedRegex(raw, trimmed, RE_SWARM_RETRY_EARLIER, '重试加载更早的 $1 条发言');
          }
          if (RE_SWARM_RENDERING_FILE.test(trimmed)) {
            return replaceTrimmedRegex(raw, trimmed, RE_SWARM_RENDERING_FILE, '正在渲染 $1…');
          }
          const mRead = trimmed.match(RE_SWARM_READ_SEQ);
          if (mRead) {
            const updPart = mRead[2] ? ' · 更新于 ' + (computeTextTranslation(mRead[2].trim(), contextEl) || mRead[2].trim()) : '';
            return raw.replace(trimmed, () => '已读 #' + mRead[1] + updPart);
          }
        }
        if (firstUpper === 'S' && RE_SWARM_SHOW_EARLIER.test(trimmed)) {
          return replaceTrimmedRegex(raw, trimmed, RE_SWARM_SHOW_EARLIER, '显示更早的 $1 条发言（共 $2 条更早）');
        }
        if (firstUpper === 'E') {
          if (RE_SWARM_CH_EVERYONE.test(trimmed)) {
            return replaceTrimmedRegex(raw, trimmed, RE_SWARM_CH_EVERYONE, '#$1 中的所有成员');
          }
          if (RE_SWARM_EXPORTING_PCT.test(trimmed)) {
            return replaceTrimmedRegex(raw, trimmed, RE_SWARM_EXPORTING_PCT, '正在导出 $1%');
          }
          if (RE_SWARM_EXPORTING_FILE.test(trimmed)) {
            return replaceTrimmedRegex(raw, trimmed, RE_SWARM_EXPORTING_FILE, '正在导出 $1…');
          }
          if (RE_SWARM_EXPORTED_FILE.test(trimmed)) {
            return replaceTrimmedRegex(raw, trimmed, RE_SWARM_EXPORTED_FILE, '已导出 $1（$2 帧，$3）');
          }
        }
        if (firstUpper === 'D' && RE_SWARM_DOWNLOAD_FILE.test(trimmed)) {
          return replaceTrimmedRegex(raw, trimmed, RE_SWARM_DOWNLOAD_FILE, '下载 $1');
        }
        if (firstUpper === 'P') {
          const mPaused = trimmed.match(RE_SWARM_PAUSED_REASON);
          if (mPaused) {
            return raw.replace(trimmed, () => '已暂停：' + (mPaused[1].toLowerCase() === 'quota' ? '配额耗尽' : '错误'));
          }
        }
        if (firstUpper === 'O') {
          if (RE_SWARM_OPEN_MEMBER.test(trimmed)) {
            return replaceTrimmedRegex(raw, trimmed, RE_SWARM_OPEN_MEMBER, '打开 $1');
          }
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
          return replaceTrimmedRegex(raw, trimmed, RE_SWARM_HIVE_COORD_DONE, '协调器 · 已完成 $1 / $2');
        }
        if (trimmed.includes('runs on ') && RE_SWARM_RUNS_ON_OPEN.test(trimmed)) {
          return replaceTrimmedRegex(raw, trimmed, RE_SWARM_RUNS_ON_OPEN, '$1 运行在 $2 上，请在对应机器打开。');
        }
        const mHiveGrp = trimmed.match(RE_SWARM_HIVE_GROUP_TIP);
        if (mHiveGrp) {
          const stZh = dictLookup(mHiveGrp[1]) || mHiveGrp[1];
          return raw.replace(trimmed, () => stZh + ' · ' + mHiveGrp[2] + ' · ' + mHiveGrp[3]);
        }
        if (firstUpper === 'F' && contextEl && contextEl.tagName === 'OPTION' && RE_SWARM_FROM_OPT.test(trimmed)) {
          return replaceTrimmedRegex(raw, trimmed, RE_SWARM_FROM_OPT, '来自 $1');
        }
        if (firstUpper === 'T' && contextEl && contextEl.tagName === 'OPTION' && RE_SWARM_TO_OPT.test(trimmed)) {
          return replaceTrimmedRegex(raw, trimmed, RE_SWARM_TO_OPT, '发给 $1');
        }
        if (trimmed.endsWith('(you)') && RE_SWARM_YOU_SUFFIX.test(trimmed)) {
          return replaceTrimmedRegex(raw, trimmed, RE_SWARM_YOU_SUFFIX, '$1（您）');
        }
      }
      if (c0 === 40) {
        if (RE_PAREN_SUBAGENTS.test(trimmed)) {
          return replaceTrimmedRegex(raw, trimmed, RE_PAREN_SUBAGENTS, '（$1 个子 Agent）');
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
          return replaceTrimmedRegex(raw, trimmed, RE_SWARM_WORKER_ROLE, (_, name, suffix) =>
            suffix ? '蜂群协作者 (' + name + ') (' + suffix + ')' : '蜂群协作者 (' + name + ')'
          );
        }
        if (RE_SEE_ALL.test(trimmed)) return replaceTrimmedRegex(raw, trimmed, RE_SEE_ALL, '查看全部 ($1)');
        if (RE_SEE_N_MORE.test(trimmed)) return replaceTrimmedRegex(raw, trimmed, RE_SEE_N_MORE, '查看其余 $1 项');
        const mSeeIn = trimmed.match(RE_SEE_MORE_IN);
        if (mSeeIn) {
          const verbZh = mSeeIn[1].toLowerCase() === 'more' ? '查看更多' : '收起更多';
          const catRaw = mSeeIn[2].trim();
          const catZh = dictLookup(catRaw) || catRaw;
          return raw.replace(trimmed, () => verbZh + '（' + catZh + '）');
        }
        if (RE_SHOW_BREAKDOWNS.test(trimmed)) return replaceTrimmedRegex(raw, trimmed, RE_SHOW_BREAKDOWNS, '展开明细 ($1 项)');
        if (RE_SHOW_MORE_SUBAGENTS.test(trimmed)) return replaceTrimmedRegex(raw, trimmed, RE_SHOW_MORE_SUBAGENTS, '显示另外 $1 个子 Agent');
        const mShowNMore = trimmed.match(RE_SHOW_N_MORE);
        if (mShowNMore) {
          return raw.replace(
            trimmed,
            () =>
              mShowNMore[2]
                ? '展开其余 ' + mShowNMore[1] + ' 项（剩余 ' + mShowNMore[2] + ' 项）'
                : '展开其余 ' + mShowNMore[1] + ' 项'
          );
        }
        if (RE_SHOW_MORE_PAREN.test(trimmed)) return replaceTrimmedRegex(raw, trimmed, RE_SHOW_MORE_PAREN, '查看更多 ($1)');
        if (RE_SHOW_IN_SIDEBAR_FRAC.test(trimmed)) return replaceTrimmedRegex(raw, trimmed, RE_SHOW_IN_SIDEBAR_FRAC, '在侧边栏显示 ($1/$2)');
        if (RE_SHOW_EARLIER_STEPS.test(trimmed)) return replaceTrimmedRegex(raw, trimmed, RE_SHOW_EARLIER_STEPS, '展开前 $1 个步骤');
        if (RE_SORT_FILTER_ACTIVE.test(trimmed)) return replaceTrimmedRegex(raw, trimmed, RE_SORT_FILTER_ACTIVE, '排序与筛选对话（已启用 $1 项）');
        if (RE_STILL_THINKING_SEC.test(trimmed)) return replaceTrimmedRegex(raw, trimmed, RE_STILL_THINKING_SEC, '仍在思考（$1 秒）');
        if (RE_STEP_I_OF_N.test(trimmed)) return replaceTrimmedRegex(raw, trimmed, RE_STEP_I_OF_N, '第 $1 / $2 步');
        if (RE_SEND_ALL_COUNT.test(trimmed)) return replaceTrimmedRegex(raw, trimmed, RE_SEND_ALL_COUNT, '全部发送 ($1)');
        if (RE_SELECT_MODEL_WITH.test(trimmed)) return replaceTrimmedRegex(raw, trimmed, RE_SELECT_MODEL_WITH, '按 $1 选择模型');
        if (RE_SAVED_GEMINI_KEY_ENDING.test(trimmed)) return replaceTrimmedRegex(raw, trimmed, RE_SAVED_GEMINI_KEY_ENDING, '已保存尾号为 $1 的 Gemini API 密钥');
        if (RE_SNOOZED_QUOTED.test(trimmed)) {
          return replaceTrimmedRegex(raw, trimmed, RE_SNOOZED_QUOTED, '已延后“$1”');
        }
        if (RE_SIDE_QUESTION_TITLE.test(trimmed)) return replaceTrimmedRegex(raw, trimmed, RE_SIDE_QUESTION_TITLE, (_, q) => '支线提问：' + q);
        if (RE_SEARCH_GOOGLE.test(trimmed)) return replaceTrimmedRegex(raw, trimmed, RE_SEARCH_GOOGLE, (_, q) => '使用 Google 搜索“' + q + '”');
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
          return replaceTrimmedRegex(raw, trimmed, RE_PERM_DELETE, (_, target, cnt) => '永久删除 ' + target + ' 及 ' + cnt + ' 个进行中的对话。');
        }
        const mPermAction = trimmed.match(/^Permission:\s*([a-z0-9_.-]+)$/i);
        if (mPermAction) {
          const actMap = {
            read_file: '读取文件',
            write_file: '写入文件',
            command: '运行命令',
            unsandboxed: '沙盒外运行命令',
            mcp: '调用 MCP 工具',
            read_url: '读取网页',
            execute_url: '操作网页',
            download_url: '下载文件',
            escalate_admin: '管理员提权',
            custom: '自定义操作'
          };
          const actKey = mPermAction[1].toLowerCase();
          return raw.replace(trimmed, () => '权限请求：' + (actMap[actKey] || mPermAction[1]));
        }
        const mPrevUnavail = trimmed.match(RE_PREVIEW_UNAVAIL_REASON);
        if (mPrevUnavail) {
          const rRaw = mPrevUnavail[1].trim();
          const rZh = PREVIEW_REASON_MAP[rRaw.toLowerCase()] || dictLookup(rRaw) || rRaw;
          const out = '无法预览 — ' + rZh;
          return raw === trimmed ? out : raw.replace(trimmed, () => out);
        }
      } else if (firstUpper === 'W' || firstUpper === 'M') {
        if (firstUpper === 'M') {
          const mManagedBy = trimmed.match(/^Managed by the\s+(.+?)\s+(plugin|automation)\.?$/i);
          if (mManagedBy) {
            const kindZh = mManagedBy[2].toLowerCase() === 'plugin' ? '插件' : '自动化任务';
            const dot = trimmed.endsWith('.') ? '。' : '';
            return raw.replace(trimmed, () => '由 ' + mManagedBy[1].trim() + ' ' + kindZh + '托管' + dot);
          }
        }
        if (firstUpper === 'W') {
          const mWaitApprove = trimmed.match(
            /^Waiting for approval to\s+(read|write|run \(unsandboxed\)|run|use|download from|grant administrator access for|access)(?::\s*(.+))?$/i
          );
          if (mWaitApprove) {
            const verbMap = {
              read: '读取',
              write: '写入',
              run: '运行',
              'run (unsandboxed)': '在沙盒外运行',
              use: '使用',
              'download from': '从以下来源下载',
              'grant administrator access for': '授予管理员权限',
              access: '访问'
            };
            const vZh = verbMap[mWaitApprove[1].toLowerCase()] || mWaitApprove[1];
            const tail = mWaitApprove[2] ? '：' + mWaitApprove[2].trim() : '';
            return raw.replace(trimmed, () => '等待批准' + vZh + tail);
          }
        }
        const mNamed = trimmed.match(RE_NAMED_LIMIT_RESETS);
        if (mNamed) {
          const pZh = NAMED_PERIOD_MAP[mNamed[1].toLowerCase()] || mNamed[1];
          return raw.replace(trimmed, () => pZh + '限额，' + formatCompactDurationZh(mNamed[2]) + '后重置');
        }
        if (firstUpper === 'W') {
          const mAiCredToggle = trimmed.match(RE_AI_CREDITS_TOGGLE_DESC);
          if (mAiCredToggle) {
            return raw.replace(
              trimmed,
              () => '开启后，模型配额用尽时 ' + mAiCredToggle[1].trim() + ' 将使用您的 AI 点数完成请求，且始终优先消耗模型配额。'
            );
          }
          if (RE_WORKED_FOR_UPDATES.test(trimmed)) {
            return replaceTrimmedRegex(raw, trimmed, RE_WORKED_FOR_UPDATES, (_, dur, cnt) => '已工作 ' + formatCompactDurationZh(dur) + ' · ' + cnt + ' 条进展');
          }
          if (RE_WORKED_FOR.test(trimmed)) return replaceTrimmedRegex(raw, trimmed, RE_WORKED_FOR, (_, dur) => '已工作 ' + formatCompactDurationZh(dur));
          if (RE_WAITING_CMD_SEC.test(trimmed)) {
            return replaceTrimmedRegex(raw, trimmed, RE_WAITING_CMD_SEC, '正在等待命令完成（最多 $1 秒）');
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
            return replaceTrimmedRegex(raw, trimmed, RE_MARKED_READ, '已将 $1 个对话标为已读');
          }
          if (RE_MOVE_CONV_TO.test(trimmed)) {
            return replaceTrimmedRegex(raw, trimmed, RE_MOVE_CONV_TO, '将此对话移至“$1”？');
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
        if (RE_TURN_N.test(trimmed)) return replaceTrimmedRegex(raw, trimmed, RE_TURN_N, '第 $1 轮');
        if (RE_TRUST_FOLDERS_IN.test(trimmed)) return replaceTrimmedRegex(raw, trimmed, RE_TRUST_FOLDERS_IN, '信任 $1 中的文件夹吗？');
        if (RE_THOUGHT_FOR.test(trimmed)) return replaceTrimmedRegex(raw, trimmed, RE_THOUGHT_FOR, (_, dur) => '已思考 ' + formatCompactDurationZh(dur));
        if (RE_THINKING_FOR.test(trimmed)) return replaceTrimmedRegex(raw, trimmed, RE_THINKING_FOR, (_, dur) => '思考中，已用时 ' + formatCompactDurationZh(dur));
        if (RE_DELETE_RECORDINGS_CONFIRM.test(trimmed)) {
          return replaceTrimmedRegex(
            raw,
            trimmed,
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
          if (RE_EDIT_NAME_IN_CHAT.test(trimmed)) {
            return replaceTrimmedRegex(raw, trimmed, RE_EDIT_NAME_IN_CHAT, '在对话中编辑 $1');
          }
          const mToggleToolE = trimmed.match(RE_TOGGLE_TOOL_FOR);
          if (mToggleToolE) {
            return raw.replace(
              trimmed,
              () => '为 ' + mToggleToolE[3].trim() + ' 启用 ' + mToggleToolE[2].trim() + ' 工具'
            );
          }
        }
        if (firstUpper === 'L') {
          if (RE_LOW_CONTRAST_RATIO.test(trimmed)) {
            return replaceTrimmedRegex(raw, trimmed, RE_LOW_CONTRAST_RATIO, '对比度偏低（$1），文字可能难以辨认。');
          }
          if (RE_LIVE_TAB_OF.test(trimmed)) {
            return replaceTrimmedRegex(raw, trimmed, RE_LIVE_TAB_OF, '$1 的实时标签页');
          }
        }
        if (firstUpper === 'R') {
          const mReqPerm = trimmed.match(
            /^Requesting permission to\s+(read|write|run \(unsandboxed\)|run|use|download from|grant administrator access for|access)(?:\s+(.+))?$/i
          );
          if (mReqPerm) {
            const reqVerbMap = {
              read: '读取',
              write: '写入',
              run: '运行',
              'run (unsandboxed)': '在沙盒外运行',
              use: '使用',
              'download from': '从以下位置下载：',
              'grant administrator access for': '授予管理员权限：',
              access: '访问'
            };
            const vZh = reqVerbMap[mReqPerm[1].toLowerCase()] || mReqPerm[1];
            const tgt = mReqPerm[2] ? mReqPerm[2].trim() : '';
            const joiner = vZh.endsWith('：') || !tgt ? '' : ' ';
            return raw.replace(trimmed, () => '正在请求权限以' + vZh + joiner + tgt);
          }
          const mRedeemed = trimmed.match(RE_REDEEMED_BANKED);
          if (mRedeemed) {
            const lbl = mRedeemed[1].trim();
            return raw.replace(
              trimmed,
              () => '已兑换 ' + (dictLookup(lbl) || lbl) + '！' + mRedeemed[2].trim() + ' 已恢复至 100%。'
            );
          }
          if (RE_RELAUNCH_SCREEN_REC.test(trimmed)) {
            return replaceTrimmedRegex(raw, trimmed, RE_RELAUNCH_SCREEN_REC, '重启 $1 以完成屏幕录制权限配置。');
          }
          const mReqTo = trimmed.match(RE_REQUIRED_TO_ACTION);
          if (mReqTo) {
            const actMap = { save: '保存', create: '创建', run: '运行', start: '启动', enable: '启用' };
            const actZh = actMap[mReqTo[1].trim().toLowerCase()] || mReqTo[1].trim();
            const fieldsZh = mReqTo[2]
              .trim()
              .split(/\s*,\s*/)
              .map((tok) => {
                const t = tok.trim();
                if (!t) return '';
                return dictLookup(t) || REQUIRED_FIELD_FALLBACK[t.toLowerCase()] || t;
              })
              .filter(Boolean)
              .join('、');
            const out = actZh + '前需填写：' + fieldsZh;
            return raw === trimmed ? out : raw.replace(trimmed, () => out);
          }
          if (RE_RUN_NAME_NOW.test(trimmed)) {
            return replaceTrimmedRegex(raw, trimmed, RE_RUN_NAME_NOW, '立即运行 $1');
          }
          if (RE_RETRYING_TRANSCRIPTION.test(trimmed)) {
            return replaceTrimmedRegex(raw, trimmed, RE_RETRYING_TRANSCRIPTION, '正在重试转写（第 $1 次）…');
          }
          const mRemConv = trimmed.match(RE_REMOVE_CONV_FROM);
          if (mRemConv) {
            return raw.replace(
              trimmed,
              () => (mRemConv[1] === 'workspace' ? '将此对话从所属工作区移除？' : '将此对话从所属项目移除？')
            );
          }
          if (RE_RESUME_COMMENT_DRAFTS.test(trimmed)) {
            return replaceTrimmedRegex(raw, trimmed, RE_RESUME_COMMENT_DRAFTS, '恢复 $1 条评论草稿');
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
            return replaceTrimmedRegex(raw, trimmed, RE_RUNNING_FOR, (_, dur) => '运行中，已用时 ' + formatCompactDurationZh(dur));
          }
          if (!inHdr && RE_RUNNING_CMD.test(trimmed)) {
            return replaceTrimmedRegex(raw, trimmed, RE_RUNNING_CMD, (_, cmd) => '正在运行 ' + cmd);
          }
        }
      } else if (firstUpper === 'D') {
        const mNamedD = trimmed.match(RE_NAMED_LIMIT_RESETS);
        if (mNamedD) {
          const pZh = NAMED_PERIOD_MAP[mNamedD[1].toLowerCase()] || mNamedD[1];
          return raw.replace(trimmed, () => pZh + '限额，' + formatCompactDurationZh(mNamedD[2]) + '后重置');
        }
        if (RE_COOKIES_ACTION_FOR.test(trimmed)) {
          return replaceTrimmedRegex(raw, trimmed, RE_COOKIES_ACTION_FOR, '删除 $2 的 Cookie');
        }
        if (RE_DELETED_RECORDINGS.test(trimmed)) {
          return replaceTrimmedRegex(raw, trimmed, RE_DELETED_RECORDINGS, '已删除 $1 条录音 ($2)');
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
        if (RE_USE_BANKED_RESET_LEFT.test(trimmed)) {
          return replaceTrimmedRegex(raw, trimmed, RE_USE_BANKED_RESET_LEFT, '使用备用配额重置（剩余 $1 次）');
        }
        if (RE_COOKIES_ACTION_FOR.test(trimmed)) {
          return replaceTrimmedRegex(raw, trimmed, RE_COOKIES_ACTION_FOR, '更新 $2 的 Cookie');
        }
        if (RE_UPLOAD_ALL_LOCAL.test(trimmed)) {
          return replaceTrimmedRegex(raw, trimmed, RE_UPLOAD_ALL_LOCAL, '上传全部本地项 ($1)');
        }
        if (RE_USING_BROWSER_SEC.test(trimmed)) {
          return replaceTrimmedRegex(raw, trimmed, RE_USING_BROWSER_SEC, '正在操作浏览器（$1 秒）');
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
          return replaceTrimmedRegex(raw, trimmed, RE_UP_NEXT_COUNT, '接下来 · $1');
        }
        const mLocalClone = trimmed.match(RE_USES_LOCAL_CLONE);
        if (mLocalClone) {
          return raw.replace(trimmed, () => '使用本地克隆：' + mLocalClone[1].trim());
        }
        if (RE_UNTIL_TOMORROW.test(trimmed)) {
          return replaceTrimmedRegex(raw, trimmed, RE_UNTIL_TOMORROW, '延后至明天 $1。');
        }
        if (
          RE_UNTIL_TIME.test(trimmed) &&
          contextEl &&
          contextEl.closest &&
          contextEl.closest(SNOOZE_UNTIL_SCOPE_SEL)
        ) {
          return replaceTrimmedRegex(raw, trimmed, RE_UNTIL_TIME, '延后至 $1。');
        }
        const mUpd = trimmed.match(RE_UPDATED_AT);
        if (mUpd) {
          return raw.replace(trimmed, () => formatUpdatedAtZh(mUpd[1], mUpd[2]));
        }
      } else if (firstUpper === 'V') {
        if (RE_VERIFIED_BY.test(trimmed)) {
          return replaceTrimmedRegex(raw, trimmed, RE_VERIFIED_BY, '已由 $1 验证');
        }
        if (RE_VIEW_SIDE_QUESTIONS.test(trimmed)) {
          return replaceTrimmedRegex(raw, trimmed, RE_VIEW_SIDE_QUESTIONS, '查看 $1 个支线提问');
        }
        const mVer = trimmed.match(RE_ARIA_VERSION);
        if (mVer) {
          return raw.replace(trimmed, () => '版本 ' + mVer[1].trim());
        }
      } else if (firstUpper === 'Z') {
        if (RE_ZIPPING_FOLDER.test(trimmed)) {
          return replaceTrimmedRegex(raw, trimmed, RE_ZIPPING_FOLDER, (_, folder) => '正在打包 ' + folder + '…');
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
        const mNoSites = trimmed.match(RE_NO_SITES_MATCH);
        if (mNoSites) return raw.replace(trimmed, () => '未找到匹配“' + mNoSites[1] + '”的站点。');
        const mNoConn = trimmed.match(RE_NO_CONNECTORS_MATCH);
        if (mNoConn) return raw.replace(trimmed, () => '未找到匹配“' + mNoConn[1] + '”的连接器');
        const mNoMcp = trimmed.match(RE_NO_MCP_SERVERS_FOUND);
        if (mNoMcp) return raw.replace(trimmed, () => '未找到与“' + mNoMcp[1] + '”相关的 MCP 服务器');
        if (RE_NEVER_ALLOW_APP.test(trimmed)) return replaceTrimmedRegex(raw, trimmed, RE_NEVER_ALLOW_APP, '从不允许 $1');
      } else if (firstUpper === 'O') {
        if (RE_ORCHESTRATOR_MODEL.test(trimmed)) {
          return replaceTrimmedRegex(raw, trimmed, RE_ORCHESTRATOR_MODEL, '编排器 ($1)');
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
        if (RE_COOKIES_ACTION_FOR.test(trimmed)) {
          return replaceTrimmedRegex(raw, trimmed, RE_COOKIES_ACTION_FOR, '导入 $2 的 Cookie');
        }
        const mInvSub = trimmed.match(RE_INVOKED_SUBAGENT);
        if (mInvSub) {
          const innerZh = translateSubagentLabel(mInvSub[1]);
          return raw.replace(trimmed, () => '已调用子 Agent：' + innerZh);
        }
      } else if (firstUpper === 'F') {
        if (RE_FORKED_FROM.test(trimmed)) {
          return replaceTrimmedRegex(raw, trimmed, RE_FORKED_FROM, '派生自 $1');
        }
      } else if (firstUpper === 'K') {
        if (RE_KEYBOARD_INPUT_FOR.test(trimmed)) {
          return replaceTrimmedRegex(raw, trimmed, RE_KEYBOARD_INPUT_FOR, '$1 的键盘输入');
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
          return replaceTrimmedRegex(raw, trimmed, RE_CONNECTED_TO_HOST, '已连接到 $1');
        }
        const mCtxFull = trimmed.match(RE_ARIA_CTX_FULL);
        if (mCtxFull) {
          return raw.replace(
            trimmed,
            () =>
              '上下文窗口已使用' +
              (mCtxFull[1] ? '约 ' : ' ') +
              mCtxFull[2] +
              '%' +
              (mCtxFull[3] ? '，自上次回复后已压缩' : '')
          );
        }
        if (RE_CHANGES_RESTART_APP.test(trimmed)) {
          return replaceTrimmedRegex(raw, trimmed, RE_CHANGES_RESTART_APP, '重启 $1 后更改生效。');
        }
        if (RE_COULD_NOT_IMPORT_COOKIES.test(trimmed)) {
          return replaceTrimmedRegex(raw, trimmed, RE_COULD_NOT_IMPORT_COOKIES, '无法导入 $1 的 Cookie。');
        }
        const mVerifyApp = trimmed.match(RE_COULDNT_VERIFY_APP);
        if (mVerifyApp) {
          return raw.replace(
            trimmed,
            () =>
              '无法通过 ' +
              mVerifyApp[1].trim() +
              ' 验证此应用，“允许”保持禁用——' +
              (mVerifyApp[2] === 'retry or deny' ? '请重试或拒绝。' : '请拒绝此请求。')
          );
        }
        if (RE_CONNECT_ACCOUNT_OFFLINE.test(trimmed)) {
          return replaceTrimmedRegex(raw, trimmed, RE_CONNECT_ACCOUNT_OFFLINE, '连接 $1 账号，以便 Agent 在您离线时运行自动化任务。');
        }
        if (RE_COMPARE_MODELS_SIDE.test(trimmed)) {
          return replaceTrimmedRegex(raw, trimmed, RE_COMPARE_MODELS_SIDE, '并排对比 $1 个模型的回复，择优选择最佳结果。');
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
          const out = '您已消耗' + degree + type + '额度，将在 ' + timeStr + ' 后完全重置。';
          return raw === trimmed ? out : raw.replace(trimmed, () => out);
        }
        const mNotUsed = trimmed.match(RE_NOT_USED_LIMIT);
        if (mNotUsed) {
          const typeMap = { weekly: '每周', '5-hour': '5 小时', 'five-hour': '5 小时', daily: '每日' };
          const type = typeMap[mNotUsed[1].toLowerCase()] || mNotUsed[1];
          const out = '您尚未消耗任何' + type + '额度。';
          return raw === trimmed ? out : raw.replace(trimmed, () => out);
        }
        if (RE_QUOTA_RESET_SWITCH.test(trimmed)) {
          return replaceTrimmedRegex(
            raw,
            trimmed,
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
          return replaceTrimmedRegex(
            raw,
            trimmed,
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
          return raw === trimmed ? out : raw.replace(trimmed, () => out);
        }
        if (RE_BASELINE_QUOTA_REFRESH.test(trimmed)) {
          return replaceTrimmedRegex(raw, trimmed, RE_BASELINE_QUOTA_REFRESH, '您套餐的基础配额将于 $1 刷新。');
        }
        if (RE_SSH_SIGNIN_HOST.test(trimmed)) {
          return replaceTrimmedRegex(raw, trimmed, RE_SSH_SIGNIN_HOST, '您正在 $1 上登录，登录状态仅保留在该机器上。');
        }
        if (RE_UPDATE_CONV_INTERRUPT.test(trimmed)) {
          return replaceTrimmedRegex(
            raw,
            trimmed,
            RE_UPDATE_CONV_INTERRUPT,
            '您有 $1 个进行中的对话。更新将暂时中断它们，并在更新完成后自动恢复。'
          );
        }
        if (RE_UPDATE_CONV_CANCEL.test(trimmed)) {
          return replaceTrimmedRegex(raw, trimmed, RE_UPDATE_CONV_CANCEL, '您有 $1 个进行中的对话。更新将取消它们，之后需要您手动重新启动。');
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
        if (RE_MCP_ACCOUNT_USES.test(trimmed)) {
          return replaceTrimmedRegex(raw, trimmed, RE_MCP_ACCOUNT_USES, '此 MCP 服务器使用的账号：$1');
        }
        if (RE_ALWAYS_ALLOW_APP.test(trimmed)) {
          return replaceTrimmedRegex(raw, trimmed, RE_ALWAYS_ALLOW_APP, '始终允许 $1（删除或发送前仍会询问）');
        }
        if (RE_ALLOW_STAYS_DISABLED_UNTIL.test(trimmed)) {
          return replaceTrimmedRegex(raw, trimmed, RE_ALLOW_STAYS_DISABLED_UNTIL, '在 $1 完成此应用验证前，“允许”将保持禁用。您可以等待、重试或拒绝。');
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
            const subjZh =
              subjRaw === 'this plugin'
                ? '此插件'
                : subjRaw.replace(/^the\s+/i, '').replace(/\s+plugin$/i, '').trim() + ' 插件';
            if (permZh) {
              const cleanPermZh = permZh.replace(/[。.]+$/, '');
              return raw.replace(trimmed, () => '允许' + (subjZh === '此插件' ? '' : ' ') + subjZh + ' 获取“' + cleanPermZh + '”权限吗？');
            }
            if (permRaw) {
              return raw.replace(trimmed, () => '允许' + (subjZh === '此插件' ? '' : ' ') + subjZh + ' 执行“' + permRaw.replace(/[。.]+$/, '') + '”吗？');
            }
          }
        }
        if (
          trimmed.length < 180 &&
          !isInHeaderOrBreadcrumb(contextEl) &&
          !RE_ALLOW_PLUGIN_TO.test(trimmed)
        ) {
          const mAllowQ = trimmed.match(RE_ALLOW_ACTION_Q);
          if (mAllowQ) {
            const actRaw = mAllowQ[1].trim();
            const actCap = actRaw ? actRaw.charAt(0).toUpperCase() + actRaw.slice(1) : '';
            const actDict = dictLookup(actRaw) || (actCap ? dictLookup(actCap) : undefined);
            if (typeof actDict === 'string') {
              const cleanZh = actDict.replace(/[。.]+$/, '');
              const out = '允许' + (/^[A-Za-z0-9]/.test(cleanZh) ? ' ' + cleanZh + ' ' : cleanZh) + '吗？';
              return raw === trimmed ? out : raw.replace(trimmed, () => out);
            }
            const words = actRaw.split(/\s+/).filter(Boolean);
            const isShortTarget =
              actRaw.length <= 48 &&
              words.length <= 4 &&
              !RE_ALLOW_VERB_CLAUSE.test(actRaw) &&
              /^[A-Z0-9@]/.test(actRaw) &&
              !actRaw.includes('@');
            if (isShortTarget) {
              const out = '允许 ' + actRaw + ' 吗？';
              return raw === trimmed ? out : raw.replace(trimmed, () => out);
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
      if (trimmed.length < 220 && trimmed.includes('other agents keep working.')) {
        if (RE_LIVE_TAB_WAITS.test(trimmed)) {
          return replaceTrimmedRegex(
            raw,
            trimmed,
            RE_LIVE_TAB_WAITS,
            '您使用此标签页期间，$1 会暂停等待，其他 Agent 继续运行。选择“完成”即可交还控制权。'
          );
        }
        if (RE_LIVE_TAB_STOPPED.test(trimmed)) {
          return replaceTrimmedRegex(raw, trimmed, RE_LIVE_TAB_STOPPED, '$1 已停止，其他 Agent 继续运行。在选择“完成”前此标签页归您操作。');
        }
      }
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
      if (trimmed.length < 28 && trimmed.includes('·')) {
        const mEffCtx = trimmed.match(RE_EFFORT_CTX_SUFFIX);
        if (
          mEffCtx &&
          (!contextEl ||
            contextEl.closest?.(
              '[data-testid="model-selector-trigger"], [data-testid*="model-selector"], [role="menu"], [role="listbox"], [role="option"], [role="menuitem"], [role="menuitemradio"], button'
            ))
        ) {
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
          return replaceTrimmedRegex(raw, trimmed, RE_KEY_QUEUES_AFTER, '$1 加入队列，本轮结束后发送');
        }
        if (RE_KEY_SENDS_IMMEDIATELY.test(trimmed)) {
          return replaceTrimmedRegex(raw, trimmed, RE_KEY_SENDS_IMMEDIATELY, '$1 立即发送');
        }
        if (RE_KEY_EMPTY_NEXT_QUEUE.test(trimmed)) {
          return replaceTrimmedRegex(raw, trimmed, RE_KEY_EMPTY_NEXT_QUEUE, '$1 输入为空时发送队列下一条');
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
        : (typeof lookupUserOverride === 'function' && lookupUserOverride(trimmed)) ||
          (isMenuScopedShortWordAllowed(trimmed, el) &&
            isSettingsScopedShortWordAllowed(trimmed, el) &&
            typeof dictLookup(trimmed) === 'string'
            ? dictLookup(trimmed)
            : null);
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
      if (isForkBannerParentButton(el)) {
        if (
          atrim === 'Original conversation' ||
          atrim === 'Open Original conversation' ||
          atrim === 'Open side-by-side view'
        ) {
          const overrideHit = typeof lookupUserOverride === 'function' ? lookupUserOverride(atrim) : null;
          if (typeof overrideHit === 'string') return overrideHit;
          const dictHit = dictLookup(atrim);
          if (typeof dictHit === 'string') return dictHit;
          if (atrim === 'Original conversation') return '原对话';
          if (atrim === 'Open Original conversation') return '打开原对话';
          return null;
        }
        const mForkOpen = atrim.match(/^Open\s+(.+)$/);
        if (mForkOpen) {
          return '打开 ' + mForkOpen[1];
        }
        return null;
      }
      const attrOverrideHit = typeof lookupUserOverride === 'function' ? lookupUserOverride(atrim) : null;
      if (typeof attrOverrideHit === 'string') return attrOverrideHit;
      const directHit =
        isMenuScopedShortWordAllowed(atrim, el) && isSettingsScopedShortWordAllowed(atrim, el)
          ? dictLookup(atrim)
          : undefined;
      if (typeof directHit === 'string') return directHit;
      if (atrim.length < 160 && /^More options for\s+/i.test(atrim)) {
        const mMoreFor = atrim.match(/^More options for\s+(.+)$/i);
        if (mMoreFor) {
          const itemRaw = mMoreFor[1].trim();
          const itemZh = dictLookup(itemRaw) || itemRaw;
          return itemZh + ' 的更多选项';
        }
      }
      if (atrim.length < 160 && /^Open Subagent:\s*/i.test(atrim)) {
        const mOpenSubAttr = atrim.match(/^Open Subagent:\s*(.+)$/i);
        if (mOpenSubAttr) {
          return '打开子 Agent：' + translateSubagentLabel(mOpenSubAttr[1].trim());
        }
      }
      if (atrim.startsWith('Context window ')) {
        const mCtxAttr = atrim.match(RE_ARIA_CTX_FULL);
        if (mCtxAttr) {
          return (
            '上下文窗口已使用' +
            (mCtxAttr[1] ? '约 ' : ' ') +
            mCtxAttr[2] +
            '%' +
            (mCtxAttr[3] ? '，自上次回复后已压缩' : '')
          );
        }
      }
      if (atrim.endsWith('of the context window used')) {
        const mCtxUsedAttr = atrim.match(RE_ARIA_CTX_USED);
        if (mCtxUsedAttr) return '已使用 ' + mCtxUsedAttr[1] + '% 上下文窗口';
      }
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
          if (mGotoSeq[2]) return '跳至讨论板 #' + mGotoSeq[1];
          return '跳至 #' + mGotoSeq[1] + (mGotoSeq[3] ? '（' + mGotoSeq[3].trim() + '）' : '');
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
      const mColorPicker = atrim.match(RE_COLOR_PICKER_LABEL);
      if (mColorPicker) {
        const lbl = mColorPicker[1].trim();
        const lblZh = dictLookup(lbl) || lbl;
        if (lblZh.endsWith('色')) return lblZh + '选择器';
        return lblZh + (/[A-Za-z0-9]$/.test(lblZh) ? ' 颜色选择器' : '颜色选择器');
      }
      if (el && el.getAttribute) {
        const tid = el.getAttribute('data-testid') || '';
        if (tid === 'folder-trust-btn' && /^Trust\s+(.+)$/.test(atrim)) {
          return '信任 ' + atrim.slice(6);
        }
        if (tid === 'folder-untrust-btn' && /^Untrust\s+(.+)$/.test(atrim)) {
          return '取消信任 ' + atrim.slice(8);
        }
        if (tid.startsWith('computer-app-policy-select-') && RE_PERM_FOR_APP.test(atrim)) {
          return atrim.replace(RE_PERM_FOR_APP, '$1 的权限');
        }
        if (tid === 'automation-restart' && /^Restart\s+(.+)$/.test(atrim)) {
          return '重启 ' + atrim.slice(8);
        }
        if (
          (tid === 'sidecar-enable-toggle' || tid === 'cloud-trigger-enable-toggle' || tid === 'sidecar-detail-enable-toggle') &&
          /^(Pause|Resume)\s+(.+)$/.test(atrim)
        ) {
          return (atrim.startsWith('Pause') ? '暂停 ' : '恢复 ') + atrim.replace(/^(?:Pause|Resume)\s+/, '');
        }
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
          if (isPdfSubtree(node)) return NodeFilter.FILTER_REJECT;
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

      // Filter disconnected & PDF preview nodes BEFORE > 1500 full-body scan fallback (Issue #84)
      const roots = [];
      for (const r of dirtyRoots) {
        if (!r || !r.isConnected) continue;
        const probeEl = r.nodeType === 3 ? r.parentElement : r;
        if (probeEl && isPdfSubtree(probeEl)) continue;
        roots.push(r);
      }
      dirtyRoots.clear();
      if (roots.length === 0) return;

      if (roots.length > 1500) {
        try {
          scanAndTranslate(document.body);
        } catch (e) {}
        return;
      }

      const rootSet = new Set(roots);

      const topRoots = [];
      for (let i = 0; i < roots.length; i++) {
        const r = roots[i];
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
          if (t.parentElement && !isPdfSubtree(t.parentElement) && !isExcludedElement(t.parentElement, batchSafeSet)) {
            dirtyRoots.add(t);
          }
        } else if (m.type === 'attributes') {
          const el = m.target;
          const attr = m.attributeName;
          const origDataAttr = attr ? ATTR_TO_ORIG[attr] : null;
          if (!el || el.nodeType !== 1 || !origDataAttr) continue;
          if (isPdfSubtree(el)) continue;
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
          if (m.target && m.target.nodeType === 1 && isPdfSubtree(m.target)) {
            continue;
          }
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
                  !isPdfSubtree(n) &&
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
            if (n.nodeType === 1) {
              if (isPdfSubtree(n)) continue;
              dirtyRoots.add(n);
            } else if (n.nodeType === 3) {
              if (n.parentElement && isPdfSubtree(n.parentElement)) continue;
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
      if (typeof window.__ag_sync_token_analytics_fn === 'function' && document.body) {
        try {
          window.__ag_sync_token_analytics_fn();
        } catch (e) {}
      }
      if (typeof window.__ag_apply_i18n_dom_state === 'function' && document.body) {
        window.__ag_apply_i18n_dom_state();
      } else if (document.body) {
        restoreAllTranslations(document.body);
      }
      window.__ag_body_ready = true;
    };
    window.addEventListener('DOMContentLoaded', window.__ag_dcl_handler, { once: true });
  }

  /* __AG_TOKEN_ANALYTICS_JS_START__ */
  // ============================================================================
  // 4.5 系统设置弹窗「Token 统计」Tab（增量 SQLite 多维归因 · 融合精简版）
  // ============================================================================
  if (!IS_SWARM_PLUGIN_FRAME && ENABLED && MODULES.tokenAnalytics) {
    (() => {
      if (window.location && String(window.location.protocol || '').startsWith('plugin:')) return;

      const NAV_SECTION_ID = 'ag-token-nav-section';
      const NAV_BTN_ID = 'ag-token-nav-btn';
      const PANEL_ID = 'ag-token-analytics-panel';
      const HM_TOOLTIP_ID = 'ag-ta-tooltip';
      const CACHE_TTL_MS = 60000;
      const REQUEST_TIMEOUT_MS = 25000;

      const TA_SCENARIO_META = {
        tools: {
          label: '工具执行轮次',
          labelEn: 'Tool Execution',
          desc: '触发读/写/终端/检索工具的推理轮次',
          descEn: 'Turns invoking read/write/terminal/search tools',
          color: 'var(--ag-ta-c1)'
        },
        subagent: {
          label: '子 Agent',
          labelEn: 'Subagents',
          desc: 'research / self / browser 等独立子轨迹',
          descEn: 'Isolated trajectories (research / self / browser, etc.)',
          color: 'var(--ag-ta-c2)'
        },
        chat: {
          label: '纯对话与回复',
          labelEn: 'Direct Chat',
          desc: '无工具调用的直接问答与总结输出',
          descEn: 'Direct Q&A and synthesis without tool calls',
          color: 'var(--ag-ta-c3)'
        },
        planning: {
          label: '规划与编排',
          labelEn: 'Planning & Orchestration',
          desc: 'Orchestrator / Plan 架构规划轮次',
          descEn: 'Orchestrator & step-by-step architecture planning',
          color: 'var(--ag-ta-c4)'
        },
        memory: {
          label: '记忆与上下文压缩',
          labelEn: 'Memory & Compaction',
          desc: 'MEMORY.md 读写与上下文压缩检查点',
          descEn: 'MEMORY.md operations and context compaction checkpoints',
          color: 'var(--ag-ta-c5)'
        },
        internal: {
          label: 'CLI / 重试与内部',
          labelEn: 'CLI / Retries & Internal',
          desc: 'CLI 会话与无步关联重试/中止调用',
          descEn: 'Headless CLI sessions and unlinked retries/aborts',
          color: 'var(--ag-ta-c6)'
        }
      };
      const taGetScenarioLabel = (key) => {
        const m = TA_SCENARIO_META[key];
        return m ? (isUiEnglish() ? m.labelEn : m.label) : key;
      };
      const taGetScenarioDesc = (key) => {
        const m = TA_SCENARIO_META[key];
        return m ? (isUiEnglish() ? m.descEn : m.desc) : '';
      };

      const esc = (s) =>
        String(s ?? '')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;');

      const taFormatCompact = (n) => {
        if (typeof n !== 'number' || !Number.isFinite(n) || n <= 0) return '0';
        if (n >= 1e9) return `${(n / 1e9).toFixed(2)}B`;
        if (n >= 1e8) return `${Math.round(n / 1e6)}M`;
        if (n >= 1e6) return `${Number((n / 1e6).toFixed(1))}M`;
        if (n >= 1e3) return `${Math.round(n / 1e3)}k`;
        return `${Math.round(n)}`;
      };

      const taGetMetricVal = (obj, metric = 'weighted') => {
        if (!obj) return 0;
        if (metric === 'calls') return obj.calls || 0;
        if (metric === 'total') return obj.total ?? ((obj.inTok || 0) + (obj.cacheRead || 0) + (obj.outTok || 0));
        if (metric === 'billable') return obj.billable ?? ((obj.inTok || 0) + (obj.outTok || 0));
        return obj.weighted ?? Math.round((obj.inTok || 0) + 0.1 * (obj.cacheRead || 0) + 6 * (obj.outTok || 0));
      };

      const taFormatMetricVal = (obj, metric = 'weighted') => {
        const val = taGetMetricVal(obj, metric);
        if (metric === 'calls') return isUiEnglish() ? val.toLocaleString('en-US') : `${val.toLocaleString('en-US')} 次`;
        return taFormatCompact(val);
      };

      const taCalcCacheRate = (obj) => {
        const inp = (obj?.inTok || 0) + (obj?.cacheRead || 0);
        return inp > 0 ? obj.cacheRead / inp : null;
      };

      const taLocalDateStr = (tsSec) => {
        const d = new Date(tsSec * 1000);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      };

      const taCalcDateRangeBounds = (rangeDays, nowSec) => {
        if (!rangeDays || rangeDays >= 365) return null;
        const effectiveSec = Math.max(Number(nowSec) || 0, Math.floor(Date.now() / 1000));
        const end = new Date(effectiveSec * 1000);
        end.setHours(0, 0, 0, 0);
        const start = new Date(end.getTime() - (rangeDays - 1) * 86400000);
        return {
          minDate: taLocalDateStr(Math.floor(start.getTime() / 1000)),
          maxDate: taLocalDateStr(Math.floor(end.getTime() / 1000))
        };
      };

      const taIsDateInRange = (dateStr, rangeDays, nowSec, precomputedBounds = undefined) => {
        if (!rangeDays || rangeDays >= 365) return true;
        if (!dateStr) return false;
        const bounds = precomputedBounds !== undefined ? precomputedBounds : taCalcDateRangeBounds(rangeDays, nowSec);
        if (!bounds) return true;
        return dateStr >= bounds.minDate && dateStr <= bounds.maxDate;
      };

      const taFilterAndSortSessions = (baseSessions, state) => {
        if (!Array.isArray(baseSessions) || baseSessions.length === 0) return [];
        const metric = state?.metric || 'weighted';
        const searchKw = String(state?.search || '').trim().toLowerCase();
        const onlyLow = Boolean(state?.onlyLowCache);
        const sortBy = state?.sort || 'metric';
        const filtered =
          !onlyLow && !searchKw
            ? baseSessions.slice()
            : baseSessions.filter((s) => {
                if (onlyLow && !s.lowCacheWarning) return false;
                if (searchKw && !s._searchHay.includes(searchKw)) return false;
                return true;
              });
        return filtered.sort((a, b) => {
          if (sortBy === 'lowCache') return (a.cacheRate ?? 1) - (b.cacheRate ?? 1);
          if (sortBy === 'recent') return (b.lastTs || 0) - (a.lastTs || 0);
          if (sortBy === 'total' || sortBy === 'weighted' || sortBy === 'inTok' || sortBy === 'outTok' || sortBy === 'calls') {
            return b[sortBy] - a[sortBy];
          }
          return taGetMetricVal(b, metric) - taGetMetricVal(a, metric);
        });
      };

      const taPricingMemo = new Map();
      const taUserPricingEntries = (() => {
        const raw = boot.tokenPricing;
        if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return [];
        const out = [];
        for (const [k, v] of Object.entries(raw)) {
          const keyNorm = String(k || '').trim().toLowerCase();
          if (!keyNorm || !v) continue;
          const inR = Number(Array.isArray(v) ? v[0] : v.in ?? v.input);
          const cacheR = Number(Array.isArray(v) ? v[1] : v.cache ?? v.cacheRead);
          const outR = Number(Array.isArray(v) ? v[2] : v.out ?? v.output);
          if (Number.isFinite(inR) && Number.isFinite(outR)) {
            out.push({
              keyNorm,
              rate: {
                in: Math.max(0, inR),
                cache: Number.isFinite(cacheR) ? Math.max(0, cacheR) : Math.max(0, inR * 0.1),
                out: Math.max(0, outR),
                approx: Boolean(v.approx),
                custom: true
              }
            });
          }
        }
        return out;
      })();

      function taResolveModelPricing(modelName, poolName) {
        const mRaw = String(modelName || '').trim();
        const pRaw = String(poolName || '').trim();
        const memoKey = `${mRaw}\t${pRaw}`;
        const hit = taPricingMemo.get(memoKey);
        if (hit) return hit;

        const s = mRaw.toLowerCase();
        for (const entry of taUserPricingEntries) {
          if (s === entry.keyNorm || s.includes(entry.keyNorm)) {
            taPricingMemo.set(memoKey, entry.rate);
            return entry.rate;
          }
        }

        let rate;
        if (s.includes('opus 5') || s.includes('opus-5')) {
          rate = { in: 4.0, cache: 0.2, out: 20.0, approx: false };
        } else if (s.includes('opus')) {
          rate = { in: 5.0, cache: 0.5, out: 25.0, approx: false };
        } else if (s.includes('sonnet 5') || s.includes('sonnet-5')) {
          rate = { in: 2.0, cache: 0.1, out: 10.0, approx: false };
        } else if (s.includes('sonnet')) {
          rate = { in: 3.0, cache: 0.3, out: 15.0, approx: false };
        } else if (s.includes('haiku 5') || s.includes('haiku-5')) {
          rate = { in: 0.1, cache: 0.01, out: 0.5, approx: false };
        } else if (s.includes('haiku')) {
          rate = { in: 1.0, cache: 0.1, out: 5.0, approx: false };
        } else if (s.includes('gpt-oss 120b') || s.includes('gpt-oss-120b')) {
          rate = { in: 0.15, cache: 0.04, out: 0.6, approx: false };
        } else if (s.includes('gpt-oss 20b') || s.includes('gpt-oss-20b') || s.includes('gpt-oss')) {
          rate = { in: 0.075, cache: 0.02, out: 0.3, approx: false };
        } else {
          // Gemini 4 published standard rates (USD per 1M tokens, effective 2026-12-01).
          const orchestrated = s.includes('orchestrator');
          if (s.includes('hydrogen')) {
            rate = { in: 1.5, cache: 0.075, out: 7.5, approx: orchestrated };
          } else if (s.includes('carbon') || s.includes('argon')) {
            rate = { in: 4.0, cache: 0.2, out: 20.0, approx: orchestrated };
          } else if (s.includes('neon')) {
            rate = { in: 3.0, cache: 0.15, out: 15.0, approx: orchestrated };
          } else if (s.includes('3.8 flash') || s.includes('3.8-flash')) {
            rate = { in: 0.75, cache: 0.075, out: 3.75, approx: false };
          } else if (s.includes('3.7 flash') || s.includes('3.7-flash') || s.includes('3.6 flash')) {
            rate = { in: 0.75, cache: 0.075, out: 3.75, approx: true };
          } else if (s.includes('flash lite') || s.includes('flash-lite')) {
            rate = { in: 0.3, cache: 0.03, out: 2.5, approx: false };
          } else if (s.includes('flash')) {
            rate = { in: 0.3, cache: 0.03, out: 2.5, approx: false };
          } else if (s.includes('2.5 pro') || s.includes('2.5-pro')) {
            rate = { in: 1.25, cache: 0.125, out: 10.0, approx: false };
          } else if (s.includes('3 pro') || s.includes('3.1 pro') || s.includes('3-pro') || s.includes('3.1-pro')) {
            rate = { in: 2.0, cache: 0.2, out: 12.0, approx: false };
          } else if (orchestrated || s.includes('gemini 4') || s.includes('gemini-4')) {
            rate = { in: 2.0, cache: 0.2, out: 12.0, approx: true };
          } else if (pRaw === 'Claude') {
            rate = { in: 2.0, cache: 0.1, out: 10.0, approx: true };
          } else {
            rate = { in: 2.0, cache: 0.2, out: 12.0, approx: true };
          }
        }
        taPricingMemo.set(memoKey, rate);
        return rate;
      }

      function taEstimateFactCost(f) {
        if (f && f._cost) return f._cost;
        const rate = taResolveModelPricing(f?.model, f?.pool);
        const inCostUsd = ((f?.inTok || 0) / 1e6) * rate.in;
        const cacheCostUsd = ((f?.cacheRead || 0) / 1e6) * rate.cache;
        const outCostUsd = ((f?.outTok || 0) / 1e6) * rate.out;
        const costObj = {
          inCostUsd,
          cacheCostUsd,
          outCostUsd,
          costUsd: inCostUsd + cacheCostUsd + outCostUsd,
          approx: Boolean(rate.approx)
        };
        if (f && typeof f === 'object') f._cost = costObj;
        return costObj;
      }

      function taFormatUsd(usd, { mode = 'cell' } = {}) {
        if (typeof usd !== 'number' || !Number.isFinite(usd) || usd <= 0) {
          return mode === 'cell' ? '$0' : '$0.00';
        }
        if (usd < 0.01) return '<$0.01';
        if (mode === 'exact') {
          return `$${usd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
        }
        if (mode === 'pill') {
          if (usd >= 10000) return `$${(usd / 1000).toFixed(1)}k`;
          if (usd >= 1000) return `$${Math.round(usd).toLocaleString('en-US')}`;
          if (usd >= 100) return `$${Math.round(usd)}`;
          if (usd >= 10) return `$${usd.toFixed(1)}`;
          return `$${usd.toFixed(2)}`;
        }
        if (usd >= 1000) return `$${(usd / 1000).toFixed(usd >= 10000 ? 1 : 2).replace(/\.0+$/, '')}k`;
        if (usd >= 100) return `$${Math.round(usd)}`;
        if (usd >= 10) return `$${usd.toFixed(1)}`;
        return `$${usd.toFixed(2)}`;
      }

      const taMakeEmptyTotals = () => ({
        calls: 0,
        inTok: 0,
        cacheRead: 0,
        outTok: 0,
        thinkTok: 0,
        respTok: 0,
        total: 0,
        weighted: 0,
        billable: 0,
        inCostUsd: 0,
        cacheCostUsd: 0,
        outCostUsd: 0,
        costUsd: 0,
        hasApproxCost: false
      });

      const taAddTotals = (acc, f) => {
        acc.calls += f.calls || 0;
        acc.inTok += f.inTok || 0;
        acc.cacheRead += f.cacheRead || 0;
        acc.outTok += f.outTok || 0;
        acc.thinkTok += f.thinkTok || 0;
        acc.respTok += f.respTok || 0;
        acc.total += f.total || 0;
        acc.weighted += f.weighted || 0;
        acc.billable += f.billable || 0;
        const c = f.costUsd !== undefined ? f : taEstimateFactCost(f);
        acc.inCostUsd += c.inCostUsd || 0;
        acc.cacheCostUsd += c.cacheCostUsd || 0;
        acc.outCostUsd += c.outCostUsd || 0;
        acc.costUsd += c.costUsd || 0;
        if (c.approx || c.hasApproxCost) acc.hasApproxCost = true;
      };

      const topKeyByScore = (scoreMap) => {
        let bestK = '';
        let bestV = -1;
        for (const [k, v] of scoreMap.entries()) {
          if (v > bestV) {
            bestV = v;
            bestK = k;
          }
        }
        return bestK;
      };

      function taBuildHeatmapGrid(dailyMap, { weeks = 26, nowSec, metric = 'weighted', rangeDays = 30, selectedDate = null, selectedDates = null, rangeBounds = undefined } = {}) {
        const selDateSet =
          selectedDates && typeof selectedDates.has === 'function' && typeof selectedDates.size === 'number'
            ? selectedDates
            : Array.isArray(selectedDates)
              ? new Set(selectedDates)
              : selectedDate
                ? new Set([selectedDate])
                : null;
        const effectiveSec = Math.max(Number(nowSec) || 0, Math.floor(Date.now() / 1000));
        const bounds = rangeBounds !== undefined ? rangeBounds : taCalcDateRangeBounds(rangeDays, effectiveSec);
        const end = new Date(effectiveSec * 1000);
        end.setHours(0, 0, 0, 0);
        const endWeekMonday = new Date(end.getTime() - ((end.getDay() + 6) % 7) * 86400000);
        const startMonday = new Date(endWeekMonday.getTime() - (weeks - 1) * 7 * 86400000);

        const gridDays = [];
        const weekCols = [];
        let curCol = [];
        for (let c = new Date(startMonday); c.getTime() <= end.getTime(); c = new Date(c.getTime() + 86400000)) {
          const date = `${c.getFullYear()}-${String(c.getMonth() + 1).padStart(2, '0')}-${String(c.getDate()).padStart(2, '0')}`;
          const dow = (c.getDay() + 6) % 7;
          if (dow === 0 && curCol.length > 0) {
            weekCols.push(curCol);
            curCol = [];
          }
          const rec = dailyMap.get(date);
          const dayObj = {
            date,
            month: c.getMonth() + 1,
            calls: rec?.calls || 0,
            inTok: rec?.inTok || 0,
            cacheRead: rec?.cacheRead || 0,
            outTok: rec?.outTok || 0,
            total: rec?.total || 0,
            weighted: rec?.weighted || 0,
            billable: rec?.billable || 0,
            costUsd: rec?.costUsd || 0,
            topProject: rec?.topProject || '',
            inRange: taIsDateInRange(date, rangeDays, effectiveSec, bounds),
            selected: Boolean(selDateSet && selDateSet.has(date)),
            level: 0
          };
          gridDays.push(dayObj);
          curCol.push(dayObj);
        }
        if (curCol.length > 0) {
          while (curCol.length < 7) curCol.push(null);
          weekCols.push(curCol);
        }

        const posVals = gridDays.map((d) => taGetMetricVal(d, metric)).filter((v) => v > 0).sort((a, b) => a - b);
        const q = (p) => (posVals.length ? posVals[Math.min(posVals.length - 1, Math.floor(posVals.length * p))] : 0);
        const [t1, t2, t3] = [q(0.25), q(0.55), q(0.82)];
        for (const d of gridDays) {
          const v = taGetMetricVal(d, metric);
          d.level = v <= 0 ? 0 : v <= t1 ? 1 : v <= t2 ? 2 : v <= t3 ? 3 : 4;
        }

        let streak = 0;
        for (let i = gridDays.length - 1; i >= 0 && gridDays[i].total > 0; i -= 1) streak += 1;
        return { weeks: weekCols, days: gridDays, last14: gridDays.slice(-14), streak };
      }

      function taGetFactStore(f, conv) {
        const st = f?.store || conv?.store || (conv?.source === 'cli' ? 'cli' : 'app');
        return st === 'cli' ? 'cli' : 'app';
      }

      function taComputeViewModel(payload, state) {
        const nowSec = Math.max(Number(payload?.nowSec) || 0, Math.floor(Date.now() / 1000));
        const facts = Array.isArray(payload?.facts) ? payload.facts : [];
        const conversations = payload?.conversations || {};
        const activeScope = state.scope === 'app' || state.scope === 'cli' ? state.scope : 'all';
        const selectedDatesSet =
          state.selectedDates &&
          typeof state.selectedDates.has === 'function' &&
          typeof state.selectedDates.size === 'number'
            ? state.selectedDates
            : Array.isArray(state.selectedDates)
              ? new Set(state.selectedDates)
              : state.selectedDate
                ? new Set([state.selectedDate])
                : null;
        const hasSelectedDates = Boolean(selectedDatesSet && selectedDatesSet.size > 0);
        const metric = state.metric || 'weighted';
        const rangeDays = Number(state.rangeDays || 30);
        const rangeBounds = taCalcDateRangeBounds(rangeDays, nowSec);

        const matchesFact = (f, opts = {}) => {
          if (!opts.ignoreScope && activeScope !== 'all') {
            if (taGetFactStore(f, conversations[f.cid]) !== activeScope) return false;
          }
          if (!opts.ignoreDate && hasSelectedDates) {
            if (!selectedDatesSet.has(f.date)) return false;
          } else if (!opts.ignoreRange && rangeBounds && (f.date < rangeBounds.minDate || f.date > rangeBounds.maxDate)) {
            return false;
          }
          if (!opts.ignoreProject && state.selectedProject !== 'ALL' && conversations[f.cid]?.projectKey !== state.selectedProject) {
            return false;
          }
          if (!opts.ignoreModel && state.selectedModel) {
            if ((state.modelGroup === 'pool' ? f.pool : f.model) !== state.selectedModel) return false;
          }
          if (!opts.ignoreScenario && state.selectedScenario && f.scenario !== state.selectedScenario) return false;
          return true;
        };

        const kpiTotals = taMakeEmptyTotals();
        const activeDates = new Map();
        const kpiRootIds = new Set();
        const kpiSubIds = new Set();
        const kpiProjKeys = new Set();
        const scopeProjKeys = new Set();
        const dailyMap = new Map();
        const dailyProjScores = new Map();
        const modelMap = new Map();
        const scenMap = new Map();
        const rootGroups = new Map();
        const projMap = new Map();

        for (const f of facts) {
          const c = conversations[f.cid];
          const mv = taGetMetricVal(f, metric);
          if (c?.projectKey && (activeScope === 'all' || taGetFactStore(f, c) === activeScope)) {
            scopeProjKeys.add(c.projectKey);
          }

          if (matchesFact(f)) {
            taAddTotals(kpiTotals, f);
            let ad = activeDates.get(f.date);
            if (!ad) {
              ad = { date: f.date, ...taMakeEmptyTotals() };
              activeDates.set(f.date, ad);
            }
            taAddTotals(ad, f);
            if (c) {
              const rootId = c.rootId && conversations[c.rootId] ? c.rootId : c.id;
              const rootInfo = conversations[rootId] || c;
              kpiRootIds.add(rootId);
              if (c.isSubagent) kpiSubIds.add(c.id);
              if (c.projectKey) kpiProjKeys.add(c.projectKey);
              let g = rootGroups.get(rootId);
              if (!g) {
                g = {
                  id: rootId,
                  title: rootInfo.title,
                  projectKey: rootInfo.projectKey,
                  projectName: rootInfo.projectName,
                  source: rootInfo.source,
                  lastTs: rootInfo.lastTs || 0,
                  isSideQuestionRoot: Boolean(rootInfo.isSideQuestion),
                  modelScores: new Map(),
                  scenarioScores: new Map(),
                  rolled: taMakeEmptyTotals(),
                  childrenMap: new Map()
                };
                rootGroups.set(rootId, g);
              }
              taAddTotals(g.rolled, f);
              if (f.cid === rootId) {
                g.modelScores.set(f.model, (g.modelScores.get(f.model) || 0) + mv);
                g.scenarioScores.set(f.scenario, (g.scenarioScores.get(f.scenario) || 0) + mv);
              } else {
                let ch = g.childrenMap.get(f.cid);
                if (!ch) {
                  const isSideQ = Boolean(c.isSideQuestion);
                  ch = {
                    id: f.cid,
                    title: c.title,
                    isSideQuestion: isSideQ,
                    agentName: isSideQ ? '/btw' : c.agentName || f.subagentType || 'subagent',
                    lastTs: c.lastTs || 0,
                    modelScores: new Map(),
                    ...taMakeEmptyTotals()
                  };
                  g.childrenMap.set(f.cid, ch);
                }
                taAddTotals(ch, f);
                ch.modelScores.set(f.model, (ch.modelScores.get(f.model) || 0) + mv);
                if (!g.modelScores.size) g.modelScores.set(f.model, mv);
                if (!g.scenarioScores.size) g.scenarioScores.set(f.scenario, mv);
              }
            }
          }

          if (matchesFact(f, { ignoreDate: true, ignoreRange: true })) {
            let dAcc = dailyMap.get(f.date);
            if (!dAcc) {
              dAcc = { date: f.date, ...taMakeEmptyTotals(), topProject: '' };
              dailyMap.set(f.date, dAcc);
              dailyProjScores.set(f.date, new Map());
            }
            taAddTotals(dAcc, f);
            if (c?.projectName) {
              const pm = dailyProjScores.get(f.date);
              pm.set(c.projectName, (pm.get(c.projectName) || 0) + mv);
            }
          }

          if (matchesFact(f, { ignoreModel: true })) {
            const mKey = state.modelGroup === 'pool' ? f.pool : f.model;
            let mAcc = modelMap.get(mKey);
            if (!mAcc) {
              mAcc = { key: mKey, pool: f.pool, ...taMakeEmptyTotals() };
              modelMap.set(mKey, mAcc);
            }
            taAddTotals(mAcc, f);
          }

          if (matchesFact(f, { ignoreScenario: true })) {
            let sAcc = scenMap.get(f.scenario);
            if (!sAcc) {
              sAcc = { key: f.scenario, ...taMakeEmptyTotals(), subAgents: new Set() };
              scenMap.set(f.scenario, sAcc);
            }
            taAddTotals(sAcc, f);
            if (f.subagentType) {
              const cSub = conversations[f.cid];
              const subLabel =
                f.subagentType === 'worker' && cSub && cSub.agentName ? cSub.agentName : f.subagentType;
              sAcc.subAgents.add(subLabel);
            }
          }

          if (c && matchesFact(f, { ignoreProject: true })) {
            let pAcc = projMap.get(c.projectKey);
            if (!pAcc) {
              pAcc = {
                key: c.projectKey,
                name: c.projectName,
                rootIds: new Set(),
                subIds: new Set(),
                modelScores: new Map(),
                ...taMakeEmptyTotals()
              };
              projMap.set(c.projectKey, pAcc);
            }
            taAddTotals(pAcc, f);
            pAcc.rootIds.add(c.rootId && conversations[c.rootId] ? c.rootId : c.id);
            if (c.isSubagent) pAcc.subIds.add(c.id);
            pAcc.modelScores.set(f.model, (pAcc.modelScores.get(f.model) || 0) + mv);
          }
        }

        for (const [dt, dAcc] of dailyMap.entries()) {
          dAcc.topProject = topKeyByScore(dailyProjScores.get(dt));
        }

        const activeDayList = [...activeDates.values()];
        const peakDay = activeDayList.reduce(
          (best, d) => (!best || taGetMetricVal(d, metric) > taGetMetricVal(best, metric) ? d : best),
          null
        );
        const heatmap = taBuildHeatmapGrid(dailyMap, {
          weeks: 26,
          nowSec,
          metric,
          rangeDays,
          selectedDates: selectedDatesSet,
          rangeBounds
        });
        const inRangeActive = heatmap.days.filter((d) => d.inRange && d.total > 0);
        const avgDaily =
          inRangeActive.length > 0
            ? inRangeActive.reduce((sum, d) => sum + taGetMetricVal(d, metric), 0) / inRangeActive.length
            : 0;

        const baseSessions = [...rootGroups.values()].map((g) => {
          const cacheRate = taCalcCacheRate(g.rolled);
          const primaryModel = topKeyByScore(g.modelScores);
          const children = [...g.childrenMap.values()]
            .map((ch) => ({ ...ch, primaryModel: topKeyByScore(ch.modelScores), cacheRate: taCalcCacheRate(ch) }))
            .sort((a, b) => taGetMetricVal(b, metric) - taGetMetricVal(a, metric));
          let subagentChildCount = 0;
          let btwChildCount = 0;
          for (const ch of children) {
            if (ch.isSideQuestion) btwChildCount += 1;
            else subagentChildCount += 1;
          }
          const displayTitle =
            g.isSideQuestionRoot && !String(g.title || '').startsWith('[/btw]')
              ? `[/btw] ${g.title}`
              : g.title;
          const _searchHay = `${displayTitle} ${g.projectName} ${g.id} ${primaryModel} ${children.map((c) => `${c.title} ${c.agentName} ${c.id} ${c.primaryModel}`).join(' ')}`.toLowerCase();
          return {
            id: g.id,
            title: displayTitle,
            projectKey: g.projectKey,
            projectName: g.projectName,
            source: g.source,
            lastTs: g.lastTs,
            primaryModel,
            primaryScenario: topKeyByScore(g.scenarioScores) || 'internal',
            ...g.rolled,
            cacheRate,
            lowCacheWarning: cacheRate !== null && cacheRate < 0.8 && g.rolled.inTok >= 200000,
            subagentChildCount,
            btwChildCount,
            children,
            _searchHay
          };
        });
        const sessions = taFilterAndSortSessions(baseSessions, state);

        const scopeProjects =
          activeScope === 'all'
            ? Array.isArray(payload?.projects)
              ? payload.projects
              : []
            : (Array.isArray(payload?.projects) ? payload.projects : []).filter((p) => scopeProjKeys.has(p.key));

        return {
          kpi: {
            ...kpiTotals,
            cacheRate: taCalcCacheRate(kpiTotals),
            activeDays: activeDayList.length,
            windowDays: hasSelectedDates ? selectedDatesSet.size : rangeDays >= 365 ? Math.max(1, activeDayList.length) : rangeDays,
            peakDay,
            mainSessions: kpiRootIds.size,
            subagentCount: kpiSubIds.size,
            projectCount: kpiProjKeys.size
          },
          heatmap,
          avgDaily,
          scopeProjects,
          models: [...modelMap.values()]
            .map((m) => ({ ...m, cacheRate: taCalcCacheRate(m) }))
            .sort((a, b) => taGetMetricVal(b, metric) - taGetMetricVal(a, metric)),
          scenarios: [...scenMap.values()]
            .map((s) => ({ ...s, subAgents: [...s.subAgents].sort() }))
            .sort((a, b) => taGetMetricVal(b, metric) - taGetMetricVal(a, metric)),
          baseSessions,
          sessions,
          projectsSummary: [...projMap.values()]
            .map((p) => ({
              ...p,
              sessionsCount: p.rootIds.size,
              subagentCount: p.subIds.size,
              topModel: topKeyByScore(p.modelScores),
              cacheRate: taCalcCacheRate(p)
            }))
            .sort((a, b) => taGetMetricVal(b, metric) - taGetMetricVal(a, metric))
        };
      }

      const uiState = {
        scope: 'all',
        metric: 'weighted',
        rangeDays: 30,
        dailyMode: 'heatmap',
        modelGroup: 'model',
        explorerMode: 'sessions',
        selectedDates: new Set(),
        selectedProject: 'ALL',
        selectedModel: null,
        selectedScenario: null,
        search: '',
        sort: 'metric',
        onlyLowCache: false,
        expandedIds: new Set()
      };
      const dataState = { loading: false, error: null, fetchedAt: 0, lastMetricsSig: '', modalClosedSinceFetch: false, payload: null };
      const hmDayByDate = new Map();
      const pendingRequests = new Map();
      let reqSeq = 0;
      let pendingOpenTokenTab = false;
      let pendingOpenTimer = null;
      let searchDebounceTimer = null;
      let cachedBaseVm = { key: '', payloadRef: null, vm: null };
      let tabActive = false;
      let syncRaf = null;
      let disposed = false;
      let hmTooltipVisible = false;
      let hmGlobalListenersBound = false;
      let activeHmCell = null;

      function getOrComputeViewModel() {
        if (!dataState.payload) return null;
        const minuteBucket = Math.floor(Date.now() / 60000);
        const datesKey = [...uiState.selectedDates].sort().join(',');
        const key = `${minuteBucket}|${uiState.scope || 'all'}|${uiState.metric}|${uiState.rangeDays}|${datesKey}|${uiState.selectedProject || 'ALL'}|${uiState.modelGroup || 'model'}|${uiState.selectedModel || ''}|${uiState.selectedScenario || ''}`;
        if (cachedBaseVm.payloadRef === dataState.payload && cachedBaseVm.key === key && cachedBaseVm.vm) {
          return {
            ...cachedBaseVm.vm,
            sessions: taFilterAndSortSessions(cachedBaseVm.vm.baseSessions, uiState)
          };
        }
        const vm = taComputeViewModel(dataState.payload, uiState);
        cachedBaseVm = { key, payloadRef: dataState.payload, vm };
        return vm;
      }

      const fmtLastActive = (tsSec) => {
        if (!tsSec) return '--';
        const en = isUiEnglish();
        const d = new Date(tsSec * 1000);
        const now = new Date();
        const pad2 = (n) => String(n).padStart(2, '0');
        const hm = `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
        if (d.toDateString() === now.toDateString()) return en ? `Today ${hm}` : `今天 ${hm}`;
        if (d.toDateString() === new Date(now.getTime() - 86400000).toDateString()) return en ? `Yesterday ${hm}` : `昨天 ${hm}`;
        return `${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${hm}`;
      };

      window.__ag_on_token_analytics = (reqId, res) => {
        const entry = pendingRequests.get(String(reqId || ''));
        if (!entry) return;
        pendingRequests.delete(String(reqId || ''));
        clearTimeout(entry.timer);
        if (res && res.ok && res.data) entry.resolve(res.data);
        else entry.reject(new Error(res?.error || (isUiEnglish() ? 'Failed to fetch local Token Analytics' : '本地 Token 统计数据获取失败')));
      };

      async function fetchTokenAnalytics(force = false) {
        if (disposed) return;
        const now = Date.now();
        const curMetricsSig = String(window.__ag_last_metrics?.sig || '');
        const sigChanged = Boolean(curMetricsSig && curMetricsSig !== dataState.lastMetricsSig);
        const reopenedStale = Boolean(dataState.modalClosedSinceFetch && now - dataState.fetchedAt > 3000);
        if (!force && !sigChanged && !reopenedStale && dataState.payload && now - dataState.fetchedAt < CACHE_TTL_MS) return;
        if (typeof window.__agRequestTokenAnalytics !== 'function') {
          dataState.error = isUiEnglish()
            ? 'Local SQLite Token Analytics is disabled (requires Node.js >= 22.13 and modules.tokenAnalytics)'
            : '当前环境未启用本地 SQLite Token 统计（需 Node.js >= 22.13 且启用 modules.tokenAnalytics）';
          dataState.loading = false;
          renderPanel();
          return;
        }
        if (dataState.loading && !force) return;
        dataState.loading = true;
        dataState.error = null;
        if (dataState.payload) {
          const refreshBtn = document.getElementById(PANEL_ID)?.querySelector('#ag-ta-refresh-btn');
          if (refreshBtn) {
            refreshBtn.textContent = isUiEnglish() ? 'Refreshing…' : '刷新中…';
            refreshBtn.disabled = true;
          }
        } else {
          renderPanel();
        }
        const reqId = `ta-${Date.now()}-${++reqSeq}`;
        try {
          const data = await new Promise((resolve, reject) => {
            const timer = setTimeout(() => {
              pendingRequests.delete(reqId);
              reject(new Error(isUiEnglish() ? 'Timed out reading local SQLite stats (25s)' : '读取本地 SQLite 统计超时 (25s)'));
            }, REQUEST_TIMEOUT_MS);
            pendingRequests.set(reqId, { resolve, reject, timer });
            try {
              window.__agRequestTokenAnalytics(JSON.stringify({ reqId, maxDays: 365, force, scope: 'all', dates: [] }));
            } catch (err) {
              clearTimeout(timer);
              pendingRequests.delete(reqId);
              reject(err);
            }
          });
          if (disposed) return;
          dataState.payload = data;
          const sc = data?.stats?.storeCounts;
          const hasCli = Boolean(data?.stats?.hasCliStore || (sc && sc.cli > 0));
          if (!hasCli && uiState.scope !== 'all') {
            uiState.scope = 'all';
          }
          cachedBaseVm = { key: '', payloadRef: null, vm: null };
          dataState.fetchedAt = Date.now();
          dataState.lastMetricsSig = String(window.__ag_last_metrics?.sig || '');
          dataState.modalClosedSinceFetch = false;
        } catch (err) {
          if (!disposed) dataState.error = String(err?.message || err || (isUiEnglish() ? 'Failed to fetch Token Analytics' : '获取 Token 统计失败'));
        } finally {
          if (!disposed) {
            dataState.loading = false;
            renderPanel();
          }
        }
      }

      function isModalContainerClosed(container) {
        if (!container || !container.isConnected) return true;
        if (
          container.hasAttribute('data-closed') ||
          container.hasAttribute('data-ending-style') ||
          container.hasAttribute('inert') ||
          container.hasAttribute('hidden') ||
          container.getAttribute('aria-hidden') === 'true' ||
          container.classList.contains('animate-modalScaleOut')
        ) {
          return true;
        }
        const backdrop = container.closest('.settings-modal-backdrop');
        if (
          backdrop &&
          (backdrop.hasAttribute('data-closed') ||
            backdrop.hasAttribute('data-ending-style') ||
            backdrop.hasAttribute('inert') ||
            backdrop.hasAttribute('hidden') ||
            backdrop.getAttribute('aria-hidden') === 'true' ||
            backdrop.classList.contains('animate-modalFadeOut'))
        ) {
          return true;
        }
        return false;
      }

      function findMobileSettingsDrawer(el) {
        const drawer = el?.closest?.('.surface-opaque.absolute.bg-sidebar');
        return drawer && drawer.querySelector('[data-testid="settings-sidebar"]') ? drawer : null;
      }

      function closeMobileSettingsDrawerDeferred(drawer) {
        if (!drawer) return;
        queueMicrotask(() => {
          if (drawer.isConnected) {
            drawer.firstElementChild?.querySelector('button')?.click();
          }
        });
      }

      function findActiveSettingsModal() {
        for (const container of document.querySelectorAll('.settings-modal-container')) {
          if (isModalContainerClosed(container)) continue;
          const r = container.getBoundingClientRect();
          if (r.width > 200 && r.height > 200) return container;
        }
        return null;
      }

      function findNavMountTarget(modal) {
        const sidebar = modal.querySelector('[data-testid="settings-sidebar"]');
        if (!sidebar) return null;
        const anchorBtn = sidebar.querySelector(
          '[data-testid="settings-nav-item-Models"], [data-testid="settings-nav-item-General"], [data-testid="settings-nav-item-Appearance"]'
        );
        const wrap = anchorBtn?.closest('.group\\/nav-item') || anchorBtn;
        if (wrap && wrap.parentElement) return { sidebar, container: wrap.parentElement };
        const scrollBody = sidebar.querySelector('.overflow-y-auto');
        if (scrollBody) return { sidebar, container: scrollBody };
        return null;
      }

      function findRightContentMountTarget(modal, sidebar) {
        const taggedScroll = modal.querySelector('[data-testid="settings-main-scroller"]');
        if (
          taggedScroll &&
          !sidebar?.contains(taggedScroll) &&
          !taggedScroll.closest('[data-ag-token-ui]') &&
          taggedScroll.parentElement
        ) {
          return { nativeScroll: taggedScroll, hostParent: taggedScroll.parentElement };
        }
        const scrollEls = [...modal.querySelectorAll('div.overflow-auto')];
        const nativeScroll = scrollEls.find((el) => !sidebar?.contains(el) && !el.closest('[data-ag-token-ui]'));
        if (!nativeScroll || !nativeScroll.parentElement) return null;
        return { nativeScroll, hostParent: nativeScroll.parentElement };
      }

      function ensureHmTooltip() {
        let tip = document.getElementById(HM_TOOLTIP_ID);
        if (!tip && document.body) {
          tip = document.createElement('div');
          tip.id = HM_TOOLTIP_ID;
          tip.setAttribute('data-ag-token-ui', '1');
          document.body.appendChild(tip);
        }
        return tip;
      }

      const CURSOR_TIP_ID = 'ag-ta-cursor-tip';
      let cursorTipVisible = false;
      let activeCursorAnchor = null;
      let cursorTipW = 240;
      let cursorTipH = 90;
      let lastCursorX = 0;
      let lastCursorY = 0;

      function ensureCursorTip() {
        let tip = document.getElementById(CURSOR_TIP_ID);
        if (!tip && document.body) {
          tip = document.createElement('div');
          tip.id = CURSOR_TIP_ID;
          tip.setAttribute('data-ag-token-ui', '1');
          document.body.appendChild(tip);
        }
        return tip;
      }

      function placeCursorTip(cx, cy) {
        if (Number.isFinite(cx) && Number.isFinite(cy)) {
          lastCursorX = cx;
          lastCursorY = cy;
        }
        const tip = document.getElementById(CURSOR_TIP_ID);
        if (!tip || !cursorTipVisible) return;
        const pad = 8;
        let x = lastCursorX + 14;
        let y = lastCursorY + 16;
        if (x + cursorTipW + pad > window.innerWidth) {
          x = Math.max(pad, lastCursorX - cursorTipW - 10);
        }
        if (y + cursorTipH + pad > window.innerHeight) {
          y = Math.max(pad, lastCursorY - cursorTipH - 10);
        }
        tip.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`;
      }

      function hideCursorTip() {
        if (!cursorTipVisible && !activeCursorAnchor) return;
        cursorTipVisible = false;
        activeCursorAnchor = null;
        const tip = document.getElementById(CURSOR_TIP_ID);
        if (tip && tip.style.display !== 'none') {
          tip.style.display = 'none';
        }
        if (!hmTooltipVisible) unbindHmGlobalListeners();
      }

      const onGlobalDismiss = () => {
        if (hmTooltipVisible) hideHmTooltip();
        if (cursorTipVisible) hideCursorTip();
      };
      const onGlobalPointerMove = (ev) => {
        if (Number.isFinite(ev.clientX) && Number.isFinite(ev.clientY)) {
          lastCursorX = ev.clientX;
          lastCursorY = ev.clientY;
        }
        const t = ev.target instanceof Element ? ev.target : null;
        if (cursorTipVisible) {
          if (!tabActive || !activeCursorAnchor || !activeCursorAnchor.isConnected || !t) {
            hideCursorTip();
          } else {
            const richAnchor = t.closest('[data-ag-tip-kind]');
            if (!richAnchor) {
              hideCursorTip();
            } else if (richAnchor !== activeCursorAnchor) {
              showPanelRichTooltip(richAnchor, ev.clientX, ev.clientY);
            } else {
              placeCursorTip(ev.clientX, ev.clientY);
            }
          }
        }
        if (hmTooltipVisible) {
          if (!tabActive || !activeHmCell || !activeHmCell.isConnected || !t || !t.closest('.ag-ta-hm-cell')) {
            hideHmTooltip();
          }
        }
      };
      const onGlobalKeyDown = (ev) => {
        if (ev.key === 'Escape') {
          if (hmTooltipVisible) hideHmTooltip();
          if (cursorTipVisible) hideCursorTip();
        }
      };
      function bindHmGlobalListeners() {
        if (hmGlobalListenersBound || disposed) return;
        hmGlobalListenersBound = true;
        window.addEventListener('scroll', onGlobalDismiss, { capture: true, passive: true });
        window.addEventListener('wheel', onGlobalDismiss, { capture: true, passive: true });
        window.addEventListener('resize', onGlobalDismiss, { passive: true });
        window.addEventListener('blur', onGlobalDismiss);
        document.addEventListener('pointermove', onGlobalPointerMove, { passive: true });
        document.addEventListener('mousemove', onGlobalPointerMove, { passive: true });
        document.addEventListener('keydown', onGlobalKeyDown, true);
      }
      function unbindHmGlobalListeners() {
        if (!hmGlobalListenersBound) return;
        hmGlobalListenersBound = false;
        window.removeEventListener('scroll', onGlobalDismiss, true);
        window.removeEventListener('wheel', onGlobalDismiss, true);
        window.removeEventListener('resize', onGlobalDismiss);
        window.removeEventListener('blur', onGlobalDismiss);
        document.removeEventListener('pointermove', onGlobalPointerMove);
        document.removeEventListener('mousemove', onGlobalPointerMove);
        document.removeEventListener('keydown', onGlobalKeyDown, true);
      }
      function hideHmTooltip() {
        hmTooltipVisible = false;
        activeHmCell = null;
        if (cursorTipVisible) {
          cursorTipVisible = false;
          activeCursorAnchor = null;
          const cTip = document.getElementById(CURSOR_TIP_ID);
          if (cTip && cTip.style.display !== 'none') cTip.style.display = 'none';
        }
        unbindHmGlobalListeners();
        const tip = document.getElementById(HM_TOOLTIP_ID);
        if (tip && tip.getAttribute('data-visible') !== '0') tip.setAttribute('data-visible', '0');
      }
      function positionHmTooltip(tip, cell) {
        if (!tip || !cell || !cell.isConnected) return hideHmTooltip();
        const rect = cell.getBoundingClientRect();
        if (rect.width === 0 && rect.height === 0) return hideHmTooltip();
        tip.style.left = '0px';
        tip.style.top = '0px';
        const tipRect = tip.getBoundingClientRect();
        const tw = tipRect.width || 235;
        const th = tipRect.height || 120;
        const x = Math.max(8, Math.min(window.innerWidth - tw - 8, rect.left + rect.width / 2 - tw / 2));
        let y = rect.top - th - 8;
        if (y < 8) y = Math.min(window.innerHeight - th - 8, rect.bottom + 8);
        tip.style.left = `${Math.round(x)}px`;
        tip.style.top = `${Math.round(y)}px`;
      }

      function formatCursorCostText(obj, { en = false, headerTitle = '', modelName = '', poolName = '', isModelRow = false } = {}) {
        const exactTotal = taFormatUsd(obj?.costUsd || 0, { mode: 'exact' });
        const exactIn = taFormatUsd(obj?.inCostUsd || 0, { mode: 'exact' });
        const exactCache = taFormatUsd(obj?.cacheCostUsd || 0, { mode: 'exact' });
        const exactOut = taFormatUsd(obj?.outCostUsd || 0, { mode: 'exact' });
        const rate = isModelRow ? taResolveModelPricing(modelName, poolName) : null;
        const hdr = headerTitle || (en ? 'Est. Public API Cost' : '参考官方 API 估价');
        let note = '';
        if (rate?.custom) {
          note = en
            ? 'Custom tokenPricing override active (reference only).'
            : '已应用 user/config.json 自定义单价（仅供参考）';
        } else if (obj?.hasApproxCost) {
          note = en
            ? 'Internal codenames use equivalent Pro/Flash public rates. Reference only.'
            : '内部代号模型按同档旗舰/Flash公开费率近似折算；订阅制无需按量付费，仅供参考';
        } else {
          note = en
            ? 'Offline estimate from standard public API rates. Reference only.'
            : '按官方公开 API 标准单价离线被动折算；订阅制无需按量付费，仅供参考';
        }
        const lines = [
          `${hdr}：≈ ${exactTotal}`,
          `${en ? 'Uncached In' : '新输入'} (${taFormatCompact(obj?.inTok || 0)})：${exactIn}`,
          `${en ? 'Cache Read' : '缓存读取'} (${taFormatCompact(obj?.cacheRead || 0)})：${exactCache}`,
          `${en ? 'Output (+Think)' : '输出含思考'} (${taFormatCompact(obj?.outTok || 0)})：${exactOut}`
        ];
        if (rate) {
          lines.push(`${en ? 'Rate ($/1M)' : '单价 ($/百万)'}：$${rate.in} / $${rate.cache} / $${rate.out}`);
        }
        lines.push(note);
        return lines.join('\n');
      }

      function showPanelRichTooltip(anchor, clientX, clientY) {
        if (!anchor || !anchor.isConnected || !tabActive) return;
        const kind = anchor.getAttribute('data-ag-tip-kind') || '';
        if (!kind) return;
        const tip = ensureCursorTip();
        if (!tip) return;
        if (hmTooltipVisible) {
          hmTooltipVisible = false;
          activeHmCell = null;
          const hmTip = document.getElementById(HM_TOOLTIP_ID);
          if (hmTip && hmTip.getAttribute('data-visible') !== '0') hmTip.setAttribute('data-visible', '0');
        }
        const en = isUiEnglish();
        let text = '';
        if (kind === 'kpi-cost') {
          const vm = getOrComputeViewModel();
          if (!vm?.kpi) return;
          text = formatCursorCostText(vm.kpi, { en });
        } else if (kind === 'model-cost') {
          const key = anchor.getAttribute('data-ag-tip-key') || '';
          const vm = getOrComputeViewModel();
          const m = vm?.models?.find((x) => x.key === key);
          if (!m) return;
          const isModelGroup = uiState.modelGroup === 'model';
          const dispName = !isModelGroup && m.key === 'Claude' ? 'Claude & GPT' : m.key;
          text = formatCursorCostText(m, {
            en,
            headerTitle: dispName,
            modelName: m.key,
            poolName: m.pool,
            isModelRow: isModelGroup
          });
        } else if (kind === 'metric') {
          const mKey = anchor.getAttribute('data-metric') || 'weighted';
          const metaMap = en
            ? {
                weighted: ['Equiv. Cost (Default)', 'Uncached In × 1 + Cache Read × 0.1 + Output (+Think) × 6', 'Weights cache savings (0.1×) and expensive generation (6×) to reflect true compute pressure.'],
                total: ['Total Tokens', 'Uncached In + Cache Read + Output (+Think)', 'Gross token throughput processed across all turns including cached context.'],
                billable: ['Net New Usage', 'Uncached In + Output (+Think)', 'Excludes reused prompt cache hits, showing strictly newly sent & generated tokens.'],
                calls: ['API Calls', 'Total LLM inference requests', 'Includes multi-step tool loops and background subagent turns.']
              }
            : {
                weighted: ['等效成本（默认主指标）', '新输入 × 1 + 缓存读取 × 0.1 + 输出(含思考) × 6', '综合折算缓存省钱（0.1倍）与生成昂贵（6倍），最贴近真实额度压力。'],
                total: ['总 Token 数', '新输入 + 缓存读取 + 输出(含思考)', '模型单轮吞吐的全部上下文与回复账面总字数（含历史缓存重读）。'],
                billable: ['净增消耗', '新输入 + 输出(含思考)', '剔除缓存命中复用后，真正新喂给模型与新生成的内容净增量。'],
                calls: ['调用次数', '大模型实际推理请求轮数', '每次工具调用往返或子 Agent 思考均计为独立推理调用。']
              };
          const [tHdr, tFormula, tDesc] = metaMap[mKey] || metaMap.weighted;
          text = `${tHdr}\n${tFormula}\n${tDesc}`;
        } else {
          return;
        }
        if (tip.textContent !== text) {
          tip.textContent = text;
        }
        activeCursorAnchor = anchor;
        cursorTipVisible = true;
        if (tip.style.display !== 'block') {
          tip.style.display = 'block';
        }
        cursorTipW = tip.offsetWidth || 240;
        cursorTipH = tip.offsetHeight || 90;
        bindHmGlobalListeners();
        if (!Number.isFinite(clientX) && lastCursorX === 0 && lastCursorY === 0) {
          const r = anchor.getBoundingClientRect();
          placeCursorTip(r.left + r.width / 2, r.bottom);
        } else {
          placeCursorTip(clientX, clientY);
        }
      }

      function showHmTooltipForCell(cell) {
        if (!cell || !cell.isConnected || !tabActive) return;
        const d = hmDayByDate.get(cell.getAttribute('data-hm-date') || '');
        const tip = d ? ensureHmTooltip() : null;
        if (!d || !tip) return;
        const en = isUiEnglish();
        const cRate = taCalcCacheRate(d);
        const cRateStr = cRate !== null ? `${(cRate * 100).toFixed(1)}%` : '--';
        tip.innerHTML =
          `<div class="ag-ta-tt-hdr ag-ta-num-font"><span>${esc(d.date)}</span><span style="color:var(--ag-ta-primary);">${esc(taFormatMetricVal(d, uiState.metric))}</span></div>` +
          (d.calls > 0
            ? `<div class="ag-ta-tt-row"><span>${en ? 'Equiv. Cost' : '等效成本'}</span><strong class="ag-ta-num-font">${taFormatCompact(d.weighted)}</strong></div>` +
              `<div class="ag-ta-tt-row"><span>${en ? 'Total Tokens' : '总 Token 数'}</span><strong class="ag-ta-num-font">${taFormatCompact(d.total)}</strong></div>` +
              `<div class="ag-ta-tt-row"><span>${en ? 'Est. API Cost' : '参考 API 估价'}</span><strong class="ag-ta-num-font" style="color:var(--ag-ta-primary);">≈ ${taFormatUsd(d.costUsd || 0, { mode: 'pill' })}</strong></div>` +
              `<div class="ag-ta-tt-row"><span>${en ? 'In / Cache / Out' : '新入 / 缓读 / 出'}</span><strong class="ag-ta-num-font">${taFormatCompact(d.inTok)} / ${taFormatCompact(d.cacheRead)} / ${taFormatCompact(d.outTok)}</strong></div>` +
              `<div class="ag-ta-tt-row"><span>${en ? 'Calls / Cache Hit' : '调用 / 缓存命中'}</span><strong class="ag-ta-num-font">${en ? `${d.calls} calls` : `${d.calls} 次`} · ${cRateStr}</strong></div>` +
              (d.topProject
                ? `<div class="ag-ta-tt-row" style="margin-top:4px;padding-top:4px;border-top:1px solid var(--ag-ta-border);"><span>${en ? 'Top Project' : '主力项目'}</span><strong>${esc(d.topProject)}</strong></div>`
                : '')
            : `<div style="color:var(--ag-ta-muted);">${en ? 'No local calls recorded on this date' : '当日无本地调用记录'}</div>`);
        activeHmCell = cell;
        hmTooltipVisible = true;
        bindHmGlobalListeners();
        tip.setAttribute('data-visible', '1');
        positionHmTooltip(tip, cell);
      }

      function ensurePanelSkeleton(panel) {
        const en = isUiEnglish();
        const wantLang = en ? 'en' : 'zh';
        if (panel.dataset.agSkeletonReady === '1' && panel.dataset.agSkeletonLang === wantLang) return;
        panel.dataset.agSkeletonReady = '1';
        panel.dataset.agSkeletonLang = wantLang;
        panel.innerHTML = `
      <div class="ag-ta-wrap">
        <div class="ag-ta-hdr">
          <div>
            <div class="ag-ta-title-row">
              <h1 class="ag-ta-h1">${en ? 'Token Analytics' : 'Token 消耗分析'}</h1>
              <span id="ag-ta-header-badge" class="ag-ta-pill-meta ag-ta-num-font">${en ? 'Pending' : '待同步'}</span>
            </div>
            <p class="ag-ta-sub" title="${
              en
                ? 'Read-only scan of local ~/.gemini/antigravity/conversations/*.db, ~/.gemini/antigravity-cli/conversations/*.db &amp; conversation_summaries.db with zero external network requests'
                : '数据源：只读扫描本机 ~/.gemini/antigravity/conversations/*.db、~/.gemini/antigravity-cli/conversations/*.db 与 conversation_summaries.db，零外部网络请求'
            }">${
              en
                ? 'No active official API queries — passively computed offline from local databases to minimize account risk'
                : '不主动查询官方接口，仅识别本地数据库进行离线被动计算，降低违规风险'
            }</p>
          </div>
          <div class="ag-ta-controls">
            <div class="ag-ta-scope-group" id="ag-ta-scope-sw" hidden>
              <button type="button" class="ag-ta-scope-btn active" data-scope="all">${en ? 'All' : '全部'}</button>
              <button type="button" class="ag-ta-scope-btn" data-scope="app">App</button>
              <button type="button" class="ag-ta-scope-btn" data-scope="cli">CLI</button>
            </div>
            <div class="ag-ta-seg" id="ag-ta-metric-sw">
              <button type="button" class="ag-ta-seg-btn active" data-metric="weighted" data-ag-tip-kind="metric">${en ? 'Equiv. Cost' : '等效成本'}</button>
              <button type="button" class="ag-ta-seg-btn" data-metric="total" data-ag-tip-kind="metric">${en ? 'Total Tokens' : '总 Token 数'}</button>
              <button type="button" class="ag-ta-seg-btn" data-metric="billable" data-ag-tip-kind="metric">${en ? 'Net New' : '净增消耗'}</button>
              <button type="button" class="ag-ta-seg-btn" data-metric="calls" data-ag-tip-kind="metric">${en ? 'Calls' : '调用次数'}</button>
            </div>
            <div class="ag-ta-seg" id="ag-ta-range-sw">
              <button type="button" class="ag-ta-seg-btn" data-range="1">${en ? 'Today' : '今日'}</button>
              <button type="button" class="ag-ta-seg-btn" data-range="7">${en ? '7d' : '7天'}</button>
              <button type="button" class="ag-ta-seg-btn active" data-range="30">${en ? '30d' : '30天'}</button>
              <button type="button" class="ag-ta-seg-btn" data-range="90">${en ? '90d' : '90天'}</button>
              <button type="button" class="ag-ta-seg-btn" data-range="365">${en ? 'All' : '全部'}</button>
            </div>
            <button type="button" id="ag-ta-refresh-btn" class="ag-ta-refresh" title="${
              en ? 'Click for incremental refresh; Shift+Click to bypass disk cache and recompute' : '点击增量刷新；按住 Shift 点击强制忽略磁盘缓存全量重算'
            }">${en ? 'Refresh' : '刷新'}</button>
          </div>
        </div>
        <div id="ag-ta-filters-bar" class="ag-ta-filters-bar" data-active="0">
          <span class="ag-ta-filters-lbl">${en ? 'Active Filters:' : '当前联动筛选：'}</span>
          <div id="ag-ta-filter-pills" class="ag-ta-filter-pills">
            <span class="ag-ta-filter-placeholder">${
              en ? 'No active filters (click any date, model, scenario, or project below to cross-filter)' : '暂无筛选条件（点击下方日期、模型、场景或项目即可联动过滤）'
            }</span>
          </div>
          <button type="button" id="ag-ta-clear-filters" class="ag-ta-clear-btn" disabled tabindex="-1">${en ? 'Clear All' : '清除全部'}</button>
        </div>
        <div id="ag-ta-status-banner" class="ag-ta-banner" hidden></div>
        <div id="ag-ta-kpi-grid" class="ag-ta-kpis"></div>
        <section class="ag-ta-card">
          <div class="ag-ta-card-head">
            <div>
              <h2 class="ag-ta-card-h2">${en ? 'Daily Activity' : '按日消耗记录'}</h2>
              <p class="ag-ta-card-desc">${
                en
                  ? 'Hover to inspect daily breakdown; click one or more days to union-filter models, scenarios, and sessions'
                  : '悬停查看单日详情，点击一个或多个日期可合并联动筛选下方模型、场景与会话'
              }</p>
            </div>
            <div class="ag-ta-controls">
              <div class="ag-ta-seg" id="ag-ta-daily-sw">
                <button type="button" class="ag-ta-seg-btn active" data-dmode="heatmap">${en ? 'Heatmap' : '贡献网格'}</button>
                <button type="button" class="ag-ta-seg-btn" data-dmode="bars">${en ? '14d Trend' : '近14日趋势'}</button>
              </div>
              <div id="ag-ta-hm-legend" class="ag-ta-hm-legend" data-hidden="0">
                <span>${en ? 'Less' : '少'}</span><span class="ag-ta-hm-sw" data-lvl="0"></span><span class="ag-ta-hm-sw" data-lvl="1"></span><span class="ag-ta-hm-sw" data-lvl="2"></span><span class="ag-ta-hm-sw" data-lvl="3"></span><span class="ag-ta-hm-sw" data-lvl="4"></span><span>${en ? 'More' : '多'}</span>
              </div>
            </div>
          </div>
          <div class="ag-ta-daily-stage">
            <div id="ag-ta-hm-wrap" class="ag-ta-hm-scroll">
              <div class="ag-ta-hm-inner">
                <div id="ag-ta-hm-months" class="ag-ta-hm-months"></div>
                <div class="ag-ta-hm-body">
                  <div class="ag-ta-hm-days">${en ? '<span>Mon</span><span>Wed</span><span>Fri</span><span>Sun</span>' : '<span>一</span><span>三</span><span>五</span><span>日</span>'}</div>
                  <div id="ag-ta-hm-grid" class="ag-ta-hm-grid"></div>
                </div>
              </div>
            </div>
            <div id="ag-ta-bars-wrap" hidden>
              <div id="ag-ta-bars-chart" class="ag-ta-bars-chart"></div>
              <div class="ag-ta-legend" style="justify-content:flex-end;border-top:none;margin-top:4px;padding-top:4px;">
                <span class="ag-ta-legend-item"><span class="ag-ta-swatch ag-ta-seg-in"></span>${en ? 'Uncached In' : '新输入'}</span>
                <span class="ag-ta-legend-item"><span class="ag-ta-swatch ag-ta-seg-cache"></span>${en ? 'Cache Read' : '缓存读取'}</span>
                <span class="ag-ta-legend-item"><span class="ag-ta-swatch ag-ta-seg-out"></span>${en ? 'Output (incl. Think)' : '输出（含思考）'}</span>
              </div>
            </div>
          </div>
          <div id="ag-ta-daily-footer" class="ag-ta-foot"></div>
        </section>
        <section class="ag-ta-split">
          <div class="ag-ta-card ag-ta-card-col">
            <div class="ag-ta-card-head">
              <div><h2 class="ag-ta-card-h2">${en ? 'By Model' : '按模型统计'}</h2><p id="ag-ta-model-desc" class="ag-ta-card-desc">${
                en ? 'Calls / Cache Hit / Usage / Est. API $ / Share / Pool' : '调用次数/缓存命中/消耗量/参考API价/占比/配额池'
              }</p></div>
              <div class="ag-ta-seg" id="ag-ta-model-sw">
                <button type="button" class="ag-ta-seg-btn active" data-mg="model">${en ? 'Models' : '具体模型'}</button>
                <button type="button" class="ag-ta-seg-btn" data-mg="pool">${en ? 'Quota Pool' : '配额池'}</button>
              </div>
            </div>
            <div id="ag-ta-model-list" class="ag-ta-list ag-ta-list--model"></div>
            <div class="ag-ta-legend">
              <span class="ag-ta-legend-item"><span class="ag-ta-swatch ag-ta-seg-in"></span>${en ? 'Uncached In' : '新输入'}</span>
              <span class="ag-ta-legend-item"><span class="ag-ta-swatch ag-ta-seg-cache"></span>${en ? 'Cache Hit' : '缓存命中'}</span>
              <span class="ag-ta-legend-item"><span class="ag-ta-swatch ag-ta-seg-think"></span>${en ? 'Thinking' : '思考'}</span>
              <span class="ag-ta-legend-item"><span class="ag-ta-swatch ag-ta-seg-out"></span>${en ? 'Response' : '正文回复'}</span>
            </div>
          </div>
          <div class="ag-ta-card ag-ta-card-col">
            <div class="ag-ta-card-head">
              <div><h2 class="ag-ta-card-h2">${en ? 'By Scenario' : '按场景统计'}</h2><p class="ag-ta-card-desc">${
                en ? 'Tools / Subagents / Chat / Planning / Compaction' : '工具执行/子 Agent/对话/规划/压缩'
              }</p></div>
              <span class="ag-ta-seg ag-ta-seg--static" title="${
                en ? 'Derived from local persisted conversations/*.db; excludes unpersisted cloud background jobs' : '所有数字来自本机已落盘的 conversations/*.db，不含未落盘的云端后台任务'
              }"><span class="ag-ta-seg-chip">${en ? 'Local Trajectories' : '本地轨迹口径'}</span></span>
            </div>
            <div id="ag-ta-scenario-list" class="ag-ta-list ag-ta-list--scen"></div>
            <div class="ag-ta-foot"><span>${en ? 'Local persisted trajectories only; click any row to cross-filter' : '仅统计本地已落盘对话轨迹；点击场景行可联动筛选'}</span></div>
          </div>
        </section>
        <section class="ag-ta-card">
          <div class="ag-ta-card-head">
            <div><h2 class="ag-ta-card-h2">${en ? 'Sessions &amp; Projects' : '按会话与项目统计'}</h2><p class="ag-ta-card-desc">${
              en
                ? 'Case-merged projects with <span class="ag-ta-mono">/tmp</span> folding and expandable subagent trajectories'
                : '同名项目已合并大小写并折叠 <span class="ag-ta-mono">/tmp</span>，支持父会话展开子 Agent 轨迹'
            }</p></div>
            <div class="ag-ta-seg" id="ag-ta-explorer-sw">
              <button type="button" class="ag-ta-seg-btn active" data-emode="sessions">${en ? 'Sessions' : '会话明细'}</button>
              <button type="button" class="ag-ta-seg-btn" data-emode="projects">${en ? 'Projects' : '项目汇总'}</button>
            </div>
          </div>
          <div id="ag-ta-project-chips" class="ag-ta-chips"></div>
          <div class="ag-ta-toolbar">
            <div class="ag-ta-search-wrap">
              <svg class="ag-ta-search-icon" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
              <input id="ag-ta-search-input" class="ag-ta-input" type="text" placeholder="${
                en ? 'Search session title, project, or ID…' : '搜索会话标题、项目名或 ID…'
              }" />
            </div>
            <select id="ag-ta-sort-select" class="ag-ta-select">
              <option value="metric">${en ? 'Sort: Active Metric' : '排序：按当前指标'}</option>
              <option value="weighted">${en ? 'Sort: Equiv. Cost' : '排序：等效成本'}</option>
              <option value="total">${en ? 'Sort: Total Tokens' : '排序：总 Token 数'}</option>
              <option value="inTok">${en ? 'Sort: Uncached In' : '排序：未缓存输入'}</option>
              <option value="outTok">${en ? 'Sort: Output Tokens' : '排序：输出 Tokens'}</option>
              <option value="calls">${en ? 'Sort: Calls' : '排序：调用次数'}</option>
              <option value="lowCache">${en ? 'Sort: Lowest Cache Hit' : '排序：低缓存命中优先'}</option>
              <option value="recent">${en ? 'Sort: Most Recent' : '排序：最近活跃'}</option>
            </select>
            <label class="ag-ta-check-lbl"><input id="ag-ta-lowcache-cb" type="checkbox" /><span>${en ? 'Low Cache Only (&lt;80%)' : '仅低缓存预警 (&lt;80%)'}</span></label>
          </div>
          <div id="ag-ta-sessions-wrap" class="ag-ta-table-wrap">
            <table class="ag-ta-table">
              <thead><tr><th>${en ? 'Session / Project' : '会话 / 项目'}</th><th>${en ? 'Top Model &amp; Scenario' : '主力模型 &amp; 场景'}</th><th class="ag-ta-num">${en ? 'Calls' : '调用'}</th><th class="ag-ta-num">${en ? 'Usage &amp; Mix' : '消耗与构成'}</th><th class="ag-ta-num">${en ? 'Cache Hit' : '缓存命中'}</th><th class="ag-ta-num">${en ? 'Last Active' : '最近活跃'}</th></tr></thead>
              <tbody id="ag-ta-sessions-tbody"></tbody>
            </table>
          </div>
          <div id="ag-ta-projects-wrap" class="ag-ta-proj-grid" hidden></div>
        </section>
      </div>`;

        if (panel.dataset.agPanelBound !== '1') {
          panel.dataset.agPanelBound = '1';
          panel.addEventListener('click', (e) => {
            const el = e.target instanceof Element ? e.target : null;
            if (!el) return;
            const btn = el.closest('[data-scope], [data-metric], [data-range], [data-dmode], [data-mg], [data-emode], [data-hm-date], [data-bar-date], [data-model-key], [data-scen-key], [data-proj-key], [data-proj-card], [data-toggle-sub], [data-clear-filter], #ag-ta-refresh-btn, #ag-ta-clear-filters');
            if (!btn) return;
            if (btn.id === 'ag-ta-refresh-btn') return void fetchTokenAnalytics(e.shiftKey ? 'hard' : true);
            if (btn.id === 'ag-ta-clear-filters') {
              uiState.scope = 'all';
              uiState.selectedDates.clear();
              uiState.selectedProject = 'ALL';
              uiState.selectedModel = null;
              uiState.selectedScenario = null;
              return renderPanel();
            }
            const clr = btn.getAttribute('data-clear-filter');
            if (clr) {
              if (clr === 'scope') uiState.scope = 'all';
              else if (clr === 'date') {
                const cdt = btn.getAttribute('data-clear-date');
                if (cdt) uiState.selectedDates.delete(cdt);
                else uiState.selectedDates.clear();
              } else if (clr === 'dates') uiState.selectedDates.clear();
              else if (clr === 'project') uiState.selectedProject = 'ALL';
              else if (clr === 'model') uiState.selectedModel = null;
              else if (clr === 'scenario') uiState.selectedScenario = null;
              return renderPanel();
            }
            const subId = btn.getAttribute('data-toggle-sub');
            if (subId) {
              if (uiState.expandedIds.has(subId)) uiState.expandedIds.delete(subId);
              else uiState.expandedIds.add(subId);
              return renderExplorerOnly();
            }
            if (btn.hasAttribute('data-scope')) {
              const nextScope = btn.getAttribute('data-scope') || 'all';
              uiState.scope = nextScope === 'app' || nextScope === 'cli' ? nextScope : 'all';
              if (uiState.selectedProject !== 'ALL' && dataState.payload) {
                const convs = dataState.payload.conversations || {};
                const facts = Array.isArray(dataState.payload.facts) ? dataState.payload.facts : [];
                const stillHasProj =
                  uiState.scope === 'all' ||
                  facts.some(
                    (f) =>
                      convs[f.cid]?.projectKey === uiState.selectedProject &&
                      taGetFactStore(f, convs[f.cid]) === uiState.scope
                  );
                if (!stillHasProj) uiState.selectedProject = 'ALL';
              }
            } else if (btn.hasAttribute('data-metric')) uiState.metric = btn.getAttribute('data-metric') || 'weighted';
            else if (btn.hasAttribute('data-range')) {
              const nextRange = Number(btn.getAttribute('data-range') || 30);
              uiState.rangeDays = nextRange;
              for (const dt of [...uiState.selectedDates]) {
                if (!taIsDateInRange(dt, nextRange, dataState.payload?.nowSec)) {
                  uiState.selectedDates.delete(dt);
                }
              }
            }
            else if (btn.hasAttribute('data-dmode')) uiState.dailyMode = btn.getAttribute('data-dmode') || 'heatmap';
            else if (btn.hasAttribute('data-mg')) {
              uiState.modelGroup = btn.getAttribute('data-mg') || 'model';
              uiState.selectedModel = null;
            } else if (btn.hasAttribute('data-emode')) uiState.explorerMode = btn.getAttribute('data-emode') || 'sessions';
            else if (btn.hasAttribute('data-hm-date') || btn.hasAttribute('data-bar-date')) {
              hideHmTooltip();
              const dt = btn.getAttribute('data-hm-date') || btn.getAttribute('data-bar-date');
              if (dt) {
                if (uiState.selectedDates.has(dt)) uiState.selectedDates.delete(dt);
                else uiState.selectedDates.add(dt);
              }
            } else if (btn.hasAttribute('data-model-key')) {
              const k = btn.getAttribute('data-model-key');
              uiState.selectedModel = uiState.selectedModel === k ? null : k;
            } else if (btn.hasAttribute('data-scen-key')) {
              const k = btn.getAttribute('data-scen-key');
              uiState.selectedScenario = uiState.selectedScenario === k ? null : k;
            } else if (btn.hasAttribute('data-proj-key')) {
              uiState.selectedProject = btn.getAttribute('data-proj-key') || 'ALL';
            } else if (btn.hasAttribute('data-proj-card')) {
              uiState.selectedProject = btn.getAttribute('data-proj-card') || 'ALL';
              uiState.explorerMode = 'sessions';
            }
            renderPanel();
          });

          panel.addEventListener('scroll', hideHmTooltip, { passive: true });
          panel.addEventListener('wheel', hideHmTooltip, { passive: true });
          const handlePanelTipHover = (ev) => {
            const t = ev.target instanceof Element ? ev.target : null;
            if (!t) return;
            const richEl = t.closest('[data-ag-tip-kind]');
            if (richEl && panel.contains(richEl)) {
              showPanelRichTooltip(richEl, ev.clientX, ev.clientY);
              return;
            }
            const cell = t.closest('.ag-ta-hm-cell[data-hm-date]');
            if (cell && panel.contains(cell)) {
              showHmTooltipForCell(cell);
            }
          };
          const handlePanelTipOut = (ev) => {
            if (!cursorTipVisible || !activeCursorAnchor) return;
            const rel = ev.relatedTarget instanceof Element ? ev.relatedTarget : null;
            if (!rel || !activeCursorAnchor.contains(rel)) {
              const nextRich = rel ? rel.closest('[data-ag-tip-kind]') : null;
              if (nextRich && panel.contains(nextRich)) {
                showPanelRichTooltip(nextRich, ev.clientX, ev.clientY);
              } else {
                hideCursorTip();
              }
            }
          };
          panel.addEventListener('pointerover', handlePanelTipHover);
          panel.addEventListener('mouseover', handlePanelTipHover);
          panel.addEventListener('pointerout', handlePanelTipOut);
          panel.addEventListener('mouseout', handlePanelTipOut);
          panel.addEventListener('mouseleave', hideHmTooltip);
          if (typeof ResizeObserver === 'function' && !panel._agTaResizeObs) {
            const ro = new ResizeObserver(() => scheduleTaFadeSync(panel));
            ro.observe(panel);
            panel._agTaResizeObs = ro;
          }
        }

        panel.querySelector('#ag-ta-hm-wrap')?.addEventListener('scroll', hideHmTooltip, { passive: true });
        const hmGrid = panel.querySelector('#ag-ta-hm-grid');
        if (hmGrid) {
          hmGrid.addEventListener('pointerleave', hideHmTooltip);
          hmGrid.addEventListener('mouseleave', hideHmTooltip);
        }
        panel.querySelector('#ag-ta-search-input')?.addEventListener('input', (e) => {
          uiState.search = e.target.value || '';
          if (searchDebounceTimer) clearTimeout(searchDebounceTimer);
          searchDebounceTimer = setTimeout(() => {
            searchDebounceTimer = null;
            renderExplorerOnly();
          }, 80);
        });
        panel.querySelector('#ag-ta-sort-select')?.addEventListener('change', (e) => {
          uiState.sort = e.target.value || 'metric';
          renderExplorerOnly();
        });
        panel.querySelector('#ag-ta-lowcache-cb')?.addEventListener('change', (e) => {
          uiState.onlyLowCache = Boolean(e.target.checked);
          renderExplorerOnly();
        });
      }

      let fadeSyncRaf = null;
      function syncTaFadeOverflow(panel) {
        if (!panel || panel.hidden) return;
        const els = panel.querySelectorAll(
          '.ag-ta-row-name > span:first-child:not(.ag-ta-swatch), .ag-ta-row-label, .ag-ta-sess-title, .ag-ta-model-cell'
        );
        for (let i = 0; i < els.length; i += 1) {
          const el = els[i];
          const overflows = el.clientWidth > 0 && el.scrollWidth - el.clientWidth > 1;
          el.classList.toggle('is-overflowing', overflows);
        }
      }
      function scheduleTaFadeSync(panel) {
        if (disposed) return;
        if (fadeSyncRaf) cancelAnimationFrame(fadeSyncRaf);
        fadeSyncRaf = requestAnimationFrame(() => {
          fadeSyncRaf = null;
          if (!disposed) syncTaFadeOverflow(panel);
        });
      }

      function syncPanelSwitchers(panel) {
        const specs = [
          ['#ag-ta-metric-sw', 'data-metric', uiState.metric],
          ['#ag-ta-range-sw', 'data-range', String(uiState.rangeDays)],
          ['#ag-ta-daily-sw', 'data-dmode', uiState.dailyMode],
          ['#ag-ta-model-sw', 'data-mg', uiState.modelGroup],
          ['#ag-ta-explorer-sw', 'data-emode', uiState.explorerMode]
        ];
        for (const [sel, attr, val] of specs) {
          panel.querySelectorAll(`${sel} .ag-ta-seg-btn`).forEach((b) => {
            b.classList.toggle('active', b.getAttribute(attr) === val);
          });
        }
        const en = isUiEnglish();
        const scopeWrap = panel.querySelector('#ag-ta-scope-sw');
        if (scopeWrap) {
          const st = dataState.payload?.stats;
          const sc = st?.storeCounts;
          const hasCli = Boolean(st?.hasCliStore || (sc && sc.cli > 0));
          scopeWrap.hidden = !hasCli;
          const scopeLabels = {
            all: en ? 'All' : '全部',
            app: 'App',
            cli: 'CLI'
          };
          scopeWrap.querySelectorAll('.ag-ta-scope-btn').forEach((b) => {
            const k = b.getAttribute('data-scope') || 'all';
            b.classList.toggle('active', k === uiState.scope);
            const cnt = sc && typeof sc[k] === 'number' ? sc[k] : null;
            b.textContent = cnt !== null ? `${scopeLabels[k] || k} (${cnt})` : scopeLabels[k] || k;
          });
        }
        const modelDescEl = panel.querySelector('#ag-ta-model-desc');
        if (modelDescEl) {
          modelDescEl.textContent =
            uiState.modelGroup === 'pool'
              ? en
                ? 'Calls / Cache Hit / Usage / Est. API $ / Share'
                : '调用次数/缓存命中/消耗量/参考API价/占比'
              : en
                ? 'Calls / Cache Hit / Usage / Est. API $ / Share / Pool'
                : '调用次数/缓存命中/消耗量/参考API价/占比/配额池';
        }
        panel.querySelector('#ag-ta-hm-wrap').hidden = uiState.dailyMode !== 'heatmap';
        panel.querySelector('#ag-ta-hm-legend')?.setAttribute('data-hidden', uiState.dailyMode !== 'heatmap' ? '1' : '0');
        panel.querySelector('#ag-ta-bars-wrap').hidden = uiState.dailyMode !== 'bars';
        panel.querySelector('#ag-ta-sessions-wrap').hidden = uiState.explorerMode !== 'sessions';
        panel.querySelector('#ag-ta-projects-wrap').hidden = uiState.explorerMode !== 'projects';
        const si = panel.querySelector('#ag-ta-search-input');
        if (si && si.value !== uiState.search) si.value = uiState.search;
        const ss = panel.querySelector('#ag-ta-sort-select');
        if (ss && ss.value !== uiState.sort) ss.value = uiState.sort;
        const cb = panel.querySelector('#ag-ta-lowcache-cb');
        if (cb && cb.checked !== uiState.onlyLowCache) cb.checked = uiState.onlyLowCache;
      }

      function renderExplorerSections(panel, vm) {
        const en = isUiEnglish();
        const chipsEl = panel.querySelector('#ag-ta-project-chips');
        if (chipsEl) {
          const projList = vm?.scopeProjects || dataState.payload?.projects || [];
          chipsEl.innerHTML = [{ key: 'ALL', name: en ? 'All Projects' : '全部项目' }, ...projList]
            .map((p) => `<button type="button" class="ag-ta-chip ${uiState.selectedProject === p.key ? 'active' : ''}" data-proj-key="${esc(p.key)}">${esc(p.name)}</button>`)
            .join('');
        }
        const tbody = panel.querySelector('#ag-ta-sessions-tbody');
        if (tbody) {
          if (!vm || vm.sessions.length === 0) {
            tbody.innerHTML = `<tr><td colspan="6" class="ag-ta-empty">${
              dataState.loading
                ? en
                  ? 'Scanning local conversation databases…'
                  : '正在扫描本地会话数据库…'
                : en
                  ? 'No matching sessions for current filters'
                  : '当前筛选条件下没有匹配的会话记录'
            }</td></tr>`;
          } else {
            const rowsHtml = [];
            for (const s of vm.sessions.slice(0, 80)) {
              const hasKids = s.children.length > 0;
              const isExp = uiState.expandedIds.has(s.id);
              const tot = Math.max(1, s.total);
              const inP = (s.inTok / tot) * 100;
              const cP = (s.cacheRead / tot) * 100;
              const oP = Math.max(0, 100 - inP - cP);
              const rateText = s.cacheRate !== null ? `${(s.cacheRate * 100).toFixed(1)}%` : '--';
              const subCnt = s.subagentChildCount ?? s.children.filter((x) => !x.isSideQuestion).length;
              const btwCnt = s.btwChildCount ?? s.children.filter((x) => x.isSideQuestion).length;
              let kidsBadgeText = '';
              if (subCnt > 0 && btwCnt > 0) {
                kidsBadgeText = en
                  ? `+${subCnt} subagent${subCnt > 1 ? 's' : ''} · ${btwCnt} /btw`
                  : `含 ${subCnt} 个子 Agent · ${btwCnt} 条支线`;
              } else if (subCnt > 0) {
                kidsBadgeText = en
                  ? `+${subCnt} subagent${subCnt > 1 ? 's' : ''}`
                  : `含 ${subCnt} 个子 Agent`;
              } else if (btwCnt > 0) {
                kidsBadgeText = en ? `+${btwCnt} /btw` : `含 ${btwCnt} 条支线 (/btw)`;
              }
              rowsHtml.push(
                `<tr><td class="ag-ta-sess-td"><div class="ag-ta-sess-cell">` +
                  (hasKids ? `<button type="button" class="ag-ta-exp-btn" data-toggle-sub="${esc(s.id)}">${isExp ? '▾' : '▸'}</button>` : `<span class="ag-ta-exp-pad"></span>`) +
                  `<div style="min-width:0;flex:1 1 auto;"><div class="ag-ta-sess-title" title="${esc(s.title)}">${esc(s.title)}</div><div class="ag-ta-sess-tags">` +
                  `<span class="ag-ta-badge ag-ta-mono" title="${esc(s.projectName)}">${esc(s.projectName)}</span>` +
                  (s.source === 'cli' ? `<span class="ag-ta-badge ag-ta-mono">CLI</span>` : '') +
                  (kidsBadgeText ? `<span class="ag-ta-sub-badge">${kidsBadgeText}</span>` : '') +
                  `<span class="ag-ta-mono" style="color:var(--ag-ta-muted);font-size:11px;">${esc(s.id.slice(0, 8))}</span></div></div></div></td>` +
                  `<td class="ag-ta-model-td"><div class="ag-ta-model-cell" title="${esc(s.primaryModel || '--')}">${esc(s.primaryModel || '--')}</div><div style="color:var(--ag-ta-muted);font-size:11px;margin-top:2px;">${esc(taGetScenarioLabel(s.primaryScenario))}</div></td>` +
                  `<td class="ag-ta-num ag-ta-num-font">${s.calls}</td>` +
                  `<td class="ag-ta-num"><div class="ag-ta-num-font" style="font-weight:600;">${esc(taFormatMetricVal(s, uiState.metric))}</div>` +
                  `<div class="ag-ta-mini-bar" title="${en ? `In ${taFormatCompact(s.inTok)} · Cache ${taFormatCompact(s.cacheRead)} · Out ${taFormatCompact(s.outTok)}` : `新入 ${taFormatCompact(s.inTok)} · 缓读 ${taFormatCompact(s.cacheRead)} · 出 ${taFormatCompact(s.outTok)}`}"><div class="ag-ta-seg-in" style="width:${inP}%"></div><div class="ag-ta-seg-cache" style="width:${cP}%"></div><div class="ag-ta-seg-out" style="width:${oP}%"></div></div></td>` +
                  `<td class="ag-ta-num ag-ta-num-font"><span class="${s.lowCacheWarning ? 'ag-ta-lowcache' : ''}">${rateText}</span></td>` +
                  `<td class="ag-ta-num ag-ta-num-font" style="color:var(--ag-ta-muted);">${esc(fmtLastActive(s.lastTs))}</td></tr>`
              );
              if (hasKids && isExp) {
                for (const c of s.children) {
                  const rowKindLabel = c.isSideQuestion
                    ? en
                      ? 'Side Question'
                      : '支线提问'
                    : en
                      ? 'Subagent'
                      : '子轨迹';
                  rowsHtml.push(
                    `<tr class="ag-ta-subrow"><td class="ag-ta-sess-td" style="padding-left:24px;"><div style="display:flex;align-items:center;gap:6px;max-width:100%;min-width:0;"><span style="color:var(--ag-ta-muted);">↳</span><span class="ag-ta-badge ag-ta-mono">${esc(c.isSideQuestion ? '/btw' : c.agentName)}</span><span style="color:var(--ag-ta-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${esc(c.title)}">${esc(c.title)}</span></div></td>` +
                      `<td class="ag-ta-model-td" style="color:var(--ag-ta-muted);"><div class="ag-ta-model-cell" title="${esc(c.primaryModel || '--')}">${esc(c.primaryModel || '--')}</div></td>` +
                      `<td class="ag-ta-num ag-ta-num-font" style="color:var(--ag-ta-muted);">${c.calls}</td>` +
                      `<td class="ag-ta-num ag-ta-num-font" style="color:var(--ag-ta-muted);">${esc(taFormatMetricVal(c, uiState.metric))}</td>` +
                      `<td class="ag-ta-num ag-ta-num-font" style="color:var(--ag-ta-muted);">${c.cacheRate !== null ? `${(c.cacheRate * 100).toFixed(1)}%` : '--'}</td>` +
                      `<td class="ag-ta-num ag-ta-num-font" style="color:var(--ag-ta-muted);">${rowKindLabel}</td></tr>`
                  );
                }
              }
            }
            tbody.innerHTML = rowsHtml.join('');
          }
        }
        const projWrap = panel.querySelector('#ag-ta-projects-wrap');
        if (projWrap) {
          if (!vm || vm.projectsSummary.length === 0) {
            projWrap.innerHTML = `<div class="ag-ta-empty" style="grid-column:1/-1;">${en ? 'No project data for current filters' : '当前筛选条件下无项目数据'}</div>`;
          } else {
            const projSum = Math.max(1, vm.projectsSummary.reduce((acc, p) => acc + taGetMetricVal(p, uiState.metric), 0));
            projWrap.innerHTML = vm.projectsSummary
              .map((p) => {
                const share = (taGetMetricVal(p, uiState.metric) / projSum) * 100;
                const rate = p.cacheRate !== null ? `${(p.cacheRate * 100).toFixed(1)}%` : '--';
                return (
                  `<div class="ag-ta-proj-card" data-proj-card="${esc(p.key)}">` +
                  `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;"><span class="ag-ta-mono" style="font-weight:600;font-size:13px;">${esc(p.name)}</span><span class="ag-ta-num-font" style="font-weight:600;color:var(--ag-ta-primary);">${esc(taFormatMetricVal(p, uiState.metric))}</span></div>` +
                  `<div class="ag-ta-track" style="margin:7px 0;"><div class="ag-ta-track-inner" style="width:${Math.max(4, share)}%;background-color:var(--ag-ta-primary);"></div></div>` +
                  `<div class="ag-ta-num-font" style="display:flex;justify-content:space-between;gap:8px;font-size:11.5px;color:var(--ag-ta-muted);"><span>${
                    en
                      ? `${p.sessionsCount} sess · ${p.subagentCount} sub · ${p.calls} calls`
                      : `${p.sessionsCount} 会话 · ${p.subagentCount} 个子 Agent · ${p.calls} 次`
                  }</span><span>${en ? `Cache ${rate} · ${share.toFixed(1)}%` : `缓存 ${rate} · 占 ${share.toFixed(1)}%`}</span></div>` +
                  `<div style="margin-top:5px;font-size:11.5px;color:var(--ag-ta-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${en ? 'Top model: ' : '主力模型：'}${esc(p.topModel || '--')}</div></div>`
                );
              })
              .join('');
          }
        }
      }

      function renderExplorerOnly() {
        const panel = document.getElementById(PANEL_ID);
        const vm = panel ? getOrComputeViewModel() : null;
        if (panel && vm) {
          renderExplorerSections(panel, vm);
          scheduleTaFadeSync(panel);
        }
      }

      function renderPanel() {
        const panel = document.getElementById(PANEL_ID);
        if (!panel || panel.hidden) return;
        const en = isUiEnglish();
        ensurePanelSkeleton(panel);
        syncPanelSwitchers(panel);

        const refreshBtn = panel.querySelector('#ag-ta-refresh-btn');
        if (refreshBtn) {
          refreshBtn.textContent = dataState.loading ? (en ? 'Refreshing…' : '刷新中…') : en ? 'Refresh' : '刷新';
          refreshBtn.disabled = Boolean(dataState.loading);
        }

        const banner = panel.querySelector('#ag-ta-status-banner');
        if (banner) {
          if (dataState.error) {
            banner.hidden = false;
            banner.setAttribute('data-kind', 'error');
            banner.textContent = dataState.error;
          } else if (dataState.loading && !dataState.payload) {
            banner.hidden = false;
            banner.removeAttribute('data-kind');
            banner.textContent = en
              ? 'Scanning all local SQLite conversation trajectories…'
              : '正在从本地 SQLite 增量统计全部会话消耗…';
          } else {
            banner.hidden = true;
          }
        }

        const badge = panel.querySelector('#ag-ta-header-badge');
        const st = dataState.payload?.stats;
        if (badge && st) {
          const sc = st.storeCounts;
          const hasCli = Boolean(st.hasCliStore || (sc && sc.cli > 0));
          const storePart = hasCli && sc ? ` (App ${sc.app} · CLI ${sc.cli})` : '';
          badge.textContent = en
            ? `${st.scannedDbs}/${st.dbCount} DBs${storePart} · ${st.totalCalls} calls · ${dataState.payload.elapsedMs}ms`
            : `${st.scannedDbs}/${st.dbCount} 会话库${storePart} · ${st.totalCalls} 次调用 · ${dataState.payload.elapsedMs}ms`;
        }

        const sortedSelectedDates = [...uiState.selectedDates].sort();
        const filterPills = [];
        if (uiState.scope !== 'all') {
          const scopeLbl = uiState.scope === 'cli' ? 'CLI' : 'App';
          filterPills.push(['scope', `${en ? 'Scope' : '范围'}: ${scopeLbl}`, '']);
        }
        if (sortedSelectedDates.length > 0 && sortedSelectedDates.length <= 4) {
          for (const dt of sortedSelectedDates) {
            filterPills.push(['date', `${en ? 'Date' : '日期'}: ${dt}`, dt]);
          }
        } else if (sortedSelectedDates.length > 4) {
          filterPills.push([
            'dates',
            en
              ? `Dates (${sortedSelectedDates.length}): ${sortedSelectedDates[0]} … ${sortedSelectedDates[sortedSelectedDates.length - 1]}`
              : `已选 ${sortedSelectedDates.length} 天：${sortedSelectedDates[0]} … ${sortedSelectedDates[sortedSelectedDates.length - 1]}`,
            ''
          ]);
        }
        if (uiState.selectedProject !== 'ALL') {
          const pName = dataState.payload?.projects?.find((p) => p.key === uiState.selectedProject)?.name || uiState.selectedProject;
          filterPills.push(['project', `${en ? 'Project' : '项目'}: ${pName}`, '']);
        }
        if (uiState.selectedModel) {
          const dispModel = uiState.modelGroup === 'pool' && uiState.selectedModel === 'Claude' ? 'Claude & GPT' : uiState.selectedModel;
          filterPills.push(['model', `${en ? 'Model' : '模型'}: ${dispModel}`, '']);
        }
        if (uiState.selectedScenario) {
          filterPills.push(['scenario', `${en ? 'Scenario' : '场景'}: ${taGetScenarioLabel(uiState.selectedScenario)}`, '']);
        }
        const fBar = panel.querySelector('#ag-ta-filters-bar');
        const fWrap = panel.querySelector('#ag-ta-filter-pills');
        const fClear = panel.querySelector('#ag-ta-clear-filters');
        if (fBar && fWrap) {
          const hasFilters = filterPills.length > 0;
          fBar.hidden = false;
          fBar.setAttribute('data-active', hasFilters ? '1' : '0');
          if (fClear) {
            fClear.disabled = !hasFilters;
            fClear.tabIndex = hasFilters ? 0 : -1;
          }
          fWrap.innerHTML = hasFilters
            ? filterPills
                .map(
                  ([k, lbl, extraDt]) =>
                    `<button type="button" class="ag-ta-filter-pill" data-clear-filter="${k}"${extraDt ? ` data-clear-date="${esc(extraDt)}"` : ''}><span>${esc(lbl)}</span><span style="opacity:0.65;">×</span></button>`
                )
                .join('')
            : `<span class="ag-ta-filter-placeholder">${
                en ? 'No active filters (click any date, model, scenario, or project below to cross-filter)' : '暂无筛选条件（点击下方日期、模型、场景或项目即可联动过滤）'
              }</span>`;
        }

        const vm = getOrComputeViewModel();
        if (!vm) return;
        const { kpi } = vm;
        const metricLabels = en
          ? {
              weighted: 'Equiv. Cost',
              total: 'Total Tokens',
              billable: 'Net New Usage',
              calls: 'API Calls'
            }
          : {
              weighted: '等效成本',
              total: '总 Token 数',
              billable: '净增消耗',
              calls: '调用次数'
            };
        const ratePct = kpi.cacheRate !== null ? (kpi.cacheRate * 100).toFixed(1) : '--';
        const rateTone = kpi.cacheRate !== null ? (kpi.cacheRate >= 0.8 ? 'ok' : 'warn') : '';
        const peakText = kpi.peakDay ? `${kpi.peakDay.date.slice(5)} (${taFormatMetricVal(kpi.peakDay, uiState.metric)})` : '--';
        const prevTipSpec =
          cursorTipVisible && activeCursorAnchor
            ? {
                kind: activeCursorAnchor.getAttribute('data-ag-tip-kind') || '',
                key: activeCursorAnchor.getAttribute('data-ag-tip-key') || '',
                metric: activeCursorAnchor.getAttribute('data-metric') || ''
              }
            : null;
        const kpiCostValStr = taFormatUsd(kpi.costUsd || 0, { mode: 'pill' });

        panel.querySelector('#ag-ta-kpi-grid').innerHTML =
          `<div class="ag-ta-card"><div class="ag-ta-kpi-top"><div class="ag-ta-kpi-main"><div class="ag-ta-kpi-lbl">${esc(metricLabels[uiState.metric])}</div><div class="ag-ta-kpi-val ag-ta-num-font">${esc(taFormatMetricVal(kpi, uiState.metric))}</div></div><div class="ag-ta-cost-pill" data-ag-tip-kind="kpi-cost"><span class="ag-ta-cost-pill-lbl">${en ? '≈ API' : '折算约'}</span><span class="ag-ta-cost-pill-val ag-ta-num-font">${esc(kpiCostValStr)}</span></div></div><div class="ag-ta-kpi-sub ag-ta-num-font">${
            en
              ? `In ${taFormatCompact(kpi.inTok)} · Cache ${taFormatCompact(kpi.cacheRead)} · Out ${taFormatCompact(kpi.outTok)}`
              : `新入 ${taFormatCompact(kpi.inTok)} · 缓读 ${taFormatCompact(kpi.cacheRead)} · 出 ${taFormatCompact(kpi.outTok)}`
          }</div></div>` +
          `<div class="ag-ta-card"><div class="ag-ta-kpi-lbl">${en ? 'Avg Cache Hit Rate' : '平均缓存命中率'}</div><div class="ag-ta-kpi-val ag-ta-num-font" data-tone="${rateTone}">${ratePct === '--' ? '--' : `${ratePct}%`}</div><div class="ag-ta-kpi-sub">${
            en
              ? `Total In <span class="ag-ta-num-font">${taFormatCompact(kpi.inTok + kpi.cacheRead)}</span> · Think <span class="ag-ta-num-font">${taFormatCompact(kpi.thinkTok)}</span>`
              : `总输入 <span class="ag-ta-num-font">${taFormatCompact(kpi.inTok + kpi.cacheRead)}</span> · 思考 <span class="ag-ta-num-font">${taFormatCompact(kpi.thinkTok)}</span>`
          }</div></div>` +
          `<div class="ag-ta-card"><div class="ag-ta-kpi-lbl">${en ? 'Active Days &amp; Peak' : '活跃天数 &amp; 单日峰值'}</div><div class="ag-ta-kpi-val ag-ta-num-font">${kpi.activeDays} <span style="font-size:12px;font-weight:400;color:var(--ag-ta-muted);">/ ${kpi.windowDays}${en ? 'd' : ' 天'}</span></div><div class="ag-ta-kpi-sub ag-ta-num-font">${en ? 'Peak ' : '峰值 '}${esc(peakText)}</div></div>` +
          `<div class="ag-ta-card"><div class="ag-ta-kpi-lbl">${en ? 'Coverage Scope' : '归因覆盖范围'}</div><div class="ag-ta-kpi-val ag-ta-num-font">${kpi.mainSessions} <span style="font-size:12px;font-weight:400;color:var(--ag-ta-muted);">${en ? 'sessions' : '主会话'}</span></div><div class="ag-ta-kpi-sub">${
            en
              ? `<span class="ag-ta-num-font">${kpi.projectCount}</span> projects · <span class="ag-ta-num-font">${kpi.subagentCount}</span> subagents`
              : `覆盖 <span class="ag-ta-num-font">${kpi.projectCount}</span> 个项目 · 含 <span class="ag-ta-num-font">${kpi.subagentCount}</span> 个子 Agent`
          }</div></div>`;

        hideHmTooltip();
        hmDayByDate.clear();
        const monthsHtml = [];
        const colsHtml = [];
        const enMonthShort = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        let lastMonth = -1;
        for (const wk of vm.heatmap.weeks) {
          const firstDay = wk.find(Boolean);
          let mTxt = '';
          if (firstDay && firstDay.month !== lastMonth) {
            lastMonth = firstDay.month;
            mTxt = en ? enMonthShort[(firstDay.month - 1) % 12] || `M${firstDay.month}` : `${firstDay.month}月`;
          }
          monthsHtml.push(`<div class="ag-ta-hm-mlbl">${mTxt}</div>`);
          const cells = wk.map((d) => {
            if (!d) return '<div class="ag-ta-hm-pad"></div>';
            hmDayByDate.set(d.date, d);
            const cls = `ag-ta-hm-cell${d.selected ? ' selected' : ''}${!d.inRange && sortedSelectedDates.length === 0 ? ' out-range' : ''}`;
            return `<div class="${cls}" data-lvl="${d.level}" data-hm-date="${esc(d.date)}"></div>`;
          });
          colsHtml.push(`<div class="ag-ta-hm-col">${cells.join('')}</div>`);
        }
        panel.querySelector('#ag-ta-hm-months').innerHTML = monthsHtml.join('');
        panel.querySelector('#ag-ta-hm-grid').innerHTML = colsHtml.join('');

        const last14 = vm.heatmap.last14;
        const max14 = Math.max(1, ...last14.map((d) => taGetMetricVal(d, uiState.metric)));
        panel.querySelector('#ag-ta-bars-chart').innerHTML = last14
          .map((d) => {
            const val = taGetMetricVal(d, uiState.metric);
            const hPct = Math.max(val > 0 ? 6 : 2, Math.round((val / max14) * 100));
            const sum = Math.max(1, d.total);
            const inP = (d.inTok / sum) * 100;
            const cP = (d.cacheRead / sum) * 100;
            const oP = Math.max(0, 100 - inP - cP);
            return `<div class="ag-ta-bar-col ag-ta-date-bar ${d.selected ? 'selected' : ''}" data-bar-date="${esc(d.date)}" title="${esc(d.date)}: ${esc(taFormatMetricVal(d, uiState.metric))}"><div class="ag-ta-bar-val ag-ta-num-font">${esc(taFormatMetricVal(d, uiState.metric))}</div><div class="ag-ta-bar-stack" style="height:${hPct}%;"><div class="ag-ta-seg-out" style="height:${oP}%;"></div><div class="ag-ta-seg-cache" style="height:${cP}%;"></div><div class="ag-ta-seg-in" style="height:${inP}%;"></div></div><div class="ag-ta-bar-dt ag-ta-num-font">${esc(d.date.slice(8))}</div></div>`;
          })
          .join('');

        const avgStr =
          uiState.metric === 'calls'
            ? en
              ? `${Math.round(vm.avgDaily)} calls/d`
              : `${Math.round(vm.avgDaily)} 次/日`
            : `${taFormatCompact(vm.avgDaily)}${en ? '/d' : '/日'}`;
        const multiDateFooterHtml =
          sortedSelectedDates.length === 0
            ? `<span class="ag-ta-date-multi-hint">${
                en
                  ? 'Last 26 weeks · Click dates to multi-select (union)'
                  : '展示近 26 周 · 点击日期可多选合并统计'
              }</span>`
            : sortedSelectedDates.length === 1
              ? `<span class="ag-ta-date-multi-hint">${
                  en
                    ? `Selected: ${esc(sortedSelectedDates[0])} (click more to union)`
                    : `已选 1 天：${esc(sortedSelectedDates[0])}（继续点击可多选合并）`
                }<button type="button" class="ag-ta-clear-btn" data-clear-filter="dates" style="margin-left:6px;padding:1px 6px;font-size:11px;">${en ? 'Reset' : '清空'}</button></span>`
              : `<span class="ag-ta-date-multi-hint">${
                  en
                    ? `${sortedSelectedDates.length} dates unioned (${esc(sortedSelectedDates[0])} … ${esc(sortedSelectedDates[sortedSelectedDates.length - 1])})`
                    : `已多选合并 ${sortedSelectedDates.length} 天（${esc(sortedSelectedDates[0])} … ${esc(sortedSelectedDates[sortedSelectedDates.length - 1])}）`
                }<button type="button" class="ag-ta-clear-btn" data-clear-filter="dates" style="margin-left:6px;padding:1px 6px;font-size:11px;">${en ? 'Reset' : '清空'}</button></span>`;
        panel.querySelector('#ag-ta-daily-footer').innerHTML =
          `<div style="display:flex;flex-wrap:wrap;gap:14px;"><span>${en ? 'Current streak: ' : '当前连续活跃：'}<strong class="ag-ta-num-font" style="color:var(--ag-ta-fg);">${vm.heatmap.streak}${en ? 'd' : ' 天'}</strong></span><span>${en ? 'Active daily avg: ' : '窗口内活跃日均：'}<strong class="ag-ta-num-font" style="color:var(--ag-ta-fg);">${avgStr}</strong></span></div>` +
          multiDateFooterHtml;

        const modelListEl = panel.querySelector('#ag-ta-model-list');
        if (modelListEl) {
          modelListEl.classList.toggle('ag-ta-list--model', uiState.modelGroup === 'model');
          modelListEl.classList.toggle('ag-ta-list--pool', uiState.modelGroup !== 'model');
          if (vm.models.length === 0) {
            modelListEl.innerHTML = `<div class="ag-ta-empty">${en ? 'No model records for current filters' : '当前筛选下无模型记录'}</div>`;
          } else {
            const mSum = Math.max(1, vm.models.reduce((acc, m) => acc + taGetMetricVal(m, uiState.metric), 0));
            const mMax = Math.max(1, ...vm.models.map((m) => taGetMetricVal(m, uiState.metric)));
            const isModelGroup = uiState.modelGroup === 'model';
            const claudePoolTip = getSelfUiStrings().claudePoolTitle || 'Claude & GPT';
            modelListEl.innerHTML = vm.models
              .map((m) => {
                const val = taGetMetricVal(m, uiState.metric);
                const tot = Math.max(1, m.total);
                const inW = (m.inTok / tot) * 100;
                const cacheW = (m.cacheRead / tot) * 100;
                const thinkW = (m.thinkTok / tot) * 100;
                const respW = Math.max(0, 100 - inW - cacheW - thinkW);
                const rateStr = m.cacheRate !== null ? `${Math.round(m.cacheRate * 100)}%` : '--';
                const rowTitleText = !isModelGroup && m.key === 'Claude' ? 'Claude & GPT' : m.key;
                const rowHoverTip = !isModelGroup && m.key === 'Claude' ? claudePoolTip : rowTitleText;
                const poolBadgeLabel = m.pool === 'Claude' ? 'Claude/GPT' : m.pool;
                const poolBadgeTip = m.pool === 'Claude' ? claudePoolTip : m.pool;
                const callsCompact = m.calls >= 1000 ? `${Number((m.calls / 1000).toFixed(1))}k` : `${m.calls}`;
                const mCostStr = `≈${taFormatUsd(m.costUsd || 0, { mode: 'cell' })}`;
                return (
                  `<div class="ag-ta-row-btn ${uiState.selectedModel === m.key ? 'active' : ''}" data-model-key="${esc(m.key)}">` +
                  `<div class="ag-ta-row-top">` +
                  `<div class="ag-ta-row-lead"><div class="ag-ta-row-name"><span title="${esc(rowHoverTip)}">${esc(rowTitleText)}</span></div><span class="ag-ta-num-cell ag-ta-num-font ag-ta-num-muted ag-ta-row-calls">${en ? callsCompact : `${callsCompact}次`}</span></div>` +
                  `<div class="ag-ta-row-nums ${isModelGroup ? 'ag-ta-row-nums--model' : 'ag-ta-row-nums--pool'}">` +
                  `<span class="ag-ta-num-cell ag-ta-num-font ag-ta-num-muted">${rateStr}</span>` +
                  `<span class="ag-ta-num-cell ag-ta-num-font ag-ta-num-strong">${esc(taFormatMetricVal(m, uiState.metric))}</span>` +
                  `<span class="ag-ta-num-cell ag-ta-num-font ag-ta-cost-cell" data-ag-tip-kind="model-cost" data-ag-tip-key="${esc(m.key)}">${esc(mCostStr)}</span>` +
                  `<span class="ag-ta-num-cell ag-ta-num-font ag-ta-num-muted">${((val / mSum) * 100).toFixed(1)}%</span>` +
                  (isModelGroup ? `<span class="ag-ta-badge ag-ta-pool-badge" title="${esc(poolBadgeTip)}">${esc(poolBadgeLabel)}</span>` : '') +
                  `</div></div>` +
                  `<div class="ag-ta-track"><div class="ag-ta-track-inner" style="width:${Math.max(4, (val / mMax) * 100)}%;"><div class="ag-ta-seg-in" style="width:${inW}%;"></div><div class="ag-ta-seg-cache" style="width:${cacheW}%;"></div><div class="ag-ta-seg-think" style="width:${thinkW}%;"></div><div class="ag-ta-seg-out" style="width:${respW}%;"></div></div></div></div>`
                );
              })
              .join('');
          }
        }

        const scenListEl = panel.querySelector('#ag-ta-scenario-list');
        if (scenListEl) {
          if (vm.scenarios.length === 0) {
            scenListEl.innerHTML = `<div class="ag-ta-empty">${en ? 'No scenario records for current filters' : '当前筛选下无场景记录'}</div>`;
          } else {
            const sSum = Math.max(1, vm.scenarios.reduce((acc, s) => acc + taGetMetricVal(s, uiState.metric), 0));
            const sMax = Math.max(1, ...vm.scenarios.map((s) => taGetMetricVal(s, uiState.metric)));
            scenListEl.innerHTML = vm.scenarios
              .map((s) => {
                const meta = TA_SCENARIO_META[s.key] || { color: 'var(--ag-ta-c6)' };
                const scenLabel = taGetScenarioLabel(s.key);
                const scenDesc = taGetScenarioDesc(s.key);
                const val = taGetMetricVal(s, uiState.metric);
                const extra = s.subAgents.length > 0 ? ` (${s.subAgents.join(', ')})` : '';
                const sCallsCompact = s.calls >= 1000 ? `${Number((s.calls / 1000).toFixed(1))}k` : `${s.calls}`;
                return (
                  `<div class="ag-ta-row-btn ${uiState.selectedScenario === s.key ? 'active' : ''}" data-scen-key="${esc(s.key)}">` +
                  `<div class="ag-ta-row-top">` +
                  `<div class="ag-ta-row-lead"><div class="ag-ta-row-name"><span class="ag-ta-swatch" style="background-color:${meta.color};"></span><span class="ag-ta-row-label" title="${esc(scenLabel + extra)}">${esc(scenLabel + extra)}</span></div><span class="ag-ta-num-cell ag-ta-num-font ag-ta-num-muted ag-ta-row-calls">${en ? sCallsCompact : `${sCallsCompact}次`}</span></div>` +
                  `<div class="ag-ta-row-nums ag-ta-row-nums--scen">` +
                  `<span class="ag-ta-num-cell ag-ta-num-font ag-ta-num-strong">${esc(taFormatMetricVal(s, uiState.metric))}</span>` +
                  `<span class="ag-ta-num-cell ag-ta-num-font ag-ta-num-muted">${((val / sSum) * 100).toFixed(1)}%</span>` +
                  `</div></div>` +
                  `<div class="ag-ta-track"><div class="ag-ta-track-inner" style="width:${Math.max(4, (val / sMax) * 100)}%;background-color:${meta.color};"></div></div>` +
                  `<div class="ag-ta-row-desc">${esc(scenDesc)}</div></div>`
                );
              })
              .join('');
          }
        }

        renderExplorerSections(panel, vm);
        if (prevTipSpec?.kind) {
          let nextAnchor = null;
          if (prevTipSpec.kind === 'kpi-cost') {
            nextAnchor = panel.querySelector('[data-ag-tip-kind="kpi-cost"]');
          } else if (prevTipSpec.kind === 'model-cost' && prevTipSpec.key) {
            nextAnchor = [...panel.querySelectorAll('[data-ag-tip-kind="model-cost"]')].find(
              (el) => el.getAttribute('data-ag-tip-key') === prevTipSpec.key
            );
          } else if (prevTipSpec.kind === 'metric' && prevTipSpec.metric) {
            nextAnchor = panel.querySelector(`[data-ag-tip-kind="metric"][data-metric="${prevTipSpec.metric}"]`);
          }
          if (nextAnchor) showPanelRichTooltip(nextAnchor);
        }
        scheduleTaFadeSync(panel);
      }

      function clearPendingOpenTokenTab() {
        pendingOpenTokenTab = false;
        if (pendingOpenTimer) {
          clearTimeout(pendingOpenTimer);
          pendingOpenTimer = null;
        }
      }

      function setTokenTabActive(modal, active) {
        clearPendingOpenTokenTab();
        if (!modal) {
          if (!active) {
            tabActive = false;
            hideHmTooltip();
          }
          return;
        }
        tabActive = Boolean(active);
        if (tabActive) {
          modal.setAttribute('data-ag-token-tab-active', '1');
          const hasSidebarNow = Boolean(modal.querySelector('[data-testid="settings-sidebar"]'));
          modal.__ag_ta_prev_active_nav = hasSidebarNow
            ? modal.querySelector('[data-testid^="settings-nav-item-"].bg-sidebar-secondary')?.getAttribute('data-testid') || ''
            : null;
        } else {
          modal.removeAttribute('data-ag-token-tab-active');
          delete modal.__ag_ta_prev_active_nav;
          hideHmTooltip();
        }
        document.getElementById(NAV_BTN_ID)?.setAttribute('data-active', tabActive ? '1' : '0');
        const panel = document.getElementById(PANEL_ID);
        if (panel) {
          panel.hidden = !tabActive;
          if (tabActive) {
            renderPanel();
            void fetchTokenAnalytics(false);
          }
        }
      }

      const MODAL_STATE_ATTRS = ['aria-hidden', 'class', 'data-open', 'data-closed', 'data-ending-style', 'inert', 'hidden'];
      const observedModalEls = typeof WeakSet !== 'undefined' ? new WeakSet() : null;
      const backdropObs = typeof MutationObserver !== 'undefined' ? new MutationObserver(() => scheduleModalSync()) : null;

      function observeModalStateAttrs(modal) {
        if (!backdropObs || !observedModalEls || !modal) return;
        for (const el of [modal, modal.closest?.('.settings-modal-backdrop')]) {
          if (el && !observedModalEls.has(el)) {
            observedModalEls.add(el);
            backdropObs.observe(el, { attributes: true, attributeFilter: MODAL_STATE_ATTRS });
          }
        }
      }

      function syncSettingsModal() {
        if (disposed || !document.body) return;
        document.querySelectorAll('.settings-modal-container').forEach(observeModalStateAttrs);
        const modal = findActiveSettingsModal();
        if (!modal) {
          if (hmTooltipVisible) hideHmTooltip();
          if (dataState.fetchedAt > 0) dataState.modalClosedSinceFetch = true;
          if (tabActive) tabActive = false;
          document.querySelectorAll('.settings-modal-container[data-ag-token-tab-active]').forEach((el) => {
            el.removeAttribute('data-ag-token-tab-active');
            delete el.__ag_ta_prev_active_nav;
          });
          const stalePanel = document.getElementById(PANEL_ID);
          if (stalePanel && !stalePanel.hidden) stalePanel.hidden = true;
          const staleBtn = document.getElementById(NAV_BTN_ID);
          if (staleBtn && staleBtn.getAttribute('data-active') !== '0') staleBtn.setAttribute('data-active', '0');
          if (typeof window.__ag_set_settings_style_active === 'function') {
            window.__ag_set_settings_style_active(false);
          }
          if (fadeSyncRaf) {
            cancelAnimationFrame(fadeSyncRaf);
            fadeSyncRaf = null;
          }
          if (window.__ag_ta_last_panel_el && !window.__ag_ta_last_panel_el.isConnected) {
            if (window.__ag_ta_last_panel_el._agTaResizeObs) {
              try {
                window.__ag_ta_last_panel_el._agTaResizeObs.disconnect();
              } catch (e) {}
              window.__ag_ta_last_panel_el._agTaResizeObs = null;
            }
            window.__ag_ta_last_panel_el = null;
          }
          return;
        }
        if (typeof window.__ag_set_settings_style_active === 'function') {
          window.__ag_set_settings_style_active(true);
        }
        observeModalStateAttrs(modal);
        const navTarget = findNavMountTarget(modal);
        const contentTarget = findRightContentMountTarget(modal, navTarget?.sidebar);
        if (!contentTarget) {
          if (tabActive || modal.hasAttribute('data-ag-token-tab-active')) {
            tabActive = false;
            modal.removeAttribute('data-ag-token-tab-active');
            delete modal.__ag_ta_prev_active_nav;
            hideHmTooltip();
          }
          if (pendingOpenTokenTab && !navTarget && modal.querySelector('.overflow-y-auto')) {
            clearPendingOpenTokenTab();
          }
          return;
        }
        const { nativeScroll, hostParent } = contentTarget;

        if (nativeScroll.getAttribute('data-ag-native-settings-scroll') !== '1') {
          nativeScroll.setAttribute('data-ag-native-settings-scroll', '1');
        }

        if (navTarget) {
          const { container: navContainer } = navTarget;
          let navSection = document.getElementById(NAV_SECTION_ID);
          if (!navSection) {
            const uiStr = getSelfUiStrings();
            navSection = document.createElement('div');
            navSection.id = NAV_SECTION_ID;
            navSection.setAttribute('data-ag-token-ui', '1');
            navSection.innerHTML =
              `<div class="ag-ta-nav-divider"></div><div class="ag-ta-nav-heading" data-ag-ta-nav-heading="1">${uiStr.extHeading}</div>` +
              `<div class="relative mx-2"><button type="button" id="${NAV_BTN_ID}" data-ag-token-tab="1" data-active="0">` +
              `<svg class="ag-ta-nav-icon" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24"><path d="M3 3v18h18"/><rect x="7" y="10" width="3" height="7" rx="1"/><rect x="12" y="6" width="3" height="11" rx="1"/><rect x="17" y="13" width="3" height="4" rx="1"/></svg>` +
              `<span data-ag-ta-nav-btn-label="1">${uiStr.tokenTab}</span></button></div>`;
            navSection.querySelector(`#${NAV_BTN_ID}`)?.addEventListener('click', (e) => {
              e.preventDefault();
              e.stopPropagation();
              const curModal = navSection.closest('.settings-modal-container') || findActiveSettingsModal();
              if (!curModal) return;
              if (!tabActive || curModal.getAttribute('data-ag-token-tab-active') !== '1') {
                setTokenTabActive(curModal, true);
              }
              const mobileDrawer = findMobileSettingsDrawer(navSection);
              if (mobileDrawer) {
                mobileDrawer.firstElementChild?.querySelector('button')?.click();
              }
            });
          } else {
            const uiStr = getSelfUiStrings();
            const hEl = navSection.querySelector('[data-ag-ta-nav-heading="1"], .ag-ta-nav-heading');
            const bEl = navSection.querySelector('[data-ag-ta-nav-btn-label="1"], #ag-token-nav-btn span');
            if (hEl && hEl.textContent !== uiStr.extHeading) hEl.textContent = uiStr.extHeading;
            if (bEl && bEl.textContent !== uiStr.tokenTab) bEl.textContent = uiStr.tokenTab;
          }
          if (navSection.parentElement !== navContainer) navContainer.appendChild(navSection);
        }
        window.__ag_rerender_token_analytics_lang = () => {
          const sec = document.getElementById(NAV_SECTION_ID);
          if (sec) {
            const uiStr = getSelfUiStrings();
            const hEl = sec.querySelector('[data-ag-ta-nav-heading="1"], .ag-ta-nav-heading');
            const bEl = sec.querySelector('[data-ag-ta-nav-btn-label="1"], #ag-token-nav-btn span');
            if (hEl && hEl.textContent !== uiStr.extHeading) hEl.textContent = uiStr.extHeading;
            if (bEl && bEl.textContent !== uiStr.tokenTab) bEl.textContent = uiStr.tokenTab;
          }
          const curPanel = document.getElementById(PANEL_ID);
          if (curPanel && curPanel.dataset.agSkeletonReady === '1') {
            const wantLang = isUiEnglish() ? 'en' : 'zh';
            if (curPanel.dataset.agSkeletonLang !== wantLang) {
              if (!curPanel.hidden) {
                renderPanel();
              } else {
                delete curPanel.dataset.agSkeletonReady;
              }
            }
          }
        };

        let panel = document.getElementById(PANEL_ID);
        if (!panel) {
          if (window.__ag_ta_last_panel_el && window.__ag_ta_last_panel_el._agTaResizeObs) {
            try {
              window.__ag_ta_last_panel_el._agTaResizeObs.disconnect();
            } catch (e) {}
            window.__ag_ta_last_panel_el._agTaResizeObs = null;
          }
          panel = document.createElement('div');
          panel.id = PANEL_ID;
          panel.setAttribute('data-ag-token-ui', '1');
          panel.hidden = true;
          window.__ag_ta_last_panel_el = panel;
        } else {
          window.__ag_ta_last_panel_el = panel;
        }
        if (panel.parentElement !== hostParent) hostParent.appendChild(panel);

        if (!modal.__ag_token_click_bound) {
          modal.__ag_token_click_bound = true;
          modal.addEventListener(
            'click',
            (e) => {
              const t = e.target;
              if (!(t instanceof Element) || t.closest('[data-ag-token-ui]')) return;
              if (
                t.closest(
                  '[data-testid="settings-search-input"], button[aria-label="Clear search"], button[aria-label="清除搜索"], button[aria-label="清空搜索"], button[data-ag-orig-aria-label="Clear search"], [data-testid="settings-app-version-copy"], [data-testid="settings-app-version-caption"], [data-testid="settings-upload-debug-bundle-button"], [data-testid="settings-sidebar"] button.hover\\:underline'
                )
              ) {
                return;
              }
              const liveSidebar = modal.querySelector('[data-testid="settings-sidebar"]');
              const clickedSearchOption = t.closest('[data-testid="settings-search-results"] [role="option"]');
              const clickedNav =
                clickedSearchOption ||
                t.closest('[data-testid^="settings-nav-item-"]') ||
                (liveSidebar && liveSidebar.contains(t) && t.closest('.group\\/nav-item, button'));
              if (clickedNav) {
                const wasTokenActive = tabActive || modal.getAttribute('data-ag-token-tab-active') === '1';
                const mobileDrawer = wasTokenActive ? findMobileSettingsDrawer(t) : null;
                clearPendingOpenTokenTab();
                if (wasTokenActive) {
                  setTokenTabActive(modal, false);
                  closeMobileSettingsDrawerDeferred(mobileDrawer);
                }
              }
            },
            true
          );
          modal.addEventListener(
            'keydown',
            (e) => {
              if (e.key !== 'Enter' || e.isComposing) return;
              const t = e.target;
              if (!(t instanceof Element) || !t.matches('[data-testid="settings-search-input"]')) return;
              const hasOption = modal.querySelector('[data-testid="settings-search-results"]:not([hidden]) [role="option"]');
              if (hasOption) {
                const wasTokenActive = tabActive || modal.getAttribute('data-ag-token-tab-active') === '1';
                const mobileDrawer = wasTokenActive ? findMobileSettingsDrawer(t) : null;
                clearPendingOpenTokenTab();
                if (wasTokenActive) {
                  setTokenTabActive(modal, false);
                  closeMobileSettingsDrawerDeferred(mobileDrawer);
                }
              }
            },
            true
          );
        }

        if (pendingOpenTokenTab) {
          clearPendingOpenTokenTab();
          setTokenTabActive(modal, true);
        } else {
          const domTabActive = modal.getAttribute('data-ag-token-tab-active') === '1';
          if (!domTabActive) {
            if (tabActive) {
              tabActive = false;
              hideHmTooltip();
            }
          } else {
            if (modal.__ag_ta_prev_active_nav === undefined) {
              setTokenTabActive(modal, false);
              return;
            }
            tabActive = true;
            if (modal.__ag_ta_prev_active_nav === null && modal.querySelector('[data-testid="settings-sidebar"]')) {
              modal.__ag_ta_prev_active_nav =
                modal.querySelector('[data-testid^="settings-nav-item-"].bg-sidebar-secondary')?.getAttribute('data-testid') || '';
            } else if (typeof modal.__ag_ta_prev_active_nav === 'string') {
              const curNativeActive =
                modal.querySelector('[data-testid^="settings-nav-item-"].bg-sidebar-secondary')?.getAttribute('data-testid') || '';
              if (curNativeActive && curNativeActive !== modal.__ag_ta_prev_active_nav) {
                setTokenTabActive(modal, false);
                return;
              }
            }
          }
          document.getElementById(NAV_BTN_ID)?.setAttribute('data-active', tabActive ? '1' : '0');
          panel.hidden = !tabActive;
        }
      }

      window.__ag_open_token_analytics_tab = () => {
        const modal = findActiveSettingsModal();
        if (modal) {
          syncSettingsModal();
          if (findRightContentMountTarget(modal, findNavMountTarget(modal)?.sidebar)) {
            setTokenTabActive(modal, true);
          } else {
            clearPendingOpenTokenTab();
          }
          return;
        }
        const settingsBtn = document.querySelector('[data-testid="settings-button"]');
        if (!settingsBtn) {
          clearPendingOpenTokenTab();
          return;
        }
        pendingOpenTokenTab = true;
        if (pendingOpenTimer) clearTimeout(pendingOpenTimer);
        pendingOpenTimer = setTimeout(() => {
          pendingOpenTokenTab = false;
          pendingOpenTimer = null;
        }, 1200);
        settingsBtn.click();
      };

      const OWN_TOKEN_SEL =
        '[data-ag-token-ui], [data-ag-metrics-pill], #ag-live-metrics-pill, #ag-live-metrics-tooltip, [data-ag-native-ctx-ext], [data-ag-ext-cli-pill], #ag-ext-cli-tooltip, [data-ag-plugin-ui], [data-ag-sb-ui], [data-ag-quota-ui]';
      const isOwnTokenNode = (n) =>
        n instanceof Element && (Boolean(n.id?.startsWith('ag-')) || Boolean(n.closest?.(OWN_TOKEN_SEL)));
      function isOwnTokenMutation(m) {
        if (m.target instanceof Element && m.target.closest?.(OWN_TOKEN_SEL)) return true;
        if (m.type === 'childList') {
          const addedLen = m.addedNodes.length;
          const removedLen = m.removedNodes.length;
          if (addedLen + removedLen > 0) {
            for (let i = 0; i < addedLen; i++) {
              if (!isOwnTokenNode(m.addedNodes[i])) return false;
            }
            for (let i = 0; i < removedLen; i++) {
              if (!isOwnTokenNode(m.removedNodes[i])) return false;
            }
            return true;
          }
        }
        return false;
      }

      const MODAL_FAST_SKIP_SEL =
        '[data-ag-native-settings-scroll="1"], [data-markdown-root], [data-testid="conversation-view"], [id="antigravity.agentSidePanelInputBox"], .monaco-editor, .monaco-diff-editor, .view-lines, .code-line, .xterm, [data-ag-token-ui], [data-ag-metrics-pill], #ag-live-metrics-pill, #ag-live-metrics-tooltip, [data-ag-native-ctx-ext], [data-ag-ext-cli-pill], #ag-ext-cli-tooltip, [data-ag-plugin-ui], [data-ag-sb-ui], [data-ag-quota-ui]';
      const MODAL_RELEVANT_SEL =
        '.settings-modal-container, .settings-modal-backdrop, [data-testid="settings-sidebar"], [role="dialog"]';

      let syncIsTimeout = false;
      function scheduleModalSync() {
        if (disposed || syncRaf) return;
        if (document.hidden) {
          syncIsTimeout = true;
          syncRaf = setTimeout(() => {
            syncRaf = null;
            syncIsTimeout = false;
            syncSettingsModal();
          }, 16);
          return;
        }
        syncIsTimeout = false;
        syncRaf = requestAnimationFrame(() => {
          syncRaf = null;
          syncSettingsModal();
        });
      }

      const nodeTouchesSettingsModal = (n) =>
        n instanceof Element && (Boolean(n.matches?.(MODAL_RELEVANT_SEL)) || Boolean(n.firstElementChild && n.querySelector?.(MODAL_RELEVANT_SEL)));

      const nodeListTouchesSettingsModal = (nodes) => {
        for (let i = 0; i < nodes.length; i++) {
          if (nodeTouchesSettingsModal(nodes[i])) return true;
        }
        return false;
      };

      function isSettingsModalRelevantMutation(m) {
        const t = m.target;
        const needsUrgentSync = pendingOpenTokenTab || (tabActive && !document.getElementById(PANEL_ID)?.isConnected);
        if (!needsUrgentSync && t instanceof Element && t.closest?.(MODAL_FAST_SKIP_SEL)) return false;
        if (isOwnTokenMutation(m)) return false;
        if (needsUrgentSync) return true;
        if (t instanceof Element && t.closest?.(MODAL_RELEVANT_SEL)) return true;
        if (m.type === 'childList') {
          if (nodeListTouchesSettingsModal(m.addedNodes) || nodeListTouchesSettingsModal(m.removedNodes)) return true;
        }
        return false;
      }

      let modalObserverStarted = false;
      const modalObs =
        typeof MutationObserver !== 'undefined'
          ? new MutationObserver((mutations) => {
              for (let i = 0; i < mutations.length; i++) {
                if (isSettingsModalRelevantMutation(mutations[i])) {
                  scheduleModalSync();
                  break;
                }
              }
            })
          : null;

      function ensureObserverStarted() {
        if (disposed || modalObserverStarted || !modalObs || !document.body) return;
        modalObserverStarted = true;
        modalObs.observe(document.body, { childList: true, subtree: true });
      }

      window.__ag_sync_token_analytics_fn = () => {
        if (disposed) return;
        ensureObserverStarted();
        syncSettingsModal();
      };

      ensureObserverStarted();
      syncSettingsModal();

      window.__ag_cleanup_fns.push(() => {
        disposed = true;
        unbindHmGlobalListeners();
        hmDayByDate.clear();
        activeHmCell = null;
        hmTooltipVisible = false;
        cachedBaseVm = { key: '', payloadRef: null, vm: null };
        modalObs?.disconnect();
        backdropObs?.disconnect();
        const curPanel = document.getElementById(PANEL_ID) || window.__ag_ta_last_panel_el;
        if (curPanel && curPanel._agTaResizeObs) {
          try {
            curPanel._agTaResizeObs.disconnect();
          } catch (e) {}
          curPanel._agTaResizeObs = null;
        }
        window.__ag_ta_last_panel_el = null;
        if (fadeSyncRaf) {
          cancelAnimationFrame(fadeSyncRaf);
          fadeSyncRaf = null;
        }
        if (syncRaf) {
          if (syncIsTimeout) clearTimeout(syncRaf);
          else cancelAnimationFrame(syncRaf);
          syncRaf = null;
        }
        if (pendingOpenTimer) clearTimeout(pendingOpenTimer);
        if (searchDebounceTimer) clearTimeout(searchDebounceTimer);
        for (const entry of pendingRequests.values()) clearTimeout(entry.timer);
        pendingRequests.clear();
        cleanupTokenAnalyticsDom();
      });
    })();
  } else {
    cleanupTokenAnalyticsDom();
  }
  /* __AG_TOKEN_ANALYTICS_JS_END__ */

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
        if (!img || img.closest('[aria-hidden="true"], .inline-pill, [data-ag-metrics-pill], #ag-live-metrics-pill, [data-ag-ext-cli-pill]')) return null;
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

      async function copySelectionWithNativeFallback(selectedText, selectedRange) {
        if (!selectedText) return false;
        try {
          const ae = document.activeElement;
          if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA')) {
            ae.blur();
          }
          const sel = window.getSelection ? window.getSelection() : null;
          if (sel && selectedRange) {
            const curText = sel.rangeCount > 0 ? sel.toString() : '';
            if (!curText) {
              sel.removeAllRanges();
              sel.addRange(selectedRange.cloneRange());
            }
          }
          if (document.execCommand('copy')) {
            return true;
          }
        } catch (e) {}
        return copyText(selectedText);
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
        const target = e.target instanceof Element ? e.target : e.target?.parentElement instanceof Element ? e.target.parentElement : null;
        if (!target) return;
        if (target.closest(`#${MENU_ID}, #${SUBMENU_ID}`)) {
          e.preventDefault();
          return;
        }
        // Antigravity 2.40.0+ 桌面端主窗口由渲染层 React `#root` 与 `window.electronNative.showContextMenu` 派发官方右键菜单；
        // Shift+右键 与穿透区仅关闭已展开的自绘菜单后直接放行（不调 preventDefault / stopImmediatePropagation）。
        if (e.shiftKey) {
          if (menuEl) closeMenu();
          return;
        }
        if (target.closest(PASS_THROUGH_SEL)) {
          if (menuEl) closeMenu();
          return;
        }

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
          if (composer && !target.closest('button, [role="button"], a, [data-ag-metrics-pill], #ag-live-metrics-pill, [data-ag-ext-cli-pill]')) {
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
        const { text: selectedText, range: selectedRange } = getSelectionInside(null);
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
            items.push({ type: 'separator' }, { label: t.copySelection, icon: 'copy', kbd: `${MOD}C`, onSelect: () => copySelectionWithNativeFallback(selectedText, selectedRange) });
          } else if (linkText && linkText !== href) {
            items.push({ label: t.copyLinkText, icon: 'copy', onSelect: () => copyText(linkText) });
          }
          if (imgTarget) items.push({ type: 'separator' }, ...buildImageActionItems(imgTarget, t, { skipDuplicateHref: href }));
        } else if (imgTarget) {
          items.push(...buildImageActionItems(imgTarget, t));
          if (selectedText) {
            items.push({ type: 'separator' }, { label: t.copySelection, icon: 'copy', kbd: `${MOD}C`, onSelect: () => copySelectionWithNativeFallback(selectedText, selectedRange) });
          }
        } else {
          items.push({ label: t.copy, icon: 'copy', kbd: `${MOD}C`, disabled: !selectedText, onSelect: () => copySelectionWithNativeFallback(selectedText, selectedRange) });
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

        const newTabBtn =
          document.querySelector('button[data-testid="side-panel-new-tab-button"]') ||
          (strip &&
            strip.querySelector(
              'button[data-testid="side-panel-new-tab-button"], button[data-testid="side-panel-new-tab"], button[aria-label*="New tab" i], button[aria-label*="新标签"]'
            )) ||
          document.querySelector('button[data-testid="side-panel-new-tab"]');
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

      const isClickableForHoverAction = (el) => {
        if (!el || !el.isConnected) return false;
        const style = window.getComputedStyle?.(el);
        if (style && (style.display === 'none' || style.visibility === 'hidden')) return false;
        const rect = el.getBoundingClientRect?.();
        return Boolean(rect && rect.width >= 4 && rect.height >= 4);
      };

      const isExactNewChatText = (str) => {
        const s = String(str || '').trim().toLowerCase();
        return s === 'new conversation' || s === 'new chat' || s === '新建对话' || s === '新对话';
      };

      const isNonNewChatActionLabel = (str) => {
        const s = String(str || '').trim().toLowerCase();
        if (!s) return false;
        return (
          s.includes('more') ||
          s.includes('menu') ||
          s.includes('option') ||
          s.includes('setting') ||
          s.includes('delete') ||
          s.includes('remove') ||
          s.includes('collapse') ||
          s.includes('expand') ||
          s.includes('pin') ||
          s.includes('unpin') ||
          s.includes('rename') ||
          s.includes('archive') ||
          s.includes('更多') ||
          s.includes('菜单') ||
          s.includes('设置') ||
          s.includes('删除') ||
          s.includes('折叠') ||
          s.includes('展开') ||
          s.includes('置顶') ||
          s.includes('重命名') ||
          s.includes('归档')
        );
      };

      const matchProjectLabel = (text, targetLower, exactOnly) => {
        const clean = String(text || '').trim().toLowerCase();
        if (!clean) return false;
        return exactOnly ? clean === targetLower : clean.includes(targetLower);
      };

      const findProjectRowScope = (hdr) => {
        const p1 = hdr.parentElement;
        if (!p1) return hdr;
        const p2 = p1.parentElement;
        if (p2 && p2.querySelectorAll('[data-testid="project-header"]').length === 1) {
          return p2;
        }
        return p1;
      };

      const tryTriggerProjectNewChat = () => {
        if (!wsName) return false;
        const wsLower = wsName.toLowerCase();
        const headers = Array.from(document.querySelectorAll('[data-testid="project-header"]'));
        for (const exactOnly of [true, false]) {
          for (let i = 0; i < headers.length; i++) {
            const hdr = headers[i];
            if (!matchProjectLabel(hdr.textContent, wsLower, exactOnly)) continue;
            const row = findProjectRowScope(hdr);
            const btns = Array.from(row.querySelectorAll('button, a')).filter((btn) => {
              if (btn === hdr) return false;
              if (btn.matches && btn.matches('a[href^="/c/"]')) return false;
              if (btn.closest && btn.closest('[data-testid^="conversation-row"], a[href^="/c/"]')) return false;
              return true;
            });
            // Pass 1: explicit new-chat label/testid (even if hover-revealed with opacity:0)
            for (const btn of btns) {
              if (!isClickableForHoverAction(btn)) continue;
              const attrMeta = [
                btn.getAttribute('aria-label'),
                btn.getAttribute('title'),
                btn.getAttribute('data-testid')
              ].join(' ');
              if (isNewChatLabel(attrMeta) || isExactNewChatText(btn.textContent)) {
                btn.click();
                return true;
              }
            }
            // Pass 2: fallback icon button, strictly <button> excluding menu/more/collapse/pin/rename/archive controls
            for (const btn of btns) {
              if (btn.tagName !== 'BUTTON') continue;
              if (!isClickableForHoverAction(btn)) continue;
              if (btn.getAttribute('aria-haspopup')) continue;
              const meta = [
                btn.getAttribute('aria-label'),
                btn.getAttribute('title'),
                btn.getAttribute('data-testid'),
                btn.textContent
              ].join(' ');
              if (isNonNewChatActionLabel(meta)) continue;
              if (btn.querySelector('svg')) {
                btn.click();
                return true;
              }
            }
          }
        }
        return false;
      };

      const triggerNewConversationView = () => {
        if (tryTriggerProjectNewChat()) {
          return 'targeted';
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
            return 'fallback';
          }
        }

        const allClickable = document.querySelectorAll('button, a');
        for (let i = 0; i < allClickable.length; i++) {
          const el = allClickable[i];
          if (!isVisibleEl(el)) continue;
          const label = el.getAttribute('aria-label') || el.getAttribute('title') || (el.textContent || '').trim();
          if (isNewChatLabel(label)) {
            el.click();
            return 'fallback';
          }
        }

        try {
          if (window.location && window.location.pathname !== '/') {
            window.history.pushState({}, '', '/');
            window.dispatchEvent(new PopStateEvent('popstate'));
            return 'fallback';
          }
        } catch (e) {}
        return 'none';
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

      const triggerResult = triggerNewConversationView();
      let retriedWorkspaceSelect = triggerResult === 'targeted' || !wsName;

      let pollCount = 0;
      const pollForFreshComposer = () => {
        pollCount += 1;
        const pathname = String((window.location && window.location.pathname) || '');
        const onOldConversation =
          Boolean(initialConvoPath && pathname === initialConvoPath) && !document.querySelector('.agy-home');
        const editable = onOldConversation ? null : findMainNewChatEditor();
        if (editable) {
          if (!retriedWorkspaceSelect) {
            retriedWorkspaceSelect = true;
            if (tryTriggerProjectNewChat()) {
              setTimeout(pollForFreshComposer, 160);
              return;
            }
          }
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
