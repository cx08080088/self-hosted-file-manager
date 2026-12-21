/**
 * 多标签页后台搜索任务监控协调器
 *
 * 场景：用户在多个标签页里先后触发了相同搜索（关键词、路径、类型相同），
 *       后端 findMatchingTask 把它们都关联到同一个 running 任务 #X。
 *       如果每个标签页都各自跑一份 setInterval 轮询，会出现：
 *         - 重复的 /files/tasks/:id 请求，浪费服务端资源
 *         - 任务完成时多个标签页同时调用 viewSearchTaskResults，导致竞争/重复入历史栈
 *
 * 本模块使用 localStorage + storage 事件做轻量协调：
 *   1. 每个 tab 加入 memory 列表（成员记录：{tabId, joinedAt}）=> 引用计数
 *   2. 最早的 joinedAt 成员被认定为 leader，负责发起轮询
 *   3. 其他成员（follower）订阅 storage 事件，等待 leader 通过 localStorage 广播"完成/失败"
 *   4. leader 完成时写状态 key + 自身 leaveMonitor；follower 收到事件后做 UI 回调 + leaveMonitor
 *   5. leader 标签页异常关闭：follower 通过 storage 事件感知成员变更，
 *      重新评估自己是否应升格为 leader（最早 alive 时间守 snapshot 语义）
 *
 * 注意：
 *   - storage 事件只在「其它」标签页触发，写 tab 本机不会触发。
 *     所以 leader 既要广播，也要本地直接回调一次。
 *   - 5 分钟未活动（joinedAt 太旧）的成员视为失效并清理，避免死锁。
 *
 * 用法：
 *   const handle = window.SearchTabMonitor.joinMonitor(taskId, {
 *       onComplete: (task) => { ... },   // 任务完成（leader / follower 都会触发）
 *       onFailed:   (task) => { ... },   // 任务失败
 *   });
 *   // 想要主动离开：handle.leave();
 */
