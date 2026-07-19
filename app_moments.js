// ===== app_moments.js — QQ「动态/朋友圈」独立模块 =====
// 引入顺序：main.js → app_settings.js → app_qq.js → app_moments.js
// 注意：不修改现有 QQ 聊天/列表核心逻辑；仅包装入口函数并扩展动态能力。

(function () {
  "use strict";

  const MOMENTS_ROOT_ID = "qq-moments-view";
  const MOMENTS_STYLE_ID = "qq-moments-styles";
  const STORAGE_KEY = "momentsList";

  const DEFAULT_COVER =
    "https://images.unsplash.com/photo-1506905925346-21bda4d32df4?w=800&auto=format&fit=crop&q=60";

  /** 内存中的动态列表（与 localStorage.momentsList 同步） */
  let momentsList = [];
  /** 发布表单：待上传配图 dataURL 列表 */
  let pendingPublishImages = [];
  let momentsHooksInstalled = false;

  // ---------- 工具 ----------
  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }
  function escapeAttr(str) {
    return escapeHtml(str).replace(/'/g, "&#39;");
  }

  function getPlayerDisplay() {
    try {
      if (typeof playerProfile !== "undefined" && playerProfile) {
        return {
          name: playerProfile.name || "我",
          avatar:
            playerProfile.avatar ||
            "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80",
        };
      }
    } catch (e) {}
    return {
      name: "我",
      avatar:
        "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80",
    };
  }

  function formatMomentTime(ts) {
    if (ts == null || ts === "") return "刚刚";
    if (typeof ts === "string" && !/^\d+$/.test(ts)) return ts;
    const t = typeof ts === "number" ? ts : Number(ts);
    if (!isFinite(t)) return String(ts);
    const diff = Date.now() - t;
    if (diff < 60 * 1000) return "刚刚";
    if (diff < 60 * 60 * 1000) return Math.floor(diff / 60000) + "分钟前";
    if (diff < 24 * 60 * 60 * 1000) return Math.floor(diff / 3600000) + "小时前";
    if (diff < 7 * 24 * 60 * 60 * 1000) return Math.floor(diff / 86400000) + "天前";
    const d = new Date(t);
    const m = d.getMonth() + 1;
    const day = d.getDate();
    return m + "月" + day + "日";
  }

  // ---------- 持久化 ----------
  function loadMomentsList() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        momentsList = [];
        return momentsList;
      }
      const parsed = JSON.parse(raw);
      momentsList = Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      console.warn("[moments] load failed", e);
      momentsList = [];
    }
    return momentsList;
  }

  function saveMomentsList() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(momentsList || []));
    } catch (e) {
      console.error("[moments] save failed", e);
      if (typeof showIosToast === "function") {
        try {
          showIosToast("动态保存失败（存储可能已满）");
        } catch (e2) {}
      }
    }
  }

  // ---------- 样式 ----------
  function injectMomentsStyles() {
    if (document.getElementById(MOMENTS_STYLE_ID)) return;
    const style = document.createElement("style");
    style.id = MOMENTS_STYLE_ID;
    style.textContent = `
/* ===== QQ Moments / 朋友圈 ===== */
#qq-moments-view {
  position: absolute;
  inset: 0;
  z-index: 80;
  display: none;
  flex-direction: column;
  background: #ededed;
  overflow: hidden;
  font-family: inherit;
  color: #111;
}
#qq-moments-view.moments-open {
  display: flex !important;
}

#qq-moments-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  -webkit-overflow-scrolling: touch;
  background: #ededed;
}
#qq-moments-scroll::-webkit-scrollbar { width: 0; height: 0; display: none; }

#qq-moments-nav {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  z-index: 5;
  height: 44px;
  padding: 0 10px;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  pointer-events: none;
  background: linear-gradient(
    180deg,
    rgba(0, 0, 0, 0.45) 0%,
    rgba(0, 0, 0, 0.18) 55%,
    rgba(0, 0, 0, 0) 100%
  );
}
/* 相机强制右上角，避免仅一个按钮时贴左 */
#qq-moments-nav #qq-moments-camera-btn {
  position: absolute;
  right: 15px;
  top: 50%;
  transform: translateY(-50%);
  margin: 0;
}
#qq-moments-nav .moments-nav-btn {
  pointer-events: auto;
  width: 32px;
  height: 32px;
  border: none;
  background: transparent;
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  border-radius: 999px;
  padding: 0;
  flex-shrink: 0;
}
#qq-moments-nav .moments-nav-btn:active {
  background: rgba(255, 255, 255, 0.12);
}
#qq-moments-nav .moments-nav-title {
  pointer-events: none;
  color: transparent;
  font-size: 14px;
  font-weight: 700;
}

#qq-moments-header {
  position: relative;
  width: 100%;
  height: 210px;
  flex-shrink: 0;
  background: #3a3a3a;
  overflow: visible;
}
#qq-moments-cover {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  background: #4a5568;
}
#qq-moments-cover-fallback {
  position: absolute;
  inset: 0;
  background: linear-gradient(145deg, #5b6e8c 0%, #2d3748 55%, #1a202c 100%);
}

/* 刷新好友动态 — 封面左下角 */
#qq-moments-refresh-btn {
  position: absolute;
  left: 10px;
  bottom: 12px;
  z-index: 3;
  border: none;
  border-radius: 999px;
  padding: 6px 10px;
  font-size: 11px;
  font-weight: 700;
  color: #fff;
  background: rgba(0, 0, 0, 0.42);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
  cursor: pointer;
  line-height: 1.2;
  box-shadow: 0 1px 4px rgba(0,0,0,0.2);
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
#qq-moments-refresh-btn:active {
  background: rgba(0, 0, 0, 0.55);
}
#qq-moments-refresh-btn:disabled {
  opacity: 0.75;
  cursor: not-allowed;
}
#qq-moments-refresh-btn .moments-refresh-icon {
  width: 13px;
  height: 13px;
  flex-shrink: 0;
  display: inline-block;
}
@keyframes spin-animation {
  100% { transform: rotate(360deg); }
}
.is-spinning {
  animation: spin-animation 1s linear infinite;
}

#qq-moments-profile {
  position: absolute;
  right: 12px;
  bottom: -18px;
  z-index: 2;
  display: flex;
  align-items: flex-end;
  gap: 8px;
  max-width: calc(100% - 24px);
}
#qq-moments-nickname {
  margin: 0 0 10px 0;
  max-width: 120px;
  color: #fff;
  font-size: 15px;
  font-weight: 700;
  line-height: 1.2;
  text-shadow: 0 1px 3px rgba(0, 0, 0, 0.55);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  text-align: right;
}
#qq-moments-avatar {
  width: 62px;
  height: 62px;
  border-radius: 6px;
  object-fit: cover;
  display: block;
  background: #ccc;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.25);
  border: 1px solid rgba(255, 255, 255, 0.35);
  flex-shrink: 0;
}

#qq-moments-feed {
  list-style: none;
  margin: 0;
  padding: 28px 0 24px;
  background: #fff;
  min-height: 120px;
}
#qq-moments-feed:empty::after {
  content: "暂无动态，点右上角相机发布一条吧";
  display: block;
  text-align: center;
  color: #999;
  font-size: 12px;
  padding: 40px 16px 24px;
}

.moments-item {
  display: flex;
  gap: 10px;
  padding: 12px 12px 14px;
  border-bottom: 1px solid #f0f0f0;
  box-sizing: border-box;
}
.moments-item-avatar {
  width: 40px;
  height: 40px;
  border-radius: 4px;
  object-fit: cover;
  flex-shrink: 0;
  background: #e5e5e5;
}
.moments-item-body {
  flex: 1;
  min-width: 0;
}
.moments-item-name {
  margin: 0 0 4px;
  font-size: 14px;
  font-weight: 700;
  color: #576b95;
  line-height: 1.3;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.moments-item-text {
  margin: 0 0 8px;
  font-size: 14px;
  color: #111;
  line-height: 1.45;
  word-break: break-word;
  white-space: pre-wrap;
}
.moments-item-text:empty { display: none; margin: 0; }

.moments-item-images {
  display: grid;
  gap: 4px;
  margin: 0 0 8px;
  max-width: 100%;
}
.moments-item-images.imgs-1 {
  grid-template-columns: minmax(0, 180px);
}
.moments-item-images.imgs-1 img {
  width: 100%;
  max-height: 180px;
  object-fit: cover;
  border-radius: 2px;
  display: block;
  background: #f0f0f0;
}
.moments-item-images.imgs-2,
.moments-item-images.imgs-4 {
  grid-template-columns: repeat(2, minmax(0, 84px));
}
.moments-item-images.imgs-3,
.moments-item-images.imgs-5,
.moments-item-images.imgs-6,
.moments-item-images.imgs-7,
.moments-item-images.imgs-8,
.moments-item-images.imgs-9 {
  grid-template-columns: repeat(3, minmax(0, 72px));
}
.moments-item-images img {
  width: 100%;
  aspect-ratio: 1;
  object-fit: cover;
  border-radius: 2px;
  display: block;
  background: #f0f0f0;
}
.moments-item-images:empty { display: none; }

.moments-item-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 2px;
}
.moments-item-time {
  font-size: 11px;
  color: #b2b2b2;
  line-height: 1;
}
.moments-item-more {
  width: 28px;
  height: 20px;
  border: none;
  border-radius: 3px;
  background: #f7f7f7;
  color: #576b95;
  font-size: 14px;
  font-weight: 800;
  letter-spacing: 1px;
  line-height: 1;
  cursor: pointer;
  padding: 0;
  display: flex;
  align-items: center;
  justify-content: center;
}
.moments-item-more:active { background: #ececec; }

.moments-item-social {
  margin-top: 8px;
  background: #f7f7f7;
  border-radius: 3px;
  padding: 6px 8px;
  font-size: 12px;
  line-height: 1.45;
  color: #576b95;
}
.moments-item-likes {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 4px 6px;
  padding-bottom: 4px;
  margin-bottom: 4px;
  border-bottom: 1px solid #ebebeb;
}
.moments-item-likes.is-empty { display: none; }
.moments-item-like-names {
  flex: 1;
  min-width: 0;
  word-break: break-word;
}
.moments-item-comments {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.moments-item-comments:empty { display: none; }
.moments-item-comment { color: #111; word-break: break-word; }
.moments-item-comment .c-name { color: #576b95; font-weight: 600; }
.moments-item-social.is-empty { display: none; }

/* 发布动态：居中 Modal + 半透明遮罩 */
#qq-moments-publish-mask {
  position: absolute;
  inset: 0;
  z-index: 999;
  display: none;
  background: rgba(0, 0, 0, 0.5);
}
#qq-moments-publish-mask.publish-open {
  display: block;
}
#qq-moments-publish-sheet {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  width: 85%;
  z-index: 1000;
  display: none;
  flex-direction: column;
  background: #fff;
  border-radius: 12px;
  max-height: 72%;
  box-shadow: 0 12px 40px rgba(0, 0, 0, 0.28);
  overflow: hidden;
}
#qq-moments-publish-sheet.publish-open {
  display: flex;
}
.moments-publish-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 14px 8px;
  background: #fff;
  border-bottom: 1px solid #eee;
}
.moments-publish-head h3 {
  margin: 0;
  font-size: 15px;
  font-weight: 800;
  color: #111;
}
.moments-publish-head .moments-pub-cancel {
  border: none;
  background: transparent;
  color: #576b95;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
  padding: 4px 6px;
}
.moments-publish-head .moments-pub-submit {
  border: none;
  background: #07c160;
  color: #fff;
  font-size: 13px;
  font-weight: 800;
  border-radius: 6px;
  padding: 6px 12px;
  cursor: pointer;
}
.moments-publish-head .moments-pub-submit:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.moments-publish-body {
  padding: 12px 14px 16px;
  overflow-y: auto;
  flex: 1;
  min-height: 0;
  background: #fff;
}
#qq-moments-publish-text {
  width: 100%;
  min-height: 96px;
  border: none;
  outline: none;
  resize: vertical;
  font-size: 14px;
  line-height: 1.5;
  color: #111;
  background: transparent;
  box-sizing: border-box;
  font-family: inherit;
}
#qq-moments-publish-text::placeholder { color: #b2b2b2; }
.moments-publish-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px solid #f0f0f0;
}
.moments-publish-upload {
  border: 1px dashed #cfcfcf;
  background: #fafafa;
  color: #576b95;
  font-size: 12px;
  font-weight: 700;
  border-radius: 8px;
  padding: 10px 12px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.moments-publish-upload:active { background: #f0f0f0; }
#qq-moments-publish-file {
  display: none;
}
#qq-moments-publish-preview {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 10px;
}
.moments-pub-thumb {
  position: relative;
  width: 64px;
  height: 64px;
  border-radius: 4px;
  overflow: hidden;
  background: #eee;
}
.moments-pub-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.moments-pub-thumb button {
  position: absolute;
  top: 2px;
  right: 2px;
  width: 18px;
  height: 18px;
  border: none;
  border-radius: 999px;
  background: rgba(0,0,0,0.55);
  color: #fff;
  font-size: 12px;
  line-height: 1;
  cursor: pointer;
  padding: 0;
}
`;
    document.head.appendChild(style);
  }

  // ---------- DOM 构建 ----------
  function buildMomentsDom() {
    if (document.getElementById(MOMENTS_ROOT_ID)) {
      return document.getElementById(MOMENTS_ROOT_ID);
    }
    const host = document.getElementById("phone-screen");
    if (!host) {
      console.warn("[moments] #phone-screen not found");
      return null;
    }

    const player = getPlayerDisplay();
    const root = document.createElement("div");
    root.id = MOMENTS_ROOT_ID;
    root.setAttribute("aria-hidden", "true");
    root.innerHTML = `
      <div id="qq-moments-nav">
        <!-- 无顶部返回键：统一用物理 Home 逐级返回；仅保留右上角相机 -->
        <button type="button" class="moments-nav-btn" id="qq-moments-camera-btn" title="发表动态" aria-label="发表动态">
          <i data-lucide="camera" class="w-4 h-4"></i>
        </button>
      </div>

      <div id="qq-moments-scroll" class="no-scrollbar">
        <header id="qq-moments-header">
          <div id="qq-moments-cover-fallback" aria-hidden="true" title="点击更换封面"></div>
          <img id="qq-moments-cover" src="${DEFAULT_COVER}" alt="封面" title="点击更换封面" />
          <button type="button" id="qq-moments-refresh-btn" title="刷新好友动态" aria-label="刷新好友动态">
            <i data-lucide="refresh-cw" class="moments-refresh-icon"></i>
            <span>刷新好友动态</span>
          </button>
          <div id="qq-moments-profile">
            <p id="qq-moments-nickname">${escapeHtml(player.name)}</p>
            <img id="qq-moments-avatar" src="${escapeAttr(player.avatar)}" alt="我的头像" />
          </div>
        </header>
        <ul id="qq-moments-feed" aria-label="动态列表"></ul>
      </div>

      <!-- 发布动态：遮罩 + 底部表单 -->
      <div id="qq-moments-publish-mask" aria-hidden="true"></div>
      <div id="qq-moments-publish-sheet" role="dialog" aria-label="发布动态" aria-hidden="true">
        <div class="moments-publish-head">
          <button type="button" class="moments-pub-cancel" id="qq-moments-publish-cancel">取消</button>
          <h3>发布动态</h3>
          <button type="button" class="moments-pub-submit" id="qq-moments-publish-submit">发布</button>
        </div>
        <div class="moments-publish-body">
          <textarea id="qq-moments-publish-text" placeholder="这一刻的想法..." maxlength="2000"></textarea>
          <div class="moments-publish-actions">
            <button type="button" class="moments-publish-upload" id="qq-moments-publish-upload-btn">
              <i data-lucide="image-plus" class="w-4 h-4"></i>
              <span>上传配图</span>
            </button>
            <input type="file" id="qq-moments-publish-file" accept="image/*" multiple />
          </div>
          <div id="qq-moments-publish-preview"></div>
        </div>
      </div>
    `;

    host.appendChild(root);

    const cover = root.querySelector("#qq-moments-cover");
    if (cover) {
      cover.addEventListener("error", function () {
        // 自定义封面损坏时回退默认图
        cover.style.display = "block";
        cover.src = DEFAULT_COVER;
      });
    }
    applySavedMomentsCover();

    bindMomentsDomEvents(root);
    refreshLucide(root);
    return root;
  }

  function refreshLucide(scope) {
    if (typeof lucide === "undefined") return;
    try {
      if (scope) {
        lucide.createIcons({ nodes: scope.querySelectorAll("[data-lucide]") });
      } else {
        lucide.createIcons();
      }
    } catch (e) {
      try {
        lucide.createIcons();
      } catch (e2) {}
    }
  }

  /** 读取 localStorage 自定义封面并应用到 #qq-moments-cover */
  function getSavedMomentsCover() {
    try {
      const v = localStorage.getItem(COVER_STORAGE_KEY);
      if (v && typeof v === "string" && v.indexOf("data:image") === 0) return v;
    } catch (e) {}
    return "";
  }

  function applySavedMomentsCover() {
    const cover = document.getElementById("qq-moments-cover");
    if (!cover) return;
    const saved = getSavedMomentsCover();
    cover.style.display = "block";
    cover.src = saved || DEFAULT_COVER;
  }

  /** 点击封面：选图 → Base64 → localStorage.momentsCoverImage → 立刻替换 */
  function pickMomentsCoverImage() {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.style.display = "none";
    input.addEventListener("change", function () {
      const file = input.files && input.files[0];
      try {
        if (input.parentNode) input.parentNode.removeChild(input);
      } catch (e0) {}
      if (!file || !/^image\//.test(file.type || "")) return;
      const reader = new FileReader();
      reader.onload = function () {
        const base64 = String(reader.result || "");
        if (!base64) return;
        try {
          localStorage.setItem(COVER_STORAGE_KEY, base64);
        } catch (e) {
          console.error("[moments] cover save failed", e);
          if (typeof showIosToast === "function") {
            try {
              showIosToast("封面保存失败（存储可能已满）");
            } catch (e2) {}
          }
          return;
        }
        const cover = document.getElementById("qq-moments-cover");
        if (cover) {
          cover.style.display = "block";
          cover.src = base64;
        }
        if (typeof showIosToast === "function") {
          try {
            showIosToast("封面已更新");
          } catch (e3) {}
        }
      };
      reader.onerror = function () {
        console.error("[moments] cover read failed");
      };
      reader.readAsDataURL(file);
    });
    document.body.appendChild(input);
    input.click();
  }

  /**
   * 刷新按钮 Loading：图标转圈 2 秒，期间禁用防重复点击
   */
  function handleMomentsRefreshClick(btn) {
    if (!btn || btn.disabled) return;

    const icon =
      btn.querySelector(".moments-refresh-icon") ||
      btn.querySelector("[data-lucide='refresh-cw']") ||
      btn.querySelector("svg");

    console.log("[moments] 刷新好友动态 clicked", {
      count: (momentsList && momentsList.length) || 0,
      at: new Date().toISOString(),
    });

    btn.disabled = true;
    if (icon) icon.classList.add("is-spinning");

    setTimeout(function () {
      if (icon) icon.classList.remove("is-spinning");
      btn.disabled = false;
      console.log("[moments] 刷新模拟完成");
      if (typeof showIosToast === "function") {
        try {
          showIosToast("刷新逻辑下一步接入");
        } catch (e2) {}
      }
    }, 2000);
  }

  function bindMomentsDomEvents(root) {
    if (!root || root._momentsEventsBound) return;
    root._momentsEventsBound = true;

    // 点击封面 / 渐变底 更换背景
    const cover = root.querySelector("#qq-moments-cover");
    const coverFallback = root.querySelector("#qq-moments-cover-fallback");
    function onCoverClick(e) {
      e.preventDefault();
      e.stopPropagation();
      pickMomentsCoverImage();
    }
    if (cover) cover.addEventListener("click", onCoverClick);
    if (coverFallback) coverFallback.addEventListener("click", onCoverClick);

    const camera = root.querySelector("#qq-moments-camera-btn");
    if (camera) {
      camera.addEventListener("click", function (e) {
        e.preventDefault();
        e.stopPropagation();
        openPublishSheet();
      });
    }

    const refreshBtn = root.querySelector("#qq-moments-refresh-btn");
    if (refreshBtn) {
      refreshBtn.addEventListener("click", function (e) {
        e.preventDefault();
        e.stopPropagation();
        handleMomentsRefreshClick(refreshBtn);
      });
    }

    const mask = root.querySelector("#qq-moments-publish-mask");
    const cancel = root.querySelector("#qq-moments-publish-cancel");
    const submit = root.querySelector("#qq-moments-publish-submit");
    const uploadBtn = root.querySelector("#qq-moments-publish-upload-btn");
    const fileInput = root.querySelector("#qq-moments-publish-file");

    if (mask) {
      mask.addEventListener("click", function () {
        closePublishSheet();
      });
    }
    if (cancel) {
      cancel.addEventListener("click", function () {
        closePublishSheet();
      });
    }
    if (submit) {
      submit.addEventListener("click", function () {
        publishMomentFromForm();
      });
    }
    if (uploadBtn && fileInput) {
      uploadBtn.addEventListener("click", function () {
        fileInput.click();
      });
      fileInput.addEventListener("change", function () {
        handlePublishFiles(fileInput.files);
        fileInput.value = "";
      });
    }
  }

  // ---------- 列表渲染 ----------
  function buildImagesHtml(images) {
    const imgs = Array.isArray(images) ? images.filter(Boolean) : [];
    if (!imgs.length) return "";
    const n = Math.min(imgs.length, 9);
    const cls = "moments-item-images imgs-" + n;
    let html = '<div class="' + cls + '">';
    for (let i = 0; i < n; i++) {
      html +=
        '<img src="' +
        escapeAttr(imgs[i]) +
        '" alt="" loading="lazy" />';
    }
    html += "</div>";
    return html;
  }

  function buildSocialHtml(item) {
    const likes = Array.isArray(item.likes) ? item.likes : [];
    const comments = Array.isArray(item.comments) ? item.comments : [];
    if (!likes.length && !comments.length) {
      return '<div class="moments-item-social is-empty"></div>';
    }
    let html = '<div class="moments-item-social">';
    if (likes.length) {
      html +=
        '<div class="moments-item-likes"><span class="moments-item-likes-icon" aria-hidden="true">♥</span><span class="moments-item-like-names">' +
        escapeHtml(likes.join(", ")) +
        "</span></div>";
    } else {
      html += '<div class="moments-item-likes is-empty"></div>';
    }
    html += '<div class="moments-item-comments">';
    comments.forEach(function (c) {
      if (!c) return;
      const name = c.name || c.authorName || "";
      const content = c.content || c.text || "";
      html +=
        '<div class="moments-item-comment"><span class="c-name">' +
        escapeHtml(name) +
        "</span>：" +
        escapeHtml(content) +
        "</div>";
    });
    html += "</div></div>";
    return html;
  }

  function buildMomentItemHtml(item) {
    if (!item) return "";
    const name = item.authorName || "未知";
    const avatar =
      item.authorAvatar ||
      "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80";
    const text = item.text || item.content || "";
    const timeLabel = formatMomentTime(item.time != null ? item.time : item.timestamp);
    return (
      '<li class="moments-item" data-moment-id="' +
      escapeAttr(item.id || "") +
      '">' +
      '<img class="moments-item-avatar" src="' +
      escapeAttr(avatar) +
      '" alt="" />' +
      '<div class="moments-item-body">' +
      '<p class="moments-item-name">' +
      escapeHtml(name) +
      "</p>" +
      (text
        ? '<p class="moments-item-text">' + escapeHtml(text) + "</p>"
        : '<p class="moments-item-text"></p>') +
      buildImagesHtml(item.images) +
      '<div class="moments-item-meta">' +
      '<span class="moments-item-time">' +
      escapeHtml(timeLabel) +
      "</span>" +
      '<button type="button" class="moments-item-more" aria-label="更多">··</button>' +
      "</div>" +
      buildSocialHtml(item) +
      "</div></li>"
    );
  }

  function renderMomentsFeed() {
    const feed = document.getElementById("qq-moments-feed");
    if (!feed) return;
    loadMomentsList();
    // 新在上
    const list = (momentsList || []).slice().sort(function (a, b) {
      const ta = Number(a && a.time) || 0;
      const tb = Number(b && b.time) || 0;
      return tb - ta;
    });
    if (!list.length) {
      feed.innerHTML = "";
      return;
    }
    feed.innerHTML = list.map(buildMomentItemHtml).join("");
  }

  // ---------- 发布表单 ----------
  function openPublishSheet() {
    ensureMomentsUi();
    pendingPublishImages = [];
    const text = document.getElementById("qq-moments-publish-text");
    if (text) text.value = "";
    renderPublishPreview();
    const mask = document.getElementById("qq-moments-publish-mask");
    const sheet = document.getElementById("qq-moments-publish-sheet");
    if (mask) {
      mask.classList.add("publish-open");
      mask.setAttribute("aria-hidden", "false");
    }
    if (sheet) {
      sheet.classList.add("publish-open");
      sheet.setAttribute("aria-hidden", "false");
    }
    refreshLucide(sheet);
    if (text) {
      try {
        text.focus();
      } catch (e) {}
    }
  }

  function closePublishSheet() {
    pendingPublishImages = [];
    const mask = document.getElementById("qq-moments-publish-mask");
    const sheet = document.getElementById("qq-moments-publish-sheet");
    if (mask) {
      mask.classList.remove("publish-open");
      mask.setAttribute("aria-hidden", "true");
    }
    if (sheet) {
      sheet.classList.remove("publish-open");
      sheet.setAttribute("aria-hidden", "true");
    }
    const text = document.getElementById("qq-moments-publish-text");
    if (text) text.value = "";
    renderPublishPreview();
  }

  function renderPublishPreview() {
    const box = document.getElementById("qq-moments-publish-preview");
    if (!box) return;
    if (!pendingPublishImages.length) {
      box.innerHTML = "";
      return;
    }
    box.innerHTML = pendingPublishImages
      .map(function (src, idx) {
        return (
          '<div class="moments-pub-thumb">' +
          '<img src="' +
          escapeAttr(src) +
          '" alt="" />' +
          '<button type="button" data-rm="' +
          idx +
          '" aria-label="移除">×</button>' +
          "</div>"
        );
      })
      .join("");
    box.querySelectorAll("button[data-rm]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const i = Number(btn.getAttribute("data-rm"));
        if (isFinite(i)) {
          pendingPublishImages.splice(i, 1);
          renderPublishPreview();
        }
      });
    });
  }

  function readFileAsDataUrl(file) {
    return new Promise(function (resolve, reject) {
      const reader = new FileReader();
      reader.onload = function () {
        resolve(String(reader.result || ""));
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  function handlePublishFiles(fileList) {
    if (!fileList || !fileList.length) return;
    const files = Array.prototype.slice.call(fileList, 0).filter(function (f) {
      return f && /^image\//.test(f.type || "");
    });
    if (!files.length) return;
    const room = Math.max(0, 9 - pendingPublishImages.length);
    const take = files.slice(0, room);
    Promise.all(take.map(readFileAsDataUrl))
      .then(function (urls) {
        urls.forEach(function (u) {
          if (u) pendingPublishImages.push(u);
        });
        renderPublishPreview();
      })
      .catch(function (err) {
        console.error("[moments] image read fail", err);
      });
  }

  function publishMomentFromForm() {
    const textEl = document.getElementById("qq-moments-publish-text");
    const text = textEl ? String(textEl.value || "").trim() : "";
    const images = (pendingPublishImages || []).slice(0, 9);
    if (!text && !images.length) {
      if (typeof showIosToast === "function") {
        try {
          showIosToast("写点文字或加张图吧");
        } catch (e) {}
      }
      return;
    }
    const player = getPlayerDisplay();
    const item = {
      id: "m_" + Date.now() + "_" + Math.random().toString(36).slice(2, 8),
      authorId: "player",
      authorName: player.name,
      authorAvatar: player.avatar,
      text: text,
      images: images,
      time: Date.now(),
      likes: [],
      comments: [],
    };
    loadMomentsList();
    momentsList.unshift(item);
    saveMomentsList();
    closePublishSheet();
    renderMomentsFeed();
    // 滚到列表顶部
    const scroll = document.getElementById("qq-moments-scroll");
    if (scroll) {
      try {
        scroll.scrollTop = 0;
      } catch (e) {}
    }
    if (typeof showIosToast === "function") {
      try {
        showIosToast("已发布");
      } catch (e) {}
    }
  }

  // ---------- 打开 / 关闭朋友圈 ----------
  function isMomentsOpen() {
    const root = document.getElementById(MOMENTS_ROOT_ID);
    return !!(root && root.classList.contains("moments-open"));
  }

  function openMomentsView() {
    ensureMomentsUi();
    const root = document.getElementById(MOMENTS_ROOT_ID);
    if (!root) return;

    // 隐藏 QQ 主界面列表（朋友圈全屏覆盖；同时把 view-qq 标成被覆盖状态）
    const qqView = document.getElementById("view-qq");
    if (qqView) {
      qqView.setAttribute("data-moments-overlay", "1");
    }

    const player = getPlayerDisplay();
    const nameEl = document.getElementById("qq-moments-nickname");
    const avEl = document.getElementById("qq-moments-avatar");
    if (nameEl) nameEl.textContent = player.name;
    if (avEl) avEl.src = player.avatar;

    loadMomentsList();
    renderMomentsFeed();

    root.classList.add("moments-open");
    root.setAttribute("aria-hidden", "false");
    refreshLucide(root);
  }

  function closeMomentsView() {
    closePublishSheet();
    const root = document.getElementById(MOMENTS_ROOT_ID);
    if (root) {
      root.classList.remove("moments-open");
      root.setAttribute("aria-hidden", "true");
    }
    const qqView = document.getElementById("view-qq");
    if (qqView) qqView.removeAttribute("data-moments-overlay");
  }

  /** 退出朋友圈回到 QQ 列表（消息 Tab） */
  function exitMomentsToQqList() {
    closeMomentsView();
    try {
      if (typeof activeQqTab !== "undefined") {
        // 回到消息，避免仍停在 dynamic 占位
        if (typeof switchQqTab === "function" && !switchQqTab._momentsWrappedDuringExit) {
          // 直接调原始行为：设置 messages
        }
      }
    } catch (e) {}
    // 使用包装后的 switchQqTab 切回消息（不会再次打开朋友圈）
    try {
      if (typeof window.switchQqTab === "function") {
        window.switchQqTab("messages");
      } else if (typeof switchQqTab === "function") {
        switchQqTab("messages");
      }
    } catch (e) {}
  }

  function ensureMomentsUi() {
    injectMomentsStyles();
    return buildMomentsDom();
  }

  // ---------- 入口挂钩（不改 QQ 源码主体） ----------
  function installEntryHooks() {
    // 可分次安装：某次尚未定义的函数会在 window.load 时再试
    // 1) 包装 switchQqTab：点「动态」打开朋友圈；其它 Tab 关闭
    try {
      var curSwitch =
        typeof window.switchQqTab === "function"
          ? window.switchQqTab
          : typeof switchQqTab === "function"
            ? switchQqTab
            : null;
      if (curSwitch && !curSwitch._momentsWrapped) {
        var origSwitch = curSwitch;
        var wrappedSwitch = function (tab) {
          if (tab === "dynamic") {
            try {
              origSwitch.call(this, tab);
            } catch (e) {
              console.error(e);
            }
            openMomentsView();
            return;
          }
          if (isMomentsOpen()) closeMomentsView();
          return origSwitch.apply(this, arguments);
        };
        wrappedSwitch._momentsWrapped = true;
        window.switchQqTab = wrappedSwitch;
        try {
          // 同步全局绑定（兼容 onclick 查找）
          switchQqTab = wrappedSwitch;
        } catch (eAssign) {}
      }
    } catch (e) {
      console.error("[moments] wrap switchQqTab failed", e);
    }

    // 2) Home：朋友圈打开时先退出朋友圈（回到 QQ）；发布中则先关表单
    try {
      var curHome =
        typeof window.onPhysicalHomePress === "function"
          ? window.onPhysicalHomePress
          : typeof onPhysicalHomePress === "function"
            ? onPhysicalHomePress
            : null;
      if (curHome && !curHome._momentsWrapped) {
        var origHomePress = curHome;
        var wrappedHome = function () {
          if (isMomentsOpen()) {
            const sheet = document.getElementById("qq-moments-publish-sheet");
            if (sheet && sheet.classList.contains("publish-open")) {
              closePublishSheet();
              return;
            }
            // 按 Home 退出朋友圈：回 QQ 消息列表
            exitMomentsToQqList();
            return;
          }
          return origHomePress.apply(this, arguments);
        };
        wrappedHome._momentsWrapped = true;
        window.onPhysicalHomePress = wrappedHome;
        try {
          onPhysicalHomePress = wrappedHome;
        } catch (eAssign2) {}
      }
    } catch (e) {
      console.error("[moments] wrap onPhysicalHomePress failed", e);
    }

    // 3) goHome：回桌面时务必关掉朋友圈
    try {
      var curGoHome =
        typeof window.goHome === "function"
          ? window.goHome
          : typeof goHome === "function"
            ? goHome
            : null;
      if (curGoHome && !curGoHome._momentsWrapped) {
        var origGoHome = curGoHome;
        var wrappedGoHome = function () {
          try {
            closeMomentsView();
          } catch (e) {}
          return origGoHome.apply(this, arguments);
        };
        wrappedGoHome._momentsWrapped = true;
        window.goHome = wrappedGoHome;
        try {
          goHome = wrappedGoHome;
        } catch (eAssign3) {}
      }
    } catch (e) {
      console.error("[moments] wrap goHome failed", e);
    }

    momentsHooksInstalled =
      !!(window.switchQqTab && window.switchQqTab._momentsWrapped) &&
      !!(window.onPhysicalHomePress && window.onPhysicalHomePress._momentsWrapped);
  }

  // ---------- 启动 ----------
  function boot() {
    try {
      loadMomentsList();
      ensureMomentsUi();
      installEntryHooks();
    } catch (err) {
      console.error("[moments] boot failed", err);
    }
  }

  // 导出
  window.openMomentsView = openMomentsView;
  window.closeMomentsView = closeMomentsView;
  window.ensureMomentsUi = ensureMomentsUi;
  window.renderMomentsFeed = renderMomentsFeed;
  window.isMomentsOpen = isMomentsOpen;
  window.exitMomentsToQqList = exitMomentsToQqList;
  window.getMomentsList = function () {
    return loadMomentsList();
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
  window.addEventListener("load", function () {
    // load 后再装一次钩子，确保 main/qq 已定义
    installEntryHooks();
  });
})();
