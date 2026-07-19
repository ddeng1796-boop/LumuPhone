// lumu_loader.js - LumuPhone 专属同层挂载器 (参考高级脚本架构)

(function() {
    // 你的手机根地址 (请根据实际情况确认)
    const BASE_URL = 'https://ddeng1796-boop.github.io/LumuPhone/';
    const PHONE_URL = BASE_URL + 'index.html';

    // 1. 如果已经注入过，就只做显隐切换
    if (document.getElementById('lumu-fab-root')) {
        const phoneBox = document.getElementById('lumu-phone-box');
        if(phoneBox) {
            const isShown = phoneBox.style.display !== 'none';
            if(isShown) {
                phoneBox.style.transform = 'scale(0) translateY(50px)';
                phoneBox.style.opacity = 0;
                setTimeout(() => phoneBox.style.display = 'none', 400);
            } else {
                phoneBox.style.display = 'block';
                setTimeout(() => {
                    phoneBox.style.transform = 'scale(1) translateY(0)';
                    phoneBox.style.opacity = 1;
                }, 10);
                // 每次打开时，重新向手机推送最新的人物数据
                LumuSyncToPhone();
            }
        }
        return;
    }

    console.log("🚀 开始加载 LumuPhone 核心引擎...");

    // 2. 创建承载容器
    const $root = $('<div>').attr('id', 'lumu-fab-root').appendTo(document.body);

    // 3. 创建手机 iframe 容器 (同层悬浮)
    const $phoneBox = $('<div>').attr('id', 'lumu-phone-box').css({
        position: 'fixed', right: '30px', bottom: '100px',
        width: '380px', height: '750px', zIndex: 2147483600,
        display: 'none', borderRadius: '40px',
        boxShadow: '0 20px 60px rgba(0,0,0,0.4)', overflow: 'hidden',
        transition: 'all 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275)',
        transformOrigin: 'bottom right', transform: 'scale(0) translateY(50px)', opacity: 0,
        border: '4px solid #333'
    }).appendTo($root);

    $phoneBox.html(`<iframe id="lumu-phone-iframe" src="${PHONE_URL}" style="width:100%;height:100%;border:none;background:#f8f9fa;"></iframe>`);

    // 4. 创建拖拽按钮 (FAB)
    const $fab = $('<div>').css({
        position: 'fixed', right: '30px', bottom: '30px',
        width: '56px', height: '56px', borderRadius: '50%',
        background: 'linear-gradient(135deg, #ff9ebb, #ff69b4)',
        boxShadow: '0 4px 15px rgba(255, 105, 180, 0.4)',
        cursor: 'pointer', zIndex: 2147483646,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        userSelect: 'none', touchAction: 'none'
    }).appendTo($root);

    $fab.html('<span style="font-size: 28px; filter: drop-shadow(0 2px 2px rgba(0,0,0,0.2));">📱</span>');

    // 5. 拖拽与点击打开逻辑
    let dragging = false, moved = false, sx = 0, sy = 0, ox = 0, oy = 0;
    const win = window, doc = document;
    function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }
    function gXY(e) { var ev = e.originalEvent || e; if (ev.touches && ev.touches[0]) return { x: ev.touches[0].clientX, y: ev.touches[0].clientY }; return { x: ev.clientX || 0, y: ev.clientY || 0 }; }
    
    $fab.on('mousedown touchstart', function(e) {
        e.preventDefault(); var p = gXY(e), r = $fab[0].getBoundingClientRect();
        dragging = true; moved = false; sx = p.x; sy = p.y; ox = r.left; oy = r.top;
        $fab.css('transform', 'scale(0.95)');
    });
    
    $(doc).on('mousemove touchmove', function(e) {
        if (!dragging) return;
        var p = gXY(e), dx = p.x - sx, dy = p.y - sy;
        if (!moved && (Math.abs(dx) > 4 || Math.abs(dy) > 4)) moved = true;
        if (moved) {
            var vw = win.innerWidth, vh = win.innerHeight;
            $fab.css({ left: clamp(ox + dx, 4, vw - 60) + 'px', top: clamp(oy + dy, 4, vh - 60) + 'px', right: 'auto', bottom: 'auto' });
        }
    });
    
    $(doc).on('mouseup touchend touchcancel', function() {
        if (!dragging) return;
        dragging = false;
        $fab.css('transform', 'scale(1)');
        if (!moved) {
            // 点击显隐手机
            const isShown = $phoneBox.css('display') !== 'none';
            if(isShown) {
                $phoneBox.css({ transform: 'scale(0) translateY(50px)', opacity: 0 });
                setTimeout(() => $phoneBox.hide(), 400);
            } else {
                $phoneBox.show();
                setTimeout(() => $phoneBox.css({ transform: 'scale(1) translateY(0)', opacity: 1 }), 10);
                LumuSyncToPhone(); // 打开时同步
            }
        }
        moved = false;
    });

    // ===================================
    // 6. 核心数据窃取逻辑 (致敬高级脚本)
    // ===================================
    async function LumuSyncToPhone() {
        try {
            // 通过 triggerSlash 黑科技获取当前聊天的 User 和 Char
            let userName = '我';
            let charName = '未知角色';
            let charAvatar = 'none';
            let charDesc = '这个人很神秘，什么都没写。';

            if (typeof triggerSlash === 'function') {
                try {
                    userName = await triggerSlash('/pass {{user}}') || '我';
                    charName = await triggerSlash('/pass {{char}}') || '未知角色';
                } catch(e) {}
            }

            // 尝试通过 SillyTavern 全局环境获取更深度的背景设定
            const ctx = typeof getContext === 'function' ? getContext() : (window.SillyTavern ? window.SillyTavern.getContext() : null);
            if (ctx && ctx.characters && ctx.characters.length > 0) {
                const charObj = ctx.characters[0];
                if (charObj) {
                    charName = charObj.name || charName;
                    charAvatar = charObj.avatar || charAvatar;
                    charDesc = charObj.description || charObj.persona || charDesc;
                    
                    if (charAvatar !== 'none' && !charAvatar.startsWith('http')) {
                        charAvatar = window.location.origin + '/characters/' + charAvatar;
                    }
                }
            }

            const payloadData = {
                userName: userName,
                name: charName,
                avatar: charAvatar,
                description: charDesc
            };

            const iframeEl = document.getElementById('lumu-phone-iframe');
            if(iframeEl && iframeEl.contentWindow) {
                // 通过暗道发送给手机内部
                iframeEl.contentWindow.postMessage({
                    type: 'LUMU_SYNC_DATA',
                    payload: payloadData
                }, '*');
            }
        } catch(e) {
            console.error("[LumuPhone] 数据同步失败:", e);
        }
    }
    
    // 把同步函数挂载到全局，供酒馆环境可能需要的地方调用
    window.LumuSyncToPhone = LumuSyncToPhone;

    // 7. 监听手机发出的请求 (双向绑定)
    window.addEventListener('message', (event) => {
        if(!event.data) return;
        
        // 手机主动要数据
        if (event.data.type === 'LUMU_REQUEST_SYNC') {
            LumuSyncToPhone();
        } 
        // 手机要求大模型做事
        else if (event.data.type === 'LUMU_SLASH_COMMAND') {
            if (typeof triggerSlash === 'function') {
                triggerSlash(event.data.command);
            }
        }
    });

    if(typeof toastr !== 'undefined') toastr.success('Lumu小手机引擎加载完毕 📱');

})();
