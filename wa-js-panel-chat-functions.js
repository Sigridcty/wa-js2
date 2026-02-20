// Chat Functions module
const ChatFunctions = {
    // 配置和初始数据
    config: {
        messageSearchInputId: 'messageSearchInput',
        performMessageSearchId: 'performMessageSearch',
        messageSearchResultsId: 'messageSearchResults',
    },
    contactIds: [],
    frequentChats: [],
    delayIntervals: {},
    frequentCards: [],
    commonMessages: [],
    idTags: {},

    // 新增：增强输入框系统
    enhancedInput: {
        enabled: false,
        originalFooter: null,
        customFooter: null,
        currentChatId: null,
        sendQueues: new Map(), // 每个聊天的发送队列
        typingIntervals: new Map(), // 输入状态间隔
        isTypingActive: false,
        isComposing: false, // 中文输入状态
        processingSessions: new Map(), // 跟踪每个聊天的处理会话
        queueUpdateInterval: null, // 队列实时更新定时器
        globalQueueStatus: {
            totalPending: 0,
            totalProcessing: 0,
            activeSessions: new Set()
        },
        
        // 初始化增强输入框
        init: function() {
            this.loadDelaySettings();
            this.waitForWhatsAppReady();
        },

        // 保存延迟设置到localStorage
        saveDelaySettings: function() {
            const settings = this.getEnhancedDelaySettings();
            try {
                localStorage.setItem('enhancedInputDelaySettings', JSON.stringify(settings));
            } catch (error) {
                console.error('Failed to save delay settings:', error);
            }
        },

        // 加载延迟设置
        loadDelaySettings: function() {
            try {
                const saved = localStorage.getItem('enhancedInputDelaySettings');
                if (saved) {
                    const settings = JSON.parse(saved);
                    
                    const typingBaseInput = document.getElementById('enhancedTypingBase');
                    const sendDelayInput = document.getElementById('enhancedSendDelay');
                    
                    if (typingBaseInput) typingBaseInput.value = settings.typingBase || 100;
                    if (sendDelayInput) sendDelayInput.value = settings.sendDelay || 1000;
                    
                    this.updateCalculatedDelay();
                    
                }
            } catch (error) {
                console.error('Failed to load delay settings:', error);
            }
        },

        // 等待WhatsApp页面完全加载
        waitForWhatsAppReady: function() {
            const checkReady = () => {
                // 检查WPP是否可用
                if (typeof WPP === 'undefined') {
                    setTimeout(checkReady, 1000);
                    return;
                }

                // 检查footer是否存在
                const footer = this.findFooter();
                if (!footer) {
                    setTimeout(checkReady, 1000);
                    return;
                }

                // 一切就绪，创建界面
                this.createCustomFooter();
                this.bindEvents();
                this.observeChatChanges();
            };

            checkReady();
        },

        // 查找WhatsApp的footer元素
        findFooter: function() {
            // 首先尝试查找真正的footer输入区域
            const footerSelectors = [
                'footer[class*="x1n2onr6"]',  // WhatsApp footer的常见类名
                'footer[data-tab]',           // 有data-tab属性的footer
                'footer',                     // 通用footer元素
                'div[class*="x1n2onr6"] footer'  // 在容器内的footer
            ];

            for (const selector of footerSelectors) {
                const element = document.querySelector(selector);
                if (element) {
                    // 确保这个footer包含输入相关元素
                    const hasInput = element.querySelector('[contenteditable="true"]') ||
                                   element.querySelector('[role="textbox"]') ||
                                   element.querySelector('[placeholder*="Type"]') ||
                                   element.querySelector('[placeholder*="message"]');
                    
                    if (hasInput) {
                        return element;
                    }
                }
            }

            // 如果footer方法失败，尝试查找输入框的父容器
            const inputSelectors = [
                '[contenteditable="true"][role="textbox"][data-tab]',  // 主要输入框
                '[contenteditable="true"][aria-label*="Type"]',       // 带Type标签的输入框
                '[placeholder*="Type a message"]'                     // 带placeholder的输入框
            ];

            for (const selector of inputSelectors) {
                const input = document.querySelector(selector);
                if (input) {
                    // 找到输入框的最外层容器
                    let container = input;
                    let attempts = 0;
                    while (container && attempts < 10) {
                        if (container.tagName === 'FOOTER' || 
                            container.classList.toString().includes('footer') ||
                            container.querySelector('button[aria-label*="Send"]') ||
                            container.querySelector('button[data-tab]')) {
                            return container;
                        }
                        container = container.parentElement;
                        attempts++;
                    }
                }
            }

            console.warn('Could not find WhatsApp footer/input container');
            return null;
        },

        // 创建自定义输入框界面
        createCustomFooter: function() {
            // 如果已经创建过，则不重复创建
            if (document.getElementById('enhancedInputContainer')) {
                return;
            }

            const style = document.createElement('style');
            style.id = 'enhanced-input-styles';
            style.textContent = `
                .enhanced-input-container {
                    position: relative;
                    background: var(--panel-header-background, #2a3942);
                    border: 1px solid var(--border-stronger, #3b4a54);
                    border-radius: 18px;
                    margin: 8px;
                    padding: 8px 12px;
                    display: none;
                    z-index: 1000;
                    box-sizing: border-box;
                }
                
                /* 当增强输入框被固定定位时的样式调整 */
                .enhanced-input-container[style*="position: fixed"] {
                    background: var(--panel-header-background, #2a3942);
                    border: 2px solid var(--accent, #00a884);
                    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
                    backdrop-filter: blur(10px);
                }
                
                .enhanced-input-header {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    margin-bottom: 8px;
                    font-size: 12px;
                    color: var(--primary-strong, #e9edef);
                }
                
                .enhanced-input-main {
                    display: flex;
                    align-items: flex-end;
                    gap: 8px;
                    min-height: 40px;
                }
                
                .enhanced-textarea {
                    flex: 1;
                    min-height: 36px;
                    max-height: 120px;
                    padding: 8px 12px;
                    border: 1px solid var(--border-default-strong, #3b4a54);
                    border-radius: 18px;
                    background: var(--compose-input-background, #2a3942);
                    color: var(--primary, #e9edef);
                    font-family: inherit;
                    font-size: 14px;
                    resize: none;
                    outline: none;
                    overflow-y: auto;
                }
                
                .enhanced-textarea:focus {
                    border-color: var(--accent, #00a884);
                    box-shadow: 0 0 0 1px var(--accent, #00a884);
                }
                
                .enhanced-actions {
                    display: flex;
                    gap: 4px;
                }
                
                .enhanced-btn {
                    width: 36px;
                    height: 36px;
                    border: none;
                    border-radius: 50%;
                    background: var(--accent, #00a884);
                    color: white;
                    cursor: pointer;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    transition: all 0.2s;
                    font-size: 16px;
                }
                
                .enhanced-btn:hover {
                    transform: scale(1.1);
                    background: var(--accent-strong, #008069);
                }
                
                .enhanced-btn:disabled {
                    background: var(--border-stronger, #3b4a54);
                    cursor: not-allowed;
                    transform: none;
                }
                
                .typing-indicator {
                    font-size: 11px;
                    color: var(--accent, #00a884);
                    margin-top: 4px;
                    height: 16px;
                    display: flex;
                    align-items: center;
                    gap: 4px;
                }
                
                .typing-dots {
                    display: flex;
                    gap: 2px;
                }
                
                .typing-dot {
                    width: 4px;
                    height: 4px;
                    background: var(--accent, #00a884);
                    border-radius: 50%;
                    animation: typingPulse 1.4s infinite ease-in-out;
                }
                
                .typing-dot:nth-child(2) { animation-delay: 0.2s; }
                .typing-dot:nth-child(3) { animation-delay: 0.4s; }
                
                @keyframes typingPulse {
                    0%, 60%, 100% { transform: scale(0.8); opacity: 0.5; }
                    30% { transform: scale(1.2); opacity: 1; }
                }
                
                .send-queue-status {
                    font-size: 11px;
                    color: var(--secondary, #8696a0);
                    margin-top: 4px;
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                }
                
                .queue-controls {
                    display: flex;
                    gap: 4px;
                }
                
                .queue-btn {
                    padding: 2px 6px;
                    border: 1px solid var(--border-strong, #3b4a54);
                    border-radius: 10px;
                    background: transparent;
                    color: var(--secondary, #8696a0);
                    font-size: 10px;
                    cursor: pointer;
                }
                
                .queue-btn:hover {
                    background: var(--background-default-hover, #3b4a54);
                }
                
                .enhanced-delay-settings {
                    background: var(--background-default, #111b21);
                    border: 1px solid var(--border-default, #3b4a54);
                    border-radius: 12px;
                    padding: 8px;
                    margin-bottom: 8px;
                }
                
                .delay-row {
                    display: flex;
                    align-items: center;
                    gap: 8px;
                    margin-bottom: 4px;
                    font-size: 12px;
                }
                
                .delay-row label {
                    min-width: 80px;
                    color: var(--secondary, #8696a0);
                }
                
                .delay-row input {
                    width: 60px;
                    padding: 2px 4px;
                    border: 1px solid var(--border-default, #3b4a54);
                    border-radius: 6px;
                    background: var(--compose-input-background, #2a3942);
                    color: var(--primary, #e9edef);
                    font-size: 11px;
                }
                
                .delay-row span {
                    color: var(--secondary, #8696a0);
                    font-size: 10px;
                }
                
                .delay-info {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    margin-top: 4px;
                    font-size: 11px;
                    color: var(--accent, #00a884);
                }
                
                .delay-toggle {
                    width: 24px;
                    height: 24px;
                    border: none;
                    border-radius: 50%;
                    background: var(--accent, #00a884);
                    color: white;
                    cursor: pointer;
                    font-size: 12px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                }
                
                .delay-toggle:hover {
                    background: var(--accent-strong, #008069);
                }
                
                .enhanced-delay-settings.collapsed .delay-row {
                    display: none;
                }
                
                .queue-viewer {
                    position: fixed;
                    top: 50%;
                    left: 50%;
                    transform: translate(-50%, -50%);
                    width: 88%;
                    max-width: 720px;
                    max-height: 70vh;
                    background: linear-gradient(180deg, rgba(17,27,33,0.98), rgba(17,27,33,0.92));
                    border: 1px solid rgba(0,168,132,0.35);
                    border-radius: 14px;
                    z-index: 10001;
                    box-shadow: 0 12px 36px rgba(0, 0, 0, 0.45);
                    cursor: move; /* 添加移动光标 */
                }

                .queue-viewer-header {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    padding: 12px 16px;
                    border-bottom: 1px solid rgba(0,168,132,0.25);
                    background: linear-gradient(180deg, #00a884, #008f72);
                    color: white;
                    font-weight: bold;
                    border-radius: 12px 12px 0 0;
                    cursor: move; /* 头部可拖拽 */
                    user-select: none; /* 防止文本选中 */
                }

                /* 顶部工具栏与切换样式 */
                .queue-toolbar { display:flex; gap:6px; align-items:center; flex-wrap:wrap; }
                .merge-toggle { display:flex; align-items:center; gap:6px; padding:4px 8px; border-radius:12px; background: rgba(255,255,255,0.15); font-size:12px; }
                .merge-toggle input { accent-color:#0b846c; }
                .segmented-tabs { display:flex; gap:6px; }
                .segmented-tabs .queue-btn-sm { border-radius:16px; padding:4px 10px; }

                /* 编辑卡片优化 */
                .edit-card { border:1px solid var(--border-default, #3b4a54); border-radius:10px; padding:10px; background: var(--background-default-hover, rgba(0,0,0,0.05)); }
                .edit-row { display:flex; gap:10px; align-items:center; flex-wrap:wrap; margin-bottom:8px; }
                .edit-row label { font-size:12px; color: var(--wa-text-secondary, #8696a0); }
                .edit-input { flex:1; min-width:240px; }
                .edit-textarea { width:100%; min-height:160px; border-radius:8px; padding:10px; border:1px solid var(--border-default, #3b4a54); background: var(--wa-input-background, transparent); color: var(--wa-text-primary, #e9edef); font-size:14px; line-height:1.5; resize: vertical; }
                .edit-actions { display:flex; gap:8px; align-items:center; }
                .queue-btn-icon { display:inline-flex; align-items:center; gap:6px; }
                .mini-hint { font-size:11px; color: var(--wa-text-secondary, #8696a0); }
                .dropzone { padding:8px; border:1px dashed var(--border-default, #3b4a54); border-radius:8px; }
                
                .queue-close {
                    background: none;
                    border: none;
                    color: white;
                    font-size: 18px;
                    cursor: pointer;
                    padding: 4px 8px;
                    border-radius: 4px;
                }
                
                .queue-close:hover {
                    background: rgba(255, 255, 255, 0.2);
                }
                
                .queue-viewer-content {
                    padding: 16px;
                    max-height: 50vh;
                    overflow-y: auto;
                }
                
                .queue-chat-group {
                    margin-bottom: 16px;
                    border: 1px solid var(--border-default, #3b4a54);
                    border-radius: 8px;
                    overflow: hidden;
                }
                
                .queue-chat-header {
                    padding: 8px 12px;
                    background: var(--background-default-hover, #2a3942);
                    color: var(--primary, #e9edef);
                    font-weight: bold;
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                }
                
                .queue-message-item {
                    padding: 10px 12px;
                    border-bottom: 1px dashed rgba(134,150,160,0.25);
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    font-size: 12px;
                    transition: background 0.2s ease;
                }
                .queue-message-item:hover { background: rgba(0,168,132,0.06); }

                /* 主题适配（沿用全局主题变量） */
                [data-theme="dark"] .queue-viewer { background: linear-gradient(180deg, rgba(17,27,33,0.98), rgba(17,27,33,0.92)); }
                [data-theme="light"] .queue-viewer { background: #ffffff; border-color: rgba(0,168,132,0.25); }
                [data-theme="light"] .queue-message-item:hover { background: rgba(0,168,132,0.06); }
                [data-theme="light"] .queue-avatar { background:#e8f5f2; color:#066; }
                [data-theme="dark"] .queue-avatar { background:#1f2c33; color:#aebac1; }
                .queue-avatar { width:28px;height:28px;border-radius:6px;display:flex;align-items:center;justify-content:center;font-size:12px; }
                .queue-kind { color: var(--wa-text-primary, #e9edef); }
                .queue-recipient { color: var(--wa-text-secondary, #8696a0); font-size:12px; }
                .queue-title-row { display:flex; align-items:center; gap:8px; }
                .merged-count { margin-left:6px; font-size:12px; color: var(--wa-text-secondary, #8696a0); }

                /* 倒计时进度条 */
                .queue-progress { height:6px; background: rgba(134,150,160,0.2); border-radius:4px; overflow:hidden; margin-top:6px; }
                .queue-progress-bar { height:100%; width:0%; background: linear-gradient(90deg, #00a884, #21c8a4); transition: width 0.4s ease; }
                [data-theme="light"] .queue-progress { background: rgba(0,0,0,0.08); }
                [data-theme="light"] .queue-progress-bar { background: linear-gradient(90deg, #00a884, #06b390); }
                
                .queue-message-item:last-child {
                    border-bottom: none;
                }
                
                .queue-message-content {
                    flex: 1;
                    margin-right: 8px;
                    color: var(--secondary, #8696a0);
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                    max-width: 300px;
                }
                
                .queue-message-status { padding: 2px 6px; border-radius: 10px; font-size: 10px; font-weight: bold; border: 1px solid rgba(0,168,132,0.35); }
                
                .status-pending {
                    background: var(--secondary, #8696a0);
                    color: white;
                }
                
                .status-sending {
                    background: var(--accent, #00a884);
                    color: white;
                }
                
                .status-sent {
                    background: #4caf50;
                    color: white;
                }
                
                .status-failed {
                    background: #f44336;
                    color: white;
                }
                
                .queue-summary {
                    text-align: center;
                    padding: 16px;
                    color: var(--secondary, #8696a0);
                    font-style: italic;
                }

                .batch-mode-toggle {
                    display: inline-flex;
                    align-items: center;
                    gap: 4px;
                    font-size: 12px;
                    color: var(--wa-text-secondary, #8696a0);
                    cursor: pointer;
                    margin-right: 8px;
                    font-weight: 500;
                }

                .selected-contacts-info {
                    display: inline-flex;
                    align-items: center;
                    gap: 4px;
                    background: rgba(0, 168, 132, 0.2);
                    padding: 2px 8px;
                    border-radius: 12px;
                    font-size: 11px;
                    color: #e9edef;
                    margin: 0 4px;
                    border: 1px solid #00a884;
                }

                .clear-contacts-btn {
                    background: none;
                    border: none;
                    color: #e9edef;
                    cursor: pointer;
                    font-size: 14px;
                    padding: 0;
                    width: 16px;
                    height: 16px;
                    font-weight: bold;
                }

                .clear-contacts-btn:hover {
                    color: #f44336;
                }

                /* 队列状态美化样式 */

                .queue-row {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    margin: 2px 0;
                }

                .queue-row-main {
                    border-bottom: 1px solid #3b4a54;
                    padding-bottom: 4px;
                    margin-bottom: 4px;
                }

                .queue-row-batch {
                    padding-top: 2px;
                }

                /* 队列信息样式 */
                .queue-info {
                    display: flex;
                    gap: 12px;
                    align-items: center;
                    padding-right: 10px;
                }

                .queue-count {
                    color: #00a884;
                    font-weight: 500;
                    font-size: 10px;
                }

                .typing-delay {
                    color: #8696a0;
                    font-size: 9px;
                }

                /* 主控制按钮 */
                .queue-main-controls {
                    display: flex;
                    gap: 4px;
                }

                .queue-btn-sm {
                    padding: 3px 6px;
                    font-size: 11px;
                    border: none;
                    border-radius: 4px;
                    background: var(--wa-button-primary-background, #00a884);
                    color: white;
                    cursor: pointer;
                    transition: all 0.2s ease;
                    min-width: auto;
                }

                .queue-btn-sm:hover {
                    background: #128c7e;
                    transform: scale(1.05);
                }

                /* 批量控制组样式 */
                .batch-controls-group {
                    display: flex;
                    align-items: center;
                    gap: 8px;
                }

                .batch-toggle {
                    display: flex;
                    align-items: center;
                    gap: 4px;
                    cursor: pointer;
                    font-size: 10px;
                }

                .batch-toggle input[type="checkbox"] {
                    width: 12px;
                    height: 12px;
                    accent-color: #00a884;
                    margin: 0;
                }

                .batch-label {
                    color: #8696a0;
                    font-size: 10px;
                    font-weight: 500;
                }

                /* 间隔设置 */
                .batch-interval {
                    animation: slideIn 0.3s ease-out;
                }

                .interval-label {
                    display: flex;
                    align-items: center;
                    gap: 3px;
                    font-size: 9px;
                    color: #8696a0;
                }


                .interval-input:focus {
                    outline: none;
                    border-color: #00a884;
                    box-shadow: 0 0 0 1px rgba(0, 168, 132, 0.3);
                }

                /* 联系人控制 */
                .batch-contact-controls {
                    display: flex;
                    align-items: center;
                    gap: 6px;
                }

                .contact-btn {
                    padding: 2px 6px;
                    font-size: 9px;
                    border: none;
                    border-radius: 4px;
                    background: #128c7e;
                    color: white;
                    cursor: pointer;
                    transition: all 0.2s ease;
                }

                .contact-btn:hover {
                    background: #075e54;
                }

                .selected-info {
                    display: flex;
                    align-items: center;
                    gap: 3px;
                    background: rgba(0, 168, 132, 0.1);
                    border: 1px solid rgba(0, 168, 132, 0.3);
                    border-radius: 4px;
                    padding: 2px 5px;
                }

                .selected-count {
                    font-size: 9px;
                    color: #00a884;
                    font-weight: 500;
                }

                .clear-btn {
                    width: 14px;
                    height: 14px;
                    border: none;
                    border-radius: 50%;
                    background: rgba(255, 255, 255, 0.1);
                    color: #ff6b6b;
                    cursor: pointer;
                    font-size: 10px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    transition: all 0.2s ease;
                }

                .clear-btn:hover {
                    background: rgba(255, 107, 107, 0.2);
                    transform: scale(1.1);
                }

                /* 动画效果 */
                @keyframes slideIn {
                    from {
                        opacity: 0;
                        transform: translateX(-10px);
                    }
                    to {
                        opacity: 1;
                        transform: translateX(0);
                    }
                }

                /* 移动第一行的延迟显示元素 */
                .enhanced-input-status {
                    padding-bottom: 2px;
                }

                .enhanced-input-status #typingDelay {
                    display: none; /* 因为我们在队列状态中显示了 */
                }

                /* 新增倒计时进度条样式 */
                #sendProgress .countdown-progress-bar-wrapper {
                    width: 100%;
                    height: 18px;
                    background: #f0f0f0;
                    border-radius: 10px;
                    box-shadow: 0 2px 8px rgba(0,0,0,0.06);
                    margin-bottom: 2px;
                    position: relative;
                    overflow: hidden;
                }
                #sendProgress .countdown-progress-bar {
                    height: 100%;
                    width: 100%;
                    background: linear-gradient(90deg, #b0b0b0 0%, #e0e0e0 100%);
                    border-radius: 10px;
                    box-shadow: 0 1px 4px rgba(0,0,0,0.08);
                    transition: transform 0.2s linear;
                    transform-origin: left;
                    position: absolute;
                    left: 0; top: 0;
                }
                #sendProgress .countdown-progress-text {
                    position: absolute;
                    left: 0; right: 0; top: 0; bottom: 0;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    font-size: 13px;
                    color: #444;
                    pointer-events: none;
                    z-index: 2;
                }
                #sendProgress .send-progress-bar {
                    height: 8px;
                    background: #25d366;
                    border-radius: 0 8px 8px 0;
                    transition: width 0.2s linear;
                    width: 0%;
                    margin-top: 2px;
                }
            `;
            document.head.appendChild(style);
            
            this.createCustomInput();
            this.loadDelaySettings();
        },

        // 创建自定义输入界面
        createCustomInput: function() {
            const container = document.createElement('div');
            container.className = 'enhanced-input-container';
            container.id = 'enhancedInputContainer';
            
            container.innerHTML = `
                <div class="enhanced-input-header">
                    <div>
                        <span class="current-chat-info">当前聊天: <span id="currentChatName">未选择</span></span>
                    </div>
                    <div>
                        字数: <span id="charCount">0</span>
                    </div>
                </div>
                
                <div class="enhanced-delay-settings collapsed" id="enhancedDelaySettings">
                    <div class="delay-row">
                        <label>输入延迟基数:</label>
                        <input type="number" id="enhancedTypingBase" value="100" min="50" max="500" step="10">
                        <span>ms/字</span>
                    </div>
                    <div class="delay-row">
                        <label>发送间隔:</label>
                        <input type="number" id="enhancedSendDelay" value="1000" min="500" max="5000" step="100">
                        <span>ms</span>
                    </div>
                    <div class="delay-info">
                        <span>预计延迟: <span id="calculatedDelay">0ms</span></span>
                        <button id="toggleDelaySettings" class="delay-toggle">⚙️</button>
                    </div>
                </div>
                
                <div class="enhanced-input-main">
                    <textarea 
                        id="enhancedTextarea" 
                        class="enhanced-textarea" 
                        placeholder="输入消息内容..."
                        maxlength="4096">
                    </textarea>
                    
                    <div class="enhanced-actions">
                        <button id="sendBtn" class="enhanced-btn" title="发送消息">
                            ➤
                        </button>
                    </div>
                </div>
                
                <div class="typing-indicator" id="typingIndicator" style="display: none;">
                    <span>正在输入</span>
                    <div class="typing-dots">
                        <div class="typing-dot"></div>
                        <div class="typing-dot"></div>
                        <div class="typing-dot"></div>
                    </div>
                    <span id="typingDelay">延迟: 0s</span>
                </div>
                
                <div class="send-queue-status" id="queueStatus" style="display: block;">
                    <!-- 第一行：基本信息和主要控制 -->
                    <div class="queue-row queue-row-main">
                        <div class="queue-info">
                            <span class="queue-count">队列: <span id="queueCount">0</span></span>
                        </div>
                        <div class="queue-main-controls">
                            <button class="queue-btn queue-btn-sm" id="viewQueue">👁️</button>
                            <button class="queue-btn queue-btn-sm" id="pauseQueue">⏸️</button>
                            <button class="queue-btn queue-btn-sm" id="clearQueue">🗑️</button>
                        </div>
                    </div>
                    
                    <!-- 第二行：批量发送控制 -->
                    <div class="queue-row queue-row-batch">
                        <div class="batch-controls-group">
                            <label class="batch-toggle">
                                <input type="checkbox" id="batchModeCheckbox" />
                                <span class="batch-label">批量</span>
                            </label>
                            
                            <div class="batch-interval" id="batchSettings" style="display: none;">
                                <label class="interval-label">
                                    间隔: <input type="number" id="batchInterval" value="100" min="0" max="5000" step="50" class="interval-input"> ms
                                </label>
                            </div>
                        </div>
                        
                        <div class="batch-contact-controls" style="display: none;" id="batchContactControls">
                            <button class="contact-btn" id="selectContactsBtn">👥 选择</button>
                            <div class="selected-info" id="selectedContactsInfo" style="display: none;">
                                <span id="selectedContactsCount" class="selected-count">0</span>
                                <button class="clear-btn" id="clearContactsBtn">×</button>
                            </div>
                        </div>
                    </div>
                </div>
                
                <div class="queue-viewer" id="queueViewer" style="display: none;">
                    <div class="queue-viewer-header">
                        <span>发送队列详情</span>
                        <button class="queue-close" id="closeQueueViewer">×</button>
                    </div>
                    <div class="queue-viewer-content" id="queueViewerContent">
                        <!-- 队列内容将在这里动态生成 -->
                    </div>
                </div>
            `;
            
            // 查找合适的位置插入容器
            const footer = this.findFooter();
            if (footer) {
                
                // 尝试插入到footer之前，如果footer有父元素的话
                if (footer.parentNode) {
                    footer.parentNode.insertBefore(container, footer);
                } else {
                    // 如果footer没有父元素，创建一个包装器
                    const wrapper = document.createElement('div');
                    wrapper.style.position = 'relative';
                    footer.parentNode.replaceChild(wrapper, footer);
                    wrapper.appendChild(container);
                    wrapper.appendChild(footer);
                }
            } else {
                // 如果找不到footer，尝试插入到主聊天区域的底部
                const chatArea = document.querySelector('[data-tab="8"]') || 
                                document.querySelector('.main') ||
                                document.querySelector('#app') ||
                                document.body;
                
                if (chatArea) {
                    // 添加到聊天区域的底部
                    chatArea.appendChild(container);
                    
                    // 调整样式使其固定在底部
                    container.style.position = 'fixed';
                    container.style.bottom = '20px';
                    container.style.left = '50%';
                    container.style.transform = 'translateX(-50%)';
                    container.style.width = '90%';
                    container.style.maxWidth = '600px';
                    container.style.zIndex = '10000';
                } else {
                    console.error('Could not find suitable location for enhanced input');
                }
            }

            // 清理textarea的默认值
            const textarea = document.getElementById('enhancedTextarea');
            if (textarea) {
                textarea.value = '';
            }
        },

        // 绑定事件
        bindEvents: function() {
            // 文本输入事件
            document.addEventListener('input', (e) => {
                if (e.target.id === 'enhancedTextarea') {
                    this.handleTextInput(e);
                } else if (e.target.id === 'enhancedTypingBase' || e.target.id === 'enhancedSendDelay') {
                    this.updateCalculatedDelay();
                    this.saveDelaySettings();
                }
            });

            // 键盘事件
            document.addEventListener('keydown', (e) => {
                if (e.target.id === 'enhancedTextarea') {
                    this.handleKeyDown(e);
                }
            });

            // 中文输入相关事件
            document.addEventListener('compositionstart', (e) => {
                if (e.target.id === 'enhancedTextarea') {
                    this.isComposing = true;
                    this.showChineseInputTip('正在输入中文...');
                }
            });

            document.addEventListener('compositionupdate', (e) => {
                if (e.target.id === 'enhancedTextarea') {
                    this.showChineseInputTip(`输入中: ${e.data || ''}`);
                }
            });

            document.addEventListener('compositionend', (e) => {
                if (e.target.id === 'enhancedTextarea') {
                    this.isComposing = false;
                    this.hideChineseInputTip();
                    // 输入完成后更新延迟计算
                    setTimeout(() => {
                        this.updateCalculatedDelay();
                        // 检查是否需要开始输入状态
                        const text = e.target.value;
                        if (text.length > 0 && this.enabled) {
                            this.startTyping();
                        }
                    }, 50);
                }
            });

            // 点击事件
            document.addEventListener('click', (e) => {
                if (e.target.id === 'sendBtn') {
                    this.sendMessage();
                } else if (e.target.id === 'viewQueue') {
                    // 显示队列查看器并启动实时更新
                    const viewer = document.getElementById('queueViewer');
                    if (viewer) {
                        viewer.style.display = 'block';
                        this.updateQueueViewer();
                        
                        // 启动实时更新
                        if (this.queueUpdateInterval) {
                            clearInterval(this.queueUpdateInterval);
                        }
                        
                        this.queueUpdateInterval = setInterval(() => {
                            const queueViewer = document.getElementById('queueViewer');
                            if (queueViewer && queueViewer.style.display !== 'none') {
                                this.updateQueueViewer();
                            }
                            this.updateQueueStatus();
                        }, 500);
                    }
                } else if (e.target.id === 'closeQueueViewer') {
                    // 隐藏队列查看器并停止实时更新
                    const viewer = document.getElementById('queueViewer');
                    if (viewer) {
                        viewer.style.display = 'none';
                        
                        // 停止实时更新
                        if (this.queueUpdateInterval) {
                            clearInterval(this.queueUpdateInterval);
                            this.queueUpdateInterval = null;
                        }
                    }
                } else if (e.target.id === 'pauseQueue') {
                    this.toggleQueue();
                } else if (e.target.id === 'clearQueue') {
                    this.clearQueue();
                } else if (e.target.id === 'toggleDelaySettings') {
                    this.toggleDelaySettings();
                } else if (e.target.id === 'selectContactsBtn') {
                    // 打开联系人选择器
                    this.showContactSelector();
                } else if (e.target.id === 'clearContactsBtn') {
                    // 清空选中的联系人
                    this.clearSelectedContacts();
                } else if (e.target.id === 'batchInterval') {
                    // 保存批量发送间隔设置
                    const value = parseInt(e.target.value) || 100;
                    localStorage.setItem('wa-js-batch-interval', value);
                }
                
            });

            // 复选框变化事件
            document.addEventListener('change', (e) => {
                if (e.target.id === 'batchModeCheckbox') {
                    this.toggleBatchMode(e.target.checked);
                }
            });

            // 队列查看器拖拽功能
            document.addEventListener('mousedown', (e) => {
                const queueViewer = document.getElementById('queueViewer');
                const header = queueViewer?.querySelector('.queue-viewer-header');
                
                if (header && header.contains(e.target) && e.target.id !== 'closeQueueViewer') {
                    let isDragging = true;
                    const startX = e.clientX - queueViewer.offsetLeft;
                    const startY = e.clientY - queueViewer.offsetTop;
                    
                    // 取消transform，改用left/top定位
                    queueViewer.style.transform = 'none';
                    queueViewer.style.left = queueViewer.offsetLeft + 'px';
                    queueViewer.style.top = queueViewer.offsetTop + 'px';
                    
                    const handleMouseMove = (e) => {
                        if (!isDragging) return;
                        
                        let newX = e.clientX - startX;
                        let newY = e.clientY - startY;
                        
                        // 边界限制
                        const maxX = window.innerWidth - queueViewer.offsetWidth;
                        const maxY = window.innerHeight - queueViewer.offsetHeight;
                        
                        newX = Math.max(0, Math.min(newX, maxX));
                        newY = Math.max(0, Math.min(newY, maxY));
                        
                        queueViewer.style.left = newX + 'px';
                        queueViewer.style.top = newY + 'px';
                    };
                    
                    const handleMouseUp = () => {
                        isDragging = false;
                        document.removeEventListener('mousemove', handleMouseMove);
                        document.removeEventListener('mouseup', handleMouseUp);
                    };
                    
                    document.addEventListener('mousemove', handleMouseMove);
                    document.addEventListener('mouseup', handleMouseUp);
                    
                    e.preventDefault();
                }
            });            

        },

        // 显示中文输入提示
        showChineseInputTip: function(text) {
            let tip = document.getElementById('chineseInputTip');
            if (!tip) {
                tip = document.createElement('div');
                tip.id = 'chineseInputTip';
                tip.style.cssText = `
                    position: absolute;
                    background: linear-gradient(135deg, #128C7E 0%, #075E54 100%);
                    color: white;
                    padding: 6px 12px;
                    border-radius: 8px;
                    font-size: 12px;
                    z-index: 1001;
                    top: -35px;
                    left: 8px;
                    display: none;
                    box-shadow: 0 2px 8px rgba(0,0,0,0.3);
                    border: 1px solid rgba(255,255,255,0.2);
                    backdrop-filter: blur(4px);
                    animation: fadeIn 0.2s ease-in-out;
                `;
                const container = document.getElementById('enhancedInputContainer');
                if (container) {
                    container.style.position = 'relative';
                    container.appendChild(tip);
                    
                    // 添加CSS动画
                    if (!document.getElementById('chinese-input-tip-styles')) {
                        const style = document.createElement('style');
                        style.id = 'chinese-input-tip-styles';
                        style.textContent = `
                            @keyframes fadeIn {
                                from { opacity: 0; transform: translateY(-10px); }
                                to { opacity: 1; transform: translateY(0); }
                            }
                            #chineseInputTip::after {
                                content: '';
                                position: absolute;
                                top: 100%;
                                left: 16px;
                                width: 0;
                                height: 0;
                                border: 6px solid transparent;
                                border-top-color: #128C7E;
                            }
                        `;
                        document.head.appendChild(style);
                    }
                }
            }
            tip.textContent = text;
            tip.style.display = 'block';
        },

        // 隐藏中文输入提示
        hideChineseInputTip: function() {
            const tip = document.getElementById('chineseInputTip');
            if (tip) {
                tip.style.display = 'none';
            }
        },

        // 切换增强输入框
        toggleEnhancedInput: function(enabled) {
            this.enabled = enabled;
            const container = document.getElementById('enhancedInputContainer');
            
            if (enabled) {
                // 显示增强输入框
                if (container) {
                    container.style.display = 'block';
                }
                
                // 更新聊天信息
                this.updateCurrentChat();
                
            } else {
                // 隐藏增强输入框
                if (container) {
                    container.style.display = 'none';
                }
                
                // 停止输入状态
                this.stopTyping();
                
            }
        },


        // 处理文本输入
        handleTextInput: function(e) {
            const text = e.target.value;
            const charCount = document.getElementById('charCount');
            if (charCount) {
                charCount.textContent = text.length;
            }
            
            // 检测中文字符并显示提示
            if (text && /[\u4e00-\u9fff]/.test(text) && !this.isComposing) {
                const chineseChars = (text.match(/[\u4e00-\u9fff]/g) || []).length;
                this.showChineseInputTip(`包含中文字符: ${chineseChars} 个`);
            } else if (!this.isComposing) {
                this.hideChineseInputTip();
            }
            
            // 更新计算延迟
            this.updateCalculatedDelay();
            
            // 开始模拟输入状态（仅在非中文输入时）
            if (!this.isComposing && text.length > 0 && this.enabled) {
                // 只在有活跃聊天时启动输入状态
                const activeChat = WPP.chat && WPP.chat.getActiveChat();
                if (activeChat) {
                    this.startTyping();
                }
            } else if (!this.isComposing && text.length === 0) {
                // 只在有活跃聊天时停止输入状态
                const activeChat = WPP.chat && WPP.chat.getActiveChat();
                if (activeChat) {
                    this.stopTyping();
                }
            }
        },

        // 计算基于文本长度的延迟
        calculateTypingDelay: function(message) {
            const settings = this.getEnhancedDelaySettings();
            const baseDelay = settings.typingBase;
            
            // 基本计算因子
            const textLength = message.length;
            const wordCount = message.split(/\s+/).filter(word => word.length > 0).length;
            const sentenceCount = message.split(/[.!?]+/).filter(s => s.trim().length > 0).length;
            const hasEmojis = /[\u{1F600}-\u{1F64F}]|[\u{1F300}-\u{1F5FF}]|[\u{1F680}-\u{1F6FF}]|[\u{1F1E0}-\u{1F1FF}]|[\u{2600}-\u{26FF}]|[\u{2700}-\u{27BF}]/u.test(message);
            const hasSpecialChars = /[^\w\s\u4e00-\u9fff]/.test(message);
            
            // 智能延迟计算
            let calculatedDelay = baseDelay;
            
            // 基于文本长度
            calculatedDelay += textLength * 50; // 每个字符增加50ms
            
            // 基于单词数量 (考虑思考时间)
            calculatedDelay += wordCount * 100; // 每个单词增加100ms
            
            // 基于句子数量 (考虑标点符号的停顿)
            calculatedDelay += sentenceCount * 200; // 每个句子增加200ms
            
            // 表情符号需要额外时间选择
            if (hasEmojis) {
                const emojiCount = (message.match(/[\u{1F600}-\u{1F64F}]|[\u{1F300}-\u{1F5FF}]|[\u{1F680}-\u{1F6FF}]|[\u{1F1E0}-\u{1F1FF}]|[\u{2600}-\u{26FF}]|[\u{2700}-\u{27BF}]/gu) || []).length;
                calculatedDelay += emojiCount * 500; // 每个表情增加500ms
            }
            
            // 特殊字符需要额外时间
            if (hasSpecialChars) {
                calculatedDelay += 300; // 特殊字符基础增加300ms
            }
            
            // 中文字符需要更多输入时间
            const chineseChars = (message.match(/[\u4e00-\u9fff]/g) || []).length;
            calculatedDelay += chineseChars * 80; // 每个中文字符增加80ms
            
            // 大写字母需要额外的Shift键时间
            const upperCaseCount = (message.match(/[A-Z]/g) || []).length;
            calculatedDelay += upperCaseCount * 30; // 每个大写字母增加30ms
            
            // 数字和符号的组合延迟
            const numbersCount = (message.match(/[0-9]/g) || []).length;
            calculatedDelay += numbersCount * 40; // 每个数字增加40ms
            
            // 根据消息复杂度进行调整
            let complexityMultiplier = 1;
            
            // 简单消息 (短且常用)
            if (textLength <= 10 && wordCount <= 2) {
                complexityMultiplier = 0.6; // 减少40%延迟
            }
            // 复杂消息 (长且多句)
            else if (textLength > 50 && sentenceCount > 2) {
                complexityMultiplier = 1.3; // 增加30%延迟
            }
            // 极复杂消息
            else if (textLength > 100) {
                complexityMultiplier = 1.5; // 增加50%延迟
            }
            
            calculatedDelay *= complexityMultiplier;
            
            // 随机化因子 (模拟人类输入的不规律性)
            const randomFactor = 0.8 + (Math.random() * 0.4); // 80%-120%的随机范围
            calculatedDelay *= randomFactor;
            
            // 设置合理的最小和最大值
            const minDelay = 500; // 最少500ms
            const maxDelay = 600000; // 最多600秒
            
            calculatedDelay = Math.max(minDelay, Math.min(maxDelay, calculatedDelay));
            
            return Math.round(calculatedDelay);
        },

        // 更新计算出的延迟显示
        updateCalculatedDelay: function() {
            const textarea = document.getElementById('enhancedTextarea');
            const delayDisplay = document.getElementById('calculatedDelay');
            
            if (textarea && delayDisplay) {
                const delay = this.calculateTypingDelay(textarea.value);
                delayDisplay.textContent = delay + 'ms';
                
                // 同时更新输入指示器的延迟显示
                const typingDelay = document.getElementById('typingDelay');
                if (typingDelay) {
                    typingDelay.textContent = `延迟: ${(delay / 1000).toFixed(1)}s`;
                }
            }
        },

        // 切换延迟设置显示
        toggleDelaySettings: function() {
            const settings = document.getElementById('enhancedDelaySettings');
            if (settings) {
                settings.classList.toggle('collapsed');
                
                const button = document.getElementById('toggleDelaySettings');
                if (button) {
                    button.textContent = settings.classList.contains('collapsed') ? '⚙️' : '🔧';
                }
            }
        },

        // 获取增强输入框的延迟设置
        getEnhancedDelaySettings: function() {
            const typingBase = parseInt(document.getElementById('enhancedTypingBase')?.value || 100);
            const sendDelay = parseInt(document.getElementById('enhancedSendDelay')?.value || 1000);
            
            return {
                typingBase,
                sendDelay
            };
        },

        // 处理键盘事件
        handleKeyDown: function(e) {
            // Ctrl/Cmd + Enter 发送消息
            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                e.preventDefault();
                this.sendMessage();
            }
        },

        // 批量发送相关状态
        batchMode: {
            enabled: false,
            selectedContacts: [],
        },

        // 切换批量发送模式
        toggleBatchMode: function(enabled) {
            this.batchMode.enabled = enabled;
            const batchContactControls = document.getElementById('batchContactControls');
            const contactsInfo = document.getElementById('selectedContactsInfo');
            const batchSettings = document.getElementById('batchSettings');
            
            if (enabled) {
                batchContactControls.style.display = 'flex';
                batchSettings.style.display = 'inline-block';
                if (this.batchMode.selectedContacts.length > 0) {
                    contactsInfo.style.display = 'inline-block';
                }
            } else {
                batchContactControls.style.display = 'none';
                contactsInfo.style.display = 'none';
                batchSettings.style.display = 'none';
                this.clearSelectedContacts();
            }
        },

        // 显示联系人选择器
        showContactSelector: function() {
            // 移除可能存在的旧模态框
            const existingModal = document.getElementById('simpleContactModal');
            if (existingModal) {
                existingModal.remove();
            }

            const modal = document.createElement('div');
            modal.id = 'simpleContactModal';
            modal.style.cssText = `
                position: fixed;
                top: 0;
                left: 0;
                width: 100%;
                height: 100%;
                background: rgba(0, 0, 0, 0.8);
                display: flex;
                justify-content: center;
                align-items: center;
                z-index: 10001;
                backdrop-filter: blur(4px);
            `;

            modal.innerHTML = `
                <div style="
                    background: var(--wa-modal-background, #2a3942);
                    border-radius: 12px;
                    width: 500px;
                    max-height: 650px;
                    overflow: hidden;
                    border: 2px solid var(--wa-button-primary-background, #00a884);
                    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.4);
                ">
                    <div style="
                        padding: 10px;
                        border-bottom: 1px solid var(--wa-border-color, #3b4a54);
                        background: var(--wa-button-primary-background, #00a884);
                        color: white;
                        font-weight: bold;
                        display: flex;
                        justify-content: space-between;
                        align-items: center;
                    ">
                        <h3 style="margin: 0; color: white; font-size: 16px;">📱 选择联系人</h3>
                        <button id="closeSimpleModal" style="
                            background: none;
                            border: none;
                            color: white;
                            font-size: 18px;
                            cursor: pointer;
                            padding: 4px 8px;
                            border-radius: 4px;
                        ">×</button>
                    </div>
                    <div style="padding: 16px;">
                        <!-- 添加ID标签快速选择区域 -->
                        <div id="contactPickerIdTagsList" style="
                            display: flex;
                            flex-wrap: wrap;
                            gap: 8px;
                            margin-bottom: 12px;
                            min-height: 25px;
                            padding: 6px;
                            align-content: center;
                            background: var(--wa-input-background, #1f2937);
                            border: 1px solid var(--wa-border-color, #3b4a54);
                            border-radius: 8px;
                        "></div>
                        <input 
                            type="text" 
                            id="simpleContactSearch" 
                            placeholder="🔍 搜索联系人..." 
                            style="
                                width: 100%;
                                padding: 10px;
                                margin-bottom: 12px;
                                border: 1px solid var(--wa-border-color, #3b4a54);
                                border-radius: 8px;
                                background: var(--wa-input-background, #1f2937);
                                color: var(--wa-text-primary, #e9edef);
                                font-size: 14px;
                                box-sizing: border-box;
                            "
                        />
                        <div 
                            id="simpleContactsList" 
                            style="
                                max-height: 350px;
                                overflow-y: auto;
                                border: 1px solid var(--wa-border-color, #3b4a54);
                                border-radius: 8px;
                                background: var(--wa-input-background, #1f2937);
                            "
                        >
                            <div style="
                                padding: 20px;
                                text-align: center;
                                color: #8696a0;
                                font-size: 14px;
                            ">正在加载联系人...</div>
                        </div>
                    </div>
                    <div style="
                        padding: 16px;
                        border-top: 1px solid var(--wa-border-color, #3b4a54);
                        display: flex;
                        justify-content: space-between;
                        background: var(--wa-input-background, #1f2937);
                    ">
                        <button id="cancelSelect" style="
                            padding: 8px 16px;
                            border: 1px solid var(--wa-border-color, #3b4a54);
                            border-radius: 6px;
                            background: transparent;
                            color: var(--wa-text-primary, #e9edef);
                            cursor: pointer;
                            font-size: 14px;
                        ">取消</button>
                        <button id="confirmSelect" style="
                            padding: 8px 16px;
                            border: none;
                            border-radius: 6px;
                            background: var(--wa-button-primary-background, #00a884);
                            color: white;
                            cursor: pointer;
                            font-weight: bold;
                            font-size: 14px;
                        ">确认选择 (<span id="selectedContactCount">0</span>)</button>
                    </div>
                </div>
            `;

            document.body.appendChild(modal);
            
            // 绑定事件
            this.initSimpleContactPicker(modal);
            
            // 加载联系人
            this.loadContactsForSimplePicker();
            
            // 渲染ID标签列表
            setTimeout(() => {
                this.renderContactPickerIdTags();
            }, 100); // 延迟100ms确保DOM已创建
        },

        // 初始化联系人选择器
        initSimpleContactPicker: function(modal) {
            const self = this; // 移到最前面
            const closeBtn = document.getElementById('closeSimpleModal');
            const cancelBtn = document.getElementById('cancelSelect');
            const confirmBtn = document.getElementById('confirmSelect');
            const searchInput = document.getElementById('simpleContactSearch');

            const closeModal = () => modal.remove();

            closeBtn.addEventListener('click', closeModal);
            cancelBtn.addEventListener('click', closeModal);
            modal.addEventListener('click', (e) => {
                if (e.target === modal) closeModal();
            });

            searchInput.addEventListener('input', (e) => {
                self.filterSimpleContactsList(e.target.value);
            });

            confirmBtn.addEventListener('click', () => {
                
                const selectedContacts = [];
                const checkedBoxes = modal.querySelectorAll('input[type="checkbox"]:checked');
                
                checkedBoxes.forEach(checkbox => {
                    const contactItem = checkbox.closest('.simple-contact-item');
                    if (contactItem) {
                        selectedContacts.push({
                            id: contactItem.dataset.contactId,
                            name: contactItem.dataset.contactName
                        });
                    }
                });
                
                self.batchMode.selectedContacts = selectedContacts;
                self.updateSelectedContactsDisplay();
                closeModal();
                
                self.showNotification(`已选择 ${selectedContacts.length} 个联系人`);
            });

            modal.addEventListener('change', (e) => {
                if (e.target.type === 'checkbox') {
                    const checkedCount = modal.querySelectorAll('input[type="checkbox"]:checked').length;
                    document.getElementById('selectedContactCount').textContent = checkedCount;
                }
            });
        },

        // 加载联系人列表
        loadContactsForSimplePicker: function() {
            const contactsList = document.getElementById('simpleContactsList');
            
            setTimeout(async () => {
                try {
                    const chats = await WPP.chat.list();
                    const contacts = [];

                    for (const chat of chats) {
                        if (chat.isGroup) {
                            contacts.push({
                                id: chat.id._serialized,
                                name: chat.name || 'Unknown Group',
                                type: 'group',
                                isGroup: true,
                                participantsCount: chat.groupMetadata?.participants?.length || 0
                            });
                        } else {
                            contacts.push({
                                id: chat.id._serialized,
                                name: chat.name || chat.pushname || chat.id.user,
                                type: 'contact',
                                isGroup: false
                            });
                        }
                    }

                    this.renderSimpleContactsList(contacts);
                } catch (error) {
                    console.error('Failed to load contacts:', error);
                    contactsList.innerHTML = `
                        <div style="padding: 20px; text-align: center; color: #f44336; font-size: 14px;">
                            加载联系人失败，请重试
                        </div>
                    `;
                }
            }, 100);
        },

        // 渲染联系人列表
        renderSimpleContactsList: function(contacts) {
            const contactsList = document.getElementById('simpleContactsList');
            
            if (contacts.length === 0) {
                contactsList.innerHTML = `
                    <div style="padding: 20px; text-align: center; color: #8696a0; font-size: 14px;">
                        没有找到联系人
                    </div>
                `;
                return;
            }

            const html = contacts.map(contact => `
                <div class="simple-contact-item" 
                     data-contact-id="${contact.id}" 
                     data-contact-name="${contact.name}"
                     style="
                        padding: 12px;
                        border-bottom: 1px solid #3b4a54;
                        display: flex;
                        align-items: center;
                        gap: 12px;
                        cursor: pointer;
                        transition: background-color 0.2s;
                     "
                >
                    <input type="checkbox" style="
                        width: 16px;
                        height: 16px;
                        accent-color: #00a884;
                        cursor: pointer;
                    " />
                    <div style="flex: 1;">
                        <div style="
                            color: #8696a0;
                            font-weight: 500;
                            font-size: 14px;
                            margin-bottom: 2px;
                        ">${contact.name}</div>
                        <div style="
                            color: #8696a0;
                            font-size: 12px;
                            word-break: break-all;
                        ">${contact.id}</div>
                        <div style="
                            color: #00a884;
                            font-size: 11px;
                            margin-top: 2px;
                        ">${contact.isGroup ? `群组 (${contact.participantsCount} 成员)` : '个人'}</div>
                    </div>
                </div>
            `).join('');

            contactsList.innerHTML = html;

            contactsList.querySelectorAll('.simple-contact-item').forEach(item => {
                // 鼠标悬停效果
                item.addEventListener('mouseenter', function() {
                    this.style.backgroundColor = '#374151';
                });
                
                item.addEventListener('mouseleave', function() {
                    this.style.backgroundColor = 'transparent';
                });
                
                // 点击选择联系人
                item.addEventListener('click', (e) => {
                    if (e.target.type !== 'checkbox') {
                        const checkbox = item.querySelector('input[type="checkbox"]');
                        checkbox.checked = !checkbox.checked;
                        checkbox.dispatchEvent(new Event('change', { bubbles: true }));
                    }
                });
            });
        },

        // 过滤联系人列表
        filterSimpleContactsList: function(query) {
            const contactItems = document.querySelectorAll('.simple-contact-item');
            const lowerQuery = query.toLowerCase();

            contactItems.forEach(item => {
                const name = item.dataset.contactName.toLowerCase();
                const id = item.dataset.contactId.toLowerCase();
                
                if (name.includes(lowerQuery) || id.includes(lowerQuery)) {
                    item.style.display = 'flex';
                } else {
                    item.style.display = 'none';
                }
            });
        },

        // 清空选中的联系人
        clearSelectedContacts: function() {
            this.batchMode.selectedContacts = [];
            this.updateSelectedContactsDisplay();
        },

        updateSelectedContactsDisplay: function() {
            const countSpan = document.getElementById('selectedContactsCount');
            const contactsInfo = document.getElementById('selectedContactsInfo');
            const checkbox = document.getElementById('batchModeCheckbox');
            
            if (countSpan) {
                countSpan.textContent = `已选择 ${this.batchMode.selectedContacts.length} 个联系人`;
            }
            
            if (contactsInfo && checkbox?.checked) {
                contactsInfo.style.display = this.batchMode.selectedContacts.length > 0 ? 'inline-flex' : 'none';
            }
        
        },

        // 渲染联系人选择器中的ID标签列表
        renderContactPickerIdTags: function() {
            const tagsList = document.getElementById('contactPickerIdTagsList');
            if (!tagsList) {
                return;
            }
            
            // 尝试从不同来源获取ID标签
            let tags = {};
            if (this.loadIdTags && typeof this.loadIdTags === 'function') {
                tags = this.loadIdTags();
            } else if (window.ChatFunctions && window.ChatFunctions.loadIdTags) {
                tags = window.ChatFunctions.loadIdTags();
            } else if (this.idTags) {
                tags = this.idTags;
            } else if (window.ChatFunctions && window.ChatFunctions.idTags) {
                tags = window.ChatFunctions.idTags;
            }
            
            tagsList.innerHTML = '';
            
            if (Object.keys(tags).length === 0) {
                tagsList.innerHTML = '<div style="color: #8696a0; font-size: 12px; text-align: center; width: 100%; padding: 8px; line-height: 1.5;">暂无ID标签<br>先在聊天功能中保存ID标签，然后在此处双击快速选择</div>';
                return;
            }
            
            // 保存当前上下文的引用
            const self = this;
            const chatFunctions = window.ChatFunctions || this;
            
            Object.keys(tags).forEach(tag => {
                const tagElement = document.createElement('span');
                tagElement.className = 'contact-picker-id-tag';
                tagElement.textContent = tag;
                tagElement.title = "双击快速选择对应的联系人ID";

                // 双击事件：快速选择对应的联系人
                tagElement.addEventListener('dblclick', async () => {
                    try {
                        const tagIds = tags[tag];
                        
                        // 使用正确的上下文调用解析方法
                        let parsedIds = [];
                        if (chatFunctions.parseRecipients) {
                            parsedIds = chatFunctions.parseRecipients(tagIds);
                        } else {
                            // 如果方法不存在，使用简单的解析逻辑
                            parsedIds = tagIds.split(/[\n,]+/).map(id => id.trim()).filter(id => id !== '');
                        }
                        
                        // 取消所有当前选中的联系人  
                        const modal = tagElement.closest('[style*="background: var(--wa-modal-background, #2a3942)"]') || 
                                    document.querySelector('[style*="background: var(--wa-modal-background, #2a3942)"]');
                        if (!modal) {
                            WA_JS_Panel.showToast('无法找到联系人选择窗口');
                            return;
                        }
                        const allCheckboxes = modal.querySelectorAll('input[type="checkbox"]');
                        allCheckboxes.forEach(checkbox => {
                            checkbox.checked = false;
                        });
                        
                        // 选中标签对应的联系人
                        let selectedCount = 0;
                        for (const id of parsedIds) {
                            // 使用正确的上下文调用格式化方法
                            let formattedId = id;
                            if (chatFunctions.formatRecipient) {
                                formattedId = chatFunctions.formatRecipient(id);
                            } else {
                                // 如果方法不存在，使用简单的格式化逻辑
                                if (!id.includes('@')) {
                                    const cleanNumber = id.replace(/\D/g, '');
                                    formattedId = cleanNumber.length >= 15 ? `${cleanNumber}@g.us` : `${cleanNumber}@c.us`;
                                }
                            }
                            
                            const contactItem = modal.querySelector(`[data-contact-id="${formattedId}"]`);
                            if (contactItem) {
                                const checkbox = contactItem.querySelector('input[type="checkbox"]');
                                if (checkbox) {
                                    checkbox.checked = true;
                                    selectedCount++;
                                }
                            }
                        }
                        
                        // 更新选中计数
                        const countElement = document.getElementById('selectedContactCount');
                        if (countElement) {
                            countElement.textContent = selectedCount;
                        }
                        
                        // 触发change事件来更新计数显示
                        const changeEvent = new Event('change', { bubbles: true });
                        if (modal.querySelector('input[type="checkbox"]')) {
                            modal.querySelector('input[type="checkbox"]').dispatchEvent(changeEvent);
                        }
                        
                        // 显示反馈
                        WA_JS_Panel.showToast(`已选择标签 "${tag}" 对应的 ${selectedCount}/${parsedIds.length} 个联系人`);
                        
                        // 高亮当前选中的标签
                        document.querySelectorAll('.contact-picker-id-tag').forEach(el => {
                            el.classList.remove('active');
                        });
                        tagElement.classList.add('active');
                        
                    } catch (error) {
                        console.error('选择标签联系人失败:', error);
                        WA_JS_Panel.showToast(`选择失败: ${error.message}`);
                    }
                });

                tagsList.appendChild(tagElement);
            });
        },

        // 发送消息
        sendMessage: async function() {
            const textarea = document.getElementById('enhancedTextarea');
            const message = textarea.value.trim();
            
            if (!message) {
                this.showNotification('请输入消息内容');
                return;
            }
            
            // 检测中文字符并弹窗确认
            if (/[\u4e00-\u9fff]/.test(message)) {
                if (!confirm('你输入的文字是中文，是否继续发送？')) {
                    return;
                }
            }
            
            try {
                // 检查WPP是否可用
                if (typeof WPP === 'undefined' || !WPP.chat) {
                    this.showNotification('WhatsApp API未就绪，请刷新页面重试');
                    return;
                }

                // 检查是否启用批量发送模式
                if (this.batchMode.enabled && this.batchMode.selectedContacts.length > 0) {
                    // 批量发送逻辑
                    await this.sendBatchMessage(message);
                } else {
                    // 原有的单个发送逻辑
                    const chat = WPP.chat.getActiveChat();
                    if (!chat) {
                        this.showNotification('请先选择一个聊天');
                        return;
                    }
                    
                    // 添加到发送队列
                    this.addToQueue(chat.id, message);
                    this.showNotification('消息已添加到发送队列');
                }
                
                // 清空输入框
                textarea.value = '';
                this.handleTextInput({ target: textarea });
                
            } catch (error) {
                console.error('发送消息失败:', error);
                this.showNotification('发送失败: ' + error.message);
            }
        },

        // 批量发送消息
        sendBatchMessage: async function(message) {
            const totalContacts = this.batchMode.selectedContacts.length;
            const settings = this.getEnhancedDelaySettings();
            const batchInterval = parseInt(document.getElementById('batchInterval')?.value || 100);
            
            // 显示开始提示
            this.showNotification(`🚀 开始并发批量发送给 ${totalContacts} 个联系人，间隔 ${batchInterval}ms...`, 3000);
            
            console.log(`开始批量发送: ${totalContacts} 个联系人，间隔: ${batchInterval}ms`);
            
            let successCount = 0;
            let failCount = 0;
            
            // 创建所有发送任务的Promise数组
            const sendTasks = this.batchMode.selectedContacts.map((contact, index) => {
                return new Promise(async (resolve) => {
                    try {
                        // 按间隔延迟启动
                        await new Promise(r => setTimeout(r, index * batchInterval));
                        
                        const currentIndex = index + 1;
                        
                        // 显示当前联系人状态
                        this.showNotification(`📝 开始给 ${contact.name} 发送... (${currentIndex}/${totalContacts})`, 1500);
                        
                        // 计算输入延迟
                        const typingDelay = this.calculateTypingDelay(message);
                        
                        // 模拟输入状态
                        if (this.enabled && typingDelay > 0) {
                            await WPP.chat.markIsComposing(contact.id);
                            
                            // 在输入过程中显示状态
                            const typingSeconds = Math.ceil(typingDelay / 1000);
                            this.showNotification(`⌨️ 给 ${contact.name} 输入中... ${typingSeconds}s (${currentIndex}/${totalContacts})`, Math.min(typingDelay, 2000));
                            
                            await new Promise(r => setTimeout(r, typingDelay));
                            await WPP.chat.markIsPaused(contact.id);
                        }
                        
                        // 发送消息
                        await WPP.chat.sendTextMessage(contact.id, message);
                        
                        successCount++;
                        console.log(`✅ 已发送给: ${contact.name}`);
                        
                        // 显示成功状态
                        this.showNotification(`✅ 成功发送给 ${contact.name} (${currentIndex}/${totalContacts})`, 1500);
                        
                        resolve({ success: true, contact: contact.name });
                        
                    } catch (error) {
                        failCount++;
                        console.error(`❌ 发送失败: ${contact.name}`, error);
                        this.showNotification(`❌ 发送给 ${contact.name} 失败: ${error.message}`, 3000);
                        resolve({ success: false, contact: contact.name, error: error.message });
                    }
                });
            });
            
            // 等待所有发送任务完成
            const results = await Promise.all(sendTasks);
            
            // 完成后清空输入框
            const textarea = document.getElementById('enhancedTextarea');
            if (textarea) {
                textarea.value = '';
                this.handleTextInput({ target: textarea });
            }
            
            // 显示最终结果
            const resultMessage = `🎉 批量发送完成！✅ 成功: ${successCount} ${failCount > 0 ? `❌ 失败: ${failCount}` : ''}`;
            this.showNotification(resultMessage, 5000);
            
            // 详细结果日志
            results.forEach(result => {
                if (result.success) {
                    console.log(`✅ ${result.contact}: 发送成功`);
                } else {
                    console.log(`❌ ${result.contact}: ${result.error}`);
                }
            });
        },

        // 发送给单个联系人的函数（从原有代码中提取）
        sendToContact: async function(contactId, message) {
            // 这里复用您原有的发送逻辑
            // 比如模拟输入状态、发送消息等
            
            // 模拟输入状态
            if (this.enabled) {
                await WPP.chat.markIsComposing(contactId);
                const typingDelay = this.calculateTypingDelay(message);
                await new Promise(resolve => setTimeout(resolve, typingDelay));
            }
            
            // 发送消息
            await WPP.chat.sendTextMessage(contactId, message);
        },

        // 添加到发送队列
        addToQueue: function(chatId, message) {
            if (!this.sendQueues.has(chatId)) {
                this.sendQueues.set(chatId, []);
            }
            
            const queue = this.sendQueues.get(chatId);
            queue.push({
                id: Date.now(),
                message: message,
                timestamp: new Date(),
                status: 'pending'
            });
            
            this.updateQueueStatus();
            this.processQueue(chatId);
        },

        // 处理发送队列
        processQueue: async function(chatId) {
            // 检查该聊天是否已在处理中
            if (this.processingSessions.has(chatId)) {
                return;
            }

            const queue = this.sendQueues.get(chatId);
            if (!queue || queue.length === 0) return;
            
            // 找到第一个待发送的消息
            const pendingMessage = queue.find(msg => msg.status === 'pending');
            if (!pendingMessage) return;
            
            // 标记该聊天为处理中
            this.processingSessions.set(chatId, {
                startTime: Date.now(),
                currentMessage: pendingMessage
            });
            
            this.globalQueueStatus.activeSessions.add(chatId);
            
            try {
                pendingMessage.status = 'sending';
                this.updateQueueStatus();
                
                // 获取增强输入框的延迟设置
                const enhancedSettings = this.getEnhancedDelaySettings();
                
                // 计算基于消息文本长度的输入延迟
                const typingDelay = this.calculateTypingDelay(pendingMessage.message);
                const sendDelay = enhancedSettings.sendDelay;

                // 输入延迟开始时间
                pendingMessage.typingStartTime = Date.now();
                
                // 模拟输入延迟
                if (typingDelay > 0) {
                    await WPP.chat.markIsComposing(chatId);
                    await this.delay(typingDelay);
                    await WPP.chat.markIsPaused(chatId);
                }
                
                // 发送消息
                const result = await WPP.chat.sendTextMessage(chatId, pendingMessage.message);
                
                pendingMessage.status = 'sent';
                pendingMessage.result = result;
                pendingMessage.sentTime = Date.now();
                
                
                // 等待发送间隔（只对同一个聊天的下一条消息）
                if (sendDelay > 0) {
                    await this.delay(sendDelay);
                }
                
            } catch (error) {
                console.error('队列发送失败:', error);
                pendingMessage.status = 'failed';
                pendingMessage.error = error.message;
                pendingMessage.failTime = Date.now();
                this.showNotification(`发送失败: ${error.message}`);
            } finally {
                // 移除处理会话标记
                this.processingSessions.delete(chatId);
                this.globalQueueStatus.activeSessions.delete(chatId);
                
                this.updateQueueStatus();
                this.updateQueueViewer();
                
                // 检查是否还有待处理的消息，如果有则继续处理
                setTimeout(() => {
                    const remainingQueue = this.sendQueues.get(chatId);
                    const hasMorePending = remainingQueue && remainingQueue.some(msg => msg.status === 'pending');
                    
                    if (hasMorePending) {
                        this.processQueue(chatId);
                    }
                }, 100);
            }
        },

        // 延迟函数
        delay: function(ms) {
            return new Promise(resolve => setTimeout(resolve, ms));
        },

        // 开始模拟输入状态（支持多聊天并行）
        startTyping: function(targetChatId) {
            try {
                // 检查WPP是否可用
                if (typeof WPP === 'undefined' || !WPP.chat) {
                    console.warn('WPP not available for typing status');
                    return;
                }

                // 如果指定了chatId，使用指定的；否则使用当前活跃聊天
                let chatId = targetChatId;
                if (!chatId) {
                    const chat = WPP.chat.getActiveChat();
                    if (!chat) {
                        console.warn('No active chat for typing status');
                        return;
                    }
                    chatId = chat.id;
                }
                
                // 检查该聊天是否已经在输入中
                if (this.typingIntervals.has(chatId)) {
                    return;
                }
                
                // 更新UI状态（仅当是当前聊天时）
                const currentChat = WPP.chat.getActiveChat();
                if (currentChat && currentChat.id === chatId) {
                    this.isTypingActive = true;
                    const indicator = document.getElementById('typingIndicator');
                    if (indicator) {
                        indicator.style.display = 'flex';
                    }
                    // 更新延迟显示（基于当前文本长度）
                    this.updateCalculatedDelay();
                }
                
                // 发送输入状态
                WPP.chat.markIsComposing(chatId).catch(error => {
                    console.warn(`Failed to send typing status for ${chatId}:`, error);
                });
                
                // 定期发送输入状态
                const interval = setInterval(() => {
                    if (this.enabled) {
                        if (typeof WPP !== 'undefined' && WPP.chat) {
                            WPP.chat.markIsComposing(chatId).catch(error => {
                                console.warn(`Failed to maintain typing status for ${chatId}:`, error);
                            });
                        }
                    } else {
                        clearInterval(interval);
                        this.typingIntervals.delete(chatId);
                    }
                }, 8000); // 每8秒重新发送一次
                
                this.typingIntervals.set(chatId, interval);
                
            } catch (error) {
                console.error('Error starting typing status:', error);
            }
        },

        // 停止模拟输入状态（支持多聊天）
        stopTyping: function(targetChatId = null) {
            try {
                // 如果指定了chatId，停止指定聊天；否则停止当前聊天
                let chatId = targetChatId;
                if (!chatId) {
                    const chat = WPP.chat && WPP.chat.getActiveChat();
                    if (!chat) return;
                    chatId = chat.id;
                }
                
                // 停止该聊天的输入状态
                if (WPP.chat && WPP.chat.markIsPaused) {
                    WPP.chat.markIsPaused(chatId).catch(error => {
                        console.warn(`Failed to stop typing status for ${chatId}:`, error);
                    });
                }
                
                // 清理定时器
                const interval = this.typingIntervals.get(chatId);
                if (interval) {
                    clearInterval(interval);
                    this.typingIntervals.delete(chatId);
                }
                
                // 更新UI状态（仅当是当前聊天时）
                const currentChat = WPP.chat && WPP.chat.getActiveChat();
                if (currentChat && currentChat.id === chatId) {
                    this.isTypingActive = false;
                    const indicator = document.getElementById('typingIndicator');
                    if (indicator) {
                        indicator.style.display = 'none';
                    }
                }
                
                
            } catch (error) {
                console.error('Error stopping typing status:', error);
            }
        },

        // 更新当前聊天信息
        updateCurrentChat: function() {
            try {
                const chat = WPP.chat.getActiveChat();
                const chatNameElement = document.getElementById('currentChatName');
                
                if (chat && chatNameElement) {
                    // 优先显示用户设置的备注名称，然后是聊天名称，最后是ID
                    let displayName = chat.name || chat.id;
                    
                    // 尝试获取联系人备注信息
                    if (chat.contact && chat.contact.id) {
                        try {
                            // 使用WPP获取联系人详细信息
                            const contactId = typeof chat.contact.id === 'object' ? 
                                            chat.contact.id._serialized : chat.contact.id;
                            
                            // 获取联系人的pushname或备注
                            if (chat.contact.name && chat.contact.name !== chat.contact.pushname) {
                                displayName = `${chat.contact.name} (${chat.contact.pushname || chat.name || contactId})`;
                            } else if (chat.contact.pushname) {
                                displayName = `${chat.contact.pushname} (${contactId})`;
                            } else {
                                displayName = `${chat.name || contactId}`;
                            }
                        } catch (error) {
                            console.warn('获取联系人备注失败:', error);
                        }
                    }
                    
                    // 如果是群组，显示群组名称和成员数
                    if (chat.isGroup) {
                        const memberCount = chat.groupMetadata ? 
                                          ` (${chat.groupMetadata.participants?.length || 0} 成员)` : '';
                        displayName = `${chat.name}${memberCount}`;
                    }
                    
                    chatNameElement.textContent = displayName;
                    chatNameElement.title = `完整ID: ${chat.id}`; // 鼠标悬停显示完整ID
                    this.currentChatId = chat.id;
                    this.updateQueueStatus();
                } else if (chatNameElement) {
                    chatNameElement.textContent = '未选择';
                    chatNameElement.title = '';
                    this.currentChatId = null;
                }
            } catch (error) {
                console.error('更新聊天信息失败:', error);
            }
        },

        // 清理特定聊天的输入状态（仅在必要时使用）
        cleanupChatTypingState: function(chatId) {
            try {
                // 清理该聊天的输入状态定时器
                const interval = this.typingIntervals.get(chatId);
                if (interval) {
                    clearInterval(interval);
                    this.typingIntervals.delete(chatId);
                }
                
                // 停止输入状态
                if (typeof WPP !== 'undefined' && WPP.chat && WPP.chat.markIsPaused) {
                    WPP.chat.markIsPaused(chatId).catch(error => {
                        console.warn(`Failed to stop typing for chat ${chatId}:`, error);
                    });
                }
                
                // 注意：不再自动重置UI，让其他聊天的输入状态可以继续
                console.log(`Cleaned up typing state for chat: ${chatId}`);
            } catch (error) {
                console.warn(`Error cleaning up typing state for chat ${chatId}:`, error);
            }
        },

        // 监听聊天切换
        observeChatChanges: function() {
            // 监听URL变化
            let lastUrl = location.href;
            new MutationObserver(() => {
                const url = location.href;
                if (url !== lastUrl) {
                    lastUrl = url;
                    if (this.enabled) {
                        setTimeout(() => {
                            this.updateCurrentChat();
                        }, 500);
                    }
                }
            }).observe(document, { subtree: true, childList: true });
            
            // 监听聊天选择
            setInterval(() => {
                if (this.enabled) {
                    const chat = WPP.chat && WPP.chat.getActiveChat();
                    if (chat && chat.id !== this.currentChatId) {
                        this.updateCurrentChat();
                    }
                }
            }, 1000);
        },

        // 更新队列状态
        updateQueueStatus: function() {
            const statusElement = document.getElementById('queueStatus');
            const countElement = document.getElementById('queueCount');
            
            if (!statusElement || !countElement) return;
            
            let totalMessages = 0;
            this.sendQueues.forEach(queue => {
                totalMessages += queue.filter(msg => msg.status === 'pending' || msg.status === 'sending').length;
            });
            
            if (totalMessages > 0) {
                statusElement.style.display = 'flex'; // 始终显示队列状态
                countElement.textContent = totalMessages;
            } else {
                statusElement.style.display = 'flex'; // 始终显示队列状态
            }
        },

        // 切换队列暂停/继续
        toggleQueue: function() {
            // 这里可以实现队列的暂停和继续逻辑
            const button = document.getElementById('pauseQueue');
            if (button) {
                const isPaused = button.textContent === '继续';
                button.textContent = isPaused ? '暂停' : '继续';
            }
        },

        // 清空队列
        clearQueue: function() {
            if (confirm('确定要清空所有待发送消息吗？')) {
                this.sendQueues.clear();
                this.updateQueueStatus();
                this.updateQueueViewer();
                this.showNotification('发送队列已清空', 'success');
            }
        },

        // 显示队列查看器
        showQueueViewer: function() {
            const viewer = document.getElementById('queueViewer');
            if (viewer) {
                viewer.style.display = 'block';
                this.updateQueueViewer();
            }
        },

        // 隐藏队列查看器
        hideQueueViewer: function() {
            const viewer = document.getElementById('queueViewer');
            if (viewer) {
                viewer.style.display = 'none';
            }
        },

        // 更新队列查看器内容
        updateQueueViewer: function() {
            const content = document.getElementById('queueViewerContent');
            if (!content) return;
            // 自动清理超过一天的记录
            this.cleanupOldRecords();

            let html = '';
            let totalMessages = 0;

            // 遍历所有聊天的队列
            this.sendQueues.forEach((queue, chatId) => {
                if (queue.length === 0) return;

                totalMessages += queue.length;
                
                // 获取聊天名称
                let chatName = chatId;
                try {
                    // 尝试从WPP获取聊天信息
                    if (typeof WPP !== 'undefined' && WPP.chat) {
                        const activeChat = WPP.chat.getActiveChat();
                        if (activeChat && activeChat.id === chatId) {
                            chatName = activeChat.name || chatId;
                        }
                    }
                } catch (error) {
                    console.warn('Failed to get chat name:', error);
                }

                // 统计各状态的消息数量
                const stats = {
                    pending: queue.filter(msg => msg.status === 'pending').length,
                    sending: queue.filter(msg => msg.status === 'sending').length,
                    sent: queue.filter(msg => msg.status === 'sent').length,
                    failed: queue.filter(msg => msg.status === 'failed').length
                };

                // 检查是否正在处理
                const isProcessing = this.processingSessions.has(chatId);

                html += `
                    <div class="queue-chat-group">
                        <div class="queue-chat-header">
                            <span title="${chatId}">${chatName}</span>
                            <span>${this.getQueueStatusText(chatId, isProcessing)}</span>
                        </div>
                `;

                // 显示消息列表
                queue.forEach((message, index) => {
                    const statusClass = `status-${message.status}`;
                    const statusText = {
                        'pending': '待发送',
                        'sending': '发送中',
                        'sent': '已发送',
                        'failed': '失败'
                    }[message.status] || message.status;

                    // 计算时间信息
                    let timeInfo = '';
                    const now = Date.now();
                    
                    if (message.status === 'sending' && message.typingStartTime) {
                        const elapsed = Math.round((now - message.typingStartTime) / 1000);
                        timeInfo = `(输入中: ${elapsed}s)`;
                    } else if (message.status === 'sent' && message.sentTime) {
                        const elapsed = Math.round((now - message.sentTime) / 1000);
                        if (elapsed < 60) {
                            timeInfo = `(${elapsed}s前)`;
                        } else if (elapsed < 3600) {
                            timeInfo = `(${Math.round(elapsed/60)}分钟前)`;
                        } else {
                            timeInfo = `(${Math.round(elapsed/3600)}小时前)`;
                        }
                    } else if (message.status === 'failed' && message.failTime) {
                        const elapsed = Math.round((now - message.failTime) / 1000);
                        timeInfo = `(失败于${elapsed}s前)`;
                    } else if (message.status === 'pending') {
                        // 计算倒计时：预计发送时间 - 当前时间
                        if (message.scheduledTime) {
                            const remainingMs = message.scheduledTime - now;
                            if (remainingMs > 0) {
                                const remainingSeconds = Math.ceil(remainingMs / 1000);
                                if (remainingSeconds < 60) {
                                    timeInfo = `(⏱️ ${remainingSeconds}s后发送)`;
                                } else if (remainingSeconds < 3600) {
                                    const minutes = Math.ceil(remainingSeconds / 60);
                                    timeInfo = `(⏱️ ${minutes}分钟后发送)`;
                                } else {
                                    const hours = Math.ceil(remainingSeconds / 3600);
                                    timeInfo = `(⏱️ ${hours}小时后发送)`;
                                }
                            } else {
                                timeInfo = `(⚡ 即将发送)`;
                            }
                        } else {
                            // 如果没有预定时间，显示等待时间
                            const elapsed = Math.round((now - message.timestamp) / 1000);
                            timeInfo = `(⏳ 等待${elapsed}s)`;
                        }
                    }

                    html += `
                        <div class="queue-message-item">
                            <div class="queue-message-content" title="${message.message}">
                                ${message.message}
                            </div>
                            <div class="queue-message-status ${statusClass}">
                                ${statusText} ${timeInfo}
                            </div>
                        </div>
                    `;
                });

                html += '</div>';
            });

            if (totalMessages === 0) {
                html = '<div class="queue-summary">队列为空</div>';
            } else {
                const activeSessions = this.globalQueueStatus.activeSessions.size;
                const pendingTotal = Array.from(this.sendQueues.values())
                    .reduce((total, queue) => total + queue.filter(msg => msg.status === 'pending').length, 0);
                const sendingTotal = Array.from(this.sendQueues.values())
                    .reduce((total, queue) => total + queue.filter(msg => msg.status === 'sending').length, 0);
                
                html = `
                    <div class="queue-summary">
                        总计: ${totalMessages} 条消息 | 活跃会话: ${activeSessions} 个<br>
                        待发送: ${pendingTotal} | 发送中: ${sendingTotal}
                    </div>
                ` + html;
            }

            content.innerHTML = html;
        },

        // 清理超过一天的记录
        cleanupOldRecords: function() {
            const oneDayAgo = Date.now() - (24 * 60 * 60 * 1000); // 24小时前
            let cleanedCount = 0;
            
            this.sendQueues.forEach((queue, chatId) => {
                const originalLength = queue.length;
                
                // 只保留：1) pending/sending状态的消息 2) 24小时内的已发送/失败消息
                this.sendQueues.set(chatId, queue.filter(message => {
                    if (message.status === 'pending' || message.status === 'sending') {
                        return true; // 保留待发送和发送中的消息
                    }
                    
                    // 对于已发送和失败的消息，检查时间
                    const messageTime = message.sentTime || message.failTime || message.timestamp;
                    return messageTime > oneDayAgo;
                }));
                
                const newLength = this.sendQueues.get(chatId).length;
                cleanedCount += (originalLength - newLength);
                
                // 如果队列为空，删除整个聊天的队列
                if (newLength === 0) {
                    this.sendQueues.delete(chatId);
                }
            });
            
            if (cleanedCount > 0) {
                console.log(`🗑️ 已清理 ${cleanedCount} 条超过24小时的记录`);
            }
        },

        // 获取队列状态文本
        getQueueStatusText: function(chatId, isProcessing) {
            const queue = this.sendQueues.get(chatId);
            if (!queue || queue.length === 0) {
                return '📭 空队列';
            }
            
            const pendingCount = queue.filter(msg => msg.status === 'pending').length;
            const sendingCount = queue.filter(msg => msg.status === 'sending').length;
            
            if (sendingCount > 0) {
                return '🔄 发送中';
            } else if (pendingCount > 0) {
                if (isProcessing) {
                    return '⏳ 处理中';
                } else {
                    return '⏸️ 等待中';
                }
            } else {
                return '✅ 已完成';
            }
        },

        // 显示通知
        showNotification: function(message, type = 'info') {
            // 复用现有的toast通知系统
            if (typeof ChatFunctions.showToast === 'function') {
                ChatFunctions.showToast(message);
            } else {
                console.log(`通知: ${message}`);
            }
        }
    },

    toggleMergedRecipients: function(taskId, recipients) {
        const container = document.getElementById(`mergedRecipients_${taskId}`);
        if (!container) return;
        const visible = container.style.display !== 'none';
        if (visible) {
            container.style.display = 'none';
            container.innerHTML = '';
        } else {
            container.innerHTML = recipients.map(r => `<span style="display:inline-block;margin-right:8px;margin-bottom:6px;padding:2px 6px;border:1px solid var(--border-default,#3b4a54);border-radius:10px;">${this.escapeHtml(r)}</span>`).join('');
            container.style.display = 'block';
        }
    },

    // 初始化函数
    init: async function() {
        console.log("Initializing ChatFunctions...");
        
        // 获取IDBHelper引用
        this.IDBHelper = window.IDBHelper || null;
        
        try {
            // 从 IndexedDB 加载保存的数据
            if (this.IDBHelper) {
                const savedData = await this.IDBHelper.get("chatData", "chatFunctionsData");
                if (savedData) {
                    this.contactIds = savedData.contactIds || [];
                    this.frequentChats = savedData.frequentChats || [];
                    this.delayIntervals = savedData.delayIntervals || {};
                    this.frequentCards = savedData.frequentCards || [];
                    this.commonMessages = savedData.commonMessages || ['Hello', 'How are you?', 'Thank you'];
                    this.idTags = savedData.idTags || {};
                }
                console.log("Chat functions data loaded successfully");
            } else {
                console.log("IDBHelper not available, using default values");
                this.contactIds = [];
                this.frequentChats = [];
                this.delayIntervals = {};
                this.frequentCards = [];
                this.commonMessages = ['Hello', 'How are you?', 'Thank you'];
                this.idTags = {};
            }
        } catch (error) {
            console.error("Error loading chat functions data:", error);
        }
        this.addStyles();
        const htmlContent = `
            <div class="panel-section">
                <div class="chat-header">
                    <h4>聊天功能</h4>
                    <div class="id-tags-wrapper">
                        <button id="idTagsPrev" class="id-tags-nav" title="左移">◀</button>
                        <div id="idTagsList" class="id-tags-list"></div>
                        <button id="idTagsNext" class="id-tags-nav" title="右移">▶</button>
                    </div>
                </div>
                <div class="recipient-ids-wrapper">
                    <div class="recipient-ids-header">
                        <span>接收者ID列表</span>
                        <button id="toggleRecipientIds" class="toggle-button">▼</button>
                    </div>
                    <div id="recipientIdsContent" class="recipient-ids-content" style="display: none;">
                        <textarea id="recipientIds" placeholder="输入接收者ID/手机号码 (每行一个，或JSON数组，或逗号分隔)" class="chat-textarea"></textarea>
                        <button id="clearRecipientIds" class="clear-button" title="清空接收者ID">×</button>
                        <button id="saveIdTag" class="save-tag-button" title="保存当前ID列表为标签">保存为标签</button>
                    </div>
                </div>
                <div id="currentIdTag" class="current-id-tag"></div>
                <div class="message-content-wrapper">
                    <textarea id="messageContent" placeholder="输入消息内容" class="chat-textarea"></textarea>
                    <span id="charCount" class="char-count">0</span>
                    <button id="clearMessageContent" class="clear-button" title="清空消息内容">×</button>
                </div>
                <div id="commonMessages"></div>
            </div>
           <div id="attachmentSection" class="panel-section attachment-section">
                <div class="file-input-wrapper">
                     <input type="file" id="attachmentInput" multiple accept="image/*,video/*,audio/*,application/*">
                    <label for="boldText" class="bold-text-label">
                        <input type="checkbox" id="boldText"> 加粗
                    </label>
                    <div class="mention-all-wrapper">
                        <input type="checkbox" id="mentionAll">
                        <label for="mentionAll">所有人</label>
                    </div>
                </div>
                <div id="attachmentPreview"></div>
                <div id="attachmentType">
                    <label><input type="radio" name="attachmentType" value="image" checked> 图片</label>
                    <label><input type="radio" name="attachmentType" value="video"> 视频</label>
                    <label><input type="radio" name="attachmentType" value="audio"> 音频</label>
                    <label><input type="radio" name="attachmentType" value="file"> 文件</label>
                    <label><input type="radio" name="attachmentType" value="contact"> 名片</label>
                    <label><input type="radio" name="attachmentType" value="editQuote"> 引用</label>
                </div>
                <div id="attachmentOptions">
                    <label><input type="checkbox" id="isViewOnce"> 阅后即焚</label>
                    <label><input type="checkbox" id="useCaption"> 图文一起</label>
                    <label><input type="checkbox" id="isPtt"> 我的语音</label>
                    <label><input type="checkbox" id="isPtv"> 我的视频</label>
                    <label><input type="checkbox" id="isGif"> GIF</label>
                    <label><input type="checkbox" id="isSticker"> 贴纸</label>
                </div>
            </div>
            <div id="contactCardInputs" class="panel-section" style="display: none;">
                <div class="contact-header">
                    <h5>联系人管理</h5>
                    <button id="loadContacts">加载联系人列表</button>
                </div>
                <div class="common-cards">
                    <div class="common-cards-grid">
                        <div class="common-card" id="commonContact1">
                            <div class="contact-info">
                                <span class="contact-name">常用名片1</span>
                                <span class="contact-id"></span>
                                <div class="contact-list"></div>
                            </div>
                            <div class="card-actions">
                                <button class="edit-contact" title="编辑名片">
                                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                        <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                                        <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
                                    </svg>
                                </button>
                            </div>
                        </div>
                        <div class="common-card" id="commonContact2">
                            <div class="contact-info">
                                <span class="contact-name">常用名片2</span>
                                <span class="contact-id"></span>
                                <div class="contact-list"></div>
                            </div>
                            <div class="card-actions">
                                <button class="edit-contact" title="编辑名片">
                                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                        <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                                        <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
                                    </svg>
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
                <!-- 联系人输入区域 -->
                <div class="contacts-input-section">
                    <div class="input-group">
                        <input type="text" id="contactId" placeholder="联系人ID" class="contact-input">
                        <input type="text" id="contactName" placeholder="联系人名字" class="contact-input">
                        <button id="addContact" class="add-contact-btn">添加</button>
                    </div>
                    <div id="contactsList" class="contacts-list"></div>
                </div>
            </div>
                <div id="selectedContacts">
                    <div class="selected-contacts-grid"></div>
                </div>
            </div>
            <!-- 添加模态窗口 -->
            <div id="contactModal" class="modal">
                <div class="modal-content">
                    <span class="close">&times;</span>
                    <h4>联系人列表</h4>
                    <input type="text" id="contactSearch" placeholder="搜索联系人">
                    <div id="contactList"></div>
                </div>
            </div>
            <div class="panel-section delay-section">
                <label for="messageDelay">输入中延迟 (秒):</label>
                <input type="number" id="messageDelay" value="1" min="0" step="0.5" class="delay-input">
                <label for="messageSendDelay">消息间隔 (秒):</label>
                <input type="number" id="messageSendDelay" value="1" min="0" step="0.5" class="delay-input">
            </div>
            <div class="button-container">
                <button id="sendMessage">发送消息</button>
                <button id="addToPersistentQueue">添加到队列</button>
                <button id="openPersistentQueueManager">查看队列</button>
                <button id="cancelSend" style="display: none;">取消发送</button>
                <button id="resumeSend" style="display: none;">继续发送</button>
            </div>
            <div id="sendProgress" class="send-progress">
                <div class="countdown-progress-bar-wrapper" style="position: relative; height: 18px; margin-bottom: 2px; display: none;">
                    <div class="countdown-progress-bar"></div>
                    <span class="countdown-progress-text" style="position: absolute; left: 0; right: 0; top: 0; bottom: 0; display: flex; align-items: center; justify-content: center; font-size: 13px; color: #444; pointer-events: none;"></span>
                </div>
                <div class="send-progress-bar"></div>
                <div class="send-progress-text"></div>
            </div>
            
            <!-- 持久化队列管理器 Modal -->
            <div id="persistentQueueModal" class="queue-viewer" style="display: none;">
                <div class="queue-viewer-header">
                    <span style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
                        <strong>持久化发送队列</strong>
                        <label class="merge-toggle" title="合并相同内容(默认开启)">
                            <input type="checkbox" id="mergeSameContentToggle" checked>
                            <span>合并相同内容</span>
                        </label>
                        <label class="merge-toggle" title="并行倒计时（默认关闭）">
                            <input type="checkbox" id="parallelCountdownToggle">
                            <span>并行倒计时</span>
                        </label>
                    </span>
                    <div>
                        <button class="queue-btn queue-btn-sm" id="exportPersistentQueue">⬇️ 导出</button>
                        <button class="queue-btn queue-btn-sm" id="togglePersistentQueuePause">⏯️</button>
                        <button class="queue-btn queue-btn-sm" id="clearPersistentQueue">🗑️</button>
                        <button class="queue-btn queue-btn-sm" id="openPersistentQueueImport">📥 快速导入</button>
                        <button class="queue-close" id="closePersistentQueue">×</button>
                    </div>
                </div>
                <div class="queue-viewer-content">
                    <div class="segmented-tabs" style="display:flex; gap:10px; margin-bottom:10px; align-items:center;">
                        <button class="queue-btn queue-btn-sm" id="tabQueuePending" data-tab="pending" style="background:#128c7e;">队列 <span id="pendingCountBadge" class="mini-hint"></span></button>
                        <button class="queue-btn queue-btn-sm" id="tabQueueCompleted" data-tab="completed">已完成 <span id="completedCountBadge" class="mini-hint"></span></button>
                    </div>
                    <div id="persistentQueueContent"></div>
                </div>
            </div>

            <!-- 持久化队列快速导入 Modal -->
            <div id="persistentQueueImportModal" class="queue-viewer" style="display: none; width: 640px;">
                <div class="queue-viewer-header">
                    <span>快速导入队列</span>
                    <button class="queue-close" id="closePersistentQueueImport">×</button>
                </div>
                <div class="queue-viewer-content" style="display:block;">
                    <div style="margin-bottom:8px; display:flex; gap:10px; align-items:center; flex-wrap:wrap;">
                        <label><input type="radio" name="importFormat" value="lines" checked> 每行：接收者, 消息, 延迟秒</label>
                        <label><input type="radio" name="importFormat" value="json"> JSON 数组</label>
                        <label>消息间隔(秒): <input type="number" id="importIntervalSec" min="0" step="1" value="0" style="width:80px"></label>
                    </div>
                    <textarea id="persistentQueueImportText" placeholder="示例（每行）：\n123456@s.whatsapp.net,你好,5\n999999@s.whatsapp.net,测试,10\n\n或 JSON：\n[{\n  \"recipient\": \"123@s.whatsapp.net\",\n  \"message\": \"你好\",\n  \"delay\": 5\n}]" style="width:100%; height:180px;"></textarea>
                    <div style="margin-top:10px; display:flex; gap:10px; align-items:center; flex-wrap:wrap;">
                        <label><input type="checkbox" id="importUseCaption"> 图文一起</label>
                        <input type="file" id="importFiles" multiple accept="image/*,video/*,audio/*,application/*" />
                        <button class="queue-btn queue-btn-sm" id="confirmPersistentQueueImport">导入</button>
                    </div>
                    <div class="text-secondary" style="margin-top:8px;">提示：导入文件为“统一文件”，会应用到所有导入任务；如需为单个任务替换，请在列表中编辑。</div>
                </div>
            </div>
            <div id="toastNotification" class="toast-notification"></div>
        `;
        WA_JS_Panel.addFunctionToPanel('chat', htmlContent);
        await this.loadCheckboxStates();
        this.bindEvents();
        this.updateAttachmentOptions();
        await this.loadSavedData();
        this.loadDelaySettings();
        await this.loadCommonContacts();
        this.updateIdTagsList();
        // 添加关闭放大图片的功能
        const zoomOverlay = document.getElementById('zoomOverlay');
        if (zoomOverlay) {
            zoomOverlay.addEventListener('click', function() {
                this.style.display = 'none';
            });
        }
        
        // 初始化增强输入框系统
        setTimeout(() => {
            this.enhancedInput.init();
        }, 2000); // 等待2秒确保WhatsApp界面完全加载
        
        // 页面卸载时清理定时器
        window.addEventListener('beforeunload', () => {
            if (this.enhancedInput.queueUpdateInterval) {
                clearInterval(this.enhancedInput.queueUpdateInterval);
                this.enhancedInput.queueUpdateInterval = null;
            }
        });
        
        console.log('ChatFunctions initialized');
        // 启动时尝试处理持久化队列中已有的任务
        try {
            this.processPersistentQueue().catch(console.error);
        } catch (e) {
            console.warn('processPersistentQueue start failed:', e);
        }
    },

    // 独立的持久化发送队列（使用 IndexedDB 的 sendQueue 对象仓库）
    persistentQueue: {
        isProcessing: false,
        paused: false,
        processingTimer: null,
        lastProcessAt: 0,
    },
    persistentQueueUITimer: null,
    parallelCountdowns: false,

    // 从UI收集参数并入队
    enqueuePersistentTaskFromUI: async function() {
        try {
            const recipientText = (document.getElementById('recipientIds')?.value || '').trim();
            const recipients = recipientText
                ? recipientText.split(/\n|,|\s+/).map(s => s.trim()).filter(Boolean)
                : [];
            if (recipients.length === 0) {
                this.showToast('请先在接收者ID列表中填写至少一个接收者');
                return;
            }

            const message = (document.getElementById('messageContent')?.value || '').trim();
            const delaySeconds = parseFloat(document.getElementById('messageDelay')?.value || '0') || 0;
            const sendIntervalSeconds = parseFloat(document.getElementById('messageSendDelay')?.value || '0') || 0;
            const attachmentInput = document.getElementById('attachmentInput');
            const attachmentType = (document.querySelector('input[name="attachmentType"]:checked')?.value) || 'image';
            const useCaption = !!document.getElementById('useCaption')?.checked;
            const isViewOnce = !!document.getElementById('isViewOnce')?.checked;
            const isPtt = !!document.getElementById('isPtt')?.checked;
            const isPtv = !!document.getElementById('isPtv')?.checked;
            const isGif = !!document.getElementById('isGif')?.checked;
            const mentionAll = !!document.getElementById('mentionAll')?.checked;

            // 文件复制为 Blob 以便持久保存
            const files = Array.from(attachmentInput?.files || []);
            const blobs = await Promise.all(files.map(async f => new Blob([await f.arrayBuffer()], { type: f.type || 'application/octet-stream' })));
            const fileNames = files.map(f => f.name);

            const now = Date.now();
            const existing = await this.getAllPersistentTasks();
            // 仅考虑未完成的任务作为队尾（pending/retry/sending）
            const active = existing.filter(t => t && (t.status === 'pending' || t.status === 'retry' || t.status === 'sending'));
            const tail = active.reduce((m, t) => Math.max(m, t.scheduledAt || 0), 0);
            const base = Math.max(now, tail);
            let scheduledAt = base + Math.max(0, Math.round(delaySeconds * 1000));

            for (let idx = 0; idx < recipients.length; idx++) {
                const recipient = recipients[idx];
                const task = {
                    id: `q_${now}_${idx}_${Math.random().toString(36).slice(2)}`,
                    recipient,
                    kind: attachmentType === 'contact' ? 'contact' : (blobs.length > 0 ? 'media' : 'text'),
                    message: message || '',
                    options: { useCaption, isViewOnce, isPtt, isPtv, isGif, mentionAll },
                    fileNames,
                    blobs,
                    caption: useCaption ? message : '',
                    createdAt: now,
                    scheduledAt,
                    status: 'pending',
                    retries: 0,
                    lastError: null
                };
                await this.savePersistentTask(task);
                scheduledAt += Math.max(0, Math.round(sendIntervalSeconds * 1000));
            }

            this.showToast(`已添加到队列：${recipients.length} 个任务`);
            // 清理附件与预览
            if (attachmentInput) attachmentInput.value = '';
            const preview = document.getElementById('attachmentPreview');
            if (preview) preview.innerHTML = '';
            this.processPersistentQueue().catch(console.error);
        } catch (err) {
            console.error('enqueuePersistentTaskFromUI error:', err);
            this.showToast('添加到队列失败');
        }
    },

    savePersistentTask: async function(task) {
        if (!this.IDBHelper) return;
        await this.IDBHelper.save('sendQueue', task);
    },

    deletePersistentTask: async function(taskId) {
        if (!this.IDBHelper) return;
        await this.IDBHelper.delete('sendQueue', taskId);
    },

    getAllPersistentTasks: async function() {
        if (!this.IDBHelper) return [];
        const tasks = await this.IDBHelper.getAll('sendQueue');
        return (tasks || []).sort((a, b) => (a.scheduledAt || 0) - (b.scheduledAt || 0) || (a.createdAt || 0) - (b.createdAt || 0));
    },

    processPersistentQueue: async function() {
        if (this.persistentQueue.isProcessing || this.persistentQueue.paused) return;
        this.persistentQueue.isProcessing = true;
        try {
            while (true) {
                const tasks = await this.getAllPersistentTasks();
                // 严格串行：一次只取最早的一个任务
                const candidates = tasks.filter(t => t.status === 'pending' || t.status === 'retry');
                const next = candidates.sort((a,b)=> (a.scheduledAt||0)-(b.scheduledAt||0))[0];
                if (!next) break;

                const now = Date.now();
                const delayMs = Math.max(0, (next.scheduledAt || now) - now);
                if (delayMs > 0) {
                    await new Promise(r => setTimeout(r, Math.min(delayMs, 60000)));
                    continue; // 继续检查是否到时
                }

                try {
                    // 标记为发送中
                    next.status = 'sending';
                    await this.savePersistentTask(next);

                    await this.dispatchPersistentTask(next);

                    // 发送完成，标记为 sent（保留记录，供“已完成记录”页签查看，后续定期清理）
                    next.status = 'sent';
                    next.sentAt = Date.now();
                    await this.savePersistentTask(next);
                } catch (sendErr) {
                    console.error('dispatchPersistentTask error:', sendErr);
                    const retries = (next.retries || 0) + 1;
                    const backoff = Math.min(300000, 5000 * Math.pow(2, retries - 1));
                    next.retries = retries;
                    next.lastError = String(sendErr?.message || sendErr);
                    next.status = 'retry';
                    next.scheduledAt = Date.now() + backoff;
                    await this.savePersistentTask(next);
                }
            }
        } finally {
            this.persistentQueue.isProcessing = false;
        }
    },

    dispatchPersistentTask: async function(task) {
        const { recipient, kind, message, blobs = [], caption = '', options = {} } = task;
        if (kind === 'contact') {
            await this.sendContactCards(recipient);
            return;
        }
        if (kind === 'text') {
            await this.sendTextMessage(recipient, message, { skipInitialDelay: true });
            return;
        }
        for (let i = 0; i < blobs.length; i++) {
            const file = blobs[i];
            const isFirst = i === 0;
            const sendOptions = {
                type: undefined,
                caption: options.useCaption && isFirst ? caption : undefined,
                isViewOnce: !!options.isViewOnce,
                isPtt: !!options.isPtt,
                isPtv: !!options.isPtv,
                isGif: !!options.isGif,
                createChat: true,
                skipInitialDelay: true
            };
            await this.sendFileMessage(recipient, file, sendOptions);
        }
    },

    // 队列管理器：打开并渲染
    openPersistentQueueManager: async function() {
        const modal = document.getElementById('persistentQueueModal');
        const content = document.getElementById('persistentQueueContent');
        const pauseBtn = document.getElementById('togglePersistentQueuePause');
        const clearBtn = document.getElementById('clearPersistentQueue');
        const closeBtn = document.getElementById('closePersistentQueue');
        const mergeToggle = document.getElementById('mergeSameContentToggle');
        const exportBtn = document.getElementById('exportPersistentQueue');
        const tabPending = document.getElementById('tabQueuePending');
        const tabCompleted = document.getElementById('tabQueueCompleted');
        const parallelToggle = document.getElementById('parallelCountdownToggle');
        if (!modal || !content) return;
        modal.style.display = 'block';

        // 绑定顶部按钮
        pauseBtn?.addEventListener('click', async () => {
            this.persistentQueue.paused = !this.persistentQueue.paused;
            pauseBtn.textContent = this.persistentQueue.paused ? '▶️' : '⏸️';
            if (!this.persistentQueue.paused) {
                this.processPersistentQueue().catch(console.error);
            }
        }, { once: true });

        clearBtn?.addEventListener('click', async () => {
            const tasks = await this.getAllPersistentTasks();
            for (const t of tasks) await this.deletePersistentTask(t.id);
            await this.renderPersistentQueueList();
        }, { once: true });

        closeBtn?.addEventListener('click', () => {
            modal.style.display = 'none';
            if (this.persistentQueueUITimer) {
                clearInterval(this.persistentQueueUITimer);
                this.persistentQueueUITimer = null;
            }
        }, { once: true });

        mergeToggle?.addEventListener('change', () => this.renderPersistentQueueList());
        exportBtn?.addEventListener('click', async () => {
            const tasks = await this.getAllPersistentTasks();
            const blob = new Blob([JSON.stringify(tasks, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `queue-export-${new Date().toISOString().replace(/[:.]/g,'-')}.json`;
            document.body.appendChild(a);
            a.click();
            setTimeout(()=>{
                URL.revokeObjectURL(url);
                a.remove();
            }, 0);
        });

        const setTab = (tab) => {
            this._queueTab = tab;
            tabPending.style.background = tab === 'pending' ? '#128c7e' : '';
            tabCompleted.style.background = tab === 'completed' ? '#128c7e' : '';
            this.renderPersistentQueueList();
        };
        tabPending?.addEventListener('click', () => setTab('pending'));
        tabCompleted?.addEventListener('click', () => setTab('completed'));
        setTab(this._queueTab || 'pending');
        this.updatePersistentQueueCounters();

        // 切换并行倒计时（仅影响倒计时计算，不改变严格串行的发送顺序）
        if (parallelToggle) {
            parallelToggle.checked = this.parallelCountdowns;
            parallelToggle.addEventListener('change', () => {
                this.parallelCountdowns = !!parallelToggle.checked;
                this.updateQueueCountdowns();
            });
        }

        await this.renderPersistentQueueList();

        // 启动每秒UI倒计时刷新
        if (this.persistentQueueUITimer) clearInterval(this.persistentQueueUITimer);
        this.persistentQueueUITimer = setInterval(() => {
            this.updateQueueCountdowns();
            this.updatePersistentQueueCounters();
        }, 1000);
    },

    // 顶部“队列/已完成”徽标计数刷新（含去重计数）
    updatePersistentQueueCounters: async function() {
        const tasks = await this.getAllPersistentTasks();
        const pendingTasks = tasks.filter(t => t.status !== 'sent');
        const completedTasks = tasks.filter(t => t.status === 'sent');
        const uniq = arr => {
            const s = new Set();
            arr.forEach(t => s.add(JSON.stringify({k:t.kind,m:t.message||'',f:(t.fileNames||[]).join('|')})));
            return s.size;
        };
        const pendingBadge = document.getElementById('pendingCountBadge');
        const completedBadge = document.getElementById('completedCountBadge');
        if (pendingBadge) pendingBadge.textContent = `(${uniq(pendingTasks)})`;
        if (completedBadge) completedBadge.textContent = `(${uniq(completedTasks)})`;
    },

    // 打开快速导入
    openPersistentQueueImport: function() {
        const modal = document.getElementById('persistentQueueImportModal');
        const closeBtn = document.getElementById('closePersistentQueueImport');
        const confirmBtn = document.getElementById('confirmPersistentQueueImport');
        if (!modal) return;
        modal.style.display = 'block';
        closeBtn?.addEventListener('click', () => { modal.style.display = 'none'; }, { once: true });
        confirmBtn?.addEventListener('click', async () => {
            try {
                await this.handlePersistentQueueImport();
                modal.style.display = 'none';
                this.showToast('导入成功');
                this.processPersistentQueue().catch(console.error);
            } catch (e) {
                console.error('导入失败:', e);
                this.showToast('导入失败');
            }
        }, { once: true });
    },

    // 处理导入逻辑
    handlePersistentQueueImport: async function() {
        const text = (document.getElementById('persistentQueueImportText')?.value || '').trim();
        if (!text) return;
        const format = (document.querySelector('input[name="importFormat"]:checked')?.value) || 'lines';
        const intervalSec = parseFloat(document.getElementById('importIntervalSec')?.value || '0') || 0;
        const useCaption = !!document.getElementById('importUseCaption')?.checked;
        const filesInput = document.getElementById('importFiles');
        const files = Array.from(filesInput?.files || []);
        const blobs = await Promise.all(files.map(async f => new Blob([await f.arrayBuffer()], { type: f.type || 'application/octet-stream' })));
        const fileNames = files.map(f => f.name);

        const now = Date.now();
        let tasks = [];
        if (format === 'json') {
            let arr;
            try { arr = JSON.parse(text); } catch (_) { throw new Error('JSON 解析失败'); }
            if (!Array.isArray(arr)) throw new Error('JSON 须为数组');
            tasks = arr.map((x, i) => ({
                id: `q_${now}_${i}_${Math.random().toString(36).slice(2)}`,
                recipient: String(x.recipient || '').trim(),
                kind: blobs.length > 0 ? 'media' : 'text',
                message: String(x.message || ''),
                options: { useCaption },
                fileNames,
                blobs,
                caption: useCaption ? String(x.message || '') : '',
                createdAt: now,
                scheduledAt: now + Math.max(0, Math.round((parseFloat(x.delay || 0) || 0) * 1000)),
                status: 'pending',
                retries: 0,
                lastError: null
            })).filter(t => t.recipient);
        } else {
            // 每行：recipient, message, delaySec
            const lines = text.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
            tasks = lines.map((line, i) => {
                const parts = line.split(',').map(s => s.trim());
                const recipient = parts[0] || '';
                const message = parts[1] || '';
                const delaySec = parseFloat(parts[2] || '0') || 0;
                return {
                    id: `q_${now}_${i}_${Math.random().toString(36).slice(2)}`,
                    recipient,
                    kind: blobs.length > 0 ? 'media' : 'text',
                    message,
                    options: { useCaption },
                    fileNames,
                    blobs,
                    caption: useCaption ? message : '',
                    createdAt: now,
                    scheduledAt: now + Math.max(0, Math.round(delaySec * 1000)),
                    status: 'pending',
                    retries: 0,
                    lastError: null
                };
            }).filter(t => t.recipient);
        }

        // 按导入间隔叠加
        let scheduledAt = Math.min(...tasks.map(t => t.scheduledAt || now));
        for (let i = 0; i < tasks.length; i++) {
            const t = tasks[i];
            t.scheduledAt = scheduledAt;
            await this.savePersistentTask(t);
            scheduledAt += Math.max(0, Math.round(intervalSec * 1000));
        }
    },

    // 渲染队列任务列表
    renderPersistentQueueList: async function() {
        const content = document.getElementById('persistentQueueContent');
        if (!content) return;
        let tasks = await this.getAllPersistentTasks();
        const showCompleted = (this._queueTab === 'completed');
        const pendingTasks = tasks.filter(t => t.status !== 'sent');
        const completedTasks = tasks.filter(t => t.status === 'sent');
        // 计算去重后的任务数（按 kind+message+fileNames）
        const uniqueCount = (arr) => {
            const set = new Set();
            arr.forEach(t => {
                const key = JSON.stringify({ k: t.kind, m: t.message || '', f: (t.fileNames||[]).join('|') });
                set.add(key);
            });
            return set.size;
        };
        const pendingUnique = uniqueCount(pendingTasks);
        const completedUnique = uniqueCount(completedTasks);
        const pendingBadge = document.getElementById('pendingCountBadge');
        const completedBadge = document.getElementById('completedCountBadge');
        if (pendingBadge) pendingBadge.textContent = `(${pendingUnique})`;
        if (completedBadge) completedBadge.textContent = `(${completedUnique})`;
        tasks = showCompleted ? completedTasks : pendingTasks;
        const merge = !!document.getElementById('mergeSameContentToggle')?.checked;
        if (merge) {
            // 按 message+kind+fileNames 归并，仅展示每组一个（显示计数）
            const groups = new Map();
            for (const t of tasks) {
                const key = JSON.stringify({ k: t.kind, m: t.message || '', f: (t.fileNames||[]).join('|') });
                if (!groups.has(key)) groups.set(key, []);
                groups.get(key).push(t);
            }
            const merged = [];
            for (const arr of groups.values()) {
                const first = { ...arr[0] };
                first._mergedCount = arr.length;
                first._mergedIds = arr.map(x => x.id);
                first._mergedRecipients = arr.map(x => x.recipient);
                merged.push(first);
            }
            tasks = merged;
        }
        if (tasks.length === 0) {
            content.innerHTML = '<div style="text-align:center;color:var(--secondary,#8696a0)">暂无任务</div>';
            return;
        }
        content.innerHTML = tasks.map(t => this.renderPersistentQueueItem(t)).join('');

        // 绑定每项的事件
        tasks.forEach(t => {
            const editBtn = content.querySelector(`#editTask_${t.id}`);
            const delBtn = content.querySelector(`#deleteTask_${t.id}`);
            const updtBtn = content.querySelector(`#updateTask_${t.id}`);
            const showGroupBtn = content.querySelector(`#showGroup_${t.id}`);
            if (editBtn) {
                editBtn.addEventListener('click', () => this.toggleTaskEditMode(t.id));
            }
            if (delBtn) {
                delBtn.addEventListener('click', async () => {
                    const isMergeView = !!document.getElementById('mergeSameContentToggle')?.checked;
                    if (isMergeView && t._mergedIds && t._mergedIds.length) {
                        for (const tid of t._mergedIds) {
                            await this.deletePersistentTask(tid);
                        }
                    } else {
                        await this.deletePersistentTask(t.id);
                    }
                    await this.renderPersistentQueueList();
                    this.updatePersistentQueueCounters();
                });
            }
            if (updtBtn) {
                updtBtn.addEventListener('click', async () => {
                    const updated = await this.collectTaskEdits(t.id);
                    if (!updated) return;
                    await this.savePersistentTask(updated);
                    await this.renderPersistentQueueList();
                });
            }
            if (showGroupBtn) {
                showGroupBtn.addEventListener('click', () => {
                    this.toggleMergedRecipients(t.id, t._mergedRecipients || []);
                });
            }
        });
    },

    renderPersistentQueueItem: function(task) {
        const scheduledStr = task.scheduledAt ? new Date(task.scheduledAt).toLocaleString() : '-';
        const kindLabel = task.kind === 'media' ? '媒体' : (task.kind === 'contact' ? '名片' : '文本');
        const msgShort = (task.message || '').slice(0, 120);
        const files = (task.fileNames || []).join(', ');
        const countdownSec = Math.max(0, Math.ceil(((task.scheduledAt||Date.now()) - Date.now())/1000));
        const mergedHint = task._mergedCount ? `<span class=\"merged-count\">×${task._mergedCount}</span>` : '';
        const preview = (task.kind === 'media' && task.blobs && task.blobs.length)
            ? `<details style="margin-top:6px;"><summary style="cursor:pointer;color:#00a884;">预览 (${task.blobs.length})</summary><div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px;">${task.blobs.slice(0,6).map((b,i)=>{
                const url = URL.createObjectURL(b);
                return `<div style=\"width:72px;height:72px;border:1px solid #3b4a54;border-radius:6px;overflow:hidden;display:flex;align-items:center;justify-content:center;background:#111b21;\">`+
                       ( (b.type||'').startsWith('image/') ? `<img src=\"${url}\" style=\"max-width:100%;max-height:100%;\"/>` : `<span style=\"color:#8696a0;font-size:11px;\">${this.escapeHtml((task.fileNames||[])[i]||'文件')}</span>` )+
                       `</div>`;
            }).join('')}</div></details>`
            : '';
        return `
            <div class="queue-message-item" id="task_${task.id}" style="display:flex; gap:10px; align-items:flex-start;">
                <div class="queue-avatar" style="width:28px;height:28px;border-radius:6px;background:#1f2c33;display:flex;align-items:center;justify-content:center;font-size:12px;color:#aebac1;">${kindLabel[0]}</div>
                <div class="queue-message-content" style="flex:1;">
                    <div class=\"queue-title-row\">
                        <strong class=\"queue-kind\">${kindLabel}${mergedHint}</strong>
                        <span class=\"queue-recipient\">→ ${this.escapeHtml(task.recipient)}</span>
                        <span class=\"badge\">${this.escapeHtml(task.status || 'pending')}</span>
                    </div>
                    <div class="text-secondary" style="margin-top:2px;">计划时间：<span id="t_scheduled_${task.id}">${this.escapeHtml(scheduledStr)}</span> · <span id="t_countdown_${task.id}">${countdownSec}s</span></div>
                    ${msgShort ? `<div class="text-secondary" style="margin-top:2px;">内容：<span id="t_message_${task.id}">${this.escapeHtml(msgShort)}</span></div>` : ''}
                    ${files ? `<div class="text-secondary" style="margin-top:2px;">文件：<span id="t_files_${task.id}">${this.escapeHtml(files)}</span></div>` : ''}
                    ${preview}
                    <div class="queue-progress"><div class="queue-progress-bar" id="t_progress_${task.id}"></div></div>
                    <div style="margin-top:6px; display:flex; gap:6px;">
                        <button class="queue-btn queue-btn-sm" id="editTask_${task.id}">编辑</button>
                        <button class="queue-btn queue-btn-sm" id="deleteTask_${task.id}">删除</button>
                    </div>
                    <div class="task-edit" id="task_edit_${task.id}" style="display:none;margin-top:8px; padding:8px; border:1px solid var(--border-default, #3b4a54); border-radius:6px;">
                        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
                            <label>延迟(秒): <input type="number" min="0" step="1" id="edit_delay_${task.id}" value="${Math.max(0, Math.round(((task.scheduledAt||Date.now()) - Date.now())/1000))}" style="width:90px"></label>
                            <label style="flex:1; min-width:200px;">消息: <input type="text" id="edit_message_${task.id}" value="${this.escapeHtml(task.message||'')}" style="width:100%"></label>
                            <label>替换文件: <input type="file" id="edit_files_${task.id}" multiple accept="image/*,video/*,audio/*,application/*"></label>
                            <label><input type="checkbox" id="edit_useCaption_${task.id}" ${task.options?.useCaption ? 'checked' : ''}> 图文一起</label>
                            <button class="queue-btn queue-btn-sm" id="updateTask_${task.id}">保存</button>
                        </div>
                        ${task.lastError ? `<div class="text-secondary" style="margin-top:6px;color:#f87171;">上次错误：${this.escapeHtml(task.lastError)}</div>` : ''}
                    </div>
                </div>
            </div>
        `;
    },

    // 每秒刷新倒计时显示
    updateQueueCountdowns: async function() {
        const tasks = await this.getAllPersistentTasks();
        // 计算参考时间：
        // - 并行倒计时: 每个任务使用 createdAt -> scheduledAt 的线性进度
        // - 串行倒计时: 仅最早的一个任务显示实时倒计时，其余任务倒计时从前一任务完成/计划后开始
        let baseTime = Date.now();
        if (!this.parallelCountdowns) {
            // 找到最早的未完成任务作为当前计时对象
            const pending = tasks.filter(x => x.status !== 'sent').sort((a,b)=> (a.scheduledAt||0)-(b.scheduledAt||0));
            if (pending.length > 0) {
                // 仅第一个实时更新；后续的显示排队中（不动条）
                const firstId = pending[0].id;
                tasks.forEach(t => {
                    const node = document.getElementById(`t_countdown_${t.id}`);
                    const bar = document.getElementById(`t_progress_${t.id}`);
                    if (!node || !bar) return;
                    if (t.id !== firstId) {
                        node.textContent = '排队中';
                        bar.style.width = '0%';
                    }
                });
            }
        }

        tasks.forEach(t => {
            const node = document.getElementById(`t_countdown_${t.id}`);
            if (!node) return;
            if (!this.parallelCountdowns) {
                // 串行：仅更新最早未完成任务，其余显示排队中
                const earliest = tasks.filter(x => x.status !== 'sent').sort((a,b)=> (a.scheduledAt||0)-(b.scheduledAt||0))[0];
                if (!earliest || t.id !== earliest.id) return;
            }
            const sec = Math.max(0, Math.ceil(((t.scheduledAt||Date.now()) - Date.now())/1000));
            node.textContent = `${sec}s`;
            // 进度条更新（0% -> 100% 随时间流逝）
            const bar = document.getElementById(`t_progress_${t.id}`);
            if (bar && t.scheduledAt) {
                const total = Math.max(1, (t.scheduledAt - (t.createdAt||Date.now())));
                const elapsed = Math.max(0, Date.now() - (t.createdAt||Date.now()));
                const pct = Math.max(0, Math.min(100, Math.floor((elapsed / total) * 100)));
                bar.style.width = `${pct}%`;
            }
        });
    },

    toggleTaskEditMode: function(taskId) {
        const el = document.getElementById(`task_edit_${taskId}`);
        if (el) {
            el.style.display = el.style.display === 'none' ? 'block' : 'none';
        }
    },

    collectTaskEdits: async function(taskId) {
        const tasks = await this.getAllPersistentTasks();
        const task = tasks.find(t => t.id === taskId);
        if (!task) return null;
        const delayInput = document.getElementById(`edit_delay_${taskId}`);
        const msgInput = document.getElementById(`edit_message_${taskId}`);
        const filesInput = document.getElementById(`edit_files_${taskId}`);
        const useCaptionInput = document.getElementById(`edit_useCaption_${taskId}`);
        const delaySec = parseFloat(delayInput?.value || '0') || 0;
        const newMsg = msgInput?.value ?? '';

        // 替换文件（可选）
        let fileNames = task.fileNames || [];
        let blobs = task.blobs || [];
        if (filesInput && filesInput.files && filesInput.files.length > 0) {
            const files = Array.from(filesInput.files);
            blobs = await Promise.all(files.map(async f => new Blob([await f.arrayBuffer()], { type: f.type || 'application/octet-stream' })));
            fileNames = files.map(f => f.name);
            task.kind = blobs.length > 0 ? 'media' : (task.kind === 'contact' ? 'contact' : 'text');
        }

        task.message = newMsg;
        task.options = { ...(task.options||{}), useCaption: !!useCaptionInput?.checked };
        task.caption = task.options.useCaption ? newMsg : task.caption;
        task.fileNames = fileNames;
        task.blobs = blobs;
        task.scheduledAt = Date.now() + Math.max(0, Math.round(delaySec * 1000));
        task.status = 'pending';
        task.lastError = null;
        return task;
    },

    addStyles: function() {
        const styleId = 'chatFunctions-styles';
        if (document.getElementById(styleId)) {
            return; // 样式已经添加，避免重复
        }
        const style = document.createElement('style');
        style.id = styleId;
        style.textContent = `
             ${this.getExistingStyles()}

            /* 定义CSS变量 */
            :root {
                --delete-progress-bg: #ffffff;
                --delete-progress-color: #333333;
                --delete-progress-border: #dddddd;
                --delete-progress-shadow: rgba(0, 0, 0, 0.2);
                --modal-overlay-bg: rgba(0, 0, 0, 0.4);
                --modal-content-bg: #ffffff;
                --modal-content-color: #333333;
                --modal-content-border: #dddddd;
                --modal-content-shadow: rgba(0, 0, 0, 0.15);
                --search-result-bg: #f5f5f5;
                --search-result-hover-bg: #e0e0e0;
                --search-result-color: #333333;
                --search-result-border: #dddddd;
                --search-input-bg: #ffffff;
                --search-input-color: #333333;
                --search-input-border: #dddddd;
                --toast-notification-bg: rgba(37, 211, 102, 0.9);
                --toast-notification-color: #ffffff;
                --toast-notification-shadow: rgba(0, 0, 0, 0.15);
            }
            
            body[data-panel-theme="dark"] {
                --delete-progress-bg: var(--wa-panel-background-deep);
                --delete-progress-color: var(--wa-panel-text-primary);
                --delete-progress-border: var(--wa-panel-border-color);
                --delete-progress-shadow: rgba(0, 0, 0, 0.4);
                --modal-overlay-bg: rgba(0, 0, 0, 0.7);
                --modal-content-bg: var(--wa-panel-background-deep);
                --modal-content-color: var(--wa-panel-text-primary);
                --modal-content-border: var(--wa-panel-border-color);
                --modal-content-shadow: rgba(0, 0, 0, 0.25);
                --search-result-bg: var(--wa-panel-background);
                --search-result-hover-bg: var(--wa-panel-hover-background);
                --search-result-color: var(--wa-panel-text-primary);
                --search-result-border: var(--wa-panel-border-color);
                --search-input-bg: var(--wa-panel-input-background);
                --search-input-color: var(--wa-panel-input-text);
                --search-input-border: var(--wa-panel-border-color);
                --toast-notification-bg: rgba(0, 168, 132, 0.9);
                --toast-notification-color: var(--wa-panel-button-text);
                --toast-notification-shadow: rgba(0, 0, 0, 0.3);
            }

            @keyframes fadeIn {
                from { opacity: 0; }
                to { opacity: 1; }
            }
            #wa-js-panel {
                font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
                background-color: #f0f2f5;
                border-radius: 12px;
                box-shadow: 0 4px 20px rgba(0, 0, 0, 0.1);
                padding: 20px;
            }
            h4 {
                color: #075e54;
                margin-bottom: 15px;
            }
            
            /* 添加深色模式下的样式支持 */
            body[data-panel-theme="dark"] #idTagsList {
                background-color: var(--wa-panel-background-deep);
                border-color: var(--wa-panel-border-color);
            }
            
            body[data-panel-theme="dark"] #chatFunctions .id-tags-list {
                background-color: var(--wa-panel-background-deep);
            }
            
            body[data-panel-theme="dark"] #chatFunctions .id-tag {
                background-color: var(--wa-panel-background);
                color: var(--wa-panel-text-primary);
                border-color: var(--wa-panel-border-color);
            }
            
            body[data-panel-theme="dark"] #chatFunctions .id-tag:hover {
                background-color: var(--wa-panel-hover-background);
            }
            
            body[data-panel-theme="dark"] #chatFunctions .recipient-ids-header {
                background-color: var(--wa-panel-background);
                color: var(--wa-panel-text-primary);
                border-color: var(--wa-panel-border-color);
            }
            
            body[data-panel-theme="dark"] #commonMessages {
                background-color: var(--wa-panel-background-deep);
                color: var(--wa-panel-text-primary);
            }
            
            body[data-panel-theme="dark"] #chatFunctions .panel-section {
                background-color: var(--wa-panel-background-deep);
                border-color: var(--wa-panel-border-color);
                color: var(--wa-panel-text-primary);
            }
            
            body[data-panel-theme="dark"] #chatFunctions .delay-section {
                background-color: var(--wa-panel-background-deep);
                color: var(--wa-panel-text-primary);
                border-color: var(--wa-panel-border-color);
                box-shadow: 0 2px 5px rgba(0, 0, 0, 0.15);
            }
            
            body[data-panel-theme="dark"] #chatFunctions .delay-input {
                background-color: var(--wa-panel-input-background);
                color: var(--wa-panel-input-text);
                border-color: var(--wa-panel-border-color);
            }
            
            body[data-panel-theme="dark"] #contactCardInputs {
                background-color: var(--wa-panel-background-deep);
                color: var(--wa-panel-text-primary);
                border-color: var(--wa-panel-border-color);
                box-shadow: 0 2px 5px rgba(0, 0, 0, 0.15);
            }
            
            body[data-panel-theme="dark"] #chatFunctions .contact-input {
                background-color: var(--wa-panel-input-background);
                color: var(--wa-panel-input-text);
                border-color: var(--wa-panel-border-color);
            }
            
            body[data-panel-theme="dark"] #sendProgress {
                background-color: var(--wa-panel-background-deep);
                border-color: var(--wa-panel-border-color);
            }
            
            body[data-panel-theme="dark"] #sendProgress .send-progress-bar {
                background-color: var(--wa-panel-accent-color);
            }
            
            body[data-panel-theme="dark"] #sendProgress .send-progress-text {
                color: var(--wa-panel-text-primary);
            }
            
            /* 添加其他按钮和进度条深色模式样式 */
            body[data-panel-theme="dark"] #chatFunctions .send-progress {
                background-color: var(--wa-panel-background);
                border: 1px solid var(--wa-panel-border-color);
                color: var(--wa-panel-text-primary);
            }
            
            body[data-panel-theme="dark"] #sendMessage {
                background-color: var(--wa-panel-accent-color) !important;
                color: var(--wa-panel-button-text) !important;
            }
            
            body[data-panel-theme="dark"] #sendMessage:hover {
                background-color: var(--wa-panel-button-hover) !important;
            }
            
            body[data-panel-theme="dark"] #cancelSend {
                background-color: var(--wa-panel-danger-color) !important;
                color: var(--wa-panel-button-text) !important;
            }
            
            body[data-panel-theme="dark"] #cancelSend:hover {
                background-color: #d33426 !important;
            }
            
            body[data-panel-theme="dark"] #resumeSend {
                background-color: var(--wa-panel-accent-color) !important;
                color: var(--wa-panel-button-text) !important;
            }
            
            body[data-panel-theme="dark"] #resumeSend:hover {
                background-color: var(--wa-panel-button-hover) !important;
            }
            
            /* 添加对删除进度窗口、模态窗口及搜索结果的深色模式支持 */
            body[data-panel-theme="dark"] .delete-progress {
                background-color: var(--delete-progress-bg);
                color: var(--delete-progress-color);
                border: 1px solid var(--delete-progress-border);
                box-shadow: 0 2px 10px var(--delete-progress-shadow);
            }
            
            body[data-panel-theme="dark"] .delete-progress h4 {
                color: var(--wa-panel-accent-color);
            }
            
            body[data-panel-theme="dark"] .modal-overlay {
                background-color: var(--modal-overlay-bg);
            }
            
            body[data-panel-theme="dark"] .modal-content {
                background-color: var(--modal-content-bg);
                color: var(--modal-content-color);
                border: 1px solid var(--modal-content-border);
                box-shadow: 0 4px 20px var(--modal-content-shadow);
            }
            
            body[data-panel-theme="dark"] .modal-content h3 {
                color: var(--wa-panel-accent-color);
            }
            
            body[data-panel-theme="dark"] #editMessageTextarea {
                background-color: var(--search-input-bg);
                color: var(--search-input-color);
                border-color: var(--search-input-border);
            }
            
            body[data-panel-theme="dark"] .search-modal {
                background-color: var(--modal-overlay-bg);
            }
            
            body[data-panel-theme="dark"] .modal-content.search-content {
                background-color: var(--modal-content-bg);
                color: var(--modal-content-color);
                border: 1px solid var(--modal-content-border);
            }
            
            body[data-panel-theme="dark"] .search-input-container input {
                background-color: var(--search-input-bg);
                color: var(--search-input-color);
                border-color: var(--search-input-border);
            }
            
            body[data-panel-theme="dark"] .search-result-item {
                background-color: var(--search-result-bg);
                color: var(--search-result-color);
                border: 1px solid var(--search-result-border);
            }
            
            body[data-panel-theme="dark"] .search-result-item:hover {
                background-color: var(--search-result-hover-bg);
            }
            
            body[data-panel-theme="dark"] .result-time, 
            body[data-panel-theme="dark"] .result-platform, 
            body[data-panel-theme="dark"] .result-type, 
            body[data-panel-theme="dark"] .result-msgid, 
            body[data-panel-theme="dark"] .result-chatid {
                color: var(--wa-panel-text-secondary);
            }
            
            body[data-panel-theme="dark"] #chatFunctions .toast-notification {
                background-color: var(--toast-notification-bg);
                color: var(--toast-notification-color);
                box-shadow: 0 4px 12px var(--toast-notification-shadow);
            }
            
            body[data-panel-theme="dark"] #chatFunctions .attachment-preview {
                background-color: var(--wa-panel-background);
                border-color: var(--wa-panel-border-color);
                box-shadow: 0 2px 5px rgba(0, 0, 0, 0.2);
            }
            
            body[data-panel-theme="dark"] #chatFunctions .attachment-preview span {
                color: var(--wa-panel-text-primary);
            }
            
            body[data-panel-theme="dark"] #chatFunctions .current-id-tag {
                background-color: var(--wa-panel-selected-background);
                color: var(--wa-panel-text-primary);
            }
            
            body[data-panel-theme="dark"] #chatFunctions .current-id-tag .matching-tag {
                color: var(--wa-panel-accent-color);
            }
            
            body[data-panel-theme="dark"] #chatFunctions .current-id-tag .current-ids {
                color: var(--wa-panel-text-secondary);
            }
            
            body[data-panel-theme="dark"] #chatFunctions .attachment-section {
                background-color: var(--wa-panel-background-deep);
                color: var(--wa-panel-text-primary);
                border-color: var(--wa-panel-border-color);
                box-shadow: 0 2px 5px rgba(0, 0, 0, 0.15);
            }
            
            body[data-panel-theme="dark"] #chatFunctions .chat-textarea {
                background-color: var(--wa-panel-input-background);
                color: var(--wa-panel-input-text);
                border-color: var(--wa-panel-border-color);
            }
            
            body[data-panel-theme="dark"] #chatFunctions .chat-textarea::placeholder {
                color: var(--wa-panel-text-secondary);
            }
            
            body[data-panel-theme="dark"] #chatFunctions .remove-attachment {
                background-color: rgba(40, 40, 40, 0.7);
                color: var(--wa-panel-text-primary);
            }
            
            #chatFunctions .chat-header {
                display: flex;
                justify-content: space-between;
                align-items: center;
            }
            #chatFunctions .id-tags-wrapper {
                display: flex;
                align-items: center;
                gap: 6px;
                max-width: 80%;
            }
            #chatFunctions .id-tags-nav {
                background: var(--wa-panel-background-deep, #f0f0f0);
                border: 1px solid var(--wa-panel-border-color, #ddd);
                border-radius: 4px;
                padding: 1px 4px; /* 更小不抢眼 */
                font-size: 10px;
                cursor: pointer;
                opacity: 0.55;
                transition: opacity 0.2s ease;
                line-height: 1;
            }
            #chatFunctions .id-tags-nav:hover { opacity: 0.85; }
            #chatFunctions .id-tags-list {
                display: flex;
                flex-wrap: nowrap; /* 单行显示 */
                gap: 5px;
                z-index: 2;
                overflow-x: auto; /* 横向滚动 */
                overflow-y: hidden;
                scrollbar-width: none; /* 默认隐藏(Firefox) */
                -webkit-overflow-scrolling: touch;
                max-width: 100%;
                white-space: nowrap;
                scrollbar-color: transparent transparent; /* 初始隐藏颜色 */
                scrollbar-gutter: stable both-edges; /* 避免布局跳动 */
            }
            #chatFunctions .id-tags-list.has-scroll:hover {
                scrollbar-width: thin; /* 悬停时显示(Firefox) */
                scrollbar-color: rgba(37,211,102,0.6) transparent;
            }
            #chatFunctions .id-tags-list::-webkit-scrollbar { /* Chrome/Safari 默认隐藏 */
                height: 0px;
            }
            #chatFunctions .id-tags-list::-webkit-scrollbar-track {
                background: transparent; /* 隐去轨道 */
                margin: 0 4px;
            }
            #chatFunctions .id-tags-list::-webkit-scrollbar-thumb {
                background-color: transparent; /* 默认透明隐藏 */
                border-radius: 2px;
            }
            #chatFunctions .id-tags-list.has-scroll:hover::-webkit-scrollbar-thumb {
                background-color: rgba(37,211,102,0.75); /* 悬停更明显 */
            }
            #chatFunctions .id-tags-list.has-scroll:hover::-webkit-scrollbar { /* 悬停时显示滚动条高度 */
                height: 1px; /* 更细 */
            }
            #chatFunctions .id-tag {
                user-select: none;
                cursor: pointer;
                background-color: #e0e0e0;
                padding: 4px 8px;
                border-radius: 4px;
                font-size: 12px;
                margin-right: 5px;
                margin-bottom: 5px;
                display: inline-block;
                transition: all 0.3s ease;
                border: 1px solid transparent;
                position: relative;
                z-index: 2; 
            }
            #chatFunctions .id-tag:hover {
                background-color: #d0d0d0;
            }
            #chatFunctions .recipient-ids-wrapper {
                margin-bottom: 10px;
                position: relative;
                z-index: 1; 
            }
            #chatFunctions .recipient-ids-header {
                display: flex;
                justify-content: space-between;
                align-items: center;
                background-color: #f0f0f0;
                padding: 5px 10px;
                border-radius: 4px;
                height: 20px;
                z-index: 1; 
            }
            #chatFunctions .save-tag-button {
                position: absolute;
                bottom: 15px;
                right: 0px; // 为了不与清除按钮重叠
                background-color: #128C7E;
                color: white;
                border: none;
                padding: 5px 10px;
                border-radius: 4px;
                cursor: pointer;
                font-size: 12px;
                z-index: 2; 
            }
            #chatFunctions .save-tag-button:hover {
                background-color: #0C6B5F;
            }
            #chatFunctions .id-tag {
                user-select: none; // 防止长按时选中文本
            }
            #chatFunctions .toggle-button {
                background: none;
                border: none;
                cursor: pointer;
                font-size: 10px;
            }
            #chatFunctions .recipient-ids-content {
                position: relative;
                z-index: 2; 
            }
            #chatFunctions .current-id-tag {
                font-size: 14px;
                color: #128C7E;
                margin-top: 5px;
                padding: 5px;
                border-radius: 4px;
                background-color: #E8F5E9;
                display: block;
                z-index: 1;
            }
            #chatFunctions .current-id-tag .matching-tag {
                font-weight: bold;
                color: #00897B;
            }
            #chatFunctions .current-id-tag .current-ids {
                font-style: italic;
                color: #4CAF50;
            }
            #chatFunctions .current-id-tag.has-matching-tag {
                background-color: #E0F2F1;
            }

            #chatFunctions .chat-textarea {
                width: 95%;
                height: 80px;
                margin-bottom: 15px;
                border: 1px solid #ddd;
                border-radius: 8px;
                padding: 10px;
                resize: vertical;
                font-size: 14px;
                transition: border-color 0.3s ease;
                background-color: #fff;
                color: #000;
            }
            #chatFunctions .chat-textarea:focus {
                border-color: #25d366;
                outline: none;
            }
            #chatFunctions .chat-textarea::placeholder {
                color: #8f9ca8;
            }
            #chatFunctions .button-container {
                display: flex;
                justify-content: space-between;
                margin-top: 15px;
            }
            #sendMessage {
                flex-grow: 1;
                margin-right: 10px !important; 
                background-color: #25d366 !important; 
                color: white !important; 
                border: none !important; 
                padding: 10px 20px !important; 
                border-radius: 20px !important; 
                cursor: pointer !important; 
                font-size: 16px;
                transition: background-color 0.3s ease, transform 0.1s ease-in-out !important; 
            }
            #sendMessage:hover {
                background-color: #128C7E;
            }
            #sendMessage:active {
                transform: scale(0.95);
            }
            #cancelSend:hover {
                background-color: #d33426;
            }
            #chatFunctions .attachment-section {
                margin-top: 10px;
                background-color: white;
                border-radius: 8px;
                padding: 10px;
                margin-bottom: 2px;
                box-shadow: 0 2px 5px rgba(0, 0, 0, 0.05);
            }
            #chatFunctions .file-input-wrapper {
                display: flex;
                justify-content: space-between;
                align-items: center;
                margin-bottom: 10px;
            }
            #chatFunctions .file-input-wrapper input[type="file"] {
                flex-grow: 1;
                margin-right: 10px;
            }
            #chatFunctions .bold-text-label {
                display: flex;
                align-items: center;
                font-size: 14px;
                color: #075e54;
            }
            #chatFunctions .bold-text-label input[type="checkbox"] {
                margin-right: 5px;
            }
            #attachmentPreview {
                display: flex;
                flex-wrap: wrap;
                gap: 10px;
                margin-top: 10px;
            }
            #chatFunctions .attachment-preview {
                position: relative;
                width: 150px;
                height: 150px;
                border-radius: 8px;
                overflow: hidden;
                box-shadow: 0 2px 5px rgba(0, 0, 0, 0.1);
                display: flex;
                justify-content: center;
                align-items: center;
                background-color: #f0f2f5;
                margin: 5px;
            }
            #chatFunctions .attachment-preview img,
            #chatFunctions .attachment-preview video{
                max-width: 100%;
                max-height: 100%;
                object-fit: cover;
            }
            #chatFunctions .attachment-preview audio {
                width: 100%;
            }
            #chatFunctions .attachment-preview span {
                font-size: 14px;
                text-align: center;
                word-break: break-word;
                padding: 5px;
            }
            #chatFunctions .remove-attachment {
                position: absolute;
                top: 2px;
                right: 2px;
                background-color: rgba(255, 255, 255, 0.7);
                border-radius: 50%;
                width: 20px;
                height: 20px;
                text-align: center;
                line-height: 20px;
                cursor: pointer;
                font-size: 12px;
                color: #075e54;
            }
            #attachmentType, #attachmentOptions {
                margin-top: 10px;
            }
            #attachmentType label, #attachmentOptions label {
                margin-right: 5px;
                font-size: 14px;
                color: #075e54;
            }
            #zoomOverlay {
                display: none;
                position: fixed;
                top: 0;
                left: 0;
                width: 100%;
                height: 100%;
                background-color: rgba(0, 0, 0, 0.8);
                justify-content: center;
                align-items: center;
                z-index: 1000;
            }

            #zoomImage {
                max-width: 90%;
                max-height: 90%;
                object-fit: contain;
            }

            .video-modal {
                position: fixed;
                top: 50%;
                left: 50%;
                width: 50%; /* 宽度为 50% */
                height: 50%; /* 高度为 50% */
                background: rgba(0, 0, 0, 0.8); /* 半透明背景 */
                display: flex;
                justify-content: center;
                align-items: center;
                transform: translate(-50%, -50%); /* 平移至中心 */
                z-index: 9999;
                border-radius: 8px; /* 可选：圆角 */
            }


            .video-modal video {
                max-width: 90%;
                max-height: 90%;
                border: 2px solid white;
                border-radius: 8px;
            }

            .close-modal {
                position: absolute;
                top: 20px;
                right: 20px;
                font-size: 24px;
                color: white;
                cursor: pointer;
                background: rgba(0, 0, 0, 0.5);
                padding: 5px 10px;
                border-radius: 50%;
            }

            .custom-video {
                width: 100%;
                height: auto;
                background: black;
                position: relative;
            }

            #wa-js-panel .custom-play-button {
                all: unset; /* 重置所有样式 */
                position: absolute;
                top: 50%;
                left: 50%;
                transform: translate(-50%, -50%);
                background: rgba(0, 0, 0, 0.5);
                color: white;
                font-size: 14px;
                border: 2px solid white;
                padding: 6px;
                border-radius: 50%;
                cursor: pointer;
                z-index: 2;
                opacity: 0.8;
                transition: all 0.3s ease;
            }

            #wa-js-panel .custom-play-button:hover {
                background: rgba(0, 0, 0, 0.7);
                opacity: 1;
                transform: translate(-50%, -50%) scale(1.1);
            }

            #wa-js-panel .custom-play-button:focus {
                outline: none;
            }


            #chatFunctions .common-message {
                display: flex;
                align-items: center;
                justify-content: space-between;
                margin-bottom: 5px;
                padding: 5px;
                background-color: #f0f0f0;
                border-radius: 4px;
                cursor: pointer;
                transition: background-color 0.2s ease, box-shadow 0.2s ease;
            }
            #chatFunctions .common-message:hover {
                background-color: #e0e0e0;
                box-shadow: 0 1px 2px rgba(0,0,0,0.06);
            }
            /* 常用消息容器 */
            #chatFunctions #commonMessages {
                max-height: 150px; 
                overflow-y: auto;
                padding: 4px 0;
            }
            /* 底部吸底操作区（按钮居中） */
            #chatFunctions .common-messages-footer {
                position: sticky;
                bottom: -5px;
                display: flex;
                align-items: center;
                justify-content: center;
                padding: 6px 0 2px;
                background: linear-gradient(to top,
                    var(--wa-panel-background, #fff) 65%,
                    rgba(255,255,255,0.92) 85%,
                    rgba(255,255,255,0));
            }
            #chatFunctions .common-messages-footer.footer-static {
                position: static;
                background: transparent;
                padding: 6px 0 0;
            }
            #chatFunctions .message-actions {
                display: inline-flex;
                align-items: center;
                gap: 6px;
            }
            #chatFunctions .add-common-message-btn {
                background: var(--wa-panel-accent-color, #128C7E);
                color: #fff;
                border: none;
                border-radius: 4px;
                padding: 6px 12px;
                font-size: 12px;
                cursor: pointer;
            }
            #chatFunctions .add-common-message-btn.plus {
                width: 18px;
                height: 18px;
                padding: 0;
                border-radius: 9999px;
                display: inline-flex;
                align-items: center;
                justify-content: center;
                font-size: 14px;
                line-height: 1;
                box-shadow: 0 2px 6px rgba(0,0,0,0.12);
            }
            #chatFunctions .add-common-message-btn:hover {
                opacity: 0.9;
            }
            #chatFunctions .delete-icon {
                margin-left: 6px;
                cursor: pointer;
                color: #c0392b;
                font-size: 15px;
                padding: 4px;
            }
            #chatFunctions .delete-icon:hover {
                filter: brightness(0.9);
            }
            #chatFunctions .drag-handle {
                margin-right: 8px;
                cursor: grab;
                color: #94a3b8;
                font-size: 14px;
                user-select: none;
            }
            #chatFunctions .common-message.dragging {
                opacity: 0.8;
            }
            #chatFunctions .message-content {
                flex-grow: 1;
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
            }
            #chatFunctions .message-text {
                font-size: 14px;
            }
            .edit-icon {
                margin-left: 10px;
                cursor: pointer;
                color: #128C7E;
                font-size: 16px;
                padding: 5px;
            }
            .modal-overlay {
                position: fixed;
                top: 0;
                left: 0;
                width: 100%;
                height: 100%;
                background-color: rgba(0, 0, 0, 0.5);
                display: flex;
                justify-content: center;
                align-items: center;
                z-index: 1000;
            }
            .modal-content {
                background-color: white;
                padding: 20px;
                border-radius: 8px;
                box-shadow: 0 2px 10px rgba(0, 0, 0, 0.1);
                max-width: 500px;
                width: 100%;
            }

            .modal-content h3 {
                margin-top: 0;
                color: #128C7E;
            }

            #editMessageTextarea {
                width: 95%;
                padding: 10px;
                border: 1px solid #ddd;
                border-radius: 4px;
                font-size: 14px;
                resize: vertical;
                min-height: 100px;
                margin-bottom: 15px;
            }

           .modal-buttons {
                display: flex;
                justify-content: flex-end;
                gap: 10px;
                z-index: 5;
            }

            #chatFunctions .primary-button, 
            #chatFunctions .secondary-button {
                padding: 10px 20px;
                border: none;
                border-radius: 20px;
                cursor: pointer;
                font-size: 16px;
                transition: all 0.3s ease;
            }
            #chatFunctions .primary-button {
                background-color: #25d366;
                color: white;
            }
            #chatFunctions .primary-button:hover {
                background-color: #128C7E;
            }
            #chatFunctions .secondary-button {
                background-color: #ea4335;
                color: white;
            }
            #chatFunctions .secondary-button:hover {
                background-color: #d33426;
            }

            #chatFunctions .delay-section {
                background-color: white;
                border-radius: 8px;
                padding: 10px;
                margin-bottom: 1px;
                box-shadow: 0 2px 5px rgba(0, 0, 0, 0.05);
            }
            #chatFunctions .delay-input {
                width: 40px;
                padding: 5px;
                border: 1px solid #ddd;
                border-radius: 4px;
                font-size: 14px;
            }
            #chatFunctions .message-content-wrapper {
                position: relative;
            }

            #chatFunctions .clear-button {
                position: absolute;
                top: 2px;
                right: 2px;
                background: none;
                border: none;
                font-size: 18px;
                color: #888;
                cursor: pointer;
                padding: 0;
                width: 15px;
                height: 15px;
                border-radius: 50%;
                display: flex;
                align-items: center;
                justify-content: center;
                transition: background-color 0.3s, color 0.3s;
                z-index:3;
            }

            #chatFunctions .clear-button:hover {
                background-color: #e0e0e0;
                color: #333;
            }

            #messageContent {
                padding-right: 10px; /* 为清空按钮留出空间 */
            }

            #contactCardInputs {
                background-color: white;
                border-radius: 8px;
                padding: 4px;
                margin-bottom: 1px;
                box-shadow: 0 2px 5px rgba(0, 0, 0, 0.05);
            }
            #chatFunctions .contact-header {
                display: flex;
                justify-content: space-between;
                align-items: center;
                margin-bottom: 1px;
            }
            
            #chatFunctions .contacts-input-section {
                padding: 1px;
                border-radius: 6px;
                margin-top: 2px;
            }

            #chatFunctions .input-group {
                max-height: 40px;
                display: grid;
                grid-template-columns: 1fr 1fr auto;
                gap: 6px;
                margin-bottom: 8px;
            }

            #chatFunctions .contact-input {
                padding: 6px 8px;
                border: 1px solid #ddd;
                border-radius: 4px;
                font-size: 10px;
            }

            #chatFunctions .add-contact-btn {
                padding: 6px 12px;
                background: #128C7E;
                color: white;
                border: none;
                border-radius: 4px;
                cursor: pointer;
                font-size: 13px;
            }

            #chatFunctions .add-contact-btn:hover {
                background: #0C6B5F;
            }

            #chatFunctions .contacts-list {
                max-height: 150px;
                overflow-y: auto;
                margin-top: 8px;
            }       

            #chatFunctions .contact-input-row {
                display: flex;
                justify-content: space-between;
                align-items: center;
                margin-bottom: 5px;
            }
            #chatFunctions .contact-input-row .contact-input {
                width: calc(40% - 5px);  // 调整宽度以适应按钮
            }
            #chatFunctions .contact-input-row #addContact {
                width: 20%;
                padding: 8px;
                background-color: #25d366;
                color: white;
                border: none;
                border-radius: 4px;
                cursor: pointer;
                transition: background-color 0.3s ease;
            }
            #chatFunctions .contact-input-row #addContact:hover {
                background-color: #128C7E;
            }
            .modal {
                display: none;
                position: fixed;
                z-index: 1000;
                left: 0;
                top: 0;
                width: 100%;
                height: 100%;
                overflow: auto;
                background-color: rgba(0,0,0,0.4);
            }
            
            #chatFunctions .close {
                color: #aaa;
                float: right;
                font-size: 28px;
                font-weight: bold;
                cursor: pointer;
            }
            
            #chatFunctions .close:hover,
            #chatFunctions .close:focus {
                color: #000;
                text-decoration: none;
                cursor: pointer;
            }
            
            #contactSearch {
                width: 95%;
                padding: 10px;
                margin-bottom: 10px;
                border: 1px solid #ddd;
                border-radius: 4px;
            }
            
            #contactList {
                max-height: 400px;
                overflow-y: auto;
                position: relative;
                scroll-behavior: smooth;
                border: 1px solid #ddd;
                border-radius: 4px;
            }
            #chatFunctions .add-contact-btn {
                background: #128C7E;
                color: white;
                border: none;
                padding: 8px 16px;
                border-radius: 4px;
                cursor: pointer;
                transition: background 0.2s;
            }
            
            #chatFunctions .add-contact-btn:hover {
                background: #0C6B5F;
            }
            
            #chatFunctions .contacts-list {
                max-height: 200px;
                overflow-y: auto;
                margin-top: 10px;
            }
            #chatFunctions .remove-contact {
                color: #dc3545;
                border: none;
                background: none;
                cursor: pointer;
                padding: 4px 8px;
                border-radius: 4px;
            }
            
            #chatFunctions .remove-contact:hover {
                background: #ffebee;
            }            
            #chatFunctions .contact-item {
                display: flex;
                justify-content: space-between;
                align-items: center;
                padding: 8px;
                background: white;
                border-radius: 4px;
                margin-bottom: 4px;
            }
            
            #chatFunctions .contact-item:hover {
                background: #f0f0f0;
            }
            #chatFunctions .contact-name {
                font-weight: bold;
            }
            #chatFunctions .contact-id {
                color: #888;
                font-size: 0.9em;
            }
            #contactSearch {
                position: sticky;
                top: 0;
                background: white;
                z-index: 2;
                padding: 10px;
                margin-bottom: 10px;
            }
            #loadContacts {
                background-color: #25d366;
                color: white;
                border: none;
                padding: 8px 15px;
                border-radius: 15px;
                cursor: pointer;
                font-size: 14px;
                transition: background-color 0.3s ease;
            }
            #loadContacts:hover {
                background-color: #128C7E;
            }
            /* 常用联系人名片 */
            #chatFunctions .common-contacts h6 {
                margin-bottom: 10px;
                color: #128C7E;
                font-weight: 600;
                display:none;
            }
            #selectedContacts h5{
                color: #128C7E;
                font-weight: 600;
            }
            #chatFunctions .common-contacts-container {
                display: flex;
                gap: 10px;
            }
            #chatFunctions .common-contact {
                min-width: 150px;
                flex: 1;
                display: flex;
                justify-content: space-between;
                align-items: center;
                padding: 10px;
                background-color: #ffffff;
                border-radius: 8px;
                box-shadow: 0 2px 5px rgba(0,0,0,0.1);
                transition: all 0.3s ease;
                cursor: pointer;
            }
            #chatFunctions .common-contact:hover {
                transform: translateY(-2px);
                box-shadow: 0 4px 8px rgba(0,0,0,0.15);
            }

            #chatFunctions .common-cards {
                margin-bottom: 1px;
                padding: 2px;
                background: #f8f9fa;
                border-radius: 8px;
            }
            #chatFunctions .common-cards-grid {
                display: grid;
                grid-template-columns: repeat(2, 1fr); // 固定两列
                gap: 8px;
            }
            #chatFunctions .common-card {
                background: #fff;
                border-radius: 6px;
                padding: 2px;
                box-shadow: 0 1px 3px rgba(0,0,0,0.1);
                display: flex;
                justify-content: space-between;
                align-items: flex-start;
                transition: all 0.2s ease;
                min-height: 40px;
                max-height: 80px;
                overflow: hidden;
            }
            
            #chatFunctions .common-card:hover {
                transform: translateY(-2px);
                box-shadow: 0 4px 8px rgba(0,0,0,0.15);
            }            
            #chatFunctions .contact-info {
                padding: 4px;
                flex: 1;
                min-width: 0; // 处理文本溢出
                margin-right: 4px;
            }
            #chatFunctions .contact-name {
                font-weight: 500;
                color: #128C7E;
                font-size: 13px;
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
                margin-bottom: 2px;
            }

            #chatFunctions .contact-id {
                font-size: 11px;
                color: #666;
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
            }

            #chatFunctions .contact-list {
                font-size: 11px;
                color: #666;
                max-height: 30px;
                overflow: hidden;
            }

            #chatFunctions .card-actions {
                flex-shrink: 0;
                display: flex;
                align-items: center;
            }            

            #chatFunctions .edit-contact {
                padding: 4px;
                background: none;
                border: none;
                color: #128C7E;
                cursor: pointer;
                border-radius: 50%;
                transition: background 0.2s;
                display: flex;
                align-items: center;
                justify-content: center;
            }
            #chatFunctions .edit-contact:hover {
                background-color: rgba(18, 140, 126, 0.1);
            }

            #chatFunctions .selected-contacts-grid {
                display: grid;
                grid-template-columns: repeat(2, 1fr);
                gap: 4px;
                margin-top: 10px;
            }

            #chatFunctions .selected-contact-item {
                background: #f8f9fa;
                border-radius: 6px;
                padding: 0px;
                display: flex;
                justify-content: space-between;
                align-items: center;
                font-size: 12px;
                margin: 0;
            }

            #chatFunctions .selected-contact-item span {
                flex: 1;
                margin-right: 0px;
                overflow: hidden;
                text-overflow: ellipsis;
                white-space: nowrap;
            }

            #chatFunctions .remove-selected-contact {
                background-color: #dc3545;
                color: white;
                border: none;
                padding: 2px 6px;
                border-radius: 4px;
                cursor: pointer;
                font-size: 12px;
                min-width: 40px;
            }

            #chatFunctions .remove-selected-contact:hover {
                background-color: #c82333;
            }

            #chatFunctions #selectedContacts {
                margin-top: 5px;
                background: white;
                border-radius: 6px;
                padding: 0px;
                box-shadow: 0 1px 3px rgba(0,0,0,0.1);
            }

            #chatFunctions #addContact {
                background-color: #25d366;
                color: white;
                border: none;
                padding: 6px 12px;
                border-radius: 4px;
                cursor: pointer;
                font-size: 13px;
                transition: background-color 0.3s ease;
            }

            #chatFunctions #addContact:hover {
                background-color: #128C7E;
            }

            #chatFunctions #selectedContacts h5 {
                color: #128C7E;
                font-size: 14px;
            }


            /* 发送进度 */
            #chatFunctions .send-progress {
                display: block !important;
                height: auto;
                background-color: #e8e8e8;
                width: 100% !important;
                margin-top: 5px;
                border-radius: 10px;
                padding: 0 4px 6px 4px;
                color: #333;
                font-size: 12px;
                position: relative;
            }
            #sendProgress .countdown-progress-bar-wrapper {
                background: #e6e6e6;
            }
            #sendProgress .countdown-progress-bar {
                background: linear-gradient(90deg, #888888 0%, #bfbfbf 100%);
                transform-origin: left;
            }
            #chatFunctions .send-progress-text {
                display: block;
                text-align: center;
                margin-top: 4px;
                font-size: 13px;
                color: #333;
                position: relative;
                z-index: 1;
            }
         
            #cancelSend {
                background-color: #ea4335 !important; 
                color: white !important;
                border: none !important;
                padding: 8px 15px !important;
                border-radius: 15px !important;
                cursor: pointer !important;
                font-size: 14px;
                margin-top: 10px !important;
                transition: background-color 0.3s ease !important;
            }
            #cancelSend:hover {
                background-color: #d33426;
            }
            #chatFunctions .toast-notification {
                position: fixed;
                bottom: 20px;
                right: 20px;
                background-color: rgba(37, 211, 102, 0.9);
                color: white;
                padding: 12px 20px;
                border-radius: 8px;
                box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
                z-index: 1000;
                font-size: 14px;
                transition: opacity 0.5s ease-in-out;
                max-width: 80%;
                word-wrap: break-word;
                display: none;
            }

             /* 改进文本选择样式 */
            #wa-js-panel *::selection {
                background-color: #25d366 !important;
                color: #ffffff !important;
            }

            #wa-js-panel *::-moz-selection {
                background-color: #25d366 !important;
                color: #ffffff !important;
            }

            #chatFunctions .chat-textarea::selection,
            #chatFunctions .contact-input::selection,
            #chatFunctions .delay-input::selection,
            #contactSearch::selection {
                background-color: #25d366 !important;
                color: #ffffff !important;
            }

            #chatFunctions .chat-textarea::-moz-selection,
            #chatFunctions .contact-input::-moz-selection,
            #chatFunctions .delay-input::-moz-selection,
            #contactSearch::-moz-selection {
                background-color: #25d366 !important;
                color: #ffffff !important;
            }

            .search-modal {
                position: fixed;
                top: 0;
                left: 0;
                width: 100%;
                height: 100%;
                background-color: rgba(0, 0, 0, 0.5);
                display: flex;
                justify-content: center;
                align-items: center;
                z-index: 1000;
            }
            
            .modal-content.search-content {
                background-color: #fff;
                border-radius: 8px;
                box-shadow: 0 4px 20px rgba(0, 0, 0, 0.15);
                width: 90%;
                max-width: 600px;
                max-height: 80vh;
                display: flex;
                flex-direction: column;
                padding: 20px;
            }
            
            .search-input-container {
                display: flex;
                margin-bottom: 15px;
            }

            #${this.config.messageSearchInputId} {
                flex-grow: 1;
                padding: 10px;
                border: 1px solid #ddd;
                border-radius: 4px 0 0 4px;
                font-size: 16px;
            }
            
            #${this.config.performMessageSearchId} {
                background-color: #128C7E;
                color: white;
                border: none;
                padding: 10px 15px;
                border-radius: 0 4px 4px 0;
                cursor: pointer;
                font-size: 16px;
                transition: background-color 0.3s ease;
            }
            
            #${this.config.performMessageSearchId}:hover {
                background-color: #0E7163;
            }
            
            #${this.config.messageSearchResultsId} {
                flex-grow: 1;
                overflow-y: auto;
                margin-bottom: 10px;
            }

            .search-results-list {
                list-style-type: none;
                padding: 0;
                margin: 0;
            }
            
            .search-result-item {
                background-color: #f5f5f5;
                margin-bottom: 10px;
                padding: 15px;
                border-radius: 8px;
                transition: background-color 0.3s ease;
            }
            
            .search-result-item:hover {
                background-color: #e0e0e0;
            }

            .result-checkbox {
                display: flex;
                align-items: center;
                margin-bottom: 10px;
            }
            
            .result-content {
                margin-left: 25px;
            }
            
            .result-text, .result-caption {
                margin: 5px 0;
                font-size: 14px;
            }
            
            .result-time, .result-platform, .result-type, .result-msgid, .result-chatid {
                display: block;
                font-size: 12px;
                color: #666;
                margin-top: 5px;
            }
            
            .search-result-item img {
                max-width: 200px;
                max-height: 200px;
                object-fit: cover;
                border-radius: 4px;
                margin-top: 10px;
            }

            .modal-actions {
                display: flex;
                justify-content: space-between;
                margin-top: 15px;
            }
            
            .modal-actions button {
                padding: 8px 15px;
                background-color: #128C7E;
                color: white;
                border: none;
                border-radius: 4px;
                cursor: pointer;
                font-size: 14px;
                transition: background-color 0.3s ease;
            }
            
            .modal-actions button:hover {
                background-color: #0E7163;
            }
            
            .no-results {
                text-align: center;
                color: #666;
                font-style: italic;
                margin-top: 20px;
            }            

            .selectable {
                user-select: text !important;
                -webkit-user-select: text !important;
                -moz-user-select: text !important;
                -ms-user-select: text !important;
            }

            ::selection {
                background-color: #25d366 !important;
                color: white !important;
            }

            ::-moz-selection {
                background-color: #25d366 !important;
                color: white !important;
            }


            // 添加反应结果的样式
            .reaction-message {
                margin-bottom: 20px;
                border-bottom: 1px solid #ddd;
                padding-bottom: 10px;
            }
            .reaction-message h4 {
                margin-bottom: 5px;
            }
            .reaction-message ul {
                list-style-type: none;
                padding-left: 0;
            }
            .reaction-message li {
                margin-bottom: 5px;
            }

            #addReactionBtn {
                background-color: #4CAF50;
                color: white;
                border: none;
                padding: 10px 20px;
                text-align: center;
                text-decoration: none;
                display: inline-block;
                font-size: 16px;
                margin: 4px 2px;
                cursor: pointer;
                border-radius: 4px;
            }

            // 添加ACK结果的样式
            .ack-modal {
                max-width: 80%;
                max-height: 80vh;
                overflow-y: auto;
            }

            .ack-results-container {
                max-height: 60vh;
                overflow-y: auto;
                padding-right: 10px;
            }

            .ack-message {
                background-color: #f0f0f0;
                border-radius: 8px;
                padding: 15px;
                margin-bottom: 15px;
            }

            .ack-message h4 {
                margin-top: 0;
                color: #128C7E;
                word-break: break-all;
                overflow-wrap: break-word;
            }
            
            .ack-message .msg-id {
                word-break: break-all;
                overflow-wrap: break-word;
                font-size: 0.9em;
                color: #666;
                background-color: #f9f9f9;
                padding: 5px;
                border-radius: 4px;
                margin: 5px 0;
            }

            .participants-list {
                list-style-type: none;
                padding-left: 0;
            }

            .participants-list li {
                background-color: white;
                border-radius: 5px;
                padding: 10px;
                margin-bottom: 5px;
            }

            .close-button, .export-button {
                background-color: #128C7E;
                color: white;
                border: none;
                padding: 10px 15px;
                border-radius: 5px;
                cursor: pointer;
                margin-top: 10px;
                margin-right: 10px;
            }

            .close-button:hover, .export-button:hover {
                background-color: #0E7163;
            }


            #performSearch:hover {
                background-color: #0E7163;
            }

            .search-result {
                display: flex;
                align-items: center;
                border: 1px solid #ddd;
                padding: 10px;
                margin-top: 10px;
                border-radius: 4px;
            }

            .search-result p {
                flex-grow: 1;
                margin: 0 10px;
            }

           .message-time {
                font-size: 0.8em;
                color: #888;
            }

            #selectAll {
                margin-right: 5px;
            }            

            #messageActions button {
                margin-right: 2px;
                margin-top: 2px;
            }

            #editQuoteContainer {
                margin-top: 10px;
            }

            #chatFunctions #selectedCount,
            #chatFunctions #selectedMessagesCount {
                margin-left: 10px;
                font-size: 0.9em;
                color: #128C7E;
            }

            #chatFunctions #searchMessageBtn {
                margin-right: 10px;
            }       

            #chatFunctions #quoteMessageCheckbox {
                margin-right: 5px;
            }

            #chatFunctions #quoteMessageCheckbox + label {
                font-size: 0.9em;
                color: #128C7E;
            }

            .mention-all-wrapper {
                display: flex;
                align-items: center;
                margin-left: 10px;
            }
            #mentionAll {
                margin-right: 5px;
            }
            
        `;
        // 修改 attachment-section 相关样式
        const updatedStyles = `
            #chatFunctions .chat-textarea {
                width: 95%;
                height: 80px;
                margin-bottom: 15px;
                border: 1px solid #ddd;
                border-radius: 8px;
                padding: 10px;
                resize: vertical;
                font-size: 14px;
                transition: all 0.3s ease;
                background-color: #fff;
                color: #000;
                position: relative;
                z-index: 1;
            }

            #chatFunctions .chat-textarea.drag-over {
                border: 2px dashed #25d366;
                background-color: rgba(37, 211, 102, 0.05);
                z-index: 1;
            }

            #chatFunctions .chat-textarea:focus {
                border-color: #25d366;
                outline: none;
            }

            #chatFunctions .attachment-section {
                margin-top: 10px;
                background: none;
                padding: 0;
                margin-bottom: 2px;
                position: relative;
                z-index: 1;
            }

            #chatFunctions .file-input-wrapper {
                display: flex;
                justify-content: space-between;
                align-items: center;
                margin-bottom: 10px;
            }

            #chatFunctions .file-input-wrapper input[type="file"] {
                flex-grow: 1;
                margin-right: 10px;
            }

            #attachmentPreview {
                display: flex;
                flex-wrap: wrap;
                gap: 10px;
                margin-top: 10px;
            }

            #chatFunctions .attachment-preview {
                position: relative;
                width: 80px;
                height: 80px;
                border-radius: 8px;
                overflow: hidden;
                box-shadow: 0 2px 5px rgba(0, 0, 0, 0.1);
                display: flex;
                justify-content: center;
                align-items: center;
                background-color: #f0f2f5;
                margin: 5px;
                border: 1px solid #e0e0e0;
            }

            #chatFunctions .attachment-preview img,
            #chatFunctions .attachment-preview video {
                max-width: 100%;
                max-height: 100%;
                object-fit: cover;
            }

            #chatFunctions .file-icon {
                width: 40px;
                height: 40px;
                display: flex;
                align-items: center;
                justify-content: center;
                margin-bottom: 5px;
            }

            #chatFunctions .file-info {
                font-size: 12px;
                text-align: center;
                word-break: break-word;
                padding: 5px;
            }

            #chatFunctions .message-content-wrapper {
                position: relative;
            }
            #chatFunctions .char-count {
                position: absolute;
                right: 10px;
                bottom: 6px;
                font-size: 11px;
                color: #888;
                pointer-events: none;
            }
            body[data-panel-theme="dark"] #chatFunctions .char-count {
                color: var(--wa-panel-text-secondary);
            }
        `;
        const idTagStyles = `
            #chatFunctions .id-tag {
                user-select: none;
                cursor: pointer;
                background-color: #e0e0e0;
                padding: 4px 8px;
                border-radius: 4px;
                font-size: 12px;
                margin-right: 5px;
                margin-bottom: 5px;
                display: inline-block;
                transition: all 0.3s ease;
                border: 1px solid transparent;
                position: relative; /* 保持相对定位 */
            }

            #chatFunctions .id-tag:hover {
                background-color: #d0d0d0;
                transform: translateY(-1px);
            }

            #chatFunctions .id-tag.active {
                background-color: #25d366;
                color: white;
                border-color: #128C7E;
            }

            #chatFunctions .id-tag:active {
                transform: scale(0.95);
            }

            /* 修改悬浮提示样式 */
            #chatFunctions .id-tag-tooltip {
                position: absolute;
                display: none;
                background: white;
                color: #075e54;
                padding: 8px 12px;
                border-radius: 6px;
                font-size: 12px;
                white-space: pre-wrap;
                max-width: 300px;
                word-wrap: break-word;
                top: calc(100% + 8px);
                left: 50%;
                transform: translateX(-50%);
                z-index: 10; 
                box-shadow: 0 2px 8px rgba(0,0,0,0.2);
                pointer-events: auto;
                max-height: 200px;
                overflow-y: auto;
            }

            /* 修改箭头样式 */
            #chatFunctions .id-tag-tooltip::before {
                content: '';
                position: absolute;
                top: -6px;
                left: 50%;
                transform: translateX(-50%);
                border-width: 0 6px 6px 6px;
                border-style: solid;
                border-color: transparent transparent rgba(0, 0, 0, 0.9) transparent;
            }

            #chatFunctions .id-tag:hover .id-tag-tooltip {
                display: block;
            }

            /* 美化滚动条 */
            #chatFunctions .id-tag-tooltip::-webkit-scrollbar {
                width: 6px;
                height: 6px;
            }

            #chatFunctions .id-tag-tooltip::-webkit-scrollbar-thumb {
                background: rgba(255,255,255,0.5);
                border-radius: 3px;
            }

            #chatFunctions .id-tag-tooltip::-webkit-scrollbar-track {
                background: transparent;
            }

            /* 移除不必要的动画 */
            #chatFunctions .panel-section {
                margin-bottom: 1px;
                position: relative;
                z-index: auto;
            }
        `;  
        // 将新样式添加到原有样式的末尾
        style.textContent = `${style.textContent}\n${updatedStyles}\n${idTagStyles}`;
        
        document.head.appendChild(style);
    },

    getExistingStyles: function() {
        return `
            @keyframes fadeIn {
                from { opacity: 0; }
                to { opacity: 1; }
            }
            #wa-js-panel {
                font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
                background-color: #f0f2f5;
                border-radius: 12px;
                box-shadow: 0 4px 20px rgba(0, 0, 0, 0.1);
                padding: 20px;
            }
            h4 {
                color: #075e54;
                margin-bottom: 15px;
            }
            
            /* 联系人选择器ID标签样式 */
            .contact-picker-id-tag {
                display: inline-block;
                padding: 4px 8px;
                background: #00a884 !important;
                color: white !important;
                border-radius: 4px;
                font-size: 12px;
                cursor: pointer;
                transition: all 0.2s ease;
                user-select: none;
                margin: 2px;
                border: none;
                box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
            }
            
            .contact-picker-id-tag:hover {
                background: #06d6a0 !important;
                transform: scale(1.05);
                box-shadow: 0 2px 6px rgba(0, 0, 0, 0.15);
            }
            
            .contact-picker-id-tag:active {
                transform: scale(0.98);
            }
            
            .contact-picker-id-tag.active {
                background: #06d6a0 !important;
                box-shadow: 0 2px 8px rgba(6, 214, 160, 0.3);
            }
            
            /* 深色模式下的联系人选择器标签样式 */
            body[data-panel-theme="dark"] .contact-picker-id-tag {
                background: var(--wa-button-primary-background, #00a884) !important;
                color: var(--wa-button-primary-text, white) !important;
                border: 1px solid var(--wa-border-color, #3b4a54);
            }
            
            body[data-panel-theme="dark"] .contact-picker-id-tag:hover {
                background: #06d6a0 !important;
                border-color: #06d6a0;
            }
            
            body[data-panel-theme="dark"] .contact-picker-id-tag.active {
                background: #06d6a0 !important;
                border-color: #06d6a0;
                box-shadow: 0 2px 8px rgba(6, 214, 160, 0.2);
            }
            
            /* 联系人选择器ID标签容器样式 */
            #contactPickerIdTagsList {
                min-height: 32px;
                max-height: 80px;
                overflow-y: auto;
                scrollbar-width: thin;
                scrollbar-color: #00a884 transparent;
            }
            
            #contactPickerIdTagsList::-webkit-scrollbar {
                width: 4px;
            }
            
            #contactPickerIdTagsList::-webkit-scrollbar-track {
                background: transparent;
            }
            
            #contactPickerIdTagsList::-webkit-scrollbar-thumb {
                background: #00a884;
                border-radius: 2px;
            }
            
            /* 保留其他现有的样式 */
        `;
    },

    bindEvents: function() {
        document.getElementById('sendMessage').addEventListener('click', () => this.sendMessage());
        const addBtn = document.getElementById('addToPersistentQueue');
        if (addBtn) {
            addBtn.addEventListener('click', () => this.enqueuePersistentTaskFromUI());
        }
        const openMgr = document.getElementById('openPersistentQueueManager');
        if (openMgr) {
            openMgr.addEventListener('click', () => this.openPersistentQueueManager());
            // 按钮上实时显示排队中任务数
            setInterval(async () => {
                const tasks = await this.getAllPersistentTasks();
                const pending = tasks.filter(t => t.status !== 'sent');
                const uniq = new Set(pending.map(t => JSON.stringify({k:t.kind,m:t.message||'',f:(t.fileNames||[]).join('|')})));
                openMgr.textContent = `查看队列 (${uniq.size})`;
            }, 1000);
        }
        const openImport = document.getElementById('openPersistentQueueImport');
        if (openImport) {
            openImport.addEventListener('click', () => this.openPersistentQueueImport());
        }
        document.getElementById('cancelSend').addEventListener('click', () => this.cancelSend());
        document.getElementById('resumeSend').addEventListener('click', () => this.resumeSend());

        // 添加主题变更事件监听器，确保在主题改变时样式正确应用
        document.addEventListener('wa-theme-changed', () => {
            this.addDarkModeSupport();
        });
        
        // 立即应用深色模式样式，不需等待主题变更事件
        if (document.body.getAttribute('data-panel-theme') === 'dark') {
            setTimeout(() => this.applyDarkStylesDirectly(), 100);
        }

        // 附件选择
        document.getElementById('attachmentInput').addEventListener('change', (e) => this.handleFileSelection(e));
        
        document.querySelectorAll('input[name="attachmentType"]').forEach(radio => {
            radio.addEventListener('change', (e) => {
                this.toggleContactCardInputs(e);
                this.updateAttachmentOptions();
            });
        });
        
        // 延迟设置保存
        const delayInputs = document.querySelectorAll('#messageDelay, #messageSendDelay');
        delayInputs.forEach(input => {
            input.addEventListener('change', async () => await this.saveDelaySettings());
            input.addEventListener('input', async () => await this.saveDelaySettings());
        });

        // 为所有输入元素添加选择样式
        const allInputs = document.querySelectorAll('input[type="text"], input[type="number"], textarea');
        allInputs.forEach(input => {
            input.addEventListener('focus', function() {
                this.style.setProperty('--selection-background', '#25d366', 'important');
                this.style.setProperty('--selection-color', '#fff', 'important');
            });
        });
        //粘贴文件
        document.addEventListener('paste', (e) => this.handleFilePaste(e));
        // 添加清空消息内容的事件监听器
        document.getElementById('clearMessageContent').addEventListener('click', () => {
            document.getElementById('messageContent').value = '';
        });
        // 添加拖放文件相关的事件监听器
        const messageContent = document.getElementById('messageContent');
        if (messageContent) {
            messageContent.addEventListener('dragover', this.handleDragOver.bind(this));
            messageContent.addEventListener('drop', this.handleDrop.bind(this));
            messageContent.addEventListener('dragenter', this.handleDragEnter.bind(this));
            messageContent.addEventListener('dragleave', this.handleDragLeave.bind(this));
        }
        // 接收者ID列表的显示和隐藏
        document.getElementById('toggleRecipientIds').addEventListener('click', this.toggleRecipientIdsVisibility);
        document.getElementById('clearRecipientIds').addEventListener('click', () => {
            document.getElementById('recipientIds').value = '';
            this.updateCurrentIdTag();
        });
        document.getElementById('saveIdTag').addEventListener('click', this.promptAndSaveIdTag.bind(this));
        document.getElementById('recipientIds').addEventListener('input', this.updateCurrentIdTag.bind(this));
        // 添加接收者ID输入框的事件监听器
        document.getElementById('recipientIds').addEventListener('input', async () => {
            await this.saveRecipients();
            await this.updateCurrentIdTag();
        });

        // 为复选框添加变更事件监听器
        const boldTextCheckbox = document.getElementById('boldText');
        const useCaptionCheckbox = document.getElementById('useCaption');
        const isGifCheckbox = document.getElementById('isGif');


        // 使用防抖函数来避免频繁保存
        let saveTimeout;
        const handleCheckboxChange = () => {
            if (saveTimeout) clearTimeout(saveTimeout);
            saveTimeout = setTimeout(() => this.saveCheckboxStates(), 300);
        };

        boldTextCheckbox.addEventListener('change', handleCheckboxChange);
        useCaptionCheckbox.addEventListener('change', handleCheckboxChange); 
        isGifCheckbox.addEventListener('change', handleCheckboxChange);
       

        // 添加联系人搜索功能
        document.getElementById('loadContacts').addEventListener('click', () => this.showContactModal());
    
        const modal = document.getElementById('contactModal');
        const closeBtn = modal.querySelector('.close');
        closeBtn.onclick = () => {
            modal.style.display = "none";
        };
        
        window.onclick = (event) => {
            if (event.target == modal) {
                modal.style.display = "none";
            }
        };
        
        document.getElementById('contactSearch').addEventListener('input', (e) => this.searchContacts(e.target.value));
        
        document.getElementById('contactList').addEventListener('dblclick', (e) => {
            const contactItem = e.target.closest('.contact-item');
            if (contactItem) {
                const id = contactItem.dataset.id;
                const name = contactItem.dataset.name;
                this.selectContact(id, name);
                document.getElementById('contactModal').style.display = "none";
            }
        });

        document.addEventListener('click', (e) => {
            const editButton = e.target.closest('.edit-contact');
            if (editButton) {
                e.stopPropagation(); // 防止触发双击事件
                const card = editButton.closest('.common-card');
                if (card) {
                    ChatFunctions.editCommonContact(card);
                }
            }
        });
        document.addEventListener('dblclick', (e) => {
            const card = e.target.closest('.common-card');
            if (card) {
                ChatFunctions.fillContactInputs(card);
            }
        });

        document.getElementById('addContact').addEventListener('click', () => this.addContactFromInput());


        // Create zoom overlay
        const zoomOverlay = document.createElement('div');
        zoomOverlay.id = 'zoomOverlay';
        const zoomImage = document.createElement('img');
        zoomImage.id = 'zoomImage';
        zoomOverlay.appendChild(zoomImage);
        document.body.appendChild(zoomOverlay);

        zoomOverlay.addEventListener('click', () => {
            zoomOverlay.style.display = 'none';
        });

        // 添加"所有人"复选框的事件监听器
        const mentionAllCheckbox = document.getElementById('mentionAll');
        if (mentionAllCheckbox) {
            mentionAllCheckbox.addEventListener('change', this.handleMentionAllChange.bind(this));
        }    

        // 添加字符统计
        if (messageContent) {
            const charCountSpan = document.getElementById('charCount');
            const updateCharCount = () => {
                if (charCountSpan) charCountSpan.textContent = messageContent.value.length;
            };
            messageContent.addEventListener('input', updateCharCount);
            // 初始化
            updateCharCount();
        }

        // ===== 自动延迟计算：事件绑定 =====
        document.addEventListener('autoDelayStateChanged', (e) => {
            this.handleAutoDelayStateChange(e.detail.enabled);
        });
        if (window.WA_JS_Panel && WA_JS_Panel.autoDelayConfig?.enabled) {
            this.handleAutoDelayStateChange(true);
        }

        document.addEventListener('autoDelaySpeedChanged', (e) => {
            this.updateAutoCalculatedDelay(e.detail.speed);
        });
    },

    
    saveAllData: async function() {
        try {
            if (!this.IDBHelper || !this.IDBHelper.save) {
                console.warn("IDBHelper not available or missing save method for chat functions data");
                return;
            }
            
            await this.IDBHelper.save("chatData", {
                id: "chatFunctionsData",
                contactIds: this.contactIds,
                frequentChats: this.frequentChats,
                delayIntervals: this.delayIntervals,
                frequentCards: this.frequentCards,
                commonMessages: this.commonMessages,
                idTags: this.idTags
            });
            // 保存完成（为避免噪音，移除频繁日志）
        } catch (error) {
            console.error("Error saving chat functions data:", error);
            WA_JS_Panel.showToast('保存数据失败');
        }
    },

    // 新增：合并/防抖保存，减少频繁写入与日志
    scheduleSaveAllData: function(delay = 300) {
        if (this._saveAllDataTimer) {
            clearTimeout(this._saveAllDataTimer);
        }
        this._saveAllDataTimer = setTimeout(() => {
            this._saveAllDataTimer = null;
            this.saveAllData();
        }, delay);
    },

    addFrequentChat: async function(chat) {
        if (!this.frequentChats.some(c => c.id === chat.id)) {
            this.frequentChats.push(chat);
            this.scheduleSaveAllData();
        }
    },
    
    addFrequentCard: async function(card) {
        if (!this.frequentCards.some(c => c.id === card.id)) {
            this.frequentCards.push(card);
            this.scheduleSaveAllData();
        }
    },

    parseRecipients: function(input) {
        let recipients = [];
        
        // 尝试解析为JSON
        try {
            const parsed = JSON.parse(input);
            if (Array.isArray(parsed)) {
                recipients = parsed;
            } else if (typeof parsed === 'object' && parsed !== null) {
                // 如果是对象，尝试提取值
                recipients = Object.values(parsed);
            }
        } catch (error) {
            // 如果不是有效的JSON，继续其他解析
        }
        
        // 如果JSON解析失败，则按换行和逗号分割
        if (recipients.length === 0) {
            recipients = input.split(/[\n,]+/);
        }
        
        // 清理每个接收者，移除空白和重复项
        return [...new Set(recipients
            .map(recipient => recipient.trim())
            .filter(recipient => recipient !== '')
        )];
    },

    formatRecipient: function(recipient) {
        // 如果已经是正确的格式，直接返回
        if (recipient.endsWith('@c.us') || recipient.endsWith('@g.us') || recipient.endsWith('@lid')) {
            return recipient;
        }
        
        // 移除所有非数字字符
        const cleanNumber = recipient.replace(/\D/g, '');
        
        // 如果是群组ID（通常较长）
        if (cleanNumber.length >= 15) {
            return `${cleanNumber}@g.us`;
        }
        
        // 对于普通联系人，使用 @c.us
        return `${cleanNumber}@c.us`;
    },

    // 获取指定 chatId 对应的 LID
    getLidForChatId: async function(chatId) {
        try {
            // 格式化 chatId
            const formattedChatId = this.formatRecipient(chatId);
            
            // 群组：使用接收者的 LID（群组ID本身）
            if (formattedChatId.endsWith('@g.us')) {
                // 对于群组，我们需要获取群组中某个成员的LID，但通常群组ID本身就是接收者
                // 根据用户需求，群组应该使用接收者的LID，这里我们尝试获取群组信息
                // 但实际上群组可能没有直接的LID，所以可能需要特殊处理
                // 暂时返回 null，让调用者处理
                return null;
            }
            // 个人聊天：使用接收者的 LID
            else if (formattedChatId.endsWith('@c.us')) {
                try {
                    const lidEntry = await WPP.contact.getPnLidEntry(formattedChatId);
                    if (lidEntry && lidEntry.lid) {
                        return lidEntry.lid._serialized;
                    }
                } catch (error) {
                    console.warn(`无法获取 ${formattedChatId} 的 LID:`, error);
                }
                
                // 如果无法获取接收者的LID，尝试获取发送者（自己）的LID
                try {
                    const myUserId = WPP.conn.getMyUserId();
                    if (myUserId) {
                        const myLidEntry = await WPP.contact.getPnLidEntry(myUserId.toString());
                        if (myLidEntry && myLidEntry.lid) {
                            return myLidEntry.lid._serialized;
                        }
                    }
                } catch (error) {
                    console.warn('无法获取自己的 LID:', error);
                }
            }
        } catch (error) {
            console.error('获取 LID 失败:', error);
        }
        return null;
    },

    // 生成自定义 messageId
    generateCustomMessageId: async function(chatId) {
        try {
            // 格式化 chatId
            const formattedChatId = this.formatRecipient(chatId);
            
            // 使用 WPP.chat.generateMessageID 生成基础 ID
            const key = await WPP.chat.generateMessageID(formattedChatId);
            
            let lid = null;
            
            // 判断是群组还是个人聊天
            if (formattedChatId.endsWith('@g.us')) {
                // 群组：使用发送者（自己）的 LID
                // 根据用户示例，群组应该使用发送者的 LID
                try {
                    const myUserId = WPP.conn.getMyUserId();
                    if (myUserId) {
                        const myLidEntry = await WPP.contact.getPnLidEntry(myUserId.toString());
                        if (myLidEntry && myLidEntry.lid) {
                            lid = myLidEntry.lid._serialized;
                        }
                    }
                } catch (error) {
                    console.warn('无法获取自己的 LID:', error);
                }
            } else {
                // 个人聊天：使用接收者的 LID
                // 先尝试获取接收者的 LID
                lid = await this.getLidForChatId(formattedChatId);
                
                // 如果无法获取接收者的LID，使用发送者（自己）的LID
                if (!lid) {
                    try {
                        const myUserId = WPP.conn.getMyUserId();
                        if (myUserId) {
                            const myLidEntry = await WPP.contact.getPnLidEntry(myUserId.toString());
                            if (myLidEntry && myLidEntry.lid) {
                                lid = myLidEntry.lid._serialized;
                            }
                        }
                    } catch (error) {
                        console.warn('无法获取自己的 LID:', error);
                    }
                }
            }
            
            // 如果仍然无法获取 LID，返回 null（调用者可以降级处理）
            if (!lid) {
                return null;
            }
            
            // 构造 LID 序列化字符串
            // 格式：true_群ID_消息ID_你的LID
            const lidId = `true_${formattedChatId}_${key.id}_${lid}`;
            
            return lidId;
        } catch (error) {
            console.error('生成自定义 messageId 失败:', error);
            return null;
        }
    },

    // 将 @c.us 格式的 messageId 转换为 @lid 格式
    convertMessageIdToLid: async function(messageId) {
        try {
            // 如果已经是 @lid 格式，直接返回
            if (messageId && messageId.includes('@lid') && messageId.startsWith('true_')) {
                return messageId;
            }
            
            // 如果 messageId 是 @c.us 格式，需要转换
            // 格式通常是：true_[chatId]_[key] 或 true_[chatId]_[key]_[lid]@lid
            if (messageId && typeof messageId === 'string') {
                // 检查是否已经是正确的格式
                if (messageId.includes('@lid')) {
                    return messageId;
                }
                
                // 解析现有的 messageId
                // 格式可能是：true_[chatId]_[key] 或 [chatId]_[key]@c.us
                const parts = messageId.split('_');
                
                if (parts.length >= 2) {
                    let chatId = parts[1];
                    let key = parts.length > 2 ? parts[2] : '';
                    
                    // 如果 chatId 包含 @c.us，需要提取并转换
                    if (chatId.includes('@c.us')) {
                        const baseChatId = chatId.replace('@c.us', '');
                        
                        // 尝试获取 LID
                        const lid = await this.getLidForChatId(`${baseChatId}@c.us`);
                        
                        if (lid) {
                            // 构造新的 messageId
                            return `true_${baseChatId}@c.us_${key}_${lid}`;
                        } else {
                            // 如果无法获取 LID，尝试使用自己的 LID
                            try {
                                const myUserId = WPP.conn.getMyUserId();
                                if (myUserId) {
                                    const myLidEntry = await WPP.contact.getPnLidEntry(myUserId.toString());
                                    if (myLidEntry && myLidEntry.lid) {
                                        return `true_${baseChatId}@c.us_${key}_${myLidEntry.lid._serialized}`;
                                    }
                                }
                            } catch (error) {
                                console.warn('转换 messageId 时无法获取 LID:', error);
                            }
                        }
                    } else if (chatId.includes('@g.us')) {
                        // 群组消息：使用发送者（自己）的 LID
                        try {
                            const myUserId = WPP.conn.getMyUserId();
                            if (myUserId) {
                                const myLidEntry = await WPP.contact.getPnLidEntry(myUserId.toString());
                                if (myLidEntry && myLidEntry.lid) {
                                    return `true_${chatId}_${key}_${myLidEntry.lid._serialized}`;
                                }
                            }
                        } catch (error) {
                            console.warn('转换群组 messageId 时无法获取 LID:', error);
                        }
                    }
                }
            }
            
            // 如果无法转换，返回原始 messageId
            return messageId;
        } catch (error) {
            console.error('转换 messageId 失败:', error);
            return messageId;
        }
    },

    toggleContactCardInputs: function(e) {
        const contactCardInputs = document.getElementById('contactCardInputs');
        const editQuoteContainer = document.getElementById('editQuoteContainer');
        
        if (e.target.value === 'contact') {
            contactCardInputs.style.display = 'block';
            editQuoteContainer && (editQuoteContainer.style.display = 'none');
            // 不要在这里立即调用 updateContactList
        } else if (e.target.value === 'editQuote') {
            contactCardInputs.style.display = 'none';
            this.showEditQuoteOptions();
        } else {
            contactCardInputs.style.display = 'none';
            editQuoteContainer && (editQuoteContainer.style.display = 'none');
        }
    },

    boldText: function(text) {
        // 分割文本为段落
        const paragraphs = text.split('\n');
        // 对每个非空段落应用加粗
        return paragraphs.map(para => {
            para = para.trim();
            if (para !== '' && !para.startsWith('*') && !para.endsWith('*')) {
                // 如果段落不是代码块，则进行加粗
                if (!para.startsWith('```') && !para.endsWith('```')) {
                    return `*${para}*`;
                }
            }
            return para;
        }).join('\n');
    },

    handleFileSelection: function(e) {
        const newFiles = e.target.files;
        const input = document.getElementById('attachmentInput');
        const dt = new DataTransfer();
        const isRaidMode = document.getElementById('raidMode')?.checked;
        let newFilesCount = 0;
    
        if (!isRaidMode) {
            if (!e.ctrlKey && newFiles.length > 0) {
                dt.items.clear();
            } else {
                for (let i = 0; i < input.files.length; i++) {
                    dt.items.add(input.files[i]);
                }
            }
        } else {
            for (let i = 0; i < input.files.length; i++) {
                dt.items.add(input.files[i]);
            }
        }
    
        for (let i = 0; i < newFiles.length; i++) {
            const file = newFiles[i];
            const isDuplicate = Array.from(dt.files).some(existingFile => 
                existingFile.name === file.name && 
                existingFile.size === file.size && 
                existingFile.type === file.type
            );
    
            if (!isDuplicate) {
                dt.items.add(file);
                newFilesCount++;
            }
        }
    
        input.files = dt.files;
    
        const previewContainer = document.getElementById('attachmentPreview');
        previewContainer.innerHTML = ''; 
    
        for (let i = 0; i < dt.files.length; i++) {
            this.addFilePreview(dt.files[i], previewContainer);
        }
    
        if (dt.files.length > 0) {
            const fileTypes = new Set(Array.from(dt.files).map(file => file.type.split('/')[0]));
    
            if (fileTypes.size === 1) {
                const fileType = Array.from(fileTypes)[0];
                const radioValue = fileType === 'image' || fileType === 'video' || fileType === 'audio' ? 
                    fileType : 'file';
                document.querySelector(`input[value="${radioValue}"]`).checked = true;
            } else {
                document.querySelector('input[value="file"]').checked = true;
            }
        }
    
        this.updateAttachmentOptions();
    
        if (newFilesCount > 0) {
            WA_JS_Panel.showToast(`已选择 ${newFilesCount} 个文件`);
        }
    },

    // 加载复选框状态
    loadCheckboxStates: async function() {
        try {
            if (!this.IDBHelper || !this.IDBHelper.get) {
                console.warn("IDBHelper not available or missing get method for checkbox states");
                // 当IDBHelper不可用时，设置默认状态
                setTimeout(() => {
                    const boldText = document.getElementById('boldText');
                    const useCaption = document.getElementById('useCaption');
                    const isGif = document.getElementById('isGif');
                    if (boldText && useCaption && isGif) {
                        boldText.checked = false;
                        useCaption.checked = false;
                        isGif.checked = true; // GIF默认勾选
                    }
                }, 500);
                return;
            }
            const savedStates = await this.IDBHelper.get("chatData", "checkboxStates");
            setTimeout(() => {
                const boldText = document.getElementById('boldText');
                const useCaption = document.getElementById('useCaption');
                const isGif = document.getElementById('isGif');
                if (boldText && useCaption && isGif) {
                    if (savedStates) {
                        // 有保存状态时使用保存的状态
                        boldText.checked = savedStates.boldText || false;
                        useCaption.checked = savedStates.useCaption || false;
                        isGif.checked = savedStates.isGif !== undefined ? savedStates.isGif : true; // 如果没有保存过isGif状态，默认为true
                    } else {
                        // 没有保存状态时使用默认状态
                        boldText.checked = false;
                        useCaption.checked = false;
                        isGif.checked = true; // GIF默认勾选
                    }
                }
            }, 500);
        } catch (error) {
            console.error("Error loading checkbox states:", error);
            WA_JS_Panel.showToast('加载复选框状态失败');
            // 错误时也设置默认状态
            setTimeout(() => {
                const boldText = document.getElementById('boldText');
                const useCaption = document.getElementById('useCaption');
                const isGif = document.getElementById('isGif');
                if (boldText && useCaption && isGif) {
                    boldText.checked = false;
                    useCaption.checked = false;
                    isGif.checked = true; // GIF默认勾选
                }
            }, 500);
        }
    },
    
    saveCheckboxStates: async function() {
        try {
            if (!this.IDBHelper || !this.IDBHelper.save) {
                console.warn("IDBHelper not available or missing save method for checkbox states");
                return;
            }
            
            const boldText = document.getElementById('boldText');
            const useCaption = document.getElementById('useCaption');
            const isGif = document.getElementById('isGif');
            
            if (!boldText || !useCaption || !isGif) {
                console.warn("Checkbox elements not found");
                return;
            }
            
            await this.IDBHelper.save("chatData", {
                id: "checkboxStates",
                boldText: boldText.checked,
                useCaption: useCaption.checked,
                isGif: isGif.checked
            });
        } catch (error) {
            console.error("Error saving checkbox states:", error);
            WA_JS_Panel.showToast('保存复选框状态失败');
        }
    },


    addFilePreview: async function(file, container) {
        const previewElement = document.createElement('div');
        previewElement.className = 'attachment-preview';
    
        if (file.type.startsWith('image/')) {
            const img = document.createElement('img');
            if (file.type === 'image/jpeg' || file.type === 'image/png') {
                img.src = URL.createObjectURL(file);
            } else {
                const imageData = await WPP.util.convertToFile(file, 'image.jpg', 'image/jpeg');
                img.src = URL.createObjectURL(imageData);
            }
            img.ondblclick = () => this.zoomImage(img.src);
            previewElement.appendChild(img);
        } else if (file.type.startsWith('video/')) {
            const video = document.createElement('video');
            video.src = URL.createObjectURL(file);
            video.className = 'custom-video';
        
            // 自定义循环播放逻辑
            let playCount = 0; // 记录播放次数
            const maxPlays = 5; 
        
            video.onended = () => {
                playCount++;
                if (playCount < maxPlays) {
                    video.play();
                } else {
                    playButton.style.display = 'block';
                }
            };
        
            // 自定义播放按钮
            const playButton = document.createElement('div');
            playButton.className = 'custom-play-button';
            playButton.textContent = '▶';
            playButton.onclick = () => {
                if (video.paused) {
                    playCount = 0; // 重置播放次数
                    video.play();
                    playButton.style.display = 'none'; 
                }
            };
        
            video.onpause = () => {
                if (playCount >= maxPlays) {
                    playButton.style.display = 'block';
                }
            };
        
            // 双击打开全屏预览
            video.ondblclick = () => {
                const modal = document.createElement('div');
                modal.className = 'video-modal';
        
                const fullScreenVideo = document.createElement('video');
                fullScreenVideo.src = video.src;
                fullScreenVideo.autoplay = true;
                fullScreenVideo.controls = true;
                fullScreenVideo.style.width = '100%';
                fullScreenVideo.style.height = 'auto';
        
                let previewPlayCount = 0; 
                fullScreenVideo.onended = () => {
                    previewPlayCount++;
                    if (previewPlayCount < maxPlays) {
                        fullScreenVideo.play(); 
                    }
                };
        
                const closeButton = document.createElement('span');
                closeButton.className = 'close-modal';
                closeButton.textContent = '×';
                closeButton.onclick = () => modal.remove();
        
                modal.appendChild(fullScreenVideo);
                modal.appendChild(closeButton);
        
                document.body.appendChild(modal);
            };
        
            previewElement.appendChild(video);
            previewElement.appendChild(playButton);
        } else if (file.type.startsWith('audio/')) {
            const audio = document.createElement('audio');
            audio.src = URL.createObjectURL(file);
            audio.controls = true;
            previewElement.appendChild(audio);
        } else {
            // 为其他类型文件显示文件名和图标
            const fileIcon = document.createElement('div');
            fileIcon.className = 'file-icon';
            fileIcon.innerHTML = this.getFileIcon(file.type);
            
            const fileInfo = document.createElement('div');
            fileInfo.className = 'file-info';
            fileInfo.innerHTML = `
                <div class="file-name" title="${file.name}">${this.truncateFileName(file.name, 20)}</div>
                <div class="file-size">${this.formatFileSize(file.size)}</div>
            `;
            
            previewElement.appendChild(fileIcon);
            previewElement.appendChild(fileInfo);
        }
    
        // 添加删除按钮
        const removeButton = document.createElement('span');
        removeButton.className = 'remove-attachment';
        removeButton.textContent = '×';
        removeButton.onclick = (e) => {
            e.stopPropagation();
            this.removeAttachment(file);
        };
        previewElement.appendChild(removeButton);
    
        container.appendChild(previewElement);

        // 释放 URL 对象
        // setTimeout(() => {
        //     if (file.type.startsWith('image/') || file.type.startsWith('video/') || file.type.startsWith('audio/')) {
        //         URL.revokeObjectURL(previewElement.querySelector('img, video, audio').src);
        //     }
        // }, 1000);
    },

    // 获取文件类型对应的图标
    getFileIcon: function(fileType) {
        const iconMap = {
            'application/pdf': `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M14 2H6C4.89543 2 4 2.89543 4 4V20C4 21.1046 4.89543 22 6 22H18C19.1046 22 20 21.1046 20 20V8L14 2Z" stroke="#FF0000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                <path d="M14 2V8H20" stroke="#FF0000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                <path d="M12 18V12" stroke="#FF0000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                <path d="M8 15H16" stroke="#FF0000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>`,
            'application/msword': `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M14 2H6C4.89543 2 4 2.89543 4 4V20C4 21.1046 4.89543 22 6 22H18C19.1046 22 20 21.1046 20 20V8L14 2Z" stroke="#2196F3" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                <path d="M14 2V8H20" stroke="#2196F3" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                <path d="M16 13H8" stroke="#2196F3" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                <path d="M16 17H8" stroke="#2196F3" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                <path d="M10 9H8" stroke="#2196F3" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>`,
            'default': `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M14 2H6C4.89543 2 4 2.89543 4 4V20C4 21.1046 4.89543 22 6 22H18C19.1046 22 20 21.1046 20 20V8L14 2Z" stroke="#757575" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                <path d="M14 2V8H20" stroke="#757575" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>`
        };

        // 根据文件类型返回对应的图标，如果没有对应的图标则返回默认图标
        return iconMap[fileType] || iconMap['default'];
    },

    // 格式化文件大小
    formatFileSize: function(bytes) {
        if (bytes === 0) return '0 B';
        const k = 1024;
        const sizes = ['B', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    },

    // 截断文件名
    truncateFileName: function(name, maxLength) {
        if (name.length <= maxLength) return name;
        const extension = name.split('.').pop();
        const nameWithoutExt = name.slice(0, -(extension.length + 1));
        return nameWithoutExt.slice(0, maxLength - extension.length - 3) + '...' + extension;
    },

    // 更新已选择的文件类型提示
    updateFileTypeDisplay: function() {
        const fileInput = document.getElementById('attachmentInput');
        const files = Array.from(fileInput.files);
        if (files.length > 0) {
            const fileTypes = [...new Set(files.map(file => file.type.split('/')[0]))];
            const fileTypeDisplay = `已选择 ${files.length} 个${fileTypes.join('/')}文件`;
            this.showToast(fileTypeDisplay);
        }
    },

    removeAttachment: function(fileToRemove) {
        const input = document.getElementById('attachmentInput');
        const dt = new DataTransfer();
        const { files } = input;
    
        for (let i = 0; i < files.length; i++) {
            const file = files[i];
            if (file !== fileToRemove) {
                dt.items.add(file);
            }
        }
    
        input.files = dt.files;
        this.updateAttachmentPreview();
        
        // 如果没有文件了，重置预览区域
        if (dt.files.length === 0) {
            document.getElementById('attachmentPreview').innerHTML = '';
        }
        
        // 更新文件计数提示
        WA_JS_Panel.showToast(`已移除文件，剩余 ${dt.files.length} 个文件`);
    },

    updateAttachmentPreview: function() {
        const previewContainer = document.getElementById('attachmentPreview');
        const files = document.getElementById('attachmentInput').files;
    
        // 清空当前预览
        previewContainer.innerHTML = '';
        
        // 为每个文件创建预览
        for (let i = 0; i < files.length; i++) {
            this.addFilePreview(files[i], previewContainer);
        }
        
        // 自动更新单选按钮
        if (files.length > 0) {
            const fileTypes = new Set(Array.from(files).map(file => file.type.split('/')[0]));
            if (fileTypes.size === 1) {
                const fileType = Array.from(fileTypes)[0];
                const radioValue = fileType === 'image' || fileType === 'video' || fileType === 'audio' ? 
                    fileType : 'file';
                document.querySelector(`input[value="${radioValue}"]`).checked = true;
            } else {
                document.querySelector('input[value="file"]').checked = true;
            }
        }

        // 重置已选择的联系人
        const selectedContactsDiv = document.getElementById('selectedContacts');
        if (selectedContactsDiv) {
            selectedContactsDiv.innerHTML = '<div class="selected-contacts-grid"></div>'; // 清空内容并保留网格布局
        }        
        
        this.updateAttachmentOptions();
    },

    zoomImage: async function(src) {
        const overlay = document.getElementById('zoomOverlay');
        const image = document.getElementById('zoomImage');
        if (!overlay || !image) {
            console.error('Zoom overlay or image element not found');
            return;
        }
    
        // Check if the src is a blob URL
        if (src.startsWith('blob:')) {
            try {
                const file = await fetch(src).then(response => response.blob());
                const imageUrl = URL.createObjectURL(file);
                image.src = imageUrl;
            } catch (error) {
                console.error('Error fetching image from blob URL:', error);
                return;
            }
        } else {
            image.src = src;
        }
    
        overlay.style.display = 'flex';
    },

    handleFilePaste: function(e) {
        const items = e.clipboardData.items;
        const input = document.getElementById('attachmentInput');
        const dt = new DataTransfer();
    
        // Add existing files
        for (let i = 0; i < input.files.length; i++) {
            dt.items.add(input.files[i]);
        }
    
        // Add new pasted files
        for (let i = 0; i < items.length; i++) {
            const item = items[i];
            if (item.kind === 'file') {
                const file = item.getAsFile();
                if (file) {
                    // 检查是否已存在相同的文件
                    const isDuplicate = Array.from(dt.files).some(existingFile => 
                        existingFile.name === file.name && 
                        existingFile.size === file.size && 
                        existingFile.type === file.type
                    );

                    if (!isDuplicate) {
                        // 根据文件类型设置对应的单选按钮
                        const fileType = file.type.split('/')[0];
                        if (fileType === 'image' || fileType === 'video' || fileType === 'audio' || 
                            file.type === 'application/pdf' || 
                            file.type.includes('document') || 
                            file.type.includes('spreadsheet') ||
                            file.type.includes('text')) {

                            // 根据文件类型自动选择对应的单选按钮
                            switch(fileType) {
                                case 'image':
                                    document.querySelector('input[value="image"]').checked = true;
                                    break;
                                case 'video':
                                    document.querySelector('input[value="video"]').checked = true;
                                    break;
                                case 'audio':
                                    document.querySelector('input[value="audio"]').checked = true;
                                    break;
                                default:
                                    document.querySelector('input[value="file"]').checked = true;
                                    break;
                            }
                            dt.items.add(file);
                            console.log(`Added ${file.type} file from clipboard: ${file.name}`);
                        }
                    }
                }
            }
        }
    
        input.files = dt.files;
        this.updateAttachmentPreview();
        this.updateAttachmentOptions();
        
        // 显示添加成功的提示
        if (dt.files.length > input.files.length) {
            WA_JS_Panel.showToast(`成功添加 ${dt.files.length - input.files.length} 个文件`);
        }
    },

    handleDragOver: function(e) {
        e.preventDefault();
        e.stopPropagation();
        e.dataTransfer.dropEffect = 'copy';
        e.currentTarget.classList.add('drag-over');
    },

    handleDragEnter: function(e) {
        e.preventDefault();
        e.stopPropagation();
        e.currentTarget.classList.add('drag-over');
    },

    handleDragLeave: function(e) {
        e.preventDefault();
        e.stopPropagation();
        if (e.currentTarget.contains(e.relatedTarget)) {
            return;
        }
        e.currentTarget.classList.remove('drag-over');
    },

    handleDrop: function(e) {
        e.preventDefault();
        e.stopPropagation();
        e.currentTarget.classList.remove('drag-over');

        const input = document.getElementById('attachmentInput');
        const dt = new DataTransfer();

        // 保留现有文件
        for (let i = 0; i < input.files.length; i++) {
            dt.items.add(input.files[i]);
        }

        // 处理拖放的文件
        const files = e.dataTransfer.files;
        for (let i = 0; i < files.length; i++) {
            const file = files[i];
            const fileType = file.type.split('/')[0];
            
            // 检查是否为重复文件
            const isDuplicate = Array.from(dt.files).some(existingFile => 
                existingFile.name === file.name && 
                existingFile.size === file.size && 
                existingFile.type === file.type
            );

            if (!isDuplicate) {
                dt.items.add(file);
                // 根据文件类型自动设置单选按钮
                if (fileType === 'image' || fileType === 'video' || fileType === 'audio') {
                    document.querySelector(`input[value="${fileType}"]`).checked = true;
                } else {
                    document.querySelector('input[value="file"]').checked = true;
                }
            }
        }

        input.files = dt.files;
        this.updateAttachmentPreview();
        this.updateAttachmentOptions();
    },

    updateAttachmentOptions: function() {
        const attachmentType = document.querySelector('input[name="attachmentType"]:checked').value;
        document.getElementById('isViewOnce').parentElement.style.display = 
            attachmentType === 'image' ? 'inline' : 'none';
        document.getElementById('useCaption').parentElement.style.display = 
            ['image', 'video'].includes(attachmentType) ? 'inline' : 'none'; 
        document.getElementById('isPtt').parentElement.style.display = 
            attachmentType === 'audio' ? 'inline' : 'none';
        document.getElementById('isPtv').parentElement.style.display = 
            attachmentType === 'video' ? 'inline' : 'none';
        document.getElementById('isGif').parentElement.style.display = 
            attachmentType === 'video' ? 'inline' : 'none';
        document.getElementById('isSticker').parentElement.style.display = 
            attachmentType === 'image' ? 'inline' : 'none';
     },

    addCommonContactToSelected: function(contactElement) {
        const name = contactElement.querySelector('.contact-name').textContent;
        const id = contactElement.dataset.contactId;
        if (name && id) {
            this.addSelectedContact(id, name);
            // 清空输入框
            document.getElementById('contactId').value = '';
            document.getElementById('contactName').value = '';
        } else {
            console.error('无法添加联系人：名称或ID缺失');
        }
    },

    editCommonContact: async function(contactElement) {
        // 获取当前名片的数据
        const currentName = contactElement.querySelector('.contact-name').textContent;
        const currentContacts = JSON.parse(contactElement.dataset.contacts || '[]');
        
        const modalOverlay = document.createElement('div');
        modalOverlay.className = 'modal-overlay';
        
        const modalContent = document.createElement('div');
        modalContent.className = 'modal-content';
        modalContent.innerHTML = `
            <h3>编辑名片组</h3>
            <div class="input-row">
                <input type="text" id="cardGroupName" value="${currentName}" class="contact-input" placeholder="名片组名称">
            </div>
            <div class="contacts-section">
                <div id="existingContacts"></div>
                <div class="add-contact-row">
                    <input type="text" id="newContactId" placeholder="联系人ID" class="contact-input">
                    <input type="text" id="newContactName" placeholder="联系人名字" class="contact-input">
                    <button id="addNewContact" class="add-btn">添加</button>
                </div>
            </div>
            <div class="modal-buttons">
                <button id="saveChanges" class="primary-button">保存</button>
                <button id="cancelEdit" class="secondary-button">取消</button>
            </div>
        `;
        
        modalOverlay.appendChild(modalContent);
        document.body.appendChild(modalOverlay);
    
        // 显示现有联系人列表
        const contacts = [...currentContacts];
        const existingContactsDiv = modalContent.querySelector('#existingContacts');
    
        const updateContactsList = () => {
            existingContactsDiv.innerHTML = contacts.map((contact, index) => `
                <div class="contact-item">
                    <span class="contact-name">${contact.name}</span>
                    <span class="contact-id">${contact.id}</span>
                    <button class="remove-contact" data-index="${index}">×</button>
                </div>
            `).join('');
        };
    
        updateContactsList();
    
        // 添加新联系人
        document.getElementById('addNewContact').addEventListener('click', () => {
            const idInput = document.getElementById('newContactId');
            const nameInput = document.getElementById('newContactName');
            
            if (idInput.value && nameInput.value) {
                contacts.push({
                    id: ChatFunctions.formatRecipient(idInput.value.trim()),
                    name: nameInput.value.trim()
                });
                idInput.value = '';
                nameInput.value = '';
                updateContactsList();
            }
        });
    
        // 删除联系人
        existingContactsDiv.addEventListener('click', (e) => {
            if (e.target.classList.contains('remove-contact')) {
                const index = parseInt(e.target.dataset.index);
                contacts.splice(index, 1);
                updateContactsList();
            }
        });
    
        // 保存更改
        document.getElementById('saveChanges').addEventListener('click', async () => {
            const newName = document.getElementById('cardGroupName').value.trim();
            if (newName && contacts.length > 0) {
                contactElement.querySelector('.contact-name').textContent = newName;
                contactElement.dataset.contacts = JSON.stringify(contacts);
                
                // 更新联系人列表显示
                const contactList = contactElement.querySelector('.contact-list');
                if (contactList) {
                    contactList.textContent = contacts.map(c => c.name).join(', ');
                }
                
                await ChatFunctions.saveCommonContacts();
                document.body.removeChild(modalOverlay);
                ChatFunctions.showToast('名片组已更新');
            }
        });
    
        // 取消编辑
        document.getElementById('cancelEdit').addEventListener('click', () => {
            document.body.removeChild(modalOverlay);
        });
    },
    
    addContactFromInput: function() {
        const contactId = document.getElementById('contactId').value.trim();
        const contactName = document.getElementById('contactName').value.trim();
    
        if (contactId && contactName) {
            const selectedContactsDiv = document.getElementById('selectedContacts');
            let contactsGrid = selectedContactsDiv.querySelector('.selected-contacts-grid');
            
            // 如果网格不存在,创建它
            if (!contactsGrid) {
                contactsGrid = document.createElement('div');
                contactsGrid.className = 'selected-contacts-grid';
                selectedContactsDiv.appendChild(contactsGrid);
            }
    
            const contactItem = document.createElement('div');
            contactItem.className = 'selected-contact-item';
            contactItem.innerHTML = `
                <span>${contactName} (${this.formatRecipient(contactId)})</span>
                <button class="remove-selected-contact">删除</button>
            `;
            
            contactItem.querySelector('.remove-selected-contact').addEventListener('click', () => {
                contactsGrid.removeChild(contactItem);
            });
    
            contactsGrid.appendChild(contactItem);
    
            // 清空输入框
            document.getElementById('contactId').value = '';
            document.getElementById('contactName').value = '';
    
            WA_JS_Panel.showToast('已添加联系人');
        }
    },

    fillContactInputs: function(contactElement) {
        try {
            // 获取存储在data-contacts中的联系人数据
            const contacts = JSON.parse(contactElement.dataset.contacts || '[]');
            const selectedContactsDiv = document.getElementById('selectedContacts');
            
            // 清空现有选择的联系人,并创建网格布局
            selectedContactsDiv.innerHTML = '<div class="selected-contacts-grid"></div>';
            const contactsGrid = selectedContactsDiv.querySelector('.selected-contacts-grid');
            
            // 添加所有联系人到选择列表
            contacts.forEach(contact => {
                const contactItem = document.createElement('div');
                contactItem.className = 'selected-contact-item';
                contactItem.innerHTML = `
                    <span>${contact.name} (${contact.id})</span>
                    <button class="remove-selected-contact">删除</button>
                `;
                
                contactItem.querySelector('.remove-selected-contact').addEventListener('click', () => {
                    contactsGrid.removeChild(contactItem);
                });
                
                contactsGrid.appendChild(contactItem);
            });
    
            // 清空输入框
            document.getElementById('contactId').value = '';
            document.getElementById('contactName').value = '';
    
            // 显示添加成功提示
            WA_JS_Panel.showToast(`已添加 ${contacts.length} 个联系人`);
        } catch (error) {
            console.error('填充联系人失败:', error);
            WA_JS_Panel.showToast('填充联系人失败');
        }
    },

    getSelectedContacts: function() {
        const selectedContactsGrid = document.querySelector('#selectedContacts .selected-contacts-grid');
        if (!selectedContactsGrid) return []; // 如果没有选中的联系人,返回空数组
    
        return Array.from(selectedContactsGrid.children)
            .map(element => {
                const spanElement = element.querySelector('span');
                if (spanElement) {
                    // 提取联系人信息：名称和 ID
                    const match = spanElement.textContent.match(/(.+)\s\((.+)\)/);
                    if (match) {
                        const [, name, id] = match;
                        return { id: id.trim(), name: name.trim() }; // 去除空格
                    } else {
                        console.warn('无法解析联系人元素:', element);
                    }
                } else {
                    console.warn('联系人元素中没有 span 元素:', element);
                }
                // 如果解析失败,返回 undefined
            })
            .filter(contact => contact); // 过滤掉解析失败的内容
    },
    
    saveCommonContacts: async function() {
        const contacts = Array.from(document.querySelectorAll('.common-card')).map(card => ({
            name: card.querySelector('.contact-name').textContent,
            contacts: JSON.parse(card.dataset.contacts || '[]')
        }));
        this.frequentCards = contacts;
        await this.saveAllData();
    },
    
    loadCommonContacts: async function() {
        const contacts = this.frequentCards;
        contacts.forEach((contact, index) => {
            const contactElement = document.getElementById(`commonContact${index + 1}`);
            if (contactElement) {
                // 更新名片名称
                contactElement.querySelector('.contact-name').textContent = contact.name;
                // 更新联系人列表显示
                contactElement.querySelector('.contact-list').textContent = 
                    contact.contacts.map(c => c.name).join(', ');
                // 保存完整的联系人数据
                contactElement.dataset.contacts = JSON.stringify(contact.contacts || []);
            }
        });
    },


    displayContactsVirtual: function(contacts) {
        const contactList = document.getElementById('contactList');
        const itemHeight = 50; // 每个联系人项的高度
        const containerHeight = contactList.clientHeight;
        const visibleItems = Math.ceil(containerHeight / itemHeight);
        
        // 清空现有内容
        contactList.innerHTML = '';
        
        // 创建容器来保持滚动高度
        const heightContainer = document.createElement('div');
        heightContainer.style.height = `${contacts.length * itemHeight}px`;
        heightContainer.style.position = 'relative';
        contactList.appendChild(heightContainer);
    
        // 添加滚动事件处理
        let lastScrollPosition = 0;
        let renderTimeout;
    
        const renderVisibleItems = () => {
            const scrollTop = contactList.scrollTop;
            const startIndex = Math.floor(scrollTop / itemHeight);
            const endIndex = Math.min(startIndex + visibleItems + 2, contacts.length);
            
            // 清空现有项
            while (heightContainer.firstChild) {
                heightContainer.removeChild(heightContainer.firstChild);
            }
    
            // 只渲染可见区域的联系人
            for (let i = startIndex; i < endIndex; i++) {
                const contact = contacts[i];
                const contactItem = document.createElement('div');
                contactItem.className = 'contact-item';
                contactItem.style.position = 'absolute';
                contactItem.style.top = `${i * itemHeight}px`;
                contactItem.style.width = '100%';
                contactItem.style.height = `${itemHeight}px`;
                
                contactItem.innerHTML = `
                    <span class="contact-name">${contact.displayName}</span>
                    <span class="contact-id">${contact.id}</span>
                `;
                contactItem.dataset.id = contact.id;
                contactItem.dataset.name = contact.displayName;
                
                heightContainer.appendChild(contactItem);
            }
    
            lastScrollPosition = scrollTop;
        };
    
        // 优化的滚动处理
        contactList.addEventListener('scroll', () => {
            if (renderTimeout) {
                cancelAnimationFrame(renderTimeout);
            }
            renderTimeout = requestAnimationFrame(renderVisibleItems);
        });
    
        // 初始渲染
        renderVisibleItems();
    
        // 显示结果数量
        const resultCount = document.createElement('div');
        resultCount.className = 'search-result-count';
        resultCount.style.position = 'sticky';
        resultCount.style.top = '0';
        resultCount.style.background = '#fff';
        resultCount.style.padding = '5px';
        resultCount.style.borderBottom = '1px solid #eee';
        resultCount.textContent = `找到 ${contacts.length} 个联系人`;
        contactList.insertBefore(resultCount, heightContainer);
    },
    
    // 优化联系人加载模态框的样式
    showContactModal: function() {
        document.getElementById('contactModal').style.display = "block";
        
        // 更新样式以支持虚拟滚动
        const contactList = document.getElementById('contactList');
        contactList.style.height = '400px'; // 固定高度
        contactList.style.overflowY = 'auto';
        contactList.style.position = 'relative';
        
        if (!this.contacts || 
            (Date.now() - this.lastContactsUpdateTime) >= this.contactsUpdateInterval) {
            contactList.innerHTML = '<div style="text-align: center; padding: 10px;">正在加载联系人...</div>';
            this.updateContactList();
        } else {
            this.displayContactsVirtual(this.contacts);
        }
    },
    
    getPreferredContactId: function(contact) {
        if (!contact || !contact.id) return null;
    
        // 如果 id 是对象（包含 _serialized）
        if (typeof contact.id === 'object' && contact.id._serialized) {
            return contact.id._serialized;
        }
    
        // 如果 id 是数组
        if (Array.isArray(contact.id)) {
            const cUsId = contact.id.find(id => typeof id === 'string' && id.endsWith('@c.us'));
            return cUsId || contact.id[0]; // 如果没有 @c.us，返回第一个 ID
        }
    
        // 如果 id 是字符串
        if (typeof contact.id === 'string') {
            return contact.id;
        }
    
        return null; // 如果没有有效的 ID
    },

    contacts: null, 
    contactsSearchIndex: null,
    lastContactsUpdateTime: 0,
    contactsUpdateInterval: 30 * 60 * 1000, // 30分钟更新一次

    updateContactList: async function() {
        try {
            const now = Date.now();
            // 如果有缓存且未超过更新间隔，直接使用缓存
            if (this.contacts && (now - this.lastContactsUpdateTime) < this.contactsUpdateInterval) {
                this.displayContacts(this.contacts);
                return;
            }
    
            const contactList = document.getElementById('contactList');
            contactList.innerHTML = '<div style="text-align: center; padding: 10px;">正在加载联系人...</div>';
    
            const allContacts = await WPP.contact.list();
            const contactMap = new Map();
        
            // 使用 requestIdleCallback 在空闲时间处理数据
            const processContacts = () => {
                allContacts.forEach(contact => {
                    const id = this.getPreferredContactId(contact);
                    if (id) {
                        const name = contact.name || contact.pushname || contact.shortName || 
                                    contact.formattedName || this.formatPhoneNumber(id);
                        contactMap.set(id, { ...contact, id: id, displayName: name });
                    }
                });
    
                this.contacts = Array.from(contactMap.values());
                this.lastContactsUpdateTime = now;
                this.displayContacts(this.contacts);
            };
    
            if (window.requestIdleCallback) {
                requestIdleCallback(processContacts);
            } else {
                setTimeout(processContacts, 0);
            }
        } catch (error) {
            console.error('Failed to update contact list:', error);
            const contactList = document.getElementById('contactList');
            contactList.innerHTML = '<div style="text-align: center; padding: 10px; color: red;">加载联系人失败</div>';
        }
    },

    displayContacts: function(contacts) {
        const contactList = document.getElementById('contactList');
        contactList.innerHTML = '';
        
        // 使用文档片段提高性能
        const fragment = document.createDocumentFragment();
        contacts.forEach((contact) => {
            const contactItem = document.createElement('div');
            contactItem.className = 'contact-item';
            contactItem.innerHTML = `
                <span class="contact-name">${contact.displayName}</span>
                <span class="contact-id">${contact.id}</span>
            `;
            contactItem.dataset.id = contact.id;
            contactItem.dataset.name = contact.displayName;
            fragment.appendChild(contactItem);
        });
        
        contactList.appendChild(fragment);
    },

    formatPhoneNumber: function(phoneNumber) {
        // 从 ID 中提取电话号码
        const number = phoneNumber.split('@')[0];
        // 简单的格式化，可以根据需要调整
        return number.replace(/(\d{2})(\d{4})(\d{4})/, '$1 $2 $3');
    },    

    searchContacts: function(searchTerm) {
        if (!this.contacts) return;
        
        if (this.searchTimeout) {
            clearTimeout(this.searchTimeout);
        }
    
        // 初始化搜索索引
        if (!this.contactsSearchIndex) {
            this.contactsSearchIndex = this.contacts.map((contact, index) => ({
                index,
                searchText: (contact.displayName + ' ' + contact.id).toLowerCase()
            }));
        }
    
        this.searchTimeout = setTimeout(() => {
            const lowercaseSearch = searchTerm.toLowerCase();
            const contactList = document.getElementById('contactList');
            
            // 如果搜索词为空，显示所有联系人
            if (!lowercaseSearch) {
                this.displayContactsVirtual(this.contacts);
                return;
            }
    
            // 使用索引进行搜索
            const matchedContacts = this.contactsSearchIndex
                .filter(item => item.searchText.includes(lowercaseSearch))
                .map(item => this.contacts[item.index]);
    
            this.displayContactsVirtual(matchedContacts);
        }, 100);
    },
    
    selectContact: function(id, name) {
        document.getElementById('contactId').value = id;
        document.getElementById('contactName').value = name;
    },

    showToast: function(message, duration = 6000) {
        WA_JS_Panel.showToast(message, duration);
    },

    sendTextMessage: async function(recipient, message, options) {
        // 如果需要加粗文本
        if (document.getElementById('boldText').checked) {
            message = this.boldText(message);
        } 

        // 生成自定义 messageId（如果 options 中没有提供）
        if (!options || !options.messageId) {
            try {
                const customMessageId = await this.generateCustomMessageId(recipient);
                if (customMessageId) {
                    options = options || {};
                    options.messageId = customMessageId;
                }
            } catch (error) {
                console.warn('生成自定义 messageId 失败，使用默认方式:', error);
            }
        }

        try {
            if (options.skipInitialDelay) {
                return await WPP.chat.sendTextMessage(recipient, message, {
                    ...options,
                    delay: 0,
                    linkPreview: WA_JS_Panel.linkPreviewEnabled
                });
            } else {
                return await WPP.chat.sendTextMessage(recipient, message, {
                    ...options,
                    linkPreview: WA_JS_Panel.linkPreviewEnabled
                });
            }
        } catch (error) {
            if (error.message?.includes('Chat not found')) {
                console.log(`尝试为 ${recipient} 创建聊天...`);
                options.createChat = true;
                if (options.skipInitialDelay) {
                    return await WPP.chat.sendTextMessage(recipient, message, {
                        ...options,
                        delay: 0,
                        linkPreview: WA_JS_Panel.linkPreviewEnabled
                    });
                } else {
                    return await WPP.chat.sendTextMessage(recipient, message, {
                        ...options,
                        linkPreview: WA_JS_Panel.linkPreviewEnabled
                    });
                }
            }
            throw error;
        }
    },
    
    sendFileMessage: async function(recipient, file, options) {
        // 如果文本需要加粗且启用了图文一起功能，确保caption也会被加粗
        if (options.useCaption && options.caption && document.getElementById('boldText').checked) {
            options.caption = this.boldText(options.caption);
        }

        // 生成自定义 messageId（如果 options 中没有提供）
        if (!options || !options.messageId) {
            try {
                const customMessageId = await this.generateCustomMessageId(recipient);
                if (customMessageId) {
                    options = options || {};
                    options.messageId = customMessageId;
                }
            } catch (error) {
                console.warn('生成自定义 messageId 失败，使用默认方式:', error);
            }
        }

        if (options.skipInitialDelay) {
            // 如果已经等待过初始延迟，直接发送文件，不再等待
            return await WPP.chat.sendFileMessage(recipient, file, {
                ...options,
                delay: 0  // 关键是这里，将延迟设置为0
            });
        } else {
            return await WPP.chat.sendFileMessage(recipient, file, options);
        }
    },


    sendContactCards: async function(recipient) {
        const contacts = this.getSelectedContacts();
        
        if (contacts.length === 0) {
            this.showToast('请选择至少一个联系人');
            return false;
        }
    
        try {
            await WPP.chat.sendVCardContactMessage(
                recipient,
                contacts.length === 1 ? {
                    id: contacts[0].id,
                    name: contacts[0].name
                } : contacts.map(c => ({
                    id: c.id,
                    name: c.name
                }))
            );
    
            this.showToast(`已发送 ${contacts.length} 个联系人名片`);
            return true;
        } catch (error) {
            console.error('发送名片失败:', error);
            this.showToast('发送失败，请重试');
            return false;
        }
    },
 

    // 延迟发送的倒计时函数
    showCountdown: async function(element, seconds, recipients) {
        const sendProgressElement = document.getElementById('sendProgress');
        const countdownWrapper = sendProgressElement.querySelector('.countdown-progress-bar-wrapper');
        const countdownBar = sendProgressElement.querySelector('.countdown-progress-bar');
        const countdownText = sendProgressElement.querySelector('.countdown-progress-text');
        if (countdownWrapper && countdownBar && countdownText) {
            countdownWrapper.style.display = 'block';
            countdownBar.style.transform = 'scaleX(1)';
            countdownBar.style.transformOrigin = 'left';
            countdownBar.style.transition = 'transform 0.2s linear';
            countdownText.textContent = `${seconds}秒`;
        }
        const endTime = Date.now() + (seconds * 1000);
        let lastUpdateTime = Date.now();
        
        return new Promise((resolve) => {
            // 使用更短的检查间隔
            const timer = setInterval(() => {
                if (this.isCancelled) {
                    clearInterval(timer);
                    if (countdownWrapper) countdownWrapper.style.display = 'none';
                    // 立即停止所有"输入中"状态
                    recipients.forEach(async (recipient) => {
                        try {
                            await WPP.chat.markIsPaused(recipient);
                        } catch (error) {
                            console.warn(`无法停止接收者 ${recipient} 的输入状态:`, error);
                        }
                    });
                    resolve();
                    return;
                }
    
                const now = Date.now();
                const remaining = Math.max(0, Math.ceil((endTime - now) / 1000));
                
                // 进度条右到左动画
                if (countdownBar) {
                    const percent = Math.max(0, (endTime - now) / (seconds * 1000));
                    countdownBar.style.transform = `scaleX(${percent})`;
                }
                if (countdownText) {
                    countdownText.textContent = remaining > 0 ? `${remaining}秒` : '';
                }
                
                if (now - lastUpdateTime >= 1000) {
                    const message = `准备发送第一条消息...\n剩余时间：${remaining}秒`;
                    element.textContent = message;
                    
                    if (!this.isCancelled) {
                        recipients.forEach(async (recipient) => {
                            try {
                                await WPP.chat.markIsComposing(recipient);
                            } catch (error) {
                                console.error(`Error marking composing for ${recipient}:`, error);
                            }
                        });
                    }
                    
                    WA_JS_Panel.showToast(message, 1500);
                    lastUpdateTime = now;
                }
    
                if (now >= endTime) {
                    clearInterval(timer);
                    if (countdownWrapper) countdownWrapper.style.display = 'none';
                    if (!this.isCancelled) {
                        element.textContent = '准备就绪';
                        WA_JS_Panel.showToast('开始发送消息');
                        
                        recipients.forEach(async (recipient) => {
                            try {
                                await WPP.chat.markIsPaused(recipient);
                            } catch (error) {
                                console.error(`Error marking paused for ${recipient}:`, error);
                            }
                        });
                    }
                    resolve();
                }
            }, 50); // 缩短检查间隔到50ms
    
            this.currentTimer = timer;
        });
    },


    validateAndPrepareMessage: function(recipients, message, attachmentType, attachmentInput) {
        if (recipients.length === 0) {
            this.showToast('请输入接收者ID');
            return false;
        }

        if (attachmentType !== 'contact' && !message && attachmentInput.files.length === 0) {
            this.showToast('请输入消息内容或选择文件');
            return false;
        }

        if (attachmentType === 'contact') {
            const selectedContacts = this.getSelectedContacts();
            if (selectedContacts.length === 0) {
                this.showToast('请选择要发送的联系人名片');
                return false;
            }
        }

        return true;
    },

    handleInitialDelay: async function(messageDelay, recipients, sendProgressText) {
        if (messageDelay > 5000) {
            await this.showCountdown(sendProgressText, Math.floor(messageDelay / 1000), recipients);
            if (this.isCancelled) {
                return true;
            }
            return true;
        }
        return false;
    },

    processSingleMessage: async function(recipient, message, options) {
        const {
            attachmentType,
            fileBlobs,
            attachmentOptions,
            shouldSkipInitialDelay,
            messageDelay,
            isRaidMode,
            quotedMessages
        } = options;

        if (isRaidMode) {
            // Raid 模式直接发送不等待结果
            if (fileBlobs.length > 0) {
                for (const file of fileBlobs) {
                    if (this.isCancelled) break;
                    this.sendFileMessage(recipient, file, {
                        type: attachmentType,
                        caption: attachmentOptions.useCaption ? message : undefined,
                        skipInitialDelay: shouldSkipInitialDelay
                    }).catch(error => console.error(`Raid mode file send failed:`, error));
                }
            }
            
            // 只有当没有附件或者不使用文字说明时，才发送单独的文字消息
            if (message && (fileBlobs.length === 0 || !attachmentOptions.useCaption)) {
                this.sendTextMessage(recipient, message, {
                    skipInitialDelay: shouldSkipInitialDelay
                }).catch(error => console.error(`Raid mode text send failed:`, error));
            }
            return true;
        }

        let success = false;
        if (attachmentType === 'contact') {
            success = await this.sendContactCards(recipient);
        } else {
            if (fileBlobs.length > 0) {
                for (const file of fileBlobs) {
                    if (this.isCancelled) break;
                    try {
                        await this.sendFileWithRetry(recipient, file, {
                            type: attachmentOptions.isSticker ? 'sticker' : attachmentType,
                            ...attachmentOptions,
                            caption: attachmentOptions.useCaption ? message : undefined,
                            skipInitialDelay: shouldSkipInitialDelay,
                            mentionedList: recipient.endsWith('@g.us') && this.mentionedLists ? 
                                this.mentionedLists[recipient] : undefined,
                            quotedMsg: quotedMessages[recipient]
                        });
                        success = true;
                    } catch (error) {
                        if (error.message === 'cancelled') throw error;
                        console.error('File send failed:', error);
                    }
                }
            }

            if (message && (!attachmentOptions.useCaption || !success)) {
                await this.sendTextWithRetry(recipient, message, {
                    delay: shouldSkipInitialDelay ? 0 : messageDelay,
                    skipInitialDelay: shouldSkipInitialDelay,
                    mentionedList: recipient.endsWith('@g.us') && this.mentionedLists ? 
                        this.mentionedLists[recipient] : undefined,
                    quotedMsg: quotedMessages[recipient]
                });
                success = true;
            }
        }
        return success;
    },

    sendMessage: async function() {
        const isRaidMode = document.getElementById('raidMode')?.checked;
        const raidCount = isRaidMode ? parseInt(document.getElementById('raidCount').value) || 100 : 1;

        const sendProgressElement = document.getElementById('sendProgress');
        const sendProgressBar = sendProgressElement.querySelector('.send-progress-bar');
        const sendProgressText = sendProgressElement.querySelector('.send-progress-text');
        const sendMessageButton = document.getElementById('sendMessage');
        const cancelSendButton = document.getElementById('cancelSend');
        const resumeSendButton = document.getElementById('resumeSend');

        if (!sendProgressElement || !sendProgressBar || !sendProgressText || !sendMessageButton || !cancelSendButton || !resumeSendButton) {
            console.error('Required UI elements not found');
            return;
        }

        this.isCancelled = false;
        this.isPaused = false;
        sendMessageButton.style.display = 'none';
        cancelSendButton.style.display = 'inline-block';
        resumeSendButton.style.display = 'none';
        sendProgressElement.style.display = 'block';
        sendProgressBar.style.width = '0%';
        sendProgressText.textContent = '准备发送...';
        sendMessageButton.disabled = true;

        // 开始前重置倒计时UI与定时器，避免继承上一次状态
        const countdownWrapper = sendProgressElement.querySelector('.countdown-progress-bar-wrapper');
        const countdownBar = sendProgressElement.querySelector('.countdown-progress-bar');
        const countdownText = sendProgressElement.querySelector('.countdown-progress-text');
        if (countdownWrapper) countdownWrapper.style.display = 'none';
        if (countdownBar) countdownBar.style.transform = 'scaleX(1)';
        if (countdownText) countdownText.textContent = '';
        if (this.currentTimer) { clearInterval(this.currentTimer); this.currentTimer = null; }
        if (this.currentDelayTimer) { clearTimeout(this.currentDelayTimer); this.currentDelayTimer = null; }
        if (this.currentIntervalId) { clearInterval(this.currentIntervalId); this.currentIntervalId = null; }

        try {
            const messageDelay = parseFloat(document.getElementById('messageDelay').value) * 1000;
            const messageSendDelay = parseFloat(document.getElementById('messageSendDelay').value) * 1000;
            const recipients = this.parseRecipients(document.getElementById('recipientIds').value)
                .map(id => this.formatRecipient(id));
            let message = document.getElementById('messageContent').value;
            message = this.trimEdgeEmptyLines(message);
            // 检测中文字符并弹窗确认
            if (/[\u4e00-\u9fff]/.test(message)) {
                if (!confirm('你输入的文字是中文，是否继续发送？')) {
                    this.resetUI();
                    return;
                }
            }
            const attachmentInput = document.getElementById('attachmentInput');
            const attachmentType = document.querySelector('input[name="attachmentType"]:checked').value;

            // 验证输入
            if (!this.validateAndPrepareMessage(recipients, message, attachmentType, attachmentInput)) {
                this.resetUI();
                return;
            }

            await this.ensureWSConnection();

            let shouldSkipInitialDelay = false;
            if (messageDelay > 5000) {
                await this.showCountdown(sendProgressText, Math.floor(messageDelay / 1000), recipients);
                if (this.isCancelled) {
                    this.resetUI();
                    return;
                }
                shouldSkipInitialDelay = true;
            }

            const attachmentOptions = {
                isViewOnce: document.getElementById('isViewOnce').checked,
                useCaption: document.getElementById('useCaption').checked,
                isPtt: document.getElementById('isPtt').checked,
                isPtv: document.getElementById('isPtv').checked,
                isGif: document.getElementById('isGif').checked,
                isSticker: document.getElementById('isSticker').checked
            };

            const fileBlobs = attachmentType !== 'contact' ? await Promise.all(Array.from(attachmentInput.files).map(async file => {
                const blob = await file.slice(0, file.size, file.type);
                return new File([blob], file.name, { type: file.type });
            })) : [];

            const quotedMessages = {};
            const quoteMessageCheckbox = document.getElementById('quoteMessageCheckbox');
            const isQuoting = quoteMessageCheckbox && quoteMessageCheckbox.checked;
            if (isQuoting && this.selectedMessages && this.selectedMessages.length > 0) {
                for (const selectedMessage of this.selectedMessages) {
                    quotedMessages[selectedMessage.chatId] = selectedMessage.msgId;
                }
            }

            const totalMessages = recipients.length * raidCount;
            let successCount = 0;
            let failedCount = 0;
            let totalSent = 0;
            this.updateSendProgress(0, totalMessages, 0, 0);

            for (let raidIndex = 0; raidIndex < raidCount && !this.isCancelled; raidIndex++) {
                const sendPromises = recipients.map(async (recipient, index) => {
                    if (this.isCancelled) {
                        return;
                    }

                    try {
                        const sendDelay = index * messageSendDelay;
                        if (sendDelay > 0) {
                            await new Promise((resolve, reject) => {
                                const timer = setTimeout(resolve, sendDelay);
                                const cancelCheck = setInterval(() => {
                                    if (this.isCancelled) {
                                        clearTimeout(timer);
                                        clearInterval(cancelCheck);
                                        reject(new Error('cancelled'));
                                    }
                                }, 100);
                            });
                        }

                        if (this.isCancelled) {
                            throw new Error('cancelled');
                        }

                        const success = await this.processSingleMessage(recipient, message, {
                            attachmentType,
                            fileBlobs,
                            attachmentOptions,
                            shouldSkipInitialDelay,
                            messageDelay,
                            isRaidMode,
                            quotedMessages
                        });

                        if (success && !this.isCancelled) {
                            successCount++;
                            await this.addFrequentChat({ id: recipient, name: '' });
                        } else if (!this.isCancelled) {
                            failedCount++;
                        }

                        if (!this.isCancelled) {
                            totalSent++;
                            this.updateSendProgress(successCount, totalMessages, failedCount, totalSent);
                        }

                    } catch (error) {
                        if (error.message === 'cancelled') {
                            console.log(`取消发送到 ${recipient}`);
                            return;
                        }
                        console.error(`Failed to send message to ${recipient}:`, error);
                        if (!this.isCancelled) {
                            failedCount++;
                            totalSent++;
                            this.updateSendProgress(successCount, totalMessages, failedCount, totalSent);
                        }
                    }
                });

                try {
                    await Promise.all(sendPromises);
                } catch (error) {
                    if (error.message !== 'cancelled') {
                        throw error;
                    }
                }
            }

            attachmentInput.value = '';
            this.updateAttachmentPreview();

            if (!this.isCancelled) {
                this.showToast(`发送完成: ${successCount} 成功, ${failedCount} 失败`);
                // 若存在引用，则仅当所有需要引用的ID全部成功时再清理
                try {
                    const quoteMessageCheckbox = document.getElementById('quoteMessageCheckbox');
                    const isQuoting = quoteMessageCheckbox && quoteMessageCheckbox.checked;
                    if (isQuoting && this.selectedMessages && this.selectedMessages.length > 0) {
                        const recipientsSet = new Set(recipients);
                        const quotedTargets = new Set(Object.keys(quotedMessages || {}));
                        // 仅统计需要引用的目标在 recipients 中的交集数量
                        const needed = [...quotedTargets].filter(id => recipientsSet.has(id)).length;
                        if (needed > 0 && successCount >= needed) {
                            this.clearQuoteControl();
                        }
                    }
                } catch (e) {}
            } else {
                const cancelledCount = totalMessages - totalSent;
                this.showToast(`发送已取消: ${successCount} 成功, ${failedCount} 失败, ${cancelledCount} 已取消`);
            }

        } catch (error) {
            console.error('Send message failed:', error);
            this.showToast('发送消息失败，请重试');
        } finally {
            this.resetUI();
            this.cleanup();
        }
    },

    clearQuoteControl: function() {
        const quoteMessageCheckbox = document.getElementById('quoteMessageCheckbox');
        if (quoteMessageCheckbox) {
            quoteMessageCheckbox.checked = false;
        }
        this.selectedMessages = [];
        const selectedMessagesCount = document.getElementById('selectedMessagesCount');
        if (selectedMessagesCount) {
            selectedMessagesCount.textContent = '';
        }
    },

    // 获取更新后的消息状态
    getUpdatedMessageStatus: async function(messageId) {
        try {
            // 转换 messageId 为 @lid 格式
            const lidMessageId = await this.convertMessageIdToLid(messageId);
            // 这里使用 WPP 的方法来获取消息状态，方法名可能需要根据您的 WPP 版本进行调整
            const updatedMsg = await WPP.chat.getMessageById(lidMessageId);
            return updatedMsg;
        } catch (error) {
            console.error('Error getting updated message status:', error);
            return null;
        }
    },

    cancelSend: async function() {
        this.isCancelled = true;
        
        // 清除当前的延迟定时器
        if (this.currentDelayTimer) {
            clearTimeout(this.currentDelayTimer);
            this.currentDelayTimer = null;
        }
        
        // 清除倒计时定时器
        if (this.currentTimer) {
            clearInterval(this.currentTimer);
            this.currentTimer = null;
        }
    
        // 清除当前的延迟循环
        if (this.currentIntervalId) {
            clearInterval(this.currentIntervalId);
            this.currentIntervalId = null;
        }
    
        // 清除其他检查定时器
        if (this.cancelCheckInterval) {
            clearInterval(this.cancelCheckInterval);
            this.cancelCheckInterval = null;
        }

        // 额外重置倒计时UI，避免残留
        const sendProgressElement = document.getElementById('sendProgress');
        if (sendProgressElement) {
            const countdownWrapper = sendProgressElement.querySelector('.countdown-progress-bar-wrapper');
            const countdownBar = sendProgressElement.querySelector('.countdown-progress-bar');
            const countdownText = sendProgressElement.querySelector('.countdown-progress-text');
            if (countdownWrapper) countdownWrapper.style.display = 'none';
            if (countdownBar) countdownBar.style.transform = 'scaleX(1)';
            if (countdownText) countdownText.textContent = '';
        }
        
        // 停止所有接收者的"输入中"状态
        const recipientInput = document.getElementById('recipientIds').value;
        const recipients = this.parseRecipients(recipientInput).map(id => this.formatRecipient(id));
        
        for (const recipient of recipients) {
            try {
                await WPP.chat.markIsPaused(recipient);
            } catch (error) {
                console.warn(`无法停止接收者 ${recipient} 的输入状态:`, error);
            }
        }
        
        // 如果有正在发送的消息，尝试取消发送
        if (this.currentSendPromise) {
            try {
                await this.currentSendPromise;
            } catch (error) {
                console.warn('取消正在发送的消息时出错:', error);
            }
        }
        
        const totalRecipients = this.getTotalRecipients();
        const currentProgress = this.getCurrentProgress();
        const cancelledCount = totalRecipients - currentProgress;
        
        // 更新UI状态
        this.resetUI();
        this.showToast(`取消成功: 已取消发送 ${cancelledCount} 条消息，${currentProgress} 条消息已发送`);
    },

    cleanup: async function() {
        // 清除所有定时器
        if (this.currentDelayTimeout) {
            clearTimeout(this.currentDelayTimeout);
            this.currentDelayTimeout = null;
        }
        if (this.currentAnimationFrame) {
            cancelAnimationFrame(this.currentAnimationFrame);
            this.currentAnimationFrame = null;
        }
        
        // 重置状态
        this.isCancelled = false;
        this.isPaused = false;
        const recipientInput = document.getElementById('recipientIds').value;
        const recipients = this.parseRecipients(recipientInput).map(id => this.formatRecipient(id));
        // 清除输入状态
        for (const recipient of recipients) {
            try {
                await WPP.chat.markIsPaused(recipient);
            } catch (error) {
                console.warn(`无法停止接收者 ${recipient} 的输入状态:`, error);
            }
        }
    },

    resumeSend: function() {
        this.isPaused = false;
        document.getElementById('resumeSend').style.display = 'none';
        document.getElementById('cancelSend').style.display = 'inline-block';
        this.showToast('继续发送消息');
    },
    
    getTotalRecipients: function() {
        const recipientInput = document.getElementById('recipientIds').value;
        return this.parseRecipients(recipientInput).length;
    },
    
    getCurrentProgress: function() {
        const progressText = document.getElementById('sendProgress').textContent;
        const match = progressText.match(/发送: (\d+)\/(\d+)/);
        return match ? parseInt(match[1]) : 0;
    },

    resetUI: function() {
        const sendProgressElement = document.getElementById('sendProgress');
        const sendProgressBar = sendProgressElement.querySelector('.send-progress-bar');
        const sendProgressText = sendProgressElement.querySelector('.send-progress-text');
        const sendMessageButton = document.getElementById('sendMessage');
        const cancelSendButton = document.getElementById('cancelSend');
        const resumeSendButton = document.getElementById('resumeSend');
    
        if (!sendProgressElement || !sendProgressBar || !sendProgressText || !sendMessageButton || !cancelSendButton || !resumeSendButton) {
            console.error('One or more required elements not found in resetUI');
            return;
        }
        // 统一清理倒计时UI与定时器
        const countdownWrapper = sendProgressElement.querySelector('.countdown-progress-bar-wrapper');
        const countdownBar = sendProgressElement.querySelector('.countdown-progress-bar');
        const countdownText = sendProgressElement.querySelector('.countdown-progress-text');
        if (countdownWrapper) countdownWrapper.style.display = 'none';
        if (countdownBar) countdownBar.style.transform = 'scaleX(1)';
        if (countdownText) countdownText.textContent = '';
        if (this.currentTimer) { clearInterval(this.currentTimer); this.currentTimer = null; }
        if (this.currentDelayTimer) { clearTimeout(this.currentDelayTimer); this.currentDelayTimer = null; }
        if (this.currentIntervalId) { clearInterval(this.currentIntervalId); this.currentIntervalId = null; }
    
        sendMessageButton.style.display = 'inline-block';
        sendMessageButton.disabled = false;
        sendMessageButton.textContent = '发送消息';
        cancelSendButton.style.display = 'none';
        resumeSendButton.style.display = 'none';
        sendProgressBar.style.width = '0%';
        sendProgressText.textContent = '准备就绪';
        this.clearQuoteControl();
    },

    delay: function(ms) {
        return new Promise(resolve => {
            this.currentDelayTimeout = setTimeout(resolve, ms);
        });
    },

    currentDelayTimeout: null,
    isCancelled: false,
    isPaused: false,
    currentDelayPromise: null,
    currentIntervalId: null,
    currentDelayTimer: null,

    /* ===== 自动延迟计算：核心逻辑 ===== */
    isAutoDelayEnabled: false,

    handleAutoDelayStateChange: function(enabled) {
        this.isAutoDelayEnabled = enabled;
        const messageContent = document.getElementById('messageContent');
        if (!messageContent) return;
        const boundUpdate = this.updateAutoCalculatedDelay.bind(this);
        const messageDelayInput = document.getElementById('messageDelay');
        if (enabled) {
            if (messageDelayInput) {
                messageDelayInput.disabled = true;
                messageDelayInput.readOnly = true;
                messageDelayInput.classList.add('disabled-input');
            }
            messageContent.addEventListener('input', boundUpdate);
            this.updateAutoCalculatedDelay();
        } else {
            messageContent.removeEventListener('input', boundUpdate);
            if (messageDelayInput) {
                messageDelayInput.disabled = false;
                messageDelayInput.readOnly = false;
                messageDelayInput.classList.remove('disabled-input');
            }
        }
    },

    updateAutoCalculatedDelay: function() {
        if (!this.isAutoDelayEnabled) return;
        const messageContent = document.getElementById('messageContent');
        const messageDelayInput = document.getElementById('messageDelay');
        if (messageContent && messageDelayInput) {
            const delayMs = this.calculateTypingDelay(messageContent.value);
            messageDelayInput.value = (delayMs / 1000).toFixed(1);
        }
    },

    calculateTypingDelay: function(text) {
        const len = text.length;
        if (len === 0) return 0;
        const wpm = WA_JS_Panel.autoDelayConfig?.speed || 60;                // 提升打字速度
        const charsPerWord = 5;        // 每个单词 5 个字符
        const msPerChar = 60000 / (wpm * charsPerWord); // 240ms/字符
        let delay = len * msPerChar;

        const wordCount = (text.match(/\\s+/g) || []).length + 1;
        const sentenceCount = (text.match(/[.!?]+/g) || []).length + 1;
        let mult = 1;
        if (len <= 10 && wordCount <= 2) mult = 0.6;
        else if (len > 50 && sentenceCount > 2) mult = 1.3;
        else if (len > 100) mult = 1.5;
        delay *= mult;

        // 进一步加速整体延迟
        delay *= 0.7; // 额外加速 30%

        const randomFactor = 0.8 + Math.random() * 0.4;
        delay *= randomFactor;

        delay = Math.max(500, Math.min(1800000, delay)); // 0.5s – 30min
        return Math.round(delay);
    },
    /* ===== 自动延迟计算结束 ===== */
    
    ensureWSConnection: async function() {
        try {
            const isConnected = await WPP.conn.isAuthenticated();
            if (!isConnected) {
                console.log('WebSocket连接已断开,尝试重新连接...');
                await WPP.conn.connect();
                await this.delay(1000); // 给连接一个短暂的建立时间
                return true;
            }
            return true;
        } catch (error) {
            console.warn('检查WebSocket连接状态时出错:', error);
            return false;
        }
    },
    
    sendTextWithRetry: async function(recipient, message, options, maxRetries = 3) {
        for (let i = 0; i < maxRetries; i++) {
            try {
                const result = await this.sendTextMessage(recipient, message, options);
                return result;
            } catch (error) {
                if (i === maxRetries - 1) throw error;
                await new Promise(resolve => setTimeout(resolve, 1000 * (i + 1)));
            }
        }
    },
    
    sendFileWithRetry: async function(recipient, file, options, maxRetries = 3) {
        for (let i = 0; i < maxRetries; i++) {
            try {
                const result = await this.sendFileMessage(recipient, file, options);
                // 若为贴纸，发送成功后自动取消贴纸勾选
                try {
                    if (options && options.type === 'sticker') {
                        const stickerCheckbox = document.getElementById('isSticker');
                        if (stickerCheckbox) stickerCheckbox.checked = false;
                    }
                } catch (e) { /* ignore */ }
                return result;
            } catch (error) {
                if (i === maxRetries - 1) throw error;
                await new Promise(resolve => setTimeout(resolve, 1000 * (i + 1)));
            }
        }
    },
    

    toggleRecipientIdsVisibility: function() {
        const content = document.getElementById('recipientIdsContent');
        const button = document.getElementById('toggleRecipientIds');
        if (content.style.display === 'none' || content.style.display === '') {
            content.style.display = 'block';
            button.textContent = '▲';
        } else {
            content.style.display = 'none';
            button.textContent = '▼';
        }
    },
    
    promptAndSaveIdTag: async function() {
        const currentIds = document.getElementById('recipientIds').value.trim();
        if (currentIds) {
            const tagName = prompt("请输入标签名称：");
            if (tagName) {
                await this.saveIdTag(tagName, currentIds);
            }
        } else {
            alert("请先输入接收者ID");
        }
    },
    
    deleteIdTag: async function(tagName) {
        const idTags = this.loadIdTags();
        delete idTags[tagName];
        await this.saveIdTags(idTags);
        this.updateIdTagsList();
        try { window.dispatchEvent(new CustomEvent('wa:idTags-updated', { detail: { source: 'chat' } })); } catch (e) {}
    }, 

    saveIdTag: async function(name, content) {
        if (name && content) {
            const idTags = this.loadIdTags();
            idTags[name] = content;
            await this.saveIdTags(idTags);
            this.updateIdTagsList();
            try { window.dispatchEvent(new CustomEvent('wa:idTags-updated', { detail: { source: 'chat' } })); } catch (e) {}
        }
    },
    
    loadIdTags: function() {
        return this.idTags || {};
    },
    
    saveIdTags: async function(tags) {
        this.idTags = tags;
        this.scheduleSaveAllData();
        try {
            window.dispatchEvent(new CustomEvent('wa:idTags-updated', { detail: { source: 'chat', tags } }));
        } catch (e) {
            console.warn('idTags 更新事件派发失败:', e);
        }
    },
    
    updateIdTagsList: function() {
        const tagsList = document.getElementById('idTagsList');
        const tags = this.loadIdTags();
        tagsList.innerHTML = '';
        Object.keys(tags).forEach(tag => {
            const tagElement = document.createElement('span');
            tagElement.className = 'id-tag';
            tagElement.textContent = tag;
            tagElement.title = "左键双击使用并设置聊天列表，右键删除";

            tagElement.addEventListener('dblclick', async () => {
                try {
                    document.getElementById('recipientIds').value = tags[tag];
                    await this.updateCurrentIdTag(); 
                    const chatIds = this.parseRecipients(tags[tag]).map(id => this.formatRecipient(id));
                    await WPP.chat.setChatList('custom', chatIds);
                    WA_JS_Panel.showToast(`已设置聊天列表为标签 "${tag}" 的ID列表`);
                    
                    document.querySelectorAll('.id-tag').forEach(el => {
                        el.classList.remove('active');
                    });
                    tagElement.classList.add('active');
                } catch (error) {
                    console.error('设置聊天列表失败:', error);
                    WA_JS_Panel.showToast(`设置聊天列表失败: ${error.message}`);
                }
            });

            tagElement.addEventListener('contextmenu', (e) => {
                e.preventDefault();
                if (confirm(`是否删除标签 "${tag}"?`)) {
                    this.deleteIdTag(tag);
                }
            });

            // 创建并添加 tooltip
            const tooltip = document.createElement('div');
            tooltip.className = 'id-tag-tooltip';
            
            // 处理换行显示
            const formattedContent = tags[tag].split(/[,\n]/)
                .map(id => id.trim())
                .filter(id => id)
                .join('\n');
            tooltip.textContent = formattedContent;

            // 添加自动调整位置的逻辑
            const adjustPosition = () => {
                setTimeout(() => {
                    const rect = tagElement.getBoundingClientRect();
                    const tooltipRect = tooltip.getBoundingClientRect();
                    const viewportHeight = window.innerHeight;

                    // 检查是否超出底部
                    if (rect.bottom + tooltipRect.height + 8 > viewportHeight) {
                        // 如果超出底部，显示在上方
                        tooltip.style.top = 'auto';
                        tooltip.style.bottom = 'calc(100% + 8px)';
                        // 调整箭头方向
                        tooltip.classList.add('tooltip-top');
                    } else {
                        // 显示在下方
                        tooltip.style.top = 'calc(100% + 8px)';
                        tooltip.style.bottom = 'auto';
                        tooltip.classList.remove('tooltip-top');
                    }

                    // 检查水平方向是否超出视窗
                    const viewportWidth = window.innerWidth;
                    if (tooltipRect.right > viewportWidth) {
                        const overflow = tooltipRect.right - viewportWidth;
                        tooltip.style.transform = `translateX(calc(-50% - ${overflow}px))`;
                    } else if (tooltipRect.left < 0) {
                        tooltip.style.transform = 'translateX(-10%)';
                    }
                }, 0);
            };

            tagElement.addEventListener('mouseenter', adjustPosition);
            window.addEventListener('resize', adjustPosition);

            tagElement.appendChild(tooltip);
            tagsList.appendChild(tagElement);
        });
        try {
            const prev = document.getElementById('idTagsPrev');
            const next = document.getElementById('idTagsNext');
            const step = 150;
            if (prev) prev.onclick = () => { tagsList.scrollBy({ left: -step, behavior: 'smooth' }); };
            if (next) next.onclick = () => { tagsList.scrollBy({ left: step, behavior: 'smooth' }); };
            // 当没有水平滚动时隐藏左右按钮
            const updateNavVisibility = () => {
                const hasScroll = tagsList.scrollWidth > tagsList.clientWidth + 1;
                if (prev) prev.style.display = hasScroll ? '' : 'none';
                if (next) next.style.display = hasScroll ? '' : 'none';
                // 只有存在滚动时才启用 hover 滚动条样式
                if (hasScroll) {
                    tagsList.classList.add('has-scroll');
                } else {
                    tagsList.classList.remove('has-scroll');
                }
            };
            updateNavVisibility();
            // 监听尺寸变化
            const ro = new ResizeObserver(updateNavVisibility);
            ro.observe(tagsList);
            // 监听内容或滚动变化
            tagsList.addEventListener('scroll', updateNavVisibility);
        } catch {}
    },
    
    updateCurrentIdTag: async function() {
        const currentIds = document.getElementById('recipientIds').value.trim();
        const currentTagElement = document.getElementById('currentIdTag');
        const tags = this.loadIdTags();
        
        if (currentIds) {
            const parsedIds = this.parseRecipients(currentIds);
            const matchingTag = Object.keys(tags).find(tag => {
                const parsedTagIds = this.parseRecipients(tags[tag]);
                return JSON.stringify(parsedTagIds) === JSON.stringify(parsedIds);
            });
    
            if (matchingTag) {
                currentTagElement.innerHTML = `当前ID列表: <span class="matching-tag">${matchingTag}</span> (${parsedIds.length} 个ID)`;
                currentTagElement.classList.add('has-matching-tag');
            } else {
                const summary = this.summarizeIds(currentIds);
                currentTagElement.innerHTML = `当前ID列表: <span class="current-ids">上次输入 (${summary})</span>`;
                currentTagElement.classList.remove('has-matching-tag');
            }
            currentTagElement.style.display = 'block';
        } else {
            currentTagElement.innerHTML = `当前ID列表: <span class="current-ids">无</span>`;
            currentTagElement.classList.remove('has-matching-tag');
            currentTagElement.style.display = 'block';
        }
    
        await this.saveRecipients();
    },
    
    summarizeIds: function(ids) {
        const idList = this.parseRecipients(ids);
        if (idList.length === 0) return '无';
        if (idList.length === 1) return idList[0];
        return `${idList[0]} 等 ${idList.length} 个ID`;
    },

    loadSavedData: async function() {
        try {
            await this.loadRecipients();
            this.commonMessages = await this.loadCommonMessages();
            this.updateCommonMessages(this.commonMessages || ['Hello', 'How are you?', 'Thank you']);
            this.updateIdTagsList();
            this.updateCurrentIdTag();
            return true;
        } catch (error) {
            console.error("Error loading saved data:", error);
            // 设置默认值，确保界面不会因为数据库错误而崩溃
            this.commonMessages = ['Hello', 'How are you?', 'Thank you'];
            this.updateCommonMessages(this.commonMessages);
            this.updateIdTagsList();
            return false;
        }
    },

    //保存和加载延迟时间
    saveDelaySettings: async function() {
        const messageDelay = document.getElementById('messageDelay').value;
        const messageSendDelay = document.getElementById('messageSendDelay').value;
        this.delayIntervals = { messageDelay, messageSendDelay };
        await this.saveAllData();
    },
    
    loadDelaySettings: function() {
        const messageDelayInput = document.getElementById('messageDelay');
        const messageSendDelayInput = document.getElementById('messageSendDelay');
        if (this.delayIntervals.messageDelay) {
            messageDelayInput.value = this.delayIntervals.messageDelay;
        }
        if (this.delayIntervals.messageSendDelay) {
            messageSendDelayInput.value = this.delayIntervals.messageSendDelay;
        }
    },

    updateCommonMessages: function(messages) {
        const container = document.getElementById('commonMessages');
        container.innerHTML = '';

        // 先渲染列表
        
        messages.forEach((message, index) => {
            const messageElement = document.createElement('div');
            messageElement.className = 'common-message';
            messageElement.innerHTML = `
                <span class="drag-handle" title="拖拽排序">⋮⋮</span>
                <div class="message-content">
                    <span class="message-text" title="${this.escapeHtml(message)}">${this.truncateMessage(message)}</span>
                </div>
                <div class="message-actions">
                    <span class="edit-icon" title="编辑">✎</span>
                    <span class="delete-icon" title="删除">🗑</span>
                </div>
            `;
            
            const insertMessage = () => this.insertCommonMessage(message);
            
            messageElement.addEventListener('dblclick', insertMessage);
            
            const editIcon = messageElement.querySelector('.edit-icon');
            editIcon.addEventListener('click', (e) => {
                e.stopPropagation();
                this.editSingleCommonMessage(index);
            });
            const deleteIcon = messageElement.querySelector('.delete-icon');
            deleteIcon.addEventListener('click', async (e) => {
                e.stopPropagation();
                const ok = confirm('确定删除这条常用消息吗？');
                if (!ok) return;
                const list = Array.isArray(this.commonMessages) ? this.commonMessages.slice() : [];
                list.splice(index, 1);
                await this.saveCommonMessages(list);
                this.updateCommonMessages(list);
            });

            // 拖拽排序
            const handle = messageElement.querySelector('.drag-handle');
            handle.draggable = true;
            handle.addEventListener('dragstart', (e) => {
                messageElement.classList.add('dragging');
                e.dataTransfer.setData('text/plain', String(index));
            });
            handle.addEventListener('dragend', () => messageElement.classList.remove('dragging'));
            messageElement.addEventListener('dragover', (e) => e.preventDefault());
            messageElement.addEventListener('drop', async (e) => {
                e.preventDefault();
                const fromIndex = parseInt(e.dataTransfer.getData('text/plain'), 10);
                const toIndex = index;
                if (isNaN(fromIndex) || fromIndex === toIndex) return;
                const list = Array.isArray(this.commonMessages) ? this.commonMessages.slice() : [];
                const [m] = list.splice(fromIndex, 1);
                list.splice(toIndex, 0, m);
                await this.saveCommonMessages(list);
                this.updateCommonMessages(list);
            });
            
            container.appendChild(messageElement);
        });

        // 底部新增按钮（圆形+号，动态吸底/跟随）
        const footer = document.createElement('div');
        footer.className = 'common-messages-footer';
        footer.innerHTML = `<button class="add-common-message-btn plus" aria-label="新增常用消息" title="新增常用消息">+</button>`;
        const addBtn = footer.querySelector('.add-common-message-btn');
        addBtn.addEventListener('click', () => this.addNewCommonMessage());
        container.appendChild(footer);

        // 根据是否溢出动态切换 footer 是否吸底
        this.adjustCommonMessagesFooter(container, footer);
    },
    
    
    truncateMessage: function(message) {
        const maxLength = 50;
        let truncated = message.replace(/\s+/g, ' ').trim(); // 移除所有换行和多余空格
        if (truncated.length > maxLength) {
            truncated = truncated.substr(0, maxLength) + '...';
        }
        return this.escapeHtml(truncated);
    },

    escapeHtml: function(unsafe) {
        return unsafe
             .replace(/&/g, "&amp;")
             .replace(/</g, "&lt;")
             .replace(/>/g, "&gt;")
             .replace(/"/g, "&quot;")
             .replace(/'/g, "&#039;");
    },

    editSingleCommonMessage: function(index) {
        const commonMessages = this.commonMessages;
        
        if (!commonMessages || commonMessages.length === 0 || !commonMessages[index]) {
            console.error('No message found at index:', index);
            this.showToast('无法编辑消息：未找到消息内容');
            return;
        }
        
        const modalOverlay = document.createElement('div');
        modalOverlay.className = 'modal-overlay';
        
        const modalContent = document.createElement('div');
        modalContent.className = 'modal-content';
        modalContent.innerHTML = `
            <h3>编辑常用消息</h3>
            <textarea id="editMessageTextarea">${this.escapeHtml(commonMessages[index])}</textarea>
            <div class="modal-buttons">
                <button id="saveEditButton" class="primary-button">保存</button>
                <button id="cancelEditButton" class="secondary-button">取消</button>
            </div>
        `;
        
        modalOverlay.appendChild(modalContent);
        document.body.appendChild(modalOverlay);
        
        const textarea = document.getElementById('editMessageTextarea');
        this.applyTextSelectionStyle(textarea);
        const saveButton = document.getElementById('saveEditButton');
        const cancelButton = document.getElementById('cancelEditButton');
        
        saveButton.onclick = async () => {
            const newMessage = textarea.value;
            if (newMessage !== '') {
                this.commonMessages[index] = newMessage;
                await this.saveCommonMessages(this.commonMessages);
                this.updateCommonMessages(this.commonMessages);
            }
            document.body.removeChild(modalOverlay);
        };
        
        cancelButton.onclick = () => {
            document.body.removeChild(modalOverlay);
        };
        
        modalOverlay.onclick = (e) => {
            if (e.target === modalOverlay) {
                document.body.removeChild(modalOverlay);
            }
        };
        
        textarea.focus();
    },
    

    insertCommonMessage: function(message) {
        const messageContent = document.getElementById('messageContent');
        messageContent.value = message;
        // 触发输入事件，以防其他功能依赖于此
        messageContent.dispatchEvent(new Event('input', { bubbles: true }));
        // 聚焦到输入框，方便用户继续编辑
        messageContent.focus();
    },

    // 动态判断 footer 是否需要吸底（sticky）
    adjustCommonMessagesFooter: function(container, footer) {
        try {
            const isOverflowing = container.scrollHeight > container.clientHeight + 2;
            if (isOverflowing) {
                footer.classList.remove('footer-static');
            } else {
                footer.classList.add('footer-static');
            }

            const onResizeOrContentChange = () => {
                const overflow = container.scrollHeight > container.clientHeight + 2;
                if (overflow) footer.classList.remove('footer-static');
                else footer.classList.add('footer-static');
            };

            // 监听尺寸与内容变化
            const ro = new ResizeObserver(onResizeOrContentChange);
            ro.observe(container);

            const mo = new MutationObserver(onResizeOrContentChange);
            mo.observe(container, { childList: true, subtree: true, characterData: true });

            // 存引用，便于后续如需断开
            container._cm_ro = ro;
            container._cm_mo = mo;
        } catch (e) {
            // 兼容性兜底
            const overflow = container.scrollHeight > container.clientHeight + 2;
            if (overflow) footer.classList.remove('footer-static');
            else footer.classList.add('footer-static');
        }
    },

    saveRecipients: async function() {
        try {
            const recipientIds = document.getElementById('recipientIds').value;
            this.contactIds = this.parseRecipients(recipientIds);
            await this.saveAllData();
        } catch (error) {
            console.error("Error saving recipients:", error);
        }
    },
    
    loadRecipients: async function() {
        try {
            const recipientIdsInput = document.getElementById('recipientIds');
            if (this.contactIds && this.contactIds.length > 0) {
                recipientIdsInput.value = this.contactIds.join('\n');
            }
        } catch (error) {
            console.error("Error loading recipients:", error);
        }
    },
    
    saveCommonMessages: async function(messages) {
        try {
            this.commonMessages = messages || [];
            await this.saveAllData();
        } catch (error) {
            console.error("Error saving common messages:", error);
        }
    },
    
    loadCommonMessages: async function() {
        try {
            return this.commonMessages && this.commonMessages.length > 0 
                ? this.commonMessages 
                : ['Hello', 'How are you?', 'Thank you'];
        } catch (error) {
            console.error("Error loading common messages:", error);
            return ['Hello', 'How are you?', 'Thank you'];
        }
    },   

    // 新增常用消息
    addNewCommonMessage: function() {
        const modalOverlay = document.createElement('div');
        modalOverlay.className = 'modal-overlay';
        const modalContent = document.createElement('div');
        modalContent.className = 'modal-content';
        modalContent.innerHTML = `
            <h3>新增常用消息</h3>
            <textarea id="newCommonMessageTextarea" placeholder="输入新的常用消息"></textarea>
            <div class="modal-buttons">
                <button id="saveNewCommonMessage" class="primary-button">保存</button>
                <button id="cancelNewCommonMessage" class="secondary-button">取消</button>
            </div>
        `;
        modalOverlay.appendChild(modalContent);
        document.body.appendChild(modalOverlay);

        const textarea = document.getElementById('newCommonMessageTextarea');
        this.applyTextSelectionStyle(textarea);
        const saveBtn = document.getElementById('saveNewCommonMessage');
        const cancelBtn = document.getElementById('cancelNewCommonMessage');

        const close = () => {
            if (modalOverlay && modalOverlay.parentNode) {
                modalOverlay.parentNode.removeChild(modalOverlay);
            }
        };
        cancelBtn.onclick = close;
        modalOverlay.onclick = (e) => { if (e.target === modalOverlay) close(); };

        const save = async () => {
            const value = (textarea.value || '').trim();
            if (!value) {
                this.showToast('内容不能为空');
                return;
            }
            const updated = Array.isArray(this.commonMessages) ? this.commonMessages.slice() : [];
            updated.push(value);
            await this.saveCommonMessages(updated);
            this.updateCommonMessages(updated);
            close();
        };

        saveBtn.onclick = save;
        document.addEventListener('keydown', function escListener(e) {
            if (e.key === 'Escape') {
                e.stopPropagation();
                document.removeEventListener('keydown', escListener, true);
                close();
            }
        }, true);
        textarea.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                save();
            }
        });
        textarea.focus();
    },

    updateSendProgress: function(current, total, failed, sent) {
        const progressElement = document.getElementById('sendProgress');
        const progressBar = progressElement.querySelector('.send-progress-bar');
        const progressText = progressElement.querySelector('.send-progress-text');
        
        if (!progressElement || !progressBar || !progressText) {
            console.error('Progress elements not found');
            return;
        }
    
        progressElement.style.display = 'block';
        const percentage = (sent / total) * 100;
        progressBar.style.width = `${percentage}%`;
        
        // 移除了对倒计时文本的检查，直接更新进度信息
        const successRate = ((current / total) * 100).toFixed(1);
        const failRate = ((failed / total) * 100).toFixed(1);
        progressText.textContent = `进度: ${sent}/${total} | 成功: ${successRate}% | 失败: ${failRate}%`;
    },
    getChatId: async function(input) {
        // 如果输入已经包含 @，则直接使用
        if (input.includes('@')) {
            return input;
        }
    
        const formattedInput = this.formatRecipient(input);
        try {
            const contact = await WPP.contact.queryExists(formattedInput);
            return contact.id._serialized;
        } catch (error) {
            console.error(`Failed to get chat ID for ${formattedInput}:`, error);
            return formattedInput; // 返回格式化后的输入作为后备
        }
    },

    delay: function(ms) {
        return new Promise(resolve => {
            this.currentDelayTimeout = setTimeout(resolve, ms);
        });
    },

    randomBetween: function(min, max) {
        return Math.random() * (max - min) + min;
    },

    createVCard: function(contactId, contactName) {
        return `BEGIN:VCARD
            VERSION:3.0
            FN:${contactName}
            TEL;TYPE=CELL:${contactId}
            END:VCARD`;
    },

    showEditQuoteOptions: function() {
        let editQuoteContainer = document.getElementById('editQuoteContainer');
        if (!editQuoteContainer) {
            editQuoteContainer = document.createElement('div');
            editQuoteContainer.id = 'editQuoteContainer';
            editQuoteContainer.innerHTML = `
                <button id="searchMessageBtn">搜索消息</button>
                <span id="selectedMessagesCount"></span>
                <div>
                    <input type="checkbox" id="quoteMessageCheckbox">
                    <label for="quoteMessageCheckbox">引用所选消息</label>
                </div>
                <div id="messageActions" style="display:none;"></div>
            `;
            // 将编辑引用容器添加到 attachmentType 后面
            const attachmentTypeElement = document.getElementById('attachmentType');
            attachmentTypeElement.parentNode.insertBefore(editQuoteContainer, attachmentTypeElement.nextSibling);
            this.bindEditQuoteEvents();
        } else {
            // 清除之前的选择计数
            const selectedCountSpan = document.getElementById('selectedMessagesCount');
            if (selectedCountSpan) {
                selectedCountSpan.textContent = '';
            }
        }
        editQuoteContainer.style.display = 'block';
    },
    
    bindEditQuoteEvents: function() {
        const searchMessageBtn = document.getElementById('searchMessageBtn');
        if (searchMessageBtn) {
            searchMessageBtn.addEventListener('click', () => this.showSearchModal());
        } else {
            console.error('Search message button not found');
        }
    },

    showSearchModal: function() {
        const existingModal = document.querySelector('.search-modal');
        if (existingModal) {
            existingModal.remove();
        }
    
        const modal = document.createElement('div');
        modal.className = 'search-modal';
        modal.innerHTML = `
            <div class="modal-content search-content">
                <h3>搜索消息</h3>
                <div class="search-input-container">
                    <input type="text" id="${this.config.messageSearchInputId}" placeholder="输入要搜索的内容">
                    <button id="${this.config.performMessageSearchId}">搜索</button>
                </div>
                <div id="${this.config.messageSearchResultsId}"></div>
                <div class="modal-actions">
                    <button id="selectMessagesBtn" style="display: none;">选择其余聊天</button>
                    <button id="cancelSearchBtn" style="display: none;">取消搜索</button>
                    <button id="closeModal">关闭</button>
                </div>
            </div>
        `;
        document.body.appendChild(modal);
    
        document.getElementById(this.config.performMessageSearchId).addEventListener('click', () => this.performMessageSearch());
        document.getElementById('closeModal').addEventListener('click', () => modal.remove());
        document.getElementById('selectMessagesBtn').addEventListener('click', () => this.selectMultipleMessages());
    
        document.getElementById(this.config.messageSearchInputId).addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                this.performMessageSearch();
            }
        });

         // 添加取消搜索按钮事件
        document.getElementById('cancelSearchBtn').addEventListener('click', () => {
            this.isSearchCancelled = true;
            WA_JS_Panel.showToast('正在取消搜索...');
        });

        modal.addEventListener('click', (e) => {
            if (e.target === modal) {
                modal.remove();
            }
        });
    
        this.searchResults = [];
    },
    
    performMessageSearch: async function() {
        const searchContent = document.getElementById(this.config.messageSearchInputId).value;
        const recipientInput = document.getElementById('recipientIds').value;
        const recipients = this.parseRecipients(recipientInput).map(id => this.formatRecipient(id));

        // 空输入：默认拉取最近20条消息
        if (!searchContent || searchContent.trim() === '') {
            const searchResultsDiv = document.getElementById(this.config.messageSearchResultsId);
            searchResultsDiv.innerHTML = '正在加载最近 20 条消息...';
            WA_JS_Panel.showToast('加载最近 20 条消息');
            try {
                this.searchResults = await this.fetchRecentMessagesForChats(recipients, 20);
                await this.displaySearchResults(this.searchResults);
            } catch (err) {
                console.error('加载最近消息失败:', err);
                this.showToast('加载最近消息失败');
            }
            return;
        }
        
        this.isSearchCancelled = false; // 重置取消状态
        const cancelSearchBtn = document.getElementById('cancelSearchBtn');
        cancelSearchBtn.style.display = 'inline-block';
        
        // 显示初始进度
        const searchResultsDiv = document.getElementById(this.config.messageSearchResultsId);
        searchResultsDiv.innerHTML = '准备开始搜索...';
        WA_JS_Panel.showToast('开始搜索消息...');
        
        this.searchResults = await this.findMessagesInMultipleChats(recipients, searchContent);
        
        cancelSearchBtn.style.display = 'none';
        
        if (this.isSearchCancelled) {
            searchResultsDiv.innerHTML = '搜索已取消';
            return;
        }
        
        await this.displaySearchResults(this.searchResults);
    },

    processMessagesForSearch(messages, contentToMatch, chatId, isImageSearch, isVideoSearch) {
        return messages
            .filter(message => {
                if (!message || !message.id || !message.id._serialized) {
                    return false;
                }

                return (
                    (message.body && message.body.toLowerCase().includes(contentToMatch.toLowerCase())) ||
                    (message.caption && message.caption.toLowerCase().includes(contentToMatch.toLowerCase())) ||
                    (isImageSearch && message.type === 'image') ||
                    (isVideoSearch && message.type === 'video') ||
                    (message.id._serialized.includes(contentToMatch))
                );
            })
            .map(async message => {
                let content = message.body || '';
                if (['image','video','sticker','ptt','audio'].includes(message.type)) {
                    const media = await this.getMediaData(message.id._serialized);
                    if (media) {
                        if (typeof media === 'string') {
                            content = media;
                        }
                    }
                }

                let platform = 'unknown';
                try {
                    platform = WPP.chat.getPlatformFromMessage(message.id._serialized);
                } catch (error) {
                    console.warn(`Error getting platform for message ${message.id._serialized}:`, error);
                }

                // 转换 messageId 为 @lid 格式
                const lidMessageId = await this.convertMessageIdToLid(message.id._serialized);

                return {
                    chatId: chatId,
                    msgId: lidMessageId,
                    content: content,
                    caption: message.caption || '',
                    timestamp: message.t * 1000,
                    platform: platform,
                    type: message.type || 'unknown',
                    isGif: !!message.isGif,
                    isViewOnce: !!message.isViewOnce,
                    duration: message.duration || null,
                    vcardFormattedName: message.vcardFormattedName || '',
                    subtype: message.subtype || '',
                    pollOptions: message.pollOptions || [],
                    eventName: message.eventName || '',
                    eventStartTime: message.eventStartTime || null,
                    eventLocation: message.eventLocation || null,
                    mimetype: message.mimetype || '',
                    messageIndex: messages.indexOf(message) // 添加消息索引
                };
            });
    },

    findMessagesInMultipleChats: async function(chatIds, contentToMatch, maxMessages = WA_JS_Panel.searchMessageLimit) {
        // ====== 新增：输入解析和sender过滤 ======
        let searchCount = maxMessages;
        let mediaType = null;
        let onlyUnread = false;
        let senderFilter = null;
        let newChatIds = chatIds;
        let input = contentToMatch.trim();
        let realContentToMatch = input; // 传递给内容匹配的关键词

        // 支持"手机号+关键词"组合，如"13800138000 文件"
        // 支持"sender:xxx"
        // 支持"文件 10"、"url 5"等
        // 先拆分
        let inputParts = input.split(/\s+/);
        if (inputParts.length === 2) {
            // 形如"文件 10"或"url 5"或"手机号 文件"
            if (/^1\d{10}$/.test(inputParts[0]) && inputParts[1]) {
                newChatIds = [inputParts[0] + '@c.us'];
                input = inputParts[1];
            } else if (/^1\d{10}$/.test(inputParts[1]) && inputParts[0]) {
                newChatIds = [inputParts[1] + '@c.us'];
                input = inputParts[0];
            } else if (/^\d+$/.test(inputParts[1])) {
                searchCount = parseInt(inputParts[1], 10);
                input = inputParts[0];
            } else if (/^\d+$/.test(inputParts[0])) {
                searchCount = parseInt(inputParts[0], 10);
                input = inputParts[1];
            }
            realContentToMatch = input;
        }

        // 单独关键词
        let singleCountMatch = input.match(/^['"](\d{1,3})['"]$/);
        if (singleCountMatch) {
            searchCount = parseInt(singleCountMatch[1], 10);
            realContentToMatch = '';
        } else if (input === '文件') {
            mediaType = 'document';
            realContentToMatch = '';
        } else if (input.toLowerCase() === 'url') {
            mediaType = 'url';
            realContentToMatch = '';
        } else if (input === '未读') {
            onlyUnread = true;
            realContentToMatch = '';
        }

        // ====== 原有代码 ======
        const results = [];
        const isImageSearch = realContentToMatch.toLowerCase() === 'image' || realContentToMatch === '图片';
        const isVideoSearch = realContentToMatch.toLowerCase() === 'video' || realContentToMatch === '视频';
        
        const totalChats = newChatIds.length;
        let processedChats = 0;
        this.isSearchCancelled = false;
        
        const searchMethod = document.getElementById('searchMethod').value;
        let firstFoundBlock = null; // 记录第一次找到消息的块号
        
        // 分块搜索配置
        const blockSize = 20;
        const initialBlocks = 3;
        
        const taskQueue = [...newChatIds.map((chatId, index) => async () => {
            if (this.isSearchCancelled) return;
            
            try {
                chatId = this.formatRecipient(chatId);
                let foundMatch = false;
                let allMessages = [];
                const options = { count: searchCount };
                if (mediaType) options.media = mediaType;
                if (onlyUnread) options.onlyUnread = true;
                
                if (searchMethod === '2' && firstFoundBlock !== null && index > 0) {
                    // 如果已知消息位置，直接搜索对应块的前后块
                    const targetBlock = firstFoundBlock;
                    const startBlock = Math.max(0, targetBlock - 1);
                    const endBlock = targetBlock + 1;
                    
                    const messages = await WPP.chat.getMessages(chatId, { 
                        count: (endBlock - startBlock + 1) * blockSize, ...options
                    });
                    
                    const hasMatch = messages.some(msg => 
                        msg.body?.toLowerCase().includes(realContentToMatch.toLowerCase()) ||
                        msg.caption?.toLowerCase().includes(realContentToMatch.toLowerCase())
                    );
                    
                    if (hasMatch) {
                        allMessages = messages;
                    } else {
                        // 如果没找到，扩大搜索范围
                        allMessages = await WPP.chat.getMessages(chatId, options);
                    }
                } else {
                    // 第一个聊天或常规搜索模式
                    allMessages = await WPP.chat.getMessages(chatId, options);
                }

                // ====== 移除sender过滤，直接用allMessages ======
                const matchedMessages = await Promise.all(
                    this.processMessagesForSearch(allMessages, realContentToMatch, chatId, isImageSearch, isVideoSearch)
                );

                if (matchedMessages.length > 0) {
                    results.push(...matchedMessages);
                    
                    // 记录找到消息的位置
                    const positions = matchedMessages.map(msg => msg.messageIndex);
                    const foundInBlock = Math.floor(Math.min(...positions) / blockSize) + 1;
                    
                    // 更新第一次找到的块号
                    if (firstFoundBlock === null && searchMethod === '2') {
                        firstFoundBlock = foundInBlock;
                    }

                }

                processedChats++;
                const progress = Math.floor((processedChats / totalChats) * 100);
                this.updateSearchProgress(progress, processedChats, totalChats);

            } catch (error) {
                console.error(`搜索聊天失败 ${chatId}:`, error);
                processedChats++;
                if (!this.isSearchCancelled) {
                    this.updateSearchProgress(Math.floor((processedChats / totalChats) * 100), processedChats, totalChats);
                }
            }
        })];
    
        const runningTasks = [];
        const concurrentLimit = WA_JS_Panel.searchConcurrentLimit || 5;
    
        while ((taskQueue.length > 0 || runningTasks.length > 0) && !this.isSearchCancelled) {
            while (runningTasks.length < concurrentLimit && taskQueue.length > 0) {
                const task = taskQueue.shift();
                const promise = task().then(() => {
                    const index = runningTasks.indexOf(promise);
                    if (index > -1) {
                        runningTasks.splice(index, 1);
                    }
                });
                runningTasks.push(promise);
            }
            
            if (runningTasks.length > 0) {
                await Promise.race(runningTasks);
            }
        }
    
        return this.isSearchCancelled ? [] : results.sort((a, b) => b.timestamp - a.timestamp);
    },
    
    // 更新搜索进度的方法
    updateSearchProgress: function(progress, processed, total) {
        const searchProgressText = document.getElementById(this.config.messageSearchResultsId);
        if (searchProgressText) {
            searchProgressText.innerHTML = `正在搜索消息... ${progress}% (${processed}/${total})`;
        }
        // 也可以在 toast 中显示进度
        if (processed === total) {
            WA_JS_Panel.showToast(`搜索完成！共搜索了 ${total} 个会话`);
        } else if (processed % 5 === 0) { // 每5个会话更新一次toast
            WA_JS_Panel.showToast(`正在搜索消息... ${progress}% (${processed}/${total})`);
        }
    },
    
    getMediaData: async function(msgId) {
        try {
            // 转换 messageId 为 @lid 格式
            const lidMessageId = await this.convertMessageIdToLid(msgId);
            const msg = await WPP.chat.getMessageById(lidMessageId);
            if (!msg) {
                console.warn(`Message not found for ID: ${lidMessageId}`);
                return null;
            }
    
            if (!msg.id || typeof msg.id._serialized === 'undefined') {
                console.warn(`Message ID is invalid for message: ${lidMessageId}`);
                return null;
            }
    
            if (msg.type === 'image' || msg.type === 'video' || msg.type === 'sticker') {
                if (msg.type === 'sticker') {
                    // 贴纸：优先下载生成 data URL，其次使用 fallback URL/预览
                    try {
                        const buffer = await WPP.chat.downloadMedia(msg);
                        if (buffer) {
                            const base64 = buffer.toString('base64');
                            return `data:image/webp;base64,${base64}`;
                        }
                    } catch (downloadError) {
                        console.warn('Error downloading sticker media:', downloadError);
                    }
                    if (msg.deprecatedMms3Url) return msg.deprecatedMms3Url;
                    if (msg.mediaData?.preview) return msg.mediaData.preview;
                    return null;
                }
                // 图片/视频
                if (msg.body) {
                    return msg.body;
                } else {
                    try {
                        const buffer = await WPP.chat.downloadMedia(msg);
                        return buffer ? buffer.toString('base64') : null;
                    } catch (downloadError) {
                        console.error('Error downloading media:', downloadError);
                        // 如果下载失败，尝试返回缩略图
                        return msg.mediaData?.preview || null;
                    }
                }
            } else {
                console.warn(`Message type is not image, video or sticker: ${msg.type}`);
                return null;
            }
        } catch (error) {
            console.error('Error getting media data:', error);
            return null;
        }
    },
    
    getImageData: async function(msgId) {
        try {
            // 转换 messageId 为 @lid 格式
            const lidMessageId = await this.convertMessageIdToLid(msgId);
            const msg = await WPP.chat.getMessageById(lidMessageId);
            if (msg && msg.type === 'image') {
                if (msg.body) {
                    // 如果 body 中已经包含了 base64 数据
                    return msg.body;
                } else {
                    // 否则尝试下载媒体
                    const buffer = await WPP.chat.downloadMedia(msg);
                    return buffer.toString('base64');
                }
            }
        } catch (error) {
            console.error('Error getting image data:', error);
        }
        return null;
    },
    
    displaySearchResults: async function(results) {
        const resultsContainer = document.getElementById(this.config.messageSearchResultsId);
        resultsContainer.innerHTML = '';
        if (results.length === 0) {
            resultsContainer.innerHTML = '<p class="no-results">没有找到匹配的消息</p>';
            return;
        }

        // 视图模式默认：单源预览
        this.searchViewMode = this.searchViewMode || 'single'; // 'single' | 'grouped'
        this.selectedViewChatId = this.selectedViewChatId || null;

        // 保存搜索结果以供同步选择使用
        this.searchResults = results;

        // 按群组分组
        const groupedResults = this.groupResultsByChat(results);
        
        // 预计算“相同文本的第N次出现”索引
        this.buildOccurrenceMap(groupedResults);
        
        // 添加分组样式
        this.addGroupStyles();
        
        const resultsContainer_wrapper = document.createElement('div');
        resultsContainer_wrapper.className = 'grouped-search-results';

        // 添加全局控制区域
        const globalControls = document.createElement('div');
        globalControls.className = 'global-search-controls';
        // 异步获取群名用于下拉
        const chatIds = Object.keys(groupedResults);
        const chatNames = await Promise.all(chatIds.map(id => this.getChatDisplayName(id)));
        if (!this.selectedViewChatId && chatIds.length > 0) {
            this.selectedViewChatId = chatIds[0];
        }
        const optionsHtml = chatIds.map((id, idx) => {
            const name = chatNames[idx] || id;
            const selected = id === this.selectedViewChatId ? 'selected' : '';
            return `<option value="${id}" ${selected}>${name}</option>`;
        }).join('');

        globalControls.innerHTML = `
            <div class="view-mode-controls">
                <label class="view-toggle">
                    <input type="checkbox" id="viewModeToggle" ${this.searchViewMode === 'single' ? 'checked' : ''}>
                    <span>单源预览</span>
                </label>
                <select id="singleSourceChatSelect" title="选择展示的会话">
                    ${optionsHtml}
                </select>
                <span class="view-help-text">默认只显示所选会话的结果，可切换至旧版分组视图</span>
            </div>
            <div class="system-toggle" style="margin-top:6px;">
                <label class="view-toggle">
                    <input type="checkbox" id="showSystemMessagesToggle">
                    <span>显示系统消息</span>
                </label>
            </div>
        `;
        resultsContainer_wrapper.appendChild(globalControls);

        // 使用 Promise.all 并行处理所有群组
        const groupPromises = Object.entries(groupedResults).map(async ([chatId, chatResults]) => {
            // 创建群组容器
            const groupContainer = document.createElement('div');
            groupContainer.className = 'search-group';
            groupContainer.dataset.chatId = chatId;

            // 创建群组头部
            const groupHeader = await this.createGroupHeader(chatId, chatResults.length);
            groupContainer.appendChild(groupHeader);

            // 创建消息列表容器
            const messagesList = document.createElement('div');
            messagesList.className = 'group-messages';
            
            const resultsList = document.createElement('ul');
            resultsList.className = 'search-results-list';

            const systemToggle = document.getElementById('showSystemMessagesToggle');
            const showSystem = systemToggle && systemToggle.checked;
            chatResults.forEach((result) => {
                // 系统消息（如 gp2/leave/revoked/protocol）默认渲染但按开关隐藏
                const isSystem = result.type === 'gp2' || result.subtype === 'leave' || result.type === 'revoked' || result.type === 'protocol';
                const resultItem = this.createResultItem(result, result.originalIndex);
                if (isSystem) {
                    resultItem.classList.add('system-message');
                    if (!showSystem) {
                        resultItem.style.display = 'none';
                    }
                }
                resultsList.appendChild(resultItem);
            });

            messagesList.appendChild(resultsList);
            groupContainer.appendChild(messagesList);
            return groupContainer;
        });

        // 等待所有群组完成处理
        const groupContainers = await Promise.all(groupPromises);
        groupContainers.forEach(container => {
            resultsContainer_wrapper.appendChild(container);
        });

        resultsContainer.appendChild(resultsContainer_wrapper);
        this.addGroupedMultiSelectFeature(resultsContainer_wrapper);

        // 绑定视图模式切换
        const viewToggle = resultsContainer_wrapper.querySelector('#viewModeToggle');
        const chatSelect = resultsContainer_wrapper.querySelector('#singleSourceChatSelect');
        const applyViewMode = () => {
            const isSingle = !!viewToggle.checked;
            this.searchViewMode = isSingle ? 'single' : 'grouped';
            const groups = resultsContainer_wrapper.querySelectorAll('.search-group');
            groups.forEach(group => {
                if (isSingle) {
                    group.style.display = (group.dataset.chatId === this.selectedViewChatId) ? 'block' : 'none';
                } else {
                    group.style.display = 'block';
                }
            });
        };
        viewToggle.addEventListener('change', applyViewMode);
        chatSelect.addEventListener('change', (e) => {
            this.selectedViewChatId = e.target.value;
            applyViewMode();
        });
        const sysToggle = resultsContainer_wrapper.querySelector('#showSystemMessagesToggle');
        if (sysToggle) {
            sysToggle.addEventListener('change', () => {
                // 仅切换已标记的系统消息项
                const showSys = sysToggle.checked;
                resultsContainer_wrapper.querySelectorAll('.search-result-item.system-message').forEach(item => {
                    item.style.display = showSys ? '' : 'none';
                });
            });
        }
        applyViewMode();
        
        resultsContainer.addEventListener('change', () => this.updateSelectedCount());
        this.updateSelectedCount();
    },

    groupResultsByChat: function(results) {
        const grouped = {};
        results.forEach((result, index) => {
            result.originalIndex = index; // 保存原始索引
            if (!grouped[result.chatId]) {
                grouped[result.chatId] = [];
            }
            grouped[result.chatId].push(result);
        });
        return grouped;
    },

    createGroupHeader: async function(chatId, messageCount) {
        const header = document.createElement('div');
        header.className = 'group-header';
        
        // 获取群组名称
        let chatName = await this.getChatDisplayName(chatId);
        
        header.innerHTML = `
            <div class="group-info">
                <button class="group-toggle" data-chat="${chatId}">
                    <span class="toggle-icon">▼</span>
                </button>
                <span class="group-name" title="${chatId}">${chatName}</span>
                <span class="group-count">(${messageCount}条消息)</span>
            </div>
            <div class="group-actions">
                <button class="group-select-all" data-chat="${chatId}" title="全选本群组">
                    全选
                </button>
                <button class="group-select-none" data-chat="${chatId}" title="取消选择本群组">
                    取消
                </button>
            </div>
        `;

        // 添加折叠/展开功能
        const toggleBtn = header.querySelector('.group-toggle');
        toggleBtn.addEventListener('click', () => {
            const group = header.parentElement;
            const messagesList = group.querySelector('.group-messages');
            const icon = toggleBtn.querySelector('.toggle-icon');
            
            if (messagesList.style.display === 'none') {
                messagesList.style.display = 'block';
                icon.textContent = '▼';
                group.classList.remove('collapsed');
            } else {
                messagesList.style.display = 'none';
                icon.textContent = '▶';
                group.classList.add('collapsed');
            }
        });

        // 添加群组全选功能
        const selectNoneBtn = header.querySelector('.group-select-none');
        

        selectNoneBtn.addEventListener('click', () => {
            const group = header.parentElement;
            const checkboxes = group.querySelectorAll('.message-checkbox');
            checkboxes.forEach(cb => cb.checked = false);
            this.updateSelectedCount();
        });

        return header;
    },

    createResultItem: function(result, originalIndex) {
        const resultItem = document.createElement('li');
        resultItem.className = 'search-result-item selectable';
        const date = new Date(result.timestamp);
        
        let contentHtml = '';
        if (result.type === 'image') {
            // 优先 base64 预览；若只有链接/缩略图字段，可在后续完善
            const base64 = result.content && /^\/?9j\//.test(result.content) ? `data:image/jpeg;base64,${result.content}` : (result.content?.startsWith('data:') ? result.content : '');
            const src = base64 || '';
            contentHtml = src ? `<img src="${src}" alt="图片消息" class="result-image">` : `<p class="result-text selectable">[图片消息]</p>`;
            if (result.caption) {
                contentHtml += `<p class="result-caption selectable">${this.escapeHtml(result.caption)}</p>`;
            }
        } else if (result.type === 'video') {
            const isGif = !!result.isGif;
            let thumb = '';
            if (result.content && result.content.startsWith('data:')) {
                thumb = result.content;
            } else if (result.content && /^\/?9j\//.test(result.content)) {
                thumb = `data:image/jpeg;base64,${result.content}`;
            }
            if (thumb) {
                contentHtml = `<img src="${thumb}" alt="${isGif ? 'GIF' : '视频'}预览" class="result-image">`;
            } else {
                contentHtml = `<div class="result-video-placeholder selectable">[${isGif ? 'GIF' : '视频'} 消息 - 静态预览不可用]</div>`;
            }
            if (result.caption) {
                contentHtml += `<p class="result-caption selectable">${this.escapeHtml(result.caption)}</p>`;
            }
        } else if (result.type === 'sticker') {
            let thumb = '';
            if (result.content && result.content.startsWith('data:')) {
                thumb = result.content;
            } else if (result.content && /^\/?9j\//.test(result.content)) {
                thumb = `data:image/jpeg;base64,${result.content}`;
            }
            contentHtml = thumb ? `<img src="${thumb}" alt="贴纸预览" class="result-image">` : `<div class="result-sticker-placeholder selectable">[贴纸]</div>`;
        } else if (result.type === 'vcard' || result.type === 'contact') {
            // 名片预览：显示联系人名与号码（支持多名片）
            const title = result.vcardFormattedName || '名片';
            const body = this.escapeHtml(result.body || '');
            contentHtml = `<div class="result-vcard">${title}</div><pre class="result-vcard-body selectable">${body}</pre>`;
        } else if (result.type === 'location' || result.type === 'live_location') {
            // 定位信息预览（静态文本）
            const locText = this.escapeHtml(result.body || '[位置]');
            contentHtml = `<div class="result-location">📍 ${locText}</div>`;
        } else if (result.type === 'ptt' || result.type === 'audio') {
            // 语音预览（静态播放器，不主动远程拉取）
            const src = result.content && result.content.startsWith('data:') ? result.content : '';
            const duration = result.duration ? `${result.duration}s` : '';
            contentHtml = src ? `<div class="voice-card"><audio controls src="${src}"></audio><span class="voice-duration">${duration}</span></div>`
                               : `<div class="voice-card"><audio controls></audio><span class="voice-duration">${duration}</span></div>`;
        } else if (result.isViewOnce) {
            // 一次性消息提示
            contentHtml = `<span class="view-once-tag">一次性消息，请在手机查看</span>`;
        } else if (result.type === 'poll') {
            const opts = Array.isArray(result.pollOptions) ? result.pollOptions : [];
            const list = opts.map(o => `<li>${this.escapeHtml(o.name || String(o))}</li>`).join('');
            contentHtml = `<div class="poll-card"><div>🗳️ 投票</div><ul>${list}</ul></div>`;
        } else if (result.type === 'event') {
            const name = this.escapeHtml(result.eventName || '事件');
            const time = result.eventStartTime ? new Date(result.eventStartTime*1000).toLocaleString() : '';
            const loc = result.eventLocation && result.eventLocation.name ? this.escapeHtml(result.eventLocation.name) : '';
            contentHtml = `<div class="event-card"><div class="event-name">${name}</div><div class="event-time">${time}</div>${loc?`<div class="event-loc">${loc}</div>`:''}</div>`;
        } else if (result.type === 'document') {
            contentHtml = `<div class="result-doc-placeholder selectable">[文件消息] ${this.escapeHtml(result.caption || '')}</div>`;
        } else {
            contentHtml = `<p class="result-text selectable">${this.escapeHtml(result.content)}</p>`;
        }

        resultItem.innerHTML = `
            <label class="result-checkbox">
                <input type="checkbox" class="message-checkbox" data-index="${originalIndex}">
            </label>
            <div class="result-content selectable">
                ${contentHtml}
                <span class="result-time selectable">时间: ${date.toLocaleString()}</span>
                <span class="result-platform selectable">平台: ${result.platform}</span>
                <span class="result-type selectable">类型: ${result.type}</span>
                <span class="result-msgid selectable">消息ID: ${result.msgId}</span>
            </div>
        `;

        // 添加双击事件监听器
        if (result.type === 'image') {
            const img = resultItem.querySelector('.result-image');
            img.addEventListener('dblclick', () => this.zoomImage(img.src));
        }

        // 支持点击内容区域切换勾选
        const contentDiv = resultItem.querySelector('.result-content');
        const checkbox = resultItem.querySelector('.message-checkbox');
        if (contentDiv && checkbox) {
            contentDiv.addEventListener('click', (e) => {
                // 避免点击真正的 input 时重复切换
                if ((e.target && e.target.closest('input'))) return;
                checkbox.checked = !checkbox.checked;
                // 触发已存在的选择计数/后续逻辑
                this.updateSelectedCount();
            });
        }

        return resultItem;
    },

    getChatDisplayName: async function(chatId) {
        try {
            // 兼容多版本WPP API
            if (typeof WPP !== 'undefined' && WPP.chat) {
                let chatData = null;
                if (typeof WPP.chat.getById === 'function') {
                    chatData = await WPP.chat.getById(chatId);
                } else if (typeof WPP.chat.get === 'function') {
                    chatData = await WPP.chat.get(chatId);
                } else if (typeof WPP.contact?.get === 'function') {
                    chatData = await WPP.contact.get(chatId);
                }
                if (chatData) {
                    const name = chatData.name || chatData.formattedName || chatData.pushname || chatData.displayName;
                    if (chatId.includes('@g.us') || chatData.isGroup) {
                        const memberCount = chatData.groupMetadata ? ` (${chatData.groupMetadata.participants?.length || 0}人)` : '';
                        return `${name || chatId}${memberCount}`;
                    }
                    return name || chatId;
                }
            }
        } catch (error) {
            console.warn('Failed to get chat display name:', error);
        }
        
        // 如果无法获取名称，返回简化的ID
        if (chatId.includes('@g.us')) {
            return `群组 ${chatId.split('@')[0]}`;
        } else if (chatId.includes('@c.us')) {
            return `联系人 ${chatId.split('@')[0]}`;
        }
        return chatId;
    },

    addGroupStyles: function() {
        // 检查是否已添加样式
        if (document.getElementById('grouped-search-styles')) return;
        
        const style = document.createElement('style');
        style.id = 'grouped-search-styles';
        style.textContent = `
            .grouped-search-results {
                max-height: 500px;
                overflow-y: auto;
            }
            
            .global-search-controls {
                background: var(--wa-background-default-hover, #f8f9fa);
                border: 1px solid var(--wa-border-color, #ddd);
                border-radius: 8px;
                padding: 12px 15px;
                margin-bottom: 15px;
                box-shadow: 0 1px 3px rgba(0,0,0,0.1);
            }
            
            .sync-selection-control {
                display: flex;
                align-items: center;
                gap: 10px;
                flex-wrap: wrap;
            }
            
            .sync-checkbox-label {
                display: flex;
                align-items: center;
                gap: 8px;
                cursor: pointer;
                font-weight: 500;
                color: var(--wa-text-primary, #333);
                user-select: none;
            }
            
            .sync-checkbox-label input[type="checkbox"] {
                width: 16px;
                height: 16px;
                accent-color: var(--wa-button-primary-background, #25d366);
            }
            
            .sync-checkmark {
                position: relative;
            }
            
            .sync-help-text {
                color: var(--wa-text-secondary, #666);
                font-size: 0.85em;
                font-style: italic;
            }
            
            .search-group {
                margin-bottom: 15px;
                border: 1px solid var(--wa-border-color, #ddd);
                border-radius: 8px;
                background: var(--wa-background-default, #fff);
                transition: all 0.3s ease;
            }
            
            .search-group:hover {
                box-shadow: 0 2px 8px rgba(0,0,0,0.1);
            }
            
            .group-header {
                display: flex;
                justify-content: space-between;
                align-items: center;
                padding: 10px 15px;
                background: var(--wa-background-default-hover, #f5f5f5);
                border-bottom: 1px solid var(--wa-border-color, #ddd);
                border-radius: 7px 7px 0 0;
                position: sticky;
                top: 0;
                z-index: 10;
            }
            
            .search-group.collapsed .group-header {
                border-radius: 7px;
                border-bottom: none;
            }
            
            .group-info {
                display: flex;
                align-items: center;
                gap: 8px;
                flex: 1;
            }
            
            .group-toggle {
                background: none;
                border: none;
                cursor: pointer;
                padding: 4px;
                border-radius: 4px;
                color: var(--wa-text-primary, #333);
                transition: background-color 0.2s;
            }
            
            .group-toggle:hover {
                background: var(--wa-button-primary-background, #25d366);
                color: white;
            }
            
            .group-name {
                font-weight: bold;
                color: var(--wa-text-primary, #333);
                cursor: pointer;
            }
            
            .group-count {
                color: var(--wa-text-secondary, #666);
                font-size: 0.9em;
            }
            
            .group-actions {
                display: flex;
                gap: 5px;
            }
            
            .group-select-all, .group-select-none {
                padding: 4px 8px;
                border: 1px solid var(--wa-button-primary-background, #25d366);
                border-radius: 4px;
                cursor: pointer;
                font-size: 0.85em;
                transition: all 0.2s;
            }
            
            .group-select-all {
                background: var(--wa-button-primary-background, #25d366);
                color: white;
            }
            
            .group-select-all:hover {
                background: var(--wa-button-primary-hover, #128c7e);
            }
            
            .group-select-none {
                background: transparent;
                color: var(--wa-button-primary-background, #25d366);
            }
            
            .group-select-none:hover {
                background: var(--wa-button-primary-background, #25d366);
                color: white;
            }
            
            .group-messages {
                transition: all 0.3s ease;
            }
            
            .search-group .search-results-list {
                margin: 0;
                padding: 0;
            }
            
            .search-group .search-result-item {
                border-bottom: 1px solid var(--wa-border-color, #eee);
                padding: 10px 15px;
                margin: 0;
            }
            
            .search-group .search-result-item:last-child {
                border-bottom: none;
                border-radius: 0 0 7px 7px;
            }
            
            .search-group .search-result-item:hover {
                background: var(--wa-background-default-hover, #f9f9f9);
            }
            
            .toggle-icon {
                transition: transform 0.2s ease;
            }
            
            /* 同步选择时的高亮效果 */
            .search-result-item.sync-highlight {
                background: rgba(37, 211, 102, 0.1) !important;
                border-left: 3px solid var(--wa-button-primary-background, #25d366);
                animation: syncPulse 0.5s ease-in-out;
            }
            
            @keyframes syncPulse {
                0% { transform: scale(1); }
                50% { transform: scale(1.02); }
                100% { transform: scale(1); }
            }
        `;
        document.head.appendChild(style);
    },

    // 新增：获取消息的标准化内容用于匹配
    getMessageNormalizedContent: function(result) {
        let content = '';
        if (result.type === 'image' && result.caption) {
            content = result.caption.trim();
        } else if (result.content) {
            content = result.content.trim();
        }
        
        // 标准化：移除多余空格、转为小写
        return content.toLowerCase().replace(/\s+/g, ' ').trim();
    },

    // 新增：查找所有相同内容的消息
    findSimilarMessages: function(targetResult, allResults) {
        const targetContent = this.getMessageNormalizedContent(targetResult);
        if (!targetContent) return [];

        return allResults.filter(result => {
            if (result.originalIndex === targetResult.originalIndex) return false; // 排除自己
            const currentContent = this.getMessageNormalizedContent(result);
            return currentContent === targetContent;
        });
    },
 
    addGroupedMultiSelectFeature: function(resultsContainer) {
        let isSelecting = false;
        let lastChecked = null;

        resultsContainer.addEventListener('mousedown', () => {
            isSelecting = true;
        });

        document.addEventListener('mouseup', () => {
            isSelecting = false;
        });

        resultsContainer.addEventListener('mouseover', (e) => {
            if (isSelecting) {
                const checkbox = e.target.querySelector('input[type="checkbox"]') || 
                                e.target.closest('.search-result-item')?.querySelector('input[type="checkbox"]');
                if (checkbox && checkbox.classList.contains('message-checkbox')) {
                    checkbox.checked = !checkbox.checked;
                    
                    // 如果启用了同步选择，处理相同消息
                    this.handleSyncSelection(checkbox, resultsContainer);
                    this.updateSelectedCount();
                }
            }
        });

        resultsContainer.addEventListener('click', (e) => {
            const checkbox = e.target.querySelector('input[type="checkbox"]') || 
                            e.target.closest('.search-result-item')?.querySelector('input[type="checkbox"]');
            if (checkbox && checkbox.classList.contains('message-checkbox')) {
                if (e.shiftKey && lastChecked) {
                    // 在同一群组内进行范围选择
                    const currentGroup = checkbox.closest('.search-group');
                    const lastGroup = lastChecked.closest('.search-group');
                    
                    if (currentGroup === lastGroup) {
                        // 同一群组内的范围选择
                        const groupCheckboxes = Array.from(currentGroup.querySelectorAll('.message-checkbox'));
                        const start = groupCheckboxes.indexOf(lastChecked);
                        const end = groupCheckboxes.indexOf(checkbox);
                        const min = Math.min(start, end);
                        const max = Math.max(start, end);
                        
                        groupCheckboxes.slice(min, max + 1).forEach(cb => {
                            cb.checked = checkbox.checked;
                            // 为范围内的每个checkbox处理同步选择
                            this.handleSyncSelection(cb, resultsContainer);
                        });
                    } else {
                        // 跨群组选择：选择两个群组之间的所有消息
                        const allGroups = Array.from(resultsContainer.querySelectorAll('.search-group'));
                        const startGroupIndex = allGroups.indexOf(lastGroup);
                        const endGroupIndex = allGroups.indexOf(currentGroup);
                        const minGroupIndex = Math.min(startGroupIndex, endGroupIndex);
                        const maxGroupIndex = Math.max(startGroupIndex, endGroupIndex);
                        
                        for (let i = minGroupIndex; i <= maxGroupIndex; i++) {
                            const group = allGroups[i];
                            const groupCheckboxes = group.querySelectorAll('.message-checkbox');
                            groupCheckboxes.forEach(cb => {
                                cb.checked = checkbox.checked;
                                // 为范围内的每个checkbox处理同步选择
                                this.handleSyncSelection(cb, resultsContainer);
                            });
                        }
                    }
                } else {
                    // 单个选择时处理同步选择
                    this.handleSyncSelection(checkbox, resultsContainer);
                }
                lastChecked = checkbox;
                this.updateSelectedCount();
            }
        });
    },

    // 新增：处理同步选择逻辑
    handleSyncSelection: function(checkbox, resultsContainer) {
        const syncCheckbox = document.getElementById('syncSelectionCheckbox');
        if (!syncCheckbox || !syncCheckbox.checked) return;

        const resultItem = checkbox.closest('.search-result-item');
        if (!resultItem) return;

        const dataIndex = checkbox.getAttribute('data-index');
        if (!this.searchResults || !this.searchResults[dataIndex]) return;

        const currentResult = this.searchResults[dataIndex];
        const normalized = this.getMessageNormalizedContent(currentResult);
        if (!normalized) return;

        // 计算当前结果在其群组内的出现次序（第N次）
        const rank = this.getOccurrenceRank(currentResult.chatId, normalized, currentResult.originalIndex);
        if (rank === null) return;

        // 同步选择功能已取消：不再联动其他群组
    },

    // 构建“相同文本第N次出现”的映射
    buildOccurrenceMap: function(groupedResults) {
        this.occurrenceMap = {};
        Object.entries(groupedResults).forEach(([chatId, chatResults]) => {
            // 按时间从早到晚排序，计算出现序号
            const sorted = [...chatResults].sort((a, b) => a.timestamp - b.timestamp);
            const mapByContent = {};
            sorted.forEach(result => {
                const key = this.getMessageNormalizedContent(result);
                if (!key) return;
                if (!mapByContent[key]) mapByContent[key] = [];
                mapByContent[key].push(result.originalIndex);
            });
            this.occurrenceMap[chatId] = mapByContent;
        });
    },

    // 获取某消息在其群内相同文本的出现次序（0-based）
    getOccurrenceRank: function(chatId, normalizedContent, originalIndex) {
        if (!this.occurrenceMap || !this.occurrenceMap[chatId] || !this.occurrenceMap[chatId][normalizedContent]) return null;
        const arr = this.occurrenceMap[chatId][normalizedContent];
        const pos = arr.indexOf(originalIndex);
        return pos === -1 ? null : pos;
    },

    // 查找所有群中相同文本的第N次出现对应的 originalIndex 列表
    findNthOccurrenceIndicesAcrossChats: function(normalizedContent, rank) {
        if (!this.occurrenceMap) return [];
        const indices = [];
        Object.entries(this.occurrenceMap).forEach(([chatId, byContent]) => {
            const arr = byContent[normalizedContent];
            if (arr && arr.length > rank) {
                indices.push(arr[rank]);
            }
        });
        return indices;
    },

    // 空输入时：拉取最近N条消息
    fetchRecentMessagesForChats: async function(chatIds, count = 10) {
        const results = [];
        for (const rawId of chatIds) {
            const chatId = this.formatRecipient(rawId);
            try {
                const messages = await WPP.chat.getMessages(chatId, { count });
                // 使用 Promise.all 来并行转换所有消息的 messageId
                const processedMessages = await Promise.all(
                    messages.map(async (message, idx) => {
                        if (!message || !message.id || !message.id._serialized) return null;
                        const content = message.body || '';
                        // 转换 messageId 为 @lid 格式
                        const lidMessageId = await this.convertMessageIdToLid(message.id._serialized);
                        return {
                            chatId: chatId,
                            msgId: lidMessageId,
                            content: content,
                            caption: message.caption || '',
                            timestamp: message.t * 1000,
                            platform: (function(){ try { return WPP.chat.getPlatformFromMessage(message.id._serialized); } catch(e){ return 'unknown'; } })(),
                            type: message.type || 'unknown',
                            messageIndex: idx
                        };
                    })
                );
                // 过滤掉 null 值
                results.push(...processedMessages.filter(m => m !== null));
            } catch (e) {
                console.error('获取最近消息失败', chatId, e);
            }
        }
        // 与 findMessagesInMultipleChats 一致，按时间降序
        return results.sort((a, b) => b.timestamp - a.timestamp).map((r, index) => {
            r.originalIndex = index;
            return r;
        });
    },

    getImageData: async function(msgId) {
        try {
            // 转换 messageId 为 @lid 格式
            const lidMessageId = await this.convertMessageIdToLid(msgId);
            const msg = await WPP.chat.getMessageById(lidMessageId);
            if (msg && msg.type === 'image') {
                const buffer = await WPP.chat.downloadMedia(msg);
                return buffer.toString('base64');
            }
        } catch (error) {
            console.error('Error getting image data:', error);
        }
        return null;
    },

    
    updateSelectedCount: function() {
        const selectedCount = document.querySelectorAll('.message-checkbox:checked').length;
        const countDisplay = document.getElementById('selectedMessagesCount');
        const selectMessagesBtn = document.getElementById('selectMessagesBtn');
        if (countDisplay) {
            countDisplay.textContent = `已选择 ${selectedCount} 条消息`;
        }
        if (selectMessagesBtn) {
            selectMessagesBtn.style.display = selectedCount > 0 ? 'inline-block' : 'none';
        }
    },

    selectMultipleMessages: function() {
        const selectedMessages = [];
        const checkboxes = document.querySelectorAll('.message-checkbox:checked');
        checkboxes.forEach(checkbox => {
            const index = parseInt(checkbox.dataset.index);
            selectedMessages.push(this.searchResults[index]);
        });

        if (selectedMessages.length === 0) {
            this.showToast('请至少选择一条消息');
            return;
        }

        // 扩展为跨群组选择：根据相同文本与出现次序，补全其他群组相同序号的消息
        try {
            const grouped = this.groupResultsByChat(this.searchResults);
            this.buildOccurrenceMap(grouped);
            const toAdd = new Map();
            for (const msg of selectedMessages) {
                const normalized = this.getMessageNormalizedContent(msg);
                if (!normalized) continue;
                const rank = this.getOccurrenceRank(msg.chatId, normalized, msg.originalIndex);
                if (rank === null) continue;
                const indices = this.findNthOccurrenceIndicesAcrossChats(normalized, rank);
                indices.forEach(idx => {
                    const m = this.searchResults[idx];
                    if (m) toAdd.set(idx, m);
                });
            }
            // 合并并去重
            const merged = [...selectedMessages, ...Array.from(toAdd.values())];
            const uniqueById = new Map();
            merged.forEach(m => uniqueById.set(m.msgId, m));
            this.selectedMessages = Array.from(uniqueById.values());
        } catch (e) {
            console.warn('跨群组补全选择失败:', e);
            this.selectedMessages = selectedMessages;
        }

        document.querySelector('.search-modal').remove();
        this.showMessageActions();

        // 更新选中消息数量的显示
        const selectedCountSpan = document.getElementById('selectedMessagesCount');
        if (selectedCountSpan) {
            selectedCountSpan.textContent = `已选择 ${this.selectedMessages.length} 条消息`;
        }

        // 显示引用消息的复选框
        const quoteMessageCheckbox = document.getElementById('quoteMessageCheckbox');
        if (quoteMessageCheckbox) {
            quoteMessageCheckbox.parentElement.style.display = 'block';
        }

        this.showToast(`已选择 ${this.selectedMessages.length} 条消息`);
    },

    showMessageActions: function() {
        const actionsContainer = document.getElementById('messageActions');
        actionsContainer.style.display = 'block';
        actionsContainer.innerHTML = `
            <button id="editMessagesBtn">编辑消息</button>
            <button id="deleteMessagesBtn">删除消息</button>
            <button id="pinMessagesBtn">置顶消息</button>
            <button id="unpinMessagesBtn">取消置顶</button>
            <button id="getReactionsBtn">获取所有反应</button>
            <button id="addReactionBtn">添加反应</button>
            <button id="getMessageACKBtn">获取消息ACK</button>
        `;
    
        document.getElementById('editMessagesBtn').addEventListener('click', () => this.editMessages());
        document.getElementById('deleteMessagesBtn').addEventListener('click', () => this.deleteMessages());
        document.getElementById('pinMessagesBtn').addEventListener('click', () => this.pinMessages());
        document.getElementById('unpinMessagesBtn').addEventListener('click', () => this.unpinMessages());
        document.getElementById('getReactionsBtn').addEventListener('click', () => this.getMessageReactions());
        document.getElementById('addReactionBtn').addEventListener('click', () => this.addReactionToMessages());
        document.getElementById('getMessageACKBtn').addEventListener('click', () => this.getMessageACK()); // 添加这一行
    },

    getMessageReactions: async function() {
        if (!this.selectedMessages || this.selectedMessages.length === 0) {
            this.showToast('请先选择消息');
            return;
        }
    
        const reactionsResults = [];
        
        // 并行获取所有消息的反应
        const reactionPromises = this.selectedMessages.map(async (message) => {
            try {
                // 转换 messageId 为 @lid 格式
                const lidMessageId = await this.convertMessageIdToLid(message.msgId);
                const reactions = await WPP.chat.getReactions(lidMessageId);
                reactionsResults.push({ msgId: lidMessageId, reactions: reactions });
            } catch (error) {
                console.error(`获取消息反应失败: ${message.msgId}`, error);
            }
        });
    
        await Promise.all(reactionPromises);
        this.displayReactionsResults(reactionsResults);
    },

    displayReactionsResults: function(results) {
        const modalOverlay = document.createElement('div');
        modalOverlay.className = 'modal-overlay';
        
        const modalContent = document.createElement('div');
        modalContent.className = 'modal-content';
        modalContent.innerHTML = `
            <h3>消息反应结果</h3>
            <div id="reactionsResults"></div>
            <button id="closeReactionsModal">关闭</button>
        `;
        
        modalOverlay.appendChild(modalContent);
        document.body.appendChild(modalOverlay);
    
        const resultsContainer = document.getElementById('reactionsResults');
        results.forEach(result => {
            const messageDiv = document.createElement('div');
            messageDiv.className = 'reaction-message';
            messageDiv.innerHTML = `
                <h4>消息ID: ${result.msgId}</h4>
                <p>我的反应: ${result.reactions.reactionByMe ? result.reactions.reactionByMe.reactionText : '无'}</p>
                <h5>所有反应:</h5>
            `;
    
            const reactionsList = document.createElement('ul');
            result.reactions.reactions.forEach(reaction => {
                const reactionItem = document.createElement('li');
                reactionItem.textContent = `${reaction.aggregateEmoji} (${reaction.senders.length}人)`;
                reactionsList.appendChild(reactionItem);
            });
    
            messageDiv.appendChild(reactionsList);
            resultsContainer.appendChild(messageDiv);
        });
    
        document.getElementById('closeReactionsModal').addEventListener('click', () => {
            document.body.removeChild(modalOverlay);
        });
    },

    addReactionToMessages: function() {
        if (!this.selectedMessages || this.selectedMessages.length === 0) {
            this.showToast('请先选择消息');
            return;
        }
    
        // WhatsApp 默认反应 emoji
        const defaultEmojis = ['👍', '❤️', '😂', '😮', '😢', '🙏'];
        
        // 更多常用 emoji，按分类组织
        const moreEmojis = {
            '😊 表情': ['😀', '😃', '😄', '😁', '😆', '🥹', '😅', '🤣', '🥲', '😊', '😇', '🙂', '😉', '😌', '😍', '🥰', '😘', '😋', '😛', '🤪', '😜', '🤑', '🤗', '🤭', '🤫', '🤔', '🤐', '😐', '😑', '😏', '🙄', '😬', '😮‍💨', '🤥', '😌', '😔', '😪', '🤤', '😴', '😷', '🤒', '🤕', '🥴', '😵', '🤯', '🥳', '🥸', '😎', '🤓', '😭', '😱', '😨', '😰', '😥', '😓', '🫣', '🤭', '🫢', '🫡', '🤫', '🫠', '🥱', '😤', '😡', '🤬', '😈', '👿', '💀', '☠️', '💩', '🤡', '👹', '👺', '👻', '👽', '🤖'],
            '👋 手势': ['👋', '🤚', '🖐️', '✋', '🖖', '👌', '🤌', '🤏', '✌️', '🤞', '🫰', '🤟', '🤘', '🤙', '👈', '👉', '👆', '🖕', '👇', '☝️', '🫵', '👍', '👎', '✊', '👊', '🤛', '🤜', '👏', '🙌', '🫶', '👐', '🤲', '🤝', '🙏', '✍️', '💪', '🦾', '🦵', '🦶', '👂', '👃', '👀', '👁️', '👅', '👄', '🫦', '💋'],
            '❤️ 心形': ['❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '🤍', '🤎', '💔', '❣️', '💕', '💞', '💓', '💗', '💖', '💘', '💝', '❤️‍🔥', '❤️‍🩹', '🩷', '🩵', '🩶'],
            '🎉 庆祝': ['🎉', '🎊', '🎁', '🎂', '🍰', '🧁', '🎈', '🎀', '🏆', '🥇', '🥈', '🥉', '🏅', '🎖️', '⭐', '🌟', '✨', '💫', '🔥', '💥', '💯', '✅', '❌', '⭕', '❗', '❓', '💡', '🔔', '📢'],
            '🐱 动物': ['🐶', '🐱', '🐭', '🐹', '🐰', '🦊', '🐻', '🐼', '🐨', '🐯', '🦁', '🐮', '🐷', '🐸', '🐵', '🙈', '🙉', '🙊', '🐔', '🐧', '🐦', '🐤', '🦆', '🦅', '🦉', '🦇', '🐺', '🐗', '🐴', '🦄', '🐝', '🪱', '🐛', '🦋', '🐌', '🐞', '🐜', '🪰', '🪲', '🪳', '🦟', '🦗', '🕷️', '🦂', '🐢', '🐍', '🦎', '🦖', '🦕', '🐙', '🦑', '🦐', '🦞', '🦀', '🐡', '🐠', '🐟', '🐬', '🐳', '🐋', '🦈', '🐊', '🐅', '🐆', '🦓', '🦍', '🦧', '🦣', '🐘', '🦛', '🦏', '🐪', '🐫', '🦒', '🦘', '🦬', '🐃', '🐂', '🐄', '🐎', '🐖', '🐏', '🐑', '🦙', '🐐', '🦌', '🐕', '🐩', '🦮', '🐕‍🦺', '🐈', '🐈‍⬛', '🪶', '🐓', '🦃', '🦤', '🦚', '🦜', '🦢', '🦩', '🕊️', '🐇', '🦝', '🦨', '🦡', '🦫', '🦦', '🦥', '🐁', '🐀', '🐿️', '🦔'],
            '🍔 食物': ['🍎', '🍐', '🍊', '🍋', '🍌', '🍉', '🍇', '🍓', '🫐', '🍈', '🍒', '🍑', '🥭', '🍍', '🥥', '🥝', '🍅', '🍆', '🥑', '🥦', '🥬', '🥒', '🌶️', '🫑', '🌽', '🥕', '🫒', '🧄', '🧅', '🥔', '🍠', '🥐', '🥯', '🍞', '🥖', '🥨', '🧀', '🥚', '🍳', '🧈', '🥞', '🧇', '🥓', '🥩', '🍗', '🍖', '🦴', '🌭', '🍔', '🍟', '🍕', '🫓', '🥪', '🥙', '🧆', '🌮', '🌯', '🫔', '🥗', '🥘', '🫕', '🍝', '🍜', '🍲', '🍛', '🍣', '🍱', '🥟', '🦪', '🍤', '🍙', '🍚', '🍘', '🍥', '🥠', '🥮', '🍢', '🍡', '🍧', '🍨', '🍦', '🥧', '🧁', '🍰', '🎂', '🍮', '🍭', '🍬', '🍫', '🍿', '🍩', '🍪', '🌰', '🥜', '🍯', '🥛', '🍼', '🫖', '☕', '🍵', '🧃', '🥤', '🧋', '🍶', '🍺', '🍻', '🥂', '🍷', '🥃', '🍸', '🍹', '🧉', '🍾', '🧊'],
            '⚽ 活动': ['⚽', '🏀', '🏈', '⚾', '🥎', '🎾', '🏐', '🏉', '🥏', '🎱', '🪀', '🏓', '🏸', '🏒', '🏑', '🥍', '🏏', '🪃', '🥅', '⛳', '🪁', '🏹', '🎣', '🤿', '🥊', '🥋', '🎽', '🛹', '🛼', '🛷', '⛸️', '🥌', '🎿', '⛷️', '🏂', '🪂', '🏋️', '🤼', '🤸', '🤺', '⛹️', '🤾', '🏌️', '🏇', '🧘', '🏄', '🏊', '🤽', '🚣', '🧗', '🚵', '🚴', '🎪', '🎭', '🎨', '🎬', '🎤', '🎧', '🎼', '🎹', '🥁', '🪘', '🎷', '🎺', '🪗', '🎸', '🪕', '🎻', '🎲', '♟️', '🎯', '🎳', '🎮', '🎰', '🧩']
        };
        
        const emojiSelector = document.createElement('div');
        emojiSelector.className = 'emoji-selector';
        emojiSelector.style.cssText = `
            position: fixed;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%);
            background-color: white;
            border-radius: 10px;
            padding: 15px;
            box-shadow: 0 0 20px rgba(0,0,0,0.3);
            z-index: 1000;
            max-width: 380px;
            max-height: 80vh;
            overflow-y: auto;
        `;
        
        // 默认 emoji 区域
        const defaultSection = document.createElement('div');
        defaultSection.style.cssText = `
            display: flex;
            flex-wrap: wrap;
            justify-content: center;
            align-items: center;
            padding-bottom: 10px;
            border-bottom: 1px solid #eee;
            margin-bottom: 10px;
        `;
    
        defaultEmojis.forEach(emoji => {
            const emojiButton = document.createElement('button');
            emojiButton.textContent = emoji;
            emojiButton.style.cssText = `
                font-size: 28px;
                margin: 5px;
                cursor: pointer;
                background: none;
                border: none;
                transition: transform 0.1s;
            `;
            emojiButton.onmouseover = () => emojiButton.style.transform = 'scale(1.2)';
            emojiButton.onmouseout = () => emojiButton.style.transform = 'scale(1)';
            emojiButton.onclick = () => this.sendReactionToSelectedMessages(emoji);
            defaultSection.appendChild(emojiButton);
        });
        emojiSelector.appendChild(defaultSection);
        
        // 更多 emoji 展开按钮
        const expandButton = document.createElement('button');
        expandButton.innerHTML = '更多 emoji ▼';
        expandButton.style.cssText = `
            width: 100%;
            padding: 8px;
            margin-bottom: 10px;
            cursor: pointer;
            background-color: #f5f5f5;
            border: 1px solid #ddd;
            border-radius: 5px;
            font-size: 14px;
            color: #666;
            transition: background-color 0.2s;
        `;
        expandButton.onmouseover = () => expandButton.style.backgroundColor = '#e8e8e8';
        expandButton.onmouseout = () => expandButton.style.backgroundColor = '#f5f5f5';
        emojiSelector.appendChild(expandButton);
        
        // 更多 emoji 容器（默认隐藏）
        const moreContainer = document.createElement('div');
        moreContainer.style.cssText = `
            display: none;
            max-height: 300px;
            overflow-y: auto;
            border: 1px solid #eee;
            border-radius: 5px;
            margin-bottom: 10px;
            scrollbar-width: thin;
            scrollbar-color: #25D366 transparent;
        `;
        
        // 按分类添加 emoji
        Object.entries(moreEmojis).forEach(([category, emojis]) => {
            const categoryDiv = document.createElement('div');
            categoryDiv.style.cssText = `
                padding: 8px;
                border-bottom: 1px solid #f0f0f0;
            `;
            
            const categoryTitle = document.createElement('div');
            categoryTitle.textContent = category;
            categoryTitle.style.cssText = `
                font-size: 12px;
                color: #888;
                margin-bottom: 5px;
                font-weight: bold;
            `;
            categoryDiv.appendChild(categoryTitle);
            
            const emojiGrid = document.createElement('div');
            emojiGrid.style.cssText = `
                display: flex;
                flex-wrap: wrap;
            `;
            
            emojis.forEach(emoji => {
                const emojiBtn = document.createElement('button');
                emojiBtn.textContent = emoji;
                emojiBtn.style.cssText = `
                    font-size: 22px;
                    width: 36px;
                    height: 36px;
                    margin: 2px;
                    cursor: pointer;
                    background: none;
                    border: none;
                    border-radius: 5px;
                    transition: background-color 0.1s, transform 0.1s;
                `;
                emojiBtn.onmouseover = () => {
                    emojiBtn.style.backgroundColor = '#f0f0f0';
                    emojiBtn.style.transform = 'scale(1.1)';
                };
                emojiBtn.onmouseout = () => {
                    emojiBtn.style.backgroundColor = 'transparent';
                    emojiBtn.style.transform = 'scale(1)';
                };
                emojiBtn.onclick = () => this.sendReactionToSelectedMessages(emoji);
                emojiGrid.appendChild(emojiBtn);
            });
            
            categoryDiv.appendChild(emojiGrid);
            moreContainer.appendChild(categoryDiv);
        });
        
        emojiSelector.appendChild(moreContainer);
        
        // 展开/收缩切换
        let isExpanded = false;
        expandButton.onclick = (e) => {
            e.stopPropagation();
            isExpanded = !isExpanded;
            moreContainer.style.display = isExpanded ? 'block' : 'none';
            expandButton.innerHTML = isExpanded ? '收起 emoji ▲' : '更多 emoji ▼';
        };
        
        // 自定义输入区域
        const customSection = document.createElement('div');
        customSection.style.cssText = `
            display: flex;
            flex-wrap: wrap;
            justify-content: center;
            align-items: center;
            padding-top: 10px;
            border-top: 1px solid #eee;
        `;
    
        // 添加自定义 emoji 输入框
        const customEmojiInput = document.createElement('input');
        customEmojiInput.type = 'text';
        customEmojiInput.placeholder = '输入 emoji';
        customEmojiInput.maxLength = 20;
        customEmojiInput.style.cssText = `
            font-size: 20px;
            width: 80px;
            margin: 5px;
            padding: 5px 8px;
            border: 1px solid #ccc;
            border-radius: 5px;
        `;
        customSection.appendChild(customEmojiInput);
    
        const customEmojiButton = document.createElement('button');
        customEmojiButton.textContent = '发送';
        customEmojiButton.style.cssText = `
            font-size: 14px;
            margin: 5px;
            padding: 8px 12px;
            cursor: pointer;
            background-color: #25D366;
            color: white;
            border: none;
            border-radius: 5px;
            transition: background-color 0.2s;
        `;
        customEmojiButton.onmouseover = () => customEmojiButton.style.backgroundColor = '#1da851';
        customEmojiButton.onmouseout = () => customEmojiButton.style.backgroundColor = '#25D366';
        customEmojiButton.onclick = () => {
            const customEmoji = customEmojiInput.value.trim();
            if (customEmoji && this.isEmoji(customEmoji)) {
                this.sendReactionToSelectedMessages(customEmoji);
            } else {
                this.showToast('请输入一个有效的 emoji');
            }
        };
        customSection.appendChild(customEmojiButton);
    
        // 添加取消反应按钮
        const cancelReactionButton = document.createElement('button');
        cancelReactionButton.textContent = '取消反应';
        cancelReactionButton.style.cssText = `
            font-size: 14px;
            margin: 5px;
            padding: 8px 12px;
            cursor: pointer;
            background-color: #EA4335;
            color: white;
            border: none;
            border-radius: 5px;
            transition: background-color 0.2s;
        `;
        cancelReactionButton.onmouseover = () => cancelReactionButton.style.backgroundColor = '#d33426';
        cancelReactionButton.onmouseout = () => cancelReactionButton.style.backgroundColor = '#EA4335';
        cancelReactionButton.onclick = () => this.sendReactionToSelectedMessages(false);
        customSection.appendChild(cancelReactionButton);
        
        emojiSelector.appendChild(customSection);
    
        document.body.appendChild(emojiSelector);
    
        // 点击其他地方关闭选择器
        const closeSelector = (e) => {
            if (!emojiSelector.contains(e.target)) {
                document.body.removeChild(emojiSelector);
                document.removeEventListener('click', closeSelector);
            }
        };
        setTimeout(() => document.addEventListener('click', closeSelector), 0);
    },
    
    isEmoji: function(str) {
        // 移除可能的空白字符
        str = str.trim();
        
        if (!str) return false;
        
        // 使用全面的 emoji 正则表达式，支持：
        // - 基本表情符号（😀, ❤️, ⭐ 等）
        // - 带皮肤色调的 emoji（👍🏻, 👋🏽 等）
        // - 带性别修饰符的 emoji
        // - 国旗 emoji（🇨🇳, 🇺🇸 等）
        // - 组合 emoji / ZWJ 序列（👨‍👩‍👧, 👩‍💻 等）
        // - 带变体选择器的 emoji（如 ❤️ vs ❤）
        const emojiRegex = /^(?:[\u{1F300}-\u{1F9FF}]|[\u{2600}-\u{26FF}]|[\u{2700}-\u{27BF}]|[\u{1F600}-\u{1F64F}]|[\u{1F680}-\u{1F6FF}]|[\u{1F1E0}-\u{1F1FF}]|[\u{231A}-\u{231B}]|[\u{23E9}-\u{23F3}]|[\u{23F8}-\u{23FA}]|[\u{25AA}-\u{25AB}]|[\u{25B6}]|[\u{25C0}]|[\u{25FB}-\u{25FE}]|[\u{2614}-\u{2615}]|[\u{2648}-\u{2653}]|[\u{267F}]|[\u{2693}]|[\u{26A1}]|[\u{26AA}-\u{26AB}]|[\u{26BD}-\u{26BE}]|[\u{26C4}-\u{26C5}]|[\u{26CE}]|[\u{26D4}]|[\u{26EA}]|[\u{26F2}-\u{26F3}]|[\u{26F5}]|[\u{26FA}]|[\u{26FD}]|[\u{2702}]|[\u{2705}]|[\u{2708}-\u{270D}]|[\u{270F}]|[\u{2712}]|[\u{2714}]|[\u{2716}]|[\u{271D}]|[\u{2721}]|[\u{2728}]|[\u{2733}-\u{2734}]|[\u{2744}]|[\u{2747}]|[\u{274C}]|[\u{274E}]|[\u{2753}-\u{2755}]|[\u{2757}]|[\u{2763}-\u{2764}]|[\u{2795}-\u{2797}]|[\u{27A1}]|[\u{27B0}]|[\u{27BF}]|[\u{2934}-\u{2935}]|[\u{2B05}-\u{2B07}]|[\u{2B1B}-\u{2B1C}]|[\u{2B50}]|[\u{2B55}]|[\u{3030}]|[\u{303D}]|[\u{3297}]|[\u{3299}]|[\u{00A9}]|[\u{00AE}]|[\u{200D}]|[\u{20E3}]|[\u{FE0F}]|[\u{E0020}-\u{E007F}]|[\u{1F900}-\u{1F9FF}]|[\u{1FA00}-\u{1FA6F}]|[\u{1FA70}-\u{1FAFF}])+$/u;
        
        return emojiRegex.test(str);
    },
    
    sendReactionToSelectedMessages: async function(reaction) {
        let successCount = 0;
        let failCount = 0;
    
        // 并行处理所有消息的反应
        const reactionPromises = this.selectedMessages.map(async (message) => {
            try {
                const chat = await WPP.chat.get(message.chatId);
                if (!chat) {
                    console.error(`未找到聊天: ${message.chatId}`);
                    failCount++;
                    return;
                }
    
                // 转换 messageId 为 @lid 格式
                const lidMessageId = await this.convertMessageIdToLid(message.msgId);
                const msg = await WPP.chat.getMessageById(lidMessageId);
                if (!msg) {
                    console.error(`未找到消息: ${lidMessageId} in chat ${message.chatId}`);
                    failCount++;
                    return;
                }
    
                await WPP.chat.sendReactionToMessage(msg.id._serialized, reaction);
                successCount++;
            } catch (error) {
                console.error(`${reaction ? '添加' : '取消'}对消息 ${message.msgId} 在群组 ${message.chatId} 中的反应失败:`, error);
                failCount++;
            }
        });
    
        await Promise.all(reactionPromises);
        this.showToast(`已成功${reaction ? '为' : '取消'} ${successCount} 条消息${reaction ? '添加反应 ' + reaction : '的反应'}, ${failCount} 条失败`);
        document.querySelector('.emoji-selector').remove();
    },

    getMessageACK: async function() {
        if (!this.selectedMessages || this.selectedMessages.length === 0) {
            this.showToast('请先选择消息');
            return;
        }
    
        const ackResults = [];
        
        // 并行获取所有消息的回执
        const ackPromises = this.selectedMessages.map(async (message) => {
            try {
                // 转换 messageId 为 @lid 格式
                const lidMessageId = await this.convertMessageIdToLid(message.msgId);
                const ackInfo = await WPP.chat.getMessageACK(lidMessageId);
                ackResults.push({ 
                    msgId: lidMessageId, 
                    chatId: message.chatId,
                    ackInfo: ackInfo 
                });
            } catch (error) {
                console.error(`获取消息ACK失败: ${message.msgId}`, error);
            }
        });
    
        await Promise.all(ackPromises);
        await this.displayACKResults(ackResults);
    },

    displayACKResults: async function(results) {
        const modalOverlay = document.createElement('div');
        modalOverlay.className = 'modal-overlay';
        
        const modalContent = document.createElement('div');
        modalContent.className = 'modal-content ack-modal';
        modalContent.innerHTML = `
            <h3>消息ACK结果</h3>
            <div id="ackResults" class="ack-results-container"></div>
            <button id="closeACKModal" class="close-button">关闭</button>
            <button id="exportACKResults" class="export-button">导出参与者ID</button>
        `;
        
        modalOverlay.appendChild(modalContent);
        document.body.appendChild(modalOverlay);
    
        const resultsContainer = document.getElementById('ackResults');
        
        // 处理每个结果
        for (const result of results) {
            const messageDiv = document.createElement('div');
            messageDiv.className = 'ack-message';
            const ackInfo = result.ackInfo;
            
            // 只处理有 readAt 的参与者（已读的）
            const readParticipants = ackInfo.participants.filter(p => p.readAt);
            
            // 获取聊天名称
            let chatName = '未知';
            try {
                if (result.chatId) {
                    const chatInfo = await WPP.contact.get(result.chatId);
                    if (chatInfo && chatInfo.name) {
                        chatName = chatInfo.name;
                    } else {
                        chatName = result.chatId;
                    }
                }
            } catch (error) {
                console.warn(`获取聊天信息失败: ${result.chatId}`, error);
                chatName = result.chatId || '未知';
            }
            
            // 先显示基本信息
            messageDiv.innerHTML = `
                <h4>聊天: ${chatName}</h4>
                <div class="msg-id">消息ID: ${result.msgId}</div>
                <p><strong>ACK状态:</strong> ${this.getACKStatusText(ackInfo.ack)}</p>
                <p><strong>已读人数:</strong> ${readParticipants.length}</p>
                <p><strong>待阅读数:</strong> ${ackInfo.readRemaining}</p>
                <h5>已读参与者:</h5>
                <ul class="participants-list" data-msg-id="${result.msgId.replace(/[^a-zA-Z0-9]/g, '_')}">
                    ${readParticipants.length === 0 ? '<li>无已读参与者</li>' : '<li>正在加载...</li>'}
                </ul>
            `;
            
            resultsContainer.appendChild(messageDiv);
            
            // 如果有已读参与者，异步获取他们的电话号码
            if (readParticipants.length > 0) {
                const readListElement = messageDiv.querySelector(`ul[data-msg-id]`);
                try {
                    const readParticipantsHtml = await Promise.all(
                        readParticipants.map(async (participant) => {
                            let phoneNumber = '未知';
                            let contactName = '';
                            
                            // 将 wid 转换为字符串（可能是对象）
                            let widString = '';
                            if (participant.wid) {
                                if (typeof participant.wid === 'string') {
                                    widString = participant.wid;
                                } else if (participant.wid._serialized) {
                                    widString = participant.wid._serialized;
                                } else if (participant.wid.toString) {
                                    widString = participant.wid.toString();
                                } else {
                                    widString = String(participant.wid);
                                }
                            } else if (participant.id) {
                                // 如果没有 wid，尝试使用 id
                                if (typeof participant.id === 'string') {
                                    widString = participant.id;
                                } else if (participant.id._serialized) {
                                    widString = participant.id._serialized;
                                } else if (participant.id.toString) {
                                    widString = participant.id.toString();
                                } else {
                                    widString = String(participant.id);
                                }
                            }
                            
                            try {
                                if (widString && widString.includes('@lid')) {
                                    const lidEntry = await WPP.contact.getPnLidEntry(widString);
                                    if (lidEntry && lidEntry.phoneNumber) {
                                        // 优先使用 id，如果没有则从 _serialized 中提取
                                        phoneNumber = lidEntry.phoneNumber.id || 
                                                     (lidEntry.phoneNumber._serialized ? lidEntry.phoneNumber._serialized.replace('@c.us', '') : '未知');
                                    }
                                    if (lidEntry && lidEntry.contact && lidEntry.contact.pushname) {
                                        contactName = lidEntry.contact.pushname;
                                    }
                                }
                            } catch (error) {
                                console.warn(`获取参与者 ${widString} 的电话号码失败:`, error);
                            }
                            
                            return `
                                <li>
                                    <strong>参与者ID:</strong> ${widString}<br>
                                    <strong>电话号码:</strong> ${phoneNumber}${contactName ? ` (${contactName})` : ''}<br>
                                    <strong>阅读时间:</strong> ${this.formatTimestamp(participant.readAt)}
                                </li>
                            `;
                        })
                    );
                    
                    readListElement.innerHTML = readParticipantsHtml.join('');
                } catch (error) {
                    console.error('加载参与者信息失败:', error);
                    readListElement.innerHTML = '<li>加载失败，请重试</li>';
                }
            }
        }
    
        document.getElementById('closeACKModal').addEventListener('click', () => {
            document.body.removeChild(modalOverlay);
        });
    
        document.getElementById('exportACKResults').addEventListener('click', () => {
            this.exportParticipantsIds(results);
        });
    },
    
    exportParticipantsIds: function(results) {
        let exportData = '';
        results.forEach(result => {
            const readParticipants = result.ackInfo.participants.filter(p => p.readAt);
            exportData += `消息ID: ${result.msgId}\n`;
            exportData += '已读参与者ID:\n';
            readParticipants.forEach(participant => {
                exportData += `${participant.wid}\n`;
            });
            exportData += '\n';
        });
    
        const blob = new Blob([exportData], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'participants_ids.txt';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    },
    
    getACKStatusText: function(ack) {
        const ackStatus = {
            0: '待发送',
            1: '已发送',
            2: '已送达',
            3: '已阅读',
            4: '已播放'
        };
        return ackStatus[ack] || '未知状态';
    },
    
    formatTimestamp: function(timestamp) {
        if (!timestamp) return '未知';
        return new Date(timestamp * 1000).toLocaleString();
    },

    quoteMessages: async function() {
        if (!this.selectedMessages || this.selectedMessages.length === 0) return;
        let quotedContent = '';
        for (const message of this.selectedMessages) {
            // 转换 messageId 为 @lid 格式
            const lidMessageId = await this.convertMessageIdToLid(message.msgId);
            const content = await WPP.chat.getQuotedMsgContent(lidMessageId);
            quotedContent += `> ${content}\n\n`;
        }
        document.getElementById('messageContent').value = quotedContent + document.getElementById('messageContent').value;
    },
    
    editMessages: function() {
        if (!this.selectedMessages || this.selectedMessages.length === 0) return;
        
        const firstMessage = this.selectedMessages[0];
        const isImageMessage = firstMessage.type === 'image';
        
        const modalOverlay = document.createElement('div');
        modalOverlay.className = 'modal-overlay';
        
        const modalContent = document.createElement('div');
        modalContent.className = 'modal-content edit-message-modal';
        
        let modalHTML = `
            <h3>编辑消息 ${this.selectedMessages.length > 1 ? `(共${this.selectedMessages.length}条)` : ''}</h3>
        `;
        
        if (isImageMessage) {
            // 图片消息编辑界面
            modalHTML += `
                <div class="edit-image-container">
                    <div class="image-preview-section">
                        <div class="image-preview-wrapper">
                            <img id="editImagePreview" src="data:image/jpeg;base64,${firstMessage.content}" alt="图片预览" class="edit-image-preview">
                        </div>
                    </div>
                    <div class="caption-edit-section">
                        <label for="editCaptionTextarea">图片描述:</label>
                        <textarea id="editCaptionTextarea" class="edit-caption-textarea" placeholder="输入图片描述...">${this.escapeHtml(firstMessage.caption || '')}</textarea>
                    </div>
                </div>
            `;
        } else {
            // 文本消息编辑界面
            modalHTML += `
                <textarea id="editMessageTextarea" class="edit-message-textarea">${this.escapeHtml(firstMessage.content)}</textarea>
            `;
        }
        
        modalHTML += `
            <div class="modal-buttons">
                <button id="saveEditButton" class="primary-button">保存</button>
                <button id="cancelEditButton" class="secondary-button">取消</button>
            </div>
        `;
        
        modalContent.innerHTML = modalHTML;
        modalOverlay.appendChild(modalContent);
        document.body.appendChild(modalOverlay);
        
        // 添加样式
        this.addEditMessageStyles();
        
        // 绑定事件
        this.bindEditMessageEvents(modalOverlay, isImageMessage);
    },
    
    addEditMessageStyles: function() {
        if (document.getElementById('edit-message-styles')) return;
        
        const style = document.createElement('style');
        style.id = 'edit-message-styles';
        style.textContent = `
            .edit-message-modal {
                max-width: 600px;
                max-height: 80vh;
                overflow-y: auto;
            }
            
            .edit-image-container {
                display: flex;
                flex-direction: column;
                gap: 15px;
            }
            
            .image-preview-section {
                display: flex;
                justify-content: center;
            }
            
                         .image-preview-wrapper {
                 position: relative;
                 max-width: 400px;
                 border: 2px solid #ddd;
                 border-radius: 8px;
                 overflow: hidden;
             }
             
             .edit-image-preview {
                 width: 100%;
                 height: auto;
                 max-height: 300px;
                 object-fit: contain;
                 display: block;
             }
             
             .image-info {
                 position: absolute;
                 bottom: 0;
                 left: 0;
                 right: 0;
                 background: rgba(0, 0, 0, 0.8);
                 padding: 8px;
             }
             
             .image-note {
                 color: #fff;
                 font-size: 12px;
                 margin: 0;
                 text-align: center;
             }
            
            .caption-edit-section {
                display: flex;
                flex-direction: column;
                gap: 8px;
            }
            
            .caption-edit-section label {
                font-weight: bold;
                color: #333;
            }
            
            .edit-caption-textarea {
                min-height: 100px;
                padding: 10px;
                border: 2px solid #ddd;
                border-radius: 5px;
                resize: vertical;
                font-family: inherit;
            }
            
            .edit-message-textarea {
                min-height: 150px;
                width: 100%;
                padding: 10px;
                border: 2px solid #ddd;
                border-radius: 5px;
                resize: vertical;
                font-family: inherit;
            }
            
            .edit-caption-textarea:focus,
            .edit-message-textarea:focus {
                border-color: #25D366;
                outline: none;
            }
            
            body[data-panel-theme="dark"] .edit-caption-textarea,
            body[data-panel-theme="dark"] .edit-message-textarea {
                background: #2a2a2a;
                color: #e6e6e6;
                border-color: #555;
            }
            
            body[data-panel-theme="dark"] .caption-edit-section label {
                color: #e6e6e6;
            }
        `;
        document.head.appendChild(style);
    },
    
    bindEditMessageEvents: function(modalOverlay, isImageMessage) {
        const saveButton = document.getElementById('saveEditButton');
        const cancelButton = document.getElementById('cancelEditButton');
        
        // 保存按钮事件
        saveButton.onclick = async () => {
            let successCount = 0;
            let failCount = 0;
            
            if (isImageMessage) {
                const newCaption = document.getElementById('editCaptionTextarea').value;
                
                // 处理图片消息编辑 - 只编辑caption
                const editPromises = this.selectedMessages.map(async (message) => {
                    try {
                        // 转换 messageId 为 @lid 格式
                        const lidMessageId = await this.convertMessageIdToLid(message.msgId);
                        await WPP.chat.editMessage(lidMessageId, newCaption);
                        successCount++;
                    } catch (error) {
                        console.error(`编辑图片描述失败: ${message.msgId}`, error);
                        failCount++;
                    }
                });
                
                await Promise.all(editPromises);
            } else {
                const newContent = document.getElementById('editMessageTextarea').value;
                
                // 处理文本消息编辑
                const editPromises = this.selectedMessages.map(async (message) => {
                    try {
                        // 转换 messageId 为 @lid 格式
                        const lidMessageId = await this.convertMessageIdToLid(message.msgId);
                        await WPP.chat.editMessage(lidMessageId, newContent);
                        successCount++;
                    } catch (error) {
                        console.error(`编辑消息失败: ${message.msgId}`, error);
                        failCount++;
                    }
                });
                
                await Promise.all(editPromises);
            }
            
            this.showToast(`成功编辑 ${successCount} 条消息${failCount > 0 ? `，${failCount} 条失败` : ''}`);
            document.body.removeChild(modalOverlay);
        };
        
        // 取消按钮事件
        cancelButton.onclick = () => {
            document.body.removeChild(modalOverlay);
        };
        
        // 设置焦点
        if (isImageMessage) {
            document.getElementById('editCaptionTextarea').focus();
        } else {
            document.getElementById('editMessageTextarea').focus();
        }
    },
    

    
    deleteMessages: async function() {
        if (!this.selectedMessages || this.selectedMessages.length === 0) return;
    
        const totalMessages = this.selectedMessages.length;
        if (!confirm(`确定要删除 ${totalMessages} 条消息吗？`)) {
            return;
        }
    
        let totalSuccess = 0;
        let totalFail = 0;
    
        // 创建进度显示元素
        const progressDiv = document.createElement('div');
        progressDiv.className = 'delete-progress';
        progressDiv.style.cssText = `
            position: fixed;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%);
            background: white;
            padding: 20px;
            border-radius: 8px;
            box-shadow: 0 2px 10px rgba(0,0,0,0.2);
            z-index: 1000;
            min-width: 300px;
        `;
        document.body.appendChild(progressDiv);
    
        const updateProgress = () => {
            const progress = ((totalSuccess + totalFail) / totalMessages * 100).toFixed(1);
            progressDiv.innerHTML = `
                <h4>删除进度</h4>
                <p>总进度: ${progress}%</p>
                <p>成功: ${totalSuccess}</p>
                <p>失败: ${totalFail}</p>
                <p>剩余: ${totalMessages - (totalSuccess + totalFail)}</p>
            `;
        };
    
        try {
            // 一条一条删除消息，每次删除后等待800ms
            for (const message of this.selectedMessages) {
                try {
                    // 转换 messageId 为 @lid 格式
                    const lidMessageId = await this.convertMessageIdToLid(message.msgId);
                    await WPP.chat.deleteMessage(message.chatId, lidMessageId, true, true);
                    totalSuccess++;
                } catch (error) {
                    console.error(`删除消息失败: ${message.msgId} in chat ${message.chatId}`, error);
                    totalFail++;
                }
                
                updateProgress();
                // 固定等待800ms
                await new Promise(resolve => setTimeout(resolve, 800));
            }
    
            const finalMessage = totalFail === 0 
                ? `成功删除所有 ${totalSuccess} 条消息` 
                : `已删除 ${totalSuccess} 条消息，${totalFail} 条删除失败`;
            
            this.showToast(finalMessage, 3000);
    
        } catch (error) {
            console.error('删除操作失败:', error);
            this.showToast('删除操作发生错误', 3000);
        } finally {
            // 显示最终结果2秒后关闭进度窗口
            await new Promise(resolve => setTimeout(resolve, 2000));
            document.body.removeChild(progressDiv);
        }
    
    },    
    
    checkMessageExists: async function(chatId, msgId) {
        try {
            // 转换 messageId 为 @lid 格式
            const lidMessageId = await this.convertMessageIdToLid(msgId);
            const msg = await WPP.chat.getMessageById(lidMessageId);
            return msg != null;
        } catch (error) {
            console.warn(`Message check failed for ${msgId} in ${chatId}:`, error);
            return false;
        }
    },
    

    pinMessages: async function() {
        if (!this.selectedMessages || this.selectedMessages.length === 0) return;
        
        let successCount = 0;
        let failCount = 0;
        const totalMessages = this.selectedMessages.length;
        
        this.showToast(`正在置顶 ${totalMessages} 条消息...`);
    
        // 并行处理所有消息的置顶
        const pinPromises = this.selectedMessages.map(async (message) => {
            try {
                // 转换 messageId 为 @lid 格式
                const lidMessageId = await this.convertMessageIdToLid(message.msgId);
                await WPP.chat.pinMsg(lidMessageId, true, 2592000);
                successCount++;
            } catch (error) {
                failCount++;
                console.error(`置顶消息失败: ${message.msgId}`, error);
            }
        });
    
        await Promise.all(pinPromises);
    
        if (successCount > 0) {
            this.showToast(`成功置顶 ${successCount} 条消息${failCount > 0 ? `，${failCount} 条失败` : ''}`, 3000);
        } else {
            this.showToast(`置顶失败，请检查消息和权限`, 3000);
        }
    },
    
    // 取消置顶优化
    unpinMessages: async function() {
        if (!this.selectedMessages || this.selectedMessages.length === 0) return;
        
        let successCount = 0;
        let failCount = 0;
        const totalMessages = this.selectedMessages.length;
        
        this.showToast(`正在取消置顶 ${totalMessages} 条消息...`);
    
        // 并行处理所有消息的取消置顶
        const unpinPromises = this.selectedMessages.map(async (message) => {
            try {
                // 转换 messageId 为 @lid 格式
                const lidMessageId = await this.convertMessageIdToLid(message.msgId);
                await WPP.chat.pinMsg(lidMessageId, false);
                successCount++;
            } catch (error) {
                failCount++;
                console.error(`取消置顶消息失败: ${message.msgId}`, error);
            }
        });
    
        await Promise.all(unpinPromises);
    
        if (successCount > 0) {
            this.showToast(`成功取消置顶 ${successCount} 条消息${failCount > 0 ? `，${failCount} 条失败` : ''}`, 3000);
        } else {
            this.showToast(`取消置顶失败，请检查消息和权限`, 3000);
        }
    },

    applyTextSelectionStyle: function(element) {
        const styleId = 'custom-text-selection-style';
        let styleElement = document.getElementById(styleId);
        
        if (!styleElement) {
            styleElement = document.createElement('style');
            styleElement.id = styleId;
            document.head.appendChild(styleElement);
        }
    
        const customStyle = `
            input[type="text"], input[type="number"], textarea {
                --selection-background: #25d366;
                --selection-color: #fff;
            }
            input[type="text"]::selection, input[type="number"]::selection, textarea::selection {
                background-color: var(--selection-background) !important;
                color: var(--selection-color) !important;
            }
            input[type="text"]::-moz-selection, input[type="number"]::-moz-selection, textarea::-moz-selection {
                background-color: var(--selection-background) !important;
                color: var(--selection-color) !important;
            }
        `;
    
        styleElement.textContent = customStyle;
    },

    handleMentionAllChange: async function(event) {
        const isChecked = event.target.checked;
        const recipientIds = this.parseRecipients(document.getElementById('recipientIds').value);
        
        if (isChecked) {
            this.mentionedLists = {};
            for (const recipientId of recipientIds) {
                if (recipientId.endsWith('@g.us')) {
                    try {
                        const participants = await WPP.group.getParticipants(recipientId);
                        this.mentionedLists[recipientId] = participants.map(p => p.id._serialized);
                    } catch (error) {
                        console.error(`Failed to get participants for group ${recipientId}:`, error);
                    }
                }
            }
        } else {
            this.mentionedLists = null;
        }
    },    

    initialize: function () {
        this.reset();
        // 添加深色模式支持
        this.addDarkModeSupport();
        this.bindEvents();
    },

    addDarkModeSupport: function() {
        const darkStyleId = 'chatFunctions-dark-styles';
        // 移除之前的样式以确保更新
        const existingStyle = document.getElementById(darkStyleId);
        if (existingStyle) {
            existingStyle.remove();
        }
        
        const darkStyle = document.createElement('style');
        darkStyle.id = darkStyleId;
        darkStyle.textContent = `
            body[data-panel-theme="dark"] #chatFunctions {
                background-color: var(--wa-panel-background);
                color: var(--wa-panel-text-primary);
            }
            
            body[data-panel-theme="dark"] #chatFunctions .panel-section,
            body[data-panel-theme="dark"] #chatFunctions .delay-section,
            body[data-panel-theme="dark"] #chatFunctions .attachment-section,
            body[data-panel-theme="dark"] #chatFunctions #contactCardInputs {
                background-color: var(--wa-panel-background-lighter);
                color: var(--wa-panel-text-primary);
                border-color: var(--wa-panel-border-color);
            }
            
            body[data-panel-theme="dark"] #chatFunctions .id-tag {
                background-color: var(--wa-panel-background-lighter);
                color: var(--wa-panel-text-primary);
                border-color: var(--wa-panel-border-color);
            }
            
            body[data-panel-theme="dark"] #chatFunctions .id-tag:hover {
                background-color: var(--wa-panel-hover-background);
            }
            
            body[data-panel-theme="dark"] #chatFunctions .recipient-ids-header {
                background-color: var(--wa-panel-background-lighter);
                color: var(--wa-panel-text-primary);
            }
            
            body[data-panel-theme="dark"] #chatFunctions .toggle-button {
                color: var(--wa-panel-text-primary);
            }
            
            body[data-panel-theme="dark"] #chatFunctions .search-input,
            body[data-panel-theme="dark"] #chatFunctions .delay-input,
            body[data-panel-theme="dark"] #chatFunctions .contact-input {
                background-color: var(--search-input-bg);
                color: var(--search-input-color);
                border-color: var(--search-input-border);
            }
            
            body[data-panel-theme="dark"] #chatFunctions .button-normal {
                background-color: var(--wa-panel-background-lighter);
                color: var(--wa-panel-text-primary);
                border-color: var(--wa-panel-border-color);
            }
            
            body[data-panel-theme="dark"] #chatFunctions .button-primary {
                background-color: var(--wa-panel-accent-color);
                color: #ffffff;
            }
            
            body[data-panel-theme="dark"] #chatFunctions #messageContent {
                background-color: var(--search-input-bg);
                color: var(--search-input-color);
                border-color: var(--search-input-border);
            }
            
            body[data-panel-theme="dark"] #chatFunctions .clear-button {
                color: var(--wa-panel-text-secondary);
            }
            
            body[data-panel-theme="dark"] #chatFunctions .clear-button:hover {
                background-color: var(--wa-panel-hover-background);
                color: var(--wa-panel-text-primary);
            }
            
            body[data-panel-theme="dark"] .modal-overlay {
                background-color: var(--modal-overlay-bg);
            }
            
            body[data-panel-theme="dark"] .modal-content {
                background-color: var(--modal-content-bg);
                color: var(--modal-content-color);
                border: 1px solid var(--modal-content-border);
                box-shadow: 0 4px 20px var(--modal-content-shadow);
            }
            
            body[data-panel-theme="dark"] .modal-content h3 {
                color: var(--wa-panel-accent-color);
            }
            
            body[data-panel-theme="dark"] #editMessageTextarea {
                background-color: var(--search-input-bg);
                color: var(--search-input-color);
                border-color: var(--search-input-border);
            }
            
            body[data-panel-theme="dark"] .search-modal {
                background-color: var(--modal-overlay-bg);
            }
            
            body[data-panel-theme="dark"] .modal-content.search-content {
                background-color: var(--modal-content-bg);
                color: var(--modal-content-color);
                border: 1px solid var(--modal-content-border);
            }
            
            body[data-panel-theme="dark"] .search-input-container input {
                background-color: var(--search-input-bg);
                color: var(--search-input-color);
                border-color: var(--search-input-border);
            }
            
            body[data-panel-theme="dark"] .search-result-item {
                background-color: var(--search-result-bg);
                color: var(--search-result-color);
                border: 1px solid var(--search-result-border);
            }
            
            body[data-panel-theme="dark"] .search-result-item:hover {
                background-color: var(--search-result-hover-bg);
            }
            
            body[data-panel-theme="dark"] .result-time, 
            body[data-panel-theme="dark"] .result-platform, 
            body[data-panel-theme="dark"] .result-type, 
            body[data-panel-theme="dark"] .result-msgid, 
            body[data-panel-theme="dark"] .result-chatid {
                color: var(--wa-panel-text-secondary);
            }
            
            body[data-panel-theme="dark"] #chatFunctions .toast-notification {
                background-color: var(--toast-notification-bg);
                color: var(--toast-notification-color);
                box-shadow: 0 4px 12px var(--toast-notification-shadow);
            }
            
            body[data-panel-theme="dark"] #chatFunctions .attachment-preview {
                background-color: var(--wa-panel-background);
                border-color: var(--wa-panel-border-color);
                box-shadow: 0 2px 5px rgba(0, 0, 0, 0.2);
            }
            
            body[data-panel-theme="dark"] #chatFunctions .attachment-preview span {
                color: var(--wa-panel-text-primary);
            }
            
            body[data-panel-theme="dark"] #chatFunctions .current-id-tag {
                background-color: var(--wa-panel-selected-background);
                color: var(--wa-panel-text-primary);
            }
            
            body[data-panel-theme="dark"] #chatFunctions .current-id-tag .matching-tag {
                color: var(--wa-panel-accent-color);
            }
            
            body[data-panel-theme="dark"] #chatFunctions .current-id-tag .current-ids {
                color: var(--wa-panel-text-secondary);
            }
            
            body[data-panel-theme="dark"] #chatFunctions .attachment-section {
                background-color: var(--wa-panel-background-deep);
                color: var(--wa-panel-text-primary);
                border-color: var(--wa-panel-border-color);
                box-shadow: 0 2px 5px rgba(0, 0, 0, 0.15);
            }
            
            body[data-panel-theme="dark"] #chatFunctions .chat-textarea {
                background-color: var(--wa-panel-input-background);
                color: var(--wa-panel-input-text);
                border-color: var(--wa-panel-border-color);
            }
            
            body[data-panel-theme="dark"] #chatFunctions .chat-textarea::placeholder {
                color: var(--wa-panel-text-secondary);
            }
            
            body[data-panel-theme="dark"] #chatFunctions .remove-attachment {
                background-color: rgba(40, 40, 40, 0.7);
                color: var(--wa-panel-text-primary);
            }
            
            /* common-message深色模式样式 */
            body[data-panel-theme="dark"] #chatFunctions .common-message {
                background-color: var(--wa-panel-background-lighter);
                color: var(--wa-panel-text-primary);
                border: 1px solid var(--wa-panel-border-color);
            }
            
            body[data-panel-theme="dark"] #chatFunctions .common-message:hover {
                background-color: var(--wa-panel-hover-background);
            }
            
            body[data-panel-theme="dark"] #chatFunctions .message-content {
                color: var(--wa-panel-text-primary);
            }
            
            body[data-panel-theme="dark"] #chatFunctions .edit-icon {
                color: var(--wa-panel-accent-color);
            }
            
            /* file-input-wrapper深色模式样式 */
            body[data-panel-theme="dark"] #chatFunctions .file-input-wrapper {
                background-color: var(--wa-panel-background-lighter);
                border-color: var(--wa-panel-border-color);
            }
            
            body[data-panel-theme="dark"] #chatFunctions .file-input-wrapper input[type="file"] {
                color: var(--wa-panel-text-primary);
                background-color: var(--wa-panel-input-background);
                border-color: var(--wa-panel-border-color);
            }
            

            
            /* common-cards-grid深色模式样式 */
            body[data-panel-theme="dark"] #chatFunctions .common-cards {
                background-color: var(--wa-panel-background-deep);
                border-color: var(--wa-panel-border-color);
            }
            
            body[data-panel-theme="dark"] #chatFunctions .common-cards-grid {
                background-color: var(--wa-panel-background-deep);
            }
            
            body[data-panel-theme="dark"] #chatFunctions .common-card {
                background-color: var(--wa-panel-background-lighter);
                color: var(--wa-panel-text-primary);
                border: 1px solid var(--wa-panel-border-color);
                box-shadow: 0 1px 3px rgba(0, 0, 0, 0.2);
            }
            
            body[data-panel-theme="dark"] #chatFunctions .common-card:hover {
                background-color: var(--wa-panel-hover-background);
                box-shadow: 0 4px 8px rgba(0, 0, 0, 0.3);
            }
            
            body[data-panel-theme="dark"] #chatFunctions .contact-name {
                color: var(--wa-panel-accent-color);
            }
            
            body[data-panel-theme="dark"] #chatFunctions .contact-id,
            body[data-panel-theme="dark"] #chatFunctions .contact-list {
                color: var(--wa-panel-text-secondary);
            }
            
            body[data-panel-theme="dark"] #contactList .contact-item {
                background-color: var(--wa-panel-background);
                border-color: var(--wa-panel-border-color);
            }
            
            body[data-panel-theme="dark"] #contactList .contact-item:hover {
                background-color: var(--wa-panel-hover-background);
            }
            
            body[data-panel-theme="dark"] #contactList .search-result-count {
                background-color: var(--wa-panel-background-deep);
                color: var(--wa-panel-text-primary);
                border-color: var(--wa-panel-border-color);
            }
            
            body[data-panel-theme="dark"] #contactSearch {
                background-color: var(--search-input-bg);
                color: var(--search-input-color);
                border-color: var(--search-input-border);
            }
            
            /* 添加contactsList和selected-contacts-grid的深色模式样式 */
            body[data-panel-theme="dark"] #contactsList {
                background-color: var(--wa-panel-background);
                color: var(--wa-panel-text-primary);
                border-color: var(--wa-panel-border-color);
            }
            
            body[data-panel-theme="dark"] #contactsList .contact-item {
                background-color: var(--wa-panel-background-lighter);
                color: var(--wa-panel-text-primary);
                border: 1px solid var(--wa-panel-border-color);
            }
            
            body[data-panel-theme="dark"] #contactsList .contact-item:hover {
                background-color: var(--wa-panel-hover-background);
            }
            
            body[data-panel-theme="dark"] .selected-contacts-grid {
                background-color: var(--wa-panel-background-deep);
                color: var(--wa-panel-text-primary);
            }
            
            body[data-panel-theme="dark"] .selected-contacts-grid .selected-contact-item {
                background-color: var(--wa-panel-background-lighter);
                color: var(--wa-panel-text-primary);
                border: 1px solid var(--wa-panel-border-color);
            }
            
            body[data-panel-theme="dark"] .selected-contacts-grid .selected-contact-item:hover {
                background-color: var(--wa-panel-hover-background);
            }
            
            body[data-panel-theme="dark"] .selected-contacts-grid .selected-contact-item span {
                color: var(--wa-panel-text-primary);
            }
            
            /* 确保深色模式下所有输入框都有正确的样式 */
            body[data-panel-theme="dark"] #chatFunctions input,
            body[data-panel-theme="dark"] #chatFunctions textarea,
            body[data-panel-theme="dark"] #chatFunctions select {
                background-color: var(--wa-panel-input-background);
                color: var(--wa-panel-input-text);
                border-color: var(--wa-panel-border-color);
            }
            
            body[data-panel-theme="dark"] #chatFunctions input::placeholder,
            body[data-panel-theme="dark"] #chatFunctions textarea::placeholder {
                color: var(--wa-panel-text-secondary);
            }
        `;
        document.head.appendChild(darkStyle);
        
        // 检查当前主题并立即应用样式
        const currentTheme = document.body.getAttribute('data-panel-theme');
        if (currentTheme === 'dark') {
            // 立即应用样式到特定的元素
            this.applyDarkStylesDirectly();
        }
    },
    
    applyDarkStylesDirectly: function() {
        // 获取当前需要立即应用样式的元素
        const contactsList = document.getElementById('contactsList');
        if (contactsList) {
            contactsList.style.backgroundColor = 'var(--wa-panel-background)';
            contactsList.style.color = 'var(--wa-panel-text-primary)';
            contactsList.style.borderColor = 'var(--wa-panel-border-color)';
            // 对contactsList中的所有子元素应用样式
            const contactItems = contactsList.querySelectorAll('.contact-item');
            contactItems.forEach(item => {
                item.style.backgroundColor = 'var(--wa-panel-background-lighter)';
                item.style.color = 'var(--wa-panel-text-primary)';
                item.style.border = '1px solid var(--wa-panel-border-color)';
            });
        }
        
        const selectedContactsGrid = document.querySelector('.selected-contacts-grid');
        if (selectedContactsGrid) {
            selectedContactsGrid.style.backgroundColor = 'var(--wa-panel-background-deep)';
            selectedContactsGrid.style.color = 'var(--wa-panel-text-primary)';
            // 对selectedContactsGrid中的所有子元素应用样式
            const selectedItems = selectedContactsGrid.querySelectorAll('.selected-contact-item');
            selectedItems.forEach(item => {
                item.style.backgroundColor = 'var(--wa-panel-background-lighter)';
                item.style.color = 'var(--wa-panel-text-primary)';
                item.style.border = '1px solid var(--wa-panel-border-color)';
                
                // 应用到span元素
                const spans = item.querySelectorAll('span');
                spans.forEach(span => {
                    span.style.color = 'var(--wa-panel-text-primary)';
                });
            });
        }
        
        // 直接应用到common-message元素
        const commonMessages = document.querySelectorAll('.common-message');
        commonMessages.forEach(el => {
            el.style.backgroundColor = 'var(--wa-panel-background-lighter)';
            el.style.color = 'var(--wa-panel-text-primary)';
            el.style.border = '1px solid var(--wa-panel-border-color)';
            
            // 应用到message-content元素
            const messageContent = el.querySelector('.message-content');
            if (messageContent) {
                messageContent.style.color = 'var(--wa-panel-text-primary)';
            }
            
            // 应用到edit-icon元素
            const editIcon = el.querySelector('.edit-icon');
            if (editIcon) {
                editIcon.style.color = 'var(--wa-panel-accent-color)';
            }
        });
        
        // 直接应用到file-input-wrapper元素
        const fileInputWrappers = document.querySelectorAll('.file-input-wrapper');
        fileInputWrappers.forEach(el => {
            el.style.backgroundColor = 'var(--wa-panel-background-lighter)';
            el.style.borderColor = 'var(--wa-panel-border-color)';
            
            // 应用到input元素
            const inputs = el.querySelectorAll('input[type="file"]');
            inputs.forEach(input => {
                input.style.color = 'var(--wa-panel-text-primary)';
                input.style.backgroundColor = 'var(--wa-panel-input-background)';
                input.style.borderColor = 'var(--wa-panel-border-color)';
            });
            
        });
        
        // 直接应用到common-cards和common-cards-grid元素
        const commonCards = document.querySelectorAll('.common-cards');
        commonCards.forEach(el => {
            el.style.backgroundColor = 'var(--wa-panel-background-deep)';
            el.style.borderColor = 'var(--wa-panel-border-color)';
            
            // 查找并应用到common-cards-grid
            const commonCardsGrids = el.querySelectorAll('.common-cards-grid');
            commonCardsGrids.forEach(grid => {
                grid.style.backgroundColor = 'var(--wa-panel-background-deep)';
                
                // 应用到common-card
                const commonCards = grid.querySelectorAll('.common-card');
                commonCards.forEach(card => {
                    card.style.backgroundColor = 'var(--wa-panel-background-lighter)';
                    card.style.color = 'var(--wa-panel-text-primary)';
                    card.style.border = '1px solid var(--wa-panel-border-color)';
                    card.style.boxShadow = '0 1px 3px rgba(0, 0, 0, 0.2)';
                    
                    // 应用到contact-name和contact-id
                    const contactNames = card.querySelectorAll('.contact-name');
                    contactNames.forEach(name => {
                        name.style.color = 'var(--wa-panel-accent-color)';
                    });
                    
                    const contactIds = card.querySelectorAll('.contact-id, .contact-list');
                    contactIds.forEach(id => {
                        id.style.color = 'var(--wa-panel-text-secondary)';
                    });
                });
            });
        });
        
        // 应用到所有输入元素
        const allInputs = document.querySelectorAll('#chatFunctions input, #chatFunctions textarea, #chatFunctions select');
        allInputs.forEach(input => {
            input.style.backgroundColor = 'var(--wa-panel-input-background)';
            input.style.color = 'var(--wa-panel-input-text)';
            input.style.borderColor = 'var(--wa-panel-border-color)';
        });
    },

    reset: function() {
        // 重置所有状态
        this.isCancelled = false;
        this.isPaused = false;
        this.currentDelayTimeout = null;
        this.currentAnimationFrame = null;
        this.currentDelayTimer = null;
        this.currentIntervalId = null;
        this.currentSendPromise = null;
        this.cancelCheckInterval = null;
        this.currentDelayPromise = null;
        this.selectedMessages = [];
        this.searchResults = [];
        this.isSearchCancelled = false;
        this.contacts = null;
        this.contactsSearchIndex = null;
        this.lastContactsUpdateTime = 0;
        this.contactsUpdateInterval = 30 * 60 * 1000; // 30分钟更新一次
        this.delayIntervals = {};
        this.frequentCards = [];
        this.commonMessages = ['Hello', 'How are you?', 'Thank you'];
        this.idTags = {};
        this.contactIds = [];
        this.frequentChats = [];
        this.mentionedLists = {};
    },

    // 去除开头和结尾空行的方法
    trimEdgeEmptyLines: function(str) {
        return str.replace(/^(\s*\n)+|((\r?\n)+\s*)+$/g, '');
    },
};


window.ChatFunctions = ChatFunctions;