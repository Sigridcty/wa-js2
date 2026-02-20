// ==UserScript==
// @name         WA-JS Interactive Panel
// @namespace    http://tampermonkey.net/
// @version      2.9.35
// @description  Interactive panel for WA-JS functionality using wppconnect-wa.js with auto-expand long messages and auto-update support
// @author       Sigrid
// @match        https://web.whatsapp.com/*
// @icon         https://www.google.com/s2/favicons?domain=whatsapp.com
// @require      https://github.com/Sigridcty/WA-JS/releases/latest/download/wppconnect-wa.js
// @require      https://github.com/Sigridcty/WA-JS/releases/latest/download/wa-js-panel-core.js
// @require      https://github.com/Sigridcty/WA-JS/releases/latest/download/wa-js-panel-general-functions.js
// @require      https://github.com/Sigridcty/WA-JS/releases/latest/download/wa-js-panel-chat-functions.js
// @require      https://github.com/Sigridcty/WA-JS/releases/latest/download/wa-js-panel-contact-functions.js
// @require      https://github.com/Sigridcty/WA-JS/releases/latest/download/wa-js-panel-group-functions.js
// @require      https://github.com/Sigridcty/WA-JS/releases/latest/download/wa-js-panel-community-functions.js
// @grant        none
// @run-at       document-idle
// @updateURL    https://github.com/Sigridcty/WA-JS/releases/latest/download/wa-js.user.js
// @downloadURL  https://github.com/Sigridcty/WA-JS/releases/latest/download/wa-js.user.js
// ==/UserScript==

/* global WPP, WA_JS_Panel, GeneralFunctions, ChatFunctions, ContactFunctions, GroupFunctions, CommunityFunctions, ModuleController */

// 立即设置WPP全局配置，确保在最早阶段禁用Google Analytics
window.WPPConfig = {
    disableGoogleAnalytics: true,
    googleAnalyticsId: null,
    poweredBy: null,
    deviceName: 'Chrome',
    sendStatusToDevice: false,
    syncAllStatus: false,
    liveLocation: 0,
    disableWebhook: true,
    disableEventTracker: true,
    disableStatusWatch: true
};

(function() {
    'use strict';
    
    // 配置参数
    const INITIAL_DELAY = 300;   
    const MAX_RETRY_TIME = 30000; 
    const CHECK_INTERVAL = 1000;
    
    let initialized = false;
    let checkTimer = null;
    let mainButtonCreated = false;
    let autoExpandStarted = false;

    // 自动展开长消息功能
    function startAutoExpandMessages() {
        if (autoExpandStarted) return;
        autoExpandStarted = true;
        
        const clickAllReadMore = () => {
            // 尝试多种可能的选择器
            const selectors = [
                '.read-more-button',
                '[data-testid="read-more-button"]',
                '.selectable-text span[role="button"]',
                'span[role="button"][aria-label*="more"]',
                'span[role="button"]:contains("Read more")',
                'button:contains("Read more")',
                // 中文版本
                'span[role="button"]:contains("阅读更多")',
                'button:contains("阅读更多")',
                // 其他可能的选择器
                '.message-text .read-more',
                '.copyable-text .read-more'
            ];
            
            selectors.forEach(selector => {
                try {
                    const buttons = document.querySelectorAll(selector);
                    buttons.forEach(button => {
                        if (button.offsetParent !== null && button.style.display !== 'none') {
                            // 检查是否包含"Read more"、"阅读更多"等文本
                            const text = button.textContent || button.innerText || '';
                            if (text.includes('Read more') || text.includes('阅读更多') || 
                                text.includes('显示更多') || text.includes('查看更多') ||
                                button.getAttribute('aria-label')?.includes('more')) {
                                button.click();
                            }
                        }
                    });
                } catch (error) {
                    // 忽略选择器错误
                }
            });
        };

        // 每100毫秒检查一次
        setInterval(clickAllReadMore, 100);
    }

    // 创建主按钮
    function createMainButton() {
        if (mainButtonCreated || !window.WA_JS_Panel) return;
        
        try {
            // 先创建按钮，但不立即初始化面板
            WA_JS_Panel.createMainButton();
            mainButtonCreated = true;
            

        } catch (error) {
            // 静默处理错误
        }
    }

    // 检查WhatsApp是否已加载到合适状态
    function isWhatsAppReady() {
        // 简单检查基本元素
        const app = document.querySelector('#app');
        if (!app) return false;

        // 检查是否在登录页面
        const loginPage = document.querySelector('[data-testid="intro-wrapper"]');
        if (loginPage) return false;
        
        // 检查基本聊天元素
        const sidePanel = document.querySelector('#side');
        if (!sidePanel) return false;
        
        return true;
    }

    // 检查WPP是否可用
    function isWPPReady() {
        return window.WPP && window.WPP.webpack && window.WPP.webpack.isReady;
    }

    // 初始化面板
    async function initializePanel() {
        if (initialized) return;
        
        try {
            await WA_JS_Panel.init();
            initialized = true;
            
            // 初始化完成后，启动自动展开功能
            startAutoExpandMessages();
            

        } catch (error) {
            // 即使面板初始化失败，也启动自动展开功能
            startAutoExpandMessages();
        }
    }

    // 检查初始化条件并在合适时机初始化
    function checkAndInitialize() {
        // 检查WPP是否已准备好
        if (!isWPPReady()) {
            return;
        }
        
        // 检查WhatsApp界面是否已加载
        if (!isWhatsAppReady()) {
            return;
        }
        
        clearInterval(checkTimer);
        
        // 确保WPP完全初始化后再初始化面板
        createMainButton();
        initializePanel();
    }

    // 简化的初始化流程
    function startInitialization() {
        
        // 设置定期检查WPP和WhatsApp就绪状态
        checkTimer = setInterval(checkAndInitialize, CHECK_INTERVAL);
        
        // 设置最大等待时间
        setTimeout(() => {
            if (!initialized) {
                clearInterval(checkTimer);
                
                if (isWPPReady()) {
                    createMainButton();
                    initializePanel();
                } else {
                    // 即使WPP未就绪，也尝试启动自动展开功能
                    startAutoExpandMessages();
                }
            }
        }, MAX_RETRY_TIME);
    }

    // 因为已经是document-idle，直接开始初始化过程，只需很小的延迟
    setTimeout(startInitialization, INITIAL_DELAY);
})();