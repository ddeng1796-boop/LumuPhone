// ===== app_settings.js — 设置面板：导入导出、壁纸、字体、图标、API =====

    function getActiveApi() {
      return apiConfigs.find(c => c.id === activeApiId) || apiConfigs[0];
    }

    function ensureAppConfig() {
      const merged = JSON.parse(JSON.stringify(DEFAULT_APP_CONFIG));
      if (appConfigData && typeof appConfigData === "object") {
        Object.keys(DEFAULT_APP_CONFIG).forEach(id => {
          if (appConfigData[id] && typeof appConfigData[id] === "object") {
            merged[id] = {
              name: appConfigData[id].name || DEFAULT_APP_CONFIG[id].name,
              iconLucide: appConfigData[id].iconLucide || DEFAULT_APP_CONFIG[id].iconLucide,
              isTextIcon: false,
              iconUrl: appConfigData[id].iconUrl || ""
            };
          }
        });
      }
      // 旧缓存：twitter / 文字 "X" → 统一 at-sign（不再使用 isTextIcon）
      if (merged.x && !merged.x.iconUrl) {
        const raw = String(merged.x.iconLucide || "").trim();
        if (!raw || /^x$/i.test(raw) || /twitter/i.test(raw)) {
          merged.x.iconLucide = "at-sign";
        }
        merged.x.isTextIcon = false;
      }
      // 支付宝 → 世界书：迁移旧 key / 强制默认名与图标
      if (appConfigData && appConfigData.alipay && !appConfigData.worldbook) {
        const old = appConfigData.alipay || {};
        merged.worldbook = {
          name: "世界书",
          iconLucide: "book-open",
          isTextIcon: false,
          iconUrl: old.iconUrl || ""
        };
      }
      if (merged.worldbook) {
        const n = String(merged.worldbook.name || "");
        if (!n || /支付宝|alipay/i.test(n)) merged.worldbook.name = "世界书";
        if (!merged.worldbook.iconUrl) {
          merged.worldbook.iconLucide = "book-open";
          merged.worldbook.isTextIcon = false;
        }
      }
      appConfigData = merged;
    }

    // Load from local storage if exists

    function loadSavedState() {
      try {
        if (localStorage.getItem("lumu_v2_profile")) playerProfile = JSON.parse(localStorage.getItem("lumu_v2_profile"));
        if (localStorage.getItem("lumu_v2_balance")) walletBalance = Number(localStorage.getItem("lumu_v2_balance"));
        if (localStorage.getItem("lumu_v2_inventory")) inventory = JSON.parse(localStorage.getItem("lumu_v2_inventory"));
        if (localStorage.getItem("lumu_v2_transactions")) transactions = JSON.parse(localStorage.getItem("lumu_v2_transactions"));
        if (localStorage.getItem("lumu_v2_affection")) npcAffection = JSON.parse(localStorage.getItem("lumu_v2_affection"));
        if (localStorage.getItem("lumu_v2_chat")) chatHistories = JSON.parse(localStorage.getItem("lumu_v2_chat"));
        if (localStorage.getItem("lumu_v2_moments")) weiboMoments = JSON.parse(localStorage.getItem("lumu_v2_moments"));
        if (localStorage.getItem("lumu_v2_tweets")) xTweets = JSON.parse(localStorage.getItem("lumu_v2_tweets"));
        if (localStorage.getItem("lumu_v2_wallpaper")) {
          const savedWp = JSON.parse(localStorage.getItem("lumu_v2_wallpaper"));
          // blob: 刷新后失效 → 回退默认第一张
          if (savedWp && savedWp.url && !String(savedWp.url).startsWith("blob:")) {
            wallpaper = savedWp;
            // 自定义项若不在列表中则补回
            if (wallpaper.id && !PRESET_WALLPAPERS.some(w => w.id === wallpaper.id) && String(wallpaper.id).startsWith("custom-")) {
              PRESET_WALLPAPERS.push({
                id: wallpaper.id,
                name: wallpaper.name || "自定义壁纸",
                url: wallpaper.url,
                isCustom: true
              });
            }
          } else {
            wallpaper = { ...DEFAULT_WALLPAPERS[0] };
          }
          applyWallpaper(wallpaper.url);
        }
        // 字体：localStorage 仅存当前生效的 id/元数据；文件实体在 IndexedDB
        if (localStorage.getItem("lumu_v2_active_font_id")) {
          activeFontId = localStorage.getItem("lumu_v2_active_font_id");
        } else if (localStorage.getItem("lumu_v2_font")) {
          try {
            const legacy = JSON.parse(localStorage.getItem("lumu_v2_font"));
            if (legacy && legacy.id) activeFontId = legacy.id;
            if (legacy && legacy.fontFamily) font = legacy;
          } catch (e) {}
        }
        if (localStorage.getItem("lumu_v2_api_configs")) {
          apiConfigs = JSON.parse(localStorage.getItem("lumu_v2_api_configs"));
        }
        if (localStorage.getItem("lumu_v2_active_api_id")) {
          activeApiId = localStorage.getItem("lumu_v2_active_api_id");
        }
        if (localStorage.getItem("lumu_v2_app_configs")) {
          try {
            appConfigData = JSON.parse(localStorage.getItem("lumu_v2_app_configs"));
          } catch (err) {
            appConfigData = null;
          }
        }
        if (localStorage.getItem("lumu_v2_chat_meta")) {
          try { chatRoomMeta = JSON.parse(localStorage.getItem("lumu_v2_chat_meta")) || {}; } catch (e) { chatRoomMeta = {}; }
        }
        if (localStorage.getItem("lumu_v2_emojis")) {
          try { customEmojis = JSON.parse(localStorage.getItem("lumu_v2_emojis")) || []; } catch (e) { customEmojis = []; }
        }
        if (localStorage.getItem("lumu_v2_qq_friends") || localStorage.getItem("qqFriendsList")) {
          try {
            qqFriendsList = JSON.parse(localStorage.getItem("lumu_v2_qq_friends") || localStorage.getItem("qqFriendsList")) || [];
            if (!Array.isArray(qqFriendsList)) qqFriendsList = [];
            /* normalize friend categories */
            qqFriendsList.forEach(function(f) {
              if (f && !f.groupCategory) f.groupCategory = f.category || f.group || "我的好友";
            });
          } catch (e) { qqFriendsList = []; }
        }
        if (localStorage.getItem("lumu_v2_qq_groups") || localStorage.getItem("qqGroupsList")) {
          try {
            qqGroupsList = JSON.parse(localStorage.getItem("lumu_v2_qq_groups") || localStorage.getItem("qqGroupsList")) || [];
            if (!Array.isArray(qqGroupsList)) qqGroupsList = [];
          } catch (e) { qqGroupsList = []; }
        }
        if (localStorage.getItem("lumu_v2_ui_extra")) {
          try {
            const extra = JSON.parse(localStorage.getItem("lumu_v2_ui_extra")) || {};
            uiExtraConfig = {
              qqReceiveReplyIconUrl: extra.qqReceiveReplyIconUrl || "",
              qqSendIconUrl: extra.qqSendIconUrl || extra.chatSendIconUrl || "",
              phoneFrameWidgetUrl: extra.phoneFrameWidgetUrl || ""
            };
          } catch (e) {}
        }
        // 兼容独立键名
        try {
          const legacyReceive = localStorage.getItem("customReceiveReplyIconUrl");
          const legacySend = localStorage.getItem("customSendIconUrl");
          const legacyWidget = localStorage.getItem("customTopLeftWidgetUrl");
          if (legacyReceive && !uiExtraConfig.qqReceiveReplyIconUrl) uiExtraConfig.qqReceiveReplyIconUrl = legacyReceive;
          if (legacySend && !uiExtraConfig.qqSendIconUrl) uiExtraConfig.qqSendIconUrl = legacySend;
          if (legacyWidget && !uiExtraConfig.phoneFrameWidgetUrl) uiExtraConfig.phoneFrameWidgetUrl = legacyWidget;
        } catch (e) {}
        ensureAppConfig();
        applyUiExtraConfig();
      } catch (e) {
        console.error("Failed to load local state", e);
        ensureAppConfig();
      }
    }

    function saveState() {
      try {
        localStorage.setItem("lumu_v2_profile", JSON.stringify(playerProfile));
        localStorage.setItem("lumu_v2_balance", walletBalance.toString());
        localStorage.setItem("lumu_v2_inventory", JSON.stringify(inventory));
        localStorage.setItem("lumu_v2_transactions", JSON.stringify(transactions));
        localStorage.setItem("lumu_v2_affection", JSON.stringify(npcAffection));
        localStorage.setItem("lumu_v2_chat", JSON.stringify(chatHistories));
        localStorage.setItem("lumu_v2_moments", JSON.stringify(weiboMoments));
        localStorage.setItem("lumu_v2_tweets", JSON.stringify(xTweets));
        localStorage.setItem("lumu_v2_wallpaper", JSON.stringify(wallpaper));
        // 字体文件不进 localStorage；只记当前生效字体 id + 轻量元数据
        localStorage.setItem("lumu_v2_active_font_id", (typeof activeFontId !== "undefined" && activeFontId) ? activeFontId : "system");
        if (font && !font.dataUrl && !font.blob) {
          try {
            localStorage.setItem("lumu_v2_font", JSON.stringify({
              id: font.id,
              name: font.name,
              fontFamily: font.fontFamily,
              type: font.type || "preset",
              url: font.url || ""
            }));
          } catch (e) {}
        }
        localStorage.setItem("lumu_v2_api_configs", JSON.stringify(apiConfigs));
        localStorage.setItem("lumu_v2_active_api_id", activeApiId);
        localStorage.setItem("lumu_v2_app_configs", JSON.stringify(appConfigData));
        localStorage.setItem("lumu_v2_chat_meta", JSON.stringify(chatRoomMeta));
        localStorage.setItem("lumu_v2_emojis", JSON.stringify(customEmojis));
        localStorage.setItem("lumu_v2_qq_friends", JSON.stringify(qqFriendsList || []));
        try { localStorage.setItem("qqFriendsList", JSON.stringify(qqFriendsList || [])); } catch (e2) {}
        localStorage.setItem("lumu_v2_qq_groups", JSON.stringify(qqGroupsList || []));
        try { localStorage.setItem("qqGroupsList", JSON.stringify(qqGroupsList || [])); } catch (e3) {}
        localStorage.setItem("lumu_v2_ui_extra", JSON.stringify(uiExtraConfig || {
          qqReceiveReplyIconUrl: "",
          qqSendIconUrl: "",
          phoneFrameWidgetUrl: ""
        }));
      } catch (e) {
        console.error("Failed to save state", e);
      }
    }

    function saveUiExtraConfig() {
      try {
        localStorage.setItem("lumu_v2_ui_extra", JSON.stringify(uiExtraConfig || {
          qqReceiveReplyIconUrl: "",
          phoneFrameWidgetUrl: ""
        }));
      } catch (e) {
        console.error("Failed to save ui extra", e);
      }
    }

    function applyUiExtraConfig() {
      // 1) QQ 聊天「接收对方信息」按钮图标
      const receiveUrl = ((uiExtraConfig && uiExtraConfig.qqReceiveReplyIconUrl) || "").trim();
      const receiveBtn = document.getElementById("chat-receive-reply-btn");
      if (receiveBtn) {
        if (receiveUrl) {
          receiveBtn.innerHTML = `<img src="${receiveUrl.replace(/"/g, "&quot;")}" alt="receive" class="w-3.5 h-3.5 object-contain" style="object-fit:contain">`;
        } else {
          receiveBtn.innerHTML = `<i data-lucide="message-circle" class="w-3.5 h-3.5"></i>`;
        }
      }

      // 2) 外框吊坠小组件
      const widgetUrl = ((uiExtraConfig && uiExtraConfig.phoneFrameWidgetUrl) || "").trim();
      const frameWidget = document.getElementById("phone-frame-widget");
      if (frameWidget) {
        if (widgetUrl) {
          frameWidget.innerHTML = `<img src="${widgetUrl.replace(/"/g, "&quot;")}" alt="charm" class="w-full h-full object-contain" style="object-fit:contain">`;
        } else {
          frameWidget.innerHTML = `<i data-lucide="star" class="w-3.5 h-3.5 text-yellow-400 fill-yellow-400"></i>`;
        }
      }

      if (typeof lucide !== "undefined") {
        try { lucide.createIcons(); } catch (e) {}
      }
    }

    function saveCustomReceiveReplyIconUrl() {
      const input = document.getElementById("setting-receive-icon-url");
      const url = input ? String(input.value || "").trim() : "";
      if (!uiExtraConfig) uiExtraConfig = { qqReceiveReplyIconUrl: "", phoneFrameWidgetUrl: "" };
      uiExtraConfig.qqReceiveReplyIconUrl = url;
      try {
        if (url) {
          localStorage.setItem("customReceiveReplyIconUrl", url);
        } else {
          localStorage.removeItem("customReceiveReplyIconUrl");
        }
      } catch (e) {}
      saveUiExtraConfig();
      applyUiExtraConfig();
      showIosToast(url ? "接收对方信息图标已更新" : "已恢复默认接收图标", "check-circle");
    }

    function saveCustomTopLeftWidgetUrl() {
      const input = document.getElementById("setting-frame-widget-url");
      const url = input ? String(input.value || "").trim() : "";
      if (!uiExtraConfig) uiExtraConfig = { qqReceiveReplyIconUrl: "", phoneFrameWidgetUrl: "" };
      uiExtraConfig.phoneFrameWidgetUrl = url;
      try {
        if (url) localStorage.setItem("customTopLeftWidgetUrl", url);
        else localStorage.removeItem("customTopLeftWidgetUrl");
      } catch (e) {}
      saveUiExtraConfig();
      applyUiExtraConfig();
      showIosToast(url ? "外框吊坠已更新" : "已恢复默认吊坠", "check-circle");
    }

    // Apply aesthetics

    function applyWallpaper(url) {
      const bg = document.getElementById("phone-wallpaper-bg");
      if (bg) {
        bg.style.backgroundImage = url ? `url('${url}')` : "none";
        bg.style.backgroundColor = url ? "transparent" : "#1e293b";
      }
    }

    function applyFont(fontObj) {
      const screen = document.getElementById("phone-screen");
      if (screen && fontObj && fontObj.fontFamily) {
        screen.style.fontFamily = fontObj.fontFamily;
        // 供世界书等子页面 inherit / var(--main-font-family) 统一跟随
        try {
          document.documentElement.style.setProperty("--main-font-family", fontObj.fontFamily);
          screen.style.setProperty("--main-font-family", fontObj.fontFamily);
        } catch (eFf) {}
      }
    }

    // ========== 字体 IndexedDB（CustomFontsDB / fonts）解决 localStorage 5MB 限制 ==========
    const FONT_DB_NAME = "CustomFontsDB";
    const FONT_STORE = "fonts";
    let fontDbReady = null;
    let customFontList = [];
    let activeFontId = "system";

    function openFontDB() {
      if (fontDbReady) return fontDbReady;
      fontDbReady = new Promise(function(resolve, reject) {
        var req = indexedDB.open(FONT_DB_NAME, 1);
        req.onupgradeneeded = function(e) {
          var db = e.target.result;
          if (!db.objectStoreNames.contains(FONT_STORE)) {
            db.createObjectStore(FONT_STORE, { keyPath: "id" });
          }
        };
        req.onsuccess = function(e) { resolve(e.target.result); };
        req.onerror = function(e) { reject(e.target.error); };
      });
      return fontDbReady;
    }

    function fontDbPut(record) {
      return openFontDB().then(function(db) {
        return new Promise(function(resolve, reject) {
          var tx = db.transaction(FONT_STORE, "readwrite");
          tx.objectStore(FONT_STORE).put(record);
          tx.oncomplete = function() { resolve(); };
          tx.onerror = function() { reject(tx.error); };
        });
      });
    }

    function fontDbGetAll() {
      return openFontDB().then(function(db) {
        return new Promise(function(resolve, reject) {
          var tx = db.transaction(FONT_STORE, "readonly");
          var req = tx.objectStore(FONT_STORE).getAll();
          req.onsuccess = function() { resolve(req.result || []); };
          req.onerror = function() { reject(req.error); };
        });
      });
    }

    function fontDbGet(id) {
      return openFontDB().then(function(db) {
        return new Promise(function(resolve, reject) {
          var tx = db.transaction(FONT_STORE, "readonly");
          var req = tx.objectStore(FONT_STORE).get(id);
          req.onsuccess = function() { resolve(req.result || null); };
          req.onerror = function() { reject(req.error); };
        });
      });
    }

    function fontDbDelete(id) {
      return openFontDB().then(function(db) {
        return new Promise(function(resolve, reject) {
          var tx = db.transaction(FONT_STORE, "readwrite");
          tx.objectStore(FONT_STORE).delete(id);
          tx.oncomplete = function() { resolve(); };
          tx.onerror = function() { reject(tx.error); };
        });
      });
    }

    function injectFontFace(fontFamilyName, srcValue) {
      var styleEl = document.getElementById("lumu-custom-font-face");
      if (!styleEl) {
        styleEl = document.createElement("style");
        styleEl.id = "lumu-custom-font-face";
        document.head.appendChild(styleEl);
      }
      styleEl.textContent = "@font-face{font-family:'" + fontFamilyName + "';src:" + srcValue + ";font-display:swap;}";
    }

    function clearInjectedFontFace() {
      var styleEl = document.getElementById("lumu-custom-font-face");
      if (styleEl) styleEl.textContent = "";
    }

    function buildFontFaceSrcFromRecord(record) {
      if (!record) return null;
      if (record.type === "url" && record.url) return "url('" + record.url + "')";
      if (record.dataUrl) return "url(" + record.dataUrl + ")";
      if (record.blob) return "url('" + URL.createObjectURL(record.blob) + "')";
      return null;
    }

    async function refreshCustomFontList() {
      try {
        var all = await fontDbGetAll();
        customFontList = all.map(function(r) {
          return { id: r.id, name: r.name, type: r.type, url: r.url || "", mime: r.mime || "" };
        });
      } catch (e) {
        console.error("load fonts from IDB failed", e);
        customFontList = [];
      }
      renderFontList();
    }

    function renderFontList() {
      var container = document.getElementById("font-list-container");
      if (!container) return;
      var presetItems = PRESET_FONTS.map(function(f) {
        return { id: f.id, name: f.name, type: "preset", isActive: activeFontId === f.id };
      });
      var customItems = customFontList.map(function(f) {
        return { id: f.id, name: f.name, type: f.type, isActive: activeFontId === f.id };
      });
      var items = presetItems.concat(customItems);
      if (!items.length) {
        container.innerHTML = '<div class="text-[9px] text-slate-400 text-center py-2">暂无字体</div>';
        return;
      }
      container.innerHTML = items.map(function(item) {
        var canDelete = item.type !== "preset";
        var activeCls = item.isActive ? "border-slate-800 bg-slate-50" : "border-slate-100 bg-white";
        var typeLabel = item.type === "preset" ? "系统" : (item.type === "url" ? "URL" : "本地");
        return '<div class="flex items-center gap-2 border ' + activeCls + ' rounded-lg px-2 py-1.5">' +
          '<div class="flex-1 min-w-0">' +
          '<div class="text-[9px] font-bold text-slate-800 truncate">' + item.name + '</div>' +
          '<div class="text-[7px] text-slate-400">' + typeLabel + (item.isActive ? " · 使用中" : "") + '</div>' +
          '</div>' +
          '<button type="button" onclick="applyFontById(\'' + item.id + '\')" class="px-2 py-1 rounded-md text-[8px] font-bold ' +
          (item.isActive ? "bg-emerald-500 text-white" : "bg-slate-800 text-white") + '">' +
          (item.isActive ? "已应用" : "应用") + '</button>' +
          (canDelete ? '<button type="button" onclick="openFontDeleteConfirm(\'' + item.id + '\')" class="px-2 py-1 rounded-md text-[8px] font-bold bg-rose-50 text-rose-500 border border-rose-100">删除</button>' : "") +
          '</div>';
      }).join("");
    }

    async function applyFontById(id) {
      var preset = PRESET_FONTS.find(function(f) { return f.id === id; });
      if (preset) {
        clearInjectedFontFace();
        font = Object.assign({}, preset);
        activeFontId = preset.id;
        applyFont(font);
        try { localStorage.setItem("lumu_v2_active_font_id", activeFontId); } catch (e) {}
        saveState();
        renderFontList();
        showIosToast("已应用：" + preset.name, "check-circle");
        return;
      }
      try {
        var record = await fontDbGet(id);
        if (!record) {
          showIosToast("字体不存在", "alert-circle");
          return;
        }
        var familyName = "LumuFont_" + String(record.id).replace(/[^a-zA-Z0-9_]/g, "_");
        var src = buildFontFaceSrcFromRecord(record);
        if (!src) {
          showIosToast("字体数据无效", "alert-circle");
          return;
        }
        injectFontFace(familyName, src);
        font = {
          id: record.id,
          name: record.name,
          fontFamily: "'" + familyName + "', sans-serif",
          type: record.type,
          url: record.url || ""
        };
        activeFontId = record.id;
        applyFont(font);
        try { localStorage.setItem("lumu_v2_active_font_id", activeFontId); } catch (e) {}
        saveState();
        renderFontList();
        showIosToast("已应用：" + record.name, "check-circle");
      } catch (e) {
        console.error(e);
        showIosToast("应用字体失败", "alert-circle");
      }
    }

    // 字体删除自定义确认弹窗（替代 window.confirm）
    let pendingDeleteFontId = null;

    function openFontDeleteConfirm(id) {
      if (!id || PRESET_FONTS.some(function(f) { return f.id === id; })) return;
      pendingDeleteFontId = id;
      var modal = document.getElementById("font-delete-confirm-modal");
      if (modal) modal.classList.remove("hidden");
    }

    function closeFontDeleteConfirm() {
      pendingDeleteFontId = null;
      var modal = document.getElementById("font-delete-confirm-modal");
      if (modal) modal.classList.add("hidden");
    }

    async function confirmFontDelete() {
      var id = pendingDeleteFontId;
      closeFontDeleteConfirm();
      if (!id) return;
      await executeDeleteCustomFont(id);
    }

    async function deleteCustomFont(id) {
      // 兼容旧调用：统一走自定义弹窗
      openFontDeleteConfirm(id);
    }

    async function executeDeleteCustomFont(id) {
      if (!id || PRESET_FONTS.some(function(f) { return f.id === id; })) return;
      try {
        await fontDbDelete(id);
        if (activeFontId === id) {
          clearInjectedFontFace();
          font = Object.assign({}, PRESET_FONTS[0]);
          activeFontId = "system";
          applyFont(font);
          try { localStorage.setItem("lumu_v2_active_font_id", "system"); } catch (e) {}
          saveState();
        }
        await refreshCustomFontList();
        showIosToast("字体已删除", "trash-2");
      } catch (e) {
        console.error(e);
        showIosToast("删除失败", "alert-circle");
      }
    }

    async function addUrlFontToList() {
      var nameEl = document.getElementById("font-name-input");
      var urlEl = document.getElementById("font-url-input");
      var name = (nameEl && nameEl.value.trim()) || "";
      var url = (urlEl && urlEl.value.trim()) || "";
      if (!name || !url) {
        showIosToast("请填写字体名称和 URL", "alert-circle");
        return;
      }
      var id = "font-url-" + Date.now();
      var record = {
        id: id,
        name: name,
        type: "url",
        url: url,
        dataUrl: null,
        blob: null,
        mime: "",
        createdAt: Date.now()
      };
      try {
        await fontDbPut(record);
        if (nameEl) nameEl.value = "";
        if (urlEl) urlEl.value = "";
        await refreshCustomFontList();
        showIosToast("已添加到字体列表", "check-circle");
      } catch (e) {
        console.error(e);
        showIosToast("添加失败", "alert-circle");
      }
    }

    function handleFontUpload(e) {
      var file = e.target.files && e.target.files[0];
      if (!file) return;
      var baseName = (file.name || "自定义字体").replace(/\.[^.]+$/, "") || "自定义字体";
      var mime = file.type || "font/ttf";
      var reader = new FileReader();
      reader.onload = async function(ev) {
        var dataUrl = ev.target.result;
        var id = "font-file-" + Date.now();
        var record = {
          id: id,
          name: baseName,
          type: "file",
          url: "",
          dataUrl: dataUrl,
          blob: null,
          mime: mime,
          createdAt: Date.now()
        };
        try {
          await fontDbPut(record);
          await refreshCustomFontList();
          showIosToast("字体已上传到列表", "check-circle");
        } catch (err) {
          console.error(err);
          try {
            await fontDbPut({
              id: id,
              name: baseName,
              type: "file",
              url: "",
              dataUrl: null,
              blob: file,
              mime: mime,
              createdAt: Date.now()
            });
            await refreshCustomFontList();
            showIosToast("字体已上传到列表", "check-circle");
          } catch (err2) {
            console.error(err2);
            showIosToast("上传失败（文件可能过大）", "alert-circle");
          }
        }
        e.target.value = "";
      };
      reader.onerror = function() {
        showIosToast("读取字体失败", "alert-circle");
      };
      reader.readAsDataURL(file);
    }

    function applyUrlFont() {
      addUrlFontToList();
    }

    function loadAndApplyCustomFont() {
      showIosToast("请使用字体列表中的「应用」", "info");
    }

    async function initFontsOnStartup() {
      try {
        await openFontDB();
        await refreshCustomFontList();
        var id = activeFontId || localStorage.getItem("lumu_v2_active_font_id") || "system";
        // 启动时应用字体不弹 toast：临时静默
        var preset = PRESET_FONTS.find(function(f) { return f.id === id; });
        if (preset) {
          clearInjectedFontFace();
          font = Object.assign({}, preset);
          activeFontId = preset.id;
          applyFont(font);
        } else {
          var record = await fontDbGet(id);
          if (record) {
            var familyName = "LumuFont_" + String(record.id).replace(/[^a-zA-Z0-9_]/g, "_");
            var src = buildFontFaceSrcFromRecord(record);
            if (src) {
              injectFontFace(familyName, src);
              font = {
                id: record.id,
                name: record.name,
                fontFamily: "'" + familyName + "', sans-serif",
                type: record.type,
                url: record.url || ""
              };
              activeFontId = record.id;
              applyFont(font);
            }
          } else {
            font = Object.assign({}, PRESET_FONTS[0]);
            activeFontId = "system";
            applyFont(font);
          }
        }
        renderFontList();
      } catch (e) {
        console.error("font init failed", e);
        font = Object.assign({}, PRESET_FONTS[0]);
        activeFontId = "system";
        applyFont(font);
      }
    }

    // Time Clock ticks

    function toggleSettingsSection(sectionId) {
      const section = document.getElementById(`settings-sec-${sectionId}`);
      const icon = document.getElementById(`settings-icon-${sectionId}`);
      if (section.classList.contains('hidden')) {
        section.classList.remove('hidden');
        if (icon) icon.classList.add('rotate-180');
      } else {
        section.classList.add('hidden');
        if (icon) icon.classList.remove('rotate-180');
      }
    }

    // 规范化 Base URL：保证最终是 .../v1（无尾斜杠）

    function normalizeApiEndpoint(raw) {
      let ep = (raw || "").trim();
      if (!ep) return "";
      ep = ep.split("?")[0].split("#")[0].trim();
      // 自动补协议
      if (!/^https?:\/\//i.test(ep)) ep = "https://" + ep;
      ep = ep.replace(/\/+$/, "");
      // 若已是 .../v1 或 .../v1/xxx，截到 /v1
      const v1Match = ep.match(/^(https?:\/\/.+?)(\/v\d+)(\/.*)?$/i);
      if (v1Match) return v1Match[1] + v1Match[2].toLowerCase().replace(/v(\d+)/i, "v$1");
      // 去掉常见多余路径后再补 /v1
      ep = ep.replace(/\/(models|model\/list|chat\/completions|completions)(\/.*)?$/i, "");
      ep = ep.replace(/\/+$/, "");
      return ep + "/v1";
    }

    function setApiStatus(msg, ok) {
      const el = document.getElementById("setting-api-status");
      if (!el) return;
      el.classList.remove("hidden");
      el.textContent = msg || "";
      el.className = "text-[9px] leading-relaxed whitespace-pre-wrap break-all rounded-lg px-2 py-1.5 " +
        (ok ? "bg-emerald-50 text-emerald-700 border border-emerald-100" : "bg-rose-50 text-rose-600 border border-rose-100");
    }

    /** 兼容 OpenAI / 中转站 / 酒馆常见返回结构 */

    function parseModelList(data) {
      if (!data) return [];
      let arr = [];
      if (Array.isArray(data)) arr = data;
      else if (Array.isArray(data.data)) arr = data.data;
      else if (Array.isArray(data.models)) arr = data.models;
      else if (Array.isArray(data.list)) arr = data.list;
      else if (Array.isArray(data.result)) arr = data.result;
      else if (Array.isArray(data.items)) arr = data.items;
      else if (Array.isArray(data.data?.data)) arr = data.data.data;
      else if (Array.isArray(data.data?.models)) arr = data.data.models;
      else if (Array.isArray(data.data?.list)) arr = data.data.list;
      else if (data.data && typeof data.data === "object" && !Array.isArray(data.data)) {
        // { data: { "gpt-4": {...}, "gpt-3.5": {...} } }
        arr = Object.keys(data.data).map(k => {
          const v = data.data[k];
          if (v && typeof v === "object") return v.id || v.name || v.model || k;
          return k;
        });
      } else if (data.models && typeof data.models === "object" && !Array.isArray(data.models)) {
        arr = Object.keys(data.models);
      } else if (typeof data === "object") {
        // 兜底：在对象里找第一个「元素像模型」的数组
        for (const k of Object.keys(data)) {
          const v = data[k];
          if (Array.isArray(v) && v.length) {
            const sample = v[0];
            if (typeof sample === "string" || (sample && (sample.id || sample.name || sample.model))) {
              arr = v;
              break;
            }
          }
        }
      }

      const names = arr.map(m => {
        if (typeof m === "string") return m.trim();
        if (!m || typeof m !== "object") return "";
        return String(m.id || m.name || m.model || m.slug || m.model_name || m.modelId || "").trim();
      }).filter(Boolean);

      // 去重保序
      return [...new Set(names)];
    }

    function fillModelListUi(models, preferred) {
      const listEl = document.getElementById("setting-model-list");
      const modelInput = document.getElementById("setting-api-model");
      if (!listEl) return;
      if (!models || !models.length) {
        listEl.innerHTML = `<option value="">(列表为空，可手填模型名)</option>`;
        return;
      }
      const pick = preferred && models.includes(preferred) ? preferred : models[0];
      listEl.innerHTML = models.map(id =>
        `<option value="${String(id).replace(/"/g, "&quot;")}" ${id === pick ? "selected" : ""}>${id}</option>`
      ).join("");
      if (modelInput) modelInput.value = pick;
      return pick;
    }

    function readApiFormToConfig() {
      const config = getActiveApi();
      if (!config) return null;
      const nameEl = document.getElementById("setting-api-name");
      const epEl = document.getElementById("setting-api-endpoint");
      const keyEl = document.getElementById("setting-api-key");
      const modelEl = document.getElementById("setting-api-model");
      const tempEl = document.getElementById("setting-api-temp");
      const streamEl = document.getElementById("setting-api-stream");
      if (nameEl) config.name = nameEl.value.trim() || config.name;
      if (epEl) {
        const normalized = normalizeApiEndpoint(epEl.value);
        config.endpoint = normalized;
        if (normalized) epEl.value = normalized;
      }
      if (keyEl) config.key = keyEl.value.trim();
      if (modelEl) config.model = modelEl.value.trim() || config.model;
      if (tempEl) config.temperature = parseFloat(tempEl.value) || 0.7;
      if (streamEl) config.stream = streamEl.checked;
      return config;
    }

    function buildModelAuthHeaders(key) {
      const k = (key || "").trim();
      // GET 不要带 Content-Type，部分网关会直接拒
      return [
        { Authorization: `Bearer ${k}` },
        { Authorization: `Bearer ${k}`, "api-key": k },
        { "x-api-key": k },
        { Authorization: k },
        { "api-key": k }
      ];
    }

    function buildModelUrls(baseV1) {
      const base = (baseV1 || "").replace(/\/+$/, "");
      const root = base.replace(/\/v\d+$/i, "");
      return [
        `${base}/models`,
        `${base}/models?limit=100`,
        `${base}/model/list`,
        // 少数中转挂在根路径
        `${root}/v1/models`,
        `${root}/models`
      ].filter((u, i, a) => u && a.indexOf(u) === i);
    }

    /**
     * 拉取模型：多路径 + 多鉴权头 + 宽松 JSON 解析
     * status=0 通常是 CORS / 网络失败；401/403 是鉴权；200 但 models=[] 是结构解析问题
     */

    async function tryFetchModels(baseV1, key) {
      const urls = buildModelUrls(baseV1);
      const headerSets = buildModelAuthHeaders(key);
      let lastErr = null;
      const diag = [];

      for (const url of urls) {
        for (let hi = 0; hi < headerSets.length; hi++) {
          const headers = headerSets[hi];
          try {
            console.log("[Lumu API] GET", url, "auth#", hi);
            const res = await fetch(url, {
              method: "GET",
              headers,
              mode: "cors",
              credentials: "omit",
              cache: "no-store"
            });
            const text = await res.text();
            let data = null;
            try { data = text ? JSON.parse(text) : null; } catch (_) { data = null; }

            const errMsg = (data && (
              (typeof data.error === "string" ? data.error : data.error?.message) ||
              data.message || data.msg || data.detail || data.error_msg
            )) || text.slice(0, 180) || res.statusText;

            if (res.ok) {
              const models = parseModelList(data);
              diag.push(`OK ${res.status} ${url} auth#${hi} models=${models.length}`);
              if (models.length > 0) {
                return { ok: true, url, models, status: res.status, authIndex: hi, raw: text.slice(0, 240), diag };
              }
              // 200 但解析不到模型：换路径/头继续试，记下这次
              lastErr = {
                ok: false,
                url,
                status: res.status,
                message: `HTTP 200 但未解析到模型字段。预览: ${text.slice(0, 160)}`,
                parseEmpty: true,
                diag
              };
              continue;
            }

            lastErr = {
              ok: false,
              url,
              status: res.status,
              message: errMsg,
              auth: res.status === 401 || res.status === 403,
              diag
            };
            diag.push(`FAIL ${res.status} ${url} auth#${hi}: ${String(errMsg).slice(0, 80)}`);
            // 鉴权失败：换另一种 Authorization 头再试；同 URL 其它头都试完再换 URL
            if (res.status === 401 || res.status === 403) continue;
            // 404/405：这个路径不对，换下一个 URL（不必试完所有 auth）
            if (res.status === 404 || res.status === 405) break;
          } catch (e) {
            const msg = e && e.message ? e.message : String(e);
            diag.push(`NET ${url} auth#${hi}: ${msg}`);
            lastErr = {
              ok: false,
              url,
              status: 0,
              message: msg,
              cors: true, // fetch 抛错且 status=0：浏览器侧失败（CORS/断网/证书）
              diag
            };
            // 网络/CORS：同一 URL 换头通常也没用，直接换 URL
            break;
          }
        }
      }
      return lastErr || { ok: false, status: 0, message: "未知错误", cors: true, diag };
    }

    // 只拉取模型列表（不收起面板、不整页重绘）

    async function fetchApiModels() {
      const btn = document.getElementById("btn-fetch-models");
      if (btn) {
        btn.disabled = true;
        btn.innerHTML = `<i data-lucide="loader" class="w-3.5 h-3.5 animate-spin"></i> 拉取中...`;
        if (typeof lucide !== "undefined") lucide.createIcons();
      }

      const config = readApiFormToConfig();
      if (!config) {
        if (btn) { btn.disabled = false; btn.innerHTML = `<i data-lucide="download" class="w-3.5 h-3.5"></i> 拉取模型`; if (typeof lucide !== "undefined") lucide.createIcons(); }
        return;
      }

      const endpoint = config.endpoint;
      if (!endpoint) {
        setApiStatus("请先填写 API URL（示例 https://xxx.com/v1）", false);
        showIosToast("请填写 API URL", "alert-circle");
        if (btn) { btn.disabled = false; btn.innerHTML = `<i data-lucide="download" class="w-3.5 h-3.5"></i> 拉取模型`; if (typeof lucide !== "undefined") lucide.createIcons(); }
        return;
      }

      const key = (config.key || "").trim();
      const listEl = document.getElementById("setting-model-list");
      const isFileProto = location.protocol === "file:";

      try {
        if (!key) {
          config.models = [];
          config.modelsFetched = true;
          if (listEl) listEl.innerHTML = `<option value="">(无密钥，将使用本地模拟)</option>`;
          setApiStatus("未填写 Key：将使用本地模拟回复，可直接保存。", true);
          showIosToast("无密钥，可直接保存", "info");
        } else {
          if (isFileProto) {
            setApiStatus(
              `警告：当前用 file:// 直接打开 HTML，浏览器常会拦截跨域请求。\n将尝试请求: ${endpoint}/models\n若失败请用本地服务器打开（如 Live Server），或使用开启 CORS 的中转。`,
              false
            );
          } else {
            setApiStatus(`请求中…\nGET ${endpoint}/models\nAuthorization: Bearer ***`, true);
          }

          const result = await tryFetchModels(endpoint, key);
          console.log("[Lumu API] fetch result", result);

          if (result.ok && (result.models || []).length) {
            const models = result.models;
            config.models = models;
            config.modelsFetched = true;
            const pick = fillModelListUi(models, config.model);
            if (pick) config.model = pick;
            setApiStatus(
              `拉取成功 HTTP ${result.status}\nURL: ${result.url}\n鉴权方式 #${result.authIndex}\n共 ${models.length} 个模型\n示例: ${models.slice(0, 3).join(", ")}`,
              true
            );
            showIosToast(`已拉取 ${models.length} 个模型`, "check-circle");
          } else if (result.ok && !(result.models || []).length) {
            // 极少：ok 但空
            config.models = [];
            config.modelsFetched = true;
            fillModelListUi([], null);
            setApiStatus(`HTTP 200 但模型列表为空\nURL: ${result.url}\n可手填模型名后保存`, false);
            showIosToast("列表为空，请手填模型", "info");
          } else if (result.cors || result.status === 0) {
            config.models = [];
            config.modelsFetched = true; // 允许手填保存
            if (listEl) listEl.innerHTML = `<option value="">(跨域/网络失败，请手填模型名)</option>`;
            setApiStatus(
              `【类型】网络/CORS 跨域拦截（不是后台配置）\n` +
              `【目标】${result.url || endpoint + "/models"}\n` +
              `【详情】${result.message || "Failed to fetch"}\n` +
              `【原因】浏览器禁止该域名被当前页面跨域读取（file:// 打开更常见）\n` +
              `【解决】1. 用 Live Server / 本地 http 服务打开本页\n` +
              `2. 换支持 CORS 的 API 中转\n` +
              `3. 先手填模型名并保存，再在聊天里试（聊天同样受 CORS 限制）`,
              false
            );
            showIosToast("CORS/网络拦截", "x-circle");
          } else if (result.auth || result.status === 401 || result.status === 403) {
            config.models = [];
            config.modelsFetched = false;
            if (listEl) listEl.innerHTML = `<option value="">(鉴权失败，检查 Key)</option>`;
            setApiStatus(
              `【类型】鉴权失败 HTTP ${result.status}\n` +
              `【目标】${result.url || endpoint + "/models"}\n` +
              `【详情】${result.message || ""}\n` +
              `【解决】检查 API Key 是否正确、是否过期、是否需要换中转站`,
              false
            );
            showIosToast(`鉴权失败 ${result.status}`, "alert-circle");
          } else if (result.parseEmpty) {
            config.models = [];
            config.modelsFetched = true;
            if (listEl) listEl.innerHTML = `<option value="">(解析为空，请手填模型名)</option>`;
            setApiStatus(
              `【类型】HTTP 成功但 JSON 结构未识别到模型列表\n` +
              `【目标】${result.url}\n` +
              `【详情】${result.message || ""}\n` +
              `【解决】手填模型名（如 gpt-4o-mini）后保存即可聊天`,
              false
            );
            showIosToast("结构未识别，请手填模型", "info");
          } else {
            config.models = [];
            config.modelsFetched = result.status !== 401 && result.status !== 403;
            if (listEl) listEl.innerHTML = `<option value="">(失败，请手填模型名)</option>`;
            setApiStatus(
              `【类型】HTTP ${result.status}\n` +
              `【目标】${result.url || endpoint + "/models"}\n` +
              `【详情】${result.message || ""}\n` +
              `可手填模型名后保存`,
              false
            );
            showIosToast(`拉取失败 ${result.status || ""}`, "alert-circle");
            if (result.status !== 401 && result.status !== 403) config.modelsFetched = true;
          }
        }
      } catch (e) {
        console.error("[Lumu API] fetchApiModels", e);
        config.modelsFetched = true;
        setApiStatus(`异常: ${e.message || e}`, false);
        showIosToast("拉取异常", "x-circle");
      }

      if (btn) {
        btn.disabled = false;
        btn.innerHTML = `<i data-lucide="download" class="w-3.5 h-3.5"></i> 拉取模型`;
        if (typeof lucide !== "undefined") lucide.createIcons();
      }
    }

    function onModelListChange(val) {
      const input = document.getElementById("setting-api-model");
      if (input && val) input.value = val;
      const config = getActiveApi();
      if (config && val) config.model = val;
    }

    function saveApiAfterFetch() {
      const config = readApiFormToConfig();
      if (!config) return;
      if (config.endpoint && !/\/v1$/i.test(config.endpoint)) {
        showIosToast("API URL 必须以 /v1 结尾", "alert-circle");
        return;
      }
      if (config.key && !config.modelsFetched) {
        showIosToast("请先点击「拉取模型」", "alert-circle");
        return;
      }
      saveState();
      showIosToast("API 配置已保存", "check-circle");
      // 绝不 renderSettings，避免折叠收起
    }

    async function testAndSaveApi() {
      await fetchApiModels();
    }

    function renderSettings() {
      const container = document.getElementById("settings-scroller");
      if (!container) {
        console.error("[settings] settings-scroller missing");
        return;
      }
      try {
      // 先确保依赖就绪，避免模板求值抛错导致 scroller 被清空后白屏
      try { ensureAppConfig(); } catch (eCfg) { console.error("[settings] ensureAppConfig", eCfg); }
      if (!appConfigData || typeof appConfigData !== "object") {
        try {
          appConfigData = JSON.parse(JSON.stringify(DEFAULT_APP_CONFIG || {}));
        } catch (eApp) {
          appConfigData = {};
        }
      }
      if (typeof uiExtraConfig === "undefined" || !uiExtraConfig) {
        try {
          uiExtraConfig = { qqReceiveReplyIconUrl: "", qqSendIconUrl: "", phoneFrameWidgetUrl: "" };
        } catch (eUi) {}
      }
      if (!Array.isArray(apiConfigs) || !apiConfigs.length) {
        try {
          apiConfigs = [{
            id: "default",
            name: "默认配置",
            endpoint: "",
            key: "",
            model: "",
            models: [],
            modelsFetched: false
          }];
          activeApiId = "default";
        } catch (eApi) {}
      }

      const activeApi = getActiveApi() || {
        id: "default",
        name: "默认配置",
        endpoint: "",
        key: "",
        model: "",
        models: [],
        modelsFetched: false
      };

      const profileHtml = `
        <div class="bg-white rounded-2xl p-2 shadow-sm space-y-2 text-[10px] text-slate-600">
          
          <!-- Section 1: API Configuration -->
          <div class="border border-slate-100 rounded-xl overflow-hidden">
            <button onclick="toggleSettingsSection('api')" class="w-full bg-slate-50 p-3 flex justify-between items-center text-slate-800">
              <h3 class="font-extrabold text-xs flex items-center gap-1.5"><i data-lucide="server" class="w-4 h-4"></i> AI 模型接口配置</h3>
              <i id="settings-icon-api" data-lucide="chevron-down" class="w-4 h-4 transition-transform"></i>
            </button>
            <div id="settings-sec-api" class="hidden p-3 bg-white space-y-2" onclick="event.stopPropagation()">
              <div class="flex items-center justify-between gap-2">
                <label class="font-bold shrink-0">配置预设</label>
                <select id="setting-api-select" onchange="switchApiConfig(this.value)" class="flex-1 min-w-0 bg-slate-50 border border-slate-200 rounded px-2 py-1 outline-none">
                  ${apiConfigs.map(c => `<option value="${c.id}" ${c.id === activeApiId ? 'selected' : ''}>${c.name}</option>`).join('')}
                </select>
              </div>
              <div class="flex flex-col gap-1">
                <label class="font-bold">配置名称</label>
                <input type="text" id="setting-api-name" value="${activeApi.name || ''}" class="w-full bg-slate-50 border border-slate-200 rounded px-2 py-1.5 outline-none">
              </div>
              <div class="flex flex-col gap-1">
                <label class="font-bold">API URL（必须以 /v1 结尾）</label>
                <input type="text" id="setting-api-endpoint" value="${activeApi.endpoint || ''}" placeholder="https://api.example.com/v1" class="w-full bg-slate-50 border border-slate-200 rounded px-2 py-1.5 outline-none">
                <span class="text-[8px] text-slate-400">例: https://api.openai.com/v1</span>
              </div>
              <div class="flex flex-col gap-1">
                <label class="font-bold">API Key</label>
                <input type="password" id="setting-api-key" value="${activeApi.key || ''}" placeholder="请输入 API Key" class="w-full bg-slate-50 border border-slate-200 rounded px-2 py-1.5 outline-none">
              </div>
              <div class="flex flex-col gap-1">
                <label class="font-bold">模型名称</label>
                <input type="text" id="setting-api-model" value="${activeApi.model || ''}" class="w-full bg-slate-50 border border-slate-200 rounded px-2 py-1.5 outline-none">
              </div>
              <div class="flex flex-col gap-1">
                <label class="font-bold">已拉取模型</label>
                <select id="setting-model-list" onchange="onModelListChange(this.value)" class="w-full bg-slate-50 border border-slate-200 rounded px-2 py-1.5 outline-none">
                  ${(activeApi.models && activeApi.models.length)
                    ? activeApi.models.map(id => `<option value="${id}" ${id === activeApi.model ? 'selected' : ''}>${id}</option>`).join('')
                    : '<option value="">(请先点击「拉取模型」)</option>'}
                </select>
              </div>
              <div class="flex items-center justify-between">
                <label>温度 <span id="temp-val">${activeApi.temperature ?? 0.7}</span></label>
                <input type="range" id="setting-api-temp" min="0" max="2" step="0.1" value="${activeApi.temperature ?? 0.7}" oninput="document.getElementById('temp-val').innerText=this.value" class="w-28">
              </div>
              <div class="flex items-center gap-2">
                <input type="checkbox" id="setting-api-stream" ${activeApi.stream ? 'checked' : ''} class="w-3 h-3">
                <label>流式输出</label>
              </div>
              <div id="setting-api-status" class="hidden text-[9px] leading-relaxed rounded-lg px-2 py-1.5 whitespace-pre-wrap"></div>
              <button type="button" id="btn-fetch-models" onclick="event.stopPropagation(); fetchApiModels();" class="w-full flex items-center justify-center gap-1 py-2 bg-slate-800 text-white font-bold rounded-lg active:bg-slate-700 transition-all">
                <i data-lucide="download" class="w-3.5 h-3.5"></i> 拉取模型
              </button>
              <button type="button" id="btn-save-api" onclick="event.stopPropagation(); saveApiAfterFetch();" class="w-full flex items-center justify-center gap-1 py-2 bg-blue-500 text-white font-bold rounded-lg active:bg-blue-600 transition-all">
                <i data-lucide="save" class="w-3.5 h-3.5"></i> 保存配置
              </button>
              <div class="flex gap-2">
                <button type="button" onclick="event.stopPropagation(); addNewApiConfig();" class="flex-1 py-1.5 bg-slate-100 text-slate-700 font-bold rounded-lg text-[9px]">新建配置</button>
                ${activeApiId !== 'default' ? `<button type="button" onclick="event.stopPropagation(); deleteApiConfig();" class="py-1.5 px-3 bg-rose-50 text-rose-600 font-bold rounded-lg text-[9px]">删除</button>` : ''}
              </div>
            </div>
          </div>

          <!-- Section 2: Custom Wallpaper -->
          <div class="border border-slate-100 rounded-xl overflow-hidden">
            <button onclick="toggleSettingsSection('wp')" class="w-full bg-slate-50 p-3 flex justify-between items-center text-slate-800">
              <h3 class="font-extrabold text-xs flex items-center gap-1.5"><i data-lucide="image" class="w-4 h-4"></i> 自定义主页壁纸</h3>
              <i id="settings-icon-wp" data-lucide="chevron-down" class="w-4 h-4 transition-transform"></i>
            </button>
            <div id="settings-sec-wp" class="hidden p-3 bg-white flex flex-col gap-2">
              <input type="file" id="wallpaper-upload" accept="image/*" class="hidden" onchange="handleWallpaperUpload(event)">
              <button onclick="document.getElementById('wallpaper-upload').click()" class="w-full py-2 border border-dashed border-slate-300 rounded-lg text-slate-600 flex items-center justify-center gap-1.5 active:bg-slate-50 transition-all">
                <i data-lucide="upload" class="w-3.5 h-3.5"></i> 上传本地图片作为壁纸
              </button>
              <div class="grid grid-cols-2 gap-2 mt-2" id="wallpaper-list-container">
                ${PRESET_WALLPAPERS.map(wp => `
                  <div onclick="selectWallpaper('${wp.id}')" class="relative rounded-lg overflow-hidden cursor-pointer h-12 border ${wallpaper.id === wp.id ? 'border-slate-800 ring-2 ring-slate-400' : 'border-slate-200'}">
                    <img src="${wp.url}" class="w-full h-full object-cover">
                  </div>
                `).join("")}
              </div>
            </div>
          </div>

          <!-- Section 3: App Icons Customization -->
          <div class="border border-slate-100 rounded-xl overflow-hidden">
            <button onclick="toggleSettingsSection('app')" class="w-full bg-slate-50 p-3 flex justify-between items-center text-slate-800">
              <h3 class="font-extrabold text-xs flex items-center gap-1.5"><i data-lucide="grid" class="w-4 h-4"></i> App 图标定制</h3>
              <i id="settings-icon-app" data-lucide="chevron-down" class="w-4 h-4 transition-transform"></i>
            </button>
            <div id="settings-sec-app" class="hidden p-3 bg-white">
              <div id="settings-app-icon-list" class="grid grid-cols-4 gap-2">
                ${Object.keys(appConfigData).map(appId => {
                  const a = appConfigData[appId] || {};
                  let iconHtml = "";
                  if (a.iconUrl) {
                    iconHtml = `<img src="${String(a.iconUrl).replace(/"/g, "&quot;")}" class="w-full h-full object-cover" alt="">`;
                  } else {
                    iconHtml = `<i data-lucide="${a.iconLucide || "circle"}" class="w-4 h-4"></i>`;
                  }
                  return `
                  <div data-icon-appid="${appId}" class="flex flex-col items-center gap-1 cursor-pointer p-1 rounded active:bg-slate-50 transition-all select-none">
                    <div class="w-8 h-8 bg-slate-50 border border-slate-200 rounded flex items-center justify-center overflow-hidden p-0">
                      ${iconHtml}
                    </div>
                    <span class="text-[8px] truncate w-full text-center">${a.name || appId}</span>
                  </div>`;
                }).join('')}
              </div>
            </div>
          </div>

          <!-- Section 3.5: 界面与挂件定制（独立菜单，位于 App图标 与 字体 之间） -->
          <div class="border border-slate-100 rounded-xl overflow-hidden">
            <button onclick="toggleSettingsSection('uiExtra')" class="w-full bg-slate-50 p-3 flex justify-between items-center text-slate-800">
              <h3 class="font-extrabold text-xs flex items-center gap-1.5"><i data-lucide="sparkles" class="w-4 h-4"></i> 界面与挂件定制</h3>
              <i id="settings-icon-uiExtra" data-lucide="chevron-down" class="w-4 h-4 transition-transform"></i>
            </button>
            <div id="settings-sec-uiExtra" class="hidden p-3 bg-white space-y-3" onclick="event.stopPropagation()">
              <div class="flex flex-col gap-1">
                <label class="font-bold text-slate-600 text-[9px]">QQ聊天接受对方信息图标 (URL)</label>
                <div class="flex gap-1.5">
                  <input type="text" id="setting-receive-icon-url" value="${((uiExtraConfig && uiExtraConfig.qqReceiveReplyIconUrl) || "").replace(/"/g, "&quot;")}" placeholder="粘贴图片 URL，留空恢复默认" class="flex-1 min-w-0 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 outline-none text-[9px]">
                  <button type="button" onclick="saveCustomReceiveReplyIconUrl()" class="px-2.5 bg-slate-800 text-white rounded-lg font-bold text-[9px] shrink-0 active:bg-slate-700">应用</button>
                </div>
              </div>
              <div class="flex flex-col gap-1">
                <label class="font-bold text-slate-600 text-[9px]">QQ聊天发送信息图标 (URL)</label>
                <div class="flex gap-1.5">
                  <input type="text" id="setting-send-icon-url" value="${((uiExtraConfig && uiExtraConfig.qqSendIconUrl) || "").replace(/"/g, "&quot;")}" placeholder="粘贴图片 URL，留空恢复默认" class="flex-1 min-w-0 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 outline-none text-[9px]">
                  <button type="button" onclick="saveCustomSendIconUrl()" class="px-2.5 bg-slate-800 text-white rounded-lg font-bold text-[9px] shrink-0 active:bg-slate-700">应用</button>
                </div>
              </div>
              <div class="flex flex-col gap-1">
                <label class="font-bold text-slate-600 text-[9px]">外框左上方吊坠小组件 (URL)</label>
                <div class="flex gap-1.5">
                  <input type="text" id="setting-frame-widget-url" value="${((uiExtraConfig && uiExtraConfig.phoneFrameWidgetUrl) || "").replace(/"/g, "&quot;")}" placeholder="粘贴图片 URL，留空恢复默认" class="flex-1 min-w-0 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 outline-none text-[9px]">
                  <button type="button" onclick="saveCustomTopLeftWidgetUrl()" class="px-2.5 bg-slate-800 text-white rounded-lg font-bold text-[9px] shrink-0 active:bg-slate-700">应用</button>
                </div>
              </div>
              <p class="text-[8px] text-slate-400 leading-relaxed">分别替换 QQ 聊天底部「接收对方信息」和「发送信息」按钮图标，以及手机外框吊坠挂件图片。</p>
            </div>
          </div>

          <!-- Section 4: Custom Font -->
          <div class="border border-slate-100 rounded-xl overflow-hidden">
            <button onclick="toggleSettingsSection('font')" class="w-full bg-slate-50 p-3 flex justify-between items-center text-slate-800">
              <h3 class="font-extrabold text-xs flex items-center gap-1.5"><i data-lucide="type" class="w-4 h-4"></i> 系统字体设置</h3>
              <i id="settings-icon-font" data-lucide="chevron-down" class="w-4 h-4 transition-transform"></i>
            </button>
            <div id="settings-sec-font" class="hidden p-3 bg-white flex flex-col gap-2">
              <input type="file" id="font-upload" accept=".ttf,.otf,.woff,.woff2" class="hidden" onchange="handleFontUpload(event)">
              <button type="button" onclick="document.getElementById('font-upload').click()" class="w-full py-2 border border-dashed border-slate-300 rounded-lg text-slate-600 flex items-center justify-center gap-1 active:bg-slate-50 transition-all">
                <i data-lucide="upload" class="w-3.5 h-3.5"></i> 上传本地字体文件 (.ttf/.otf/.woff)
              </button>
              <div class="flex flex-col gap-1.5 mt-1">
                <input type="text" id="font-name-input" placeholder="字体名称（必填）" class="w-full bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 outline-none text-[9px]">
                <div class="flex gap-2">
                  <input type="text" id="font-url-input" placeholder="字体 URL (.ttf/.woff)" class="flex-1 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 outline-none text-[9px]">
                  <button type="button" onclick="addUrlFontToList()" class="px-3 bg-slate-800 text-white rounded-lg font-bold active:bg-slate-700 transition-all shrink-0">添加</button>
                </div>
              </div>
              <p class="text-[8px] text-slate-400">字体列表（IndexedDB 存储，支持大文件）</p>
              <div id="font-list-container" class="flex flex-col gap-1.5 max-h-40 overflow-y-auto"></div>
            </div>
          </div>

          <!-- Section 5: Widget Customization -->
          <div class="border border-slate-100 rounded-xl overflow-hidden">
            <button onclick="toggleSettingsSection('widget')" class="w-full bg-slate-50 p-3 flex justify-between items-center text-slate-800">
              <h3 class="font-extrabold text-xs flex items-center gap-1.5"><i data-lucide="layout-template" class="w-4 h-4"></i> 主页小组件排版</h3>
              <i id="settings-icon-widget" data-lucide="chevron-down" class="w-4 h-4 transition-transform"></i>
            </button>
            <div id="settings-sec-widget" class="hidden bg-white p-3 space-y-3" onclick="event.stopPropagation()">
              <div class="flex flex-col gap-1.5">
                <div class="flex items-center justify-between">
                  <span class="font-bold text-[10px] text-slate-700">音乐小组件 CSS</span>
                  <button type="button" onclick="toggleWidgetCode('music-widget')" class="text-[8px] text-slate-400 font-bold">展开/收起</button>
                </div>
                <div id="code-music-widget" class="hidden space-y-1.5">
                  <textarea id="widget-css-music" rows="5" spellcheck="false" placeholder="例如：#homescreen-music-widget { border-radius: 20px; }" class="w-full bg-slate-800 text-slate-200 font-mono text-[9px] leading-relaxed rounded-lg p-2 outline-none border border-slate-700 resize-y min-h-[72px]" style="pointer-events:auto;user-select:text;-webkit-user-select:text;"></textarea>
                  <button type="button" onclick="saveWidgetCssCode('music')" class="w-full py-1.5 bg-slate-800 text-white font-bold rounded-lg text-[9px] active:bg-slate-700">保存音乐小组件</button>
                </div>
              </div>
              <div class="flex flex-col gap-1.5 border-t border-slate-100 pt-3">
                <div class="flex items-center justify-between">
                  <span class="font-bold text-[10px] text-slate-700">时钟小组件 CSS</span>
                  <button type="button" onclick="toggleWidgetCode('clock-widget')" class="text-[8px] text-slate-400 font-bold">展开/收起</button>
                </div>
                <div id="code-clock-widget" class="hidden space-y-1.5">
                  <textarea id="widget-css-clock" rows="5" spellcheck="false" placeholder="例如：#homescreen-clock-widget { opacity: 0.95; }" class="w-full bg-slate-800 text-slate-200 font-mono text-[9px] leading-relaxed rounded-lg p-2 outline-none border border-slate-700 resize-y min-h-[72px]" style="pointer-events:auto;user-select:text;-webkit-user-select:text;"></textarea>
                  <button type="button" onclick="saveWidgetCssCode('clock')" class="w-full py-1.5 bg-slate-800 text-white font-bold rounded-lg text-[9px] active:bg-slate-700">保存时钟小组件</button>
                </div>
              </div>
              <p class="text-[8px] text-slate-400 text-center">可编辑 CSS 并保存；长按主页图标可拖动排版</p>
            </div>
          </div>

          <!-- Section 6: 数据管理 导入/导出/重置 -->
          <div class="border border-slate-100 rounded-xl overflow-hidden">
            <button onclick="toggleSettingsSection('data')" class="w-full bg-slate-50 p-3 flex justify-between items-center text-slate-800">
              <h3 class="font-extrabold text-xs flex items-center gap-1.5"><i data-lucide="database" class="w-4 h-4"></i> 数据管理</h3>
              <i id="settings-icon-data" data-lucide="chevron-down" class="w-4 h-4 transition-transform"></i>
            </button>
            <div id="settings-sec-data" class="hidden p-3 bg-white space-y-2 text-[9px]" onclick="event.stopPropagation()">
              <p class="text-[8px] text-slate-400 leading-relaxed">导出包含 localStorage 全部自定义数据；字体文件在 IndexedDB，导出会尽量附带字体记录。</p>
              <button type="button" onclick="exportAllLumuData()" class="w-full py-2 bg-slate-800 text-white rounded-lg font-bold active:bg-slate-700 flex items-center justify-center gap-1.5">
                <i data-lucide="download" class="w-3.5 h-3.5"></i> 导出所有数据
              </button>
              <input type="file" id="import-data-file" accept=".json,application/json" class="hidden" onchange="importAllLumuData(event)">
              <button type="button" onclick="document.getElementById('import-data-file').click()" class="w-full py-2 bg-sky-500 text-white rounded-lg font-bold active:bg-sky-600 flex items-center justify-center gap-1.5">
                <i data-lucide="upload" class="w-3.5 h-3.5"></i> 导入数据
              </button>
              <button type="button" onclick="resetAllLumuData()" class="w-full py-2 bg-rose-50 text-rose-500 border border-rose-100 rounded-lg font-bold active:bg-rose-100 flex items-center justify-center gap-1.5">
                <i data-lucide="refresh-cw" class="w-3.5 h-3.5"></i> 重置应用
              </button>
            </div>
          </div>

        </div>
      `;
      container.innerHTML = profileHtml;
      try {
        container.style.display = "block";
        container.style.visibility = "visible";
        container.style.opacity = "1";
        container.style.flex = "1 1 auto";
        container.style.minHeight = "0";
        container.style.overflowY = "auto";
        var viewSettings = document.getElementById("view-settings");
        if (viewSettings) {
          viewSettings.style.display = "flex";
          viewSettings.style.flexDirection = "column";
          viewSettings.style.backgroundColor = "#f2f2f7";
        }
      } catch (eVis) {}
      try { bindSettingsIconCustomizeClicks(); } catch (eBind) { console.error(eBind); }
      try { loadWidgetCssIntoEditors(); } catch (eW) { console.error(eW); }
      try { renderWallpaperList(); } catch (eWp) { console.error(eWp); }
      if (typeof lucide !== "undefined") {
        try { lucide.createIcons(); } catch (eL) {}
      }
      } catch (errRender) {
        console.error("[settings] renderSettings failed", errRender);
        try {
          container.innerHTML =
            '<div class="bg-white rounded-2xl p-4 shadow-sm text-[11px] text-rose-600 space-y-2">' +
            '<p class="font-extrabold">设置面板渲染失败</p>' +
            '<p class="text-slate-500 text-[9px] break-all">' +
            String(errRender && errRender.message ? errRender.message : errRender) +
            "</p>" +
            '<button type="button" onclick="try{renderSettings()}catch(e){}" class="w-full py-2 bg-slate-800 text-white rounded-xl font-bold">重试</button>' +
            "</div>";
        } catch (eFb) {}
      }
    }

    // ========== 全局数据管理：导出 / 导入 / 重置 ==========

    async function exportAllLumuData() {
      try {
        var payload = {
          version: 1,
          exportedAt: new Date().toISOString(),
          localStorage: {},
          fonts: []
        };
        // 打包 localStorage 中所有 lumu / 相关键
        for (var i = 0; i < localStorage.length; i++) {
          var k = localStorage.key(i);
          if (!k) continue;
          if (k.indexOf("lumu_") === 0 || k.indexOf("lumu") === 0) {
            payload.localStorage[k] = localStorage.getItem(k);
          }
        }
        // 尽量导出 IndexedDB 字体（含 dataUrl；blob 转 base64 可能失败则只记元数据）
        try {
          var allFonts = await fontDbGetAll();
          for (var fi = 0; fi < allFonts.length; fi++) {
            var f = allFonts[fi];
            var item = {
              id: f.id,
              name: f.name,
              type: f.type,
              url: f.url || "",
              mime: f.mime || "",
              dataUrl: f.dataUrl || null,
              createdAt: f.createdAt || 0
            };
            if (!item.dataUrl && f.blob) {
              try {
                item.dataUrl = await new Promise(function(resolve, reject) {
                  var r = new FileReader();
                  r.onload = function() { resolve(r.result); };
                  r.onerror = reject;
                  r.readAsDataURL(f.blob);
                });
              } catch (be) {
                item.blobExportFailed = true;
              }
            }
            payload.fonts.push(item);
          }
        } catch (fe) {
          payload.fontsNote = "IndexedDB 字体读取失败，仅导出了 localStorage";
        }

        var blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
        var a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = "my-theme-backup.json";
        document.body.appendChild(a);
        a.click();
        setTimeout(function() {
          URL.revokeObjectURL(a.href);
          a.remove();
        }, 500);
        showIosToast("已导出备份文件", "download");
      } catch (e) {
        console.error(e);
        showIosToast("导出失败", "alert-circle");
      }
    }

    function importAllLumuData(e) {
      var file = e.target.files && e.target.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = async function(ev) {
        try {
          var data = JSON.parse(ev.target.result);
          if (!data || typeof data !== "object") throw new Error("invalid json");

          // 覆盖/合并 localStorage
          var ls = data.localStorage || data;
          if (ls && typeof ls === "object" && !Array.isArray(ls)) {
            // 若是完整备份结构
            if (data.localStorage) {
              Object.keys(data.localStorage).forEach(function(k) {
                try { localStorage.setItem(k, data.localStorage[k]); } catch (err) {}
              });
            } else {
              // 兼容：直接是键值 map
              Object.keys(ls).forEach(function(k) {
                if (k === "version" || k === "exportedAt" || k === "fonts") return;
                try {
                  var v = ls[k];
                  localStorage.setItem(k, typeof v === "string" ? v : JSON.stringify(v));
                } catch (err) {}
              });
            }
          }

          // 导入字体到 IndexedDB
          if (Array.isArray(data.fonts) && data.fonts.length) {
            try {
              for (var i = 0; i < data.fonts.length; i++) {
                var f = data.fonts[i];
                if (!f || !f.id) continue;
                await fontDbPut({
                  id: f.id,
                  name: f.name || "导入字体",
                  type: f.type || (f.url ? "url" : "file"),
                  url: f.url || "",
                  dataUrl: f.dataUrl || null,
                  blob: null,
                  mime: f.mime || "",
                  createdAt: f.createdAt || Date.now()
                });
              }
            } catch (fe) {
              console.error("import fonts failed", fe);
            }
          }

          showIosToast("导入成功，正在刷新…", "check-circle");
          setTimeout(function() { window.location.reload(); }, 400);
        } catch (err) {
          console.error(err);
          showIosToast("导入失败：JSON 无效", "alert-circle");
        }
        e.target.value = "";
      };
      reader.onerror = function() {
        showIosToast("读取文件失败", "alert-circle");
        e.target.value = "";
      };
      reader.readAsText(file);
    }

    async function resetAllLumuData() {
      var runReset = async function () {
        try {
          // 清除 localStorage 中所有 lumu 相关键（以及全量 clear 按需求）
          localStorage.clear();
        } catch (e) {}
        try {
          var all = await fontDbGetAll();
          for (var i = 0; i < all.length; i++) {
            await fontDbDelete(all[i].id);
          }
          // 额外 clear object store
          var db = await openFontDB();
          await new Promise(function (resolve, reject) {
            var tx = db.transaction(FONT_STORE, "readwrite");
            tx.objectStore(FONT_STORE).clear();
            tx.oncomplete = function () { resolve(); };
            tx.onerror = function () { reject(tx.error); };
          });
        } catch (fe) {
          console.error("clear fonts failed", fe);
        }
        window.location.reload();
      };

      if (typeof showIOSConfirm === "function") {
        showIOSConfirm(
          "重置应用",
          "确定清除全部数据并刷新？此操作不可恢复。",
          function () { runReset(); },
          { confirmText: "重置", destructive: true }
        );
      } else {
        runReset();
      }
    }

    // Modal and Customization Logic

    function toggleWidgetCode(id) {
      const el = document.getElementById(`code-${id}`);
      if (el) el.classList.toggle('hidden');
    }

    // 弹窗内本地上传的图标 Base64，不直接塞进输入框显示
    let pendingAppIconDataUrl = null;

    function openIconCustomizeModal(appId) {
      try {
        if (!appId || !appConfigData || !appConfigData[appId]) {
          console.warn("[settings] openIconCustomizeModal: invalid appId", appId);
          return;
        }
        const app = appConfigData[appId];
        pendingAppIconDataUrl = null;

        const existingUrl = app.iconUrl || "";
        const isDataUrl = existingUrl.startsWith("data:image");
        const isHttpUrl = existingUrl.startsWith("http");
        // 输入框：本地 Base64 不显示乱码，只显示占位文案
        let inputDisplay = "";
        let inputReadonly = false;
        if (isDataUrl) {
          inputDisplay = "[已选择本地图片]";
          inputReadonly = true;
          pendingAppIconDataUrl = existingUrl;
        } else if (isHttpUrl) {
          inputDisplay = existingUrl;
        } else {
          inputDisplay = "";
        }
        const previewSrc = isDataUrl || isHttpUrl ? existingUrl : "";

        const modalBody = document.getElementById("ios-modal-body");
        const overlay = document.getElementById("ios-modal");
        if (!modalBody || !overlay) {
          console.warn("[settings] ios-modal missing");
          return;
        }
        modalBody.innerHTML = `
          <h3 class="font-extrabold text-sm text-slate-800 text-center mb-2">定制 ${app.name}</h3>
          <div class="flex flex-col gap-3 text-xs">
            <div class="flex flex-col gap-1">
              <label class="font-bold text-slate-600">应用名称:</label>
              <input type="text" id="modal-app-name" value="${String(app.name).replace(/"/g, "&quot;")}" class="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 outline-none">
            </div>
            <div class="flex flex-col gap-1">
              <label class="font-bold text-slate-600">图标链接 (URL):</label>
              <input type="text" id="modal-app-icon" value="${String(inputDisplay).replace(/"/g, "&quot;")}" placeholder="https://..." class="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 outline-none" ${inputReadonly ? "readonly" : ""} oninput="onModalAppIconUrlInput()">
            </div>
            <div id="modal-app-icon-preview-wrap" class="flex items-center gap-2 ${previewSrc ? "" : "hidden"}">
              <div class="w-10 h-10 rounded-xl overflow-hidden border border-slate-200 bg-slate-50 shrink-0">
                <img id="modal-app-icon-preview" src="${previewSrc ? String(previewSrc).replace(/"/g, "&quot;") : ""}" class="w-full h-full object-cover" alt="">
              </div>
              <span class="text-[9px] text-slate-500">图标预览</span>
              <button type="button" onclick="clearModalAppIconLocal()" class="ml-auto text-[9px] text-rose-500 font-bold">清除图片</button>
            </div>
            <div class="flex flex-col gap-1">
              <label class="font-bold text-slate-600">或上传本地图片:</label>
              <input type="file" id="modal-app-file" accept="image/*" class="hidden" onchange="handleAppIconUpload(event)">
              <button type="button" onclick="document.getElementById('modal-app-file').click()" class="w-full py-2 border border-dashed border-slate-300 rounded-lg text-slate-600 flex items-center justify-center gap-1 active:bg-slate-50 transition-all">
                <i data-lucide="upload" class="w-3.5 h-3.5"></i> 选择图片
              </button>
            </div>
            <div class="flex gap-2 mt-3">
              <button type="button" onclick="closeIosModal()" class="flex-1 py-2 bg-slate-100 text-slate-600 font-bold rounded-xl active:bg-slate-200 transition-all">取消</button>
              <button type="button" onclick="saveAppCustomization('${appId}')" class="flex-1 py-2 bg-blue-500 text-white font-bold rounded-xl active:bg-blue-600 transition-all">保存更改</button>
            </div>
          </div>
        `;

        overlay.classList.add("active");
        try {
          overlay.style.display = "flex";
          overlay.style.opacity = "1";
          overlay.style.pointerEvents = "auto";
          overlay.style.zIndex = "10050";
        } catch (eShow) {}
        if (typeof lucide !== "undefined") lucide.createIcons();
      } catch (err) {
        console.error("openIconCustomizeModal", err);
      }
    }

    /** 设置页图标列表：用 addEventListener 绑定，避免内联 onclick 作用域问题 */
    function bindSettingsIconCustomizeClicks() {
      const list = document.getElementById("settings-app-icon-list");
      if (!list) return;
      list.querySelectorAll("[data-icon-appid]").forEach(function (el) {
        if (el._iconCustomBound) return;
        el._iconCustomBound = true;
        el.addEventListener("click", function (e) {
          try {
            if (e) {
              e.preventDefault();
              e.stopPropagation();
            }
          } catch (eSp) {}
          const id = el.getAttribute("data-icon-appid");
          if (id) openIconCustomizeModal(id);
        }, false);
      });
    }

    function onModalAppIconUrlInput() {
      const input = document.getElementById("modal-app-icon");
      if (!input || input.readOnly) return;
      // 用户手动改 URL 时，清掉本地 pending Base64
      pendingAppIconDataUrl = null;
      const v = input.value.trim();
      const wrap = document.getElementById("modal-app-icon-preview-wrap");
      const img = document.getElementById("modal-app-icon-preview");
      if (v.startsWith("http") && img && wrap) {
        img.src = v;
        wrap.classList.remove("hidden");
      } else if (wrap && !pendingAppIconDataUrl) {
        wrap.classList.add("hidden");
      }
    }

    function clearModalAppIconLocal() {
      pendingAppIconDataUrl = null;
      const input = document.getElementById("modal-app-icon");
      if (input) {
        input.value = "";
        input.readOnly = false;
        input.placeholder = "https://...";
      }
      const wrap = document.getElementById("modal-app-icon-preview-wrap");
      const img = document.getElementById("modal-app-icon-preview");
      if (img) img.removeAttribute("src");
      if (wrap) wrap.classList.add("hidden");
      const file = document.getElementById("modal-app-file");
      if (file) file.value = "";
    }

    function handleAppIconUpload(e) {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = function(event) {
        const dataUrl = event.target.result;
        if (!dataUrl || !String(dataUrl).startsWith("data:image")) {
          showIosToast("图片读取失败", "alert-circle");
          return;
        }
        // Base64 存到状态，不把长串塞进输入框
        pendingAppIconDataUrl = dataUrl;
        const input = document.getElementById("modal-app-icon");
        if (input) {
          input.value = "[已选择本地图片]";
          input.readOnly = true;
        }
        const wrap = document.getElementById("modal-app-icon-preview-wrap");
        const img = document.getElementById("modal-app-icon-preview");
        if (img) img.src = dataUrl;
        if (wrap) wrap.classList.remove("hidden");
        showIosToast("已选择本地图片", "image");
      };
      reader.onerror = function() {
        showIosToast("图片读取失败", "alert-circle");
      };
      reader.readAsDataURL(file);
    }

    function closeIosModal() {
      const overlay = document.getElementById("ios-modal");
      if (overlay) {
        overlay.classList.remove("active");
        try {
          // 打开时若写过 display:flex，关闭必须强制 none，否则遮罩死锁
          overlay.style.display = "none";
          overlay.style.opacity = "0";
          overlay.style.pointerEvents = "none";
        } catch (eClr) {}
      }
      pendingAppIconDataUrl = null;
      try {
        if (typeof pendingQqFriendAvatar !== "undefined") pendingQqFriendAvatar = "";
      } catch (eAv) {}
    }

    // ===== 主页小组件 CSS 编辑 =====
    var wallpaperLongPressTimer = null;

    function getWidgetCssStore() {
      try {
        var raw = localStorage.getItem("lumu_v2_widget_css");
        if (!raw) return { music: "", clock: "" };
        var o = JSON.parse(raw);
        return {
          music: (o && typeof o.music === "string") ? o.music : "",
          clock: (o && typeof o.clock === "string") ? o.clock : ""
        };
      } catch (e) {
        return { music: "", clock: "" };
      }
    }

    function applyWidgetCssStyles() {
      try {
        var store = getWidgetCssStore();
        var styleMusic = document.getElementById("lumu-widget-css-music");
        if (!styleMusic) {
          styleMusic = document.createElement("style");
          styleMusic.id = "lumu-widget-css-music";
          document.head.appendChild(styleMusic);
        }
        var styleClock = document.getElementById("lumu-widget-css-clock");
        if (!styleClock) {
          styleClock = document.createElement("style");
          styleClock.id = "lumu-widget-css-clock";
          document.head.appendChild(styleClock);
        }
        styleMusic.textContent = store.music || "";
        styleClock.textContent = store.clock || "";
      } catch (e) {
        console.error("applyWidgetCssStyles", e);
      }
    }

    function loadWidgetCssIntoEditors() {
      try {
        var store = getWidgetCssStore();
        var musicEl = document.getElementById("widget-css-music");
        var clockEl = document.getElementById("widget-css-clock");
        if (musicEl) {
          musicEl.removeAttribute("readonly");
          musicEl.removeAttribute("disabled");
          musicEl.readOnly = false;
          musicEl.disabled = false;
          musicEl.value = store.music || "";
          musicEl.style.pointerEvents = "auto";
          musicEl.style.userSelect = "text";
        }
        if (clockEl) {
          clockEl.removeAttribute("readonly");
          clockEl.removeAttribute("disabled");
          clockEl.readOnly = false;
          clockEl.disabled = false;
          clockEl.value = store.clock || "";
          clockEl.style.pointerEvents = "auto";
          clockEl.style.userSelect = "text";
        }
        applyWidgetCssStyles();
      } catch (e) {
        console.error("loadWidgetCssIntoEditors", e);
      }
    }

    function saveWidgetCssCode(kind) {
      try {
        var key = (kind === "clock") ? "clock" : "music";
        var elId = key === "clock" ? "widget-css-clock" : "widget-css-music";
        var el = document.getElementById(elId);
        if (!el) {
          showIosToast("找不到编辑框", "alert-circle");
          return;
        }
        el.removeAttribute("readonly");
        el.removeAttribute("disabled");
        var store = getWidgetCssStore();
        store[key] = String(el.value || "");
        localStorage.setItem("lumu_v2_widget_css", JSON.stringify(store));
        applyWidgetCssStyles();
        showIosToast(key === "clock" ? "时钟小组件 CSS 已保存" : "音乐小组件 CSS 已保存", "check-circle");
      } catch (e) {
        console.error("saveWidgetCssCode", e);
        showIosToast("保存失败", "alert-circle");
      }
    }

    // ========== QQ：右上角 + / 添加好友 NPC ==========

    function saveAppCustomization(appId) {
      const nameEl = document.getElementById("modal-app-name");
      const iconEl = document.getElementById("modal-app-icon");
      if (!nameEl || !iconEl || !appConfigData[appId]) return;

      const newName = nameEl.value.trim();
      if (!newName) {
        showIosToast("名称不能为空", "alert-circle");
        return;
      }

      appConfigData[appId].name = newName;

      // 优先：本地上传的 Base64；其次：输入框里的 http(s) URL
      let finalIconUrl = "";
      if (pendingAppIconDataUrl && String(pendingAppIconDataUrl).startsWith("data:image")) {
        finalIconUrl = pendingAppIconDataUrl;
      } else {
        const typed = iconEl.value.trim();
        if (typed && typed !== "[已选择本地图片]" && (typed.startsWith("http") || typed.startsWith("data:image"))) {
          finalIconUrl = typed;
        }
      }

      if (finalIconUrl) {
        appConfigData[appId].iconUrl = finalIconUrl;
        appConfigData[appId].isTextIcon = false;
      } else {
        // 清空自定义图，恢复默认 lucide / 文字图标
        appConfigData[appId].iconUrl = "";
        const def = DEFAULT_APP_CONFIG[appId] || {};
        appConfigData[appId].iconLucide = def.iconLucide || "circle";
        appConfigData[appId].isTextIcon = !!def.isTextIcon;
      }

      try {
        localStorage.setItem("lumu_v2_app_configs", JSON.stringify(appConfigData));
      } catch (err) {}
      saveState();
      renderHomescreenApps();
      // 若设置页图标列表在，局部刷新预览
      const list = document.getElementById("settings-app-icon-list");
      if (list) {
        try {
          ensureAppConfig();
          list.innerHTML = Object.keys(appConfigData).map(id => {
            const a = appConfigData[id];
            let iconHtml = "";
            if (a.iconUrl) {
              iconHtml = `<img src="${String(a.iconUrl).replace(/"/g, "&quot;")}" class="w-full h-full object-cover" alt="">`;
            } else {
              iconHtml = `<i data-lucide="${a.iconLucide || "circle"}" class="w-4 h-4"></i>`;
            }
            return `<div data-icon-appid="${id}" class="flex flex-col items-center gap-1 cursor-pointer p-1 rounded active:bg-slate-50 transition-all select-none">
              <div class="w-8 h-8 bg-slate-50 border border-slate-200 rounded flex items-center justify-center overflow-hidden p-0">${iconHtml}</div>
              <span class="text-[8px] truncate w-full text-center">${a.name}</span>
            </div>`;
          }).join("");
          bindSettingsIconCustomizeClicks();
          if (typeof lucide !== "undefined") lucide.createIcons();
        } catch (e) {}
      }
      closeIosModal();
      showIosToast("应用定制已保存", "check-circle");
    }

    function showIosToast(msg, iconName = "info") {
      const toast = document.getElementById("ios-toast");
      document.getElementById("ios-toast-msg").innerText = msg;
      const iconEl = document.getElementById("ios-toast-icon");
      iconEl.setAttribute("data-lucide", iconName);
      lucide.createIcons();
      
      toast.classList.add("active");
      setTimeout(() => {
        toast.classList.remove("active");
      }, 2000);
    }

    function handleWallpaperUpload(e) {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      // 用 FileReader 生成可持久化的 dataURL（blob URL 刷新会失效，无法可靠存 localStorage）
      const reader = new FileReader();
      reader.onload = function(event) {
        const url = event.target.result;
        const customId = "custom-" + Date.now();
        const newWp = { id: customId, name: "自定义壁纸", url: url };
        // 只加入列表，不直接应用；玩家点击列表项再切换
        PRESET_WALLPAPERS.push(newWp);
        try { localStorage.setItem("lumu_v2_wallpaper_list", JSON.stringify(PRESET_WALLPAPERS)); } catch (err) {}
        renderWallpaperList();
        showIosToast("已加入壁纸列表，点击即可切换", "image");
        e.target.value = "";
      };
      reader.readAsDataURL(file);
    }

    function clearWallpaperLongPressTimer() {
      try {
        if (wallpaperLongPressTimer) clearTimeout(wallpaperLongPressTimer);
      } catch (e) {}
      wallpaperLongPressTimer = null;
    }

    function deleteCustomWallpaper(id) {
      try {
        if (!id || String(id).indexOf("custom-") !== 0) {
          showIosToast("预设壁纸不可删除", "info");
          return;
        }
        var idx = PRESET_WALLPAPERS.findIndex(function(w) { return w && w.id === id; });
        if (idx < 0) return;
        var wasActive = wallpaper && wallpaper.id === id;
        PRESET_WALLPAPERS.splice(idx, 1);
        try { localStorage.setItem("lumu_v2_wallpaper_list", JSON.stringify(PRESET_WALLPAPERS)); } catch (err) {}
        if (wasActive) {
          var fallback = PRESET_WALLPAPERS[0];
          if (fallback) {
            wallpaper = fallback;
            applyWallpaper(fallback.url);
            try { localStorage.setItem("lumu_v2_wallpaper", JSON.stringify(wallpaper)); } catch (err2) {}
            try { saveState(); } catch (eS) {}
          }
        }
        renderWallpaperList();
        showIosToast("已删除自定义壁纸", "check-circle");
      } catch (e) {
        console.error("deleteCustomWallpaper", e);
      }
    }

    function renderWallpaperList() {
      const container = document.getElementById("wallpaper-list-container");
      if (!container) return;
      const currentId = wallpaper && wallpaper.id;
      container.innerHTML = "";
      (PRESET_WALLPAPERS || []).forEach(function(wp) {
        if (!wp || !wp.id) return;
        var isCustom = String(wp.id).indexOf("custom-") === 0;
        var tile = document.createElement("div");
        tile.className = "relative rounded-lg overflow-hidden cursor-pointer h-12 border " +
          (currentId === wp.id ? "border-slate-800 ring-2 ring-slate-400" : "border-slate-200");
        tile.setAttribute("data-wallpaper-id", wp.id);
        tile.style.touchAction = "manipulation";
        tile.innerHTML = '<img src="' + String(wp.url || "").replace(/"/g, "&quot;") + '" class="w-full h-full object-cover pointer-events-none" alt="" draggable="false">' +
          (isCustom ? '<span class="absolute bottom-0 right-0 text-[7px] bg-black/50 text-white px-1 leading-tight">长按删</span>' : "");

        var suppressedClick = false;
        tile.addEventListener("click", function(e) {
          if (suppressedClick) {
            suppressedClick = false;
            try { e.preventDefault(); e.stopPropagation(); } catch (e0) {}
            return;
          }
          selectWallpaper(wp.id);
        });

        if (isCustom) {
          tile.addEventListener("pointerdown", function(e) {
            if (e && e.button != null && e.button !== 0) return;
            clearWallpaperLongPressTimer();
            suppressedClick = false;
            wallpaperLongPressTimer = setTimeout(function() {
              wallpaperLongPressTimer = null;
              suppressedClick = true;
              var wid = wp.id;
              if (typeof showIOSConfirm === "function") {
                showIOSConfirm("删除壁纸", "确定删除这张自定义壁纸？", function () {
                  deleteCustomWallpaper(wid);
                }, { confirmText: "删除", destructive: true });
              } else {
                try { deleteCustomWallpaper(wid); } catch (eDel) {}
              }
            }, 600);
          });
          tile.addEventListener("pointerup", clearWallpaperLongPressTimer);
          tile.addEventListener("pointercancel", clearWallpaperLongPressTimer);
          tile.addEventListener("pointerleave", clearWallpaperLongPressTimer);
          tile.addEventListener("contextmenu", function(e) {
            try { e.preventDefault(); } catch (eC) {}
          });
        }
        container.appendChild(tile);
      });
    }

    function selectWallpaper(id) {
      const wp = PRESET_WALLPAPERS.find(w => w.id === id);
      if (!wp) return;
      wallpaper = wp;
      applyWallpaper(wp.url);
      try { localStorage.setItem("lumu_v2_wallpaper", JSON.stringify(wallpaper)); } catch (err) {}
      saveState();
      renderWallpaperList();
      showIosToast("壁纸已更换", "check-circle");
    }

    // handleFontUpload / applyUrlFont / loadAndApplyCustomFont 已上移到 IndexedDB 字体模块

    function switchApiConfig(id) {
      // 切换预设时只更新表单，不整页重绘，避免折叠被收起
      activeApiId = id;
      saveState();
      const cfg = getActiveApi();
      const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v ?? ""; };
      setVal("setting-api-name", cfg.name);
      setVal("setting-api-endpoint", cfg.endpoint);
      setVal("setting-api-key", cfg.key);
      setVal("setting-api-model", cfg.model);
      setVal("setting-api-temp", cfg.temperature);
      const tempVal = document.getElementById("temp-val");
      if (tempVal) tempVal.innerText = cfg.temperature;
      const streamEl = document.getElementById("setting-api-stream");
      if (streamEl) streamEl.checked = !!cfg.stream;
      const listEl = document.getElementById("setting-model-list");
      if (listEl) {
        listEl.innerHTML = (cfg.models && cfg.models.length)
          ? cfg.models.map(m => `<option value="${m}" ${m === cfg.model ? "selected" : ""}>${m}</option>`).join("")
          : `<option value="">(请先点击拉取模型)</option>`;
      }
      const saveBtn = document.getElementById("btn-save-api");
      if (saveBtn) saveBtn.disabled = !!(cfg.key && !cfg.modelsFetched);
      const sel = document.getElementById("setting-api-select");
      if (sel) sel.value = id;
    }

    function addNewApiConfig() {
      // 新建配置，只往下拉框追加，不强制收起面板
      const newId = "api-" + Date.now();
      const name = "新配置 " + apiConfigs.length;
      apiConfigs.push({
        id: newId, name, endpoint: "", key: "", model: "gemini-3.5-flash", temperature: 0.7, stream: false, models: [], modelsFetched: false
      });
      activeApiId = newId;
      saveState();
      const sel = document.getElementById("setting-api-select");
      if (sel) {
        const opt = document.createElement("option");
        opt.value = newId;
        opt.textContent = name;
        opt.selected = true;
        sel.appendChild(opt);
      }
      switchApiConfig(newId);
      showIosToast("已新建配置，请填写后拉取模型", "info");
    }

    function deleteApiConfig() {
      if (activeApiId === "default") return;
      apiConfigs = apiConfigs.filter(c => c.id !== activeApiId);
      activeApiId = "default";
      saveState();
      // 轻量刷新下拉，不重绘整个设置页
      const sel = document.getElementById("setting-api-select");
      if (sel) {
        sel.innerHTML = apiConfigs.map(c => `<option value="${c.id}" ${c.id === activeApiId ? "selected" : ""}>${c.name}</option>`).join("");
      }
      switchApiConfig("default");
      showIosToast("已删除配置", "check-circle");
    }

    function saveApiSetting() {
      saveApiAfterFetch();
    }

    // Affection grids on the left pane

    function generateSingleFileCode() {
      return "";
    }

    function copyFullCode() {
    }

    function downloadFullCode() {
    }

    // ===== 任务1：统一规范设置页全屏容器样式（盖住壁纸） =====
    (function ensureSettingsViewShell() {
      function apply() {
        var el = document.getElementById("view-settings");
        if (!el) return;
        try {
          el.style.position = "absolute";
          el.style.top = "0";
          el.style.left = "0";
          el.style.width = "100%";
          el.style.height = "100%";
          el.style.zIndex = "9999";
          el.style.boxSizing = "border-box";
          if (!el.style.backgroundColor) el.style.backgroundColor = "#f8fafc";
          el.style.overflow = el.style.overflow || "hidden";
        } catch (e) {}
      }
      if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", apply);
      } else {
        apply();
      }
    })();

    // 启动时应用已保存的小组件 CSS
    try { applyWidgetCssStyles(); } catch (eInitCss) {}

    // 导出到 window，保证 HTML 内联 onclick / 跨脚本可调用
    try {
      window.renderSettings = renderSettings;
      window.openIconCustomizeModal = openIconCustomizeModal;
      window.closeIosModal = closeIosModal;
      window.showIosToast = showIosToast;
      window.saveAppCustomization = saveAppCustomization;
      window.saveWidgetCssCode = saveWidgetCssCode;
      window.loadWidgetCssIntoEditors = loadWidgetCssIntoEditors;
      window.toggleWidgetCode = toggleWidgetCode;
      window.selectWallpaper = selectWallpaper;
      window.renderWallpaperList = renderWallpaperList;
      window.deleteCustomWallpaper = deleteCustomWallpaper;
      window.handleWallpaperUpload = handleWallpaperUpload;
      window.onModalAppIconUrlInput = onModalAppIconUrlInput;
      window.clearModalAppIconLocal = clearModalAppIconLocal;
      window.handleAppIconUpload = handleAppIconUpload;
      window.bindSettingsIconCustomizeClicks = bindSettingsIconCustomizeClicks;
      window.toggleSettingsSection = toggleSettingsSection;
      window.applyWidgetCssStyles = applyWidgetCssStyles;
    } catch (eExp) {
      console.error("export settings globals", eExp);
    }
