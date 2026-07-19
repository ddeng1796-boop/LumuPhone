// ===== main.js — 全局状态、时钟、Home/桌面渲染与初始化 =====

    /**
     * 酒馆 (SillyTavern) 联动全局接口
     * - getAcivePrompt: 读取世界书某 App 当前激活条目的提示词
     * - updateNPC: 外部向手机注入/更新 NPC 数据
     */
    window.LumuPhoneAPI = {
      /** @param {string} appName moments|weibo|x|taobao 等 */
      getAcivePrompt: function (appName) {
        try {
          var key = String(appName || "").toLowerCase().trim();
          var alias = {
            moment: "moments",
            moments: "moments",
            朋友圈: "moments",
            weibo: "weibo",
            微博: "weibo",
            twitter: "x",
            x: "x",
            推特: "x",
            taobao: "taobao",
            淘宝: "taobao"
          };
          key = alias[key] || key;
          if (typeof window.getActiveWorldbookPrompt === "function") {
            return window.getActiveWorldbookPrompt(key) || "";
          }
          // 兜底：直接读 localStorage.worldbookProfiles
          try {
            var raw = localStorage.getItem("worldbookProfiles");
            if (!raw) return "";
            var store = JSON.parse(raw);
            var aid = store.currentActiveProfileId || store.activeId;
            var profile = (store.profiles || []).find(function (p) { return p && p.id === aid; }) || (store.profiles || [])[0];
            if (!profile || !profile.prompts) return "";
            var list = profile.prompts[key];
            if (typeof list === "string") return list;
            if (!Array.isArray(list) || !list.length) return "";
            var active = list.find(function (e) { return e && e.isActive; });
            return String((active && active.text) || (list[0] && list[0].text) || "");
          } catch (e2) {
            return "";
          }
        } catch (e) {
          console.error("LumuPhoneAPI.getAcivePrompt", e);
          return "";
        }
      },
      /**
       * 供酒馆外部传入 NPC 数据
       * @param {object|object[]} npcData { id, name, avatar, gender, bio, ... } 或数组
       */
      updateNPC: function (npcData) {
        try {
          var list = Array.isArray(npcData) ? npcData : [npcData];
          if (!window.qqFriendsList || !Array.isArray(window.qqFriendsList)) {
            try {
              if (typeof qqFriendsList !== "undefined" && Array.isArray(qqFriendsList)) {
                window.qqFriendsList = qqFriendsList;
              } else {
                window.qqFriendsList = [];
              }
            } catch (e0) {
              window.qqFriendsList = [];
            }
          }
          list.forEach(function (npc) {
            if (!npc || typeof npc !== "object") return;
            var id = npc.id || ("npc_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6));
            var friends = window.qqFriendsList;
            try {
              if (typeof qqFriendsList !== "undefined" && Array.isArray(qqFriendsList)) friends = qqFriendsList;
            } catch (eF) {}
            var idx = friends.findIndex(function (f) { return f && f.id === id; });
            var merged = Object.assign({}, idx >= 0 ? friends[idx] : {}, npc, {
              id: id,
              name: npc.name || (idx >= 0 ? friends[idx].name : "NPC"),
              isCustom: true
            });
            if (idx >= 0) friends[idx] = merged;
            else friends.push(merged);
            window.qqFriendsList = friends;
            try { if (typeof qqFriendsList !== "undefined") qqFriendsList = friends; } catch (e1) {}
            try {
              if (typeof INITIAL_CHARACTERS !== "undefined" && Array.isArray(INITIAL_CHARACTERS)) {
                var cIdx = INITIAL_CHARACTERS.findIndex(function (c) { return c && c.id === id; });
                if (cIdx >= 0) INITIAL_CHARACTERS[cIdx] = Object.assign({}, INITIAL_CHARACTERS[cIdx], merged);
                else INITIAL_CHARACTERS.push(Object.assign({}, merged));
              }
            } catch (e2) {}
          });
          try { if (typeof saveState === "function") saveState(); } catch (eS) {}
          try { if (typeof renderQq === "function") renderQq(); } catch (eR) {}
          return true;
        } catch (e) {
          console.error("LumuPhoneAPI.updateNPC", e);
          return false;
        }
      }
    };

    // Mock default data — 系统默认 4 张不可删；自定义项 isCustom:true 用 Base64 持久化
    const DEFAULT_WALLPAPERS = [
      { id: "pink-gradient", name: "粉嫩梦境", url: "https://images.unsplash.com/photo-1579783900882-c0d3dad7b119?w=600&auto=format&fit=crop&q=60", isCustom: false },
      { id: "retro-sky", name: "复古像素天空", url: "https://images.unsplash.com/photo-1550684848-fac1c5b4e853?w=600&auto=format&fit=crop&q=60", isCustom: false },
      { id: "cozy-cats", name: "温馨暖烘烘", url: "https://images.unsplash.com/photo-1548199973-03cce0bbc87b?w=600&auto=format&fit=crop&q=60", isCustom: false },
      { id: "vintage-grid", name: "iOS经典网格", url: "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=600&auto=format&fit=crop&q=60", isCustom: false }
    ];
    const DEFAULT_WALLPAPER_IDS = DEFAULT_WALLPAPERS.map(w => w.id);
    var PRESET_WALLPAPERS = DEFAULT_WALLPAPERS.map(w => ({ ...w }));
    (function loadWallpaperListFromStorage() {
      try {
        const raw = localStorage.getItem("lumu_v2_wallpaper_list");
        if (!raw) return;
        const saved = JSON.parse(raw);
        if (!Array.isArray(saved) || !saved.length) return;
        // 过滤无效 blob URL；只保留可持久化的 http/https/data:
        const cleaned = saved.filter(w => {
          if (!w || !w.id || !w.url) return false;
          const u = String(w.url);
          if (u.startsWith("blob:")) return false;
          return true;
        }).map(w => ({
          id: w.id,
          name: w.name || "壁纸",
          url: w.url,
          isCustom: !!w.isCustom || String(w.id).startsWith("custom-")
        }));
        // 保证 4 张默认始终在前
        const customOnly = cleaned.filter(w => w.isCustom && !DEFAULT_WALLPAPER_IDS.includes(w.id));
        PRESET_WALLPAPERS = DEFAULT_WALLPAPERS.map(w => ({ ...w })).concat(customOnly);
      } catch (e) {}
    })();

    const PRESET_FONTS = [
      { id: "system", name: "系统默认", fontFamily: "Inter, sans-serif" },
      { id: "cute-hand", name: "可爱少女手写", fontFamily: "'ZCOOL KuaiLe', cursive, sans-serif" },
      { id: "pixel-art", name: "复古8位像素", fontFamily: "'JetBrains Mono', monospace" }
    ];

    // 初始数据已剥离：由酒馆 postMessage / 用户操作动态注入
    // 跨 <script> 共享状态必须用 var（避免 let TDZ / 非 window 全局）
    var INITIAL_CHARACTERS = [];
    var INITIAL_TWEETS = [];
    var INITIAL_MOMENTS = [];
    var TAOBAO_PRODUCTS = [];
    var MEITUAN_FOODS = [];
    var NOVEL_STORY_CHAPTERS = [];

    // State Variables
    var playerProfile = { name: "拓荒者", avatar: "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80" };
    var walletBalance = 0.00;
    var inventory = [];
    var transactions = [];
    var npcAffection = {};
    var weiboMoments = [];
    var xTweets = [];
    var wallpaper = PRESET_WALLPAPERS[0];
    var font = PRESET_FONTS[0];
    // API setup
    var apiConfigs = [
      { id: "default", name: "默认配置", endpoint: "", key: "", model: "gemini-3.5-flash", temperature: 0.7, stream: false }
    ];
    var activeApiId = "default";

    // App state
    var activeApp = "lockscreen";
    var activeAlipayTab = "wallet";
    var activeTaobaoTab = "shop";
    var activeJinjiangBookIndex = null;
    var activeJinjiangView = "shelf";
    var jinjiangFontSize = 12;
    var jinjiangTheme = "parchment";

    // Loaded Album Index
    var currentAlbumIndex = 0;

    // Global App Data Configuration for Customization
    const DEFAULT_APP_CONFIG = {
      qq: { name: "QQ", iconLucide: "message-circle" },
      weibo: { name: "微博", iconLucide: "share-2" },
      x: { name: "X", iconLucide: "at-sign" },
      worldbook: { name: "世界书", iconLucide: "book-open" },
      taobao: { name: "淘宝", iconLucide: "shopping-cart" },
      meituan: { name: "美团", iconLucide: "shopping-bag" },
      jinjiang: { name: "晋江", iconLucide: "book" },
      settings: { name: "设置", iconLucide: "settings" }
    };
    var appConfigData = JSON.parse(JSON.stringify(DEFAULT_APP_CONFIG));

    // 界面与挂件定制：QQ接收对方信息图标 / 外框吊坠 URL
    var uiExtraConfig = {
      qqReceiveReplyIconUrl: "",
      phoneFrameWidgetUrl: ""
    };

    // Screen states
    var isEditMode = false;

    function tickClock() {
      const d = new Date();
      const h = d.getHours().toString().padStart(2, "0");
      const m = d.getMinutes().toString().padStart(2, "0");
      const timeStr = `${h}:${m}`;
      
      const weekdays = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"];
      const dateStr = `${d.getMonth() + 1}月${d.getDate()}日 ${weekdays[d.getDay()]}`;
      
      const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
      const monthStr = months[d.getMonth()];
      const dayStr = d.getDate().toString();

      // Update elements
      const lockTime = document.getElementById("lockscreen-time");
      if (lockTime) lockTime.innerText = timeStr;

      const lockDate = document.getElementById("lockscreen-date");
      if (lockDate) lockDate.innerText = dateStr;

      const widgetTime = document.getElementById("widget-time");
      if (widgetTime) widgetTime.innerText = timeStr;

      const widgetMonth = document.getElementById("widget-month");
      if (widgetMonth) widgetMonth.innerText = monthStr;
      
      const widgetDay = document.getElementById("widget-day");
      if (widgetDay) widgetDay.innerText = dayStr;
    }

    setInterval(tickClock, 1000);

    // Album Widget Rotation

    function rotateAlbum() {
      if (!INITIAL_CHARACTERS || INITIAL_CHARACTERS.length === 0) return;
      currentAlbumIndex = (currentAlbumIndex + 1) % INITIAL_CHARACTERS.length;
      const char = INITIAL_CHARACTERS[currentAlbumIndex];
      if (!char) return;
      const img = document.getElementById("widget-album-img");
      const name = document.getElementById("widget-album-name");
      if (img && name) {
        img.src = char.avatar;
        name.innerText = char.name;
      }
    }

    setInterval(rotateAlbum, 4500);

    // Screen routes / routers

    function unlockPhone() {
      activeApp = "home";
      document.getElementById("view-lockscreen").classList.add("hidden");
      document.getElementById("view-homescreen").classList.remove("hidden");
      ensureAppConfig();
      renderHomescreenApps();
    }

    function isQqChatRoomOpen() {
      try {
        const room = document.getElementById("qq-chat-room");
        return !!(room && !room.classList.contains("hidden"));
      } catch (e) {
        return false;
      }
    }

    function isIosModalOpen() {
      try {
        const m = document.getElementById("ios-modal");
        return !!(m && m.classList.contains("active"));
      } catch (e) {
        return false;
      }
    }

    function goHome() {
      try {
        // 先关掉聊天室/弹层，避免脏状态
        if (isQqChatRoomOpen() && typeof closeChatRoom === "function") {
          try { closeChatRoom(); } catch (e0) {}
        }
        try { if (typeof closeIosModal === "function") closeIosModal(); } catch (e1) {}
        try { if (typeof closeChatCallMenu === "function") closeChatCallMenu(); } catch (e2) {}
        try { if (typeof endChatCall === "function") endChatCall(); } catch (e3) {}
        try { if (typeof closeChatSidePanel === "function") closeChatSidePanel(); } catch (e4) {}
        try { if (typeof closeChatMsgActionSheet === "function") closeChatMsgActionSheet(); } catch (e5) {}
        try {
          if (typeof closeMomentsView === "function") closeMomentsView();
          else if (typeof window.closeMomentsView === "function") window.closeMomentsView();
        } catch (eMom) {}
      } catch (e) {}

      activeApp = "home";
      try { window.activeApp = "home"; } catch (eA) {}
      isEditMode = false;
      const lock = document.getElementById("view-lockscreen");
      const home = document.getElementById("view-homescreen");
      if (lock) {
        lock.classList.add("hidden");
        try { lock.style.display = "none"; } catch (eL) {}
      }

      // 统一关闭全部 App 容器（含世界书）
      try { closeAllApps(); } catch (eClose) {
        // closeAllApps 未就绪时的兜底
        ["view-qq", "view-weibo", "view-x", "view-alipay", "view-worldbook", "view-taobao", "view-meituan", "view-jinjiang", "view-settings"].forEach(function (id) {
          const el = document.getElementById(id);
          if (el) {
            el.classList.add("hidden");
            try { el.style.display = "none"; } catch (e0) {}
          }
        });
        try {
          document.querySelectorAll("[data-lumu-app-shell]").forEach(function (el) {
            el.classList.add("hidden");
            el.style.display = "none";
          });
        } catch (eShell) {}
      }

      if (home) {
        home.classList.remove("hidden");
        // 世界书等空壳可能写过 display:none，回桌面时必须清掉
        try {
          home.style.display = "flex";
          home.style.visibility = "visible";
          home.style.opacity = "1";
          home.style.pointerEvents = "auto";
        } catch (eHomeDisp) {}
      }

      const badge = document.getElementById("badge-qq");
      if (badge) badge.classList.add("hidden");

      try {
        ensureAppConfig();
        renderHomescreenApps();
        bindHomescreenAppClicks();
      } catch (e) {
        console.error("goHome render error", e);
      }
      if (typeof lucide !== "undefined") {
        try { lucide.createIcons(); } catch (e) {}
      }
    }

    function onPhysicalHomePress() {
      try {
        // 通话中：先挂断
        const callModal = document.getElementById("chat-call-modal");
        if (callModal && !callModal.classList.contains("hidden")) {
          if (typeof endChatCall === "function") endChatCall();
          return;
        }
        // 消息操作菜单
        const sheet = document.getElementById("chat-msg-action-sheet");
        if (sheet && !sheet.classList.contains("hidden")) {
          if (typeof closeChatMsgActionSheet === "function") closeChatMsgActionSheet();
          return;
        }
        // 聊天侧栏
        const side = document.getElementById("chat-side-panel");
        if (side && !side.classList.contains("translate-x-full")) {
          if (typeof closeChatSidePanel === "function") closeChatSidePanel();
          return;
        }
        // iOS 自定义弹窗
        if (isIosModalOpen()) {
          if (typeof closeIosModal === "function") closeIosModal();
          return;
        }
        // QQ 聊天室 → 列表
        if (activeApp === "qq" && isQqChatRoomOpen()) {
          if (typeof closeChatRoom === "function") closeChatRoom();
          activeApp = "qq";
          return;
        }
        // 在任意 App 内 → 回桌面
        if (activeApp && activeApp !== "home" && activeApp !== "lockscreen") {
          goHome();
          return;
        }
        // 锁屏 → 桌面
        if (activeApp === "lockscreen") {
          if (typeof unlockPhone === "function") unlockPhone();
          else goHome();
          return;
        }
        // 已在桌面：保持
        goHome();
      } catch (e) {
        console.error("onPhysicalHomePress", e);
        try { goHome(); } catch (e2) {}
      }
    }

    /** 统一规范核心 App 全屏容器样式（盖住壁纸、可显隐） */
    function ensureCoreAppViewShell(el, bgColor) {
      if (!el) return;
      try {
        el.style.position = "absolute";
        el.style.top = "0";
        el.style.left = "0";
        el.style.width = "100%";
        el.style.height = "100%";
        el.style.zIndex = "9999";
        el.style.boxSizing = "border-box";
        el.style.overflow = el.style.overflow || "hidden";
        if (bgColor) el.style.backgroundColor = bgColor;
      } catch (e) {}
    }

    function hideAppViewEl(el) {
      if (!el) return;
      el.classList.add("hidden");
      try { el.style.display = "none"; } catch (e0) {}
    }

    function showAppViewEl(el, displayMode) {
      if (!el) return;
      el.classList.remove("hidden");
      // 关键：必须清掉 goHome/openApp 写过的 display:none，否则只剩壁纸
      try {
        el.style.display = displayMode || "flex";
      } catch (e0) {}
    }

    /** 关闭全部 App 全屏容器（含空壳），不切换桌面显示 */
    function closeAllApps() {
      [
        "view-qq",
        "view-weibo",
        "view-x",
        "view-alipay",
        "view-worldbook",
        "view-taobao",
        "view-meituan",
        "view-jinjiang",
        "view-settings",
      ].forEach(function (id) {
        hideAppViewEl(document.getElementById(id));
      });
      try {
        document.querySelectorAll("[data-lumu-app-shell]").forEach(function (el) {
          hideAppViewEl(el);
        });
      } catch (eShell) {}
      // 同步调用各空壳 close（若存在）
      try {
        const map = window.__lumuAppShells || {};
        Object.keys(map).forEach(function (k) {
          if (map[k] && typeof map[k].close === "function") {
            try { map[k].close(); } catch (eC) {}
          }
        });
      } catch (eMap) {}
    }

    /** 强制打开世界书（多路径兜底，保证可见） */
    function forceOpenWorldbook() {
      console.log("点击了世界书");
      try {
        const lock = document.getElementById("view-lockscreen");
        const home = document.getElementById("view-homescreen");
        if (lock) {
          lock.classList.add("hidden");
          try { lock.style.display = "none"; } catch (e0) {}
        }
        if (home) {
          home.classList.add("hidden");
          try { home.style.display = "none"; } catch (e1) {}
        }
      } catch (eHide) {}

      // 路径1：模块注册的 open
      try {
        if (window.__lumuAppShells && window.__lumuAppShells.worldbook && typeof window.__lumuAppShells.worldbook.open === "function") {
          window.__lumuAppShells.worldbook.open();
          activeApp = "worldbook";
          try { window.activeApp = "worldbook"; } catch (eA) {}
          return true;
        }
      } catch (eShell) {
        console.error("[worldbook] shell open failed", eShell);
      }

      // 路径2：全局 render / open
      try {
        if (typeof window.renderWorldbook === "function") {
          window.renderWorldbook();
          activeApp = "worldbook";
          try { window.activeApp = "worldbook"; } catch (eA2) {}
          return true;
        }
        if (typeof window.openWorldbookShell === "function") {
          window.openWorldbookShell();
          activeApp = "worldbook";
          try { window.activeApp = "worldbook"; } catch (eA3) {}
          return true;
        }
      } catch (eRender) {
        console.error("[worldbook] render failed", eRender);
      }

      // 路径3：直接操作 DOM
      try {
        let el = document.getElementById("view-worldbook");
        if (!el) {
          const host = document.getElementById("phone-screen") || document.body;
          el = document.createElement("div");
          el.id = "view-worldbook";
          el.setAttribute("data-lumu-app-shell", "worldbook");
          el.innerHTML =
            '<div style="padding:48px 16px;text-align:center;font-weight:700;color:#111;">世界书加载中…</div>';
          host.appendChild(el);
        }
        el.classList.remove("hidden");
        el.style.position = "absolute";
        el.style.top = "0";
        el.style.left = "0";
        el.style.width = "100%";
        el.style.height = "100%";
        el.style.backgroundColor = "#f2f2f7";
        el.style.zIndex = "9999";
        el.style.display = "flex";
        el.style.flexDirection = "column";
        el.style.overflowY = "auto";
        activeApp = "worldbook";
        try { window.activeApp = "worldbook"; } catch (eA4) {}
        return true;
      } catch (eDom) {
        console.error("[worldbook] DOM open failed", eDom);
        return false;
      }
    }

    /**
     * 统一打开 App 入口（桌面图标 / 内联 / 其它模块均应走这里）
     * 使用 addEventListener 绑定的点击最终也会调用本函数
     */
    function openApp(appName) {
      if (!appName) return;
      appName = String(appName).trim();
      // 兼容旧支付宝入口
      if (appName === "alipay") appName = "worldbook";

      // 编辑模式时退出编辑再打开
      if (isEditMode) {
        try { disableEditMode(); } catch (eEd) {}
      }

      // 世界书：专用强制打开，避免空壳/注册时序导致无反应
      if (appName === "worldbook") {
        try { closeAllApps(); } catch (eC) {}
        forceOpenWorldbook();
        if (typeof lucide !== "undefined") {
          try { lucide.createIcons(); } catch (eL0) {}
        }
        return;
      }

      // 隐藏锁屏与主页
      const lock = document.getElementById("view-lockscreen");
      const home = document.getElementById("view-homescreen");
      if (lock) lock.classList.add("hidden");
      if (home) {
        home.classList.add("hidden");
        try { home.style.display = "none"; } catch (eH) {}
      }

      // 先关掉其它 App，再开目标
      closeAllApps();

      // 模块化空壳优先（weibo / x / taobao / meituan / jinjiang）
      // 注意：不要拦截 qq / settings / worldbook
      if (
        appName !== "qq" &&
        appName !== "settings" &&
        typeof window.__lumuOpenAppShell === "function" &&
        window.__lumuOpenAppShell(appName)
      ) {
        activeApp = appName;
        try { window.activeApp = appName; } catch (eAA) {}
        if (typeof lucide !== "undefined") {
          try { lucide.createIcons(); } catch (eL) {}
        }
        return;
      }

      const appView = document.getElementById("view-" + appName);
      if (!appView) {
        console.error("App view not found:", appName);
        if (home) {
          home.classList.remove("hidden");
          try { home.style.display = "flex"; } catch (eBack) {}
        }
        activeApp = "home";
        return;
      }

      // QQ / 设置强制全屏层级与底色
      if (appName === "qq") ensureCoreAppViewShell(appView, "#f8fafc");
      else if (appName === "settings") ensureCoreAppViewShell(appView, "#f8fafc");
      else ensureCoreAppViewShell(appView, null);

      showAppViewEl(appView, "flex");
      activeApp = appName;
      try { window.activeApp = appName; } catch (eAA2) {}

      try {
        if (appName === "qq" && typeof renderQq === "function") renderQq();
        else if (appName === "weibo" && typeof renderWeibo === "function") renderWeibo();
        else if (appName === "x" && typeof renderX === "function") renderX();
        else if (appName === "alipay" && typeof renderAlipay === "function") renderAlipay();
        else if (appName === "taobao" && typeof renderTaobao === "function") renderTaobao();
        else if (appName === "meituan" && typeof renderMeituan === "function") renderMeituan();
        else if (appName === "jinjiang" && typeof renderJinjiang === "function") renderJinjiang();
        else if (appName === "settings") {
          if (typeof renderSettings === "function") renderSettings();
          // 设置页重绘后补渲染字体列表
          if (typeof refreshCustomFontList === "function") {
            refreshCustomFontList().catch(function () {});
          }
        }
      } catch (e) {
        console.error("openApp render error", e);
      }

      // 打开后再次强制可见
      try {
        showAppViewEl(appView, "flex");
        if (appName === "qq" || appName === "settings") {
          ensureCoreAppViewShell(appView, "#f8fafc");
        }
      } catch (eVis) {}

      if (typeof lucide !== "undefined") {
        try { lucide.createIcons(); } catch (eL2) {}
      }
    }

    /** 图标显示名 → appId（精确匹配任务要求） */
    const HOMESCREEN_NAME_TO_APP = {
      QQ: "qq",
      设置: "settings",
      世界书: "worldbook",
      微博: "weibo",
      X: "x",
      淘宝: "taobao",
      美团: "meituan",
      晋江: "jinjiang",
    };

    function normalizeIconLabel(text) {
      return String(text || "")
        .replace(/\s+/g, "")
        .replace(/[\u200B-\u200D\uFEFF]/g, "")
        .trim();
    }

    function resolveAppIdFromIconEl(el) {
      if (!el) return null;

      // 1) data-appid 优先
      try {
        const byAttr = el.getAttribute("data-appid");
        if (byAttr) {
          const id = String(byAttr).trim();
          if (id === "alipay") return "worldbook";
          if (id) return id;
        }
      } catch (eAttr) {}

      // 2) .app-name 严格匹配（trim / 去空白）
      let raw = "";
      try {
        const nameEl = el.querySelector(".app-name");
        raw = normalizeIconLabel((nameEl && nameEl.textContent) || "");
      } catch (eName) {}
      if (!raw) {
        try {
          raw = normalizeIconLabel(el.textContent || "");
        } catch (eTxt) {}
      }
      if (!raw) return null;

      if (raw === "世界书") return "worldbook";
      if (HOMESCREEN_NAME_TO_APP[raw]) return HOMESCREEN_NAME_TO_APP[raw];

      // 3) 宽松兜底
      if (raw.indexOf("世界书") !== -1) return "worldbook";
      if (raw.indexOf("QQ") !== -1 || raw.toLowerCase().indexOf("qq") !== -1) return "qq";
      if (raw.indexOf("设置") !== -1) return "settings";
      if (raw.indexOf("微博") !== -1) return "weibo";
      if (raw === "X" || raw.indexOf("推特") !== -1) return "x";
      if (raw.indexOf("淘宝") !== -1) return "taobao";
      if (raw.indexOf("美团") !== -1) return "meituan";
      if (raw.indexOf("晋江") !== -1) return "jinjiang";
      return null;
    }

    function attachIconClick(el, forcedAppId) {
      if (!el) return;
      try {
        if (el.hasAttribute("onclick")) el.removeAttribute("onclick");
      } catch (eRm) {}

      if (el._lumuAppClickHandler) {
        try {
          el.removeEventListener("click", el._lumuAppClickHandler, false);
        } catch (eRm2) {}
      }

      el._lumuAppClickHandler = function (e) {
        if (typeof isEditMode !== "undefined" && isEditMode) return;
        try {
          if (e && e.stopPropagation) e.stopPropagation();
        } catch (eSp) {}

        let appId = forcedAppId || resolveAppIdFromIconEl(el);
        // 暴力二次识别：看 .app-name / 全文
        if (!appId || appId === "worldbook") {
          try {
            const nameEl = el.querySelector(".app-name, p, span");
            const label = normalizeIconLabel((nameEl && nameEl.textContent) || el.textContent || "");
            console.log("[homescreen] 图标文本:", JSON.stringify(label), "data-appid=", el.getAttribute("data-appid"));
            if (label === "世界书" || label.indexOf("世界书") !== -1) {
              appId = "worldbook";
            }
          } catch (eLog) {}
        }

        if (!appId) {
          console.warn("[homescreen] 无法识别图标:", el);
          return;
        }

        if (appId === "worldbook") {
          console.log("点击了世界书");
          openApp("worldbook");
          return;
        }
        if (appId === "qq") openApp("qq");
        else if (appId === "settings") openApp("settings");
        else openApp(appId);
      };

      el.addEventListener("click", el._lumuAppClickHandler, false);
      el.style.cursor = "pointer";
      el.style.pointerEvents = "auto";
    }

    /**
     * 统一桌面图标点击绑定（addEventListener，禁止 onclick 互相覆盖）
     * - 名字「QQ」→ openApp('qq')
     * - 名字「设置」→ openApp('settings')
     * - 名字「世界书」→ openApp('worldbook')
     */
    function bindHomescreenAppClicks() {
      const home = document.getElementById("view-homescreen");
      if (!home) return;

      // A. 常规：所有 data-appid
      const icons = home.querySelectorAll("[data-appid]");
      icons.forEach(function (el) {
        const id = (el.getAttribute("data-appid") || "").trim();
        const nameEl = el.querySelector(".app-name");
        const label = normalizeIconLabel((nameEl && nameEl.textContent) || "");
        console.log("[homescreen] bind icon:", id, "| text=", JSON.stringify(label));
        attachIconClick(el, id === "alipay" ? "worldbook" : id || null);
      });

      // B. 暴力兜底：按中文名「世界书」找节点（即使 data-appid 丢了）
      try {
        const all = home.querySelectorAll(".app-name, p, span, div");
        for (let i = 0; i < all.length; i++) {
          const node = all[i];
          const t = normalizeIconLabel(node.textContent || "");
          if (t !== "世界书") continue;
          const root =
            node.closest("[data-appid]") ||
            node.closest(".cursor-pointer") ||
            node.parentElement;
          if (!root) continue;
          try {
            if (!root.getAttribute("data-appid")) root.setAttribute("data-appid", "worldbook");
          } catch (eSet) {}
          console.log("[homescreen] 暴力绑定世界书节点", root);
          attachIconClick(root, "worldbook");
        }
      } catch (eForce) {
        console.warn("[homescreen] force bind 世界书 failed", eForce);
      }
    }

    /**
     * 全局 iOS 毛玻璃确认弹窗（替代 window.confirm）
     * @param {string} title
     * @param {string} message
     * @param {function} onConfirm 点「确定」时回调
     * @param {object} [opts] 可选：{ confirmText, cancelText, destructive }
     */
    function showIOSConfirm(title, message, onConfirm, opts) {
      try {
        opts = opts || {};
        var confirmText = opts.confirmText || "确定";
        var cancelText = opts.cancelText || "取消";
        var destructive = opts.destructive !== false; // 默认警告红

        var old = document.getElementById("ios-confirm-overlay");
        if (old && old.parentNode) old.parentNode.removeChild(old);

        var host =
          document.getElementById("phone-screen") ||
          document.getElementById("ios-modal") && document.getElementById("ios-modal").parentElement ||
          document.body;

        var overlay = document.createElement("div");
        overlay.id = "ios-confirm-overlay";
        overlay.setAttribute("role", "dialog");
        overlay.setAttribute("aria-modal", "true");
        overlay.style.cssText = [
          "position:absolute",
          "inset:0",
          "z-index:10100",
          "display:flex",
          "align-items:center",
          "justify-content:center",
          "padding:28px 22px",
          "box-sizing:border-box",
          "background:rgba(0,0,0,0.4)",
          "opacity:0",
          "transition:opacity 0.18s ease",
          "pointer-events:auto"
        ].join(";");

        var panel = document.createElement("div");
        panel.style.cssText = [
          "width:100%",
          "max-width:270px",
          "border-radius:14px",
          "overflow:hidden",
          "background:rgba(255,255,255,0.85)",
          "backdrop-filter:blur(15px)",
          "-webkit-backdrop-filter:blur(15px)",
          "box-shadow:0 12px 40px rgba(0,0,0,0.22)",
          "transform:scale(0.94)",
          "transition:transform 0.2s cubic-bezier(0.175,0.885,0.32,1.275)",
          "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI','PingFang SC','Microsoft YaHei',sans-serif"
        ].join(";");

        function esc(s) {
          return String(s == null ? "" : s)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;");
        }

        var body = document.createElement("div");
        body.style.cssText = "padding:18px 16px 14px;text-align:center;";
        body.innerHTML =
          '<div style="font-size:16px;font-weight:700;color:#000;letter-spacing:-0.2px;line-height:1.3;margin-bottom:6px;">' +
          esc(title || "提示") +
          "</div>" +
          (message
            ? '<div style="font-size:12px;font-weight:500;color:#3c3c43;line-height:1.45;opacity:0.85;">' +
              esc(message) +
              "</div>"
            : "");

        var actions = document.createElement("div");
        actions.style.cssText =
          "display:flex;border-top:0.5px solid rgba(60,60,67,0.29);min-height:44px;";

        var btnCancel = document.createElement("button");
        btnCancel.type = "button";
        btnCancel.textContent = cancelText;
        btnCancel.style.cssText = [
          "flex:1",
          "border:none",
          "background:transparent",
          "font-size:16px",
          "font-weight:500",
          "color:#007aff",
          "cursor:pointer",
          "padding:11px 8px",
          "border-right:0.5px solid rgba(60,60,67,0.29)",
          "outline:none"
        ].join(";");

        var btnOk = document.createElement("button");
        btnOk.type = "button";
        btnOk.textContent = confirmText;
        btnOk.style.cssText = [
          "flex:1",
          "border:none",
          "background:transparent",
          "font-size:16px",
          "font-weight:600",
          "color:" + (destructive ? "#ff3b30" : "#007aff"),
          "cursor:pointer",
          "padding:11px 8px",
          "outline:none"
        ].join(";");

        function closeOverlay() {
          try {
            overlay.style.opacity = "0";
            panel.style.transform = "scale(0.94)";
          } catch (e0) {}
          setTimeout(function () {
            try {
              if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
            } catch (e1) {}
          }, 180);
        }

        btnCancel.addEventListener("click", function (e) {
          try { e.preventDefault(); e.stopPropagation(); } catch (eC) {}
          closeOverlay();
        });
        btnOk.addEventListener("click", function (e) {
          try { e.preventDefault(); e.stopPropagation(); } catch (eO) {}
          closeOverlay();
          try {
            if (typeof onConfirm === "function") onConfirm();
          } catch (eCb) {
            console.error("showIOSConfirm onConfirm", eCb);
          }
        });
        overlay.addEventListener("click", function (e) {
          if (e.target === overlay) closeOverlay();
        });

        actions.appendChild(btnCancel);
        actions.appendChild(btnOk);
        panel.appendChild(body);
        panel.appendChild(actions);
        overlay.appendChild(panel);
        host.appendChild(overlay);

        requestAnimationFrame(function () {
          overlay.style.opacity = "1";
          panel.style.transform = "scale(1)";
        });
      } catch (err) {
        console.error("showIOSConfirm", err);
        // 极端降级
        try {
          if (window.confirm((title || "") + (message ? "\n" + message : ""))) {
            if (typeof onConfirm === "function") onConfirm();
          }
        } catch (e2) {
          if (typeof onConfirm === "function") onConfirm();
        }
      }
    }

    // 暴露全局，供 HTML / 其它模块调用（不互相覆盖函数体）
    window.openApp = openApp;
    window.closeAllApps = closeAllApps;
    window.goHome = goHome;
    window.onPhysicalHomePress = onPhysicalHomePress;
    window.forceOpenWorldbook = forceOpenWorldbook;
    window.bindHomescreenAppClicks = bindHomescreenAppClicks;
    window.showIOSConfirm = showIOSConfirm;

    function renderAffectionList() {
      const grid = document.getElementById("guide-affection-grid");
      if (!grid) return;
      const htmlArr = [];

      (INITIAL_CHARACTERS || []).forEach(char => {
        if (!char) return;
        const aff = npcAffection[char.id] || 0;
        let heartLevel = "🤍";
        if (aff > 80) heartLevel = "❤️";
        else if (aff > 50) heartLevel = "💖";
        else if (aff > 20) heartLevel = "🩷";

        htmlArr.push(`
          <div class="bg-white border border-slate-100 rounded-xl p-2.5 text-center flex flex-col items-center gap-1.5 shadow-sm">
            <img src="${char.avatar}" class="w-8 h-8 rounded-full object-cover">
            <span class="font-extrabold text-[10px] text-slate-800">${char.name}</span>
            <div class="text-[9px] bg-rose-50 text-rose-500 border border-rose-100 font-extrabold px-1.5 py-0.5 rounded-full flex items-center gap-0.5">
              <span>好感度 ${aff}</span>
              <span>${heartLevel}</span>
            </div>
          </div>
        `);
      });
      grid.innerHTML = htmlArr.join("");
    }

    function renderHomescreenApps() {
      // 绝不 innerHTML 清空主页 App 容器；只更新已有静态图标的名称/图标
      try { ensureAppConfig(); } catch (e) {}

      const applyOne = (appId) => {
        const root = document.querySelector(`#view-homescreen [data-appid="${appId}"]`);
        if (!root) return;
        const app = (appConfigData && appConfigData[appId]) || DEFAULT_APP_CONFIG[appId];
        if (!app) return;

        const nameEl = root.querySelector(".app-name");
        if (nameEl) nameEl.textContent = app.name;

        const iconWrap = root.querySelector(".app-icon-wrapper");
        if (!iconWrap) return;
        iconWrap.classList.add("overflow-hidden");
        iconWrap.classList.remove("has-custom-img");
        // 重置可能被自定义图改过的内联样式
        iconWrap.style.padding = "";
        iconWrap.style.display = "";

        let badgeHtml = "";
        if (appId === "qq") {
          const badge = iconWrap.querySelector("#badge-qq");
          badgeHtml = badge
            ? badge.outerHTML
            : `<span id="badge-qq" class="absolute -top-1 -right-1 bg-rose-500 text-white text-[7px] font-bold px-1 py-0.5 rounded-full border border-white min-w-[14px] text-center hidden z-10">1</span>`;
        }

        // 自定义图片图标：暴力铺满白框（无缝隙）
        if (app.iconUrl) {
          const safe = String(app.iconUrl).replace(/"/g, "&quot;");
          iconWrap.classList.add("has-custom-img");
          iconWrap.style.padding = "0";
          iconWrap.style.overflow = "hidden";
          iconWrap.style.display = "block";
          // 去掉 Tailwind flex 居中类的影响（保留尺寸/圆角/背景）
          iconWrap.classList.remove("flex", "items-center", "justify-center");
          iconWrap.innerHTML =
            `<img src="${safe}" alt="" class="app-icon-img" draggable="false" ` +
            `style="width:100%!important;height:100%!important;max-width:none!important;max-height:none!important;` +
            `object-fit:cover!important;display:block!important;border-radius:inherit!important;margin:0!important;padding:0!important;">` +
            badgeHtml;
          return;
        }

        // 非图片：恢复 flex 居中，统一使用 lucide SVG
        iconWrap.classList.add("flex", "items-center", "justify-center");
        const lucideId = String(app.iconLucide || "circle").trim() || "circle";
        iconWrap.innerHTML = `<i data-lucide="${lucideId}" class="w-[18px] h-[18px] text-slate-700"></i>${badgeHtml}`;
      };

      ["qq", "weibo", "x", "worldbook", "taobao", "meituan", "jinjiang", "settings"].forEach(applyOne);
      if (typeof lucide !== "undefined") lucide.createIcons();
    }

    // Setup Long Press for Edit Mode on Homescreen
    var pressTimer;
    var dragSrcEl = null;

    function setupHomescreenInteraction() {
      const screen = document.getElementById("view-homescreen");
      
      const startPress = (e) => {
        if (activeApp !== 'home') return;
        // Don't start long press if already dragging or clicking on non-app
        if (!e.target.closest('[data-appid]')) return;
        
        pressTimer = setTimeout(() => {
          enableEditMode();
        }, 800); // 0.8 second long press
      };

      const cancelPress = () => {
        clearTimeout(pressTimer);
      };

      screen.addEventListener('mousedown', startPress);
      screen.addEventListener('touchstart', startPress);
      screen.addEventListener('mouseup', cancelPress);
      screen.addEventListener('mouseleave', cancelPress);
      screen.addEventListener('touchend', cancelPress);
      screen.addEventListener('touchcancel', cancelPress);
      
      // Stop edit mode on click outside apps
      screen.addEventListener('click', (e) => {
        if (isEditMode && !e.target.closest('[data-appid]')) {
          disableEditMode();
        }
      });
    }

    function handleDragStart(e) {
      if (!isEditMode) {
        e.preventDefault();
        return;
      }
      dragSrcEl = this;
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/html', this.outerHTML);
      this.classList.add('opacity-50');
    }

    function handleDragOver(e) {
      if (e.preventDefault) {
        e.preventDefault(); // Necessary. Allows us to drop.
      }
      e.dataTransfer.dropEffect = 'move';
      return false;
    }

    function handleDragEnter(e) {
      this.classList.add('bg-slate-200/50', 'rounded-2xl');
    }

    function handleDragLeave(e) {
      this.classList.remove('bg-slate-200/50', 'rounded-2xl');
    }

    function handleDrop(e) {
      if (e.stopPropagation) {
        e.stopPropagation(); // stops the browser from redirecting.
      }

      if (dragSrcEl !== this) {
        // Swap IDs in config or just visually?
        // Let's do a simple visual DOM swap for now, robust app ID swapping needs state management
        const srcAppId = dragSrcEl.getAttribute('data-appid');
        const targetAppId = this.getAttribute('data-appid');
        
        // This is a simplified drag-drop that swaps the innerHTML and attributes
        const srcHTML = dragSrcEl.innerHTML;
        dragSrcEl.innerHTML = this.innerHTML;
        this.innerHTML = srcHTML;

        dragSrcEl.setAttribute('data-appid', targetAppId);
        this.setAttribute('data-appid', srcAppId);
        // 交换后重绑点击，避免 appid 与监听错位
        try { bindHomescreenAppClicks(); } catch (eRebind) {}
      }
      this.classList.remove('bg-slate-200/50', 'rounded-2xl');
      return false;
    }

    function handleDragEnd(e) {
      this.classList.remove('opacity-50');
      document.querySelectorAll('[data-appid]').forEach(el => {
        el.classList.remove('bg-slate-200/50', 'rounded-2xl');
      });
    }

    function enableEditMode() {
      isEditMode = true;
      showIosToast("进入编辑模式，可拖拽换位", "move");
      const apps = document.querySelectorAll('[data-appid]');
      apps.forEach(el => {
        el.classList.add('jiggling');
        el.setAttribute('draggable', 'true');
        el.addEventListener('dragstart', handleDragStart, false);
        el.addEventListener('dragenter', handleDragEnter, false);
        el.addEventListener('dragover', handleDragOver, false);
        el.addEventListener('dragleave', handleDragLeave, false);
        el.addEventListener('drop', handleDrop, false);
        el.addEventListener('dragend', handleDragEnd, false);
      });
    }

    function disableEditMode() {
      isEditMode = false;
      const apps = document.querySelectorAll('[data-appid]');
      apps.forEach(el => {
        el.classList.remove('jiggling');
        el.removeAttribute('draggable');
        el.removeEventListener('dragstart', handleDragStart, false);
        el.removeEventListener('dragenter', handleDragEnter, false);
        el.removeEventListener('dragover', handleDragOver, false);
        el.removeEventListener('dragleave', handleDragLeave, false);
        el.removeEventListener('drop', handleDrop, false);
        el.removeEventListener('dragend', handleDragEnd, false);
      });
    }

    // App Startup Initialization

    /**
     * 酒馆 (SillyTavern) 双向通信：
     * 父页 → iframe: { type: 'LUMU_SYNC_DATA', payload: { userName, charName, charAvatar, chatHistory } }
     * iframe → 父页: { type: 'LUMU_SLASH_COMMAND', command: '/send ...' }  (见 app_qq.js)
     */
    window.addEventListener("message", function (event) {
      try {
        if (!event || !event.data) return;

        // 接收酒馆发来的同步数据
        if (event.data.type === "LUMU_SYNC_DATA") {
          var payload = event.data.payload || {};

          // 1. 更新玩家信息
          if (typeof playerProfile === "undefined" || !playerProfile || typeof playerProfile !== "object") {
            playerProfile = { name: "我", avatar: "" };
          }
          playerProfile.name = payload.userName || "我";

          // 2. 锁定当前酒馆角色 ID（统一代表当前对话角色）
          var charId = "st_current_char";
          try { activeChatCharId = charId; } catch (eA) {}

          // 3. 更新角色列表
          if (typeof INITIAL_CHARACTERS === "undefined" || !Array.isArray(INITIAL_CHARACTERS)) {
            INITIAL_CHARACTERS = [];
          }
          var charIndex = INITIAL_CHARACTERS.findIndex(function (c) { return c && c.id === charId; });
          if (charIndex === -1) {
            INITIAL_CHARACTERS.push({
              id: charId,
              name: payload.charName || "角色",
              avatar: payload.charAvatar || "",
              isOnline: true
            });
          } else {
            INITIAL_CHARACTERS[charIndex].name = payload.charName || INITIAL_CHARACTERS[charIndex].name || "角色";
            INITIAL_CHARACTERS[charIndex].avatar = payload.charAvatar || INITIAL_CHARACTERS[charIndex].avatar || "";
            INITIAL_CHARACTERS[charIndex].isOnline = true;
          }

          // 同步到 qqFriendsList，保证 QQ 列表可见
          try {
            if (typeof qqFriendsList === "undefined" || !Array.isArray(qqFriendsList)) {
              qqFriendsList = [];
            }
            var fIdx = qqFriendsList.findIndex(function (f) { return f && f.id === charId; });
            var friendRow = {
              id: charId,
              name: payload.charName || "角色",
              avatar: payload.charAvatar || "",
              isOnline: true,
              isCustom: true
            };
            if (fIdx === -1) qqFriendsList.push(friendRow);
            else qqFriendsList[fIdx] = Object.assign({}, qqFriendsList[fIdx], friendRow);
            window.qqFriendsList = qqFriendsList;
          } catch (eF) {}

          // 4. 转换并更新聊天记录
          if (typeof chatHistories === "undefined" || !chatHistories || typeof chatHistories !== "object") {
            chatHistories = {};
          }
          chatHistories[charId] = (payload.chatHistory || []).map(function (msg, idx) {
            var isUser = !!(msg && msg.isUser);
            return {
              id: "msg_" + idx,
              senderId: isUser ? "user" : charId,
              senderName: isUser ? playerProfile.name : (payload.charName || "角色"),
              senderAvatar: isUser
                ? (playerProfile.avatar || "")
                : (payload.charAvatar || ""),
              content: msg && msg.content != null ? String(msg.content) : "",
              timestamp: "刚刚",
              isUser: isUser
            };
          });
          try { window.chatHistories = chatHistories; } catch (eW) {}

          // 5. 触发 UI 刷新
          if (typeof renderQq === "function") renderQq();
          try {
            var chatRoom = document.getElementById("qq-chat-room");
            if (
              typeof renderChatBubbles === "function" &&
              chatRoom &&
              !chatRoom.classList.contains("hidden")
            ) {
              renderChatBubbles();
            }
          } catch (eR) {}
          try {
            // 若聊天室已打开，同步顶栏角色名/头像
            var chatRoomOpen = document.getElementById("qq-chat-room");
            if (chatRoomOpen && !chatRoomOpen.classList.contains("hidden")) {
              var nameEl = document.getElementById("chat-header-name");
              var avEl = document.getElementById("chat-header-avatar");
              if (nameEl) nameEl.textContent = payload.charName || "角色";
              if (avEl && payload.charAvatar) avEl.src = payload.charAvatar;
            }
          } catch (eUi) {}
        }
      } catch (e) {
        console.error("[main] LUMU_SYNC_DATA message handler", e);
      }
    });
    
    // auto-close chat call dropdown
    document.addEventListener('click', function() {
      try { if (typeof closeChatCallMenu === 'function') closeChatCallMenu(); } catch (e) {}
    });
window.onload = async () => {
      try {
        loadSavedState();
        await initFontsOnStartup();
        tickClock();
        renderHomescreenApps();
        renderAffectionList();
        setupHomescreenInteraction();
        // 统一桌面点击绑定（QQ / 设置 / 世界书互不干扰）
        bindHomescreenAppClicks();
        // 预规范核心容器，避免首次打开层级/底色异常
        ensureCoreAppViewShell(document.getElementById("view-qq"), "#f8fafc");
        ensureCoreAppViewShell(document.getElementById("view-settings"), "#f8fafc");
        if (typeof lucide !== "undefined") lucide.createIcons();
      } catch (eBoot) {
        console.error("[main] onload error", eBoot);
      }
    };