(function () {
    'use strict';

    // 当前标签页唯一 ID（同一会话生命周期内稳定，刷新页面会重新生成）
    const TAB_ID = (function () {
        try {
            const KEY = '__searchMonitorTabId';
            if (window[KEY]) return window[KEY];
            let id;
            if (typeof crypto !== 'undefined' && crypto.randomUUID) {
                id = crypto.randomUUID();
            } else {
                id = 'tab-' + Math.random().toString(36).slice(2, 10) + '-' + Date.now().toString(36);
            }
            window[KEY] = id;
            return id;
        } catch (e) {
            return 'tab-' + Math.random().toString(36).slice(2, 10) + '-' + Date.now().toString(36);
        }
    })();

    const STORAGE_PREFIX = 'searchMonitor:';
    const STALE_THRESHOLD_MS = 5 * 60 * 1000; // 5 分钟未活动的成员视为失效
    const POLL_INTERVAL_MS = 5000;
    const MAX_WAIT_MS = 30 * 60 * 1000;

    function membersKey(taskId) { return STORAGE_PREFIX + taskId + ':members'; }
    function stateKey(taskId) { return STORAGE_PREFIX + taskId + ':state'; }

    function safeGet(key) {
        try { return localStorage.getItem(key); } catch (e) { return null; }
    }
    function safeSet(key, value) {
        try { localStorage.setItem(key, value); return true; }
        catch (e) { return false; }
    }
    function safeRemove(key) {
        try { localStorage.removeItem(key); } catch (e) { /* noop */ }
    }

    function readMembers(taskId) {
        const raw = safeGet(membersKey(taskId));
        if (!raw) return [];
        try {
            const list = JSON.parse(raw);
            return Array.isArray(list) ? list : [];
        } catch (e) { return []; }
    }

    function writeMembers(taskId, members) {
        if (!members || members.length === 0) {
            safeRemove(membersKey(taskId));
        } else {
            safeSet(membersKey(taskId), JSON.stringify(members));
        }
    }

    /**
     * 清理失效成员（joinedAt 超过阈值），返回清理后的列表
     */
    function pruneStale(taskId) {
        const now = Date.now();
        const all = readMembers(taskId);
        const alive = all.filter(m => m && m.tabId && (now - (m.joinedAt || 0) < STALE_THRESHOLD_MS));
        if (alive.length !== all.length) writeMembers(taskId, alive);
        return alive;
    }

    /**
     * 当前 tab 是否是 leader（最早 joinedAt 的成员）
     */
    function amILeader(taskId) {
        const live = pruneStale(taskId);
        if (live.length === 0) return false;
        const sorted = live.slice().sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));
        return sorted[0] && sorted[0].tabId === TAB_ID;
    }

    function writeState(taskId, state) {
        return safeSet(stateKey(taskId), JSON.stringify(Object.assign({ at: Date.now(), updatedBy: TAB_ID }, state || {})));
    }

    /**
     * 加入 taskId 的全局监控
     * @param {string} taskId
     * @param {Object} callbacks
     *   - onComplete(taskData): 任务完成
     *   - onFailed(taskData):   任务失败
     * @returns {{ leave: function, isLeader: boolean, getRole: function, isActive: function }}
     */
    function joinMonitor(taskId, callbacks) {
        const cbs = callbacks || {};
        let pollTimer = null;
        let active = true;
        let role = 'follower'; // leader/follower 在首次 amILeader() 时确定
        let storageHandler = null;

        // 1. 注册自己到 localStorage 成员列表
        const joinedAt = Date.now();
        const myRecord = { tabId: TAB_ID, joinedAt };
        const members = pruneStale(taskId);
        if (!members.some(m => m.tabId === TAB_ID)) {
            members.push(myRecord);
            writeMembers(taskId, members);
        }

        role = amILeader(taskId) ? 'leader' : 'follower';

        // 2. 心跳：每次轮询成功（仍是 running）时刷新自己的 joinedAt，让其他 tab 知道我还在
        function heartbeat() {
            const live = pruneStale(taskId);
            const idx = live.findIndex(m => m.tabId === TAB_ID);
            if (idx >= 0) {
                live[idx].joinedAt = Date.now();
                writeMembers(taskId, live);
            }
        }

        // 3. Leader 启动轮询
        function startPolling() {
            if (pollTimer || !active) return;
            const startTime = Date.now();

            async function pollOnce() {
                if (!active) return;
                if (Date.now() - startTime > MAX_WAIT_MS) {
                    stopPolling();
                    return;
                }
                try {
                    const res = await fetch('/files/tasks/' + encodeURIComponent(taskId), { credentials: 'include' });
                    if (!res.ok) return;
                    const data = await res.json();
                    if (!data || !data.success) return;
                    const task = data.data;
                    if (!task) return;

                    if (task.status === 'completed') {
                        stopPolling();
                        // 通过 localStorage 通知所有 follower
                        writeState(taskId, {
                            status: 'completed',
                            totalCount: (task.result && task.result.totalCount) || 0,
                            truncated: !!(task.result && task.result.truncated)
                        });
                        // storage 事件不会在写 tab 触发，leader 本机直接回调
                        if (typeof cbs.onComplete === 'function') {
                            try { cbs.onComplete(task); } catch (e) { console.error('[tabMonitor] onComplete error:', e); }
                        }
                        leave();
                    } else if (task.status === 'failed') {
                        stopPolling();
                        writeState(taskId, {
                            status: 'failed',
                            error: task.error || '未知错误'
                        });
                        if (typeof cbs.onFailed === 'function') {
                            try { cbs.onFailed(task); } catch (e) { console.error('[tabMonitor] onFailed error:', e); }
                        }
                        leave();
                    } else if (task.status === 'running') {
                        heartbeat();
                    }
                } catch (err) {
                    console.warn('[tabMonitor] poll error:', err);
                }
            }

            pollTimer = setInterval(pollOnce, POLL_INTERVAL_MS);
            // 立即执行一次
            pollOnce();
        }

        function stopPolling() {
            if (pollTimer) {
                clearInterval(pollTimer);
                pollTimer = null;
            }
        }

        function leave() {
            if (!active) return;
            active = false;
            stopPolling();

            // 从 members 中移除自己
            const live = readMembers(taskId);
            const updated = live.filter(m => m.tabId !== TAB_ID);
            writeMembers(taskId, updated);

            // 无人监听时清理 state key（避免遗留脏数据）
            if (updated.length === 0) {
                safeRemove(stateKey(taskId));
            }

            // 解绑事件
            if (storageHandler) {
                window.removeEventListener('storage', storageHandler);
                storageHandler = null;
            }
        }

        // 4. 监听 storage 事件：
        //   - state key 变化：follower 收到完成/失败通知
        //   - members key 变化：follower 重新评估是否能升格为 leader（例如原 leader 关闭/崩溃）
        storageHandler = function (ev) {
            if (!active) return;
            if (!ev.key) return;

            if (ev.key === stateKey(taskId)) {
                let state;
                try { state = JSON.parse(ev.newValue || '{}'); } catch (e) { return; }
                if (!state || state.updatedBy === TAB_ID) return; // 自己写的不需要再处理
                if (state.status === 'completed') {
                    if (typeof cbs.onComplete === 'function') {
                        try {
                            cbs.onComplete({
                                id: taskId,
                                status: 'completed',
                                result: { totalCount: state.totalCount || 0, truncated: !!state.truncated }
                            });
                        } catch (e) { console.error('[tabMonitor] onComplete error:', e); }
                    }
                    leave();
                } else if (state.status === 'failed') {
                    if (typeof cbs.onFailed === 'function') {
                        try {
                            cbs.onFailed({
                                id: taskId,
                                status: 'failed',
                                error: state.error || '未知错误'
                            });
                        } catch (e) { console.error('[tabMonitor] onFailed error:', e); }
                    }
                    leave();
                }
            } else if (ev.key === membersKey(taskId)) {
                // 成员变化：若自己尚未轮询且已经成为最早成员，升格为 leader
                if (!pollTimer && active && amILeader(taskId)) {
                    role = 'leader';
                    startPolling();
                }
            }
        };
        window.addEventListener('storage', storageHandler);

        // 5. 首次进入就启动 leader 轮询
        if (role === 'leader') {
            startPolling();
        }

        // 6. 监听 beforeunload：标签页正常关闭时清理自身成员记录
        const unloadHandler = function () {
            try {
                const live = readMembers(taskId);
                const updated = live.filter(m => m.tabId !== TAB_ID);
                writeMembers(taskId, updated);
                if (updated.length === 0) safeRemove(stateKey(taskId));
            } catch (e) { /* noop */ }
        };
        window.addEventListener('beforeunload', unloadHandler);
        // pagehide 在移动端更可靠
        window.addEventListener('pagehide', unloadHandler);

        return {
            leave: leave,
            isLeader: role === 'leader',
            getRole: function () { return role; },
            isActive: function () { return active; },
            TAB_ID: TAB_ID,
            _unloadHandler: unloadHandler
        };
    }

    window.SearchTabMonitor = {
        joinMonitor: joinMonitor,
        TAB_ID: TAB_ID,
        STORAGE_PREFIX: STORAGE_PREFIX,
        STALE_THRESHOLD_MS: STALE_THRESHOLD_MS
    };
})();