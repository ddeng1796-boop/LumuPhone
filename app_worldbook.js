// ===== app_worldbook.js — 世界书核心引擎 UI + 多剧本条目 + 持久化 =====
(function () {
  "use strict";

  const APP_ID = "worldbook";
  const VIEW_ID = "view-worldbook";
  const TITLE = "世界书";
  const STORAGE_KEY = "worldbookProfiles";

  /** App 专属提示词模块 */
  const APP_PROMPT_ITEMS = [
    {
      key: "moments",
      title: "朋友圈",
      hint: "开关可自由开/关；全关则朋友圈无专属提示词。",
    },
    {
      key: "weibo",
      title: "微博",
      hint: "开关可自由开/关；全关则微博无专属提示词。",
    },
    {
      key: "x",
      title: "推特",
      hint: "开关可自由开/关；全关则推特无专属提示词。",
    },
    {
      key: "taobao",
      title: "淘宝",
      hint: "开关可自由开/关；全关则淘宝无专属提示词。",
    },
  ];

  // ---------- 数据模型：模块 = 多条目数组 ----------
  function newEntry(text, isActive) {
    return {
      id: "wbe_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7),
      text: typeof text === "string" ? text : "",
      isActive: !!isActive,
      createdAt: Date.now(),
    };
  }

  function emptyPromptModules() {
    const o = {};
    APP_PROMPT_ITEMS.forEach(function (item) {
      o[item.key] = [newEntry("", false)];
    });
    return o;
  }

  /** 将旧版 string / 新版 array 统一为 entry[]；开关完全独立，允许全部关闭 */
  function normalizeModuleEntries(raw) {
    var list = [];
    if (typeof raw === "string") {
      list = [newEntry(raw, true)];
    } else if (Array.isArray(raw)) {
      list = raw.map(function (item, idx) {
        if (typeof item === "string") {
          return newEntry(item, idx === 0);
        }
        if (item && typeof item === "object") {
          return {
            id: item.id || newEntry().id,
            text: typeof item.text === "string" ? item.text : String(item.content || item.value || ""),
            isActive: !!item.isActive,
            createdAt: item.createdAt || Date.now(),
          };
        }
        return newEntry("", false);
      });
    } else if (raw && typeof raw === "object" && typeof raw.text === "string") {
      list = [newEntry(raw.text, true)];
    }
    // 允许空列表与全关；不强制激活任何条目
    if (!list.length) list = [newEntry("", false)];
    return list;
  }

  function createProfile(name) {
    return {
      id: "wb_" + Date.now() + "_" + Math.random().toString(36).slice(2, 8),
      name: name || "默认方案",
      globalLore: "",
      prompts: emptyPromptModules(),
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
  }

  function normalizeProfile(p) {
    if (!p || typeof p !== "object") return createProfile("默认方案");
    const out = {
      id: p.id || createProfile().id,
      name: String(p.name || "未命名方案").trim() || "未命名方案",
      globalLore: typeof p.globalLore === "string" ? p.globalLore : "",
      prompts: emptyPromptModules(),
      createdAt: p.createdAt || Date.now(),
      updatedAt: p.updatedAt || Date.now(),
    };
    const src = p.prompts && typeof p.prompts === "object" ? p.prompts : {};
    APP_PROMPT_ITEMS.forEach(function (item) {
      out.prompts[item.key] = normalizeModuleEntries(src[item.key]);
    });
    return out;
  }

  /**
   * localStorage.worldbookProfiles:
   * {
   *   profiles: [{ id, name, globalLore, prompts: { moments: Entry[], ... } }],
   *   currentActiveProfileId, activeId, updatedAt
   * }
   * Entry: { id, text, isActive, createdAt }
   */
  function defaultStore() {
    const first = createProfile("默认方案");
    return {
      profiles: [first],
      currentActiveProfileId: first.id,
      activeId: first.id,
      updatedAt: Date.now(),
    };
  }

  function resolveActiveId(store) {
    if (!store || typeof store !== "object") return null;
    return store.currentActiveProfileId || store.activeId || null;
  }

  function syncActiveIdFields(store, id) {
    store.currentActiveProfileId = id;
    store.activeId = id;
    return store;
  }

  function loadWorldbookProfiles() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw == null || raw === "" || raw === "undefined" || raw === "null") {
        return defaultStore();
      }
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return defaultStore();
      }
      let list = Array.isArray(parsed.profiles) ? parsed.profiles : [];
      list = list.map(normalizeProfile);
      if (!list.length) {
        const d = defaultStore();
        list = d.profiles;
        syncActiveIdFields(parsed, d.currentActiveProfileId);
      }
      let activeId = resolveActiveId(parsed);
      if (!list.some(function (p) { return p.id === activeId; })) {
        activeId = list[0].id;
      }
      return {
        profiles: list,
        currentActiveProfileId: activeId,
        activeId: activeId,
        updatedAt: parsed.updatedAt || 0,
      };
    } catch (e) {
      console.warn("[worldbook] load failed, use default", e);
      return defaultStore();
    }
  }

  function saveWorldbookProfiles(data) {
    try {
      const safe =
        data && typeof data === "object" && !Array.isArray(data)
          ? data
          : defaultStore();
      if (!Array.isArray(safe.profiles)) safe.profiles = [];
      safe.profiles = safe.profiles.map(normalizeProfile);
      if (!safe.profiles.length) {
        const d = defaultStore();
        safe.profiles = d.profiles;
        syncActiveIdFields(safe, d.currentActiveProfileId);
      }
      let activeId = resolveActiveId(safe);
      if (!safe.profiles.some(function (p) { return p.id === activeId; })) {
        activeId = safe.profiles[0].id;
      }
      syncActiveIdFields(safe, activeId);
      safe.updatedAt = Date.now();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(safe));
      worldbookProfiles = safe;
      window.worldbookProfiles = safe;
      window.currentActiveProfileId = activeId;
      return true;
    } catch (e) {
      console.warn("[worldbook] save failed", e);
      return false;
    }
  }

  let worldbookProfiles = loadWorldbookProfiles();
  window.worldbookProfiles = worldbookProfiles;
  window.loadWorldbookProfiles = loadWorldbookProfiles;
  window.saveWorldbookProfiles = saveWorldbookProfiles;

  function getActiveProfile() {
    const store = worldbookProfiles || loadWorldbookProfiles();
    let p = (store.profiles || []).find(function (x) {
      return x.id === resolveActiveId(store);
    });
    if (!p) {
      p = (store.profiles && store.profiles[0]) || createProfile("默认方案");
      syncActiveIdFields(store, p.id);
      if (!store.profiles || !store.profiles.length) store.profiles = [p];
      saveWorldbookProfiles(store);
    }
    return p;
  }

  /** 读取某模块当前生效（isActive）条目文本，供其他 App 取提示词 */
  function getActivePromptText(moduleKey) {
    try {
      const p = getActiveProfile();
      const list = (p.prompts && p.prompts[moduleKey]) || [];
      const active = list.find(function (e) { return e && e.isActive; });
      if (active) return String(active.text || "");
      return "";
    } catch (e) {
      return "";
    }
  }

  function toast(msg) {
    if (typeof showIosToast === "function") {
      try {
        showIosToast(msg);
        return;
      } catch (e) {}
    }
    console.log("[worldbook]", msg);
  }

  function escapeHtml(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // ---------- 与设置 App 1:1 对齐的 List Group 样式 ----------
  function injectStyles() {
    var el = document.getElementById("worldbook-styles");
    if (el) el.remove();
    const style = document.createElement("style");
    style.id = "worldbook-styles";
    // 禁止私设 font-family：全部 inherit / var(--main-font-family)，跟随系统字体切换
    style.textContent = [
      "#view-worldbook{font-family:inherit!important;background:var(--ios-bg,#f2f2f7)!important;border:none!important;}",
      "#view-worldbook,#view-worldbook *{font-family:inherit!important;}",
      "#view-worldbook *{box-sizing:border-box;}",
      /* 顶栏：同设置毛玻璃 */
      "#view-worldbook .wb-nav{height:48px;display:flex;align-items:center;justify-content:center;padding:0 14px;background:rgba(255,255,255,0.65);backdrop-filter:var(--ios-blur,blur(20px));-webkit-backdrop-filter:var(--ios-blur,blur(20px));border:none;border-bottom:var(--ios-border,0.5px solid rgba(0,0,0,0.05));flex-shrink:0;position:sticky;top:0;z-index:100;}",
      "#view-worldbook .wb-nav-title{font-size:16px;font-weight:800;color:#1e293b;letter-spacing:-0.2px;}",
      /* 滚动区：与 #settings-scroller 一致 */
      "#view-worldbook .wb-scroll{flex:1;overflow-y:auto;padding:8px 10px 28px;-webkit-overflow-scrolling:touch;background:var(--ios-bg,#f2f2f7);border:none;}",
      "#view-worldbook .wb-scroll-inner{width:100%;max-width:100%;margin:0 auto;}",
      /* 外层白卡片：等同设置 bg-white rounded-2xl p-2 shadow-sm */
      "#view-worldbook .wb-outer-card{background:var(--ios-card,rgba(255,255,255,0.85));border-radius:14px;box-shadow:var(--ios-shadow,0 4px 12px rgba(0,0,0,0.05));border:none;padding:8px;display:flex;flex-direction:column;gap:8px;color:#475569;font-size:10px;}",
      "#view-worldbook .wb-section-label{font-size:10px;font-weight:700;color:#94a3b8;padding:4px 4px 2px;letter-spacing:0.2px;}",
      /* 分组条目：等同设置 border-slate-100 rounded-xl overflow-hidden */
      "#view-worldbook .wb-list{display:flex;flex-direction:column;gap:8px;margin:0;border:none;background:transparent;box-shadow:none;padding:0;}",
      "#view-worldbook .wb-acc-item{background:var(--ios-card,rgba(255,255,255,0.85));border-radius:14px;border:none;box-shadow:var(--ios-shadow,0 4px 12px rgba(0,0,0,0.05));overflow:hidden;}",
      /* 折叠头：等同设置 w-full bg-slate-50 p-3 flex justify-between */
      "#view-worldbook .wb-acc-head{display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;padding:12px;min-height:44px;border:none;background:#f8fafc;cursor:pointer;text-align:left;color:#1e293b;}",
      "#view-worldbook .wb-acc-head:active{background:#f1f5f9;}",
      "#view-worldbook .wb-acc-title{font-size:12px;font-weight:800;color:#1e293b;flex:1;min-width:0;display:flex;align-items:center;gap:6px;}",
      "#view-worldbook .wb-acc-meta{font-size:10px;font-weight:600;color:#94a3b8;margin-right:2px;flex-shrink:0;}",
      "#view-worldbook .wb-acc-chevron{width:16px;height:16px;color:#94a3b8;flex-shrink:0;transition:transform 0.2s ease;}",
      "#view-worldbook .wb-acc-item.is-open .wb-acc-chevron{transform:rotate(180deg);}",
      /* 展开区：等同设置 p-3 bg-white space-y-2 */
      "#view-worldbook .wb-acc-body{display:none;padding:12px;background:#ffffff;border:none;border-top:0.5px solid rgba(0,0,0,0.05);}",
      "#view-worldbook .wb-acc-item.is-open .wb-acc-body{display:block;}",
      /* 剧本行：顶栏左文字 + 右开关垂直居中，下方 textarea */
      "#view-worldbook .wb-entry{background:transparent;border:none;border-radius:0;padding:0 0 10px;margin:0 0 10px;border-bottom:0.5px solid rgba(0,0,0,0.05);}",
      "#view-worldbook .wb-entry:last-of-type{border-bottom:none;margin-bottom:4px;padding-bottom:4px;}",
      "#view-worldbook .wb-entry-top{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:32px;margin:0;padding:0;}",
      "#view-worldbook .wb-entry-label{font-size:10px;font-weight:700;color:#334155;flex:1;min-width:0;line-height:1.3;}",
      "#view-worldbook .wb-entry-label .wb-on{color:#34c759;font-weight:700;}",
      "#view-worldbook .wb-entry-actions{display:flex;align-items:center;justify-content:flex-end;gap:10px;flex-shrink:0;margin-left:auto;}",
      /* Textarea 质感（任务 3） */
      "#view-worldbook .wb-textarea{width:100%;min-height:100px;background-color:rgba(0,0,0,0.03);border:1px solid rgba(0,0,0,0.05);border-radius:8px;padding:12px;margin-top:8px;color:inherit;resize:vertical;outline:none;font-size:10px;line-height:1.5;box-shadow:none;font-family:inherit!important;}",
      "#view-worldbook .wb-textarea:focus{border:1px solid var(--ios-blue,#007aff);box-shadow:none;}",
      "#view-worldbook .wb-entry-del{border:none;background:transparent;color:#f43f5e;font-size:10px;font-weight:700;cursor:pointer;padding:4px 2px;border-radius:6px;}",
      "#view-worldbook .wb-entry-del:active{opacity:0.7;}",
      /* iOS Toggle：靠右、与文字同行垂直居中 */
      "#view-worldbook .wb-switch{position:relative;width:46px;height:28px;flex-shrink:0;display:inline-block;vertical-align:middle;}",
      "#view-worldbook .wb-switch input{opacity:0;width:0;height:0;position:absolute;}",
      "#view-worldbook .wb-switch-slider{position:absolute;cursor:pointer;inset:0;background:#e9e9eb;border-radius:28px;transition:background 0.2s ease;border:none;}",
      "#view-worldbook .wb-switch-slider:before{content:'';position:absolute;height:24px;width:24px;left:2px;top:2px;background:#fff;border-radius:50%;box-shadow:0 1px 3px rgba(0,0,0,0.2);transition:transform 0.2s ease;}",
      "#view-worldbook .wb-switch input:checked + .wb-switch-slider{background:#34c759;}",
      "#view-worldbook .wb-switch input:checked + .wb-switch-slider:before{transform:translateX(18px);}",
      /* 添加按钮：同设置 slate 风格 */
      "#view-worldbook .wb-add-entry{width:100%;height:36px;border:none;border-radius:12px;background:#f1f5f9;color:var(--ios-blue,#007aff);font-size:10px;font-weight:800;cursor:pointer;margin-top:4px;}",
      "#view-worldbook .wb-add-entry:active{opacity:0.85;background:#e2e8f0;}",
      "#view-worldbook .wb-hint{margin:6px 0 0;font-size:9px;line-height:1.35;color:#94a3b8;border:none;}",
      "#view-worldbook .wb-footer-tip{text-align:center;font-size:9px;color:#94a3b8;padding:8px 4px 0;border:none;}",
    ].join("\n");
    document.head.appendChild(style);
  }

  // ---------- UI 构建（复刻设置 List Group） ----------
  function buildEntryHtml(moduleKey, entry, index) {
    var label = "剧本 " + (index + 1);
    return (
      '<div class="wb-entry" data-wb-entry-id="' +
      escapeHtml(entry.id) +
      '" data-wb-module="' +
      escapeHtml(moduleKey) +
      '">' +
      /* 第一行：左标题，右 Toggle（绝对靠右垂直居中，不与 textarea 挤） */
      '<div class="wb-entry-top">' +
      '<span class="wb-entry-label">' +
      label +
      (entry.isActive ? ' <span class="wb-on">· 生效中</span>' : "") +
      "</span>" +
      '<div class="wb-entry-actions">' +
      '<button type="button" class="wb-entry-del" data-wb-del-entry="' +
      escapeHtml(entry.id) +
      '" data-wb-module="' +
      escapeHtml(moduleKey) +
      '">删除</button>' +
      '<label class="wb-switch" title="启用/关闭">' +
      '<input type="checkbox" class="wb-entry-switch" data-wb-module="' +
      escapeHtml(moduleKey) +
      '" data-wb-entry-id="' +
      escapeHtml(entry.id) +
      '"' +
      (entry.isActive ? " checked" : "") +
      " />" +
      '<span class="wb-switch-slider"></span>' +
      "</label>" +
      "</div></div>" +
      '<textarea class="wb-textarea wb-entry-text" data-wb-module="' +
      escapeHtml(moduleKey) +
      '" data-wb-entry-id="' +
      escapeHtml(entry.id) +
      '" placeholder="填写该剧本条目的提示词…" rows="4">' +
      escapeHtml(entry.text || "") +
      "</textarea>" +
      "</div>"
    );
  }

  function buildModuleBodyHtml(moduleKey, profile) {
    var list = (profile.prompts && profile.prompts[moduleKey]) || [];
    list = normalizeModuleEntries(list);
    var items = list
      .map(function (e, i) {
        return buildEntryHtml(moduleKey, e, i);
      })
      .join("");
    var hint = "";
    APP_PROMPT_ITEMS.forEach(function (it) {
      if (it.key === moduleKey) hint = it.hint;
    });
    return (
      items +
      '<button type="button" class="wb-add-entry" data-wb-add-entry="' +
      escapeHtml(moduleKey) +
      '">+ 添加新剧本条目</button>' +
      '<p class="wb-hint">' +
      escapeHtml(hint) +
      "</p>"
    );
  }

  function countActiveMeta(moduleKey, profile) {
    var list = (profile.prompts && profile.prompts[moduleKey]) || [];
    var n = 0;
    list.forEach(function (e) { if (e && e.isActive) n++; });
    return list.length + " 条" + (n ? " · " + n + " 开" : "");
  }

  function buildShellHtml() {
    const p = getActiveProfile();
    // 与设置 App 相同：外层卡片 + 内部分组折叠块
    const accHtml = APP_PROMPT_ITEMS.map(function (item) {
      var icon = "book-open";
      if (item.key === "moments") icon = "image";
      else if (item.key === "weibo") icon = "flame";
      else if (item.key === "x") icon = "at-sign";
      else if (item.key === "taobao") icon = "shopping-bag";
      return (
        '<div class="wb-acc-item" data-wb-acc="' +
        item.key +
        '">' +
        '<button type="button" class="wb-acc-head" data-wb-acc-toggle="' +
        item.key +
        '">' +
        '<span class="wb-acc-title">' +
        '<i data-lucide="' +
        icon +
        '" class="w-4 h-4"></i> ' +
        escapeHtml(item.title) +
        " 提示词</span>" +
        '<span class="wb-acc-meta" data-wb-acc-meta="' +
        item.key +
        '">' +
        escapeHtml(countActiveMeta(item.key, p)) +
        "</span>" +
        '<i data-lucide="chevron-down" class="wb-acc-chevron"></i>' +
        "</button>" +
        '<div class="wb-acc-body" id="wb-acc-body-' +
        item.key +
        '">' +
        buildModuleBodyHtml(item.key, p) +
        "</div></div>"
      );
    }).join("");

    return (
      '<div class="wb-nav"><span class="wb-nav-title">' +
      TITLE +
      "</span></div>" +
      '<div class="wb-scroll no-scrollbar">' +
      '<div class="wb-scroll-inner">' +
      '<div class="wb-outer-card">' +
      '<div class="wb-section-label">App 专属提示词</div>' +
      '<div class="wb-list" id="wb-acc-list">' +
      accHtml +
      "</div>" +
      "</div>" +
      '<p class="wb-footer-tip">修改自动保存 · 开关可自由开关 · 全关则该 App 无提示词</p>' +
      "</div></div>"
    );
  }

  function refreshProfileSelect() {
    const sel = document.getElementById("wb-profile-select");
    if (!sel) return;
    const store = worldbookProfiles || loadWorldbookProfiles();
    const list = store.profiles || [];
    const aid = resolveActiveId(store);
    sel.innerHTML = list
      .map(function (p) {
        return (
          '<option value="' +
          escapeHtml(p.id) +
          '"' +
          (p.id === aid ? " selected" : "") +
          ">" +
          escapeHtml(p.name) +
          "</option>"
        );
      })
      .join("");
  }

  function refreshModuleBodies(keepOpenKeys) {
    const p = getActiveProfile();
    const openSet = {};
    (keepOpenKeys || []).forEach(function (k) {
      openSet[k] = true;
    });
    // 若未传入，保留当前打开状态
    if (!keepOpenKeys) {
      document.querySelectorAll("#view-worldbook .wb-acc-item.is-open").forEach(function (el) {
        var k = el.getAttribute("data-wb-acc");
        if (k) openSet[k] = true;
      });
    }
    APP_PROMPT_ITEMS.forEach(function (item) {
      var body = document.getElementById("wb-acc-body-" + item.key);
      if (body) body.innerHTML = buildModuleBodyHtml(item.key, p);
      var meta = document.querySelector('#view-worldbook [data-wb-acc-meta="' + item.key + '"]');
      if (meta) meta.textContent = countActiveMeta(item.key, p);
      var itemEl = document.querySelector('#view-worldbook .wb-acc-item[data-wb-acc="' + item.key + '"]');
      if (itemEl) {
        if (openSet[item.key]) itemEl.classList.add("is-open");
        else itemEl.classList.remove("is-open");
      }
    });
    bindModuleEvents(document.getElementById(VIEW_ID));
  }

  function fillFormFromActive() {
    // 极简 UI：仅刷新 App 专属提示词手风琴列表
    refreshModuleBodies();
  }

  function getModuleEntries(profile, moduleKey) {
    if (!profile.prompts) profile.prompts = emptyPromptModules();
    profile.prompts[moduleKey] = normalizeModuleEntries(profile.prompts[moduleKey]);
    return profile.prompts[moduleKey];
  }

  function updateProfileInStore(profile) {
    const store = worldbookProfiles || loadWorldbookProfiles();
    profile.updatedAt = Date.now();
    const idx = store.profiles.findIndex(function (x) {
      return x.id === profile.id;
    });
    if (idx >= 0) store.profiles[idx] = profile;
    else store.profiles.push(profile);
    syncActiveIdFields(store, profile.id);
    saveWorldbookProfiles(store);
  }

  function persistGlobalLore() {
    const p = getActiveProfile();
    const lore = document.getElementById("wb-global-lore");
    p.globalLore = lore ? lore.value : p.globalLore || "";
    updateProfileInStore(p);
  }

  function persistEntryText(moduleKey, entryId, text) {
    const p = getActiveProfile();
    const list = getModuleEntries(p, moduleKey);
    const e = list.find(function (x) {
      return x.id === entryId;
    });
    if (!e) return;
    e.text = text;
    updateProfileInStore(p);
  }

  /** 独立开关：checked=true 激活该条（同模块其余关闭）；checked=false 仅关自己，允许全关 */
  function setEntryActiveState(moduleKey, entryId, active) {
    const p = getActiveProfile();
    const list = getModuleEntries(p, moduleKey);
    var found = false;
    list.forEach(function (e) {
      if (e.id === entryId) {
        e.isActive = !!active;
        found = true;
      } else if (active) {
        e.isActive = false;
      }
    });
    if (!found) return;
    updateProfileInStore(p);
    refreshModuleBodies();
    toast(active ? "已启用该剧本" : "已关闭该剧本");
  }

  function setActiveEntry(moduleKey, entryId) {
    setEntryActiveState(moduleKey, entryId, true);
  }

  function addEntry(moduleKey) {
    const p = getActiveProfile();
    const list = getModuleEntries(p, moduleKey);
    var e = newEntry("", false);
    list.push(e);
    updateProfileInStore(p);
    refreshModuleBodies(
      APP_PROMPT_ITEMS.map(function (it) {
        return it.key;
      }).filter(function (k) {
        if (k === moduleKey) return true;
        var el = document.querySelector('#view-worldbook .wb-acc-item[data-wb-acc="' + k + '"]');
        return el && el.classList.contains("is-open");
      })
    );
    var itemEl = document.querySelector('#view-worldbook .wb-acc-item[data-wb-acc="' + moduleKey + '"]');
    if (itemEl) itemEl.classList.add("is-open");
    toast("已添加剧本条目");
  }

  function deleteEntry(moduleKey, entryId) {
    const p = getActiveProfile();
    var list = getModuleEntries(p, moduleKey);
    if (list.length <= 1) {
      toast("至少保留一个条目");
      return;
    }
    list = list.filter(function (e) {
      return e.id !== entryId;
    });
    p.prompts[moduleKey] = list;
    updateProfileInStore(p);
    refreshModuleBodies();
    toast("已删除条目");
  }

  function switchProfile(id) {
    try {
      persistGlobalLore();
    } catch (e) {}
    const store = worldbookProfiles || loadWorldbookProfiles();
    if (!store.profiles.some(function (p) {
      return p.id === id;
    }))
      return;
    syncActiveIdFields(store, id);
    saveWorldbookProfiles(store);
    fillFormFromActive();
    document.querySelectorAll("#view-worldbook .wb-acc-item.is-open").forEach(function (el) {
      el.classList.remove("is-open");
    });
  }

  function createNewProfile() {
    try {
      persistGlobalLore();
    } catch (e) {}
    var name = "新方案 " + ((worldbookProfiles.profiles || []).length + 1);
    if (typeof showIOSConfirm === "function") {
      // 用简单 prompt 起名；无则默认名
      try {
        var input = window.prompt("请输入新方案名称", name);
        if (input === null) return;
        name = String(input).trim() || name;
      } catch (e2) {}
    } else {
      try {
        var input2 = window.prompt("请输入新方案名称", name);
        if (input2 === null) return;
        name = String(input2).trim() || name;
      } catch (e3) {
        name = "新方案 " + Date.now().toString().slice(-4);
      }
    }
    const store = worldbookProfiles || loadWorldbookProfiles();
    const p = createProfile(name);
    store.profiles.push(p);
    syncActiveIdFields(store, p.id);
    saveWorldbookProfiles(store);
    fillFormFromActive();
    toast("已新建方案：" + name);
  }

  function deleteActiveProfile() {
    const store = worldbookProfiles || loadWorldbookProfiles();
    if (!store.profiles || store.profiles.length <= 1) {
      toast("至少保留一个方案");
      return;
    }
    const cur = getActiveProfile();
    var doDel = function () {
      store.profiles = store.profiles.filter(function (p) {
        return p.id !== cur.id;
      });
      syncActiveIdFields(store, store.profiles[0].id);
      saveWorldbookProfiles(store);
      fillFormFromActive();
      toast("已删除方案");
    };
    if (typeof showIOSConfirm === "function") {
      showIOSConfirm(
        "删除方案",
        "确定删除方案「" + cur.name + "」？此操作不可撤销。",
        doDel,
        { confirmText: "删除", destructive: true }
      );
    } else {
      doDel();
    }
  }

  function toggleAccordion(key) {
    const item = document.querySelector(
      '#view-worldbook .wb-acc-item[data-wb-acc="' + key + '"]'
    );
    if (!item) return;
    item.classList.toggle("is-open");
    if (typeof lucide !== "undefined") {
      try {
        lucide.createIcons({ nodes: item.querySelectorAll("[data-lucide]") });
      } catch (e) {}
    }
  }

  function bindModuleEvents(root) {
    if (!root) return;

    root.querySelectorAll(".wb-entry-text").forEach(function (ta) {
      if (ta._wbBound) return;
      ta._wbBound = true;
      var mod = ta.getAttribute("data-wb-module");
      var eid = ta.getAttribute("data-wb-entry-id");
      ta.addEventListener("input", function () {
        persistEntryText(mod, eid, ta.value);
      });
      ta.addEventListener("blur", function () {
        persistEntryText(mod, eid, ta.value);
      });
    });

    root.querySelectorAll(".wb-entry-switch").forEach(function (sw) {
      if (sw._wbBound) return;
      sw._wbBound = true;
      sw.addEventListener("change", function () {
        var mod = sw.getAttribute("data-wb-module");
        var eid = sw.getAttribute("data-wb-entry-id");
        // 完全自由：开=绿、关=灰；唯一一条也可关掉 → 该 App 提示词为空
        setEntryActiveState(mod, eid, !!sw.checked);
      });
    });

    root.querySelectorAll("[data-wb-del-entry]").forEach(function (btn) {
      if (btn._wbBound) return;
      btn._wbBound = true;
      btn.addEventListener("click", function (e) {
        try {
          e.preventDefault();
          e.stopPropagation();
        } catch (e0) {}
        var mod = btn.getAttribute("data-wb-module");
        var eid = btn.getAttribute("data-wb-del-entry");
        if (typeof showIOSConfirm === "function") {
          showIOSConfirm("删除条目", "确定删除这条剧本设定？", function () {
            deleteEntry(mod, eid);
          }, { confirmText: "删除", destructive: true });
        } else {
          deleteEntry(mod, eid);
        }
      });
    });

    root.querySelectorAll("[data-wb-add-entry]").forEach(function (btn) {
      if (btn._wbBound) return;
      btn._wbBound = true;
      btn.addEventListener("click", function (e) {
        try {
          e.preventDefault();
          e.stopPropagation();
        } catch (e0) {}
        addEntry(btn.getAttribute("data-wb-add-entry"));
      });
    });
  }

  function bindUiEvents(root) {
    if (!root || root._wbUiBound) return;
    root._wbUiBound = true;

    // 手风琴：点击条目标题展开/收起
    root.addEventListener("click", function (e) {
      var t = e.target;
      if (!t) return;
      var toggle = t.closest ? t.closest("[data-wb-acc-toggle]") : null;
      if (toggle && root.contains(toggle)) {
        e.preventDefault();
        toggleAccordion(toggle.getAttribute("data-wb-acc-toggle"));
      }
    });

    bindModuleEvents(root);
  }

  function saveGlobalSettings() {
    try {
      persistGlobalLore();
      return true;
    } catch (e) {
      return false;
    }
  }

  function renderWorldbookUi() {
    injectStyles();
    const el = ensureShellDom();
    // 设置同款 List Group：外层卡片 + 无旧方案/世界观节点
    var needRebuild =
      !el.querySelector(".wb-scroll") ||
      !el.querySelector("#wb-acc-list") ||
      !el.querySelector(".wb-scroll-inner") ||
      !el.querySelector(".wb-outer-card") ||
      !!el.querySelector("#wb-profile-select") ||
      !!el.querySelector("#wb-global-lore");
    if (needRebuild) {
      el.innerHTML = buildShellHtml();
      el._wbUiBound = false;
    }
    bindUiEvents(el);
    worldbookProfiles = loadWorldbookProfiles();
    window.worldbookProfiles = worldbookProfiles;
    fillFormFromActive();
    if (typeof lucide !== "undefined") {
      try {
        lucide.createIcons({ nodes: el.querySelectorAll("[data-lucide]") });
      } catch (e) {
        try {
          lucide.createIcons();
        } catch (e2) {}
      }
    }
  }

  // ---------- Shell 挂载 ----------
  function ensureShellRegistry() {
    if (!window.__lumuAppShells) window.__lumuAppShells = {};
    if (typeof window.__lumuOpenAppShell !== "function") {
      window.__lumuOpenAppShell = function (appName) {
        const map = window.__lumuAppShells || {};
        const entry = map[appName];
        if (!entry || typeof entry.open !== "function") return false;
        entry.open();
        return true;
      };
    }
  }

  function applyShellLayout(el, visible) {
    if (!el) return;
    el.setAttribute("data-lumu-app-shell", APP_ID);
    el.style.position = "absolute";
    el.style.top = "0";
    el.style.left = "0";
    el.style.width = "100%";
    el.style.height = "100%";
    el.style.backgroundColor = "#f2f2f7";
    el.style.zIndex = "9999";
    el.style.overflowY = "auto";
    el.style.boxSizing = "border-box";
    el.style.border = "none";
    el.style.display = visible ? "flex" : "none";
    el.style.flexDirection = "column";
  }

  function ensureShellDom() {
    let el = document.getElementById(VIEW_ID);
    const host = document.getElementById("phone-screen") || document.body;

    if (!el) {
      el = document.createElement("div");
      el.id = VIEW_ID;
      el.className = "lumu-app-shell worldbook-shell";
      applyShellLayout(el, false);
      el.innerHTML = buildShellHtml();
      host.appendChild(el);
    } else {
      if (host && el.parentNode !== host) {
        try {
          host.appendChild(el);
        } catch (eMove) {}
      }
      if (!el.querySelector(".wb-scroll")) {
        el.innerHTML = buildShellHtml();
        el._wbUiBound = false;
      }
      if (el.style.display !== "flex" && el.style.display !== "block") {
        applyShellLayout(el, false);
      }
    }
    return el;
  }

  function hideHomescreen() {
    try {
      const lock = document.getElementById("view-lockscreen");
      const home = document.getElementById("view-homescreen");
      if (lock) lock.classList.add("hidden");
      if (home) {
        home.classList.add("hidden");
        home.style.display = "none";
      }
    } catch (e) {}
  }

  function openShell() {
    console.log("点击了世界书");
    try {
      worldbookProfiles = loadWorldbookProfiles();
      window.worldbookProfiles = worldbookProfiles;
    } catch (eLoad) {
      try {
        worldbookProfiles = defaultStore();
        window.worldbookProfiles = worldbookProfiles;
      } catch (eDef) {
        console.error("[worldbook] default store failed", eDef);
      }
    }

    try {
      injectStyles();
    } catch (eCss) {
      console.error("[worldbook] injectStyles failed", eCss);
    }

    var el = null;
    try {
      el = ensureShellDom();
    } catch (eDom) {
      console.error("[worldbook] ensureShellDom failed", eDom);
    }
    if (!el) {
      console.error("[worldbook] shell element missing");
      return null;
    }

    try {
      hideHomescreen();
    } catch (eHide) {}

    try {
      el.classList.remove("hidden");
      applyShellLayout(el, true);
    } catch (eShow) {
      el.style.display = "flex";
      el.style.zIndex = "9999";
      el.style.backgroundColor = "#f2f2f7";
    }

    // 每次打开强制按新结构重建，避免旧壳残留
    try {
      el.innerHTML = buildShellHtml();
      el._wbUiBound = false;
      renderWorldbookUi();
    } catch (eUi) {
      console.error("[worldbook] render UI failed", eUi);
    }

    try {
      if (typeof activeApp !== "undefined") activeApp = APP_ID;
      else window.activeApp = APP_ID;
    } catch (eApp) {
      window.activeApp = APP_ID;
    }
    return el;
  }

  function closeShell() {
    try {
      persistGlobalLore();
    } catch (e) {}
    const el = document.getElementById(VIEW_ID);
    if (!el) return;
    el.classList.add("hidden");
    el.style.display = "none";
  }

  window.renderWorldbook = function () {
    openShell();
  };
  window.getActiveWorldbookProfile = getActiveProfile;
  window.saveWorldbookGlobalSettings = saveGlobalSettings;
  window.getActiveWorldbookPrompt = getActivePromptText;
  window.currentActiveProfileId = resolveActiveId(worldbookProfiles);

  ensureShellRegistry();
  window.__lumuAppShells[APP_ID] = { open: openShell, close: closeShell };
  window.openWorldbookShell = openShell;
  window.closeWorldbookShell = closeShell;

  function boot() {
    injectStyles();
    ensureShellDom();
    worldbookProfiles = loadWorldbookProfiles();
    window.worldbookProfiles = worldbookProfiles;
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
  window.addEventListener("load", function () {
    ensureShellDom();
  });
})();
