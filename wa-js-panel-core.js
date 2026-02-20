const IDBHelper = {
    db: null,

    open: function(dbName, version) {
        return new Promise((resolve, reject) => {
            const request = indexedDB.open(dbName, version);
            request.onerror = event => {
                console.error("IndexedDB error:", event.target.error);
                // 如果是版本错误，尝试删除数据库并重新创建
                if (event.target.error.name === 'VersionError') {
                    console.log("Attempting to delete and recreate database...");
                    indexedDB.deleteDatabase(dbName).onsuccess = () => {
                        this.open(dbName, version).then(resolve).catch(reject);
                    };
                } else {
                    reject("IndexedDB error: " + event.target.error);
                }
            };
            request.onsuccess = event => {
                this.db = event.target.result;
                resolve(this.db);
            };
            request.onupgradeneeded = event => {
                const db = event.target.result;
                if (!db.objectStoreNames.contains("chatData")) {
                    db.createObjectStore("chatData", { keyPath: "id" });
                }
                if (!db.objectStoreNames.contains("settings")) {
                    db.createObjectStore("settings", { keyPath: "id" });
                }
                // 新增：持久化发送队列对象仓库，专用于存储待发送任务与二进制Blob
                if (!db.objectStoreNames.contains("sendQueue")) {
                    db.createObjectStore("sendQueue", { keyPath: "id" });
                }
            };
        });
    },

    clear: function(storeName) {
        return new Promise((resolve, reject) => {
            if (!this.db) {
                resolve();
                return;
            }
            try {
                const transaction = this.db.transaction([storeName], "readwrite");
                const store = transaction.objectStore(storeName);
                const request = store.clear();
                
                request.onerror = event => reject("Clear error: " + event.target.error);
                request.onsuccess = () => resolve();
            } catch (error) {
                console.error("Error clearing store:", error);
                resolve(); // 即使出错也继续执行
            }
        });
    },

    clearChatFunctionsData: async function() {
        try {
            const data = await this.get("chatData", "chatFunctionsData");
            if (data) {
                // 清除特定字段
                if (data.frequentChats) delete data.frequentChats;
                // 保存更新后的数据
                await this.save("chatData", data);
            }
        } catch (error) {
            console.error("Error clearing chat functions data:", error);
        }
    },

    save: function(storeName, data) {
        return new Promise((resolve, reject) => {
            if (!this.db) {
                console.warn("Database not initialized, cannot save data");
                resolve(null);
                return;
            }
            try {
                const transaction = this.db.transaction([storeName], "readwrite");
                const store = transaction.objectStore(storeName);
                const request = store.put(data);
                request.onerror = event => reject("Save error: " + event.target.error);
                request.onsuccess = event => resolve(event.target.result);
            } catch (error) {
                console.error("Error during save:", error);
                reject(error);
            }
        });
    },

    get: function(storeName, key) {
        return new Promise((resolve, reject) => {
            if (!this.db) {
                console.warn("Database not initialized, cannot get data");
                resolve(null);
                return;
            }
            try {
                const transaction = this.db.transaction([storeName], "readonly");
                const store = transaction.objectStore(storeName);
                const request = store.get(key);
                request.onerror = event => reject("Get error: " + event.target.error);
                request.onsuccess = event => resolve(event.target.result);
            } catch (error) {
                console.error("Error during get:", error);
                reject(error);
            }
        });
    },

    // 新增：获取对象仓库内全部记录
    getAll: function(storeName) {
        return new Promise((resolve, reject) => {
            if (!this.db) {
                console.warn("Database not initialized, cannot getAll data");
                resolve([]);
                return;
            }
            try {
                const transaction = this.db.transaction([storeName], "readonly");
                const store = transaction.objectStore(storeName);
                const request = store.getAll();
                request.onerror = event => reject("GetAll error: " + event.target.error);
                request.onsuccess = event => resolve(event.target.result || []);
            } catch (error) {
                console.error("Error during getAll:", error);
                reject(error);
            }
        });
    },

    // 新增：删除指定主键
    delete: function(storeName, key) {
        return new Promise((resolve, reject) => {
            if (!this.db) {
                console.warn("Database not initialized, cannot delete data");
                resolve(false);
                return;
            }
            try {
                const transaction = this.db.transaction([storeName], "readwrite");
                const store = transaction.objectStore(storeName);
                const request = store.delete(key);
                request.onerror = event => reject("Delete error: " + event.target.error);
                request.onsuccess = () => resolve(true);
            } catch (error) {
                console.error("Error during delete:", error);
                reject(error);
            }
        });
    }
};

// 添加ModuleController控制器
const ModuleController = {
    modules: {},
    initialized: false,
    readyCallbacks: [],

    // 注册模块
    register: function(name, module) {
        console.log(`Registering module: ${name}`);
        this.modules[name] = {
            module: module,
            initialized: false,
            loading: false
        };
        return this;
    },

    // 初始化所有模块
    initAll: async function() {
        if (this.initialized) return;

        console.log('ModuleController: 开始初始化所有模块...');
        const moduleNames = Object.keys(this.modules);
        
        for (const name of moduleNames) {
            await this.initModule(name);
        }
        
        this.initialized = true;
        console.log('ModuleController: 所有模块初始化完成');
        
        // 触发所有就绪回调
        this.readyCallbacks.forEach(callback => callback());
        
        return this;
    },

    // 初始化单个模块
    initModule: async function(name) {
        const moduleInfo = this.modules[name];
        if (!moduleInfo || moduleInfo.initialized || moduleInfo.loading) return;

        try {
            moduleInfo.loading = true;
            console.log(`ModuleController: 初始化模块 ${name}...`);
            
            if (moduleInfo.module.init && typeof moduleInfo.module.init === 'function') {
                await moduleInfo.module.init();
            }
            
            moduleInfo.initialized = true;
            moduleInfo.loading = false;
            console.log(`ModuleController: 模块 ${name} 初始化完成`);
        } catch (error) {
            moduleInfo.loading = false;
            console.error(`ModuleController: 初始化模块 ${name} 失败:`, error);
        }
    },

    // 检查模块是否初始化
    isModuleInitialized: function(name) {
        return this.modules[name]?.initialized || false;
    },

    // 添加就绪回调
    onReady: function(callback) {
        if (this.initialized) {
            callback();
        } else {
            this.readyCallbacks.push(callback);
        }
    }
};

