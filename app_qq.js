// ===== app_qq.js — QQ 应用：列表/群聊/聊天室/气泡CSS/表情/添加好友 =====
// 本文件持有 QQ/聊天室状态：qqFriendsList、chatHistories、activeChatCharId 等
// 依赖 main.js：INITIAL_CHARACTERS、playerProfile、activeApp、openApp 等
// 依赖 app_settings.js：saveState、showIosToast、closeIosModal、getActiveApi 等
// 引入顺序须为：main.js → app_settings.js → app_qq.js

    // ===== QQ / 聊天室 全局状态 =====
    // 跨 <script> 共享状态必须用 var（避免 let TDZ / 非 window 全局）
    // 聊天记录由酒馆 LUMU_SYNC_DATA / 用户操作动态写入
    var chatHistories = {};
    var activeChatCharId = null;
    // 消息长按 / 引用 / 多选（必须预先声明，否则 renderChatBubbles 会 ReferenceError）
    var chatMsgLongPressTimer = null;
    var chatMsgActionIndex = -1;
    var chatQuoteMessage = null;
    var chatMultiSelectMode = false;
    var chatMultiSelected = new Set();
    var chatEditingMsgIndex = -1;

    var chatRoomMeta = {};
    var customEmojis = [];
    // 用户自定义添加的 QQ 好友（NPC），与 INITIAL_CHARACTERS 合并展示
    var qqFriendsList = [];
    var pendingQqFriendAvatar = "";
    var qqGroupsList = [];

    var activeQqTab = "messages";
    var activeQqContactSubTab = "friends"; // friends | groups | categories
    var qqCategoryExpanded = { "我的好友": true }; // 分组折叠状态

    function getAllQqCharacters() {
      try {
        const base = (typeof INITIAL_CHARACTERS !== "undefined" && Array.isArray(INITIAL_CHARACTERS))
          ? INITIAL_CHARACTERS
          : [];
        const custom = (typeof qqFriendsList !== "undefined" && Array.isArray(qqFriendsList))
          ? qqFriendsList
          : [];
        const map = {};
        // 内置 + 自定义；自定义同 id 覆盖；排除群聊标记
        base.forEach(function(c) {
          if (!c || !c.id) return;
          if (c.isGroup === true) return;
          map[c.id] = c;
        });
        custom.forEach(function(c) {
          if (!c || !c.id) return;
          if (c.isGroup === true) return;
          map[c.id] = c;
        });
        return Object.keys(map).map(function(k) { return map[k]; });
      } catch (e) {
        console.error("getAllQqCharacters", e);
        try {
          return (Array.isArray(qqFriendsList) ? qqFriendsList : []).filter(function(c) {
            return c && c.id && c.isGroup !== true;
          });
        } catch (e2) {
          return [];
        }
      }
    }

    function getAllQqGroups() {
      return Array.isArray(qqGroupsList) ? qqGroupsList : [];
    }

    function getDefaultGroupAvatar() {
      return "https://images.unsplash.com/photo-1522071820081-009f0129c71c?w=150&auto=format&fit=crop&q=80";
    }

    function getCharDisplay(charId) {
      const meta = (typeof chatRoomMeta !== "undefined" && chatRoomMeta[charId]) || {};
      const person = getAllQqCharacters().find(c => c.id === charId);
      if (person) {
        // 合并 meta 中二次编辑过的名字/人设
        return Object.assign({}, person, {
          name: meta.displayName || person.name,
          bio: (meta.bio != null && meta.bio !== "") ? meta.bio : person.bio,
          prompt: meta.prompt || person.prompt
        });
      }
      const group = getAllQqGroups().find(g => g.id === charId);
      if (group) {
        return {
          id: group.id,
          name: meta.displayName || group.name,
          avatar: group.avatar || getDefaultGroupAvatar(),
          bio: "群聊 · " + ((group.memberIds && group.memberIds.length) || 0) + " 人",
          prompt: "",
          gender: "",
          isGroup: true,
          ownerId: group.ownerId,
          memberIds: group.memberIds || []
        };
      }
      return {
        id: charId,
        name: meta.displayName || "好友",
        avatar: "",
        bio: meta.bio || "",
        prompt: meta.prompt || "",
        gender: ""
      };
    }

    function getCharAvatar(charId) {
      const char = getCharDisplay(charId);
      const meta = (typeof chatRoomMeta !== "undefined" && chatRoomMeta[charId]) || {};
      return meta.avatar || char.avatar || "";
    }

    function escapeHtmlAttr(str) {
      return String(str || "")
        .replace(/&/g, "&amp;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
    }

    // APP: QQ LOBBY

    function getFriendCategory(char) {
      if (!char) return "我的好友";
      const cat = char.groupCategory || char.categoryGroup || char.category || char.group || "";
      return String(cat).trim() || "我的好友";
    }

    function switchQqContactSubTab(sub) {
      activeQqContactSubTab = sub || "friends";
      const map = {
        friends: document.getElementById("qq-subtab-friends"),
        groups: document.getElementById("qq-subtab-groups"),
        categories: document.getElementById("qq-subtab-categories")
      };
      Object.keys(map).forEach(function(k) {
        const btn = map[k];
        if (!btn) return;
        if (k === activeQqContactSubTab) {
          btn.className = "flex-1 py-2 text-[11px] font-extrabold text-[#12b7f5] border-b-2 border-[#12b7f5]";
        } else {
          btn.className = "flex-1 py-2 text-[11px] font-bold text-slate-400 border-b-2 border-transparent";
        }
      });
      renderQq();
    }

    function toggleQqCategory(catName) {
      if (!qqCategoryExpanded || typeof qqCategoryExpanded !== "object") qqCategoryExpanded = {};
      const key = String(catName || "我的好友");
      qqCategoryExpanded[key] = !qqCategoryExpanded[key];
      renderQq();
    }

    /** 置顶判断（丢失修复：renderQq 依赖此函数） */

    function isCharPinned(charId) {
      try {
        if (!charId) return false;
        const meta = (typeof chatRoomMeta !== "undefined" && chatRoomMeta && chatRoomMeta[charId]) || {};
        if (meta.isPinned === true) return true;
        if (Array.isArray(qqFriendsList)) {
          const f = qqFriendsList.find(function(x) { return x && x.id === charId; });
          if (f && f.isPinned === true) return true;
        }
        if (typeof INITIAL_CHARACTERS !== "undefined" && Array.isArray(INITIAL_CHARACTERS)) {
          const c = INITIAL_CHARACTERS.find(function(x) { return x && x.id === charId; });
          if (c && c.isPinned === true) return true;
        }
      } catch (e) {}
      return false;
    }

    function sortCharsPinnedFirst(list) {
      try {
        return (Array.isArray(list) ? list.slice() : []).sort(function(a, b) {
          const pa = isCharPinned(a && a.id) ? 1 : 0;
          const pb = isCharPinned(b && b.id) ? 1 : 0;
          return pb - pa;
        });
      } catch (e) {
        return Array.isArray(list) ? list.slice() : [];
      }
    }


    var qqListLongPressTimer = null;
    var qqListActionTargetId = null;
    var qqListActionTargetName = "";
    var qqListLongPressFired = false;

    function clearQqListLongPressTimer() {
      try {
        if (qqListLongPressTimer) clearTimeout(qqListLongPressTimer);
      } catch (e) {}
      qqListLongPressTimer = null;
    }

    function onQqListRowPointerDown(id, name, event) {
      try {
        if (event && event.button != null && event.button !== 0) return;
        clearQqListLongPressTimer();
        qqListLongPressFired = false;
        qqListActionTargetId = id;
        qqListActionTargetName = name || "";
        qqListLongPressTimer = setTimeout(function() {
          qqListLongPressTimer = null;
          qqListLongPressFired = true;
          try { openQqListActionSheet(id, name); } catch (e2) {
            console.error("openQqListActionSheet", e2);
          }
        }, 600);
      } catch (e) {
        console.error("onQqListRowPointerDown", e);
      }
    }

    function onQqListRowPointerUp() {
      clearQqListLongPressTimer();
    }

    function onQqListRowClick(id) {
      try {
        if (qqListLongPressFired) {
          qqListLongPressFired = false;
          return;
        }
        if (typeof openChatRoom === "function") openChatRoom(id);
      } catch (e) {
        console.error("onQqListRowClick", e);
      }
    }

    function openQqListActionSheet(id, name) {
      try {
        qqListActionTargetId = id;
        qqListActionTargetName = name || "";
        const sheet = document.getElementById("qq-list-action-sheet");
        if (!sheet) {
          openQqListActionModal(id, name);
          return;
        }
        const title = document.getElementById("qq-list-action-title");
        if (title) title.textContent = name || id || "";
        const pinLabel = document.getElementById("qq-list-action-pin-label");
        const pinned = isCharPinned(id);
        if (pinLabel) pinLabel.textContent = pinned ? "取消置顶" : "置顶";
        sheet.classList.remove("hidden");
        try {
          sheet.style.display = "flex";
          sheet.style.zIndex = "80";
        } catch (eS) {}
        if (typeof lucide !== "undefined") {
          try { lucide.createIcons(); } catch (eL) {}
        }
      } catch (e) {
        console.error("openQqListActionSheet", e);
      }
    }

    function openQqListActionModal(id, name) {
      const modalBody = document.getElementById("ios-modal-body");
      const overlay = document.getElementById("ios-modal");
      if (!modalBody || !overlay) return;
      const pinned = isCharPinned(id);
      modalBody.innerHTML =
        '<h3 class="font-extrabold text-sm text-slate-800 text-center mb-1 truncate">' + escapeHtmlAttr(name || id) + "</h3>" +
        '<p class="text-[9px] text-slate-400 text-center mb-3">会话操作</p>' +
        '<div class="flex flex-col gap-2">' +
          '<button type="button" onclick="qqListActionTogglePin()" class="w-full py-2.5 bg-slate-50 text-slate-800 font-bold rounded-xl text-[11px]">' +
            (pinned ? "取消置顶" : "置顶") +
          "</button>" +
          '<button type="button" onclick="qqListActionDelete()" class="w-full py-2.5 bg-rose-50 text-rose-600 font-bold rounded-xl text-[11px]">删除对话</button>' +
          '<button type="button" onclick="closeIosModal()" class="w-full py-2 bg-slate-100 text-slate-500 font-bold rounded-xl text-[11px]">取消</button>' +
        "</div>";
      overlay.classList.add("active");
      try {
        overlay.style.display = "flex";
        overlay.style.opacity = "1";
        overlay.style.pointerEvents = "auto";
        overlay.style.zIndex = "10050";
      } catch (eO) {}
    }

    function closeQqListActionSheet() {
      const sheet = document.getElementById("qq-list-action-sheet");
      if (sheet) {
        sheet.classList.add("hidden");
        try { sheet.style.display = "none"; } catch (e) {}
      }
      clearQqListLongPressTimer();
    }

    function setCharPinned(charId, pinned) {
      try {
        if (!charId) return;
        if (!chatRoomMeta || typeof chatRoomMeta !== "object") chatRoomMeta = {};
        if (!chatRoomMeta[charId]) chatRoomMeta[charId] = {};
        chatRoomMeta[charId].isPinned = !!pinned;
        if (Array.isArray(qqFriendsList)) {
          const f = qqFriendsList.find(function(x) { return x && x.id === charId; });
          if (f) f.isPinned = !!pinned;
        }
        if (Array.isArray(qqGroupsList)) {
          const g = qqGroupsList.find(function(x) { return x && x.id === charId; });
          if (g) g.isPinned = !!pinned;
        }
        try {
          if (typeof INITIAL_CHARACTERS !== "undefined" && Array.isArray(INITIAL_CHARACTERS)) {
            const c = INITIAL_CHARACTERS.find(function(x) { return x && x.id === charId; });
            if (c) c.isPinned = !!pinned;
          }
        } catch (eI) {}
        try { localStorage.setItem("lumu_v2_chat_meta", JSON.stringify(chatRoomMeta)); } catch (eLs) {}
        try { if (typeof saveState === "function") saveState(); } catch (eS) {}
      } catch (e) {
        console.error("setCharPinned", e);
      }
    }

    function qqListActionTogglePin() {
      try {
        const id = qqListActionTargetId;
        if (!id) return;
        const next = !isCharPinned(id);
        setCharPinned(id, next);
        closeQqListActionSheet();
        try { closeIosModal(); } catch (eC) {}
        try { renderQq(); } catch (eR) {}
        showIosToast(next ? "已置顶" : "已取消置顶", "check-circle");
      } catch (e) {
        console.error("qqListActionTogglePin", e);
      }
    }

    function qqListActionDelete() {
      try {
        const id = qqListActionTargetId;
        if (!id) return;
        closeQqListActionSheet();
        const prev = activeChatCharId;
        activeChatCharId = id;
        try {
          const char = (typeof getCharDisplay === "function") ? getCharDisplay(id) : null;
          const isGroup = !!(char && char.isGroup);
          const isCustom = !!(char && char.isCustom);
          if (!isGroup && !isCustom) {
            var clearId = id;
            var clearName = qqListActionTargetName || id;
            var restorePrev = prev;
            var doClear = function () {
              try { delete chatHistories[clearId]; } catch (eH) {}
              try { if (typeof saveState === "function") saveState(); } catch (eS) {}
              try { renderQq(); } catch (eR) {}
              showIosToast("聊天记录已清除", "check-circle");
              activeChatCharId = restorePrev;
            };
            if (typeof showIOSConfirm === "function") {
              showIOSConfirm(
                "清除聊天记录",
                "清除与「" + clearName + "」的聊天记录？此操作不可撤销。",
                doClear,
                { confirmText: "清除", destructive: true }
              );
            } else {
              doClear();
            }
            return;
          }
          confirmDeleteFriend();
        } catch (e2) {
          activeChatCharId = prev;
          throw e2;
        }
      } catch (e) {
        console.error("qqListActionDelete", e);
      }
    }

    function qqRowLongPressAttrs(id, name) {
      const safeId = String(id || "").replace(/\\/g, "\\\\").replace(/'/g, "\\'");
      const safeName = String(name || "").replace(/\\/g, "\\\\").replace(/'/g, "\\'");
      return (
        ' data-qq-row-id="' + escapeHtmlAttr(id) + '"' +
        ' data-qq-row-name="' + escapeHtmlAttr(name || "") + '"' +
        ' onclick="try{onQqListRowClick(\'' + safeId + '\')}catch(e){}"' +
        ' onpointerdown="try{onQqListRowPointerDown(\'' + safeId + '\',\'' + safeName + '\',event)}catch(e){}"' +
        ' onpointerup="try{onQqListRowPointerUp()}catch(e){}"' +
        ' onpointercancel="try{onQqListRowPointerUp()}catch(e){}"' +
        ' onpointerleave="try{onQqListRowPointerUp()}catch(e){}"' +
        ' oncontextmenu="try{event.preventDefault()}catch(e){}"'
      );
    }

    function buildQqFriendRowHtml(char) {
      const avatar = getCharAvatar(char.id) || char.avatar || "";
      const genderTag = char.gender === "女" ? "♀" : (char.gender === "男" ? "♂" : "");
      const pinMark = isCharPinned(char.id) ? ' style="box-shadow:inset 3px 0 0 #12b7f5"' : "";
      return (
        '<div' + qqRowLongPressAttrs(char.id, char.name) +
          ' class="bg-white rounded-2xl px-2.5 py-2.5 flex items-center gap-2 border border-slate-100 shadow-sm cursor-pointer hover:bg-slate-50 transition-all select-none overflow-hidden min-w-0 w-full box-border"' + pinMark + '>' +
          '<div class="flex items-center gap-2 min-w-0 flex-1 overflow-hidden">' +
            '<img src="' + escapeHtmlAttr(avatar) + '" class="w-9 h-9 rounded-full object-cover border border-slate-100 shrink-0 bg-slate-100">' +
            '<div class="min-w-0 flex-1 overflow-hidden">' +
              '<span class="font-extrabold text-[11px] text-slate-800 block truncate">' + escapeHtmlAttr(char.name) +
                (genderTag ? ' <span class="text-[8px] text-slate-400 font-bold">' + genderTag + "</span>" : "") +
              "</span>" +
              '<p class="text-[9px] text-slate-400 mt-0.5 truncate leading-tight">' + escapeHtmlAttr(char.bio || "") + "</p>" +
            "</div>" +
          "</div>" +
          '<i data-lucide="chevron-right" class="w-4 h-4 text-slate-300 shrink-0"></i>' +
        "</div>"
      );
    }

    function buildQqGroupRowHtml(group) {
      const history = chatHistories[group.id] || [];
      const lastMsg = history.length > 0 ? history[history.length - 1].content : "群聊已创建，开始聊天吧";
      const time = history.length > 0 ? history[history.length - 1].timestamp : "刚刚";
      const avatar = getCharAvatar(group.id) || group.avatar || getDefaultGroupAvatar();
      const timeText = String(time || "").replace(/\s+/g, " ").trim();
      const preview = String(lastMsg || "").replace(/\s+/g, " ").trim();
      const memberCount = (group.memberIds && group.memberIds.length) || 0;
      const pinMark = isCharPinned(group.id) ? ' style="box-shadow:inset 3px 0 0 #12b7f5"' : "";
      return (
        '<div' + qqRowLongPressAttrs(group.id, group.name) +
          ' class="bg-white rounded-2xl px-2.5 py-2.5 flex items-center gap-2 border border-slate-100 shadow-sm cursor-pointer hover:bg-slate-50 transition-all select-none overflow-hidden min-w-0 w-full box-border"' + pinMark + '>' +
          '<div class="flex items-center gap-2 min-w-0 flex-1 overflow-hidden">' +
            '<img src="' + escapeHtmlAttr(avatar) + '" class="w-9 h-9 rounded-full object-cover border border-slate-100 shrink-0 bg-slate-100">' +
            '<div class="min-w-0 flex-1 overflow-hidden">' +
              '<span class="font-extrabold text-[11px] text-slate-800 block truncate">' + escapeHtmlAttr(group.name) +
                ' <span class="text-[8px] text-[#12b7f5] font-bold">群</span></span>' +
              '<p class="text-[9px] text-slate-400 mt-0.5 truncate leading-tight">' + escapeHtmlAttr(preview) + "</p>" +
            "</div>" +
          "</div>" +
          '<div class="shrink-0 w-[52px] max-w-[52px] flex flex-col items-end justify-center gap-0.5 overflow-hidden">' +
            '<span class="text-[7px] text-slate-400 leading-none w-full text-right truncate whitespace-nowrap">' + escapeHtmlAttr(timeText) + "</span>" +
            '<span class="text-[7px] bg-violet-500/15 text-violet-600 px-1 py-0.5 rounded font-extrabold leading-none whitespace-nowrap max-w-full truncate">' + memberCount + "人</span>" +
          "</div>" +
        "</div>"
      );
    }

    function buildQqMessageFriendRowHtml(char) {
      const history = chatHistories[char.id] || [];
      const lastMsg = history.length > 0 ? history[history.length - 1].content : "暂无新消息";
      const time = history.length > 0 ? history[history.length - 1].timestamp : "刚刚";
      const avatar = getCharAvatar(char.id) || char.avatar || "";
      const timeText = String(time || "").replace(/\s+/g, " ").trim();
      const preview = String(lastMsg || "").replace(/\s+/g, " ").trim();
      const pinMark = isCharPinned(char.id) ? ' style="box-shadow:inset 3px 0 0 #12b7f5"' : "";
      return (
        '<div' + qqRowLongPressAttrs(char.id, char.name) +
          ' class="bg-white rounded-2xl px-2.5 py-2.5 flex items-center gap-2 border border-slate-100 shadow-sm cursor-pointer hover:bg-slate-50 transition-all select-none overflow-hidden min-w-0 w-full box-border"' + pinMark + '>' +
          '<div class="flex items-center gap-2 min-w-0 flex-1 overflow-hidden">' +
            '<img src="' + escapeHtmlAttr(avatar) + '" class="w-9 h-9 rounded-full object-cover border border-slate-100 shrink-0 bg-slate-100">' +
            '<div class="min-w-0 flex-1 overflow-hidden">' +
              '<span class="font-extrabold text-[11px] text-slate-800 block truncate">' + escapeHtmlAttr(char.name) + "</span>" +
              '<p class="text-[9px] text-slate-400 mt-0.5 truncate leading-tight">' + escapeHtmlAttr(preview) + "</p>" +
            "</div>" +
          "</div>" +
          '<div class="shrink-0 w-[52px] max-w-[52px] flex flex-col items-end justify-center gap-0.5 overflow-hidden">' +
            '<span class="text-[7px] text-slate-400 leading-none w-full text-right truncate whitespace-nowrap">' + escapeHtmlAttr(timeText) + "</span>" +
            '<span class="text-[7px] bg-[#12b7f5]/15 text-[#12b7f5] px-1 py-0.5 rounded font-extrabold leading-none whitespace-nowrap max-w-full truncate">在线</span>' +
          "</div>" +
        "</div>"
      );
    }

    function renderQqContactsSubTabs() {
      const subBar = document.getElementById("qq-contact-subtabs");
      if (!subBar) return;
      // 仅在「联系人」Tab 显示二级分栏
      if (activeQqTab === "contacts") {
        subBar.classList.remove("hidden");
        switchQqContactSubTab(activeQqContactSubTab || "friends");
        // switchQqContactSubTab already calls renderQq - prevent recursion by only updating UI here
      } else {
        subBar.classList.add("hidden");
      }
    }

    function updateQqContactSubTabUI() {
      const map = {
        friends: document.getElementById("qq-subtab-friends"),
        groups: document.getElementById("qq-subtab-groups"),
        categories: document.getElementById("qq-subtab-categories")
      };
      Object.keys(map).forEach(function(k) {
        const btn = map[k];
        if (!btn) return;
        if (k === (activeQqContactSubTab || "friends")) {
          btn.className = "flex-1 py-2 text-[11px] font-extrabold text-[#12b7f5] border-b-2 border-[#12b7f5]";
        } else {
          btn.className = "flex-1 py-2 text-[11px] font-bold text-slate-400 border-b-2 border-transparent";
        }
      });
    }

    function renderQq() {
      const container = document.getElementById("qq-chat-list-container");
      if (!container) return;
      try {
        // 单人好友：内置 + qqFriendsList，排除 isGroup
        let allChars = [];
        try {
          allChars = (typeof getAllQqCharacters === "function" ? getAllQqCharacters() : []) || [];
        } catch (eChars) {
          console.error(eChars);
          allChars = [];
        }
        // 兜底：直接扫 qqFriendsList，防止 getAll 异常导致空白
        try {
          if ((!allChars || !allChars.length) && Array.isArray(qqFriendsList) && qqFriendsList.length) {
            allChars = qqFriendsList.filter(function(c) { return c && c.id && c.isGroup !== true; });
          }
          // 再合并一次 qqFriendsList 中可能漏掉的新好友
          if (Array.isArray(qqFriendsList)) {
            const ids = {};
            allChars.forEach(function(c) { if (c && c.id) ids[c.id] = true; });
            qqFriendsList.forEach(function(c) {
              if (c && c.id && c.isGroup !== true && !ids[c.id]) {
                allChars.push(c);
                ids[c.id] = true;
              }
            });
          }
        } catch (eMerge) {
          console.error(eMerge);
        }

        let allGroups = [];
        try {
          allGroups = (typeof getAllQqGroups === "function" ? getAllQqGroups() : []) || [];
        } catch (eG) {
          allGroups = Array.isArray(qqGroupsList) ? qqGroupsList : [];
        }

        const subBar = document.getElementById("qq-contact-subtabs");
        const sortFriends = function(list) {
          try {
            if (typeof sortCharsPinnedFirst === "function") return sortCharsPinnedFirst(list || []);
          } catch (e0) {}
          return Array.isArray(list) ? list.slice() : [];
        };

        // 仅单人
        const soloFriends = sortFriends(
          (allChars || []).filter(function(c) { return c && c.id && c.isGroup !== true; })
        );

        const htmlArr = [];

        if (activeQqTab === "messages") {
          if (subBar) subBar.classList.add("hidden");
          // 群聊
          (allGroups || []).forEach(function(group) {
            try {
              if (group && group.id) htmlArr.push(buildQqGroupRowHtml(group));
            } catch (eg) { console.error("group row", eg); }
          });
          // 单人好友（必须渲染）
          soloFriends.forEach(function(char) {
            try {
              htmlArr.push(buildQqMessageFriendRowHtml(char));
            } catch (ef) {
              console.error("friend row", ef, char && char.id);
              // 最小兜底行，避免整表空白
              try {
                const safeId = String(char.id).replace(/'/g, "\\'");
                const nm = String(char.name || "好友").replace(/</g, "&lt;");
                htmlArr.push(
                  '<div onclick="openChatRoom(\'' + safeId + '\')" class="bg-white rounded-2xl px-2.5 py-2.5 border border-slate-100 shadow-sm cursor-pointer">' +
                    '<span class="font-extrabold text-[11px] text-slate-800">' + nm + "</span>" +
                  "</div>"
                );
              } catch (e3) {}
            }
          });
          if (!allGroups.length && !soloFriends.length) {
            htmlArr.push('<div class="flex items-center justify-center h-full text-slate-400 text-xs font-bold py-10">\u6682\u65e0\u6d88\u606f</div>');
          }
          container.innerHTML = htmlArr.join("");
        } else if (activeQqTab === "contacts") {
          if (subBar) subBar.classList.remove("hidden");
          updateQqContactSubTabUI();
          const sub = activeQqContactSubTab || "friends";

          if (sub === "friends") {
            // 「好友」Tab：遍历所有单人（qqFriendsList + 内置），非群聊
            if (!soloFriends.length) {
              htmlArr.push('<div class="flex items-center justify-center h-full text-slate-400 text-xs font-bold py-10">\u6682\u65e0\u597d\u53cb</div>');
            } else {
              soloFriends.forEach(function(char) {
                try {
                  htmlArr.push(buildQqFriendRowHtml(char));
                } catch (ef2) {
                  console.error("contact friend row", ef2);
                }
              });
            }
          } else if (sub === "groups") {
            if (!allGroups.length) {
              htmlArr.push('<div class="flex items-center justify-center h-full text-slate-400 text-xs font-bold py-10">\u6682\u65e0\u7fa4\u804a</div>');
            } else {
              allGroups.forEach(function(group) {
                try {
                  htmlArr.push(buildQqGroupRowHtml(group));
                } catch (eg2) { console.error(eg2); }
              });
            }
          } else if (sub === "categories") {
            if (!qqCategoryExpanded || typeof qqCategoryExpanded !== "object") {
              qqCategoryExpanded = { "\u6211\u7684\u597d\u53cb": true };
            }
            const buckets = {};
            soloFriends.forEach(function(char) {
              let cat = "\u6211\u7684\u597d\u53cb";
              try {
                cat = (typeof getFriendCategory === "function") ? getFriendCategory(char) : (char.groupCategory || char.categoryGroup || "\u6211\u7684\u597d\u53cb");
              } catch (eCat) {}
              if (!buckets[cat]) buckets[cat] = [];
              buckets[cat].push(char);
            });
            const names = Object.keys(buckets).sort(function(a, b) {
              if (a === "\u6211\u7684\u597d\u53cb") return -1;
              if (b === "\u6211\u7684\u597d\u53cb") return 1;
              return String(a).localeCompare(String(b), "zh-CN");
            });
            if (!names.length) {
              htmlArr.push('<div class="flex items-center justify-center h-full text-slate-400 text-xs font-bold py-10">\u6682\u65e0\u5206\u7ec4\u597d\u53cb</div>');
            } else {
              names.forEach(function(catName) {
                const members = buckets[catName] || [];
                const expanded = !!qqCategoryExpanded[catName];
                const safeCat = (typeof escapeHtmlAttr === "function") ? escapeHtmlAttr(catName) : String(catName);
                const catJs = String(catName).replace(/\\/g, "\\\\").replace(/'/g, "\\'");
                let html =
                  '<div class="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">' +
                    '<button type="button" onclick="toggleQqCategory(\'' + catJs + '\')" class="w-full flex items-center justify-between px-3 py-2.5 hover:bg-slate-50 transition-all">' +
                      '<div class="flex items-center gap-2 min-w-0">' +
                        '<i data-lucide="' + (expanded ? "chevron-down" : "chevron-right") + '" class="w-3.5 h-3.5 text-slate-400 shrink-0"></i>' +
                        '<span class="text-[11px] font-extrabold text-slate-700 truncate">' + safeCat + "</span>" +
                        '<span class="text-[9px] text-slate-400 font-bold">' + members.length + "</span>" +
                      "</div>" +
                    "</button>";
                if (expanded) {
                  html += '<div class="border-t border-slate-50 px-2 py-1.5 space-y-1.5 bg-[#fafbfc]">';
                  members.forEach(function(char) {
                    try { html += buildQqFriendRowHtml(char); } catch (em) {}
                  });
                  html += "</div>";
                }
                html += "</div>";
                htmlArr.push(html);
              });
            }
          }
          container.innerHTML = htmlArr.join("");
          if (typeof lucide !== "undefined") {
            try { lucide.createIcons(); } catch (eL) {}
          }
        } else if (activeQqTab === "dynamic") {
          if (subBar) subBar.classList.add("hidden");
          container.innerHTML = '<div class="flex items-center justify-center h-full text-slate-400 text-xs font-bold">\u52a8\u6001\u5f00\u53d1\u4e2d...</div>';
        } else if (activeQqTab === "theme") {
          if (subBar) subBar.classList.add("hidden");
          container.innerHTML = '<div class="flex items-center justify-center h-full text-slate-400 text-xs font-bold">\u4e2a\u6027\u88c5\u626e\u5f00\u53d1\u4e2d...</div>';
        }
      } catch (eRender) {
        console.error("renderQq fatal", eRender);
        try {
          container.innerHTML = '<div class="p-4 text-[11px] text-rose-500 font-bold text-center">\u5217\u8868\u6e32\u67d3\u51fa\u9519\uff0c\u8bf7\u5237\u65b0\u3002\u597d\u53cb\u6570\u636e\u4ecd\u5728\u672c\u5730\u3002</div>';
        } catch (e2) {}
      }
      try {
        if (typeof lucide !== "undefined") lucide.createIcons();
      } catch (eIcon) {}
    }

    function switchQqTab(tab) {
      activeQqTab = tab;
      const msgBtn = document.getElementById("qq-tab-btn-messages");
      const contactBtn = document.getElementById("qq-tab-btn-contacts");
      const dynamicBtn = document.getElementById("qq-tab-btn-dynamic");
      const themeBtn = document.getElementById("qq-tab-btn-theme");

      [msgBtn, contactBtn, dynamicBtn, themeBtn].forEach(function(btn) {
        if (btn) btn.className = "hover:text-slate-700 flex flex-col items-center gap-1 transition-all";
      });

      if (tab === "messages" && msgBtn) {
        msgBtn.className = "text-[#12b7f5] flex flex-col items-center gap-1 transition-all";
      } else if (tab === "contacts" && contactBtn) {
        contactBtn.className = "text-[#12b7f5] flex flex-col items-center gap-1 transition-all";
        if (!activeQqContactSubTab) activeQqContactSubTab = "friends";
      } else if (tab === "dynamic" && dynamicBtn) {
        dynamicBtn.className = "text-[#12b7f5] flex flex-col items-center gap-1 transition-all";
      } else if (tab === "theme" && themeBtn) {
        themeBtn.className = "text-[#12b7f5] flex flex-col items-center gap-1 transition-all";
      }

      renderQq();
    }

    // APP: CHAT ROOM ENGINE

    function openChatRoom(charId) {
      try {
        // 进入前先复位交互状态，避免脏状态锁死
        try { if (typeof clearChatMsgLongPressTimer === "function") clearChatMsgLongPressTimer(); } catch (e0) {}
        try { if (typeof closeChatMsgActionSheet === "function") closeChatMsgActionSheet(); } catch (e0) {}
        chatMultiSelectMode = false;
        chatMultiSelected = (chatMultiSelected instanceof Set) ? chatMultiSelected : new Set();
        try { chatMultiSelected.clear(); } catch (e0) { chatMultiSelected = new Set(); }
        chatMsgActionIndex = -1;
        chatEditingMsgIndex = -1;
        chatQuoteMessage = null;

        activeChatCharId = charId || null;
        if (!activeChatCharId) {
          console.error("openChatRoom: empty charId");
          return;
        }

        // 确保聊天数组存在
        if (!chatHistories || typeof chatHistories !== "object") chatHistories = {};
        if (!Array.isArray(chatHistories[activeChatCharId])) chatHistories[activeChatCharId] = [];
        if (!chatRoomMeta || typeof chatRoomMeta !== "object") chatRoomMeta = {};

        const char = (typeof getCharDisplay === "function" ? getCharDisplay(activeChatCharId) : null) || {
          id: activeChatCharId, name: "好友", avatar: "", isGroup: false, memberIds: []
        };
        const avatar = (typeof getCharAvatar === "function" ? getCharAvatar(activeChatCharId) : "") || char.avatar || "";
        const meta = chatRoomMeta[activeChatCharId] || {};

        const avatarEl = document.getElementById("chat-header-avatar");
        const nameEl = document.getElementById("chat-header-name");
        const statusEl = document.getElementById("chat-header-status");
        if (avatarEl) {
          try { avatarEl.src = avatar || ""; } catch (e1) {}
        }
        if (nameEl) nameEl.innerText = (char && char.name) ? char.name : "好友";
        if (statusEl) {
          if (char && char.isGroup) {
            const n = (char.memberIds && char.memberIds.length) || 0;
            statusEl.innerText = "群聊 · " + n + " 人";
          } else {
            statusEl.innerText = "在线";
          }
        }

        // 复位底部 UI（多选栏/引用条/输入栏）
        try {
          const multiBar = document.getElementById("chat-multi-bar");
          const inputRow = document.getElementById("chat-input-row");
          const quoteBar = document.getElementById("chat-quote-bar");
          if (multiBar) multiBar.classList.add("hidden");
          if (inputRow) inputRow.classList.remove("hidden");
          if (quoteBar) quoteBar.classList.add("hidden");
        } catch (e2) {}

        const scroll = document.getElementById("chat-bubbles-scroll");
        if (scroll) {
          try {
            const wp = meta && meta.wallpaper ? String(meta.wallpaper) : "";
            // base64 可能含引号，用 style 对象赋值更安全
            if (wp) {
              scroll.style.backgroundImage = 'url("' + wp.replace(/"/g, '\\"') + '")';
            } else {
              scroll.style.backgroundImage = "url('https://images.unsplash.com/photo-1548199973-03cce0bbc87b?w=600&auto=format&fit=crop&q=60')";
            }
            scroll.style.backgroundSize = "cover";
            scroll.style.backgroundPosition = "center";
          } catch (e3) {
            scroll.style.backgroundImage = "";
          }
        }

        try { if (typeof closeChatSidePanel === "function") closeChatSidePanel(); } catch (e4) {}
        const emojiPanel = document.getElementById("emoji-panel");
        if (emojiPanel) emojiPanel.classList.add("hidden");

        const room = document.getElementById("qq-chat-room");
        if (!room) {
          console.error("qq-chat-room missing");
          activeChatCharId = null;
          return;
        }
        room.classList.remove("hidden");

        // 渲染气泡单独 try，失败也不锁死房间
        try {
          if (typeof renderChatBubbles === "function") renderChatBubbles();
        } catch (renderErr) {
          console.error("renderChatBubbles error in openChatRoom", renderErr);
          if (scroll) {
            scroll.innerHTML = '<div class="text-center text-[10px] text-rose-400 py-6 font-bold">消息渲染异常，可点返回重试</div>';
          }
        }
        try { if (typeof renderEmojiGrid === "function") renderEmojiGrid(); } catch (e5) {}
        try { if (typeof lucide !== "undefined") lucide.createIcons(); } catch (e6) {}
        try { if (typeof applyActiveBubbleCss === "function") applyActiveBubbleCss(activeChatCharId); } catch (eCss) {}
        try { if (typeof closeChatCallMenu === "function") closeChatCallMenu(); } catch (eCall1) {}
        try { if (typeof endChatCall === "function") endChatCall(); } catch (eCall2) {}
        // 强制严格绑定 + 首页加号不可点穿
        try {
          var homeHdr = document.getElementById("qq-home-header");
          if (homeHdr) homeHdr.style.pointerEvents = "none";
          var homeAdd = document.querySelector(".btn-qq-add-friend");
          if (homeAdd) homeAdd.style.pointerEvents = "none";
        } catch (ePe) {}
        try { bindQqHeaderButtonsStrict(); } catch (eHdr) {}
      } catch (e) {
        console.error("openChatRoom error", e);
        // 即使失败也尽量打开房间，避免卡死
        try {
          const room = document.getElementById("qq-chat-room");
          if (room) room.classList.remove("hidden");
        } catch (e7) {}
        if (typeof showIosToast === "function") showIosToast("打开聊天失败", "alert-circle");
      }
    }

    function closeChatRoom() {
      // 返回必须最干净：先关 UI，再清状态，异常绝不阻塞
      try {
        activeChatCharId = null;
      } catch (e) {}
      try { if (typeof clearChatMsgLongPressTimer === "function") clearChatMsgLongPressTimer(); } catch (e) {}
      try { if (typeof closeChatMsgActionSheet === "function") closeChatMsgActionSheet(); } catch (e) {}
      try {
        chatMultiSelectMode = false;
        if (chatMultiSelected && typeof chatMultiSelected.clear === "function") chatMultiSelected.clear();
        else chatMultiSelected = new Set();
      } catch (e) { chatMultiSelected = new Set(); }
      try { if (typeof clearChatQuote === "function") clearChatQuote(); } catch (e) {}
      try { if (typeof closeChatSidePanel === "function") closeChatSidePanel(); } catch (e) {}
      try {
        const multiBar = document.getElementById("chat-multi-bar");
        const inputRow = document.getElementById("chat-input-row");
        const quoteBar = document.getElementById("chat-quote-bar");
        const sheet = document.getElementById("chat-msg-action-sheet");
        if (multiBar) multiBar.classList.add("hidden");
        if (inputRow) inputRow.classList.remove("hidden");
        if (quoteBar) quoteBar.classList.add("hidden");
        if (sheet) sheet.classList.add("hidden");
      } catch (e) {}
      try {
        const room = document.getElementById("qq-chat-room");
        if (room) room.classList.add("hidden");
      } catch (e) {}
      // 恢复首页顶栏/加号可点
      try {
        var homeHdrClose = document.getElementById("qq-home-header");
        if (homeHdrClose) homeHdrClose.style.pointerEvents = "";
        var homeAddClose = document.querySelector(".btn-qq-add-friend");
        if (homeAddClose) homeAddClose.style.pointerEvents = "";
      } catch (ePe2) {}
      try { if (typeof closeChatCallMenu === "function") closeChatCallMenu(); } catch (e) {}
      try { if (typeof endChatCall === "function") endChatCall(); } catch (e) {}
      try {
        var styleElClose = document.getElementById("chat-bubble-css-inject");
        if (styleElClose) styleElClose.textContent = "";
      } catch (e) {}
      try { if (typeof renderQq === "function") renderQq(); } catch (e) {
        console.error("closeChatRoom renderQq error", e);
      }
    }

    function openChatSidePanel() {
      const panel = document.getElementById("chat-side-panel");
      const mask = document.getElementById("chat-side-mask");
      if (panel) panel.classList.remove("translate-x-full");
      if (mask) mask.classList.remove("hidden");

      const char = activeChatCharId ? getCharDisplay(activeChatCharId) : null;
      const delBtn = document.getElementById("chat-setting-delete-friend-btn");
      const hint = document.getElementById("chat-setting-context-hint");
      if (delBtn) {
        // 仅自定义 NPC 可删除；群聊显示为删除群聊入口文案
        if (char && char.isGroup) {
          delBtn.classList.remove("hidden");
          const title = delBtn.querySelector(".text-\\[11px\\]");
          // 文案在结构里写死了删除好友，群聊时改子文案
          const labels = delBtn.querySelectorAll("span.block");
          if (labels[0]) labels[0].textContent = "删除群聊";
          if (labels[1]) labels[1].textContent = "从列表彻底移除该群";
          delBtn.setAttribute("data-mode", "group");
        } else if (char && char.isCustom) {
          delBtn.classList.remove("hidden");
          const labels = delBtn.querySelectorAll("span.block");
          if (labels[0]) labels[0].textContent = "删除好友";
          if (labels[1]) labels[1].textContent = "从列表彻底移除";
          delBtn.setAttribute("data-mode", "friend");
        } else {
          // 内置角色：隐藏删除
          delBtn.classList.add("hidden");
          delBtn.setAttribute("data-mode", "none");
        }
      }
      if (hint) {
        hint.textContent = char
          ? (char.isGroup ? ("当前群聊：" + char.name) : ("当前会话：" + char.name))
          : "";
      }
      if (typeof lucide !== "undefined") lucide.createIcons();
    }

    function closeChatSidePanel() {
      const panel = document.getElementById("chat-side-panel");
      const mask = document.getElementById("chat-side-mask");
      if (panel) panel.classList.add("translate-x-full");
      if (mask) mask.classList.add("hidden");
    }

    function ensureChatMeta(id) {
      if (!id) return {};
      if (!chatRoomMeta[id]) chatRoomMeta[id] = {};
      return chatRoomMeta[id];
    }

    function syncNpcAvatarEverywhere(id, dataUrl) {
      if (!id || !dataUrl) return;
      // 自定义好友本体
      if (Array.isArray(qqFriendsList)) {
        const idx = qqFriendsList.findIndex(f => f.id === id);
        if (idx >= 0) qqFriendsList[idx].avatar = dataUrl;
      }
      // 群聊本体
      if (Array.isArray(qqGroupsList)) {
        const gIdx = qqGroupsList.findIndex(g => g.id === id);
        if (gIdx >= 0) qqGroupsList[gIdx].avatar = dataUrl;
      }
      ensureChatMeta(id).avatar = dataUrl;
      const header = document.getElementById("chat-header-avatar");
      if (header && activeChatCharId === id) header.src = dataUrl;
    }

    function triggerChatAvatarUpload() {
      if (!activeChatCharId) return;
      const input = document.getElementById("side-avatar-file");
      if (input) {
        input.value = "";
        input.click();
      }
    }

    function triggerChatWallpaperUpload() {
      if (!activeChatCharId) return;
      const input = document.getElementById("side-wp-file");
      if (input) {
        input.value = "";
        input.click();
      }
    }

    function handleChatAvatarUpload(e) {
      const file = e.target.files && e.target.files[0];
      if (!file || !activeChatCharId) return;
      if (!String(file.type || "").startsWith("image/")) {
        showIosToast("请选择图片文件", "alert-circle");
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = reader.result;
        syncNpcAvatarEverywhere(activeChatCharId, dataUrl);
        saveState();
        if (typeof renderChatBubbles === "function") renderChatBubbles();
        showIosToast("头像已更新", "check-circle");
      };
      reader.onerror = () => showIosToast("头像读取失败", "alert-circle");
      reader.readAsDataURL(file);
    }

    function handleChatWallpaperUpload(e) {
      const file = e.target.files && e.target.files[0];
      if (!file || !activeChatCharId) return;
      if (!String(file.type || "").startsWith("image/")) {
        showIosToast("请选择图片文件", "alert-circle");
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        ensureChatMeta(activeChatCharId).wallpaper = reader.result;
        const scroll = document.getElementById("chat-bubbles-scroll");
        if (scroll) scroll.style.backgroundImage = "url('" + reader.result + "')";
        saveState();
        showIosToast("对话壁纸已更新", "check-circle");
      };
      reader.onerror = () => showIosToast("壁纸读取失败", "alert-circle");
      reader.readAsDataURL(file);
    }

    // ① 角色资料（展示人设）

    function openChatProfileDetail() {
      if (!activeChatCharId) return;
      const char = getCharDisplay(activeChatCharId);
      const avatar = getCharAvatar(activeChatCharId);
      const modalBody = document.getElementById("ios-modal-body");
      const overlay = document.getElementById("ios-modal");
      if (!modalBody || !overlay) return;

      if (char.isGroup) {
        const members = (char.memberIds || []).map(mid => {
          if (mid === "me") return (playerProfile && playerProfile.name) || "我";
          const c = getCharDisplay(mid);
          return c.name || mid;
        }).join("、");
        const ownerName = char.ownerId === "me"
          ? ((playerProfile && playerProfile.name) || "我")
          : (getCharDisplay(char.ownerId).name || char.ownerId);
        modalBody.innerHTML = `
          <h3 class="font-extrabold text-sm text-slate-800 text-center mb-3">群聊资料</h3>
          <div class="flex flex-col items-center gap-2 mb-3">
            <img src="${escapeHtmlAttr(avatar)}" class="w-14 h-14 rounded-full object-cover border border-slate-200 bg-slate-100">
            <p class="font-extrabold text-[12px] text-slate-800">${escapeHtmlAttr(char.name)}</p>
          </div>
          <div class="text-[10px] text-slate-600 space-y-2 bg-slate-50 rounded-xl p-3 border border-slate-100">
            <p><span class="font-bold text-slate-700">群主：</span>${escapeHtmlAttr(ownerName)}</p>
            <p><span class="font-bold text-slate-700">成员：</span>${escapeHtmlAttr(members || "—")}</p>
          </div>
          <button type="button" onclick="closeIosModal()" class="w-full mt-3 py-2.5 bg-slate-100 text-slate-600 font-bold rounded-xl text-[11px]">关闭</button>
        `;
      } else {
        const gender = char.gender || "—";
        const bio = (char.bio && char.bio !== "（暂无简介）") ? char.bio : (char.prompt || "");
        modalBody.innerHTML = `
          <h3 class="font-extrabold text-sm text-slate-800 text-center mb-3">角色设置</h3>
          <div class="flex flex-col items-center gap-2 mb-3">
            <img src="${escapeHtmlAttr(avatar)}" class="w-14 h-14 rounded-full object-cover border border-slate-200 bg-slate-100">
            <p class="text-[9px] text-slate-400 font-bold">性别：${escapeHtmlAttr(gender)}</p>
          </div>
          <div class="flex flex-col gap-2 text-[10px] text-slate-600">
            <div class="flex flex-col gap-1">
              <label class="font-bold text-slate-700">角色名字</label>
              <input type="text" id="chat-profile-name-input" value="${escapeHtmlAttr(char.name || "")}" maxlength="24" class="w-full bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-2 outline-none focus:border-[#12b7f5] text-[11px] font-bold text-slate-800">
            </div>
            <div class="flex flex-col gap-1">
              <label class="font-bold text-slate-700">角色简介（人设）</label>
              <textarea id="chat-profile-bio-input" rows="5" placeholder="性格、背景、说话风格等…" class="w-full bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-2 outline-none focus:border-[#12b7f5] text-[10px] resize-none leading-relaxed max-h-40">${escapeHtmlAttr(bio)}</textarea>
            </div>
          </div>
          <div class="flex gap-2 mt-3">
            <button type="button" onclick="closeIosModal()" class="flex-1 py-2.5 bg-slate-100 text-slate-600 font-bold rounded-xl text-[11px]">取消</button>
            <button type="button" onclick="saveChatProfileEdits()" class="flex-1 py-2.5 bg-[#12b7f5] text-white font-bold rounded-xl text-[11px] shadow-sm">保存修改</button>
          </div>
        `;
      }
      overlay.classList.add("active");
      if (typeof lucide !== "undefined") {
        try { lucide.createIcons(); } catch (e) {}
      }
    }

    /** 保存角色名字与人设到 qqFriendsList / 内置角色覆盖，并实时刷新顶栏 */

    function saveChatProfileEdits() {
      try {
        if (!activeChatCharId) return;
        const nameEl = document.getElementById("chat-profile-name-input");
        const bioEl = document.getElementById("chat-profile-bio-input");
        const newName = nameEl ? String(nameEl.value || "").trim() : "";
        const newBio = bioEl ? String(bioEl.value || "").trim() : "";
        if (!newName) {
          showIosToast("名字不能为空", "alert-circle");
          return;
        }

        const id = activeChatCharId;
        let updated = false;

        // 1) 自定义好友
        if (Array.isArray(qqFriendsList)) {
          const idx = qqFriendsList.findIndex(function(f) { return f && f.id === id; });
          if (idx >= 0) {
            qqFriendsList[idx].name = newName;
            qqFriendsList[idx].bio = newBio || "（暂无简介）";
            qqFriendsList[idx].prompt = newBio
              ? ("你是" + newName + "，性别" + (qqFriendsList[idx].gender || "未知") + "。" + newBio + " 请始终以该角色身份与用户对话。")
              : ("你是" + newName + "。请始终以该角色身份与用户对话。");
            updated = true;
          }
        }

        // 2) 内置角色：写入 chatRoomMeta 覆盖 + 尝试改 INITIAL_CHARACTERS
        if (!updated) {
          try {
            if (typeof INITIAL_CHARACTERS !== "undefined" && Array.isArray(INITIAL_CHARACTERS)) {
              const i = INITIAL_CHARACTERS.findIndex(function(c) { return c && c.id === id; });
              if (i >= 0) {
                INITIAL_CHARACTERS[i].name = newName;
                INITIAL_CHARACTERS[i].bio = newBio || INITIAL_CHARACTERS[i].bio || "";
                if (newBio) INITIAL_CHARACTERS[i].prompt = newBio;
                updated = true;
              }
            }
          } catch (e0) {}
        }

        // 3) 统一 meta 覆盖（保证 getCharDisplay 能读到）
        const meta = ensureChatMeta(id);
        meta.displayName = newName;
        meta.bio = newBio || "（暂无简介）";
        meta.prompt = newBio || meta.prompt || "";

        saveState();

        // 实时刷新聊天顶栏
        try {
          const nameNode = document.getElementById("chat-header-name");
          if (nameNode) nameNode.textContent = newName;
        } catch (e1) {}
        try { if (typeof renderQq === "function") renderQq(); } catch (e2) {}
        try { if (typeof renderChatBubbles === "function") renderChatBubbles(); } catch (e3) {}

        closeIosModal();
        showIosToast("角色资料已保存", "check-circle");
      } catch (e) {
        console.error("saveChatProfileEdits", e);
        showIosToast("保存失败", "alert-circle");
      }
    }

    // ④ 气泡 CSS：多套预设 + 动态注入

    function getBubbleCssPresets(charId) {
      const meta = ensureChatMeta(charId || activeChatCharId);
      if (!Array.isArray(meta.bubbleCssPresets)) meta.bubbleCssPresets = [];
      if (meta.customBubbleCss && meta.bubbleCssPresets.length === 0) {
        meta.bubbleCssPresets.push({
          id: "legacy_" + Date.now().toString(36),
          name: "气泡样式1",
          css: String(meta.customBubbleCss || "")
        });
        if (!meta.bubbleCssActiveId) meta.bubbleCssActiveId = meta.bubbleCssPresets[0].id;
      }
      return meta.bubbleCssPresets;
    }

    // 气泡 CSS 表单折叠状态
    var bubbleCssFormOpen = false;

    function toggleBubbleCssForm(forceOpen) {
      if (forceOpen === true) bubbleCssFormOpen = true;
      else if (forceOpen === false) bubbleCssFormOpen = false;
      else bubbleCssFormOpen = !bubbleCssFormOpen;
      var form = document.getElementById("bubble-css-form-panel");
      var btn = document.getElementById("bubble-css-toggle-btn");
      if (form) form.style.display = bubbleCssFormOpen ? "block" : "none";
      if (btn) btn.textContent = bubbleCssFormOpen ? "− 收起" : "+ 新增气泡样式";
      if (!bubbleCssFormOpen && !window.__editingBubbleCssId) {
        var nameEl = document.getElementById("bubble-css-name-input");
        var cssEl = document.getElementById("chat-bubble-css-input");
        if (nameEl) nameEl.value = "";
        if (cssEl) cssEl.value = "";
      }
    }

    function openChatBubbleCssEditor() {
      try {
        if (!activeChatCharId) return;
        window.__editingBubbleCssId = null;
        bubbleCssFormOpen = false;
        const meta = ensureChatMeta(activeChatCharId);
        const presets = getBubbleCssPresets(activeChatCharId);
        const activeId = meta.bubbleCssActiveId || "";
        const modalBody = document.getElementById("ios-modal-body");
        const overlay = document.getElementById("ios-modal");
        if (!modalBody || !overlay) return;

        const rowStyle = "display:flex;flex-direction:row;justify-content:space-between;align-items:center;padding:8px;border-bottom:1px solid #eee;margin-bottom:0;gap:6px;";
        const opsStyle = "display:flex;gap:4px;flex-shrink:0;align-items:center;";
        const btnStyle = "padding:2px 8px !important;font-size:12px !important;height:auto !important;white-space:nowrap;border-radius:6px;border:none;cursor:pointer;font-weight:700;line-height:1.3;";

        const listHtml = presets.length
          ? presets.map(function(p, i) {
              const isOn = p.id === activeId;
              const safeId = String(p.id || "").replace(/\\/g, "\\\\").replace(/'/g, "\\'");
              const name = escapeHtmlAttr(p.name || ("气泡样式" + (i + 1)));
              return (
                '<div style="' + rowStyle + '">' +
                  '<span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px;font-weight:700;color:#1e293b;">' +
                    name + (isOn ? ' <span style="color:#12b7f5;font-size:10px;">·用</span>' : "") +
                  "</span>" +
                  '<div style="' + opsStyle + '">' +
                    '<button type="button" onclick="applyBubbleCssPreset(\'' + safeId + '\')" style="' + btnStyle + 'background:' + (isOn ? '#e0f2fe;color:#0284c7' : '#12b7f5;color:#fff') + ';">' + (isOn ? "已用" : "应用") + "</button>" +
                    '<button type="button" onclick="editBubbleCssPreset(\'' + safeId + '\')" style="' + btnStyle + 'background:#fff;color:#475569;border:1px solid #e2e8f0 !important;">编辑</button>' +
                    '<button type="button" onclick="deleteBubbleCssPreset(\'' + safeId + '\')" style="' + btnStyle + 'background:#fff1f2;color:#e11d48;">删除</button>' +
                  "</div>" +
                "</div>"
              );
            }).join("")
          : '<p style="text-align:center;color:#94a3b8;font-size:11px;padding:10px 0;margin:0;">暂无样式</p>';

        modalBody.innerHTML =
          '<div style="max-width:100%;box-sizing:border-box;">' +
            '<h3 style="margin:0 0 4px;text-align:center;font-size:14px;font-weight:800;color:#1e293b;">对话框气泡样式</h3>' +
            '<p style="margin:0 0 8px;text-align:center;font-size:10px;color:#94a3b8;">多套 CSS · 应用后注入当前聊天室</p>' +
            '<div id="bubble-css-list" style="max-height:28vh;overflow-y:auto;margin-bottom:8px;border:1px solid #f1f5f9;border-radius:10px;background:#fafafa;">' +
              listHtml +
            "</div>" +
            '<button type="button" id="bubble-css-toggle-btn" onclick="toggleBubbleCssForm()" style="width:100%;padding:8px;margin-bottom:8px;border:1px dashed #cbd5e1;border-radius:10px;background:#fff;color:#475569;font-size:12px;font-weight:700;cursor:pointer;">+ 新增气泡样式</button>' +
            '<div id="bubble-css-form-panel" style="display:none;border:1px solid #e2e8f0;border-radius:10px;padding:8px;background:#f8fafc;margin-bottom:8px;">' +
              '<input type="text" id="bubble-css-name-input" placeholder="样式名称" maxlength="20" style="width:100%;box-sizing:border-box;margin-bottom:6px;padding:6px 8px;border:1px solid #e2e8f0;border-radius:8px;font-size:12px;outline:none;">' +
              '<textarea id="chat-bubble-css-input" rows="3" placeholder="background: #fff0f5 !important;\ncolor: #333 !important;\nborder-radius: 14px !important;" style="width:100%;box-sizing:border-box;margin-bottom:6px;padding:6px 8px;border:1px solid #e2e8f0;border-radius:8px;font-size:11px;font-family:ui-monospace,monospace;resize:vertical;outline:none;"></textarea>' +
              '<div style="display:flex;gap:6px;">' +
                '<button type="button" onclick="toggleBubbleCssForm(false)" style="flex:1;padding:6px;border:1px solid #e2e8f0;border-radius:8px;background:#fff;color:#64748b;font-size:12px;font-weight:700;cursor:pointer;">取消</button>' +
                '<button type="button" id="bubble-css-save-btn" onclick="saveNewBubbleCssPreset()" style="flex:1;padding:6px;border:none;border-radius:8px;background:#12b7f5;color:#fff;font-size:12px;font-weight:700;cursor:pointer;">保存</button>' +
              "</div>" +
            "</div>" +
            '<button type="button" onclick="closeIosModal()" style="width:100%;padding:8px;border:none;border-radius:10px;background:#f1f5f9;color:#64748b;font-size:12px;font-weight:700;cursor:pointer;">关闭</button>' +
          "</div>";
        overlay.classList.add("active");
      } catch (e) {
        console.error("openChatBubbleCssEditor", e);
      }
    }

    function saveNewBubbleCssPreset() {
      if (!activeChatCharId) return;
      const nameEl = document.getElementById("bubble-css-name-input");
      const cssEl = document.getElementById("chat-bubble-css-input");
      const css = cssEl ? String(cssEl.value || "").trim() : "";
      let name = nameEl ? String(nameEl.value || "").trim() : "";
      if (!css) {
        showIosToast("请输入 CSS 代码", "alert-circle");
        return;
      }
      const presets = getBubbleCssPresets(activeChatCharId);
      if (!name) name = "气泡样式" + (presets.length + 1);
      const id = "bcs_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 6);
      presets.push({ id: id, name: name, css: css });
      const meta = ensureChatMeta(activeChatCharId);
      meta.bubbleCssPresets = presets;
      meta.customBubbleCss = css;
      meta.bubbleCssActiveId = id;
      saveState();
      applyActiveBubbleCss(activeChatCharId);
      window.__editingBubbleCssId = null;
      openChatBubbleCssEditor(); // 刷新列表，表单默认收起
      showIosToast("已保存并应用：" + name, "check-circle");
    }

    function editBubbleCssPreset(presetId) {
      if (!activeChatCharId) return;
      const presets = getBubbleCssPresets(activeChatCharId);
      const p = presets.find(function(x) { return x.id === presetId; });
      if (!p) return;
      window.__editingBubbleCssId = presetId;
      toggleBubbleCssForm(true);
      const nameEl = document.getElementById("bubble-css-name-input");
      const cssEl = document.getElementById("chat-bubble-css-input");
      if (nameEl) nameEl.value = p.name || "";
      if (cssEl) cssEl.value = p.css || "";
      const saveBtn = document.getElementById("bubble-css-save-btn");
      if (saveBtn) {
        saveBtn.textContent = "更新";
        saveBtn.setAttribute("onclick", "updateBubbleCssPreset()");
      }
      const toggleBtn = document.getElementById("bubble-css-toggle-btn");
      if (toggleBtn) toggleBtn.textContent = "− 编辑中…";
      showIosToast("已载入到编辑区", "info");
    }

    function updateBubbleCssPreset() {
      if (!activeChatCharId) return;
      const id = window.__editingBubbleCssId;
      if (!id) {
        saveNewBubbleCssPreset();
        return;
      }
      const nameEl = document.getElementById("bubble-css-name-input");
      const cssEl = document.getElementById("chat-bubble-css-input");
      const css = cssEl ? String(cssEl.value || "").trim() : "";
      let name = nameEl ? String(nameEl.value || "").trim() : "";
      if (!css) {
        showIosToast("请输入 CSS 代码", "alert-circle");
        return;
      }
      const meta = ensureChatMeta(activeChatCharId);
      const presets = getBubbleCssPresets(activeChatCharId);
      const idx = presets.findIndex(function(x) { return x.id === id; });
      if (idx < 0) {
        window.__editingBubbleCssId = null;
        saveNewBubbleCssPreset();
        return;
      }
      if (!name) name = presets[idx].name || "气泡样式";
      presets[idx].name = name;
      presets[idx].css = css;
      meta.bubbleCssPresets = presets;
      if (meta.bubbleCssActiveId === id) {
        meta.customBubbleCss = css;
        applyActiveBubbleCss(activeChatCharId);
      }
      window.__editingBubbleCssId = null;
      bubbleCssFormOpen = false;
      saveState();
      openChatBubbleCssEditor();
      showIosToast("样式已更新", "check-circle");
    }

    function applyBubbleCssPreset(presetId) {
      if (!activeChatCharId) return;
      const meta = ensureChatMeta(activeChatCharId);
      const presets = getBubbleCssPresets(activeChatCharId);
      const p = presets.find(function(x) { return x.id === presetId; });
      if (!p) return;
      meta.bubbleCssActiveId = p.id;
      meta.customBubbleCss = p.css || "";
      saveState();
      applyActiveBubbleCss(activeChatCharId);
      openChatBubbleCssEditor();
      showIosToast("已应用：" + (p.name || "气泡样式"), "check-circle");
    }

    function deleteBubbleCssPreset(presetId) {
      if (!activeChatCharId) return;
      const meta = ensureChatMeta(activeChatCharId);
      let presets = getBubbleCssPresets(activeChatCharId);
      presets = presets.filter(function(x) { return x.id !== presetId; });
      meta.bubbleCssPresets = presets;
      if (meta.bubbleCssActiveId === presetId) {
        meta.bubbleCssActiveId = presets[0] ? presets[0].id : "";
        meta.customBubbleCss = presets[0] ? (presets[0].css || "") : "";
        applyActiveBubbleCss(activeChatCharId);
      }
      saveState();
      openChatBubbleCssEditor();
      showIosToast("样式已删除", "check-circle");
    }

    function scopeBubbleCss(rawCss) {
      const scopeRoot = "#qq-chat-room";
      const npcSel = scopeRoot + " .chat-msg-bubble--npc";
      const userSel = scopeRoot + " .chat-msg-bubble--user";
      let css = String(rawCss || "").trim();
      if (!css) return "";
      if (css.indexOf("{") < 0) {
        return npcSel + " {\n" + css + "\n}\n";
      }
      css = css
        .replace(/\.npc-bubble\b/g, npcSel)
        .replace(/\.user-bubble\b/g, userSel)
        .replace(/\.chat-msg-bubble\b(?!--)/g, scopeRoot + " .chat-msg-bubble");
      try {
        const parts = css.split("}");
        const out = [];
        for (let i = 0; i < parts.length; i++) {
          const part = parts[i];
          if (!part || !part.trim()) continue;
          if (part.indexOf("{") < 0) {
            out.push(part);
            continue;
          }
          const segs = part.split("{");
          const selectors = segs[0];
          const body = segs.slice(1).join("{");
          const selList = selectors.split(",").map(function(s) {
            s = s.trim();
            if (!s) return s;
            if (s.indexOf("#qq-chat-room") === 0) return s;
            if (s.indexOf(".chat-msg-bubble--") === 0) return scopeRoot + " " + s;
            if (s.charAt(0) === "@") return s;
            return scopeRoot + " " + s;
          }).join(", ");
          out.push(selList + " {" + body);
        }
        return out.join("}") + (css.trim().endsWith("}") ? "}" : "");
      } catch (e) {
        return npcSel + " {\n" + css + "\n}\n";
      }
    }

    function applyActiveBubbleCss(charId) {
      try {
        const id = charId || activeChatCharId;
        let styleEl = document.getElementById("chat-bubble-css-inject");
        if (!styleEl) {
          styleEl = document.createElement("style");
          styleEl.id = "chat-bubble-css-inject";
          document.head.appendChild(styleEl);
        }
        if (!id) {
          styleEl.textContent = "";
          return;
        }
        const meta = (chatRoomMeta && chatRoomMeta[id]) || {};
        let cssText = "";
        if (meta.bubbleCssActiveId && Array.isArray(meta.bubbleCssPresets)) {
          const p = meta.bubbleCssPresets.find(function(x) { return x.id === meta.bubbleCssActiveId; });
          if (p) cssText = p.css || "";
        }
        if (!cssText) cssText = meta.customBubbleCss || "";
        styleEl.textContent = scopeBubbleCss(cssText);
        const room = document.getElementById("qq-chat-room");
        if (room) room.setAttribute("data-bubble-css", cssText ? "on" : "off");
      } catch (e) {
        console.error("applyActiveBubbleCss", e);
      }
    }

    function toggleChatCallMenu(event) {
      try {
        if (event) {
          try { event.stopPropagation(); } catch (e0) {}
        }
        const menu = document.getElementById("chat-call-dropdown");
        if (!menu) return;
        if (menu.classList.contains("hidden")) {
          menu.classList.remove("hidden");
          if (typeof lucide !== "undefined") {
            try { lucide.createIcons(); } catch (e1) {}
          }
        } else {
          menu.classList.add("hidden");
        }
      } catch (e) {
        console.error("toggleChatCallMenu", e);
      }
    }

    function closeChatCallMenu() {
      const menu = document.getElementById("chat-call-dropdown");
      if (menu) menu.classList.add("hidden");
    }

    function startChatCall(type) {
      try {
        closeChatCallMenu();
        if (!activeChatCharId) return;
        const char = (typeof getCharDisplay === "function" ? getCharDisplay(activeChatCharId) : null) || { name: "好友", avatar: "" };
        const avatar = (typeof getCharAvatar === "function" ? getCharAvatar(activeChatCharId) : "") || char.avatar || "";
        const modal = document.getElementById("chat-call-modal");
        const av = document.getElementById("chat-call-avatar");
        const nameEl = document.getElementById("chat-call-name");
        const typeEl = document.getElementById("chat-call-type-label");
        const statusEl = document.getElementById("chat-call-status");
        if (av) av.src = avatar;
        if (nameEl) nameEl.textContent = char.name || "好友";
        if (typeEl) typeEl.textContent = type === "voice" ? "语音通话" : "视频通话";
        if (statusEl) statusEl.textContent = "正在呼叫...";
        if (modal) modal.classList.remove("hidden");
        if (typeof lucide !== "undefined") {
          try { lucide.createIcons(); } catch (e1) {}
        }
        if (window.__chatCallStatusTimer) clearInterval(window.__chatCallStatusTimer);
        let tick = 0;
        const dots = ["正在呼叫.", "正在呼叫..", "正在呼叫...", "等待对方接听..."];
        window.__chatCallStatusTimer = setInterval(function() {
          const el = document.getElementById("chat-call-status");
          if (!el) return;
          el.textContent = dots[tick % dots.length];
          tick++;
        }, 700);
      } catch (e) {
        console.error("startChatCall", e);
      }
    }

    function endChatCall() {
      try {
        if (window.__chatCallStatusTimer) {
          clearInterval(window.__chatCallStatusTimer);
          window.__chatCallStatusTimer = null;
        }
      } catch (e) {}
      const modal = document.getElementById("chat-call-modal");
      if (modal) modal.classList.add("hidden");
      closeChatCallMenu();
    }

    // ⑤ 清空聊天记录

    function confirmClearChatHistory() {
      if (!activeChatCharId) return;
      const char = getCharDisplay(activeChatCharId);
      const modalBody = document.getElementById("ios-modal-body");
      const overlay = document.getElementById("ios-modal");
      if (!modalBody || !overlay) return;
      modalBody.innerHTML = `
        <h3 class="font-extrabold text-sm text-slate-800 text-center mb-2">清空聊天记录</h3>
        <p class="text-[10px] text-slate-500 text-center leading-relaxed mb-4">确定清空与「${escapeHtmlAttr(char.name)}」的全部消息？此操作不可恢复。</p>
        <div class="flex gap-2">
          <button type="button" onclick="closeIosModal()" class="flex-1 py-2.5 bg-slate-100 text-slate-600 font-bold rounded-xl text-[11px]">取消</button>
          <button type="button" onclick="executeClearChatHistory()" class="flex-1 py-2.5 bg-orange-500 text-white font-bold rounded-xl text-[11px]">确定清空</button>
        </div>
      `;
      overlay.classList.add("active");
    }

    function executeClearChatHistory() {
      if (!activeChatCharId) return;
      chatHistories[activeChatCharId] = [];
      saveState();
      closeIosModal();
      if (typeof renderChatBubbles === "function") renderChatBubbles();
      showIosToast("聊天记录已清空", "check-circle");
    }

    // ⑥ 删除好友 / 群聊

    function confirmDeleteFriend() {
      if (!activeChatCharId) return;
      const char = getCharDisplay(activeChatCharId);
      const isGroup = !!char.isGroup;
      const isCustom = !!char.isCustom;
      if (!isGroup && !isCustom) {
        showIosToast("内置角色不可删除", "alert-circle");
        return;
      }
      const modalBody = document.getElementById("ios-modal-body");
      const overlay = document.getElementById("ios-modal");
      if (!modalBody || !overlay) return;
      const title = isGroup ? "删除群聊" : "删除好友";
      const warn = isGroup
        ? ("确定删除群聊「" + char.name + "」？聊天记录与群信息将一并移除。")
        : ("确定删除好友「" + char.name + "」？此操作将从列表彻底移除该 NPC。");
      modalBody.innerHTML = `
        <h3 class="font-extrabold text-sm text-rose-600 text-center mb-2">${title}</h3>
        <p class="text-[10px] text-rose-500/90 text-center leading-relaxed mb-1 font-bold">警告：不可恢复</p>
        <p class="text-[10px] text-slate-500 text-center leading-relaxed mb-4">${escapeHtmlAttr(warn)}</p>
        <div class="flex gap-2">
          <button type="button" onclick="closeIosModal()" class="flex-1 py-2.5 bg-slate-100 text-slate-600 font-bold rounded-xl text-[11px]">取消</button>
          <button type="button" onclick="executeDeleteFriendOrGroup()" class="flex-1 py-2.5 bg-rose-500 text-white font-bold rounded-xl text-[11px]">确定删除</button>
        </div>
      `;
      overlay.classList.add("active");
    }

    function executeDeleteFriendOrGroup() {
      if (!activeChatCharId) return;
      const id = activeChatCharId;
      const char = getCharDisplay(id);

      if (char.isGroup) {
        qqGroupsList = (Array.isArray(qqGroupsList) ? qqGroupsList : []).filter(g => g.id !== id);
      } else if (char.isCustom) {
        qqFriendsList = (Array.isArray(qqFriendsList) ? qqFriendsList : []).filter(f => f.id !== id);
      } else {
        closeIosModal();
        showIosToast("内置角色不可删除", "alert-circle");
        return;
      }

      try { delete chatHistories[id]; } catch (e) {}
      try { delete chatRoomMeta[id]; } catch (e) {}
      try { if (npcAffection && npcAffection[id] !== undefined) delete npcAffection[id]; } catch (e) {}

      // 若该角色在某群成员里，一并移除
      if (Array.isArray(qqGroupsList) && !char.isGroup) {
        qqGroupsList.forEach(g => {
          if (Array.isArray(g.memberIds)) {
            g.memberIds = g.memberIds.filter(mid => mid !== id);
          }
          if (g.ownerId === id) g.ownerId = "me";
        });
      }

      saveState();
      closeIosModal();
      closeChatSidePanel();
      closeChatRoom();
      try { renderQq(); } catch (eR) {}
      showIosToast(char.isGroup ? "群聊已删除" : "好友已删除", "check-circle");
    }

    function clearChatMsgLongPressTimer() {
      try {
        if (typeof chatMsgLongPressTimer !== "undefined" && chatMsgLongPressTimer) {
          clearTimeout(chatMsgLongPressTimer);
        }
      } catch (e) {}
      chatMsgLongPressTimer = null;
    }

    function onChatBubblePointerDown(msgIndex, event) {
      try {
        if (chatMultiSelectMode) return;
        if (event && event.button != null && event.button !== 0) return;
        clearChatMsgLongPressTimer();
        chatMsgLongPressTimer = setTimeout(function() {
          chatMsgLongPressTimer = null;
          try { openChatMsgActionSheet(msgIndex); } catch (e2) {
            console.error("openChatMsgActionSheet error", e2);
          }
        }, 600);
      } catch (e) {
        console.error("onChatBubblePointerDown error", e);
      }
    }

    function onChatBubblePointerUp() {
      clearChatMsgLongPressTimer();
    }

    function openChatMsgActionSheet(msgIndex) {
      if (!activeChatCharId) return;
      const bubbles = chatHistories[activeChatCharId] || [];
      if (msgIndex < 0 || msgIndex >= bubbles.length) return;
      chatMsgActionIndex = msgIndex;
      const msg = bubbles[msgIndex];
      const sheet = document.getElementById("chat-msg-action-sheet");
      const preview = document.getElementById("chat-msg-action-preview");
      if (preview) {
        const who = msg.isUser ? ((playerProfile && playerProfile.name) || "我") : (msg.senderName || "对方");
        const text = msg.isImage ? "[图片/表情]" : String(msg.content || "").replace(/\s+/g, " ").trim();
        preview.textContent = who + "：" + (text.length > 40 ? text.slice(0, 40) + "…" : text);
      }
      if (sheet) sheet.classList.remove("hidden");
      if (typeof lucide !== "undefined") {
        try { lucide.createIcons(); } catch (e) {}
      }
    }

    function closeChatMsgActionSheet() {
      const sheet = document.getElementById("chat-msg-action-sheet");
      if (sheet) sheet.classList.add("hidden");
      chatMsgActionIndex = -1;
    }

    function chatMsgActionQuote() {
      if (!activeChatCharId || chatMsgActionIndex < 0) return;
      const bubbles = chatHistories[activeChatCharId] || [];
      const msg = bubbles[chatMsgActionIndex];
      if (!msg) return;
      chatQuoteMessage = {
        index: chatMsgActionIndex,
        senderName: msg.isUser ? ((playerProfile && playerProfile.name) || "我") : (msg.senderName || "对方"),
        content: msg.isImage ? "[图片/表情]" : String(msg.content || ""),
        isImage: !!msg.isImage
      };
      const bar = document.getElementById("chat-quote-bar");
      const nameEl = document.getElementById("chat-quote-name");
      const textEl = document.getElementById("chat-quote-text");
      if (nameEl) nameEl.textContent = "引用 " + chatQuoteMessage.senderName;
      if (textEl) textEl.textContent = chatQuoteMessage.content;
      if (bar) bar.classList.remove("hidden");
      closeChatMsgActionSheet();
      const input = document.getElementById("chat-input-field");
      if (input) input.focus();
      if (typeof lucide !== "undefined") {
        try { lucide.createIcons(); } catch (e) {}
      }
    }

    function clearChatQuote() {
      chatQuoteMessage = null;
      const bar = document.getElementById("chat-quote-bar");
      if (bar) bar.classList.add("hidden");
    }

    function chatMsgActionEdit() {
      if (!activeChatCharId || chatMsgActionIndex < 0) return;
      const bubbles = chatHistories[activeChatCharId] || [];
      const msg = bubbles[chatMsgActionIndex];
      if (!msg) return;
      if (msg.isImage) {
        closeChatMsgActionSheet();
        showIosToast("图片消息暂不支持编辑", "alert-circle");
        return;
      }
      const idx = chatMsgActionIndex;
      closeChatMsgActionSheet();
      const modalBody = document.getElementById("ios-modal-body");
      const overlay = document.getElementById("ios-modal");
      if (!modalBody || !overlay) return;
      modalBody.innerHTML = `
        <h3 class="font-extrabold text-sm text-slate-800 text-center mb-2">编辑消息</h3>
        <textarea id="chat-edit-msg-input" rows="4" class="w-full bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-2 outline-none focus:border-[#12b7f5] text-[11px] resize-none leading-relaxed">${escapeHtmlAttr(msg.content || "")}</textarea>
        <div class="flex gap-2 mt-3">
          <button type="button" onclick="closeIosModal()" class="flex-1 py-2.5 bg-slate-100 text-slate-600 font-bold rounded-xl text-[11px]">取消</button>
          <button type="button" onclick="saveEditedChatMessage(${idx})" class="flex-1 py-2.5 bg-[#12b7f5] text-white font-bold rounded-xl text-[11px]">保存</button>
        </div>
      `;
      overlay.classList.add("active");
    }

    function saveEditedChatMessage(idx) {
      if (!activeChatCharId) return;
      const el = document.getElementById("chat-edit-msg-input");
      const text = el ? String(el.value || "").trim() : "";
      if (!text) {
        showIosToast("内容不能为空", "alert-circle");
        return;
      }
      const bubbles = chatHistories[activeChatCharId] || [];
      if (idx < 0 || idx >= bubbles.length) {
        closeIosModal();
        return;
      }
      bubbles[idx].content = text;
      bubbles[idx].edited = true;
      saveState();
      closeIosModal();
      renderChatBubbles();
      showIosToast("消息已更新", "check-circle");
    }

    function chatMsgActionDelete() {
      if (!activeChatCharId || chatMsgActionIndex < 0) return;
      const idx = chatMsgActionIndex;
      closeChatMsgActionSheet();
      const bubbles = chatHistories[activeChatCharId] || [];
      if (idx < 0 || idx >= bubbles.length) return;
      bubbles.splice(idx, 1);
      // 引用索引失效则清除
      if (chatQuoteMessage && chatQuoteMessage.index === idx) clearChatQuote();
      saveState();
      renderChatBubbles();
      showIosToast("消息已删除", "check-circle");
    }

    function chatMsgActionMultiSelect() {
      const seed = chatMsgActionIndex;
      closeChatMsgActionSheet();
      enterChatMultiSelect(seed);
    }

    function enterChatMultiSelect(seedIndex) {
      chatMultiSelectMode = true;
      chatMultiSelected = new Set();
      if (typeof seedIndex === "number" && seedIndex >= 0) {
        chatMultiSelected.add(seedIndex);
      }
      const multiBar = document.getElementById("chat-multi-bar");
      const inputRow = document.getElementById("chat-input-row");
      const quoteBar = document.getElementById("chat-quote-bar");
      if (multiBar) multiBar.classList.remove("hidden");
      if (inputRow) inputRow.classList.add("hidden");
      if (quoteBar) quoteBar.classList.add("hidden");
      updateChatMultiCount();
      renderChatBubbles();
      if (typeof lucide !== "undefined") {
        try { lucide.createIcons(); } catch (e) {}
      }
    }

    function exitChatMultiSelect() {
      chatMultiSelectMode = false;
      chatMultiSelected = new Set();
      const multiBar = document.getElementById("chat-multi-bar");
      const inputRow = document.getElementById("chat-input-row");
      if (multiBar) multiBar.classList.add("hidden");
      if (inputRow) inputRow.classList.remove("hidden");
      // 恢复引用条（若仍有引用）
      if (chatQuoteMessage) {
        const quoteBar = document.getElementById("chat-quote-bar");
        if (quoteBar) quoteBar.classList.remove("hidden");
      }
      renderChatBubbles();
    }

    function toggleChatMultiSelect(idx, event) {
      if (event) {
        try { event.stopPropagation(); } catch (e) {}
      }
      if (!chatMultiSelectMode) return;
      if (chatMultiSelected.has(idx)) chatMultiSelected.delete(idx);
      else chatMultiSelected.add(idx);
      updateChatMultiCount();
      // 局部刷新勾选样式
      const el = document.querySelector('[data-msg-index="' + idx + '"] .chat-multi-check');
      if (el) {
        el.classList.toggle("bg-[#12b7f5]", chatMultiSelected.has(idx));
        el.classList.toggle("border-[#12b7f5]", chatMultiSelected.has(idx));
        el.classList.toggle("border-slate-300", !chatMultiSelected.has(idx));
        el.innerHTML = chatMultiSelected.has(idx)
          ? '<i data-lucide="check" class="w-2.5 h-2.5 text-white"></i>'
          : "";
        if (typeof lucide !== "undefined") {
          try { lucide.createIcons(); } catch (e) {}
        }
      }
    }

    function updateChatMultiCount() {
      const el = document.getElementById("chat-multi-count");
      if (el) el.textContent = "已选 " + chatMultiSelected.size + " 条";
    }

    function batchDeleteSelectedMessages() {
      if (!activeChatCharId || !chatMultiSelected.size) {
        showIosToast("请先勾选消息", "alert-circle");
        return;
      }
      const indices = Array.from(chatMultiSelected).sort(function(a, b) { return b - a; });
      const bubbles = chatHistories[activeChatCharId] || [];
      indices.forEach(function(i) {
        if (i >= 0 && i < bubbles.length) bubbles.splice(i, 1);
      });
      if (chatQuoteMessage && chatMultiSelected.has(chatQuoteMessage.index)) clearChatQuote();
      saveState();
      exitChatMultiSelect();
      showIosToast("已删除 " + indices.length + " 条消息", "check-circle");
    }

    function batchForwardSelectedMessages() {
      if (!activeChatCharId || !chatMultiSelected.size) {
        showIosToast("请先勾选消息", "alert-circle");
        return;
      }
      // 基础 UI：先提示数量，完整转发目标选择后续再做
      showIosToast("已选 " + chatMultiSelected.size + " 条，合并转发开发中", "info");
    }

    function renderChatBubbles() {
      try {
        const scroll = document.getElementById("chat-bubbles-scroll");
        if (!scroll || !activeChatCharId) return;

        if (!(typeof chatMultiSelected !== "undefined" && chatMultiSelected instanceof Set)) {
          chatMultiSelected = new Set();
        }
        if (typeof chatMultiSelectMode !== "boolean") chatMultiSelectMode = false;

        const prevScroll = scroll.scrollTop || 0;
        const nearBottom = (scroll.scrollHeight - scroll.scrollTop - scroll.clientHeight) < 40;
        const companion = (typeof getCharDisplay === "function" ? getCharDisplay(activeChatCharId) : null) || {
          id: activeChatCharId, name: "好友", avatar: ""
        };
        const companionAvatar = (typeof getCharAvatar === "function" ? getCharAvatar(activeChatCharId) : "") || companion.avatar || "";
        const profile = (typeof playerProfile === "object" && playerProfile) ? playerProfile : { name: "我", avatar: "" };

        if (!chatHistories || typeof chatHistories !== "object") chatHistories = {};
        let bubbles = chatHistories[activeChatCharId];
        if (!Array.isArray(bubbles)) {
          bubbles = [];
          chatHistories[activeChatCharId] = bubbles;
        }

        for (let i = 0; i < bubbles.length; i++) {
          if (!bubbles[i] || typeof bubbles[i] !== "object") {
            bubbles[i] = { content: "", isUser: false, senderName: "系统", timestamp: "" };
          }
          if (!bubbles[i].id) bubbles[i].id = "msg_" + activeChatCharId + "_" + i;
          if (bubbles[i].content == null) bubbles[i].content = "";
        }

        const esc = (typeof escapeHtmlAttr === "function")
          ? escapeHtmlAttr
          : function(s) { return String(s == null ? "" : s).replace(/&/g,"&amp;").replace(/"/g,"&quot;").replace(/</g,"&lt;").replace(/>/g,"&gt;"); };

        const htmlArr = [];
        bubbles.forEach(function(msg, idx) {
          try {
            if (!msg) return;
            const isUser = !!msg.isUser;
            const avatar = isUser ? (profile.avatar || "") : (msg.senderAvatar || companionAvatar || "");
            const name = isUser ? (profile.name || "我") : (msg.senderName || companion.name || "好友");

            let bodyHtml = "";
            if (msg.quote && typeof msg.quote === "object") {
              bodyHtml += '<div class="mb-1 pl-1.5 border-l-2 ' + (isUser ? "border-white/50" : "border-[#12b7f5]/40") + ' opacity-90">' +
                '<p class="text-[7px] font-bold ' + (isUser ? "text-white/80" : "text-[#12b7f5]") + ' truncate">' + esc(msg.quote.senderName || "引用") + "</p>" +
                '<p class="text-[8px] ' + (isUser ? "text-white/70" : "text-slate-400") + ' truncate">' + esc(msg.quote.content || "") + "</p>" +
                "</div>";
            }
            if (msg.isImage) {
              bodyHtml += '<img src="' + esc(msg.content) + '" class="max-w-[120px] max-h-[120px] rounded-lg object-cover" alt="表情">';
            } else {
              bodyHtml += esc(msg.content || "").replace(/\n/g, "<br>");
            }
            if (msg.edited) {
              bodyHtml += '<span class="text-[7px] opacity-60 ml-1">已编辑</span>';
            }

            const multiOn = !!chatMultiSelectMode;
            const selected = multiOn && chatMultiSelected.has(idx);
            const checkHtml = multiOn
              ? ('<button type="button" onclick="toggleChatMultiSelect(' + idx + ', event)" class="chat-multi-check w-4 h-4 rounded-full border-2 shrink-0 flex items-center justify-center self-center ' +
                (selected ? "bg-[#12b7f5] border-[#12b7f5]" : "border-slate-300 bg-white/80") + '">' +
                (selected ? '<i data-lucide="check" class="w-2.5 h-2.5 text-white"></i>' : "") +
                "</button>")
              : "";

            const clickAttr = multiOn ? ('onclick="toggleChatMultiSelect(' + idx + ', event)"') : "";
            const bubbleHtml =
              '<div data-msg-index="' + idx + '" class="flex items-start gap-1.5 ' + (isUser ? "flex-row-reverse" : "") +
              " max-w-full " + (isUser ? "ml-auto" : "mr-auto") + ' w-full select-none" ' +
              'onpointerdown="try{onChatBubblePointerDown(' + idx + ', event)}catch(e){}" ' +
              'onpointerup="try{onChatBubblePointerUp()}catch(e){}" ' +
              'onpointerleave="try{onChatBubblePointerUp()}catch(e){}" ' +
              'onpointercancel="try{onChatBubblePointerUp()}catch(e){}" ' +
              'oncontextmenu="event.preventDefault(); try{openChatMsgActionSheet(' + idx + ')}catch(e){}; return false;" ' +
              clickAttr + ">" +
              checkHtml +
              '<div class="flex items-start gap-2 ' + (isUser ? "flex-row-reverse" : "") +
              ' max-w-[82%] min-w-0 ' + (isUser ? "ml-auto" : "") + '">' +
              '<img src="' + esc(avatar) + '" class="w-7 h-7 rounded-full border border-slate-200/50 object-cover shrink-0 pointer-events-none" onerror="this.style.opacity=0.3">' +
              '<div class="min-w-0 max-w-full space-y-0.5">' +
              '<span class="text-[7px] text-slate-500 block ' + (isUser ? "text-right" : "") + ' truncate">' + esc(name) + "</span>" +
              '<div class="chat-msg-bubble ' + (isUser ? "chat-msg-bubble--user " : "chat-msg-bubble--npc ") + (isUser
                ? "bg-[#12b7f5] text-white rounded-2xl rounded-tr-none"
                : "bg-white text-slate-800 rounded-2xl rounded-tl-none") +
              ' px-2.5 py-2 text-[10px] leading-relaxed shadow-sm break-words font-medium overflow-hidden">' +
              bodyHtml +
              "</div></div></div></div>";

            htmlArr.push(bubbleHtml);
          } catch (msgErr) {
            console.error("render single bubble error", idx, msgErr);
          }
        });
        scroll.innerHTML = htmlArr.join("");

        try {
          if (nearBottom) scroll.scrollTop = scroll.scrollHeight;
          else scroll.scrollTop = prevScroll;
        } catch (eScroll) {}
        try {
          if (typeof lucide !== "undefined") lucide.createIcons();
        } catch (eIcon) {}
      } catch (e) {
        console.error("renderChatBubbles fatal", e);
        const scroll = document.getElementById("chat-bubbles-scroll");
        if (scroll) {
          scroll.innerHTML = '<div class="text-center text-[10px] text-slate-400 py-6">消息加载失败</div>';
        }
      }
    }
    // 发送文字：完全交给酒馆父窗口（不在本地 push 聊天记录 / 不本地刷新气泡）
    // 酒馆生成完毕后通过 LUMU_SYNC_DATA 回推并刷新界面

    function sendChatMessageOnly() {
      const input = document.getElementById("chat-input-field");
      const text = (input && input.value || "").trim();
      if (!text) return;

      // 向父窗口（酒馆）发送斜杠命令，让酒馆大模型处理回复
      try {
        window.parent.postMessage({ type: "LUMU_SLASH_COMMAND", command: "/send " + text }, "*");
      } catch (e) {
        console.error("[qq] LUMU_SLASH_COMMAND postMessage failed", e);
      }

      input.value = "";
      // 注意：这里不要在本地更新 UI，等待酒馆通过 LUMU_SYNC_DATA 推送回来自动刷新
    }

    function sendEmojiMessage(url) {
      if (!url) return;
      // 表情同样交给酒馆处理，本地不写 chatHistories
      try {
        window.parent.postMessage({ type: "LUMU_SLASH_COMMAND", command: "/send " + url }, "*");
      } catch (e) {
        console.error("[qq] emoji LUMU_SLASH_COMMAND failed", e);
      }
    }

    // 已屏蔽：手机内部 AI/模拟回复改由酒馆接管
    // 保留函数名以兼容 index.html 中的 onclick="requestAiReply()"

    async function requestAiReply() {
      // no-op：所有 AI 回复由父窗口酒馆大模型接管
      return;
    }

    // 兼容旧调用名

    async function sendChatMessage() {
      sendChatMessageOnly();
    }

    function handleChatInputKeyDown(e) {
      if (e.key === "Enter") {
        sendChatMessageOnly();
      }
    }

    var emojiDeleteMode = false;
    var emojiSelectedSet = new Set();
    var emojiLongPressTimer = null;
    var emojiLongPressFired = false;

    function toggleEmojiPanel() {
      const panel = document.getElementById("emoji-panel");
      if (!panel) return;
      panel.classList.toggle("hidden");
      if (!panel.classList.contains("hidden")) {
        exitEmojiDeleteMode(false);
        renderEmojiGrid();
      } else {
        exitEmojiDeleteMode(false);
      }
      if (typeof lucide !== "undefined") lucide.createIcons();
    }

    function updateEmojiDeleteUi() {
      const title = document.getElementById("emoji-panel-title");
      const actionBtn = document.getElementById("emoji-delete-action-btn");
      const cancelBtn = document.getElementById("emoji-delete-cancel-btn");
      const toggleBtn = document.getElementById("emoji-delete-toggle-btn");
      const n = emojiSelectedSet.size;
      if (title) {
        title.textContent = emojiDeleteMode
          ? (n > 0 ? `已选 ${n} 个` : "多选删除")
          : "表情包";
      }
      if (actionBtn) {
        actionBtn.classList.toggle("hidden", !emojiDeleteMode || n === 0);
        actionBtn.textContent = n > 0 ? `删除(${n})` : "删除";
      }
      if (cancelBtn) cancelBtn.classList.toggle("hidden", !emojiDeleteMode);
      if (toggleBtn) {
        toggleBtn.classList.toggle("text-rose-500", emojiDeleteMode);
        toggleBtn.classList.toggle("bg-rose-50", emojiDeleteMode);
      }
    }

    function toggleEmojiDeleteMode() {
      if (emojiDeleteMode) {
        exitEmojiDeleteMode();
        return;
      }
      emojiDeleteMode = true;
      emojiSelectedSet = new Set();
      updateEmojiDeleteUi();
      renderEmojiGrid();
      if (typeof lucide !== "undefined") lucide.createIcons();
      showIosToast("点选表情，可多选后删除", "info");
    }

    function exitEmojiDeleteMode(rerender = true) {
      emojiDeleteMode = false;
      emojiSelectedSet = new Set();
      clearTimeout(emojiLongPressTimer);
      emojiLongPressTimer = null;
      emojiLongPressFired = false;
      updateEmojiDeleteUi();
      if (rerender) {
        renderEmojiGrid();
        if (typeof lucide !== "undefined") lucide.createIcons();
      }
    }

    function toggleEmojiSelect(idx) {
      if (!emojiDeleteMode) return;
      if (emojiSelectedSet.has(idx)) emojiSelectedSet.delete(idx);
      else emojiSelectedSet.add(idx);
      updateEmojiDeleteUi();
      renderEmojiGrid();
      if (typeof lucide !== "undefined") lucide.createIcons();
    }

    function onEmojiItemClick(idx) {
      if (emojiLongPressFired) {
        emojiLongPressFired = false;
        return;
      }
      if (emojiDeleteMode) {
        toggleEmojiSelect(idx);
        return;
      }
      const em = customEmojis[idx];
      if (em && em.url) sendEmojiMessage(em.url);
    }

    function onEmojiPressStart(idx, e) {
      if (e && e.type === "mousedown" && e.button !== 0) return;
      emojiLongPressFired = false;
      clearTimeout(emojiLongPressTimer);
      emojiLongPressTimer = setTimeout(() => {
        emojiLongPressFired = true;
        if (!emojiDeleteMode) {
          emojiDeleteMode = true;
          emojiSelectedSet = new Set();
        }
        emojiSelectedSet.add(idx);
        updateEmojiDeleteUi();
        renderEmojiGrid();
        if (typeof lucide !== "undefined") lucide.createIcons();
        showIosToast("已进入多选删除", "info");
      }, 480);
    }

    function onEmojiPressEnd() {
      clearTimeout(emojiLongPressTimer);
      emojiLongPressTimer = null;
    }

    function confirmEmojiDelete() {
      if (!emojiDeleteMode || emojiSelectedSet.size === 0) {
        showIosToast("请先选择要删除的表情", "info");
        return;
      }
      const count = emojiSelectedSet.size;
      const modalBody = document.getElementById("ios-modal-body");
      if (!modalBody) return;
      modalBody.innerHTML = `
        <h3 class="font-extrabold text-sm text-slate-800 text-center mb-2">删除表情</h3>
        <p class="text-[10px] text-slate-500 text-center mb-3">确定删除选中的 ${count} 个表情包？</p>
        <div class="flex gap-2">
          <button type="button" onclick="closeIosModal()" class="flex-1 py-2 bg-slate-100 text-slate-600 font-bold rounded-xl">取消</button>
          <button type="button" onclick="executeEmojiDelete()" class="flex-1 py-2 bg-rose-500 text-white font-bold rounded-xl">删除</button>
        </div>
      `;
      const overlay = document.getElementById("ios-modal");
      if (overlay) overlay.classList.add("active");
    }

    function executeEmojiDelete() {
      const idxs = Array.from(emojiSelectedSet).sort((a, b) => b - a);
      idxs.forEach(i => {
        if (i >= 0 && i < customEmojis.length) customEmojis.splice(i, 1);
      });
      saveState();
      closeIosModal();
      const left = idxs.length;
      exitEmojiDeleteMode();
      showIosToast(`已删除 ${left} 个表情`, "check-circle");
    }

    function renderEmojiGrid() {
      const grid = document.getElementById("emoji-grid");
      if (!grid) return;
      updateEmojiDeleteUi();
      if (!customEmojis.length) {
        grid.innerHTML = '<div class="col-span-5 text-[8px] text-slate-400 text-center py-3">暂无表情，点上传图标添加</div>';
        return;
      }
      grid.innerHTML = customEmojis.map((em, idx) => {
        const title = String(em.name || "").replace(/"/g, "&quot;");
        const selected = emojiSelectedSet.has(idx);
        const ring = emojiDeleteMode
          ? (selected ? "ring-2 ring-rose-500 border-rose-400" : "ring-1 ring-slate-200 border-slate-100")
          : "border-slate-100";
        return `
        <button type="button"
          data-emoji-idx="${idx}"
          onclick="onEmojiItemClick(${idx})"
          onmousedown="onEmojiPressStart(${idx}, event)"
          onmouseup="onEmojiPressEnd()"
          onmouseleave="onEmojiPressEnd()"
          ontouchstart="onEmojiPressStart(${idx}, event)"
          ontouchend="onEmojiPressEnd()"
          ontouchcancel="onEmojiPressEnd()"
          class="relative aspect-square rounded-lg overflow-hidden border bg-slate-50 active:scale-95 select-none ${ring}"
          title="${title}">
          <img src="${em.url}" class="w-full h-full object-cover pointer-events-none" alt="" draggable="false">
          ${emojiDeleteMode ? `
            <span class="absolute top-0.5 right-0.5 w-3.5 h-3.5 rounded-full border flex items-center justify-center ${selected ? "bg-rose-500 border-rose-500 text-white" : "bg-white/90 border-slate-300 text-transparent"}">
              <i data-lucide="check" class="w-2.5 h-2.5"></i>
            </span>` : ""}
        </button>`;
      }).join("");
      if (typeof lucide !== "undefined") lucide.createIcons();
    }

    /** 上传类功能全部收敛到中间弹窗，不在表情区底部展开第二行 */

    function openEmojiUploadModal() {
      const modalBody = document.getElementById("ios-modal-body");
      if (!modalBody) return;
      modalBody.innerHTML = `
        <h3 class="font-extrabold text-sm text-slate-800 text-center mb-1">添加表情包</h3>
        <p class="text-[8px] text-slate-400 text-center mb-2">本地上传 / 单条链接 / 批量导入</p>
        <div class="flex flex-col gap-2.5 text-[10px]">
          <button type="button" onclick="document.getElementById('emoji-file-upload').click()" class="w-full py-2 rounded-xl border border-dashed border-slate-300 text-slate-600 font-bold flex items-center justify-center gap-1.5 active:bg-slate-50">
            <i data-lucide="image-plus" class="w-3.5 h-3.5"></i>
            从相册上传图片
          </button>
          <div class="flex flex-col gap-1">
            <label class="font-bold text-slate-600">表情链接 URL</label>
            <div class="flex gap-1.5">
              <input type="text" id="modal-emoji-url" placeholder="https://..." class="flex-1 min-w-0 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 outline-none text-[10px]">
              <button type="button" onclick="addEmojiFromModalUrl()" class="shrink-0 px-2.5 bg-[#12b7f5] text-white font-bold rounded-lg">添加</button>
            </div>
          </div>
          <div class="flex flex-col gap-1">
            <label class="font-bold text-slate-600">批量导入（一行一个）</label>
            <textarea id="modal-emoji-batch" rows="3" placeholder="捅捅你 ( 就喜欢逗你玩 ) .gif: &#96;https://...&#96;" class="w-full text-[9px] bg-slate-50 border border-slate-200 rounded-lg p-2 outline-none resize-none"></textarea>
            <button type="button" onclick="importEmojiBatchFromModal()" class="w-full py-1.5 bg-slate-800 text-white text-[9px] font-bold rounded-lg">导入列表</button>
          </div>
          <button type="button" onclick="closeIosModal()" class="w-full py-2 bg-slate-100 text-slate-600 font-bold rounded-xl mt-0.5">关闭</button>
        </div>
      `;
      const overlay = document.getElementById("ios-modal");
      if (overlay) overlay.classList.add("active");
      if (typeof lucide !== "undefined") lucide.createIcons();
    }

    function addEmojiFromModalUrl() {
      const input = document.getElementById("modal-emoji-url");
      const url = (input && input.value || "").trim();
      if (!url) {
        showIosToast("请填写表情链接", "info");
        return;
      }
      customEmojis.push({ name: "表情", url });
      if (input) input.value = "";
      saveState();
      renderEmojiGrid();
      showIosToast("表情已添加", "check-circle");
    }

    function addEmojiFromUrl() {
      addEmojiFromModalUrl();
    }

    function handleEmojiFileUpload(e) {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        customEmojis.push({ name: file.name || "表情", url: reader.result });
        saveState();
        renderEmojiGrid();
        showIosToast("表情已上传", "check-circle");
        if (e.target) e.target.value = "";
      };
      reader.readAsDataURL(file);
    }

    function parseEmojiBatchLines(raw) {
      let added = 0;
      String(raw || "").split(/\r?\n/).forEach(line => {
        line = line.trim();
        if (!line) return;
        let name = "表情";
        let url = "";
        const m1 = line.match(/^(.+?)\s*:\s*`([^`]+)`\s*$/);
        const m2 = line.match(/^(.+?)\s*:\s*(https?:\/\/\S+)\s*$/);
        const m3 = line.match(/^(https?:\/\/\S+)\s*$/);
        const m4 = line.match(/`([^`]+)`/);
        if (m1) { name = m1[1].trim(); url = m1[2].trim(); }
        else if (m2) { name = m2[1].trim(); url = m2[2].trim(); }
        else if (m3) { url = m3[1].trim(); }
        else if (m4) { url = m4[1].trim(); name = line.split(":")[0].trim() || "表情"; }
        if (url) {
          customEmojis.push({ name, url });
          added++;
        }
      });
      return added;
    }

    function importEmojiBatchFromModal() {
      const ta = document.getElementById("modal-emoji-batch");
      const raw = (ta && ta.value || "").trim();
      if (!raw) {
        showIosToast("请粘贴表情列表", "info");
        return;
      }
      const added = parseEmojiBatchLines(raw);
      if (ta) ta.value = "";
      saveState();
      renderEmojiGrid();
      showIosToast(added ? `已导入 ${added} 个表情` : "未识别到有效链接", added ? "check-circle" : "info");
    }

    function importEmojiBatch() {
      importEmojiBatchFromModal();
    }

    // APP: WEIBO FEED

    function forceCloseIosModal() {
      try {
        if (typeof closeIosModal === "function") {
          closeIosModal();
          return;
        }
      } catch (e0) {}
      try {
        var overlay = document.getElementById("ios-modal");
        if (!overlay) return;
        overlay.classList.remove("active");
        overlay.style.display = "none";
        overlay.style.opacity = "0";
        overlay.style.pointerEvents = "none";
      } catch (e1) {
        console.error("forceCloseIosModal", e1);
      }
    }

    function openQqAddMenu() {
      try {
        const modalBody = document.getElementById("ios-modal-body");
        const overlay = document.getElementById("ios-modal");
        if (!modalBody || !overlay) {
          console.warn("[qq] openQqAddMenu: ios-modal missing");
          return;
        }
        modalBody.innerHTML = `
          <h3 class="font-extrabold text-sm text-slate-800 text-center mb-3">添加</h3>
          <div class="flex flex-col gap-2">
            <button type="button" onclick="openQqAddFriendForm()" class="w-full py-2.5 bg-[#12b7f5] text-white font-bold rounded-xl text-[11px] active:opacity-90 flex items-center justify-center gap-1.5 shadow-sm">
              <i data-lucide="user-plus" class="w-3.5 h-3.5"></i> 添加好友 (NPC)
            </button>
            <button type="button" onclick="onQqCreateGroupClick()" class="w-full py-2.5 bg-slate-800 text-white font-bold rounded-xl text-[11px] active:opacity-90 flex items-center justify-center gap-1.5 shadow-sm">
              <i data-lucide="users" class="w-3.5 h-3.5"></i> 创建群聊
            </button>
            <button type="button" id="qq-add-menu-cancel" class="w-full py-2 bg-slate-100 text-slate-600 font-bold rounded-xl text-[11px] active:bg-slate-200 mt-1">
              取消
            </button>
          </div>
        `;
        overlay.classList.add("active");
        try {
          overlay.style.display = "flex";
          overlay.style.opacity = "1";
          overlay.style.pointerEvents = "auto";
          overlay.style.zIndex = "10050";
        } catch (eShow) {}
        // 显式绑定取消 + 遮罩关闭，防止 onclick 作用域丢失导致死锁
        try {
          var cancelBtn = document.getElementById("qq-add-menu-cancel");
          if (cancelBtn) {
            cancelBtn.onclick = function (e) {
              try { if (e) { e.preventDefault(); e.stopPropagation(); } } catch (eC) {}
              forceCloseIosModal();
            };
          }
          if (!overlay._qqAddBackdropBound) {
            overlay._qqAddBackdropBound = true;
            overlay.addEventListener("click", function (e) {
              try {
                if (e.target === overlay) forceCloseIosModal();
              } catch (eB) {}
            }, false);
          }
          var content = overlay.querySelector(".ios-modal-content");
          if (content && !content._qqStopBound) {
            content._qqStopBound = true;
            content.addEventListener("click", function (e) {
              try { e.stopPropagation(); } catch (eS) {}
            }, false);
          }
        } catch (eBind) {
          console.error("openQqAddMenu bind close", eBind);
        }
        if (typeof lucide !== "undefined") {
          try { lucide.createIcons(); } catch (e) {}
        }
      } catch (err) {
        console.error("openQqAddMenu", err);
      }
    }

    /**
     * 严格三按钮独立绑定（class 隔离，禁止模糊代理）
     * .btn-qq-add-friend  → 加好友/群聊
     * .btn-qq-voice-call  → 语音/视频菜单
     * .btn-qq-chat-setting → 聊天设置侧栏
     */
    function bindQqHeaderButtonsStrict() {
      try {
        // 1) 首页加号 —— 仅 .btn-qq-add-friend
        var addBtn = document.querySelector("#qq-home-header .btn-qq-add-friend") ||
          document.querySelector(".btn-qq-add-friend");
        if (addBtn && !addBtn._qqStrictBound) {
          addBtn._qqStrictBound = true;
          // 清掉可能残留的内联 onclick，避免串线
          try { addBtn.onclick = null; addBtn.removeAttribute("onclick"); } catch (e0) {}
          addBtn.addEventListener("click", function (e) {
            try {
              if (e) { e.preventDefault(); e.stopPropagation(); }
            } catch (e1) {}
            // 聊天室打开时绝不响应
            var room = document.getElementById("qq-chat-room");
            if (room && !room.classList.contains("hidden")) return;
            openQqAddMenu();
          }, false);
        }

        // 2) 聊天室通话 —— 仅 #qq-chat-header 内 .btn-qq-voice-call
        var callBtn = document.querySelector("#qq-chat-header .btn-qq-voice-call") ||
          document.querySelector(".btn-qq-voice-call");
        if (callBtn && !callBtn._qqStrictBound) {
          callBtn._qqStrictBound = true;
          try { callBtn.onclick = null; callBtn.removeAttribute("onclick"); } catch (e2) {}
          callBtn.addEventListener("click", function (e) {
            try {
              if (e) { e.preventDefault(); e.stopPropagation(); }
            } catch (e3) {}
            toggleChatCallMenu(e);
          }, false);
        }

        // 3) 聊天室设置 —— 仅 #qq-chat-header 内 .btn-qq-chat-setting
        var setBtn = document.querySelector("#qq-chat-header .btn-qq-chat-setting") ||
          document.querySelector(".btn-qq-chat-setting");
        if (setBtn && !setBtn._qqStrictBound) {
          setBtn._qqStrictBound = true;
          try { setBtn.onclick = null; setBtn.removeAttribute("onclick"); } catch (e4) {}
          setBtn.addEventListener("click", function (e) {
            try {
              if (e) { e.preventDefault(); e.stopPropagation(); }
            } catch (e5) {}
            openChatSidePanel();
          }, false);
        }
      } catch (err) {
        console.error("bindQqHeaderButtonsStrict", err);
      }
    }

    // 兼容旧名：全部转发到严格绑定
    function bindQqAddMenuButton() {
      bindQqHeaderButtonsStrict();
    }
    function bindQqChatHeaderButtons() {
      bindQqHeaderButtonsStrict();
    }

    function onQqCreateGroupClick() {
      openQqCreateGroupForm();
    }

    function openQqCreateGroupForm() {
      const modalBody = document.getElementById("ios-modal-body");
      const overlay = document.getElementById("ios-modal");
      if (!modalBody || !overlay) return;

      const friends = getAllQqCharacters();
      const playerName = (playerProfile && playerProfile.name) ? playerProfile.name : "我";
      const ownerOptions = [
        `<option value="me" selected>我（${escapeHtmlAttr(playerName)}）</option>`
      ].concat(friends.map(f =>
        `<option value="${escapeHtmlAttr(f.id)}">${escapeHtmlAttr(f.name)}</option>`
      )).join("");

      const memberChecks = friends.length
        ? friends.map(f => `
            <label class="flex items-center gap-2 px-2 py-1.5 rounded-xl bg-slate-50 border border-slate-100 active:bg-sky-50 cursor-pointer">
              <input type="checkbox" class="qq-group-member-cb w-3.5 h-3.5 accent-[#12b7f5] shrink-0" value="${escapeHtmlAttr(f.id)}">
              <img src="${escapeHtmlAttr(f.avatar || "")}" class="w-6 h-6 rounded-full object-cover bg-slate-200 shrink-0" onerror="this.style.display='none'">
              <span class="font-bold text-[10px] text-slate-700 truncate">${escapeHtmlAttr(f.name)}</span>
            </label>
          `).join("")
        : `<p class="text-[9px] text-slate-400 text-center py-2">暂无好友，请先添加 NPC</p>`;

      modalBody.innerHTML = `
        <h3 class="font-extrabold text-sm text-slate-800 text-center mb-1">创建群聊</h3>
        <p class="text-[8px] text-slate-400 text-center mb-3">设置群名、群主与成员</p>
        <div class="form-group flex flex-col gap-2.5 text-[10px] text-slate-600 no-scrollbar pr-0.5" style="max-height:70%;overflow-y:auto;border-radius:12px;">
          <div class="flex flex-col gap-1">
            <label class="font-bold text-slate-700">群聊名称</label>
            <input type="text" id="qq-group-name" placeholder="例如：摸鱼小分队" maxlength="30" class="w-full bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-2 outline-none focus:border-[#12b7f5] text-[11px]">
          </div>
          <div class="flex flex-col gap-1">
            <label class="font-bold text-slate-700">群主选择</label>
            <select id="qq-group-owner" class="w-full bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-2 outline-none focus:border-[#12b7f5] text-[11px]">
              ${ownerOptions}
            </select>
          </div>
          <div class="flex flex-col gap-1">
            <label class="font-bold text-slate-700">群成员选择</label>
            <div id="qq-group-members-list" class="flex flex-col gap-1 max-h-32 overflow-y-auto no-scrollbar border border-slate-100 rounded-xl p-1.5 bg-white">
              ${memberChecks}
            </div>
          </div>
        </div>
        <div class="flex gap-2 mt-3">
          <button type="button" onclick="closeIosModal()" class="flex-1 py-2.5 bg-slate-100 text-slate-600 font-bold rounded-xl text-[11px] active:bg-slate-200">取消</button>
          <button type="button" onclick="saveQqGroupFromForm()" class="flex-1 py-2.5 bg-slate-800 text-white font-bold rounded-xl text-[11px] active:opacity-90 shadow-sm">保存</button>
        </div>
      `;
      overlay.classList.add("active");
      if (typeof lucide !== "undefined") {
        try { lucide.createIcons(); } catch (e) {}
      }
    }

    function saveQqGroupFromForm() {
      const nameEl = document.getElementById("qq-group-name");
      const ownerEl = document.getElementById("qq-group-owner");
      const name = nameEl ? String(nameEl.value || "").trim() : "";
      const ownerId = ownerEl ? String(ownerEl.value || "me") : "me";

      if (!name) {
        showIosToast("请填写群聊名称", "alert-circle");
        return;
      }

      const checked = Array.from(document.querySelectorAll(".qq-group-member-cb:checked"))
        .map(el => String(el.value || ""))
        .filter(Boolean);

      // 群主必须在成员中；玩家自己默认进群
      const memberSet = new Set(checked);
      memberSet.add("me");
      if (ownerId && ownerId !== "me") memberSet.add(ownerId);
      const memberIds = Array.from(memberSet);

      if (memberIds.length < 2) {
        showIosToast("请至少勾选 1 位群成员", "alert-circle");
        return;
      }

      const id = "group_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 7);
      const avatar = getDefaultGroupAvatar();
      const group = {
        id: id,
        name: name,
        type: "group",
        isGroup: true,
        ownerId: ownerId,
        memberIds: memberIds,
        avatar: avatar,
        createdAt: new Date().toISOString()
      };

      if (!Array.isArray(qqGroupsList)) qqGroupsList = [];
      qqGroupsList.unshift(group);

      if (!chatHistories[id]) {
        chatHistories[id] = [{
          senderId: "system",
          senderName: "系统",
          senderAvatar: avatar,
          content: "群聊「" + name + "」已创建，欢迎大家～",
          timestamp: "刚刚",
          isUser: false,
          isSystem: true
        }];
      }
      if (!chatRoomMeta[id]) {
        chatRoomMeta[id] = { avatar: avatar };
      }

      saveState();
      closeIosModal();
      // 切到消息页展示新群
      if (typeof switchQqTab === "function") {
        try { switchQqTab("messages"); } catch (e) { renderQq(); }
      } else {
        renderQq();
      }
      showIosToast("群聊已创建：" + name, "check-circle");
    }

    function openQqAddFriendForm() {
      pendingQqFriendAvatar = "";
      const modalBody = document.getElementById("ios-modal-body");
      const overlay = document.getElementById("ios-modal");
      if (!modalBody || !overlay) return;
      modalBody.innerHTML =
        '<div style="display:flex;flex-direction:column;max-height:100%;min-height:0;">' +
          '<h3 class="font-extrabold text-sm text-slate-800 text-center mb-1" style="flex-shrink:0;">新建角色</h3>' +
          '<p class="text-[8px] text-slate-400 text-center mb-2" style="flex-shrink:0;">填写 NPC 资料后保存到好友列表</p>' +
          '<div class="form-group no-scrollbar" style="flex:1 1 auto;min-height:0;max-height:70%;overflow-y:auto;border-radius:12px;padding-right:2px;">' +
            '<div class="flex flex-col gap-2 text-[10px] text-slate-600">' +
              '<div class="flex flex-col items-center gap-1.5">' +
                '<button type="button" onclick="document.getElementById(\'qq-friend-avatar-file\').click()" class="relative w-14 h-14 rounded-full bg-slate-100 border-2 border-dashed border-slate-300 overflow-hidden flex items-center justify-center active:scale-95 transition-transform shadow-inner">' +
                  '<img id="qq-friend-avatar-preview" src="" class="hidden w-full h-full object-cover" alt="avatar">' +
                  '<span id="qq-friend-avatar-placeholder" class="flex flex-col items-center text-slate-400">' +
                    '<i data-lucide="camera" class="w-4 h-4"></i>' +
                    '<span class="text-[7px] mt-0.5 font-bold">上传头像</span>' +
                  '</span>' +
                '</button>' +
                '<input type="file" id="qq-friend-avatar-file" accept="image/*" class="hidden" onchange="handleQqFriendAvatarUpload(event)">' +
              '</div>' +
              '<div class="flex flex-col gap-1">' +
                '<label class="font-bold text-slate-700">角色名称</label>' +
                '<input type="text" id="qq-friend-name" placeholder="例如：小画家" maxlength="24" class="w-full bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 outline-none focus:border-[#12b7f5] text-[11px]">' +
              '</div>' +
              '<div class="flex flex-col gap-1">' +
                '<label class="font-bold text-slate-700">性别</label>' +
                '<div class="flex gap-2">' +
                  '<label class="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer has-[:checked]:border-[#12b7f5] has-[:checked]:bg-sky-50">' +
                    '<input type="radio" name="qq-friend-gender" value="男" class="w-3 h-3 accent-[#12b7f5]" checked>' +
                    '<span class="font-bold text-[10px]">男</span>' +
                  '</label>' +
                  '<label class="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer has-[:checked]:border-[#12b7f5] has-[:checked]:bg-sky-50">' +
                    '<input type="radio" name="qq-friend-gender" value="女" class="w-3 h-3 accent-[#12b7f5]">' +
                    '<span class="font-bold text-[10px]">女</span>' +
                  '</label>' +
                '</div>' +
              '</div>' +
              '<div class="flex flex-col gap-1">' +
                '<label class="font-bold text-slate-700">角色简介 (人设背景)</label>' +
                '<textarea id="qq-friend-bio" rows="2" placeholder="性格、背景、说话风格等…" class="w-full bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 outline-none focus:border-[#12b7f5] text-[10px] resize-none leading-relaxed"></textarea>' +
              '</div>' +
              '<div class="form-group" style="margin-top:8px;">' +
                '<label style="display:block;font-size:12px;font-weight:700;color:#334155;margin-bottom:4px;">所属分组 (选填)</label>' +
                '<input type="text" id="qq-friend-group-category" placeholder="如：同学、纸片人（留空则默认为“我的好友”）" maxlength="20" style="width:100%;padding:8px;border-radius:8px;border:1px solid #ccc;box-sizing:border-box;font-size:12px;outline:none;background:#f8fafc;" />' +
              '</div>' +
            '</div>' +
          '</div>' +
          '<div class="flex gap-2 mt-2" style="flex-shrink:0;">' +
            '<button type="button" onclick="closeIosModal()" class="flex-1 py-2.5 bg-slate-100 text-slate-600 font-bold rounded-xl text-[11px] active:bg-slate-200">取消</button>' +
            '<button type="button" onclick="saveQqFriendFromForm()" class="flex-1 py-2.5 bg-[#12b7f5] text-white font-bold rounded-xl text-[11px] active:opacity-90 shadow-sm">保存添加</button>' +
          '</div>' +
        '</div>';
      overlay.classList.add("active");
      if (typeof lucide !== "undefined") {
        try { lucide.createIcons(); } catch (e) {}
      }
    }

    function handleQqFriendAvatarUpload(event) {
      const file = event && event.target && event.target.files && event.target.files[0];
      if (!file) return;
      if (!String(file.type || "").startsWith("image/")) {
        showIosToast("请选择图片文件", "alert-circle");
        return;
      }
      const reader = new FileReader();
      reader.onload = function() {
        pendingQqFriendAvatar = String(reader.result || "");
        const img = document.getElementById("qq-friend-avatar-preview");
        const ph = document.getElementById("qq-friend-avatar-placeholder");
        if (img) {
          img.src = pendingQqFriendAvatar;
          img.classList.remove("hidden");
        }
        if (ph) ph.classList.add("hidden");
      };
      reader.onerror = function() {
        showIosToast("头像读取失败", "alert-circle");
      };
      reader.readAsDataURL(file);
    }

    function saveQqFriendFromForm() {
      const nameEl = document.getElementById("qq-friend-name");
      const bioEl = document.getElementById("qq-friend-bio");
      const groupEl = document.getElementById("qq-friend-group-category");
      const name = nameEl ? String(nameEl.value || "").trim() : "";
      const bio = bioEl ? String(bioEl.value || "").trim() : "";
      const groupRaw = groupEl ? String(groupEl.value || "").trim() : "";
      const groupCategory = groupRaw || "我的好友";
      const genderInput = document.querySelector('input[name="qq-friend-gender"]:checked');
      const gender = genderInput ? String(genderInput.value || "男") : "男";

      if (!name) {
        showIosToast("请填写角色名称", "alert-circle");
        return;
      }

      const id = "npc_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 7);
      const defaultAvatar = "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80";
      const avatar = (pendingQqFriendAvatar && pendingQqFriendAvatar.startsWith("data:image"))
        ? pendingQqFriendAvatar
        : defaultAvatar;

      const npc = {
        id: id,
        name: name,
        gender: gender,
        avatar: avatar,
        bio: bio || "（暂无简介）",
        prompt: bio
          ? ("你是" + name + "，性别" + gender + "。" + bio + " 请始终以该角色身份与用户对话。")
          : ("你是" + name + "，性别" + gender + "。请始终以该角色身份与用户对话。"),
        isOnline: true,
        isCustom: true,
        groupCategory: groupCategory,
        categoryGroup: groupCategory,
        createdAt: new Date().toISOString()
      };

      if (!Array.isArray(qqFriendsList)) qqFriendsList = [];
      qqFriendsList.push(npc);

      if (!chatHistories[id]) {
        chatHistories[id] = [{
          senderId: id,
          senderName: name,
          senderAvatar: avatar,
          content: "你好，我是" + name + "，很高兴认识你～",
          timestamp: "刚刚",
          isUser: false
        }];
      }
      if (typeof npcAffection === "object" && npcAffection) {
        npcAffection[id] = npcAffection[id] || 0;
      }
      if (!chatRoomMeta[id]) {
        chatRoomMeta[id] = { avatar: avatar };
      } else if (!chatRoomMeta[id].avatar) {
        chatRoomMeta[id].avatar = avatar;
      }

      saveState();
      closeIosModal();
      // 强制刷新列表：push 后必须手动 DOM 更新
      try {
        activeQqTab = "messages";
        activeQqContactSubTab = "friends";
      } catch (eTab) {}
      try {
        if (typeof switchQqTab === "function") switchQqTab("messages");
        else if (typeof renderQq === "function") renderQq();
      } catch (eR) {
        try { renderQq(); } catch (e2) { console.error(e2); }
      }
      // 二次兜底刷新（防止 switch 内部异常吞掉渲染）
      try { setTimeout(function() { try { renderQq(); } catch (e3) {} }, 0); } catch (e4) {}
      showIosToast("已添加好友：" + name, "check-circle");
    }

    // ===== 任务1：统一规范 QQ 全屏容器样式（盖住壁纸） =====
    (function ensureQqViewShell() {
      function apply() {
        var el = document.getElementById("view-qq");
        if (!el) return;
        try {
          el.style.position = "absolute";
          el.style.top = "0";
          el.style.left = "0";
          el.style.width = "100%";
          el.style.height = "100%";
          el.style.zIndex = "9999";
          el.style.boxSizing = "border-box";
          // 默认隐藏时保留 display:none；打开时由 openApp 设为 flex
          if (el.classList.contains("hidden") || !el.style.display) {
            // 不在初始化阶段强行 none 覆盖 tailwind，避免和 hidden 类打架
          }
          if (!el.style.backgroundColor) el.style.backgroundColor = "#f8fafc";
          el.style.overflow = el.style.overflow || "hidden";
        } catch (e) {}
        try { bindQqAddMenuButton(); } catch (eB) {}
        try { bindQqChatHeaderButtons(); } catch (eC) {}
      }
      if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", apply);
      } else {
        apply();
      }
    })();

    // 导出到 window，保证 HTML 内联 onclick 可用
    try {
      window.openQqAddMenu = openQqAddMenu;
      window.forceCloseIosModal = forceCloseIosModal;
      window.closeIosModal = typeof closeIosModal === "function" ? closeIosModal : forceCloseIosModal;
      window.onQqCreateGroupClick = onQqCreateGroupClick;
      window.openQqCreateGroupForm = openQqCreateGroupForm;
      window.onQqListRowClick = onQqListRowClick;
      window.onQqListRowPointerDown = onQqListRowPointerDown;
      window.onQqListRowPointerUp = onQqListRowPointerUp;
      window.openQqListActionSheet = openQqListActionSheet;
      window.closeQqListActionSheet = closeQqListActionSheet;
      window.qqListActionTogglePin = qqListActionTogglePin;
      window.qqListActionDelete = qqListActionDelete;
      window.setCharPinned = setCharPinned;
      window.isCharPinned = isCharPinned;
      window.renderQq = renderQq;
      window.openChatRoom = openChatRoom;
      window.switchQqTab = switchQqTab;
      window.openQqAddFriendForm = openQqAddFriendForm;
      window.executeDeleteFriendOrGroup = executeDeleteFriendOrGroup;
      window.confirmDeleteFriend = confirmDeleteFriend;
      window.onChatBubblePointerDown = onChatBubblePointerDown;
      window.onChatBubblePointerUp = onChatBubblePointerUp;
      window.bindQqAddMenuButton = bindQqAddMenuButton;
      window.bindQqChatHeaderButtons = bindQqChatHeaderButtons;
      // 聊天室头栏：设置侧栏 + 通话菜单（必须挂 window，否则内联 onclick 失效/串线）
      window.openChatSidePanel = openChatSidePanel;
      window.closeChatSidePanel = closeChatSidePanel;
      window.toggleChatCallMenu = toggleChatCallMenu;
      window.closeChatCallMenu = closeChatCallMenu;
      window.startChatCall = startChatCall;
      window.endChatCall = endChatCall;
    } catch (eExpQq) {
      console.error("export qq globals", eExpQq);
    }

