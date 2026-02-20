// content/panel-init.js
(function() {
    'use strict';
    function isWhatsAppReady() {
        const app = document.querySelector('#app');
        const sidePanel = document.querySelector('#side');
        const loginPage = document.querySelector('[data-testid="intro-wrapper"]');
        return !!(app && sidePanel && !loginPage);
    }
    function isWPPReady() {
        return window.WPP && window.WPP.webpack && window.WPP.webpack.isReady;
    }
    function isPanelReady() {
        return !!window.WA_JS_Panel;
    }
    async function initializePanel() {
        if (window.__wa_js_panel_initialized) return;
        try {
            window.WA_JS_Panel.createMainButton && window.WA_JS_Panel.createMainButton();
            await window.WA_JS_Panel.init && window.WA_JS_Panel.init();
            window.__wa_js_panel_initialized = true;
            console.log('[WA-JS插件] [panel-init] 面板初始化成功!');
        } catch (error) {
            console.error('[WA-JS插件] [panel-init] 初始化面板失败:', error);
        }
    }
    function checkAndInitialize(force) {
        if (window.__wa_js_panel_initialized) {
            clearInterval(window.__wa_js_panel_check_timer);
            return;
        }
        if (!force) {
            if (!isWPPReady()) return;
            if (!isPanelReady()) return;
            if (!isWhatsAppReady()) return;
        } else {
            if (!window.__wa_js_panel_initialized) {
                console.warn('[WA-JS插件] [panel-init] 超时强制初始化，部分依赖可能未就绪');
            }
        }
        initializePanel();
        clearInterval(window.__wa_js_panel_check_timer);
    }
    window.__wa_js_panel_check_timer = setInterval(() => checkAndInitialize(false), 500);
    setTimeout(() => {
        checkAndInitialize(true);
    }, 30000);
})(); 