// ==UserScript==
// @name         插件整合版
// @namespace    http://tampermonkey.net/
// @version      3.2.0
// @description  整合版：手动功能+挂机功能+额外功能+操作日志 - 支持响应式适配
// @author       脚本整合
// @match        https://*/*
// @grant        none
// @run-at       document-end
// ==/UserScript==

(function() {
    'use strict';

    // ===================== 1. 基础配置和状态管理 =====================
    const config = {
        ui: {
            colors: {
                primary: '#3b82f6',
                success: '#10b981',
                error: '#ef4444',
                warning: '#f59e0b',
                dark: '#1e293b',
                lightDark: '#334155',
                text: '#f8fafc',
                textLight: '#94a3b8'
            },
            zIndex: 9999
        },
        // 手动功能配置
        manual: {
            arena: { enabled: false, count: 3, targetId: 0, delay: 1200 },
            chest: { enabled: false, count: 1, quantity: 1, type: 2001, delay: 1000 },
            fishing: { enabled: false, count: 1, quantity: 1, type: 1, delay: 1000 },
            recruit: { enabled: false, count: 1, quantity: 1, type: 3, delay: 1000 },
            upgradeStar: { enabled: false, delay: 1000 },
            tower: { enabled: false, delay: 1000 }
        },
        // 挂机功能配置
        enhanced: {
            salt: { enabled: false, interval: 6, claimEnabled: true },
            tower: { enabled: false, interval: 4 },
            daily: { enabled: false, interval: 24 }  // 改为24小时一次
        },
        // 每日任务配置（包含奖励领取）
        dailyTasks: {
            share: true,
            mail: true,
            boss: true,
            box: true,
            recruit: true,
            gold: true,
            fish: true,
            legion: true,
            arena: true,
            friend: true,
            login: true,
            discount: true,
            privilege: true,
            market: true,
            // 新增奖励领取选项
            rewardDaily: true,
            rewardWeek: true
        },
        // 额外功能
        extra: {
            answer: { enabled: false }
        },
        activeModule: 'arena'
    };

    // 任务指令映射表
    const taskCommands = {
        chest: {
            2001: { name: '木质宝箱', cmd: 'item_openbox', params: (q) => ({ itemId: 2001, number: q }) },
            2002: { name: '青铜宝箱', cmd: 'item_openbox', params: (q) => ({ itemId: 2002, number: q }) },
            2003: { name: '黄金宝箱', cmd: 'item_openbox', params: (q) => ({ itemId: 2003, number: q }) },
            2004: { name: '铂金宝箱', cmd: 'item_openbox', params: (q) => ({ itemId: 2004, number: q }) },
            2005: { name: '钻石宝箱', cmd: 'item_openbox', params: (q) => ({ itemId: 2005, number: q }) }
        },
        fishing: {
            1: { name: '普通钓鱼', cmd: 'artifact_lottery', params: (q) => ({ lotteryNumber: q, newFree: true, type: 1 }) },
            2: { name: '高级钓鱼', cmd: 'artifact_lottery', params: (q) => ({ lotteryNumber: q, newFree: true, type: 2 }) }
        },
        recruit: {
            3: { name: '免费招募', cmd: 'hero_recruit', params: (q) => ({ byClub: false, recruitNumber: q, recruitType: 3 }) },
            1: { name: '付费招募', cmd: 'hero_recruit', params: (q) => ({ byClub: false, recruitNumber: q, recruitType: 1 }) }
        }
    };

    // 答题题库（示例题目，您可以根据需要添加完整题库）
    const answerTiku = {
        '「闭月」是貂蝉的代称？': 1,
        '蔡文姬擅长音律？': 1,
        '曹仁被称为「天人将军」？': 1,
        '「常胜将军」指代赵云？': 1,
        '「赤壁之战」中是黄盖建策火攻？': 1,
        '大乔为孙策之妻？': 1,
        '《咸鱼之王》里咸将蔡文姬只能通过开宝箱获取？': 1,
        '《咸鱼之王》里「咸神火把」的持续时间为30分钟？': 1,
        '《咸鱼之王》里「木质宝箱」每开一个可以获取1宝箱积分？': 1,
        // ... 您可以在此处添加完整的题库
    };

    // 任务状态管理
    window.taskIntervals = {};
    window.taskPaused = {};
    window.uiState = {
        collapsed: false,
        activeTab: "manual"
    };

    // ===================== 2. 工具函数 =====================
    function showTip(text, type = 'info') {
        const tip = document.createElement('div');
        tip.className = 'arena-tip';
        tip.textContent = text;
        let bg = config.ui.colors.primary;
        if (type === 'success') bg = config.ui.colors.success;
        if (type === 'error') bg = config.ui.colors.error;
        if (type === 'warning') bg = config.ui.colors.warning;
        
        tip.style.cssText = `
            position: fixed; bottom: 30px; left: 50%; transform: translateX(-50%);
            background: ${bg}; color: white; padding: 8px 14px; border-radius: 6px;
            font-family: 'Microsoft YaHei', sans-serif; font-size: 13px; z-index: ${config.ui.zIndex + 1};
            box-shadow: 0 4px 12px rgba(0,0,0,0.15); white-space: nowrap; opacity: 0; transition: opacity 0.3s ease;
            max-width: 90vw; text-overflow: ellipsis; overflow: hidden;
        `;
        document.body.appendChild(tip);
        setTimeout(() => tip.style.opacity = '1', 10);
        setTimeout(() => { tip.style.opacity = '0'; setTimeout(() => tip.remove(), 300); }, 3000);
    }

    function logMessage(content, type = 'info', progress = '') {
        const logContainer = document.getElementById('arenaLogContainer');
        if (!logContainer) return;
        const logItem = document.createElement('div');
        logItem.className = `arena-log-item arena-log-${type}`;
        const time = new Date().toLocaleTimeString('zh-CN', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
        logItem.textContent = progress ? `[${time}] [${progress}] ${content}` : `[${time}] ${content}`;
        
        let color = config.ui.colors.text;
        if (type === 'success') color = config.ui.colors.success;
        if (type === 'error') color = config.ui.colors.error;
        if (type === 'warning') color = config.ui.colors.warning;
        if (type === 'summary') color = config.ui.colors.success;
        
        logItem.style.cssText = `
            margin: 3px 0; padding: 3px 6px; border-radius: 4px; color: ${color};
            font-size: 12px; line-height: 1.4; font-family: 'Consolas', monospace;
            word-wrap: break-word; white-space: normal;
        `;
        if (type === 'summary') {
            logItem.style.fontWeight = 'bold';
            logItem.style.marginTop = '8px';
            logItem.style.background = `${config.ui.colors.success}10`;
            logItem.style.borderLeft = `3px solid ${config.ui.colors.success}`;
        }
        logContainer.appendChild(logItem);
        logContainer.scrollTop = logContainer.scrollHeight;
    }

    function createButton(text, onClick, isPrimary = false, className = '') {
        const btn = document.createElement('button');
        btn.textContent = text;
        btn.className = className;
        btn.style.cssText = `
            padding: 6px 12px; border-radius: 6px; border: none; 
            font-size: 12px; font-weight: 500; cursor: pointer; 
            transition: all 0.2s ease; font-family: 'Microsoft YaHei', sans-serif; 
            box-shadow: 0 2px 5px rgba(0,0,0,0.2);
            ${isPrimary ? `background: ${config.ui.colors.primary}; color: white;` : `background: ${config.ui.colors.lightDark}; color: ${config.ui.colors.text};`}
        `;
        btn.addEventListener('mouseover', () => btn.style.transform = 'translateY(-1px)');
        btn.addEventListener('mouseout', () => btn.style.transform = 'translateY(0)');
        btn.addEventListener('click', (e) => { 
            e.preventDefault();
            e.stopPropagation(); 
            onClick(e); 
        });
        return btn;
    }

    function createCheckbox(labelText, checked = false, onChange) {
        const container = document.createElement('div');
        container.style.cssText = `display: flex; align-items: center; gap: 7px; cursor: pointer; margin-bottom: 8px;`;
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.checked = checked;
        checkbox.style.cssText = `width: 16px; height: 16px; cursor: pointer; accent-color: ${config.ui.colors.primary};`;
        const label = document.createElement('span');
        label.textContent = labelText;
        label.style.cssText = `color: ${config.ui.colors.text}; font-size: 13px;`;
        container.appendChild(checkbox);
        container.appendChild(label);
        checkbox.addEventListener('change', (e) => { 
            e.preventDefault();
            e.stopPropagation(); 
            onChange(checkbox.checked); 
        });
        return container;
    }

    // 任务控制函数
    function setIntervalEx(taskKey, callback, timeout) {
        if (window.taskIntervals[taskKey]) clearInterval(window.taskIntervals[taskKey]);
        window.taskPaused[taskKey] = false;

        const taskWrapper = async () => {
            if (window.taskPaused[taskKey]) {
                console.log(`🔸 [${taskKey}] 任务已暂停，跳过本次执行`);
                updateTaskStatusUI();
                return;
            }
            await callback();
        };

        taskWrapper();
        window.taskIntervals[taskKey] = setInterval(taskWrapper, timeout);
        updateTaskStatusUI();
    }

    function stopTaskInterval(taskKey) {
        if (window.taskIntervals[taskKey]) {
            clearInterval(window.taskIntervals[taskKey]);
            delete window.taskIntervals[taskKey];
            delete window.taskPaused[taskKey];
            updateTaskStatusUI();
        }
    }

    function toggleTaskPause(taskKey) {
        if (!window.taskIntervals[taskKey]) return;
        window.taskPaused[taskKey] = !window.taskPaused[taskKey];
        updateTaskStatusUI();
        showTip(`[${getTaskNameByKey(taskKey)}]任务已${window.taskPaused[taskKey] ? '暂停' : '恢复'}`);
    }

    function getTaskNameByKey(taskKey) {
        const taskMap = {
            'salt': '盐罐自动化',
            'tower': '咸将塔爬塔',
            'daily': '每日任务'
        };
        return taskMap[taskKey] || taskKey;
    }

    function updateTaskStatusUI() {
        const taskKeys = ['salt', 'tower', 'daily'];
        taskKeys.forEach(taskKey => {
            const statusEl = document.getElementById(`status-${taskKey}`);
            const btnPause = document.getElementById(`pause-${taskKey}`);
            if (!statusEl) return;

            if (!window.taskIntervals[taskKey]) {
                statusEl.textContent = '未运行';
                statusEl.className = 'task-status';
                if (btnPause) btnPause.textContent = '暂停';
            } else if (window.taskPaused[taskKey]) {
                statusEl.textContent = '已暂停';
                statusEl.className = 'task-status paused';
                if (btnPause) btnPause.textContent = '恢复';
            } else {
                statusEl.textContent = '运行中';
                statusEl.className = 'task-status running';
                if (btnPause) btnPause.textContent = '暂停';
            }
        });
    }

    function delay(seconds) {
        return new Promise(resolve => setTimeout(resolve, seconds * 1000));
    }
    // ===================== 3. 核心功能逻辑 =====================
    // 3.1 手动功能 - 完全沿用原代码
    async function executeArenaTask(mod) {
        if (!mod.enabled) { showTip('请先启用竞技场自动化', 'warning'); return; }
        if (!window.ws || !window.ws.sendAsync) {
            showTip('无可用WebSocket连接，无法执行', 'error');
            logMessage('WebSocket连接缺失', 'error');
            return;
        }
        
        showTip(`开始竞技场战斗（${mod.count}次）`, 'success');
        logMessage(`竞技场战斗启动：${mod.count}次，目标ID：${mod.targetId}，延迟：${mod.delay}ms`);
        let success = 0;
        
        try {
            for (let i = 1; i <= mod.count; i++) {
                const progress = `轮次 ${i}/${mod.count}`;
                logMessage(`===== ${progress} =====`, 'info');
                showTip(`执行${progress}`, 'info');
                try {
                    logMessage('1/3：请求目标角色ID...', 'info', progress);
                    const msg1 = window.g_utils?.bon?.encode 
                        ? { ack: 0, body: window.g_utils.bon.encode({ refresh: false }), cmd: 'arena_getareatarget', seq: Date.now(), time: Date.now() }
                        : { ack: 0, cmd: 'arena_getareatarget', params: { refresh: false }, seq: Date.now(), time: Date.now() };
                    const res1 = await window.ws.sendAsync(msg1);
                    const roleId = res1?._rawData?.roleList?.[0]?.roleId || mod.targetId;
                    if (!roleId) throw new Error(`未获取到角色ID（响应：${JSON.stringify(res1?._rawData || '无')}`);
                    logMessage(`1/3：角色ID获取成功（${roleId}）`, 'success', progress);
                    logMessage(`2/3：发起战斗（目标：${roleId}）...`, 'info', progress);
                    const msg2 = window.g_utils?.bon?.encode 
                        ? { ack: 0, body: window.g_utils.bon.encode({ targetId: roleId }), cmd: 'fight_startareaarena', seq: Date.now(), time: Date.now() }
                        : { ack: 0, cmd: 'fight_startareaarena', params: { targetId: roleId }, seq: Date.now(), time: Date.now() };
                    const res2 = await window.ws.sendAsync(msg2);
                    if (res2?.code !== 0) throw new Error(`战斗请求失败（错误码：${res2?.code || '未知'}`);
                    logMessage('2/3：战斗请求成功', 'success', progress);
                    logMessage('3/3：获取战斗结果与排名...', 'info', progress);
                    const msg3 = window.g_utils?.bon?.encode 
                        ? { ack: 0, body: window.g_utils.bon.encode({ rankType: 0 }), cmd: 'arena_getarearank', seq: Date.now(), time: Date.now() }
                        : { ack: 0, cmd: 'arena_getarearank', params: { rankType: 0 }, seq: Date.now(), time: Date.now() };
                    const res3 = await window.ws.sendAsync(msg3);
                    if (res3?.code !== 0) throw new Error(`获取排名失败（错误码：${res3?.code || '未知'}`);
                    logMessage('3/3：战斗完成，排名获取成功', 'success', progress);
                    success++;
                    showTip(`${progress} 成功`, 'success');
                } catch (err) {
                    logMessage(`本轮失败：${err.message || '未知错误'}`, 'error', progress);
                    showTip(`${progress} 失败：${err.message || '未知错误'}`, 'error');
                }
                if (i < mod.count) {
                    logMessage(`等待${mod.delay}ms后执行下一轮...`, 'info', progress);
                    await new Promise(resolve => setTimeout(resolve, mod.delay));
                }
            }
            const summary = `竞技场战斗完成！总轮次：${mod.count}，成功：${success}，失败：${mod.count - success}`;
            logMessage(summary, 'summary');
            showTip(summary, 'success');
        } catch (error) {
            logMessage(`竞技场任务执行出错: ${error.message}`, 'error');
            showTip('竞技场任务执行出错', 'error');
        }
    }

    async function executeGenericTask(moduleType, moduleName, mod) {
        if (!mod.enabled) { showTip(`请先启用${moduleName}自动化`, 'warning'); return; }
        if (!window.ws || !window.ws.sendAsync) {
            showTip('无可用WebSocket连接，无法执行', 'error');
            logMessage('WebSocket连接缺失', 'error');
            return;
        }
        
        const taskCfg = taskCommands[moduleType][mod.type];
        if (!taskCfg) { showTip(`无效的${moduleName}类型`, 'error'); return; }
        const total = mod.count * mod.quantity;
        
        showTip(`开始${taskCfg.name}（${mod.count}次×${mod.quantity}个）`, 'success');
        logMessage(`${taskCfg.name}启动：${mod.count}次，每次${mod.quantity}个，总计${total}个，延迟：${mod.delay}ms`);
        let success = 0;
        
        try {
            for (let i = 1; i <= mod.count; i++) {
                const progress = `轮次 ${i}/${mod.count}`;
                logMessage(`===== ${progress} =====`, 'info');
                showTip(`执行${progress}`, 'info');
                try {
                    const params = taskCfg.params(mod.quantity);
                    const msg = window.g_utils?.bon?.encode 
                        ? { ack: 0, body: window.g_utils.bon.encode(params), cmd: taskCfg.cmd, seq: Date.now(), time: Date.now() }
                        : { ack: 0, cmd: taskCfg.cmd, params: params, seq: Date.now(), time: Date.now() };
                    logMessage(`发送命令：${JSON.stringify(msg)}`, 'info', progress);
                    const res = await window.ws.sendAsync(msg);
                    logMessage(`收到响应：${JSON.stringify(res)}`, 'info', progress);
                    const isSuccess = (res?.code === 0 || res?.ack === 0 || (!res?.code && !res?.ack)) && !res?.resp?.error;
                    if (isSuccess) {
                        logMessage(`${taskCfg.name}成功（数量：${mod.quantity}）`, 'success', progress);
                        success++;
                        showTip(`${progress} 成功`, 'success');
                    } else {
                        throw new Error(`执行失败（错误码：${res?.code || res?.ack || '未知'}，信息：${res?.resp?.error || '无'}`);
                    }
                } catch (err) {
                    logMessage(`本轮失败：${err.message || '未知错误'}`, 'error', progress);
                    showTip(`${progress} 失败：${err.message || '未知错误'}`, 'error');
                }
                if (i < mod.count) {
                    logMessage(`等待${mod.delay}ms后执行下一轮...`, 'info', progress);
                    await new Promise(resolve => setTimeout(resolve, mod.delay));
                }
            }
            const summary = `${taskCfg.name}完成！总次数：${mod.count}，成功：${success}，总计完成：${success * mod.quantity}个`;
            logMessage(summary, 'summary');
            showTip(summary, 'success');
        } catch (error) {
            logMessage(`${moduleName}任务执行出错: ${error.message}`, 'error');
            showTip(`${moduleName}任务执行出错', 'error`);
        }
    }

    async function executeUpgradeStarTask(mod) {
        if (!mod.enabled) { showTip('请先启用升星', 'warning'); return; }
        if (!window.ws || !window.ws.sendAsync) {
            showTip('无可用WebSocket连接，无法执行', 'error');
            logMessage('WebSocket连接缺失', 'error');
            return;
        }
        
        const heroIds = [
            ...Array.from({ length: 20 }, (_, i) => 101 + i),
            ...Array.from({ length: 28 }, (_, i) => 201 + i),
            ...Array.from({ length: 14 }, (_, i) => 301 + i)
        ];
        
        showTip('开始升星', 'success');
        logMessage('升星任务启动');
        
        try {
            for (const heroId of heroIds) {
                let skip = false;
                for (let i = 1; i <= 10; i++) {
                    try {
                        const msg = window.g_utils?.bon?.encode 
                            ? { ack: 0, body: window.g_utils.bon.encode({ heroId }), cmd: 'hero_heroupgradestar', seq: Date.now(), time: Date.now() }
                            : { ack: 0, cmd: 'hero_heroupgradestar', params: { heroId }, seq: Date.now(), time: Date.now() };
                        const res = await window.ws.sendAsync(msg);
                        const logType = res?.code === 0 ? 'success' : 'error';
                        logMessage(`英雄ID:${heroId} 升星第${i}/10次`, logType);
                        if (res?.code !== 0) throw new Error('升星失败');
                    } catch (err) {
                        logMessage(`英雄ID:${heroId} 升星第${i}/10次失败，跳过剩余次数`, 'error');
                        skip = true;
                        break;
                    }
                    await new Promise(resolve => setTimeout(resolve, mod.delay));
                }
                if (skip) continue;
            }
            
            showTip('英雄升星完成，开始图鉴升星', 'success');
            logMessage('英雄升星全部完成');
            
            for (const heroId of heroIds) {
                let skip = false;
                for (let i = 1; i <= 10; i++) {
                    try {
                        const msg = window.g_utils?.bon?.encode 
                            ? { ack: 0, body: window.g_utils.bon.encode({ heroId }), cmd: 'book_upgrade', seq: Date.now(), time: Date.now() }
                            : { ack: 0, cmd: 'book_upgrade', params: { heroId }, seq: Date.now(), time: Date.now() };
                        const res = await window.ws.sendAsync(msg);
                        const logType = res?.code === 0 ? 'success' : 'error';
                        logMessage(`英雄ID:${heroId} 图鉴升星第${i}/10次`, logType);
                        if (res?.code !== 0) throw new Error('图鉴升星失败');
                    } catch (err) {
                        logMessage(`英雄ID:${heroId} 图鉴升星第${i}/10次失败，跳过剩余次数`, 'error');
                        skip = true;
                        break;
                    }
                    await new Promise(resolve => setTimeout(resolve, mod.delay));
                }
                if (skip) continue;
            }
            
            showTip('图鉴升星完成，开始领取奖励', 'success');
            logMessage('图鉴升星全部完成');
            
            let rewardSkip = false;
            for (let i = 1; i <= 10; i++) {
                try {
                    const msg = window.g_utils?.bon?.encode 
                        ? { ack: 0, body: window.g_utils.bon.encode({}), cmd: 'book_claimpointreward', seq: Date.now(), time: Date.now() }
                        : { ack: 0, cmd: 'book_claimpointreward', params: {}, seq: Date.now(), time: Date.now() };
                    const res = await window.ws.sendAsync(msg);
                    const logType = res?.code === 0 ? 'success' : 'error';
                    logMessage(`领取图鉴奖励第${i}/10次`, logType);
                    if (res?.code !== 0) throw new Error('领取奖励失败');
                } catch (err) {
                    logMessage(`领取图鉴奖励第${i}/10次失败，跳过剩余次数`, 'error');
                    rewardSkip = true;
                    break;
                }
                await new Promise(resolve => setTimeout(resolve, mod.delay));
            }
            
            showTip('升星全部完成', 'success');
            logMessage('升星任务全部完成', 'summary');
        } catch (error) {
            logMessage(`升星任务执行出错: ${error.message}`, 'error');
            showTip('升星任务执行出错', 'error');
        }
    }

    async function executeTowerTask(mod) {
        if (!mod.enabled) { showTip('请先启用爬塔自动化', 'warning'); return; }
        
        try {
            window.__require('SubRole');
            window.__require('TipsManager');
            window.__require('data-index');
            window.__require('ServerData');
        } catch (err) {
            showTip('爬塔依赖模块缺失，无法执行', 'error');
            logMessage('爬塔依赖模块缺失：' + err.message, 'error');
            return;
        }

        showTip('开始自动爬塔', 'success');
        logMessage(`自动爬塔启动：每步延迟${mod.delay/1000}秒`);

        const executeCurrent = async (opName, callback) => {
            try {
                const TipsManager = window.__require('TipsManager');
                const dataIndex = window.__require('data-index');
                const ServerData = window.__require('ServerData');
                await callback(dataIndex, ServerData.ROLE, '当前号');
                TipsManager.SHOW_TIP(`${opName}完成!`);
                logMessage(`${opName}完成!`, 'success');
                showTip(`${opName}完成!`, 'success');
            } catch (err) {
                const TipsManager = window.__require('TipsManager');
                TipsManager.SHOW_TIP(`${opName}出错: ${err}`);
                logMessage(`${opName}出错: ${err.message}`, 'error');
                showTip(`${opName}出错!`, 'error');
                throw err;
            }
        };

        try {
            await executeCurrent('自动爬塔', async (iso, role, account) => {
                if (role.levelId <= 50) {
                    logMessage('角色等级≤50，不满足爬塔条件', 'warning');
                    showTip('角色等级≤50，无法爬塔', 'warning');
                    return;
                }
                await iso.TowerService.getInfo({});
                for (let counter = 0; counter <= 30; counter++) {
                    if (role.tower.energy <= 0) {
                        logMessage('爬塔体力耗尽，停止爬塔', 'info');
                        showTip('爬塔体力耗尽', 'info');
                        break;
                    }
                    if (role.tower.id % 10 == 0) {
                        const rewardId = role.tower.id / 10;
                        if (!role.tower.reward[rewardId]) {
                            logMessage(`${account}领取咸将塔第${rewardId}-10层通关奖励`, 'info');
                            await iso.TowerService.claimReward({ rewardId: rewardId });
                        }
                    }
                    if (role.tower.id >= 4500) {
                        logMessage('已达到4500层上限，停止爬塔', 'info');
                        showTip('已达4500层上限', 'info');
                        return;
                    }
                    const towerIdx = Math.floor(role.tower.id / 10) + 1;
                    const layerIdx = (role.tower.id + 1) % 10 || 10;
                    const logMsg = `${account}挑战咸将塔第${towerIdx}-${layerIdx}层, 体力: ${role.tower.energy} => ${role.tower.energy - 1}`;
                    logMessage(logMsg, 'info');
                    showTip(`挑战第${towerIdx}-${layerIdx}层`, 'info');
                    await iso.FightService.startTower({});
                    await delay(mod.delay/1000);
                }
            });
            logMessage('自动爬塔任务完成（已循环30次或触发停止条件）', 'summary');
            showTip('自动爬塔完成', 'success');
        } catch (error) {
            logMessage('自动爬塔执行出错: ' + error.message, 'error');
            showTip('爬塔出错，请查看日志', 'error');
        }
    }
    // 3.2 挂机功能
    async function saltJarTask() {
        try {
            const dataIndex = window.__require('data-index');
            logMessage('开始自动续罐任务', 'info');
            
            await dataIndex.BottleHelperService.stop({ bottleType: -1 });
            logMessage('停止罐子成功', 'success');
            await delay(1);
            
            await dataIndex.BottleHelperService.start({ bottleType: -1 });
            logMessage('启动罐子成功', 'success');
            await delay(3);

            // 收菜加钟功能
            await dataIndex.SystemService.claimHangUpReward({});
            logMessage('收菜成功', 'success');
            await delay(1);
            
            // 4次分享加钟
            for (let i = 0; i < 4; i++) {
                await dataIndex.SystemService.myShareCallback({ isSkipShareCard: true, type: 2 });
                logMessage(`第${i+1}次分享加钟成功`, 'success');
                await delay(1);
            }

            if (config.enhanced.salt.claimEnabled) {
                await dataIndex.BottleHelperService.claim({});
                logMessage('收罐成功', 'success');
                logMessage('自动续罐&收罐&收菜加钟任务完成', 'success');
            } else {
                logMessage('自动续罐&收菜加钟任务完成（未收罐）', 'success');
            }
        } catch (error) {
            logMessage(`盐罐任务出错: ${error.message}`, 'error');
        }
    }

    async function enhancedTowerTask() {
        try {
            const dataIndex = window.__require('data-index');
            const ServerData = window.__require('ServerData');
            const role = ServerData.ROLE;
            
            if (role.levelId <= 50 || role.tower.id >= 4500) {
                logMessage('角色等级≤50或已达到4500层，跳过爬塔', 'warning');
                return;
            }
            
            logMessage('开始自动爬塔任务', 'info');
            await dataIndex.TowerService.getInfo({});
            
            for (let counter = 0; counter <= 30 && role.tower.energy > 0; counter++) {
                if (role.tower.id % 10 === 0) {
                    const rewardId = role.tower.id / 10;
                    if (!role.tower.reward[rewardId]) {
                        logMessage(`领取咸将塔第${rewardId}-10层奖励`);
                        await dataIndex.TowerService.claimReward({ rewardId });
                        await delay(1);
                    }
                }
                
                const towerIdx = Math.floor(role.tower.id / 10) + 1;
                const layerIdx = (role.tower.id + 1) % 10 || 10;
                logMessage(`挑战咸将塔第${towerIdx}-${layerIdx}层，体力：${role.tower.energy}`);
                await dataIndex.FightService.startTower({});
                await delay(2);
            }
            
            logMessage('自动爬塔任务完成', 'success');
        } catch (error) {
            logMessage(`自动爬塔任务出错: ${error.message}`, 'error');
        }
    }

    async function dailyEnhancedTask() {
        try {
            const dataIndex = window.__require('data-index');
            logMessage('开始每日任务', 'info');

            // 分享领火把
            if (config.dailyTasks.share) {
                await dataIndex.SystemService.myShareCallback({ isSkipShareCard: false, type: 1 });
                logMessage('分享领火把完成', 'success');
                await delay(1);
            }

            // 领取邮件奖励
            if (config.dailyTasks.mail) {
                await dataIndex.MailService.claimAllAttachment({ category: 0 });
                logMessage('领取邮件奖励完成', 'success');
                await delay(1);
            }

            // 好友金币
            if (config.dailyTasks.friend) {
                await dataIndex.FriendService.batch({ friendId: 0 });
                logMessage('领取好友金币完成', 'success');
                await delay(1);
            }

            // 俱乐部签到
            if (config.dailyTasks.legion) {
                await dataIndex.LegionService.signIn({});
                logMessage('俱乐部签到完成', 'success');
                await delay(1);
            }

            // 登录奖励
            if (config.dailyTasks.login) {
                try {
                    await dataIndex.SystemService.signInReward({});
                    logMessage('领取登录奖励完成', 'success');
                } catch (err) {
                    if (err.message.includes('已领取')) {
                        logMessage('登录奖励已领取', 'info');
                    } else {
                        throw err;
                    }
                }
                await delay(1);
            }

            // 特惠礼包
            if (config.dailyTasks.discount) {
                try {
                    await dataIndex.DiscountService.claimReward({ discountId: 1 });
                    logMessage('领取特惠礼包完成', 'success');
                } catch (err) {
                    if (err.message.includes('已领取')) {
                        logMessage('特惠礼包已领取', 'info');
                    } else {
                        throw err;
                    }
                }
                await delay(1);
            }

            // 特权卡奖励
            if (config.dailyTasks.privilege) {
                try {
                    const cardTypes = [1, 2];
                    for (const cardId of cardTypes) {
                        await dataIndex.CardService.claimReward({ cardId });
                        logMessage(`领取${cardId === 1 ? '月卡' : '终身卡'}奖励完成`, 'success');
                        await delay(1);
                    }
                } catch (err) {
                    if (err.message.includes('未激活')) {
                        logMessage('特权卡未激活', 'info');
                    } else {
                        throw err;
                    }
                }
            }

            // 黑市购买
            if (config.dailyTasks.market) {
                try {
                    const marketData = await dataIndex.MarketService.getMarketGoods({ marketType: 1 });
                    const goodsList = marketData.getData().goodsList;
                    if (goodsList && goodsList.length > 0) {
                        const dailyBuyGoods = [
                            { name: "招募令", maxBuy: 2 },
                            { name: "进阶石", maxBuy: 10 }
                        ];
                        for (const target of dailyBuyGoods) {
                            const goods = goodsList.find(item => item.name.includes(target.name));
                            if (goods) {
                                const buyNum = Math.min(goods.stock, target.maxBuy);
                                if (buyNum > 0) {
                                    await dataIndex.MarketService.buyMarketGoods({
                                        goodsId: goods.id,
                                        buyNum: buyNum,
                                        marketType: 1
                                    });
                                    logMessage(`黑市购买${target.name}×${buyNum}完成`, 'success');
                                    await delay(1);
                                }
                            }
                        }
                    }
                } catch (err) {
                    logMessage(`黑市购买失败: ${err.message}`, 'error');
                }
            }

            const selectedTasks = Object.values(config.dailyTasks).filter(Boolean).length;
            logMessage(`每日任务执行完成（共执行${selectedTasks}个子任务）`, 'success');

            // 新增：每日任务奖励（在每日任务完成后执行）
            if (config.dailyTasks.rewardDaily) {
                logMessage('开始领取每日任务奖励', 'info');
                try {
                    for (let taskId = 1; taskId <= 10; taskId++) {
                        await dataIndex.TaskService.claimDailyPoint({ taskId });
                        logMessage(`领取任务${taskId}积分成功`, 'success');
                        await delay(1);
                    }
                    
                    await dataIndex.TaskService.claimDailyReward({ rewardId: 0 });
                    localStorage.setItem('LAST_DAILY_REWARD', Date.now().toString());
                    logMessage('每日任务奖励领取完成', 'success');
                } catch (error) {
                    logMessage(`每日任务奖励领取出错: ${error.message}`, 'error');
                }
            }

            // 新增：每周任务奖励（在每日任务奖励后执行）
            if (config.dailyTasks.rewardWeek) {
                logMessage('开始领取每周任务奖励', 'info');
                try {
                    await dataIndex.TaskService.claimWeekReward({ rewardId: 0 });
                    localStorage.setItem('LAST_WEEK_REWARD', Date.now().toString());
                    logMessage('每周任务奖励领取完成', 'success');
                } catch (error) {
                    logMessage(`每周任务奖励领取出错: ${error.message}`, 'error');
                }
            }

            logMessage('所有任务执行完成', 'summary');
        } catch (error) {
            logMessage(`每日任务执行出错: ${error.message}`, 'error');
        }
    }

    // 3.3 额外功能 - 答题（使用原答题代码）
    async function answerTask() {
        try {
            const dataIndex = window.__require('data-index');
            logMessage('开始答题任务', 'info');
            
            const data = await dataIndex.StudyService.startGame({});
            const gameData = data.getData();
            const questions = gameData.questionList;
            
            const totalQuestions = Object.keys(answerTiku).length;
            logMessage(`题库总量: ${totalQuestions} 题`, 'info');
            
            for (let i = 0; i < questions.length; i++) {
                const q = questions[i];
                
                logMessage(`收到问题: "${q.question}"`, 'info');
                
                let answer = answerTiku[q.question];
                let foundInTiku = true;
                
                if (answer === undefined) {
                    foundInTiku = false;
                    const cleanQuestion = q.question.replace(/[？?]/g, '').trim();
                    answer = answerTiku[cleanQuestion];
                    
                    if (answer === undefined) {
                        const questionWithMark = q.question.endsWith('?') ? q.question : q.question + '?';
                        answer = answerTiku[questionWithMark];
                    }
                }
                
                if (answer === undefined) {
                    answer = 2;
                    logMessage(`❌ 未在题库中找到答案，使用默认答案: ${answer}`, 'warning');
                    logMessage(`请将以下题目添加到题库: '${q.question}': 1,`, 'error');
                } else {
                    const status = foundInTiku ? "精确匹配" : "模糊匹配";
                    logMessage(`✅ ${status} 答案: ${answer}`, 'success');
                }
                
                logMessage(`问题: ${q.question} -> 最终答案: ${answer}`);
                
                await dataIndex.StudyService.answer({
                    id: gameData.role.study.id,
                    option: [answer],
                    questionId: [q.id]
                });
                await delay(1);
            }
            
            for (let rewardId = 1; rewardId <= 10; rewardId++) {
                await dataIndex.StudyService.claimReward({ rewardId });
                logMessage(`领取答题奖励${rewardId}完成`, 'success');
                await delay(1);
            }
            
            logMessage('答题任务完成', 'success');
        } catch (error) {
            logMessage(`答题任务出错: ${error.message}`, 'error');
        }
    }
    // ===================== 4. UI构建 =====================
    function injectUIStyle() {
        const style = document.createElement('style');
        style.textContent = `
            .shark-panel {
                position: fixed;
                top: 20px;
                right: 20px;
                width: 360px;
                background: rgba(17, 17, 17, 0.95);
                border: 2px solid #3b82f6;
                border-radius: 8px;
                z-index: 999999;
                color: #fff;
                font-family: "Microsoft YaHei", Arial, sans-serif;
                overflow: hidden;
                box-shadow: 0 4px 20px rgba(0,0,0,0.6);
                transition: all 0.3s ease;
            }
            .shark-panel.collapsed {
                width: 60px;
                height: 30px;
            }
            .shark-header {
                background: #1e293b;
                padding: 8px 15px;
                display: flex;
                justify-content: center;
                align-items: center;
                cursor: pointer;
                height: 30px;
                border-bottom: 1px solid #334155;
            }
            .shark-header.collapsed {
                padding: 0;
                background: linear-gradient(45deg, #3b82f6, #60a5fa);
            }
            .shark-title {
                font-size: 14px;
                font-weight: bold;
                color: #fff;
            }
            .shark-title.collapsed {
                font-size: 12px;
            }
            .shark-collapse-btn {
                background: transparent;
                border: none;
                color: #fff;
                cursor: pointer;
                font-size: 16px;
            }
            .shark-tabs {
                display: flex;
                border-bottom: 1px solid #333;
                background: #222;
            }
            .shark-tab {
                flex: 1;
                padding: 8px 10px;
                font-size: 12px;
                cursor: pointer;
                transition: background 0.2s;
                text-align: center;
            }
            .shark-tab.active {
                background: #3b82f6;
                color: #111;
                font-weight: bold;
            }
            .shark-tab:hover:not(.active) {
                background: #333;
            }
            .shark-content {
                padding: 12px;
                max-height: 500px;
                overflow-y: auto;
            }
            .task-card {
                background: #222;
                border-radius: 6px;
                padding: 10px;
                margin-bottom: 8px;
                border-left: 3px solid #3b82f6;
            }
            .task-title {
                font-size: 13px;
                font-weight: bold;
                margin-bottom: 6px;
                display: flex;
                justify-content: space-between;
            }
            .task-status {
                font-size: 11px;
                color: #999;
            }
            .task-status.running {
                color: #10b981;
            }
            .task-status.paused {
                color: #f59e0b;
            }
            .task-desc {
                font-size: 11px;
                color: #bbb;
                margin-bottom: 8px;
                line-height: 1.4;
            }
            .task-btn-group {
                display: flex;
                gap: 6px;
                flex-wrap: wrap;
            }
            .shark-btn {
                padding: 5px 10px;
                border: none;
                border-radius: 4px;
                font-size: 11px;
                cursor: pointer;
                transition: all 0.2s;
            }
            .start-btn {
                background: #10b981;
                color: #fff;
            }
            .stop-btn {
                background: #ef4444;
                color: #fff;
            }
            .pause-btn {
                background: #f59e0b;
                color: #111;
            }
            .runonce-btn {
                background: #3b82f6;
                color: #fff;
            }
            .expand-btn {
                background: #8b5cf6;
                color: #fff;
            }
            .options-btn {
                background: #6b7280;
                color: #fff;
                padding: 3px 8px;
                font-size: 10px;
                margin-left: 5px;
            }
            .shark-panel.collapsed .shark-tabs,
            .shark-panel.collapsed .shark-content {
                display: none;
            }
            .manual-card {
                background: #222;
                border-radius: 6px;
                padding: 10px;
                margin-bottom: 8px;
                border: 1px solid #334155;
            }
            .manual-header {
                display: flex;
                justify-content: space-between;
                align-items: center;
                margin-bottom: 8px;
            }
            .manual-title {
                font-size: 13px;
                font-weight: bold;
            }
            .manual-controls {
                display: none;
                flex-wrap: wrap;
                gap: 8px;
                margin: 8px 0;
            }
            .manual-controls.show {
                display: flex;
            }
            .control-row {
                display: flex;
                width: 100%;
                justify-content: space-between;
                margin-bottom: 6px;
            }
            .control-group {
                display: flex;
                flex-direction: column;
                width: 48%;
            }
            .control-label {
                font-size: 11px;
                color: #94a3b8;
                margin-bottom: 3px;
            }
            .control-input {
                width: 100%;
                padding: 4px 6px;
                border: 1px solid #475569;
                border-radius: 4px;
                background: #334155;
                color: white;
                font-size: 11px;
                max-width: 80px;
            }
            .control-select {
                width: 100%;
                padding: 4px 6px;
                border: 1px solid #475569;
                border-radius: 4px;
                background: #334155;
                color: white;
                font-size: 11px;
                max-width: 80px;
            }
            .expand-panel {
                padding: 8px;
                background: #1e293b;
                border-radius: 6px;
                margin-top: 6px;
                display: none;
            }
            .expand-panel.show {
                display: block;
            }
            .log-container {
                height: 150px;
                background: #111;
                border-radius: 6px;
                padding: 8px;
                overflow-y: auto;
                font-family: 'Consolas', monospace;
                font-size: 11px;
            }
            .task-options-grid {
                display: grid;
                grid-template-columns: 1fr 1fr;
                gap: 8px;
                margin-top: 6px;
            }
        `;
        document.head.appendChild(style);
    }

    function createManualCard(moduleType, moduleName, mod) {
        const card = document.createElement('div');
        card.className = 'manual-card';
        
        // 头部：标题和启用复选框
        const header = document.createElement('div');
        header.className = 'manual-header';
        
        const title = document.createElement('div');
        title.className = 'manual-title';
        title.textContent = moduleName;
        
        const rightSection = document.createElement('div');
        rightSection.style.cssText = 'display: flex; align-items: center; gap: 8px;';
        
        const checkbox = createCheckbox('启用', mod.enabled, (checked) => {
            mod.enabled = checked;
            logMessage(`${moduleName}已${checked ? '启用' : '关闭'}`);
        });
        checkbox.style.margin = '0';
        checkbox.style.display = 'flex';
        checkbox.style.alignItems = 'center';
        
        const optionsBtn = createButton('展开', () => {
            const controls = card.querySelector('.manual-controls');
            const isExpanded = controls.classList.toggle('show');
            optionsBtn.textContent = isExpanded ? '收起' : '展开';
        }, false, 'options-btn');
        
        rightSection.appendChild(checkbox);
        rightSection.appendChild(optionsBtn);
        
        header.appendChild(title);
        header.appendChild(rightSection);
        card.appendChild(header);
        
        // 控制区域
        const controls = document.createElement('div');
        controls.className = 'manual-controls';
        
        if (moduleType === 'arena') {
            // 竞技场控制
            const row1 = document.createElement('div');
            row1.className = 'control-row';
            
            const countGroup = document.createElement('div');
            countGroup.className = 'control-group';
            countGroup.innerHTML = `
                <div class="control-label">循环次数</div>
                <input type="number" class="control-input" value="${mod.count}" min="1" max="99" id="${moduleType}-count">
            `;
            
            const targetGroup = document.createElement('div');
            targetGroup.className = 'control-group';
            targetGroup.innerHTML = `
                <div class="control-label">目标ID</div>
                <input type="number" class="control-input" value="${mod.targetId}" id="${moduleType}-target">
            `;
            
            row1.appendChild(countGroup);
            row1.appendChild(targetGroup);
            controls.appendChild(row1);
            
            const delayGroup = document.createElement('div');
            delayGroup.className = 'control-group';
            delayGroup.innerHTML = `
                <div class="control-label">延迟(ms)</div>
                <input type="number" class="control-input" value="${mod.delay}" min="0" id="${moduleType}-delay">
            `;
            delayGroup.style.width = '48%';
            controls.appendChild(delayGroup);
            
        } else if (['chest', 'fishing', 'recruit'].includes(moduleType)) {
            // 宝箱、钓鱼、招募控制
            const row1 = document.createElement('div');
            row1.className = 'control-row';
            
            const typeGroup = document.createElement('div');
            typeGroup.className = 'control-group';
            const typeLabel = document.createElement('div');
            typeLabel.className = 'control-label';
            typeLabel.textContent = '任务类型';
            const typeSelect = document.createElement('select');
            typeSelect.className = 'control-select';
            typeSelect.id = `${moduleType}-type`;
            
            Object.entries(taskCommands[moduleType]).forEach(([key, opt]) => {
                const option = document.createElement('option');
                option.value = key;
                option.textContent = opt.name;
                option.selected = parseInt(key) === mod.type;
                typeSelect.appendChild(option);
            });
            
            typeGroup.appendChild(typeLabel);
            typeGroup.appendChild(typeSelect);
            
            const qtyGroup = document.createElement('div');
            qtyGroup.className = 'control-group';
            qtyGroup.innerHTML = `
                <div class="control-label">单次数量</div>
                <input type="number" class="control-input" value="${mod.quantity}" min="1" max="999" id="${moduleType}-quantity">
            `;
            
            row1.appendChild(typeGroup);
            row1.appendChild(qtyGroup);
            controls.appendChild(row1);
            
            const row2 = document.createElement('div');
            row2.className = 'control-row';
            
            const countGroup = document.createElement('div');
            countGroup.className = 'control-group';
            countGroup.innerHTML = `
                <div class="control-label">执行次数</div>
                <input type="number" class="control-input" value="${mod.count}" min="1" max="99" id="${moduleType}-count">
            `;
            
            const delayGroup = document.createElement('div');
            delayGroup.className = 'control-group';
            delayGroup.innerHTML = `
                <div class="control-label">延迟(ms)</div>
                <input type="number" class="control-input" value="${mod.delay}" min="0" id="${moduleType}-delay">
            `;
            
            row2.appendChild(countGroup);
            row2.appendChild(delayGroup);
            controls.appendChild(row2);
            
        } else if (moduleType === 'upgradeStar' || moduleType === 'tower') {
            // 升星和爬塔控制
            const delayGroup = document.createElement('div');
            delayGroup.className = 'control-group';
            delayGroup.innerHTML = `
                <div class="control-label">延迟(ms)</div>
                <input type="number" class="control-input" value="${mod.delay}" min="0" id="${moduleType}-delay">
            `;
            delayGroup.style.width = '48%';
            controls.appendChild(delayGroup);
        }
        
        card.appendChild(controls);
        
        // 执行按钮
        const button = createButton('开始执行', () => {
            // 更新配置值
            if (moduleType === 'arena') {
                mod.count = parseInt(document.getElementById(`${moduleType}-count`).value) || 3;
                mod.targetId = parseInt(document.getElementById(`${moduleType}-target`).value) || 0;
                mod.delay = parseInt(document.getElementById(`${moduleType}-delay`).value) || 1200;
                executeArenaTask(mod);
            } else if (['chest', 'fishing', 'recruit'].includes(moduleType)) {
                mod.type = parseInt(document.getElementById(`${moduleType}-type`).value);
                mod.quantity = parseInt(document.getElementById(`${moduleType}-quantity`).value) || 1;
                mod.count = parseInt(document.getElementById(`${moduleType}-count`).value) || 1;
                mod.delay = parseInt(document.getElementById(`${moduleType}-delay`).value) || 1000;
                executeGenericTask(moduleType, moduleName, mod);
            } else if (moduleType === 'upgradeStar') {
                mod.delay = parseInt(document.getElementById(`${moduleType}-delay`).value) || 1000;
                executeUpgradeStarTask(mod);
            } else if (moduleType === 'tower') {
                mod.delay = parseInt(document.getElementById(`${moduleType}-delay`).value) || 1000;
                executeTowerTask(mod);
            }
        }, true, 'runonce-btn');
        button.style.width = '100%';
        button.style.marginTop = '8px';
        card.appendChild(button);
        
        return card;
    }

    function createUIPanel() {
        injectUIStyle();

        const panel = document.createElement('div');
        panel.className = `shark-panel ${window.uiState.collapsed ? 'collapsed' : ''}`;
        panel.id = 'arena-main-panel';

        panel.innerHTML = `
            <div class="shark-header ${window.uiState.collapsed ? 'collapsed' : ''}" id="shark-panel-header">
                <div class="shark-title ${window.uiState.collapsed ? 'collapsed' : ''}">
                    ${window.uiState.collapsed ? '展开' : '助手整合版'}
                </div>
            </div>

            <div class="shark-tabs">
                <div class="shark-tab active" data-tab="manual">手动功能</div>
                <div class="shark-tab" data-tab="enhanced">挂机功能</div>
                <div class="shark-tab" data-tab="extra">额外功能</div>
                <div class="shark-tab" data-tab="log">操作日志</div>
            </div>

            <div class="shark-content">
                <!-- 手动功能 -->
                <div class="shark-tab-content" id="tab-manual">
                    <div id="manual-cards-container">
                        <!-- 手动功能卡片将通过JS动态生成 -->
                    </div>
                </div>

                <!-- 挂机功能 -->
                <div class="shark-tab-content" id="tab-enhanced" style="display: none;">
                    <!-- 盐罐自动化 -->
                    <div class="task-card">
                        <div class="task-title">
                            <span>盐罐自动化</span>
                            <span class="task-status" id="status-salt">未运行</span>
                        </div>
                        <div class="task-desc">
                            周期：6小时/次 | 功能：自动续罐、收罐、收菜加钟
                        </div>
                        <div class="task-btn-group">
                            <button class="shark-btn start-btn" id="start-salt">启动循环</button>
                            <button class="shark-btn stop-btn" id="stop-salt" disabled>停止循环</button>
                            <button class="shark-btn pause-btn" id="pause-salt" disabled>暂停</button>
                            <button class="shark-btn runonce-btn" id="run-salt">立即执行</button>
                        </div>
                    </div>

                    <!-- 咸将塔爬塔 -->
                    <div class="task-card">
                        <div class="task-title">
                            <span>咸将塔爬塔</span>
                            <span class="task-status" id="status-tower">未运行</span>
                        </div>
                        <div class="task-desc">
                            周期：4小时/次 | 功能：自动爬塔、领10层奖励
                        </div>
                        <div class="task-btn-group">
                            <button class="shark-btn start-btn" id="start-tower">启动循环</button>
                            <button class="shark-btn stop-btn" id="stop-tower" disabled>停止循环</button>
                            <button class="shark-btn pause-btn" id="pause-tower" disabled>暂停</button>
                            <button class="shark-btn runonce-btn" id="run-tower">立即执行</button>
                        </div>
                    </div>

                    <!-- 每日任务 -->
                    <div class="task-card">
                        <div class="task-title">
                            <span>每日任务</span>
                            <span class="task-status" id="status-daily">未运行</span>
                        </div>
                        <div class="task-desc">
                            周期：24小时/次 | 功能：执行选定的每日任务，包含奖励领取
                        </div>
                        <div class="task-btn-group">
                            <button class="shark-btn start-btn" id="start-daily">启动循环</button>
                            <button class="shark-btn stop-btn" id="stop-daily" disabled>停止循环</button>
                            <button class="shark-btn pause-btn" id="pause-daily" disabled>暂停</button>
                            <button class="shark-btn runonce-btn" id="run-daily">立即执行</button>
                            <button class="shark-btn expand-btn" id="expand-daily">展开选项</button>
                        </div>
                        <div class="expand-panel" id="daily-options-panel">
                            <div class="task-options-grid" id="daily-options-grid">
                                <!-- 每日任务选项将通过JS动态生成 -->
                            </div>
                        </div>
                    </div>
                </div>

                <!-- 额外功能 -->
                <div class="shark-tab-content" id="tab-extra" style="display: none;">
                    <div class="task-card">
                        <div class="task-title">
                            <span>答题领奖</span>
                        </div>
                        <div class="task-desc">
                            基于内置题库自动答题，正确率接近100%，完成后领取1-10级奖励
                        </div>
                        <div class="task-btn-group">
                            <button class="shark-btn runonce-btn" id="run-answer">立即执行</button>
                        </div>
                    </div>
                </div>

                <!-- 操作日志 -->
                <div class="shark-tab-content" id="tab-log" style="display: none;">
                    <div class="task-card">
                        <div class="task-title">
                            <span>操作日志</span>
                            <button class="shark-btn stop-btn" id="clear-log" style="padding: 3px 8px; font-size: 10px;">清空日志</button>
                        </div>
                        <div class="log-container" id="arenaLogContainer">
                            <!-- 日志内容将在这里显示 -->
                        </div>
                    </div>
                </div>
            </div>
        `;

        document.body.appendChild(panel);
        
        // 动态生成手动功能卡片
        const manualContainer = document.getElementById('manual-cards-container');
        const manualModules = [
            { type: 'arena', name: '⚔️ 竞技场' },
            { type: 'chest', name: '📦 宝箱' },
            { type: 'fishing', name: '🎣 钓鱼' },
            { type: 'recruit', name: '👥 招募' },
            { type: 'upgradeStar', name: '⭐ 升星' },
            { type: 'tower', name: '🗼 爬塔' }
        ];
        
        manualModules.forEach(module => {
            manualContainer.appendChild(createManualCard(module.type, module.name, config.manual[module.type]));
        });
        
        // 动态生成每日任务选项
        const dailyOptionsGrid = document.getElementById('daily-options-grid');
        const dailyTasks = [
            { id: 'share', name: '分享领火把' },
            { id: 'mail', name: '领取邮件奖励' },
            { id: 'friend', name: '好友金币' },
            { id: 'legion', name: '俱乐部签到' },
            { id: 'login', name: '登录奖励' },
            { id: 'discount', name: '特惠礼包' },
            { id: 'privilege', name: '特权卡奖励' },
            { id: 'market', name: '黑市购买' },
            { id: 'boss', name: '挑战BOSS' },
            { id: 'box', name: '开启宝箱' },
            { id: 'recruit', name: '招募武将' },
            { id: 'gold', name: '点金' },
            { id: 'fish', name: '钓鱼' },
            { id: 'arena', name: '竞技场' },
            // 新增奖励领取选项
            { id: 'rewardDaily', name: '每日任务奖励' },
            { id: 'rewardWeek', name: '每周任务奖励' }
        ];
        
        dailyTasks.forEach(task => {
            const checkbox = createCheckbox(task.name, config.dailyTasks[task.id], (checked) => {
                config.dailyTasks[task.id] = checked;
                logMessage(`${task.name}${checked ? '已选中' : '已取消'}`);
            });
            dailyOptionsGrid.appendChild(checkbox);
        });
        
        bindUIEvents();
    }

    function bindUIEvents() {
        const panel = document.getElementById('arena-main-panel');
        const header = document.getElementById('shark-panel-header');
        const tabs = document.querySelectorAll('.shark-tab');

        // 折叠/展开
        const toggleCollapse = () => {
            window.uiState.collapsed = !window.uiState.collapsed;
            panel.classList.toggle('collapsed', window.uiState.collapsed);
            
            const title = header.querySelector('.shark-title');
            title.classList.toggle('collapsed', window.uiState.collapsed);
            title.textContent = window.uiState.collapsed ? '展开' : '助手整合版';
            
            header.classList.toggle('collapsed', window.uiState.collapsed);
        };
        header.addEventListener('click', toggleCollapse);

        // 标签页切换
        tabs.forEach(tab => {
            tab.addEventListener('click', () => {
                const tabKey = tab.getAttribute('data-tab');
                window.uiState.activeTab = tabKey;
                tabs.forEach(t => t.classList.remove('active'));
                tab.classList.add('active');
                document.querySelectorAll('.shark-tab-content').forEach(content => {
                    content.style.display = 'none';
                });
                document.getElementById(`tab-${tabKey}`).style.display = 'block';
            });
        });

        // 每日任务展开选项
        document.getElementById('expand-daily').addEventListener('click', () => {
            const panel = document.getElementById('daily-options-panel');
            const btn = document.getElementById('expand-daily');
            const isExpanded = panel.classList.contains('show');
            
            if (isExpanded) {
                panel.classList.remove('show');
                btn.textContent = '展开选项';
            } else {
                panel.classList.add('show');
                btn.textContent = '收起选项';
            }
        });

        // 清空日志
        document.getElementById('clear-log').addEventListener('click', () => {
            document.getElementById('arenaLogContainer').innerHTML = '';
            logMessage('日志已清空');
        });

        // 挂机功能控制
        setupEnhancedControl('salt', saltJarTask, 6);
        setupEnhancedControl('tower', enhancedTowerTask, 4);
        setupEnhancedControl('daily', dailyEnhancedTask, 24); // 改为24小时

        // 额外功能
        document.getElementById('run-answer').addEventListener('click', answerTask);
    }

    function setupEnhancedControl(taskKey, taskFunc, defaultInterval) {
        const startBtn = document.getElementById(`start-${taskKey}`);
        const stopBtn = document.getElementById(`stop-${taskKey}`);
        const pauseBtn = document.getElementById(`pause-${taskKey}`);
        const runBtn = document.getElementById(`run-${taskKey}`);

        startBtn.addEventListener('click', () => {
            const interval = config.enhanced[taskKey].interval || defaultInterval;
            setIntervalEx(taskKey, taskFunc, interval * 60 * 60 * 1000);
            startBtn.disabled = true;
            stopBtn.disabled = false;
            pauseBtn.disabled = false;
        });

        stopBtn.addEventListener('click', () => {
            stopTaskInterval(taskKey);
            startBtn.disabled = false;
            stopBtn.disabled = true;
            pauseBtn.disabled = true;
            pauseBtn.textContent = '暂停';
        });

        pauseBtn.addEventListener('click', () => {
            toggleTaskPause(taskKey);
            pauseBtn.textContent = window.taskPaused[taskKey] ? '恢复' : '暂停';
        });

        runBtn.addEventListener('click', taskFunc);
    }

    // ===================== 5. 初始化 =====================
    function init() {
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', createUIPanel);
        } else {
            createUIPanel();
        }
        
        // 初始化日志
        setTimeout(() => {
            logMessage('助手整合版加载完成', 'success');
            showTip('助手整合版已就绪', 'success');
        }, 1000);
    }

    // 启动脚本
    init();
})();