(function(global) {
    const WA_JS_Panel = {
        initialized: false,
        currentActiveTab: 'chatTab',
        isDragging: false,
        offsetX: 0,
        offsetY: 0,
        isPanelHovered: false,
        panelVisibility: { mode: 'show', opacity: 0.4 },
        frequentCards: [],
        themeMode: 'system', // 默认跟随系统主题

        handleOutsideClick: function(event) {
            const panel = document.getElementById('wa-js-panel');
            const mainButton = document.getElementById('wa-js-main-button');
            
            if (!panel || event.target === mainButton) {
                return;
            }

            if (!panel.contains(event.target) && !mainButton.contains(event.target)) {
                const visibilityConfig = this.panelVisibility || { mode: 'show', opacity: 0.4 };
                
                switch (visibilityConfig.mode) {
                    case 'hide':
                        panel.style.display = 'none';
                        break;
                    case 'transparent':
                        panel.style.opacity = visibilityConfig.opacity;
                        break;
                    case 'show':
                    default:
                        // Do nothing, keep panel visible
                        break;
                }
            }
        },

        handlePanelHover: function(isHovered) {
            this.isPanelHovered = isHovered;
            const panel = document.getElementById('wa-js-panel');
            const visibilityConfig = this.panelVisibility || { mode: 'show', opacity: 0.4 };
            
            if (panel && visibilityConfig.mode === 'transparent') {
                panel.style.opacity = isHovered ? '1' : visibilityConfig.opacity;
                panel.style.transition = 'opacity 0.3s ease';
            }
        },

        init: async function() {
            if (this.initialized) {
                console.log("Panel already initialized");
                return;
            }
            
            try {
                // 绑定方法
                this.togglePanel = this.togglePanel.bind(this);
                this.createPanel = this.createPanel.bind(this);
                this.toggleSection = this.toggleSection.bind(this);
                this.initializePanelFunctions = this.initializePanelFunctions.bind(this);
                this.onDragStart = this.onDragStart.bind(this);
                this.onDragMove = this.onDragMove.bind(this);
                this.onDragEnd = this.onDragEnd.bind(this);
                this.handleMarkAllRead = this.handleMarkAllRead.bind(this);
                this.handleOutsideClick = this.handleOutsideClick.bind(this);
                this.handlePanelHover = this.handlePanelHover.bind(this);
                this.initThemeDetection = this.initThemeDetection.bind(this);
                this.applyTheme = this.applyTheme.bind(this);
                this.applySystemTheme = this.applySystemTheme.bind(this);
                this.addThemeStyles = this.addThemeStyles.bind(this);

                // 检查版本
                const expirationDate = new Date('2046-02-24');
                if (new Date() > expirationDate) {
                    this.showVersionExpiredDialog();
                    return;
                }

                // 等待 WPP 加载完成
                if (!window.WPP) {
                    throw new Error('WPP module not loaded');
                }

                // 等待 webpack 准备就绪
                await new Promise((resolve) => {
                    if (window.WPP.webpack.isReady) {
                        resolve();
                    } else {
                        window.WPP.webpack.onReady(resolve);
                    }
                });

                // 初始化数据库（版本4：新增 sendQueue 对象仓库）
                await IDBHelper.open("WhatsAppData", 4);
                // 请求持久化存储，尽量避免浏览器在存储压力下清理 IndexedDB
                if (navigator.storage && navigator.storage.persist) {
                    try {
                        const persisted = await navigator.storage.persist();
                        console.log('Storage persist granted:', persisted);
                    } catch (e) {
                        console.warn('Request storage.persist() failed:', e);
                    }
                }
                
                // 清除 chatFunctionsData 中的特定数据
                await IDBHelper.clearChatFunctionsData();
                this.frequentCards = []; // 重置 frequentCards

                // 添加样式
                if (!document.head) {
                    throw new Error('document.head is not available');
                }
                this.addGlobalStyles();
                this.addThemeStyles();
                this.initThemeDetection();

                // 创建主按钮和面板
                this.createMainButton();
                
                // 移除任何可能存在的旧面板
                const existingPanel = document.getElementById('wa-js-panel');
                if (existingPanel) {
                    existingPanel.remove();
                }
                
                await this.createPanel();
                
                // 初始化时隐藏面板
                const panel = document.getElementById('wa-js-panel');
                if (panel) {
                    panel.style.display = 'none';
                    
                    // 添加鼠标进入/离开事件监听器
                    panel.addEventListener('mouseenter', () => this.handlePanelHover(true));
                    panel.addEventListener('mouseleave', () => this.handlePanelHover(false));
                }
                
                // 注册功能模块到控制器
                this.registerModules();
                
                // 统一初始化所有功能模块
                await ModuleController.initAll();
                
                this.initialized = true;

                // 移除可能已存在的点击监听器，以避免重复
                document.removeEventListener('click', this.handleOutsideClick);
                
                // 添加点击监听
                document.addEventListener('click', this.handleOutsideClick.bind(this));
                
            } catch (error) {
                console.error("Error during initialization:", error);
                this.showToast(`初始化失败: ${error.message}`, 5000);
                
                // 如果是模块加载问题，延迟重试
                if (error.message.includes('WPP module not loaded')) {
                    setTimeout(() => {
                        this.init().catch(console.error);
                    }, 2000);
                }
            }
        },

        addGlobalStyles: function() {
            const style = document.createElement('style');
            style.textContent = `
                #wa-js-panel {
                    font-family: Arial, sans-serif;
                    background-color: var(--background-default);
                    border-radius: 8px;
                    box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);
                    position: fixed;
                    top: 60px;
                    right: 10px;
                    width: 450px;
                    max-height: 100vh;
                    overflow-y: auto;
                    z-index: 1000;
                    transition: all 0.3s ease, opacity 0.3s ease;
                    opacity: 1;
                    backdrop-filter: blur(10px);
                    -webkit-backdrop-filter: blur(10px);
                }
                #wa-js-panel.expanded {
                    width: 80vw;
                    max-width: 1200px;
                }
                #wa-js-panel.transparent {
                    background-color: var(--background-default-hover);
                }
                #wa-js-panel:hover {
                    opacity: 1 !important;
                }
                /* Custom slider styles */
                #panelOpacity {
                    -webkit-appearance: none;
                    height: 6px;
                    border-radius: 3px;
                    background: #ddd;
                    outline: none;
                    transition: all 0.2s;
                }
                #panelOpacity::-webkit-slider-thumb {
                    -webkit-appearance: none;
                    appearance: none;
                    width: 16px;
                    height: 16px;
                    border-radius: 50%;
                    background: #25d366;
                    cursor: pointer;
                    transition: all 0.2s;
                }
                #panelOpacity::-webkit-slider-thumb:hover {
                    background: #128c7e;
                    transform: scale(1.1);
                }
                #panelOpacity::-moz-range-thumb {
                    width: 16px;
                    height: 16px;
                    border-radius: 50%;
                    background: #25d366;
                    cursor: pointer;
                    border: none;
                    transition: all 0.2s;
                }
                #panelOpacity::-moz-range-thumb:hover {
                    background: #128c7e;
                    transform: scale(1.1);
                }
                .visibility-option .option-box:hover {
                    transform: translateY(-2px);
                    box-shadow: 0 2px 8px rgba(37, 211, 102, 0.15);
                }
                #wa-js-panel h3 {
                    color: #075e54;
                    border-bottom: 1px solid #ddd;
                    padding-bottom: 10px;
                    margin-top: 0;
                }
                #wa-js-panel button {
                    background-color: #25d366;
                    color: white;
                    border: none;
                    padding: 8px 12px;
                    margin: 5px;
                    border-radius: 4px;
                    cursor: pointer;
                    transition: background-color 0.3s;
                }
                #wa-js-panel button:hover {
                    background-color: #128c7e;
                }
                .tabContent {
                    background-color: white;
                    padding: 15px;
                    border-radius: 0 0 8px 8px;
                }
                #tabButtons {
                    display: flex;
                    justify-content: space-between;
                    background-color: #075e54;
                    border-radius: 8px 8px 0 0;
                    overflow: hidden;
                }
                #tabButtons button {
                    flex-grow: 1;
                    background-color: transparent;
                    color: white;
                    border: none;
                    padding: 10px;
                    cursor: pointer;
                    transition: background-color 0.3s;
                }
                #tabButtons button:hover,
                #tabButtons button.active {
                    background-color: #128c7e;
                }
                #wa-js-main-button {
                    width: 70px;
                    height: 70px;
                    display: flex;
                    justify-content: center;
                    align-items: center;
                    position: fixed;
                    top: 12px;
                    right: 105px;
                    z-index: 999999;
                    cursor: grab;
                    border-radius: 50%;
                    transition: all 0.3s cubic-bezier(0.25, 0.8, 0.25, 1);
                    border: none;
                    padding: 0;
                    -webkit-font-smoothing: antialiased;
                    -moz-osx-font-smoothing: grayscale;
                    backface-visibility: hidden;
                    transform: translateZ(0);
                    will-change: transform;
                    opacity: 0.9;
                    box-shadow: 0 3px 10px rgba(0, 0, 0, 0.15);
                    background-color: transparent;
                    touch-action: none;
                }
                #wa-js-main-button:hover {
                    transform: scale(1.08) translateZ(0);
                    box-shadow: 0 4px 12px rgba(37, 211, 102, 0.3);
                    opacity: 0.8;
                }
                #wa-js-main-button:active {
                    transform: scale(0.96) translateZ(0);
                }
                #wa-js-main-button svg {
                    width: 100%;
                    height: 100%;
                    filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.1));
                }
                @media screen and (-webkit-min-device-pixel-ratio: 2),
                       screen and (min-resolution: 2dppx) {
                    #wa-js-main-button {
                        -webkit-transform: translateZ(0);
                        transform: translateZ(0);
                    }
                }
            `;
            document.head.appendChild(style);
        },

        createMainButton: function() {
            // 先检查是否已存在主按钮，如果存在则移除
            const existingButton = document.getElementById('wa-js-main-button');
            if (existingButton) {
                existingButton.remove();
            }
            
            const mainButton = document.createElement('div');
            mainButton.id = 'wa-js-main-button';
            mainButton.innerHTML = `
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="48" height="48">
                    <circle cx="24" cy="24" r="24" fill="#25D366"/>
                    <path fill="#FFFFFF" d="M35.2,12.8c-3-3-7-4.7-11.2-4.7c-8.7,0-15.9,7.1-15.9,15.9c0,2.8,0.7,5.5,2.1,7.9L8,40l8.3-2.2
                        c2.3,1.3,4.9,1.9,7.6,1.9h0c8.7,0,15.9-7.1,15.9-15.9C39.9,19.8,38.2,15.8,35.2,12.8z M24,35.9L24,35.9c-2.4,0-4.7-0.6-6.7-1.8
                        l-0.5-0.3l-5,1.3l1.3-4.8l-0.3-0.5c-1.3-2.1-2-4.5-2-7c0-7.3,5.9-13.2,13.2-13.2c3.5,0,6.8,1.4,9.3,3.9c2.5,2.5,3.9,5.8,3.9,9.3
                        C37.2,30,31.3,35.9,24,35.9z M31.2,27.2c-0.4-0.2-2.3-1.1-2.7-1.3c-0.4-0.1-0.6-0.2-0.9,0.2c-0.3,0.4-1,1.3-1.3,1.5
                        c-0.2,0.3-0.5,0.3-0.9,0.1c-0.4-0.2-1.7-0.6-3.3-2c-1.2-1.1-2-2.4-2.3-2.8c-0.2-0.4,0-0.6,0.2-0.8c0.2-0.2,0.4-0.5,0.6-0.7
                        c0.2-0.2,0.3-0.4,0.4-0.7c0.1-0.3,0.1-0.5-0.1-0.7c-0.1-0.2-0.9-2.1-1.2-2.9c-0.3-0.8-0.6-0.6-0.9-0.7c-0.2,0-0.5,0-0.7,0
                        c-0.3,0-0.7,0.1-1.1,0.5c-0.4,0.4-1.4,1.4-1.4,3.3c0,1.9,1.4,3.8,1.6,4c0.2,0.3,2.9,4.4,7,6.2c4.1,1.8,4.1,1.2,4.8,1.1
                        c0.7-0.1,2.3-0.9,2.6-1.8c0.3-0.9,0.3-1.7,0.2-1.8C31.9,27.5,31.6,27.4,31.2,27.2z"/>
                </svg>
            `;
            mainButton.addEventListener('click', this.togglePanel);
            
            // 解绑之前可能存在的事件监听器
            document.removeEventListener('mousemove', this.onDragMove);
            document.removeEventListener('mouseup', this.onDragEnd);
            
            // 重新绑定拖动事件监听器（鼠标）
            mainButton.addEventListener('mousedown', this.onDragStart);
            document.addEventListener('mousemove', this.onDragMove);
            document.addEventListener('mouseup', this.onDragEnd);
            
            // 触摸设备支持
            mainButton.addEventListener('touchstart', this.onTouchStart, {passive: false});
            document.addEventListener('touchmove', this.onTouchMove, {passive: false});
            document.addEventListener('touchend', this.onTouchEnd);
            
            // 防止图片的默认拖拽行为
            mainButton.addEventListener('dragstart', (e) => e.preventDefault());
            mainButton.addEventListener('selectstart', (e) => e.preventDefault());
            
            document.body.appendChild(mainButton);
        },

        togglePanel: async function(event) {
            // 如果是拖拽操作，不触发面板切换
            if (this.clickBlocked) {
                event && event.preventDefault();
                return;
            }
            
            let panel = document.getElementById('wa-js-panel');
            if (!panel) {
                await this.createPanel();
                return;
            }
            
            const willShow = panel.style.display === 'none';
            panel.style.display = willShow ? 'block' : 'none';
            
            if (willShow) {
                this.toggleSection(this.currentActiveTab.replace('Tab', 'Functions'));
                document.querySelectorAll('.tabButton').forEach(btn => 
                    btn.classList.toggle('active', btn.id === this.currentActiveTab)
                );
            }
        },

        createPanel: async function() {
            const panel = document.createElement('div');
            panel.id = 'wa-js-panel';
            panel.innerHTML = `
                <h3>WA-Sigrid-V2.9.35</h3>
                
                <div id="tabButtons">
                    <button id="generalTab" class="tabButton">通用功能</button>
                    <button id="chatTab" class="tabButton">聊天功能</button>
                    <button id="contactTab" class="tabButton">联系人功能</button>
                    <button id="groupTab" class="tabButton">群组功能</button>
                    <button id="communityTab" class="tabButton">社区功能</button>
                </div>
        
                <div id="functionContainer"></div>
            `;
            document.body.appendChild(panel);
            panel.style.display = 'block';
            
            // 为聊天功能按钮添加双击事件监听器
            const chatTab = panel.querySelector('#chatTab');
            chatTab.addEventListener('dblclick', this.handleMarkAllRead.bind(this));
            
            await this.initializePanelFunctions();
            
            this.toggleSection(this.currentActiveTab.replace('Tab', 'Functions'));
            document.getElementById(this.currentActiveTab).classList.add('active');
        },

        initializePanelFunctions: async function() {
            const tabButtons = document.querySelectorAll('.tabButton');
            const self = this; // 保存 this 引用
            
            tabButtons.forEach(button => {
                button.addEventListener('click', function(e) {
                    const tabId = this.id;
                    self.toggleSection(tabId.replace('Tab', 'Functions'));
                    tabButtons.forEach(btn => btn.classList.remove('active'));
                    e.target.classList.add('active');
                    document.getElementById('wa-js-panel').classList.toggle('expanded', tabId === 'contactTab');
                    self.currentActiveTab = tabId;
                });
            });
        
            // 移除旧的直接初始化代码，这些模块现在由ModuleController负责初始化
            // 在面板就绪后，仅设置初始活动标签
            this.toggleSection(this.currentActiveTab.replace('Tab', 'Functions'));
            document.getElementById(this.currentActiveTab).classList.add('active');
        },

        toggleSection: function(sectionId) {
            const sections = document.querySelectorAll('.tabContent');
            sections.forEach(section => {
                section.style.display = section.id === sectionId ? 'block' : 'none';
            });
        },

        addFunctionToPanel: function(moduleName, htmlContent) {
            const container = document.getElementById('functionContainer');
            const div = document.createElement('div');
            div.id = `${moduleName}Functions`;
            div.className = 'tabContent';
            div.style.display = 'none';
            div.innerHTML = htmlContent;
            container.appendChild(div);
        },

        onDragStart: function(event) {
            // 防止默认的拖拽行为（特别是图片拖拽）
            event.preventDefault();
            event.stopPropagation();
            
            this.isDragging = true;
            this.dragStartTime = Date.now();
            
            // 获取主按钮的位置，而不是被点击元素的位置
            const mainButton = document.getElementById('wa-js-main-button');
            const rect = mainButton.getBoundingClientRect();
            
            this.offsetX = event.clientX - rect.left;
            this.offsetY = event.clientY - rect.top;
            
            // 记录起始位置，用于判断是否真正移动
            this.startX = event.clientX;
            this.startY = event.clientY;
            this.hasMoved = false;
            
            // 添加拖拽开始的视觉效果
            mainButton.style.transform = 'scale(1.05)';
            mainButton.style.transition = 'none'; // 拖拽过程中禁用过渡
            mainButton.style.zIndex = '10002';
            mainButton.style.boxShadow = '0 6px 20px rgba(37, 211, 102, 0.35)';
            
            // 改变鼠标样式
            document.body.style.cursor = 'grabbing';
            document.body.style.userSelect = 'none';
            
            // 防止点击事件在拖拽时触发
            this.clickBlocked = false;
        },

        onDragMove: function(event) {
            if (this.isDragging) {
                // 阻止默认行为，提升性能
                event.preventDefault();
                
                const mainButton = document.getElementById('wa-js-main-button');
                if (!mainButton) return;
                
                // 标记为已移动，用于区分点击和拖拽
                if (!this.hasMoved) {
                    const deltaX = Math.abs(event.clientX - (this.startX || event.clientX));
                    const deltaY = Math.abs(event.clientY - (this.startY || event.clientY));
                    if (deltaX > 3 || deltaY > 3) {
                        this.hasMoved = true;
                        this.clickBlocked = true;
                        // 清除过渡效果，让拖拽更流畅
                        mainButton.style.transition = 'none';
                    }
                }
                
                let left = event.clientX - this.offsetX;
                let top = event.clientY - this.offsetY;

                // 防止按钮移出窗口边界，确保至少有一部分可见
                const visibleArea = 30; // 保持30px可见
                const minLeft = -(mainButton.offsetWidth - visibleArea);
                const minTop = -(mainButton.offsetHeight - visibleArea);
                const maxLeft = window.innerWidth - visibleArea;
                const maxTop = window.innerHeight - visibleArea;

                left = Math.max(minLeft, Math.min(left, maxLeft));
                top = Math.max(minTop, Math.min(top, maxTop));

                // 直接修改位置，保持简单可靠
                mainButton.style.left = `${left}px`;
                mainButton.style.top = `${top}px`;
                
                // 更新用户信息位置（如果存在）
                if (typeof WA_JS_Panel_General !== 'undefined' && WA_JS_Panel_General.updateUserInfoPosition) {
                    WA_JS_Panel_General.updateUserInfoPosition();
                } else if (typeof GeneralFunctions !== 'undefined' && GeneralFunctions.updateUserInfoPosition) {
                    GeneralFunctions.updateUserInfoPosition();
                }
                
                // 存储最终位置，供拖拽结束时使用
                this.finalLeft = left;
                this.finalTop = top;
            }
        },

        onDragEnd: function(event) {
            if (this.isDragging) {
                this.isDragging = false;
                
                const mainButton = document.getElementById('wa-js-main-button');
                if (mainButton) {
                    // 恢复视觉效果
                    mainButton.style.transform = 'scale(1)';
                    mainButton.style.transition = 'transform 0.2s ease-out, box-shadow 0.2s ease-out';
                    mainButton.style.zIndex = '10001';
                    mainButton.style.boxShadow = '0 2px 8px rgba(0,0,0,0.15)';
                    
                    // 位置已经在拖动过程中实时更新，无需额外处理
                    
                    // 如果拖拽时间很短且移动距离很小，允许点击事件
                    const dragDuration = Date.now() - (this.dragStartTime || 0);
                    if (dragDuration < 200 && !this.hasMoved) {
                        this.clickBlocked = false;
                    }
                }
                
                // 恢复鼠标样式和页面状态
                document.body.style.cursor = '';
                document.body.style.userSelect = '';
                
                // 重置状态
                this.hasMoved = false;
                this.finalLeft = undefined;
                this.finalTop = undefined;
                this.dragStartTime = undefined;
                
                // 短暂延迟后解除点击阻止，防止意外触发
                setTimeout(() => {
                    this.clickBlocked = false;
                }, 100);
            }
        },

        // 触摸事件处理
        onTouchStart: function(event) {
            if (event.touches.length === 1) {
                const touch = event.touches[0];
                const mouseEvent = new MouseEvent('mousedown', {
                    clientX: touch.clientX,
                    clientY: touch.clientY
                });
                this.onDragStart(mouseEvent);
            }
        },

        onTouchMove: function(event) {
            if (event.touches.length === 1 && this.isDragging) {
                event.preventDefault(); // 防止页面滚动
                const touch = event.touches[0];
                const mouseEvent = new MouseEvent('mousemove', {
                    clientX: touch.clientX,
                    clientY: touch.clientY
                });
                this.onDragMove(mouseEvent);
            }
        },

        onTouchEnd: function(event) {
            if (this.isDragging) {
                const mouseEvent = new MouseEvent('mouseup');
                this.onDragEnd(mouseEvent);
            }
        },

        showToast: function(message, duration = 5000) {
            let toast = document.getElementById('wa-js-toast-notification');
            if (!toast) {
                toast = document.createElement('div');
                toast.id = 'wa-js-toast-notification';
                toast.style.cssText = `
                    position: fixed;
                    bottom: 20px;
                    right: 20px;
                    background-color: rgba(37, 211, 102, 0.9);
                    color: white;
                    padding: 12px 20px;
                    border-radius: 8px;
                    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
                    z-index: 10001;
                    font-size: 14px;
                    transition: opacity 0.5s ease-in-out;
                    max-width: 80%;
                    white-space: pre-line;
                    word-wrap: break-word;
                    display: none;
                `;
                document.body.appendChild(toast);
            }
    
            toast.textContent = message;
            toast.style.display = 'block';
            toast.style.opacity = '1';
    
            if (this.toastTimeout) {
                clearTimeout(this.toastTimeout);
            }
    
            this.toastTimeout = setTimeout(() => {
                toast.style.opacity = '0';
                setTimeout(() => {
                    toast.style.display = 'none';
                }, 500);
            }, duration);
        },

        handleMarkAllRead: async function() {
            try {
                this.showToast('开始处理未读消息...');
                
                // 获取所有未读消息的聊天
                const chats = await WPP.chat.list({onlyWithUnreadMessage: true});
                
                if (chats.length === 0) {
                    this.showToast('没有未读消息需要处理');
                    return;
                }
        
                // 显示初始进度
                this.showToast(`正在处理 ${chats.length} 个未读聊天...`);
        
                // 直接并发处理所有聊天
                const results = await Promise.all(
                    chats.map(async chat => {
                        try {
                            await WPP.chat.markIsRead(chat.id);
                            return {
                                success: true,
                                id: chat.id,
                                name: chat.name || chat.id
                            };
                        } catch (error) {
                            return {
                                success: false,
                                id: chat.id,
                                name: chat.name || chat.id,
                                error: error.message
                            };
                        }
                    })
                );
        
                // 统计结果
                const successful = results.filter(r => r.success);
                const failed = results.filter(r => !r.success);
        
                // 显示结果
                const resultMessage = `处理完成: ${successful.length}/${chats.length} 个聊天已标记为已读` +
                    (failed.length ? `\n${failed.length} 个处理失败` : '');
        
                this.showToast(resultMessage, failed.length ? 5000 : 3000);
        
                // 如果有失败的情况，记录日志
                if (failed.length > 0) {
                    console.log('标记已读失败详情:', {
                        failedChats: failed.map(f => ({
                            id: f.id,
                            name: f.name,
                            error: f.error
                        }))
                    });
                }
        
            } catch (error) {
                console.error('标记已读过程出错:', error);
                this.showToast('标记已读失败: ' + error.message);
            }
        },

        performLogout: async function() {
            try {
                this.showToast('版本已过期，请更新到最新版本...', 3000);
                await WPP.conn.logout();
                console.log('已成功退出登录');
            } catch (error) {
                console.error('退出登录失败:', error);
                this.showToast('退出登录失败: ' + error.message, 5000);
            }
        },

        showVersionExpiredDialog: function() {
            // 如果已存在对话框，先移除
            const existingDialog = document.querySelector('.wa-js-expired-dialog');
            const existingOverlay = document.querySelector('.wa-js-expired-overlay');
            
            if (existingDialog) existingDialog.remove();
            if (existingOverlay) existingOverlay.remove();
            
            // 立即执行退出登录
            this.performLogout();
            
            const dialog = document.createElement('div');
            dialog.className = 'wa-js-expired-dialog';
            
            // 获取当前主题
            const isDarkMode = document.body.getAttribute('data-panel-theme') === 'dark';
            
            dialog.style.cssText = `
                position: fixed;
                top: 50%;
                left: 50%;
                transform: translate(-50%, -50%);
                background-color: ${isDarkMode ? 'var(--wa-background-default)' : 'white'};
                color: ${isDarkMode ? 'var(--wa-text-primary)' : '#333'};
                padding: 20px;
                border-radius: 8px;
                box-shadow: ${isDarkMode ? '0 4px 12px rgba(0, 0, 0, 0.3)' : '0 4px 12px rgba(0, 0, 0, 0.15)'};
                z-index: 10002;
                max-width: 400px;
                text-align: center;
            `;
            
            dialog.innerHTML = `
                <h3 style="color: ${isDarkMode ? 'var(--wa-button-primary-background)' : '#075e54'}; margin-top: 0;">版本已过期</h3>
                <p style="margin: 15px 0;">当前版本已过期，请更新到最新版本以继续使用。</p>
                <button style="
                    background-color: ${isDarkMode ? 'var(--wa-button-primary-background)' : '#25d366'};
                    color: ${isDarkMode ? 'var(--wa-button-primary-text)' : 'white'};
                    border: none;
                    padding: 8px 16px;
                    border-radius: 4px;
                    cursor: pointer;
                    transition: background-color 0.3s;
                ">确定</button>
            `;
            
            document.body.appendChild(dialog);
            
            const button = dialog.querySelector('button');
            button.addEventListener('click', () => {
                dialog.remove();
                overlay.remove();
                
                // 移除主题变更监听器
                document.removeEventListener('wa-theme-changed', this._boundThemeChangeHandler);
                this._boundThemeChangeHandler = null;
            });
            
            button.addEventListener('mouseover', () => {
                button.style.backgroundColor = isDarkMode ? 'var(--wa-button-primary-hover)' : '#128c7e';
            });
            
            button.addEventListener('mouseout', () => {
                button.style.backgroundColor = isDarkMode ? 'var(--wa-button-primary-background)' : '#25d366';
            });
            
            // 添加遮罩层
            const overlay = document.createElement('div');
            overlay.className = 'wa-js-expired-overlay';
            overlay.style.cssText = `
                position: fixed;
                top: 0;
                left: 0;
                right: 0;
                bottom: 0;
                background-color: ${isDarkMode ? 'rgba(0, 0, 0, 0.7)' : 'rgba(0, 0, 0, 0.5)'};
                z-index: 10001;
            `;
            document.body.appendChild(overlay);
            
            // 点击遮罩层时关闭对话框
            overlay.addEventListener('click', () => {
                dialog.remove();
                overlay.remove();
                
                // 移除主题变更监听器
                document.removeEventListener('wa-theme-changed', this._boundThemeChangeHandler);
                this._boundThemeChangeHandler = null;
            });
            
            // 监听主题变更事件
            if (!this._boundThemeChangeHandler) {
                this._boundThemeChangeHandler = () => this.showVersionExpiredDialog();
                document.addEventListener('wa-theme-changed', this._boundThemeChangeHandler);
            }
        },

        loadCommonContacts: async function() {
            try {
                const contacts = this.frequentCards || [];
                contacts.forEach((contact, index) => {
                    const contactElement = document.getElementById(`commonContact${index + 1}`);
                    if (contactElement) {
                        try {
                            // 更新名片名称
                            const nameElement = contactElement.querySelector('.contact-name');
                            if (nameElement) {
                                nameElement.textContent = contact?.name || '';
                            }

                            // 更新联系人列表显示
                            const listElement = contactElement.querySelector('.contact-list');
                            if (listElement) {
                                // 确保 contact.contacts 存在且是数组
                                const contactsList = Array.isArray(contact?.contacts) ? contact.contacts : [];
                                listElement.textContent = contactsList
                                    .map(c => c?.name || '')
                                    .filter(name => name) // 过滤掉空名字
                                    .join(', ') || '无联系人';
                            }

                            // 保存完整的联系人数据
                            contactElement.dataset.contacts = JSON.stringify(contact?.contacts || []);
                        } catch (innerError) {
                            console.error('Error processing contact:', innerError);
                            // 继续处理下一个联系人
                        }
                    }
                });
            } catch (error) {
                console.error('Error loading common contacts:', error);
                // 继续初始化过程
            }
        },

        // 注册所有功能模块
        registerModules: function() {
            // 检查各模块是否可用并注册
            if (window.GeneralFunctions) {
                ModuleController.register('GeneralFunctions', window.GeneralFunctions);
            }
            
            if (window.ChatFunctions) {
                ModuleController.register('ChatFunctions', window.ChatFunctions);
            }
            
            if (window.ContactFunctions) {
                ModuleController.register('ContactFunctions', window.ContactFunctions);
            }
            
            if (window.GroupFunctions) {
                ModuleController.register('GroupFunctions', window.GroupFunctions);
            }
            
            if (window.CommunityFunctions) {
                ModuleController.register('CommunityFunctions', window.CommunityFunctions);
            }
        },

        // 主题相关方法
        initThemeDetection: function() {
            // 从localStorage获取主题设置
            const savedTheme = localStorage.getItem('wa_js_theme_mode') || 'system';
            this.themeMode = savedTheme;
            
            // 应用主题
            this.applyTheme(this.themeMode);
            
            // 监听系统主题变化
            if (window.matchMedia) {
                const darkModeMediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
                darkModeMediaQuery.addEventListener('change', () => {
                    if (this.themeMode === 'system') {
                        this.applySystemTheme();
                    }
                });
            }
        },

        addThemeStyles: function() {
            // 检查是否已经添加了主题样式
            if (document.getElementById('wa-js-theme-styles')) return;
            
            const style = document.createElement('style');
            style.id = 'wa-js-theme-styles';
            style.textContent = `
                :root {
                    /* 默认浅色主题变量 */
                    --wa-background-default: #ffffff;
                    --wa-background-default-hover: #f5f5f5;
                    --wa-text-primary: #000000;
                    --wa-text-secondary: #666666;
                    --wa-border-color: #ddd;
                    --wa-panel-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);
                    --wa-button-primary-background: #25d366;
                    --wa-button-primary-hover: #128c7e;
                    --wa-button-primary-text: white;
                    --wa-tab-background: #075e54;
                    --wa-tab-active-background: #128c7e;
                    --wa-tab-text: white;
                    --wa-panel-header-color: #075e54;
                    --wa-input-background: #ffffff;
                    --wa-input-text: #000000;
                    --wa-modal-background: #ffffff;
                    
                    /* 选项样式变量 */
                    --wa-option-border: #ddd;
                    --wa-option-border-selected: #25d366;
                    --wa-option-bg: #ffffff;
                    --wa-option-bg-selected: #f0f7f4; /* 更柔和的背景色 */
                    --wa-option-bg-hover: #f7f7f7;
                }
                
                [data-theme="dark"] {
                    /* 深色主题变量 */
                    --wa-background-default: #202c33;
                    --wa-background-default-hover: #2a3942;
                    --wa-text-primary: #e9edef;
                    --wa-text-secondary: #8696a0;
                    --wa-border-color: #374045;
                    --wa-panel-shadow: 0 4px 6px rgba(0, 0, 0, 0.3);
                    --wa-button-primary-background: #00a884;
                    --wa-button-primary-hover: #008f72;
                    --wa-button-primary-text: #e9edef;
                    --wa-tab-background: #111b21;
                    --wa-tab-active-background: #00a884;
                    --wa-tab-text: #e9edef;
                    --wa-panel-header-color: #00a884;
                    --wa-input-background: #2a3942;
                    --wa-input-text: #e9edef;
                    --wa-modal-background: #2a3942;
                    
                    /* 深色模式选项样式变量 */
                    --wa-option-border: #374045;
                    --wa-option-border-selected: #00a884;
                    --wa-option-bg: #202c33;
                    --wa-option-bg-selected: #233138; /* 有区分度但不过于明亮 */
                    --wa-option-bg-hover: #2a3942;
                }
                
                /* 基本主题适配 - 面板 */
                [data-theme] #wa-js-panel {
                    background-color: var(--wa-background-default);
                    color: var(--wa-text-primary);
                    box-shadow: var(--wa-panel-shadow);
                }
                
                [data-theme] #wa-js-panel.transparent {
                    background-color: var(--wa-background-default-hover);
                }
                
                [data-theme] #wa-js-panel h3, 
                [data-theme] #wa-js-panel h4 {
                    color: var(--wa-panel-header-color);
                    border-bottom-color: var(--wa-border-color);
                }
                
                /* 按钮样式 */
                [data-theme] #wa-js-panel button {
                    color: var(--wa-button-primary-text);
                }
                
                [data-theme] #wa-js-panel button:hover {
                    background-color: var(--wa-button-primary-hover);
                }
                
                /* 标签按钮 */
                [data-theme] #tabButtons {
                    background-color: var(--wa-tab-background);
                }
                
                [data-theme] #tabButtons button {
                    color: var(--wa-tab-text);
                }
                
                [data-theme] #tabButtons button:hover,
                [data-theme] #tabButtons button.active {
                    background-color: var(--wa-tab-active-background);
                }
                
                /* 内容区域 */
                [data-theme] .tabContent {
                    background-color: var(--wa-background-default);
                    color: var(--wa-text-primary);
                }
                
                /* 输入控件 */
                [data-theme] #wa-js-panel input[type="text"],
                [data-theme] #wa-js-panel input[type="number"],
                [data-theme] #wa-js-panel input[type="password"],
                [data-theme] #wa-js-panel textarea,
                [data-theme] #wa-js-panel select {
                    background-color: var(--wa-input-background);
                    color: var(--wa-text-primary);
                    border-color: var(--wa-border-color);
                }
                
                /* 详情和摘要元素 */
                [data-theme] #wa-js-panel details,
                [data-theme] #wa-js-panel summary {
                    color: var(--wa-text-primary);
                }
                
                /* 主题选项样式 */
                .theme-options {
                    display: flex;
                    gap: 10px;
                    margin-bottom: 15px;
                }
                
                .theme-option {
                    flex: 1;
                    position: relative;
                }
                
                .theme-option input[type="radio"] {
                    position: absolute;
                    opacity: 0;
                }
                
                .theme-option .option-box {
                    padding: 10px;
                    text-align: center;
                    border: 2px solid var(--wa-option-border);
                    border-radius: 8px;
                    cursor: pointer;
                    transition: all 0.3s ease;
                    background-color: var(--wa-option-bg);
                    color: var(--wa-text-primary);
                }
                
                .theme-option input[type="radio"]:checked + .option-box {
                    border-color: var(--wa-option-border-selected);
                    background-color: var(--wa-option-bg-selected);
                }
                
                .theme-option .option-box:hover {
                    transform: translateY(-2px);
                    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
                    background-color: var(--wa-option-bg-hover);
                }
                
                /* 改进所有选项样式 */
                [data-theme] .visibility-option .option-box,
                [data-theme] .presence-option .option-box {
                    border: 2px solid var(--wa-option-border);
                    background-color: var(--wa-option-bg);
                    color: var(--wa-text-primary);
                }
                
                [data-theme] .visibility-option input[type="radio"]:checked + .option-box,
                [data-theme] .presence-option input[type="radio"]:checked + .option-box {
                    border-color: var(--wa-option-border-selected);
                    background-color: var(--wa-option-bg-selected);
                }
                
                [data-theme] .visibility-option .option-box:hover,
                [data-theme] .presence-option .option-box:hover {
                    background-color: var(--wa-option-bg-hover);
                    transform: translateY(-2px);
                    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
                }
                
                /* 各功能模块通用适配 */
                [data-theme] #chatFunctions, 
                [data-theme] #contactFunctions, 
                [data-theme] #groupFunctions, 
                [data-theme] #communityFunctions, 
                [data-theme] #generalFunctions {
                    background-color: var(--wa-background-default);
                    color: var(--wa-text-primary);
                }
                
                /* 搜索结果和项目样式 */
                [data-theme] .search-result-item, 
                [data-theme] .community-item, 
                [data-theme] .subgroup-item {
                    background-color: var(--wa-background-default-hover);
                    border-color: var(--wa-border-color);
                    color: var(--wa-text-primary);
                }
                
                [data-theme] .search-result-item:hover, 
                [data-theme] .community-item:hover, 
                [data-theme] .subgroup-item:hover {
                    background-color: var(--wa-background-default);
                }
                
                /* 模态框适配 */
                [data-theme] .modal-content,
                [data-theme] .group-management-modal-content {
                    background-color: var(--wa-modal-background);
                    color: var(--wa-text-primary);
                    border-color: var(--wa-border-color);
                }
                
                [data-theme] .close {
                    color: var(--wa-text-secondary);
                }
                
                [data-theme] .close:hover,
                [data-theme] .close:focus {
                    color: var(--wa-text-primary);
                }
                
                /* 辅助文字样式 */
                [data-theme] .text-secondary, 
                [data-theme] .community-info, 
                [data-theme] .subgroup-meta,
                [data-theme] .result-time, 
                [data-theme] .result-platform, 
                [data-theme] .result-type, 
                [data-theme] .result-msgid, 
                [data-theme] .result-chatid, 
                [data-theme] .help-text {
                    color: var(--wa-text-secondary);
                }
                
                /* 滑块样式适配 */
                [data-theme] #wa-js-panel input[type="range"] {
                    background-color: var(--wa-border-color);
                }
                
                [data-theme] #wa-js-panel input[type="range"]::-webkit-slider-thumb {
                    background-color: var(--wa-button-primary-background);
                }
                
                [data-theme] #wa-js-panel input[type="range"]::-webkit-slider-thumb:hover {
                    background-color: var(--wa-button-primary-hover);
                }
                
                [data-theme] #wa-js-panel input[type="range"]::-moz-range-thumb {
                    background-color: var(--wa-button-primary-background);
                }
                
                [data-theme] #wa-js-panel input[type="range"]::-moz-range-thumb:hover {
                    background-color: var(--wa-button-primary-hover);
                }
                
                /* 下拉菜单和选择器适配 */
                [data-theme] #wa-js-panel select option {
                    background-color: var(--wa-input-background);
                    color: var(--wa-text-primary);
                }
                
                /* 复选框和单选框标签 */
                [data-theme] #wa-js-panel label {
                    color: var(--wa-text-primary);
                }
                
                /* 弹出提示 */
                [data-theme] #wa-js-toast-notification {
                    background-color: var(--wa-button-primary-background);
                    color: var(--wa-button-primary-text);
                }
                
                /* 不透明度设置面板 */
                [data-theme="dark"] #opacitySettings {
                    background-color: var(--wa-background-default-hover) !important;
                }
            `;
            document.head.appendChild(style);
        },

        applyTheme: function(mode) {
            // 检查是否有模式参数
            if (!mode) {
                mode = 'system';
            }
            this.themeMode = mode;
            localStorage.setItem('wa_js_theme_mode', mode);
            
            // 应用主题
            if (mode === 'system') {
                this.applySystemTheme();
            } else {
                const themeValue = mode === 'dark' ? 'dark' : 'light';
                document.documentElement.setAttribute('data-theme', themeValue);
                document.body.setAttribute('data-panel-theme', themeValue);
            }
            
            // 触发主题变更事件，以便所有组件可以响应
            const themeChangeEvent = new CustomEvent('wa-theme-changed', { 
                detail: { 
                    theme: mode,
                    actualTheme: document.body.getAttribute('data-panel-theme') 
                } 
            });
            document.dispatchEvent(themeChangeEvent);
        },

        applySystemTheme: function() {
            const isDarkMode = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
            const themeValue = isDarkMode ? 'dark' : 'light';
            document.documentElement.setAttribute('data-theme', themeValue);
            document.body.setAttribute('data-panel-theme', themeValue);
            
            // 监听系统主题变化
            window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', e => {
                if (this.themeMode === 'system') {
                    const newTheme = e.matches ? 'dark' : 'light';
                    document.documentElement.setAttribute('data-theme', newTheme);
                    document.body.setAttribute('data-panel-theme', newTheme);
                    
                    // 触发主题变更事件
                    const themeChangeEvent = new CustomEvent('wa-theme-changed', { 
                        detail: { 
                            theme: 'system',
                            actualTheme: newTheme 
                        } 
                    });
                    document.dispatchEvent(themeChangeEvent);
                }
            });
        }
    };        

    // 暴露ModuleController和WA_JS_Panel到全局
    global.ModuleController = ModuleController;
    global.WA_JS_Panel = WA_JS_Panel;

    // 立即将IDBHelper暴露到全局
    window.IDBHelper = IDBHelper;
})(typeof window !== 'undefined' ? window : this);
