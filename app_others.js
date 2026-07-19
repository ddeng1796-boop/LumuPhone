// ===== app_others.js — 微博 / X / 支付宝 / 淘宝 / 美团 / 晋江 =====
// 依赖 main.js 全局状态与 app_settings.js 持久化工具
// 引入顺序：main → settings → qq → moments → others

    function renderWeibo() {
      const weiboList = document.getElementById("weibo-list");
      if (!weiboList) return;
      const list = weiboMoments || [];
      if (!list.length) {
        weiboList.innerHTML = '<div class="text-center text-[10px] text-slate-400 py-6">暂无内容</div>';
        return;
      }
      const htmlArr = [];

      list.forEach(m => {
        htmlArr.push(`
          <div class="bg-white rounded-2xl p-3 border border-slate-100 shadow-sm space-y-2">
            <div class="flex items-center gap-2.5">
              <img src="${m.senderAvatar}" class="w-8 h-8 rounded-full object-cover">
              <div>
                <span class="font-extrabold text-[11px] text-slate-800 block">${m.senderName}</span>
                <span class="text-[7px] text-slate-400">${m.timestamp}</span>
              </div>
            </div>
            <p class="text-[10px] text-slate-700 leading-relaxed font-medium">${m.text}</p>
            
            <!-- Like and comment row -->
            <div class="flex items-center gap-4 pt-2 border-t border-slate-50 text-[9px] text-slate-500 font-bold select-none">
              <button onclick="likeWeiboMoment('${m.id}')" class="flex items-center gap-1 hover:text-[#DF4D26] transition-all">
                <i data-lucide="heart" class="w-3.5 h-3.5"></i>
                <span>${m.likes}</span>
              </button>
              <div class="flex items-center gap-1">
                <i data-lucide="message-circle" class="w-3.5 h-3.5"></i>
                <span>${(m.comments || []).length}</span>
              </div>
            </div>

            <!-- Comment boxes -->
            <div class="bg-slate-50 rounded-xl p-2 space-y-1 mt-1 text-[8px] text-slate-500 font-medium">
              ${(m.comments || []).map(c => `<div>${c}</div>`).join("")}
              <div class="flex items-center gap-1.5 pt-1.5 mt-1 border-t border-slate-100">
                <input type="text" placeholder="写下评论..." id="comment-input-${m.id}" onkeydown="handleCommentKeyDown(event, '${m.id}')" class="flex-1 bg-white border border-slate-200 rounded-full px-2 py-0.5 focus:outline-none focus:border-[#DF4D26] text-[8px]">
                <button onclick="addWeiboComment('${m.id}')" class="text-[#DF4D26] font-bold">评论</button>
              </div>
            </div>
          </div>
        `);
      });
      weiboList.innerHTML = htmlArr.join("");
      lucide.createIcons();
    }

    function postWeiboMoment() {
      const area = document.getElementById("weibo-post-textarea");
      const text = area.value.trim();
      if (!text) return;

      const newMoment = {
        id: "moment-" + Date.now(),
        senderId: "user",
        senderName: playerProfile.name,
        senderAvatar: playerProfile.avatar,
        text: text,
        likes: 0,
        comments: [],
        timestamp: "刚刚"
      };

      weiboMoments.unshift(newMoment);
      area.value = "";
      renderWeibo();
      saveState();
    }

    function likeWeiboMoment(id) {
      const moment = weiboMoments.find(m => m.id === id);
      if (moment) {
        moment.likes += 1;
        renderWeibo();
        saveState();
      }
    }

    function addWeiboComment(id) {
      const input = document.getElementById("comment-input-" + id);
      const text = input.value.trim();
      if (!text) return;

      const moment = weiboMoments.find(m => m.id === id);
      if (moment) {
        moment.comments.push(`${playerProfile.name}: ${text}`);
        input.value = "";
        renderWeibo();
        saveState();
      }
    }

    function handleCommentKeyDown(e, id) {
      if (e.key === "Enter") addWeiboComment(id);
    }

    // APP: X TWITTER

    function renderX() {
      const xList = document.getElementById("x-list");
      if (!xList) return;
      const list = xTweets || [];
      if (!list.length) {
        xList.innerHTML = '<div class="text-center text-[10px] text-slate-400 py-6">暂无内容</div>';
        return;
      }
      const htmlArr = [];

      list.forEach(t => {
        htmlArr.push(`
          <div class="border-b border-[#2F3336] pb-3 pt-1 space-y-1.5">
            <div class="flex items-center gap-2.5">
              <img src="${t.senderAvatar}" class="w-8 h-8 rounded-full object-cover border border-slate-700">
              <div>
                <span class="font-extrabold text-[11px] text-white block leading-none">${t.senderName}</span>
                <span class="text-[8px] text-slate-500 mt-1">@${t.senderId}</span>
              </div>
            </div>
            <p class="text-[10px] text-slate-200 leading-relaxed font-medium pl-1">${t.text}</p>
            <div class="flex items-center gap-5 pt-1.5 pl-1 text-[8px] text-slate-500 font-bold select-none">
              <button onclick="likeXTweet('${t.id}')" class="flex items-center gap-1.5 hover:text-rose-500 transition-colors">
                <i data-lucide="heart" class="w-3.5 h-3.5"></i>
                <span>${t.likes}</span>
              </button>
              <div class="flex items-center gap-1.5 hover:text-sky-400">
                <i data-lucide="message-circle" class="w-3.5 h-3.5"></i>
                <span>${Math.floor(t.likes / 3)}</span>
              </div>
            </div>
          </div>
        `);
      });
      xList.innerHTML = htmlArr.join("");
      lucide.createIcons();
    }

    function postXTweet() {
      const area = document.getElementById("x-post-textarea");
      const text = area.value.trim();
      if (!text) return;

      const newTweet = {
        id: "tweet-" + Date.now(),
        senderId: "user",
        senderName: playerProfile.name,
        senderAvatar: playerProfile.avatar,
        text: text,
        likes: 0
      };

      xTweets.unshift(newTweet);
      area.value = "";
      renderX();
      saveState();
    }

    function likeXTweet(id) {
      const tweet = xTweets.find(t => t.id === id);
      if (tweet) {
        tweet.likes += 1;
        renderX();
        saveState();
      }
    }

    // APP: ALIPAY WALLET

    function renderAlipay() {
      document.getElementById("alipay-balance-text").innerText = `¥${walletBalance.toFixed(2)}`;
      const container = document.getElementById("alipay-tab-content");
      container.innerHTML = "";

      if (activeAlipayTab === "wallet") {
        const walletHtml = `
          <div class="space-y-4">
            <div class="bg-white rounded-2xl p-3 border border-slate-100 shadow-sm flex items-center justify-between">
              <div class="flex items-center gap-2">
                <i data-lucide="sparkles" class="w-5 h-5 text-[#108EE9]"></i>
                <div>
                  <span class="font-extrabold text-[11px] block text-slate-800">余额理财产品（宝）</span>
                  <span class="text-[7px] text-slate-400">年化收益 3.4% 稳定增长中</span>
                </div>
              </div>
              <span class="text-[9px] bg-sky-50 text-[#108EE9] font-bold px-2 py-0.5 rounded border border-sky-100">高收益</span>
            </div>

            <div class="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm space-y-2">
              <h3 class="font-extrabold text-xs text-slate-800 flex items-center gap-1">
                <i data-lucide="landmark" class="w-4 h-4 text-orange-500"></i>
                <span>钱包理财通说明</span>
              </h3>
              <p class="text-[9px] text-slate-400 leading-relaxed font-semibold">
                1. 每日在右上方点击「签到领钱」获取流动资金。
                <br>2. 可以前往「淘宝」购买高能量物资送给小猫娘、阿星增加好感。
                <br>3. 支持在「快速转账」中直接对NPC进行无手续费极速转账。
              </p>
            </div>
          </div>
        `;
        container.innerHTML = walletHtml;
      } else if (activeAlipayTab === "transfer") {
        // Quick transfer form
        const targetOptions = INITIAL_CHARACTERS.map(c => `<option value="${c.id}">${c.name}</option>`).join("");
        const transferHtml = `
          <div class="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm space-y-4">
            <h3 class="font-extrabold text-xs text-slate-800 flex items-center gap-1"><i data-lucide="send" class="w-4 h-4 text-emerald-500"></i> 极速转账</h3>
            <div class="space-y-2 text-[10px] font-bold text-slate-600">
              <div class="flex flex-col gap-1">
                <label>转账收款人:</label>
                <select id="alipay-transfer-target" class="w-full bg-slate-100 border border-slate-200 rounded-xl p-2 focus:outline-none focus:border-[#108EE9]">
                  ${targetOptions}
                </select>
              </div>
              <div class="flex flex-col gap-1">
                <label>转账金额 (元):</label>
                <input type="number" id="alipay-transfer-amount" placeholder="单笔最大200元" class="w-full bg-slate-100 border border-slate-200 rounded-xl p-2 focus:outline-none focus:border-[#108EE9]">
              </div>
              <div class="flex flex-col gap-1">
                <label>转账附言:</label>
                <input type="text" id="alipay-transfer-memo" placeholder="老板辛苦啦！" class="w-full bg-slate-100 border border-slate-200 rounded-xl p-2 focus:outline-none focus:border-[#108EE9]">
              </div>
              <button onclick="executeAlipayTransfer()" class="w-full py-2 bg-[#108EE9] hover:bg-[#0e7ecf] text-white font-bold rounded-xl shadow mt-2 transition-all cursor-pointer">
                确认转账
              </button>
            </div>
          </div>
        `;
        container.innerHTML = transferHtml;
      } else {
        // Transactions log
        const listHtml = transactions.map(t => `
          <div class="bg-white rounded-2xl p-3 border border-slate-100 shadow-sm flex items-center justify-between font-bold text-[10px]">
            <span class="text-slate-700">${t}</span>
            <span class="text-[8px] text-slate-400">成功</span>
          </div>
        `).reverse().join("");
        container.innerHTML = `<div class="space-y-2">${listHtml || '<p class="text-center text-[9px] text-slate-400">暂无账单数据</p>'}</div>`;
      }
      lucide.createIcons();
    }

    function switchAlipayTab(tab) {
      activeAlipayTab = tab;
      renderAlipay();
    }

    function alipayCheckIn() {
      const reward = Math.floor(Math.random() * 80) + 50; // Earn between 50 and 130
      walletBalance += reward;
      transactions.push(`每日签到红包领取 +¥${reward.toFixed(2)}`);
      saveState();
      renderAlipay();
      showIosToast(`签到成功！支付宝安全理财通道已拨付 ¥${reward} 元到您的可用余额中。`, "check-circle");
    }

    function executeAlipayTransfer() {
      const targetId = document.getElementById("alipay-transfer-target").value;
      const amount = Number(document.getElementById("alipay-transfer-amount").value);
      const memo = document.getElementById("alipay-transfer-memo").value || "附言转账";

      if (isNaN(amount) || amount <= 0) {
        showIosToast("请输入有效的转账金额！", "check-circle");
        return;
      }
      if (amount > walletBalance) {
        showIosToast("可用余额不足，请先签到领钱！", "check-circle");
        return;
      }

      walletBalance -= amount;
      npcAffection[targetId] = (npcAffection[targetId] || 0) + Math.floor(amount / 5);
      const targetChar = (INITIAL_CHARACTERS || []).find(c => c && c.id === targetId);
      const targetName = (targetChar && targetChar.name) || targetId || "角色";

      transactions.push(`转账给 ${targetName} -¥${amount.toFixed(2)} (好感+${Math.floor(amount / 5)})`);
      saveState();
      
      // Clear inputs
      document.getElementById("alipay-transfer-amount").value = "";
      document.getElementById("alipay-transfer-memo").value = "";

      renderAlipay();
      renderAffectionList();

      showIosToast(`向 ${targetName} 极速转账 ¥${amount.toFixed(2)} 成功！好感度瞬间提升！`, "check-circle");
    }

    // APP: TAOBAO SHOP & INVENTORY

    function renderTaobao() {
      document.getElementById("taobao-header-balance").innerText = `当前可用余额: ¥${walletBalance.toFixed(2)}`;
      const container = document.getElementById("taobao-tab-content");
      if (!container) return;

      const shopBtn = document.getElementById("taobao-tab-btn-shop");
      const invBtn = document.getElementById("taobao-tab-btn-inventory");
      const htmlArr = [];

      if (activeTaobaoTab === "shop") {
        shopBtn.className = "text-orange-500 pb-0.5 border-b border-orange-500 font-bold";
        invBtn.className = "hover:text-slate-700 font-bold";

        (TAOBAO_PRODUCTS || []).forEach(p => {
          const char = (INITIAL_CHARACTERS || []).find(c => c.id === p.charId);
          const charName = (char && char.name) || "角色";
          htmlArr.push(`
            <div class="bg-white rounded-2xl p-3 border border-slate-100 shadow-sm flex justify-between items-center mb-2">
              <div class="max-w-[70%]">
                <span class="font-extrabold text-[10px] text-slate-800 block">${p.name}</span>
                <p class="text-[8px] text-slate-400 mt-0.5 leading-snug">${p.desc}</p>
                <p class="text-[7px] text-rose-500 font-bold mt-1">专属推荐NPC: ${charName} (好感提高 +${p.affectionBoost})</p>
              </div>
              <div class="text-right flex flex-col items-end gap-1 shrink-0">
                <span class="text-xs font-black text-orange-500">¥${p.price}</span>
                <button onclick="buyTaobaoItem('${p.id}')" class="px-3 py-1 bg-gradient-to-r from-orange-400 to-orange-500 hover:from-orange-500 hover:to-orange-600 text-white text-[8px] font-bold rounded-full cursor-pointer transition-all">
                  加购下单
                </button>
              </div>
            </div>
          `);
        });
        container.innerHTML = htmlArr.join("") || '<p class="text-center text-[9px] text-slate-400 py-6">暂无商品</p>';
      } else {
        shopBtn.className = "hover:text-slate-700 font-bold";
        invBtn.className = "text-orange-500 pb-0.5 border-b border-orange-500 font-bold";

        if (!inventory || inventory.length === 0) {
          container.innerHTML = '<p class="text-center text-[9px] text-slate-400 py-6">背包空空如也，快去淘点好物送给伙伴们吧！</p>';
        } else {
          inventory.forEach((item, idx) => {
            const p = (TAOBAO_PRODUCTS || []).find(x => x.id === item.productId);
            if (!p) return;
            const char = (INITIAL_CHARACTERS || []).find(c => c.id === p.charId);
            const charName = (char && char.name) || "角色";
            htmlArr.push(`
              <div class="bg-white rounded-2xl p-3 border border-slate-100 shadow-sm flex justify-between items-center mb-2">
                <div>
                  <span class="font-extrabold text-[10px] text-slate-800 block">${p.name}</span>
                  <p class="text-[8px] text-slate-400 mt-0.5">数量: 1 | 属性: 好感增益道具</p>
                </div>
                <button onclick="sendInventoryGift('${idx}')" class="px-3 py-1 bg-gradient-to-r from-emerald-400 to-emerald-500 hover:from-emerald-500 hover:to-emerald-600 text-white text-[8px] font-bold rounded-full">
                  送给 ${charName}
                </button>
              </div>
            `);
          });
          container.innerHTML = htmlArr.join("");
        }
      }
    }

    function switchTaobaoTab    function switchTaobaoTab(tab) {
      activeTaobaoTab = tab;
      renderTaobao();
    }

    function buyTaobaoItem(id) {
      const p = (TAOBAO_PRODUCTS || []).find(x => x && x.id === id);
      if (!p) {
        showIosToast("商品不存在或已下架。", "check-circle");
        return;
      }
      if (walletBalance < p.price) {
        showIosToast("可用余额不足，请前往支付宝签到领钱！", "check-circle");
        return;
      }

      walletBalance -= p.price;
      inventory.push({ productId: p.id, date: "刚刚" });
      transactions.push(`淘宝购物 [${p.name}] -¥${p.price.toFixed(2)}`);
      saveState();
      renderTaobao();
      showIosToast(`下单成功！物料已放入您的背包中。`, "check-circle");
    }

    function sendInventoryGift(index) {
      const item = inventory[index];
      if (!item) return;
      const p = (TAOBAO_PRODUCTS || []).find(x => x && x.id === item.productId);
      if (!p) {
        showIosToast("道具对应商品已失效。", "check-circle");
        return;
      }
      const char = (INITIAL_CHARACTERS || []).find(c => c && c.id === p.charId) || {
        id: p.charId || "unknown",
        name: "角色",
        avatar: ""
      };

      // Boost affection
      npcAffection[char.id] = (npcAffection[char.id] || 0) + p.affectionBoost;
      // Remove from inventory
      inventory.splice(index, 1);
      saveState();
      
      // Auto reply message trigger
      const bubble = {
        senderId: char.id,
        senderName: char.name,
        senderAvatar: char.avatar,
        content: `唔哇！谢谢你送我的「${p.name}」！咪（或阿星）超级开心呀～ 已经把它收好辣！最喜欢老婆/主人惹~`,
        timestamp: "刚刚",
        isUser: false
      };
      if (!chatHistories[char.id]) chatHistories[char.id] = [];
      chatHistories[char.id].push(bubble);

      renderTaobao();
      renderAffectionList();
      showIosToast(`成功把 [${p.name}] 赠送给了 ${char.name}！好感度大涨，对方给您发来了贴心私信。`, "check-circle");
    }

    // APP: MEITUAN FOOD DELIVERY

    function renderMeituan() {
      document.getElementById("meituan-header-balance").innerText = `当前可用余额: ¥${walletBalance.toFixed(2)}`;
      const container = document.getElementById("meituan-food-list");
      if (!container) return;
      const htmlArr = [];

      (MEITUAN_FOODS || []).forEach(food => {
        htmlArr.push(`
          <div class="bg-white rounded-2xl p-3 border border-slate-100 shadow-sm flex items-center justify-between">
            <div class="max-w-[70%]">
              <span class="font-extrabold text-[10px] text-slate-800 block">${food.name}</span>
              <p class="text-[8px] text-slate-400 mt-0.5">${food.desc}</p>
            </div>
            <div class="text-right flex flex-col items-end gap-1.5 shrink-0">
              <span class="text-xs font-black text-[#FFD000] drop-shadow-sm filter brightness-75">¥${food.price}</span>
              <div class="flex gap-1">
                <button onclick="orderMeituan('${food.id}', 'mimi')" class="px-2 py-1 bg-amber-400 hover:bg-amber-500 text-black text-[7px] font-bold rounded-lg cursor-pointer">送给咪</button>
                <button onclick="orderMeituan('${food.id}', 'star')" class="px-2 py-1 bg-slate-200 hover:bg-slate-300 text-slate-700 text-[7px] font-bold rounded-lg cursor-pointer">送阿星</button>
              </div>
            </div>
          </div>
        `);
      });
      container.innerHTML = htmlArr.join("") || '<p class="text-center text-[9px] text-slate-400 py-6">暂无外卖商品</p>';
    }

    function orderMeituan    function orderMeituan(foodId, charId) {
      const food = (MEITUAN_FOODS || []).find(f => f && f.id === foodId);
      if (!food) {
        showIosToast("菜品不存在或已下架。", "check-circle");
        return;
      }
      const char = (INITIAL_CHARACTERS || []).find(c => c && c.id === charId) || {
        id: charId,
        name: charId || "角色",
        avatar: ""
      };

      if (walletBalance < food.price) {
        showIosToast("可用余额不足，美团骑手拒绝配送！请前往支付宝领钱！", "check-circle");
        return;
      }

      walletBalance -= food.price;
      npcAffection[charId] = (npcAffection[charId] || 0) + food.affectionBoost;
      transactions.push(`美团闪送外卖 [${food.name}] -¥${food.price.toFixed(2)}`);
      saveState();

      // Trigger automatic appreciate chat room message
      const appreciateBubble = {
        senderId: char.id,
        senderName: char.name,
        senderAvatar: char.avatar,
        content: `（惊喜地捧住奶茶/咖啡）呜哇！是外卖小哥刚刚送上门来的「${food.name}」耶！竟然是老婆/学长送给我的！正在暖暖地喝着呢，好感度瞬间暴增噢~ 🩷`,
        timestamp: "刚刚",
        isUser: false
      };
      if (!chatHistories[char.id]) chatHistories[char.id] = [];
      chatHistories[char.id].push(appreciateBubble);

      renderMeituan();
      renderAffectionList();

      showIosToast(`美团闪送派单成功！骑手正骑着风火轮将 [${food.name}] 飞速送至 ${char.name} 家中！好感度+${food.affectionBoost}`, "check-circle");
    }

    // APP: JINJIANG NOVEL STORY READER

    function renderJinjiang() {
      const container = document.getElementById("jinjiang-container");
      if (!container) return;

      if (activeJinjiangView === "shelf") {
        // Shelf mode
        const htmlArr = [];
        (NOVEL_STORY_CHAPTERS || []).forEach((ch, idx) => {
          htmlArr.push(`
            <div onclick="openJinjiangChapter(${idx})" class="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm flex items-center justify-between mb-3 cursor-pointer hover:bg-emerald-50/10 transition-all select-none">
              <div class="flex items-center gap-3">
                <div class="w-8 h-8 rounded-full bg-emerald-500 text-white flex items-center justify-center font-bold font-pixel text-xs">
                  ${idx + 1}
                </div>
                <div>
                  <span class="font-extrabold text-[11px] text-slate-800 block">${ch.title}</span>
                  <span class="text-[8px] text-slate-400 mt-0.5">作者: 晋江特约写手</span>
                </div>
              </div>
              <i data-lucide="chevron-right" class="w-4 h-4 text-emerald-500"></i>
            </div>
          `);
        });
        container.innerHTML = htmlArr.join("") || '<p class="text-center text-[9px] text-slate-400 py-6">暂无章节</p>';
        lucide.createIcons();
      } else {
        // Reader view mode
        const ch = (NOVEL_STORY_CHAPTERS || [])[activeJinjiangBookIndex];
        if (!ch) {
          container.innerHTML = '<p class="text-center text-[9px] text-slate-400 py-6">章节不存在</p>';
          return;
        }

        let bgStyle = "bg-amber-50 text-slate-800"; // parchment
        if (jinjiangTheme === "day") bgStyle = "bg-white text-slate-800 border border-slate-100";
        else if (jinjiangTheme === "night") bgStyle = "bg-slate-900 text-slate-200";

        const linesHtml = (ch.lines || []).map(line => `
          <p class="mb-3 leading-relaxed tracking-wide font-medium" style="font-size: ${jinjiangFontSize}px;">
            ${line}
          </p>
        `).join("");

        const readerHtml = `
          <div class="space-y-3">
            <div class="flex justify-between items-center shrink-0">
              <button onclick="setJinjiangView('shelf')" class="text-[9px] font-bold text-emerald-600 bg-emerald-50 border border-emerald-100 px-2.5 py-1 rounded-full flex items-center gap-1">
                <i data-lucide="arrow-left" class="w-3 h-3"></i>
                <span>返回书架</span>
              </button>
              
              <!-- Font adjust controls -->
              <div class="flex items-center gap-1.5 bg-slate-100 rounded-full p-1 border border-slate-200">
                <button onclick="adjustJinjiangFont(-1)" class="w-6 h-6 bg-white text-xs font-bold rounded-full border border-slate-200 flex items-center justify-center">-</button>
                <span class="text-[9px] font-bold text-slate-500 w-5 text-center">${jinjiangFontSize}</span>
                <button onclick="adjustJinjiangFont(1)" class="w-6 h-6 bg-white text-xs font-bold rounded-full border border-slate-200 flex items-center justify-center">+</button>
              </div>
            </div>

            <!-- Reading canvas card -->
            <div class="rounded-2xl p-4 shadow-inner min-h-[350px] transition-all overflow-y-auto no-scrollbar ${bgStyle}">
              <h2 class="font-extrabold text-[12px] border-b border-slate-300/20 pb-2 mb-4 text-center">${ch.title}</h2>
              ${linesHtml}
            </div>

            <!-- Reading themes selectors -->
            <div class="flex items-center justify-around py-1.5 bg-white border border-slate-100 rounded-xl text-[8px] font-bold text-slate-500 select-none">
              <button onclick="changeJinjiangTheme('parchment')" class="px-2.5 py-1 rounded-full ${jinjiangTheme === 'parchment' ? 'bg-[#009E96] text-white' : 'bg-amber-50'} border border-slate-200">羊皮纸</button>
              <button onclick="changeJinjiangTheme('day')" class="px-2.5 py-1 rounded-full ${jinjiangTheme === 'day' ? 'bg-[#009E96] text-white' : 'bg-white'} border border-slate-200">明亮白</button>
              <button onclick="changeJinjiangTheme('night')" class="px-2.5 py-1 rounded-full ${jinjiangTheme === 'night' ? 'bg-[#009E96] text-white' : 'bg-slate-950 text-slate-400'} border border-slate-800">极夜黑</button>
            </div>
          </div>
        `;
        container.innerHTML = readerHtml;
        lucide.createIcons();
      }
    }

    function setJinjiangView(view) {
      activeJinjiangView = view;
      renderJinjiang();
    }

    function openJinjiangChapter(idx) {
      activeJinjiangBookIndex = idx;
      activeJinjiangView = "reader";
      renderJinjiang();
    }

    function adjustJinjiangFont(delta) {
      jinjiangFontSize = Math.min(20, Math.max(9, jinjiangFontSize + delta));
      renderJinjiang();
    }

    function changeJinjiangTheme(theme) {
      jinjiangTheme = theme;
      renderJinjiang();
    }

    // APP: SETTINGS PAGE
